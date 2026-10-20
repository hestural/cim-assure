'use strict';
/*
 * Differential tests for the extracted parser classes. Each case runs the
 * original function from baseline/cim-assure-eval.html and the new class on
 * the same input and requires identical output.
 *
 * Node has no DOMParser, so documents are built from a small in-memory node
 * model that provides only the DOM members the parsers read. Real browser
 * parsing is covered by browser-regression.test.cjs.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const XmlParser = require('../src/parsers/xml-parser.js');
const XsdParser = require('../src/parsers/xsd-parser.js');
const SchematronParser = require('../src/parsers/schematron-parser.js');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const originalScript = read('baseline/cim-assure-eval.html').match(/<script>([\s\S]*?)<\/script>/)[1];
const registry = JSON.parse(read('tests/refactors.json'));

// The baseline code each class replaces, located by the same boundaries the
// source-integrity test uses, plus the small helpers that code depends on.
function baselineBlock(module, index) {
  const { start, end } = registry.find(entry => entry.module === module).blocks[index];
  const from = originalScript.indexOf(start);
  return originalScript.slice(from, originalScript.indexOf(end, from));
}
function baselineLine(prefix) {
  const line = originalScript.split('\n').find(text => text.startsWith(prefix));
  assert.ok(line, 'baseline helper exists: ' + prefix);
  return line;
}
function loadBaseline(sources, globals) {
  const context = vm.createContext({ ...globals });
  vm.runInContext(sources.join('\n'), context);
  return context;
}
// Values built inside the vm context use that context's Object/Array/Map
// prototypes. Convert both sides to plain values; DOM nodes compare by identity.
function plain(value) {
  if (value && value.nodeType) return value;
  if (Object.prototype.toString.call(value) === '[object Map]') return { map: Array.from(value, plain) };
  if (Array.isArray(value)) return Array.from(value, plain);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, plain(v)]));
  return value;
}
const same = (actual, expected, message) => assert.deepEqual(plain(actual), plain(expected), message);

// ---- Minimal DOM model ------------------------------------------------------

const XS = 'http://www.w3.org/2001/XMLSchema';
const SCH = 'http://purl.oclc.org/dsdl/schematron';

function text(value) { return { nodeType: 3, nodeValue: value, get textContent() { return value; } }; }
function el(ns, localName, attrs = {}, content = []) {
  const childNodes = content.map(item => typeof item === 'string' ? text(item) : item);
  const node = {
    nodeType: 1, namespaceURI: ns, localName, childNodes,
    children: childNodes.filter(child => child.nodeType === 1),
    getAttribute: name => (Object.hasOwn(attrs, name) ? attrs[name] : null),
    hasAttribute: name => Object.hasOwn(attrs, name),
    get textContent() { return childNodes.map(child => child.textContent).join(''); },
    getElementsByTagNameNS: (ns2, local) => descendants(node).filter(d => d.namespaceURI === ns2 && d.localName === local)
  };
  return node;
}
function descendants(node) { return node.children.flatMap(child => [child, ...descendants(child)]); }
function documentOf(root, parserError) {
  return {
    documentElement: root,
    getElementsByTagNameNS: (ns, local) => [root, ...descendants(root)].filter(d => d.namespaceURI === ns && d.localName === local),
    querySelector: selector => (selector === 'parsererror' && parserError ? { textContent: parserError } : null)
  };
}
const xs = (name, attrs, content) => el(XS, name, attrs, content);
const sch = (name, attrs, content) => el(SCH, name, attrs, content);
// An XmlParser stand-in that returns a prepared document regardless of text.
const fixedParser = doc => ({ parse: () => doc });

// ---- XmlParser ----------------------------------------------------------------

test('XmlParser matches baseline parseXmlDoc for valid and malformed documents', () => {
  const cases = [
    documentOf(el('', 'Root')),
    documentOf(el('', 'Root'), '  error on line 1:\n   Opening and ending tag   mismatch  '),
    documentOf(el('', 'Root'), '')
  ];
  for (const doc of cases) {
    const baseline = loadBaseline([baselineBlock('parsers/xml-parser.js', 0)], { xmlDocOf: () => doc });
    const parser = new XmlParser(() => doc);
    let expected, actual;
    try { expected = { doc: baseline.parseXmlDoc('<x/>') }; } catch (error) { expected = { error: error.message }; }
    try { actual = { doc: parser.parse('<x/>') }; } catch (error) { actual = { error: error.message }; }
    same(actual, expected);
  }
});

test('XmlParser passes text to the injected DOM factory and rejects a missing factory', () => {
  const seen = [];
  new XmlParser(textIn => { seen.push(textIn); return documentOf(el('', 'Root')); }).parse('<Root/>');
  assert.deepEqual(seen, ['<Root/>']);
  assert.throws(() => new XmlParser(), /needs a function/);
  assert.throws(() => new XmlParser({}), /needs a function/);
});

// ---- XsdParser ----------------------------------------------------------------

const XSD_HELPERS = ['  const XS = ', '  function localPart(', '  const xsKids = ', '  const xsFirst = ', '  const FACET_NUM = ', '  const FACET_LEN = '].map(baselineLine);

function baselineXsd(doc) {
  return loadBaseline([...XSD_HELPERS, baselineBlock('parsers/xsd-parser.js', 0), baselineBlock('parsers/xsd-parser.js', 1)], { parseXmlDoc: () => doc });
}

const schemaDoc = documentOf(xs('schema', { targetNamespace: 'urn:risk' }, [
  xs('complexType', { name: 'RiskType' }, [xs('sequence', {}, [xs('element', { name: 'Score', type: 'ScoreType' })])]),
  xs('complexType', { name: 'RiskType' }, []), // duplicate: first declaration wins
  xs('complexType', {}, []), // unnamed: ignored
  xs('simpleType', { name: 'ScoreType' }, [xs('restriction', { base: 'xs:decimal' }, [
    xs('minInclusive', { value: '0' }), xs('maxInclusive', { value: '100' }), xs('maxLength', { value: '' }),
    xs('pattern', { value: '\\d+(\\.\\d+)?' }), el('urn:other', 'minLength', { value: '9' })
  ])]),
  xs('simpleType', { name: 'Level' }, [xs('restriction', { base: 'tns:token' }, [
    xs('enumeration', { value: 'Low' }), xs('enumeration', { value: 'High' }), xs('length', { value: '4' })
  ])]),
  xs('simpleType', { name: 'NoRestriction' }, [xs('list', { itemType: 'xs:string' })]),
  xs('element', { name: 'RiskResults', type: 'RiskType' }),
  xs('element', { name: 'RiskResults', type: 'Other' }), // duplicate global element: last wins
  xs('element', { ref: 'RiskResults' }), // no name: not a global declaration
  xs('group', { name: 'Common' }, []), xs('group', { ref: 'Common' }),
  xs('attributeGroup', { name: 'Ids' }, []),
  el('urn:other', 'element', { name: 'Foreign' })
]));

test('XsdParser.parse matches baseline parseXsdModel', () => {
  const expected = baselineXsd(schemaDoc).parseXsdModel('<schema/>');
  const actual = new XsdParser(fixedParser(schemaDoc)).parse('<schema/>');
  same(actual, expected);
  assert.equal(actual.targetNs, 'urn:risk');
  assert.deepEqual([...actual.simpleTypes.keys()], ['ScoreType', 'Level', 'NoRestriction']);
  assert.deepEqual(actual.simpleTypes.get('ScoreType'), { enums: [], pattern: '\\d+(\\.\\d+)?', base: 'decimal', facets: { minInclusive: '0', maxInclusive: '100' } });
});

test('XsdParser.readRestriction matches baseline for each simple type form', () => {
  const baseline = baselineXsd(schemaDoc);
  const parser = new XsdParser(fixedParser(schemaDoc));
  for (const node of schemaDoc.getElementsByTagNameNS(XS, 'simpleType').concat([xs('simpleType'), xs('attribute', {}, [xs('restriction')])])) {
    same(parser.readRestriction(node), baseline.readRestriction(node));
  }
});

test('XsdParser without a target namespace, and with an invalid dependency', () => {
  const doc = documentOf(xs('schema', {}, [xs('element', { name: 'A' })]));
  same(new XsdParser(fixedParser(doc)).parse(''), baselineXsd(doc).parseXsdModel(''));
  assert.throws(() => new XsdParser(), /needs an XmlParser/);
  assert.throws(() => new XsdParser({ parse() { throw new Error('XML: bad'); } }).parse(''), /XML: bad/);
});

// ---- SchematronParser ----------------------------------------------------------

const SCH_HELPERS = ['  const SCH = ', '  const XSLT_NS = ', '  function attrEsc(', '  function xmlTextEsc('].map(baselineLine);

function baselineSchematron(doc, disabled = new Set()) {
  return loadBaseline([...SCH_HELPERS, baselineBlock('parsers/schematron-parser.js', 0)], {
    parseXmlDoc: () => doc, ruleEnabled: id => !disabled.has(id)
  });
}

const plainRules = documentOf(sch('schema', {}, [
  sch('pattern', { id: 'P-RISK' }, [
    sch('rule', { context: 'WorkNotification[@type="TX"] | /RiskResults/Score' }, [
      sch('assert', { test: 'Score < 50 and @kind != "x"', role: 'WARNING' },
        ['Red flag: ', sch('value-of', { select: '@id' }), ' on ', sch('name'), ' & more ', sch('emph', {}, ['<b>'])]),
      sch('report', { test: 'count(Score) > 1', id: 'R-COUNT' }, ['Too many scores']),
      sch('assert', { test: 'Owner', flag: 'fatal' }, ['Missing   owner\n  value']),
      sch('assert', {}, ['no test: skipped']),
      el('urn:other', 'assert', { test: 'ignored' }, ['foreign namespace'])
    ]),
    sch('rule', {}, [sch('assert', { test: 'x' }, ['no context: skipped'])]),
    sch('rule', { context: 'descendant::Item' }, [sch('report', { test: '@flag', role: 'hint' }, [])])
  ]),
  sch('pattern', {}, [
    sch('rule', { context: 'Breaker' }, [sch('assert', { test: 'name' }, ['Breaker needs a name'])]),
    sch('rule', { context: '*' }, [sch('report', { test: 'true()' }, ['auto id'])])
  ])
]));

const prefixedRules = documentOf(sch('schema', {}, [
  sch('ns', { prefix: 'cim', uri: "http://iec.ch/TC57/CIM100#'" }),
  sch('ns', { prefix: 'xsl', uri: 'http://www.w3.org/1999/XSL/Transform' }),
  sch('ns', { prefix: 'empty' }),
  sch('pattern', { id: 'SCIM-2026-NAME' }, [
    sch('rule', { context: 'cim:Breaker' }, [
      sch('assert', { test: 'cim:IdentifiedObject.name and @cim:about', role: 'error' },
        [sch('value-of', { select: 'cim:IdentifiedObject.mRID' }), ' has no name'])
    ])
  ])
]));

test('SchematronParser.compile matches baseline compileSchematron', () => {
  const cases = [
    { doc: plainRules, qualifyNs: '' },
    { doc: plainRules, qualifyNs: "urn:risk'ns" },
    { doc: plainRules, qualifyNs: 'urn:risk', disabled: new Set(['P-RISK', 'SCH-2']) },
    { doc: prefixedRules, qualifyNs: 'urn:ignored-because-prefixes-exist' },
    { doc: prefixedRules, qualifyNs: '', disabled: new Set(['SCIM-2026-NAME']) },
    { doc: documentOf(sch('schema')), qualifyNs: undefined }
  ];
  for (const { doc, qualifyNs, disabled = new Set() } of cases) {
    const expected = baselineSchematron(doc, disabled).compileSchematron('', qualifyNs);
    const actual = new SchematronParser(fixedParser(doc), { isRuleEnabled: id => !disabled.has(id) }).compile('', qualifyNs);
    same(actual, expected);
  }
});

test('SchematronParser.compile reports rule metadata and skips disabled rules', () => {
  const disabled = new Set(['R-COUNT']);
  const { meta, enabledIds, xslt } = new SchematronParser(fixedParser(plainRules), { isRuleEnabled: id => !disabled.has(id) }).compile('', '');
  assert.deepEqual(meta.map(m => [m.id, m.severity]), [['P-RISK', 'warning'], ['R-COUNT', 'info'], ['SCH-1', 'error'], ['SCH-2', 'info']]);
  assert.deepEqual(enabledIds, ['P-RISK', 'SCH-1', 'SCH-2']);
  assert.doesNotMatch(xslt, /R-COUNT/);
  assert.match(xslt, /<finding id="P-RISK" severity="warning">/);
});

test('SchematronParser XPath helpers match the baseline functions', () => {
  const baseline = baselineSchematron(plainRules);
  const nsMaps = [new Map(), new Map([['cim', 'http://iec.ch/TC57/CIM100#']]), new Map([['a', "urn:a'b"], ['b', 'urn:b']])];
  const expressions = ['', 'cim:Breaker', '@cim:about', 'a:x/b:y[@a:z = "1"]', 'not(cim:name) and count(cim:Terminal) > 0', 'xcim:name', 'cim:'];
  for (const expr of expressions) for (const nsMap of nsMaps) {
    assert.equal(SchematronParser.expandPrefixes(expr, nsMap), baseline.expandSchPrefixes(expr, nsMap), `${expr} with ${[...nsMap.keys()]}`);
  }
  assert.equal(SchematronParser.expandPrefixes(null, nsMaps[1]), baseline.expandSchPrefixes(null, nsMaps[1]));
  for (const context of ['Breaker', 'Breaker[@x] | /A/B', 'descendant::C', '  Terminal  |  *', '@id', 'a.b-c[1]']) {
    assert.equal(SchematronParser.contextToXPath(context), baseline.contextToXPath(context), context);
  }
  for (const xpath of ["//*[local-name()='A']", '//*[local-name() = "B"]/x', 'no local name']) {
    for (const ns of ['', 'urn:x', "urn:o'k"]) assert.equal(SchematronParser.qualifyNamespace(xpath, ns), baseline.qualifyXPathNs(xpath, ns));
  }
  for (const role of [undefined, null, '', 'ERROR', 'fatal', 'assert', 'Warn', 'warning', 'info', 'information', 'hint', 'other']) {
    for (const isReport of [false, true]) assert.equal(SchematronParser.severityOf(role, isReport), baseline.mapSeverity(role, isReport));
  }
});

test('SchematronParser rejects missing dependencies explicitly', () => {
  assert.throws(() => new SchematronParser(), /needs an XmlParser/);
  assert.throws(() => new SchematronParser(fixedParser(plainRules), { isRuleEnabled: 'yes' }), /must be a function/);
});
