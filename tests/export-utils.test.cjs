const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { originalComponent } = require('./helpers/baseline.cjs');
const current = require('../src/export-utils.js');
const original = originalComponent('export-utils.js', ['xesc', 'zipStore', 'csvCell']);

test('XML escaping and CSV cells match original edge cases and generated strings', () => {
  const values = [null, undefined, '', 0, false, NaN, Infinity, -3.5,
    '&<>"\'\n\t\r', 'café 中文 😀', '=SUM(A1)', '+cmd', '-cmd', '@cmd', '\tcmd', '\rcmd',
    '-1', '+1.5', '1e3', ' leading space', '"quoted",value', ...Array.from({length: 256}, (_, i) => String.fromCharCode(i))];
  for (let i = 0; i < 500; i++) values.push(Array.from({length: 20}, (_, j) => String.fromCharCode((i * 37 + j * 113) % 1024)).join(''));
  for (const value of values) {
    assert.equal(current.xesc(value), original.xesc(value));
    assert.equal(current.csvCell(value), original.csvCell(value));
  }
  assert.equal(current.xesc('&<>"\u0000\u0001\t\n'), '&amp;&lt;&gt;&quot;\t\n');
  assert.equal(current.csvCell('=SUM(A1)'), '"\'=SUM(A1)"');
  assert.equal(current.csvCell('-12.5'), '"-12.5"');
  assert.equal(current.csvCell('a"b'), '"a""b"');
});

test('ZIP archive bytes match original for text, binary, empty and Unicode entries', () => {
  const cases = [[], [{name:'empty.txt', text:''}], [{name:'word/document.xml', text:'<w>Résumé 中文 😀</w>'}],
    [{name:'data.bin', data:Uint8Array.from({length:256}, (_, i) => i)}, {name:'中文.txt', text:'hello'}]];
  for (let count = 1; count <= 40; count++) cases.push(Array.from({length:count}, (_, i) => ({name:`folder/${i}.txt`, text:'value &<>'.repeat(i)})));
  for (const files of cases) {
    const before = structuredClone(files);
    assert.deepEqual(current.zipStore(files), original.zipStore(files));
    assert.deepEqual(current.zipStore(files), current.zipStore(files), 'deterministic archive');
    assert.deepEqual(files, before, 'inputs unchanged');
  }
});

test('ZIP headers describe a readable stored member with the standard CRC32 vector', () => {
  const bytes = Buffer.from(current.zipStore([{name:'test.txt', text:'123456789'}]));
  assert.equal(bytes.readUInt32LE(0), 0x04034b50);
  assert.equal(bytes.readUInt16LE(8), 0, 'STORE method');
  assert.equal(bytes.readUInt32LE(14), 0xcbf43926, 'known CRC32');
  assert.equal(bytes.readUInt32LE(18), 9);
  assert.equal(bytes.readUInt32LE(22), 9);
  const nameLength = bytes.readUInt16LE(26);
  assert.equal(bytes.subarray(30, 30 + nameLength).toString(), 'test.txt');
  assert.equal(bytes.subarray(30 + nameLength, 39 + nameLength).toString(), '123456789');
  const central = 39 + nameLength;
  assert.equal(bytes.readUInt32LE(central), 0x02014b50);
  assert.equal(bytes.readUInt32LE(central + 16), 0xcbf43926);
  assert.equal(bytes.readUInt32LE(central + 42), 0, 'local header offset');
  const end = bytes.length - 22;
  assert.equal(bytes.readUInt32LE(end), 0x06054b50);
  assert.equal(bytes.readUInt16LE(end + 10), 1);
  assert.equal(bytes.readUInt32LE(end + 16), central);
});

test('classic-script bridge exposes export utilities without Node globals', () => {
  const context = vm.createContext({TextEncoder});
  vm.runInContext(fs.readFileSync(require.resolve('../src/export-utils.js'), 'utf8'), context);
  assert.equal(context.CimExportUtils.xesc('&'), '&amp;');
  assert.equal(context.CimExportUtils.csvCell('abc'), '"abc"');
  assert.equal(context.CimExportUtils.zipStore([]).length, 22);
});
