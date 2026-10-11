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

test('source extraction preserves all baseline code except the filtering delegation', () => {
  const baseline = read('baseline/cim-assure-eval.html');
  const originalStyle = baseline.match(/<style>([\s\S]*?)<\/style>/)[1];
  const originalScript = baseline.match(/<script>([\s\S]*?)<\/script>/)[1];
  const originalFilter = originalScript.match(/  function filteredResults\(\) \{[\s\S]*?\n  \}/)[0];
  const stripNotice = text => text.slice(text.indexOf('*/') + 3);
  assert.equal(stripNotice(read('src/styles.css')), originalStyle);
  const app = stripNotice(read('src/app.js'));
  assert.match(app, /return CimFindingsFilter\.filterFindings/);
  assert.equal(app.replace(/  function filteredResults\(\) \{[\s\S]*?\n  \}/, originalFilter), originalScript);
  const reconstructed = read('src/index.html')
    .replace('<link rel="stylesheet" href="styles.css">', () => `<style>${originalStyle}</style>`)
    .replace('<script src="findings-filter.js"></script>\n  <script src="app.js"></script>', () => `<script>${originalScript}</script>`);
  assert.equal(reconstructed, baseline);
});
