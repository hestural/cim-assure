const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { filterFindings } = require('../src/findings-filter.js');

const baseline = fs.readFileSync(path.join(__dirname, '../baseline/cim-assure-eval.html'), 'utf8');
const original = baseline.match(/  function filteredResults\(\) \{[\s\S]*?\n  \}/)[0];
const rows = [
  { id: 1, focus: 'Feeder-A', path: 'voltage', value: 0, message: 'Missing voltage', severity: 'Violation', kind: 'rule', tier: 'blocker', rule: 'Voltage', feature: 'A' },
  { id: 2, focus: 'Feeder-B', path: 'name', value: 'LOW', message: 'Review name', severity: 'Warning', kind: 'structure', tier: 'advisory', rule: 'Name', feature: 'B', triage: { s: 'ack' } },
  { id: 3, focus: 'Feeder-A', severity: 'Info', kind: 'rule', tier: 'info', rule: 'Name', feature: 'A', triage: { s: 'fp' }, source: 'log', logKind: 'mandatory' },
  { id: 4, focus: 'Feeder-C', message: 'Missing mapping', severity: 'Violation', kind: 'structure', tier: 'advisory', rule: 'Mapping', feature: 'C', triage: { s: 'fixed' }, source: 'log', logKind: 'maptocim' },
  { id: 5, message: 'Mandatory value', severity: 'Violation', kind: 'rule', tier: 'blocker', rule: 'Voltage', feature: 'A', triage: { s: '' }, source: 'log', logKind: 'mandatory' }
];
const defaults = { search: '', sev: '', kindFilter: '', featureFilter: null, blockersOnly: false, triageFilter: '', naFilter: '', ruleFilter: new Set() };
const domain = {
  featureFilterHas: id => id === 'A', resultFeatureId: row => row.feature,
  findingTier: row => row.tier, triageOf: row => row.triage, ruleLabel: row => row.rule
};

test('matches the supplied baseline across 7,680 combinations of all filters', () => {
  const context = vm.createContext({ ...domain });
  vm.runInContext(original, context);
  let count = 0;
  for (const search of ['', 'FEEDER', 'missing', '0'])
  for (const sev of ['', 'Violation', 'Warning', 'Info'])
  for (const kindFilter of ['', 'rule', 'structure'])
  for (const featureFilter of [null, new Set(['A'])])
  for (const blockersOnly of [false, true])
  for (const triageFilter of ['', 'new', 'ack', 'fp', 'fixed'])
  for (const naFilter of ['', '__all__', 'mandatory', 'maptocim'])
  for (const ruleFilter of [new Set(), new Set(['Voltage', 'Name'])]) {
    const filters = { search, sev, kindFilter, featureFilter, blockersOnly, triageFilter, naFilter, ruleFilter };
    context.state = { ...filters, results: structuredClone(rows) };
    const expected = Array.from(context.filteredResults(), row => row.id);
    const actual = filterFindings(structuredClone(rows), filters, domain).map(row => row.id);
    assert.deepEqual(actual, expected, JSON.stringify({ ...filters, ruleFilter: [...ruleFilter] }));
    count++;
  }
  assert.equal(count, 7680);
});

test('retains row identity and order without mutating frozen findings', () => {
  const input = rows.map(row => Object.freeze({ ...row }));
  const result = filterFindings(Object.freeze(input), { ...defaults, search: 'feeder' }, domain);
  assert.deepEqual(result.map(row => row.id), [1, 2, 3, 4]);
  assert.equal(result[0], input[0]);
  assert.ok(input.every(row => !Object.hasOwn(row, '_search')));
});

test('search reads updated fields instead of a stale cached index', () => {
  for (const field of ['focus', 'path', 'value', 'message', 'severity']) {
    const row = { [field]: 'old term', _search: 'old term' };
    row[field] = 'new term';
    assert.equal(filterFindings([row], { ...defaults, search: 'new term' }, domain).length, 1);
    assert.equal(filterFindings([row], { ...defaults, search: 'old term' }, domain).length, 0);
    assert.equal(row._search, 'old term');
  }
});

test('empty and missing search fields are handled as in the baseline', () => {
  assert.deepEqual(filterFindings([], defaults, domain), []);
  assert.deepEqual(filterFindings([{}], { ...defaults, search: 'undefined' }, domain), []);
  assert.deepEqual(filterFindings(rows, { ...defaults, search: 'not present' }, domain), []);
});

test('classic-script browser bridge exposes the same filtering behavior', () => {
  const context = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/findings-filter.js'), 'utf8'), context);
  assert.ok(Object.isFrozen(context.CimFindingsFilter));
  assert.deepEqual(Array.from(context.CimFindingsFilter.filterFindings(rows, { ...defaults, sev: 'Warning' }, domain), row => row.id), [2]);
});
