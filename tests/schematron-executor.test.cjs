'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const SchematronExecutor = require('../src/validation/schematron-executor.js');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const baseline = read('baseline/cim-assure-eval.html');
const app = read('src/app.js');
const block = (source, start, end) => source.slice(source.indexOf(start), source.indexOf(end, source.indexOf(start)));
const title = source => source.split('\n').find(line => line.startsWith('  function ruleTitleFor('));
const original = title(baseline) + '\n' + block(baseline, '  function runSchematron(xmlDoc)', '  const SCIM_EQUIP = ');
const current = title(app) + '\n' + block(app, '  const schematronExecutor = ', '  const SCIM_EQUIP = ');
const clone = value => JSON.parse(JSON.stringify(value));
const node = (attributes, textContent = '') => ({ getAttribute: name => attributes[name] ?? null, textContent });

function runtime(code) {
  const options = { failAt: null, empty: false, ruleSource: 'rules', schemaSource: '<schema targetNamespace="urn:test"/>' };
  const calls = [];
  const step = name => { calls.push(name); if (options.failAt === name) throw new Error(name + ' failed'); };
  const context = vm.createContext({
    CimSchematronExecutor: SchematronExecutor, document: { hostDocument: true },
    SCH_META: [{ id: 'stale', title: 'Stale metadata' }], SCH_MATCHES: { stale: 99 }, SCH_ENABLED_IDS: ['stale'],
    XSD_CATEGORIES: [{ id: 'XSD-TYPE', title: 'Original schema title' }],
    $: id => ({ value: id === 'xsdText' ? options.schemaSource : options.ruleSource }),
    compileSchematron: (source, namespace) => {
      step('compile'); calls.push([source, namespace]);
      return { xslt: '<stylesheet/>', meta: options.empty ? [] : [{ id: 'R1', title: 'Current rule title' }], enabledIds: options.empty ? [] : ['R1', 'XSD-TYPE'] };
    },
    parseXmlDoc: text => { step('parse'); assert.equal(text, '<stylesheet/>'); return { stylesheet: true }; },
    XSLTProcessor: class {
      constructor() { step('construct'); }
      importStylesheet(sheet) { step('import'); assert.equal(sheet.stylesheet, true); }
      transformToFragment(doc, host) {
        step('transform'); assert.equal(doc.xml, true); assert.equal(host.hostDocument, true);
        if (options.failAt === 'null-fragment') return null;
        return { querySelectorAll: selector => {
          step(selector);
          if (options.empty) return [];
          if (selector === 'matched') return [node({ ids: 'R1|XSD-TYPE|' }), node({ ids: 'R1' }), node({})];
          return [node({ id: 'R1', severity: 'warning', asset: 'asset-1', layer: 'custom' }, '  Message\n with\t spaces '),
            node({ id: 'XSD-TYPE' }, 'schema title wins'), node({ id: 'unknown' }, 'fallback title')];
        } };
      }
    }
  });
  vm.runInContext(code, context);
  return { options, run() {
    calls.length = 0;
    const issues = vm.runInContext('runSchematron({ xml: true })', context);
    return clone({ issues, metadata: context.SCH_META, matches: context.SCH_MATCHES, enabledIds: context.SCH_ENABLED_IDS, calls });
  } };
}

test('real Schematron adapter matches baseline findings, titles, metadata, coverage and engine calls', () => {
  const modern = runtime(current), old = runtime(original);
  const actual = modern.run();
  assert.deepEqual(actual, old.run());
  assert.equal(actual.issues[0].ruleTitle, 'Current rule title');
  assert.equal(actual.issues[0].message, 'Message with spaces');
  assert.equal(actual.issues[1].ruleTitle, 'Original schema title');
  assert.equal(actual.issues[2].ruleTitle, 'unknown');
  assert.deepEqual(actual.matches, { R1: 2, 'XSD-TYPE': 1 });
});

test('each execution failure clears previous rule state and recovers exactly like the baseline', () => {
  for (const failAt of ['compile', 'construct', 'parse', 'import', 'transform', 'matched', 'finding', 'null-fragment']) {
    const modern = runtime(current), old = runtime(original);
    assert.deepEqual(modern.run(), old.run());
    modern.options.failAt = old.options.failAt = failAt;
    const failed = modern.run();
    assert.deepEqual(failed, old.run(), failAt);
    assert.deepEqual(failed.metadata, []); assert.equal(failed.matches, null);
    assert.deepEqual(failed.enabledIds, []); assert.equal(failed.issues[0].ruleId, 'SCH-ERROR');
    modern.options.failAt = old.options.failAt = null;
    assert.deepEqual(modern.run(), old.run(), 'recovery: ' + failAt);
  }
});

test('empty runs and schema namespace lookup retain baseline behavior across changing sources', () => {
  const modern = runtime(current), old = runtime(original);
  for (const schemaSource of ['', null, '<schema targetNamespace=\'urn:single\'/>', ' '.repeat(8000) + '<schema targetNamespace="ignored"/>']) {
    modern.options.schemaSource = old.options.schemaSource = schemaSource;
    assert.deepEqual(modern.run(), old.run());
  }
  modern.options.empty = old.options.empty = true;
  const actual = modern.run();
  assert.deepEqual(actual, old.run());
  assert.deepEqual(actual.issues, []); assert.deepEqual(actual.matches, {});
  assert.deepEqual(actual.metadata, []); assert.deepEqual(actual.enabledIds, []);
});

test('classic script exposes the executor without accessing browser globals until execution', () => {
  const context = vm.createContext({});
  vm.runInContext(read('src/validation/schematron-executor.js'), context);
  assert.equal(typeof context.CimSchematronExecutor, 'function');
});
