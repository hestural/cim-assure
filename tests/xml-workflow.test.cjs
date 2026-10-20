const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const api = require('../src/xml-workflow.js');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const baseline = read('baseline/cim-assure-eval.html');
const mapping = baseline.slice(baseline.indexOf('  function xmlIssueToResult(is) {'), baseline.indexOf('  function runXmlValidation() {'));
const original = baseline.slice(baseline.indexOf('  function runXmlValidation() {'), baseline.indexOf('  function finishXml(ruleCount)'));
const integration = JSON.parse(read('tests/refactors.json')).find(entry => entry.module === 'xml-workflow.js').blocks[0].replacement;
const clone = value => JSON.parse(JSON.stringify(value));

function runtime(code, options = {}) {
  const fields = Object.fromEntries(['dataText', 'xsdText', 'schText', 'dataError', 'xsdError', 'schError'].map(id => [id, {value: '', textContent: 'old error'}]));
  fields.dataText.value = '<model/>';
  fields.xsdText.value = options.schemaSource ?? '<schema/>';
  fields.schText.value = options.ruleSource ?? '<schema/>';
  const calls = [];
  const issue = (family, id, severity = 'error') => ({family, ruleId: id, severity, asset: 'asset-1', message: id});
  const context = vm.createContext({
    CimXmlWorkflow: api, state: {results: [{message:'stale'}]}, SCH_META: clone(options.metadata || []), XSD_MODEL_ERR: options.schemaError || null,
    XSD_CATEGORIES: ['required', 'type'], $: id => fields[id],
    persistSession: () => calls.push('persist'),
    dataDoc: () => { calls.push('parse'); if (options.parseError) throw new Error('invalid XML'); return {document: true}; },
    xsdModel: () => { calls.push('schema'); return options.noSchema ? null : {schema: true}; },
    validateXsd: () => { calls.push('xsd'); if (options.engineError) throw new Error('engine failure'); return [issue('XSD','TYPE')]; },
    runSchematron: () => { calls.push('schematron'); context.SCH_META = [{id:'RULE'}]; return [issue('Schematron','RULE','warning')]; },
    runScimEquipTerminal: () => { calls.push('connectivity'); return options.connectivity ? [issue('Schematron','SCIM-2026-EQUIP-TERMINAL')] : []; },
    buildLineMap: () => { calls.push('lines'); return {'asset-1':17}; },
    equipMissingMridLines: () => [25],
    logFindingsForMerge: () => { calls.push('log'); return [{message:'external log'}]; },
    importedFindingsForMerge: native => { calls.push('imported:' + native.length); return [{message:'imported finding'}]; },
    finishXml: count => { calls.push('finish'); context.count = count; }
  });
  vm.runInContext(mapping + code, context);
  return {
    context, fields, calls,
    run() {
      vm.runInContext('runXmlValidation()', context);
      return clone({findings: context.state.results, ruleCount: context.count, metadata: context.SCH_META,
        errors: ['dataError','xsdError','schError'].map(id => fields[id].textContent), calls});
    }
  };
}

test('real app adapter matches original orchestration across 64 rule/schema/error combinations', () => {
  let count = 0;
  for (const parseError of [false, true])
  for (const noSchema of [false, true])
  for (const schemaSource of ['', '<schema/>'])
  for (const schemaError of [null, 'bad schema'])
  for (const ruleSource of ['', '<schema/>'])
  for (const connectivity of [false, true]) {
    const options = {parseError,noSchema,schemaSource,schemaError,ruleSource,connectivity};
    assert.deepEqual(runtime(integration, options).run(), runtime(original, options).run(), JSON.stringify(options));
    count++;
  }
  assert.equal(count, 64);
});

test('repeated runs discard old native findings and reset absent Schematron metadata', () => {
  const old = runtime(original), modern = runtime(integration);
  assert.deepEqual(modern.run(), old.run());
  for (const run of [old, modern]) run.fields.schText.value = '';
  assert.deepEqual(modern.run(), old.run());
  assert.equal(modern.context.SCH_META.length, 0);
});

test('SCIM rule marker and existing metadata retain original rule-count behavior', () => {
  for (const options of [
    {ruleSource:'<!-- SCIM-2026 -->'},
    {ruleSource:'', connectivity:true, metadata:[{id:'SCIM-2026-EQUIP-TERMINAL'}]}
  ]) assert.deepEqual(runtime(integration, options).run(), runtime(original, options).run());
});

test('engine failures propagate rather than becoming successful empty runs', () => {
  for (const code of [original, integration]) {
    const run = runtime(code, {engineError:true});
    assert.throws(() => run.run(), /engine failure/);
    assert.equal(run.calls.includes('finish'), false);
  }
});

test('workflow preserves finding order and missing-mRID source-line overrides', () => {
  const issues = [{ruleId:'SCIM-2026-MRID',asset:'a'}, {ruleId:'SCIM-2026-MRID',asset:'b'}, {ruleId:'OTHER',asset:'c'}];
  const workflow = new api.XmlValidationWorkflow({
    parseDocument: () => ({}), xsd: {validate: () => ({issues,ruleCount:2,error:''})},
    schematron: {validate: () => ({issues:[],ruleCount:1})},
    lineMap: () => ({a:7,b:8,c:9}), missingMridLines: () => [31],
    toFinding: issue => ({path:issue.ruleId,line:issue.line}), mergeFindings: findings => findings
  });
  assert.deepEqual(workflow.run({dataText:'',xsdText:'',schText:''}), {
    findings:[{path:'SCIM-2026-MRID',line:31},{path:'SCIM-2026-MRID',line:8},{path:'OTHER',line:9}],
    ruleCount:3,errors:{data:'',xsd:''}
  });
});

test('workflow module loads without DOM or Node globals', () => {
  const context = vm.createContext({});
  vm.runInContext(read('src/xml-workflow.js'), context);
  assert.equal(typeof context.CimXmlWorkflow.XmlValidationWorkflow, 'function');
  assert.equal(typeof context.CimXmlWorkflow.XsdValidator, 'function');
  assert.equal(typeof context.CimXmlWorkflow.SchematronValidator, 'function');
});
