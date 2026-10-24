'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Validator = require('../src/validation/equipment-connectivity.js');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const plain = value => JSON.parse(JSON.stringify(value));
const element = (localName, attributes = {}, children = [], textContent = '') => ({
  localName, children, textContent, getAttribute: name => attributes[name] ?? null
});
const child = (name, value) => element(name, {}, [], value);
function runtime(modern) {
  const source = read(modern ? 'src/app.js' : 'baseline/cim-assure-eval.html');
  const settings = { ruleSource: 'SCIM-2026', enabled: true, calls: 0 };
  const ctx = vm.createContext({ CimEquipmentConnectivityValidator: Validator,
    $: () => ({ value: settings.ruleSource }), ruleEnabled: id => {
      assert.equal(id, 'SCIM-2026-EQUIP-TERMINAL'); settings.calls++; return settings.enabled;
    } });
  vm.runInContext(source.slice(source.indexOf('  const SCIM_EQUIP = '), source.indexOf('  let LINE_MAP_CACHE = ')), ctx);
  return { settings, run(elements) {
    settings.calls = 0; ctx.doc = { getElementsByTagName: name => { assert.equal(name, '*'); return elements; } };
    return plain({ issues: vm.runInContext('runScimEquipTerminal(doc)', ctx), calls: settings.calls });
  } };
}

test('connectivity adapter preserves marker gating and lazy rule-toggle lookup', () => {
  const modern = runtime(true), original = runtime(false);
  for (const source of ['', 'unrelated rules', 'SCIM-2026', 'scim-2026-core-equipment-connectivity', 'scim-2026'])
    for (const enabled of [true, false]) {
      modern.settings.ruleSource = original.settings.ruleSource = source;
      modern.settings.enabled = original.settings.enabled = enabled;
      assert.deepEqual(modern.run([element('Breaker', { mRID: 'B1' })]), original.run([element('Breaker', { mRID: 'B1' })]));
    }
  modern.settings.ruleSource = '';
  assert.equal(modern.run([]).calls, 0);
});

test('connectivity findings retain identifier forms, reference precedence, order and bank exception', () => {
  const modern = runtime(true), original = runtime(false);
  const equipment = [element('Breaker', { mRID: ' attr ' }),
    element('Switch', {}, [child('mRID', ' child ')]),
    element('Fuse', {}, [child('Fuse.mRID', ' qualified ')]),
    element('Ground', { mRID: 'unreferenced' }), element('Breaker'),
    element('Unknown', { mRID: 'ignored' }),
    element('PowerTransformer', { mRID: 'transformer' }, [element('TransformerBank', { ref: 'bank' })]),
    element('PowerTransformer', { mRID: 'transformer-text' }, [child('TransformerBank', ' bank-text ')]),
    element('PowerTransformer', { mRID: 'transformer-missing' }, [child('TransformerBank', 'absent')])];
  const terminals = [element('Terminal', { conductingEquipmentId: ' attr ' }),
    element('Terminal', {}, [child('conductingEquipmentId', 'child')]),
    element('Terminal', {}, [child('Terminal.conductingEquipmentId', 'qualified')]),
    element('Terminal', { conductingEquipmentId: 'bank' }),
    element('Terminal', {}, [child('conductingEquipmentId', 'bank-text')])];
  for (const nodes of [[], equipment, [...equipment, ...terminals], [...terminals, ...equipment],
    [element('Breaker', { mRID: 'primary' }, [child('mRID', 'secondary')]), element('Terminal', { conductingEquipmentId: 'secondary' })]]) {
    const before = plain(nodes);
    assert.deepEqual(modern.run(nodes), original.run(nodes));
    assert.deepEqual(plain(nodes), before);
  }
  assert.deepEqual(modern.run([...equipment, ...terminals]).issues.map(x => x.asset), ['unreferenced', 'transformer-missing']);
  assert.deepEqual(modern.run([]).issues, []);
});

test('connectivity validator loads without DOM and uses its injected equipment policy', () => {
  const ctx = vm.createContext({});
  vm.runInContext(read('src/validation/equipment-connectivity.js'), ctx);
  const validator = new ctx.CimEquipmentConnectivityValidator({ isEquipment: name => name === 'Custom', childText: () => '' });
  const result = validator.validate({ getElementsByTagName: () => [element('Custom', { mRID: 'custom' })] },
    { ruleSource: 'SCIM-2026', enabled: () => true });
  assert.equal(result[0].asset, 'custom');
});

test("shared child-text helper remains available to existing map and tracing callers", () => {
  const line = source => source.split("\n").find(row => row.startsWith("  function scimChildText("));
  assert.ok(line(read("src/app.js")));
  assert.equal(line(read("src/app.js")), line(read("baseline/cim-assure-eval.html")));
});
