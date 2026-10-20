const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('baseline remains byte-for-byte identical to the imported evaluation file', () => {
  const bytes = fs.readFileSync(path.join(__dirname, '../baseline/cim-assure-eval.html'));
  const manifest = JSON.parse(read('baseline/manifest.json'));
  assert.equal(bytes.length, manifest.bytes);
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), manifest.sha256);
});

test('source extraction preserves the baseline apart from declared delegations', () => {
  const baseline = read('baseline/cim-assure-eval.html');
  const originalStyle = baseline.match(/<style>([\s\S]*?)<\/style>/)[1];
  const originalScript = baseline.match(/<script>([\s\S]*?)<\/script>/)[1];
  const originalFilter = originalScript.match(/  function filteredResults\(\) \{[\s\S]*?\n  \}/)[0];
  const stripNotice = text => text.slice(text.indexOf('*/') + 3);
  assert.equal(stripNotice(read('src/styles.css')), originalStyle);
  let app = stripNotice(read('src/app.js'));
  let index = read('src/index.html');

  // Parsers are reorganized into classes, not copied verbatim. Each entry in
  // tests/refactors.json declares the exact baseline block it replaces and the
  // one-line delegation left in app.js. Reversing every declared delegation
  // must give back the original script, so nothing else in app.js changed.
  // Behavior is checked separately in parsers.test.cjs and the browser test.
  for (const { module, blocks } of JSON.parse(read('tests/refactors.json'))) {
    for (const { start, end, replacement } of blocks) {
      const from = originalScript.indexOf(start);
      const to = originalScript.indexOf(end, from);
      assert.ok(from >= 0 && to > from, `baseline boundaries exist: ${start.trim()}`);
      assert.equal(app.split(replacement).length, 2, `exactly one delegation for ${start.trim()}`);
      app = app.replace(replacement, () => originalScript.slice(from, to));
    }
    const tag = `<script src="${module}"></script>\n  `;
    assert.equal(index.split(tag).length, 2, `exactly one loader for ${module}`);
    assert.ok(index.indexOf(tag) < index.indexOf('<script src="app.js">'), `${module} loads before app.js`);
    index = index.replace(tag, '');
  }

  for (const extraction of JSON.parse(read('tests/extractions.json'))) {
    let preserved = '';
    for (const { start, end, replacement } of extraction.blocks) {
      const from = originalScript.indexOf(start);
      const to = originalScript.indexOf(end, from);
      assert.ok(from >= 0 && to > from, 'baseline boundaries exist');
      const block = originalScript.slice(from, to);
      assert.equal(app.split(replacement).length, 2, 'exactly one delegation');
      app = app.replace(replacement, () => block);
      preserved += block;
    }
    const module = read('src/' + extraction.module).replace(/\r\n/g, '\n');
    assert.equal(module.split('// BEGIN PRESERVED BASELINE\n')[1].split('  // END PRESERVED BASELINE')[0], preserved);
    const tag = `<script src="${extraction.module}"></script>\n  `;
    assert.equal(index.split(tag).length, 2, 'exactly one module loader');
    assert.ok(index.indexOf(tag) < index.indexOf('<script src="app.js">'), 'module loads before callers');
    index = index.replace(tag, '');
  }
  assert.match(app, /return CimFindingsFilter\.filterFindings/);
  assert.equal(app.replace(/  function filteredResults\(\) \{[\s\S]*?\n  \}/, originalFilter), originalScript);
  const reconstructed = index
    .replace('<link rel="stylesheet" href="styles.css">', () => `<style>${originalStyle}</style>`)
    .replace('<script src="findings-filter.js"></script>\n  <script src="app.js"></script>', () => `<script>${originalScript}</script>`);
  assert.equal(reconstructed, baseline);
});
