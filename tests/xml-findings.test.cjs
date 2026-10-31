'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const XmlFindingMapper = require('../src/validation/xml-findings.js');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const block = (s, a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));
const plain = value => JSON.parse(JSON.stringify(value));
function runtime(modern) {
  const source = read(modern ? 'src/app.js' : 'baseline/cim-assure-eval.html');
  const context = vm.createContext({ CimXmlFindingMapper: XmlFindingMapper });
  vm.runInContext('let DATA_GEN = 0;\n' +
    block(source, '  function dataDocKey(', '\n') + '\n' +
    block(source, '  const SCIM_EQUIP = ', '\n') + '\n' +
    block(source, '  let LINE_MAP_CACHE = ', '  function detectMode(') +
    block(source, '  function xmlIssueToResult(', modern ? '  const xmlWorkflow = ' : '  function runXmlValidation() {'), context);
  return { call(name, input) { context.input = input; return vm.runInContext(name + '(input)', context); },
    reset() { vm.runInContext('LINE_MAP_CACHE = null; LINE_MAP_KEY = "";', context); },
    nextGeneration() { vm.runInContext('DATA_GEN++;', context); } };
}

test('source line lookup and shared adapter cache preserve baseline behavior', () => {
  const modern = runtime(true), original = runtime(false);
  const examples = ['', '<x id="a"/>\n<x rdf:ID="b"/>\n<mRID> c </mRID>\n<x id="a"/>',
    '<c:mRID> prefixed </c:mRID>\r\n<x id="prefixed"/>\r\n<mRID> </mRID>',
    '<x id="constructor"/>\n<x id="__proto__"/>\n<x id="toString"/>',
    '<x id="a" rdf:ID="b"/><mRID>c</mRID>'];
  for (const source of examples) {
    const actual = modern.call('buildLineMap', source);
    assert.deepEqual(plain(actual), plain(original.call('buildLineMap', source)));
    assert.strictEqual(modern.call('buildLineMap', source), actual);
    modern.nextGeneration(); original.nextGeneration();
    const fresh = modern.call('buildLineMap', source);
    assert.notStrictEqual(fresh, actual);
    assert.deepEqual(plain(fresh), plain(original.call('buildLineMap', source)));
    modern.reset(); original.reset();
    assert.notStrictEqual(modern.call('buildLineMap', source), fresh);
    assert.deepEqual(plain(modern.call('buildLineMap', source)), plain(original.call('buildLineMap', source)));
  }
});

test('equipment empty-mRID locations match original nested and inline handling', () => {
  const modern = runtime(true), original = runtime(false);
  for (const source of ['', '<Breaker>\n<mRID/>\n<mRID> </mRID>\n<mRID>valid</mRID>\n</Breaker>',
    '<c:PowerTransformer>\r\n<c:mRID />\r\n<Other>\r\n<mRID/>\r\n</Other>\r\n<c:mRID></c:mRID>\r\n</c:PowerTransformer>',
    '<Unknown>\n<mRID/>\n</Unknown>\n<Breaker><mRID/></Breaker>']) {
    assert.deepEqual(plain(modern.call('equipMissingMridLines', source)), plain(original.call('equipMissingMridLines', source)));
  }
  assert.deepEqual(plain(modern.call('equipMissingMridLines', '<Breaker>\n<mRID/>\n</Breaker>')), [2]);
});

test('finding records preserve severity, family, fallback and line semantics without mutating input', () => {
  const modern = runtime(true), original = runtime(false);
  for (const severity of ['error', 'warning', 'info', undefined])
    for (const family of ['Schematron', 'XSD', undefined])
      for (const line of [undefined, null, 0, 12])
        for (const asset of ['', 'asset-1']) {
          const issue = { severity, family, line, asset, ruleId: asset ? 'R1' : '', message: 'Finding text' };
          const before = { ...issue };
          assert.deepEqual(plain(modern.call('xmlIssueToResult', issue)), plain(original.call('xmlIssueToResult', issue)));
          assert.deepEqual(issue, before);
        }
});

test('mapper loads as a browser global without document or page state', () => {
  const context = vm.createContext({});
  vm.runInContext(read('src/validation/xml-findings.js'), context);
  assert.equal(typeof context.CimXmlFindingMapper, 'function');
  const mapper = new context.CimXmlFindingMapper({ isEquipment: name => name === 'Custom' });
  assert.deepEqual(plain(mapper.missingMridLines('<Custom>\n<mRID/>\n</Custom>')), [2]);
});
