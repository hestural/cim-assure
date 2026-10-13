const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
test('supplied RiskResult fixture files retain their imported bytes', () => {
  const root = path.join(__dirname, 'fixtures/risk-results');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  assert.equal(Object.keys(manifest).length, 3);
  for (const [name, hash] of Object.entries(manifest)) {
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root, name))).digest('hex'), hash, name);
  }
});
