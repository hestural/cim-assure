/* Browser-only integration harness; never included by the application.
 *
 * Manual use: open tests/browser-regression.html and click "Run regression".
 * Automated use: tests/browser-regression.test.cjs opens the page with
 * ?autorun=1 in a headless browser and receives the result via POST /__report.
 */
'use strict';
const report = document.querySelector('#report');
const button = document.querySelector('#run');

// Deliberately invalid inputs. Each one breaks exactly one of the three files.
const MALFORMED = {
  xml: '<RiskResults><unclosed></RiskResults>',
  xsd: '<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema"><xs:element name="broken">',
  schematron: '<schema xmlns="http://purl.oclc.org/dsdl/schematron"><pattern><rule context="x"><assert test="(">broken</assert></rule></pattern></schema>'
};

function check(ok, message) { if (!ok) throw new Error(message); }
async function textFile(name) {
  const response = await fetch('fixtures/risk-results/' + name);
  check(response.ok, 'Could not load fixture ' + name);
  return response.text();
}
function loadApp(url) {
  return new Promise((resolve, reject) => {
    const frame = document.createElement('iframe');
    frame.title = url.includes('baseline') ? 'Original application' : 'Modernized application';
    const timer = setTimeout(() => reject(new Error('Application load timed out: ' + url)), 30000);
    frame.onload = () => { clearTimeout(timer); resolve(frame.contentWindow); };
    frame.src = url;
    document.querySelector('#frames').append(frame);
  });
}
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  return value;
}
function equal(a, b, label) { check(JSON.stringify(canonical(a)) === JSON.stringify(canonical(b)), label + ' differs from the baseline'); }
async function loadFileThroughInput(win, inputId, editorId, name, text) {
  const transfer = new win.DataTransfer();
  transfer.items.add(new win.File([text], name, { type: 'application/xml' }));
  const input = win.document.getElementById(inputId);
  input.files = transfer.files;
  input.dispatchEvent(new win.Event('change', { bubbles: true }));
  const deadline = Date.now() + 10000;
  while (win.document.getElementById(editorId).value !== text || input.value !== '') {
    check(Date.now() < deadline, 'File input did not load ' + name);
    await new Promise(resolve => setTimeout(resolve, 20));
  }
}
function captureExport(win, buttonId) {
  return new Promise((resolve, reject) => {
    const original = win.downloadBlob;
    const timer = setTimeout(() => { win.downloadBlob = original; reject(new Error(buttonId + ' produced no download')); }, 10000);
    win.downloadBlob = (blob, name) => { clearTimeout(timer); win.downloadBlob = original; resolve({blob, name}); };
    win.document.getElementById(buttonId).click();
  });
}
function restoreStorage(saved) {
  localStorage.clear();
  for (const [key, value] of saved) localStorage.setItem(key, value);
}
async function errorAndRecoveryCases(win, inputs) {
  const doc = win.document, cases = {};
  const snapshot = () => ({ findings: JSON.parse(JSON.stringify(win.filteredResults())),
    errors: ['dataError', 'xsdError', 'schError'].map(id => doc.getElementById(id).textContent),
    coverage: doc.getElementById('checkCount').textContent });
  await loadFileThroughInput(win, 'dataFile', 'dataText', 'broken.xml', '<broken>');
  cases.malformedXml = snapshot();
  check(cases.malformedXml.findings.some(row => row.path === 'XML-PARSE'), 'Malformed XML did not report a parse failure');
  await loadFileThroughInput(win, 'dataFile', 'dataText', 'UseCase1-RiskResults.xml', inputs.dataText);
  await loadFileThroughInput(win, 'schemaFile', 'xsdText', 'broken.xsd', '<broken>');
  cases.malformedXsd = snapshot();
  check(cases.malformedXsd.findings.some(row => row.path === 'XSD-SCHEMA'), 'Malformed XSD did not report a schema failure');
  await loadFileThroughInput(win, 'schemaFile', 'xsdText', 'RiskResult.xsd', inputs.xsdText);
  await loadFileThroughInput(win, 'schFile', 'schText', 'broken.sch', '<broken>');
  cases.malformedSchematron = snapshot();
  check(cases.malformedSchematron.findings.some(row => /Could not compile\/run Schematron/.test(row.message)), 'Malformed Schematron did not report an engine notice');
  await loadFileThroughInput(win, 'schemaFile', 'xsdText', 'empty.xsd', '');
  await loadFileThroughInput(win, 'schFile', 'schText', 'empty.sch', '');
  cases.noRules = snapshot();
  await loadFileThroughInput(win, 'schemaFile', 'xsdText', 'RiskResult.xsd', inputs.xsdText);
  await loadFileThroughInput(win, 'schFile', 'schText', 'sce-riskresult-redflags.sch', inputs.schText);
  doc.getElementById('validateBtn').click();
  cases.recovered = snapshot();
  check(cases.recovered.findings.length === 3 && cases.recovered.findings.every(row => row.severity === 'Warning'), 'Recovery did not restore the three warnings');
  check(cases.recovered.errors.every(value => value === ''), 'Recovery retained a stale error');
  return cases;
}
function copy(value) { return JSON.parse(JSON.stringify(value)); }
// The fields that identify a finding for reviewers: rule, severity, asset and message.
function identity(row) { return { rule: row.path, severity: row.severity, focus: row.focus, message: row.message }; }

// Loads the three inputs into the real editors and runs the application's own validation.
async function validate(win, inputs) {
  check(typeof win.runValidation === 'function', 'Application did not initialize');
  const doc = win.document;
  check(!!doc.querySelector('#dataText'), 'Application unavailable (check evaluation expiry)');
  await loadFileThroughInput(win, 'dataFile', 'dataText', 'UseCase1-RiskResults.xml', inputs.dataText);
  await loadFileThroughInput(win, 'schemaFile', 'xsdText', 'RiskResult.xsd', inputs.xsdText);
  await loadFileThroughInput(win, 'schFile', 'schText', 'sce-riskresult-redflags.sch', inputs.schText);
  doc.getElementById('validateBtn').click();
  return {
    rows: copy(win.filteredResults()),
    coverage: doc.querySelector('#checkCount').textContent,
    errors: Object.fromEntries(['dataError', 'xsdError', 'schError'].map(id => [id, doc.getElementById(id).textContent]))
  };
}

// Valid inputs: findings, severity filters, coverage, and the CSV/JSON exports.
async function exerciseValid(win, inputs) {
  const run = await validate(win, inputs);
  const rows = run.rows;
  check(rows.length > 0, 'Expected nonempty results from the supplied red-flag dataset');
  check(!rows.some(row => /Could not compile\/run Schematron|Validation error:/i.test(row.message || '')), 'Validation engine error; parity would not demonstrate working validation');
  check(rows.length === 3 && rows.every(row => row.severity === 'Warning'), 'Expected the recorded three warnings');
  check(run.coverage === '13/13', 'Expected all 13 rules to run');
  check(Object.values(run.errors).every(text => text === ''), 'Valid inputs must not show input errors');
  const doc = win.document;
  const snapshot = { rows, filters: {}, coverage: run.coverage };
  snapshot.docx = Array.from(win.buildDocx({ title: 'Regression & <XML> 中文', subtitle: 'Export compatibility', blocks: [] }));
  check(snapshot.docx.length > 100, 'DOCX builder produced no package');
  snapshot.csvModels = ['id,name\n1,"Breaker, A"\n2,"line\nbreak"', 'id;name\r\n1;Café', 'id\tname\n1\t中文', 'id|name\n1|Main'].map(text => {
    const model = win.parseCsvModel(text);
    check(model.tables.length === 1 && model.tables[0].rows.length > 0, 'CSV model import produced no rows');
    return JSON.parse(JSON.stringify(model));
  });
  for (const severity of ['Violation', 'Warning', 'Info', '']) {
    const select = doc.querySelector('#sevFilter');
    select.value = severity;
    select.dispatchEvent(new win.Event('change', { bubbles: true }));
    snapshot.filters[severity || 'all'] = copy(win.filteredResults());
  }
  {
    // Exercise wired buttons; capture only the final download side effect.
    let download = await captureExport(win, 'exportCsvBtn');
    snapshot.csv = (await download.blob.text()).replace(/^"Generated","[^"]*"\r?$/m, '"Generated","<runtime timestamp>"');
    download = await captureExport(win, 'exportBtn');
    const json = JSON.parse(await download.blob.text());
    // Run metadata includes wall-clock timestamps. Compare the full findings
    // payload and export scope/counts, leaving provenance metadata out explicitly.
    snapshot.json = { conforms: json.conforms, scope: json.scope, total: json.total, exported: json.exported, results: json.results };
  }
  snapshot.errorCases = await errorAndRecoveryCases(win, inputs);
  return snapshot;
}

function summarizeValid(snapshot) {
  return {
    coverage: snapshot.coverage,
    severityCounts: Object.fromEntries(['Violation', 'Warning', 'Info'].map(s => [s, snapshot.filters[s].length])),
    findings: snapshot.rows.map(identity),
    jsonExported: snapshot.json.exported,
    csvRows: snapshot.rows.filter(row => snapshot.csv.includes(row.message.replace(/"/g, '""'))).length
  };
}
function summarizeError(run) {
  return { findings: run.rows.map(identity), errors: run.errors };
}

// Calls the application's parse functions directly with the real browser
// DOMParser. In src/ these delegate to the classes in src/parsers/; in the
// baseline they are the original functions. Maps of DOM nodes are reduced to
// their keys because nodes from two frames cannot be compared by identity.
function parserSnapshot(win, fixtures) {
  const attempt = run => { try { return { value: copy(run()) }; } catch (error) { return { error: error.message }; } };
  const model = m => ({
    complexTypes: [...m.complexTypes.keys()], simpleTypes: [...m.simpleTypes], globalEls: [...m.globalEls.keys()],
    groupDefs: [...m.groupDefs.keys()], attrGroupDefs: [...m.attrGroupDefs.keys()], targetNs: m.targetNs, effCacheSize: m.effCache.size
  });
  const targetNs = (fixtures.xsdText.match(/targetNamespace\s*=\s*["']([^"']+)["']/) || [])[1] || '';
  return {
    usesParserClasses: ['CimXmlParser', 'CimXsdParser', 'CimSchematronParser'].every(name => typeof win[name] === 'function'),
    xml: attempt(() => win.parseXmlDoc(fixtures.dataText).getElementsByTagName('*').length),
    malformedXml: attempt(() => win.parseXmlDoc(MALFORMED.xml)),
    xsd: attempt(() => model(win.parseXsdModel(fixtures.xsdText))),
    malformedXsd: attempt(() => model(win.parseXsdModel(MALFORMED.xsd))),
    schematron: attempt(() => win.compileSchematron(fixtures.schText, targetNs)),
    schematronWithoutNamespace: attempt(() => win.compileSchematron(fixtures.schText, '')),
    malformedSchematron: attempt(() => win.compileSchematron('<schema xmlns="http://purl.oclc.org/dsdl/schematron"><pattern>', ''))
  };
}

// Runs every case against one application, in order, in the same frame.
async function exerciseApp(win, fixtures) {
  const parsers = parserSnapshot(win, fixtures);
  const valid = await exerciseValid(win, fixtures);
  const malformedXml = await validate(win, { ...fixtures, dataText: MALFORMED.xml });
  const malformedXsd = await validate(win, { ...fixtures, xsdText: MALFORMED.xsd });
  const malformedSchematron = await validate(win, { ...fixtures, schText: MALFORMED.schematron });
  const connectivity = [];
  const connectivitySource = '<schema xmlns="http://purl.oclc.org/dsdl/schematron"><!-- SCIM-2026 --></schema>';
  for (const dataText of [
    '<Model><Breaker mRID="missing"/><PowerTransformer mRID="transformer"><TransformerBank ref="bank"/></PowerTransformer><Terminal conductingEquipmentId="bank"/></Model>',
    '<Model><Breaker><mRID>connected</mRID></Breaker><Terminal><Terminal.conductingEquipmentId>connected</Terminal.conductingEquipmentId></Terminal></Model>',
    '<Model/>'
  ]) connectivity.push(await validate(win, { dataText, xsdText: '', schText: connectivitySource }));
  const connectivityRows = connectivity[0].rows.filter(row => row.path === 'SCIM-2026-EQUIP-TERMINAL');
  check(connectivityRows.length === 1 && connectivityRows[0].focus === 'missing', 'SCIM missing-terminal or transformer-bank behavior changed');
  check(connectivity.slice(1).every(run => !run.rows.some(row => row.path === 'SCIM-2026-EQUIP-TERMINAL')), 'SCIM findings survived a connected or empty run');
  const recovery = await exerciseValid(win, fixtures);
  return { parsers, valid, malformedXml, malformedXsd, malformedSchematron, connectivity, recovery };
}

async function runRegression() {
  document.querySelector('#frames').replaceChildren();
  const savedStorage = Object.entries(localStorage);
  try {
    const [dataText, xsdText, schText] = await Promise.all([
      textFile('UseCase1-RiskResults.xml'), textFile('RiskResult.xsd'), textFile('sce-riskresult-redflags.sch')
    ]);
    const fixtures = { dataText, xsdText, schText };
    // Sequential execution makes failures attributable to one version.
    const baseline = await exerciseApp(await loadApp('../baseline/cim-assure-eval.html'), fixtures);
    document.querySelector('#frames').replaceChildren();
    restoreStorage(savedStorage);
    const current = await exerciseApp(await loadApp('../src/'), fixtures);
    check(current.parsers.usesParserClasses, 'src/ did not load the parser classes');
    check(!baseline.parsers.usesParserClasses, 'baseline unexpectedly defines the parser classes');
    for (const key of Object.keys(current.parsers).filter(key => key !== 'usesParserClasses')) {
      equal(baseline.parsers[key], current.parsers[key], 'parser output ' + key);
    }
    for (const key of ['rows', 'filters', 'coverage', 'csv', 'json', 'docx', 'csvModels', 'errorCases']) {
      equal(baseline.valid[key], current.valid[key], key);
      equal(baseline.recovery[key], current.recovery[key], 'recovery ' + key);
    }
    for (const key of ['malformedXml', 'malformedXsd', 'malformedSchematron']) {
      equal(baseline[key], current[key], key);
      check(current[key].rows.length > 0, key + ' produced no finding');
    }
    equal(baseline.connectivity, current.connectivity, 'SCIM connectivity and repeated-run recovery');
    const { parsers } = current;
    return {
      parsers: {
        usesParserClasses: parsers.usesParserClasses,
        xmlElements: parsers.xml.value,
        malformedXmlRejected: Boolean(parsers.malformedXml.error),
        xsdTargetNs: parsers.xsd.value.targetNs,
        xsdGlobalElements: parsers.xsd.value.globalEls,
        xsdComplexTypes: parsers.xsd.value.complexTypes.length,
        xsdSimpleTypes: parsers.xsd.value.simpleTypes.length,
        malformedXsdRejected: Boolean(parsers.malformedXsd.error),
        schematronRules: parsers.schematron.value.meta.map(m => m.id + ' (' + m.severity + ')'),
        schematronEnabled: parsers.schematron.value.enabledIds,
        malformedSchematronRejected: Boolean(parsers.malformedSchematron.error)
      },
      valid: summarizeValid(current.valid),
      malformedXml: summarizeError(current.malformedXml),
      malformedXsd: summarizeError(current.malformedXsd),
      malformedSchematron: summarizeError(current.malformedSchematron),
      recovery: summarizeValid(current.recovery),
      comparisons: ['file input handlers and Validate/export buttons', 'DOCX builder bytes', 'four CSV model imports', 'absent rules and file input error recovery', 'parser output: XML, XSD model, compiled Schematron XSLT and metadata, including malformed input', 'all findings', 'four severity filter states', 'rule coverage', 'CSV bytes', 'JSON findings and counts',
        'malformed XML, XSD and Schematron findings and error text', 'SCIM connectivity and transformer-bank exception', 'recovery with valid inputs'],
      exclusions: ['CSV Generated timestamp', 'JSON run metadata', 'HTML/DOCX report rendering', 'file-picker interaction', 'large-model performance']
    };
  } finally {
    document.querySelector('#frames').replaceChildren();
    restoreStorage(savedStorage);
  }
}

async function sendReport(result) {
  await fetch('/__report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(result) });
}

button.onclick = async () => {
  button.disabled = true;
  report.className = '';
  report.textContent = 'Loading both applications and supplied fixtures…';
  try {
    const summary = await runRegression();
    report.className = 'pass';
    report.textContent = 'PASS — baseline and src match\n' + JSON.stringify(summary, null, 2);
  } catch (error) {
    report.className = 'fail';
    report.textContent = 'FAIL — ' + error.message;
  } finally { button.disabled = false; }
};

if (new URLSearchParams(location.search).has('autorun')) {
  runRegression()
    .then(summary => sendReport({ ok: true, summary }))
    .catch(error => sendReport({ ok: false, error: String((error && error.stack) || error) }));
}
