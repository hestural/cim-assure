/* Browser-only integration harness; never included by the application.
 *
 * Manual use: open tests/browser-regression.html and click "Run regression".
 * Automated use: tests/browser-regression.test.cjs opens the page with
 * ?autorun=1 in a headless browser and receives the result via POST /__report.
 */
'use strict';
const report = document.querySelector('#report');
const button = document.querySelector('#run');

// Deliberately invalid inputs. Each one breaks exactly one of the three files.
const MALFORMED = {
  xml: '<RiskResults><unclosed></RiskResults>',
  xsd: '<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema"><xs:element name="broken">',
  schematron: '<schema xmlns="http://purl.oclc.org/dsdl/schematron"><pattern><rule context="x"><assert test="(">broken</assert></rule></pattern></schema>'
};

function check(ok, message) { if (!ok) throw new Error(message); }
async function textFile(name) {
  const response = await fetch('fixtures/risk-results/' + name);
  check(response.ok, 'Could not load fixture ' + name);
  return response.text();
}
function loadApp(url) {
  return new Promise((resolve, reject) => {
    const frame = document.createElement('iframe');
    frame.title = url.includes('baseline') ? 'Original application' : 'Modernized application';
    const timer = setTimeout(() => reject(new Error('Application load timed out: ' + url)), 30000);
    frame.onload = () => { clearTimeout(timer); resolve(frame.contentWindow); };
    frame.src = url;
    document.querySelector('#frames').append(frame);
  });
}
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  return value;
}
function equal(a, b, label) { check(JSON.stringify(canonical(a)) === JSON.stringify(canonical(b)), label + ' differs from the baseline'); }
function copy(value) { return JSON.parse(JSON.stringify(value)); }
// The fields that identify a finding for reviewers: rule, severity, asset and message.
function identity(row) { return { rule: row.path, severity: row.severity, focus: row.focus, message: row.message }; }

// Loads the three inputs into the real editors and runs the application's own validation.
async function validate(win, inputs) {
  check(typeof win.runValidation === 'function', 'Application did not initialize');
  const doc = win.document;
  check(!!doc.querySelector('#dataText'), 'Application unavailable (check evaluation expiry)');
  for (const [id, value] of Object.entries(inputs)) doc.getElementById(id).value = value;
  win.setMode('xml', false);
  await win.runValidation();
  return {
    rows: copy(win.filteredResults()),
    coverage: doc.querySelector('#checkCount').textContent,
    errors: Object.fromEntries(['dataError', 'xsdError', 'schError'].map(id => [id, doc.getElementById(id).textContent]))
  };
}

// Valid inputs: findings, severity filters, coverage, and the CSV/JSON exports.
async function exerciseValid(win, inputs) {
  const run = await validate(win, inputs);
  const rows = run.rows;
  check(rows.length > 0, 'Expected nonempty results from the supplied red-flag dataset');
  check(!rows.some(row => /Could not compile\/run Schematron|Validation error:/i.test(row.message || '')), 'Validation engine error; parity would not demonstrate working validation');
  check(rows.length === 3 && rows.every(row => row.severity === 'Warning'), 'Expected the recorded three warnings');
  check(run.coverage === '13/13', 'Expected all 13 rules to run');
  check(Object.values(run.errors).every(text => text === ''), 'Valid inputs must not show input errors');
  const doc = win.document;
  const snapshot = { rows, filters: {}, coverage: run.coverage };
  for (const severity of ['Violation', 'Warning', 'Info', '']) {
    const select = doc.querySelector('#sevFilter');
    select.value = severity;
    select.dispatchEvent(new win.Event('change', { bubbles: true }));
    snapshot.filters[severity || 'all'] = copy(win.filteredResults());
  }
  const originalDownload = win.downloadBlob;
  let download;
  try {
    // Capture the actual generated blobs; do not trigger browser downloads.
    win.downloadBlob = (blob, name) => { download = { blob, name }; };
    await win.exportCsv();
    check(download, 'CSV export produced no file');
    snapshot.csv = (await download.blob.text()).replace(/^"Generated","[^"]*"\r?$/m, '"Generated","<runtime timestamp>"');
    download = null;
    await win.exportResults();
    check(download, 'JSON export produced no file');
    const json = JSON.parse(await download.blob.text());
    // Run metadata includes wall-clock timestamps. Compare the full findings
    // payload and export scope/counts, leaving provenance metadata out explicitly.
    snapshot.json = { conforms: json.conforms, scope: json.scope, total: json.total, exported: json.exported, results: json.results };
  } finally { win.downloadBlob = originalDownload; }
  return snapshot;
}

function summarizeValid(snapshot) {
  return {
    coverage: snapshot.coverage,
    severityCounts: Object.fromEntries(['Violation', 'Warning', 'Info'].map(s => [s, snapshot.filters[s].length])),
    findings: snapshot.rows.map(identity),
    jsonExported: snapshot.json.exported,
    csvRows: snapshot.rows.filter(row => snapshot.csv.includes(row.message.replace(/"/g, '""'))).length
  };
}
function summarizeError(run) {
  return { findings: run.rows.map(identity), errors: run.errors };
}

// Runs every case against one application, in order, in the same frame.
async function exerciseApp(win, fixtures) {
  const valid = await exerciseValid(win, fixtures);
  const malformedXml = await validate(win, { ...fixtures, dataText: MALFORMED.xml });
  const malformedXsd = await validate(win, { ...fixtures, xsdText: MALFORMED.xsd });
  const malformedSchematron = await validate(win, { ...fixtures, schText: MALFORMED.schematron });
  const recovery = await exerciseValid(win, fixtures);
  return { valid, malformedXml, malformedXsd, malformedSchematron, recovery };
}

async function runRegression() {
  document.querySelector('#frames').replaceChildren();
  const [dataText, xsdText, schText] = await Promise.all([
    textFile('UseCase1-RiskResults.xml'), textFile('RiskResult.xsd'), textFile('sce-riskresult-redflags.sch')
  ]);
  const fixtures = { dataText, xsdText, schText };
  // Sequential execution makes failures attributable to one version.
  const baseline = await exerciseApp(await loadApp('../baseline/cim-assure-eval.html'), fixtures);
  const current = await exerciseApp(await loadApp('../src/'), fixtures);
  for (const key of ['rows', 'filters', 'coverage', 'csv', 'json']) {
    equal(baseline.valid[key], current.valid[key], key);
    equal(baseline.recovery[key], current.recovery[key], 'recovery ' + key);
  }
  for (const key of ['malformedXml', 'malformedXsd', 'malformedSchematron']) {
    equal(baseline[key], current[key], key);
    check(current[key].rows.length > 0, key + ' produced no finding');
  }
  return {
    valid: summarizeValid(current.valid),
    malformedXml: summarizeError(current.malformedXml),
    malformedXsd: summarizeError(current.malformedXsd),
    malformedSchematron: summarizeError(current.malformedSchematron),
    recovery: summarizeValid(current.recovery),
    comparisons: ['all findings', 'four severity filter states', 'rule coverage', 'CSV bytes', 'JSON findings and counts',
      'malformed XML, XSD and Schematron findings and error text', 'recovery with valid inputs'],
    exclusions: ['CSV Generated timestamp', 'JSON run metadata', 'HTML/DOCX report rendering', 'file-picker interaction', 'large-model performance']
  };
}

async function sendReport(result) {
  await fetch('/__report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(result) });
}

button.onclick = async () => {
  button.disabled = true;
  report.className = '';
  report.textContent = 'Loading both applications and supplied fixtures…';
  try {
    const summary = await runRegression();
    report.className = 'pass';
    report.textContent = 'PASS — baseline and src match\n' + JSON.stringify(summary, null, 2);
  } catch (error) {
    report.className = 'fail';
    report.textContent = 'FAIL — ' + error.message;
  } finally { button.disabled = false; }
};

if (new URLSearchParams(location.search).has('autorun')) {
  runRegression()
    .then(summary => sendReport({ ok: true, summary }))
    .catch(error => sendReport({ ok: false, error: String((error && error.stack) || error) }));
}
