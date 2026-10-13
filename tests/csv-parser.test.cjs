const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { originalComponent } = require('./helpers/baseline.cjs');
const current = require('../src/csv-parser.js');
const original = originalComponent('csv-parser.js', ['csvDelimiter', 'parseCsvRows']);
const plain = value => JSON.parse(JSON.stringify(value));

test('CSV parsing matches original for delimiters, quoting, BOM, Unicode and malformed input', () => {
  const corpus = ['', '\n\r\n', '  ', ',', 'a,b,', 'a;b\n1;2', 'a\tb\n1\t2', 'a|b\n1|2',
    '\ufeffa,b\r\n1,2\r\n', 'a,"b,b"\n"line\nbreak","say ""hi"""', 'café,中文,😀',
    '"unterminated', '"a"tail,b', '"",', '""', 'a\rb,c', '\r', '"\r\n",x',
    'a,b;c|d\te', '"a;b;c",d\n1,2', 'a,b\n\n , \n1,2'];
  for (const text of corpus) {
    assert.equal(current.csvDelimiter(text), original.csvDelimiter(text));
    for (const delimiter of [',', ';', '\t', '|', undefined]) {
      assert.deepEqual(current.parseCsvRows(text, delimiter), plain(original.parseCsvRows(text, delimiter)));
    }
  }
});

test('generated quoted CSV round-trips and matches the original across four separators', () => {
  const cells = ['plain', '', 'a,b;c|d\te', 'line\nbreak', 'CR\r\nLF', 'say "hi"', '中文 😀', '0', ' spaced '];
  for (const delimiter of [',', ';', '\t', '|']) {
    for (let seed = 0; seed < 100; seed++) {
      const rows = Array.from({length: 1 + seed % 8}, (_, r) => Array.from({length: 2 + seed % 5}, (_, c) => cells[(seed + r * 3 + c * 7) % cells.length]));
      const text = (seed % 2 ? '\ufeff' : '') + rows.map(row => row.map(cell => '"' + cell.replace(/"/g, '""') + '"').join(delimiter)).join(seed % 3 ? '\n' : '\r\n') + (seed % 2 ? '\n' : '');
      assert.deepEqual(current.parseCsvRows(text, delimiter), rows);
      assert.deepEqual(current.parseCsvRows(text, delimiter), plain(original.parseCsvRows(text, delimiter)));
      assert.equal(current.csvDelimiter(text), original.csvDelimiter(text));
    }
  }
});

test('preserves delimiter ties and permissive parsing instead of changing import policy', () => {
  assert.equal(current.csvDelimiter('a;b,c'), ',');
  assert.equal(current.csvDelimiter('single column'), ',');
  assert.deepEqual(current.parseCsvRows('a,"unterminated', ','), [['a', 'unterminated']]);
  assert.deepEqual(current.parseCsvRows('\n  \n1,2\n', ','), [['1', '2']]);
});

test('CSV component loads as a classic script without Node globals', () => {
  const context = vm.createContext({});
  vm.runInContext(fs.readFileSync(require.resolve('../src/csv-parser.js'), 'utf8'), context);
  assert.equal(context.CimCsv.csvDelimiter('a;b'), ';');
  assert.deepEqual(plain(context.CimCsv.parseCsvRows('a,b\n1,2', ',')), [['a','b'], ['1','2']]);
});
