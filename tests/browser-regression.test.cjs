'use strict';
/*
 * Runs tests/browser-regression.html in headless Chromium/Chrome/Edge and
 * checks the real validation engines in both the original application
 * (baseline/) and the working application (src/).
 *
 * Browser requirement:
 * - When CI or REQUIRE_BROWSER_TESTS=1 is set, a missing browser fails the test.
 * - Otherwise a missing browser is reported as an explicit skip, never a pass.
 * - Set BROWSER_BIN to choose a specific browser executable.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const EXPECTED = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/risk-results/expected-results.json'), 'utf8'));
const REPORT_PATH = '/__report';
const TIMEOUT_MS = 120000;
const browserRequired = Boolean(process.env.CI) || process.env.REQUIRE_BROWSER_TESTS === '1';

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.xsd': 'application/xml; charset=utf-8',
  '.sch': 'application/xml; charset=utf-8',
  '.rdf': 'application/xml; charset=utf-8'
};

function findBrowser() {
  const candidates = [];
  if (process.env.BROWSER_BIN) candidates.push(process.env.BROWSER_BIN);
  if (process.platform === 'win32') {
    const dirs = [process.env['PROGRAMFILES(X86)'], process.env.PROGRAMFILES, process.env.LOCALAPPDATA].filter(Boolean);
    for (const dir of dirs) {
      candidates.push(
        path.join(dir, 'Google', 'Chrome', 'Application', 'chrome.exe'),
        path.join(dir, 'Microsoft', 'Edge', 'Application', 'msedge.exe')
      );
    }
  } else if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Chromium.app/Contents/MacOS/Chromium'
    );
  } else {
    candidates.push(
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/usr/bin/microsoft-edge'
    );
  }
  return candidates.find(file => fs.existsSync(file)) || null;
}

// Serves the repository read-only on loopback and accepts one harness report.
function startServer(onReport) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (req.method === 'POST' && url.pathname === REPORT_PATH) {
      let body = '';
      req.setEncoding('utf8');
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        res.writeHead(204).end();
        onReport(body);
      });
      return;
    }
    if (req.method !== 'GET') { res.writeHead(405).end(); return; }
    let file = path.join(ROOT, decodeURIComponent(url.pathname));
    if (file !== ROOT && !file.startsWith(ROOT + path.sep)) { res.writeHead(403).end(); return; }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    fs.readFile(file, (error, data) => {
      if (error) { res.writeHead(404).end(); return; }
      res.writeHead(200, { 'Content-Type': CONTENT_TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(data);
    });
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

// Compares findings in order. An expected finding has either an exact
// `message` or a `messagePattern` (used for browser-generated parser text).
function assertFindings(actual, expected, label) {
  assert.equal(actual.length, expected.length, `${label}: number of findings`);
  expected.forEach((want, i) => {
    const got = actual[i];
    assert.deepEqual(
      { rule: got.rule, severity: got.severity, focus: got.focus },
      { rule: want.rule, severity: want.severity, focus: want.focus },
      `${label}: finding ${i + 1}`
    );
    if (want.messagePattern) assert.match(got.message, new RegExp(want.messagePattern), `${label}: finding ${i + 1} message`);
    else assert.equal(got.message, want.message, `${label}: finding ${i + 1} message`);
  });
}

async function runHarness(browserBin) {
  let resolveReport;
  const reported = new Promise(resolve => { resolveReport = resolve; });
  const server = await startServer(resolveReport);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cim-assure-browser-'));
  const url = `http://127.0.0.1:${server.address().port}/tests/browser-regression.html?autorun=1`;
  const args = [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', `--user-data-dir=${profile}`
  ];
  // The Chromium sandbox cannot start as root or on some CI kernels. Only local
  // repository pages are opened, so the test disables it in those cases.
  if (process.env.CI || (process.getuid && process.getuid() === 0)) args.push('--no-sandbox');
  const browser = spawn(browserBin, [...args, url], { stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = '';
  browser.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-4000); });

  let timer;
  const exited = new Promise((_, reject) => browser.on('exit', code => {
    reject(new Error(`Browser exited (code ${code}) before reporting.\n${stderr}`));
  }));
  const timedOut = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`No harness report within ${TIMEOUT_MS} ms.\n${stderr}`)), TIMEOUT_MS);
  });
  try {
    return JSON.parse(await Promise.race([reported, exited, timedOut]));
  } finally {
    clearTimeout(timer);
    browser.removeAllListeners('exit');
    // Wait for the browser to exit so it no longer writes to the profile.
    if (browser.exitCode === null && browser.signalCode === null) {
      const stopped = new Promise(resolve => browser.once('exit', resolve));
      browser.kill();
      await Promise.race([stopped, new Promise(resolve => setTimeout(resolve, 5000))]);
    }
    server.close();
    // Cleanup is best effort: a leftover temporary profile must not hide the test result.
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (_) {}
  }
}

test('supplied RiskResult dataset: baseline and src give the same parser output, findings, errors, recovery and exports', { timeout: TIMEOUT_MS + 10000 }, async t => {
  const browserBin = findBrowser();
  if (!browserBin) {
    const message = 'No Chromium/Chrome/Edge found. Set BROWSER_BIN to run the real validation engines.';
    if (browserRequired) assert.fail(message + ' A browser is required when CI or REQUIRE_BROWSER_TESTS=1 is set.');
    t.skip(message);
    return;
  }

  const report = await runHarness(browserBin);
  assert.equal(report.ok, true, 'Browser harness failed: ' + report.error);
  const { summary } = report;
  if (process.env.PRINT_BROWSER_SUMMARY === '1') t.diagnostic(JSON.stringify(summary, null, 2));

  // src/ parse functions run through the classes in src/parsers/ and the
  // harness found their output identical to the baseline functions.
  assert.deepEqual(summary.parsers, EXPECTED.parsers);

  // The harness compares baseline and src. These checks also pin the recorded
  // result, so a change that breaks both versions in the same way still fails.
  assert.equal(summary.valid.coverage, EXPECTED.valid.coverage);
  assert.deepEqual(summary.valid.severityCounts, EXPECTED.valid.severityCounts);
  assertFindings(summary.valid.findings, EXPECTED.valid.findings, 'valid');
  assert.equal(summary.valid.jsonExported, EXPECTED.valid.findings.length);
  assert.equal(summary.valid.csvRows, EXPECTED.valid.findings.length);

  for (const name of ['malformedXml', 'malformedXsd', 'malformedSchematron']) {
    assertFindings(summary[name].findings, EXPECTED[name].findings, name);
    for (const [field, text] of Object.entries(summary[name].errors)) {
      assert.equal(text !== '', EXPECTED[name].errorShownIn.includes(field), `${name}: unexpected state of #${field}: "${text}"`);
    }
  }
  assert.deepEqual(summary.recovery, summary.valid, 'Valid inputs after errors must give the original result again');
});
