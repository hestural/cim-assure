/* Browser-only integration harness; never included by the application. */
'use strict';
const report = document.querySelector('#report');
const button = document.querySelector('#run');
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
async function exercise(win, inputs) {
  check(typeof win.runValidation === 'function', 'Application did not initialize');
  const doc = win.document;
  check(!!doc.querySelector('#dataText'), 'Application unavailable (check evaluation expiry)');
  for (const [id, value] of Object.entries(inputs)) doc.getElementById(id).value = value;
  win.setMode('xml', false);
  await win.runValidation();
  const rows = JSON.parse(JSON.stringify(win.filteredResults()));
  check(rows.length > 0, 'Expected nonempty results from the supplied red-flag dataset');
  check(!rows.some(row => /Could not compile\/run Schematron|Validation error:/i.test(row.message || '')), 'Validation engine error; parity would not demonstrate working validation');
  const snapshot = { rows, filters: {}, coverage: doc.querySelector('#checkCount').textContent };
  snapshot.docx = Array.from(win.buildDocx({ title: 'Regression & <XML> 中文', subtitle: 'Export compatibility', blocks: [] }));
  check(snapshot.docx.length > 100, 'DOCX builder produced no package');
  snapshot.csvModels = ['id,name\n1,"Breaker, A"\n2,"line\nbreak"', 'id;name\r\n1;Café', 'id\tname\n1\t中文', 'id|name\n1|Main'].map(text => {
    const model = win.parseCsvModel(text);
    check(model.tables.length === 1 && model.tables[0].rows.length > 0, 'CSV model import produced no rows');
    return JSON.parse(JSON.stringify(model));
  });
  check(rows.length === 3 && rows.every(row => row.severity === 'Warning'), 'Expected the recorded three warnings');
  check(snapshot.coverage === '13/13', 'Expected all 13 rules to run');
  for (const severity of ['Violation', 'Warning', 'Info', '']) {
    const select = doc.querySelector('#sevFilter');
    select.value = severity;
    select.dispatchEvent(new win.Event('change', { bubbles: true }));
    snapshot.filters[severity || 'all'] = JSON.parse(JSON.stringify(win.filteredResults()));
  }
  const originalDownload = win.downloadBlob;
  let download;
  try {
    // Capture the actual generated blobs; do not trigger browser downloads.
    win.downloadBlob = (blob, name) => { download = { blob, name }; };
    await win.exportCsv();
    check(download, 'CSV export produced no file');
    snapshot.csv = (await download.blob.text()).replace(/^"Generated","[^"]*"\r?$/m, '"Generated","<runtime timestamp>"');
    download = null;
    await win.exportResults();
    check(download, 'JSON export produced no file');
    const json = JSON.parse(await download.blob.text());
    // Run metadata includes wall-clock timestamps. Compare the full findings
    // payload and export scope/counts, leaving provenance metadata out explicitly.
    snapshot.json = { conforms: json.conforms, scope: json.scope, total: json.total, exported: json.exported, results: json.results };
  } finally { win.downloadBlob = originalDownload; }
  return snapshot;
}
button.onclick = async () => {
  button.disabled = true;
  report.className = '';
  report.textContent = 'Loading both applications and supplied fixtures…';
  document.querySelector('#frames').replaceChildren();
  try {
    const [dataText, xsdText, schText] = await Promise.all([
      textFile('UseCase1-RiskResults.xml'), textFile('RiskResult.xsd'), textFile('sce-riskresult-redflags.sch')
    ]);
    // Sequential execution makes failures attributable to one version.
    const baseline = await exercise(await loadApp('../baseline/cim-assure-eval.html'), { dataText, xsdText, schText });
    const current = await exercise(await loadApp('../src/'), { dataText, xsdText, schText });
    for (const key of ['rows', 'filters', 'coverage', 'csv', 'json', 'docx', 'csvModels']) equal(baseline[key], current[key], key);
    report.className = 'pass';
    report.textContent = 'PASS — baseline and src match\n' + JSON.stringify({
      findings: current.rows.length,
      severityCounts: Object.fromEntries(['Violation', 'Warning', 'Info'].map(s => [s, current.filters[s].length])),
      coverage: current.coverage,
      csvBytes: new TextEncoder().encode(current.csv).length,
      jsonExported: current.json.exported,
      docxBytes: current.docx.length,
      csvModels: current.csvModels.length,
      comparisons: ['all findings', 'four severity filter states', 'rule coverage', 'CSV bytes', 'JSON findings and counts', 'DOCX builder bytes', 'CSV model imports'],
      exclusions: ['CSV Generated timestamp', 'JSON run metadata', 'HTML/DOCX report rendering', 'large-model performance']
    }, null, 2);
  } catch (error) {
    report.className = 'fail';
    report.textContent = 'FAIL — ' + error.message;
  } finally { button.disabled = false; }
};
