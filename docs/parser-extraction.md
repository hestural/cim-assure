# XML parser extraction

## Scope

The XML, XSD and Schematron **parsers** are separated from `src/app.js` into three classes. Parsing means turning text into a structure the rest of the application uses. Validation stays in `app.js`: `validateXsd()` and `runSchematron()` are unchanged, and the orchestration objects proposed in #5 (`XmlValidationWorkflow`, `XsdValidator`, `SchematronValidator`) are not duplicated here.

| File | Class | Replaces in `app.js` | Responsibility |
| --- | --- | --- | --- |
| `src/parsers/xml-parser.js` | `XmlParser` | `parseXmlDoc()` | XML text → DOM `Document`; malformed XML → `Error` with the parser's message |
| `src/parsers/xsd-parser.js` | `XsdParser` | `parseXsdModel()`, `readRestriction()` | XSD text → schema model (`complexTypes`, `simpleTypes`, `globalEls`, `groupDefs`, `attrGroupDefs`, `targetNs`) |
| `src/parsers/schematron-parser.js` | `SchematronParser` | `compileSchematron()` and its seven XPath/message helpers | Schematron text → XSLT 1.0 stylesheet, rule metadata and enabled rule IDs |

## Design

- **One class per file, one responsibility per class.** Each file is loaded by `src/index.html` before `app.js` as a classic script and also exports the class through CommonJS for Node tests, following `findings-filter.js`.
- **Composition and constructor injection.** `XsdParser` and `SchematronParser` receive an `XmlParser` instead of parsing XML themselves. `XmlParser` receives the DOM factory, so `setDomParser()` in `app.js` still decides which `DOMParser` is used. `SchematronParser` receives `isRuleEnabled`, so rule toggles remain application state. No class reads `app.js` globals.
- **No inheritance.** The three parsers take different inputs and produce different outputs, so there is no shared base class.
- **Explicit failures.** A missing dependency throws a `TypeError` at construction, not a silent empty result.
- **Static helpers** on `SchematronParser` (`contextToXPath`, `expandPrefixes`, `qualifyNamespace`, `severityOf`, `namespacesOf`, `messageToXslt`, `messageText`) are pure functions that can be tested individually.

```mermaid
classDiagram
  class XmlParser {
    +constructor(createDocument)
    +parse(text) Document
  }
  class XsdParser {
    +constructor(xmlParser)
    +parse(text) SchemaModel
    +readRestriction(simpleType) Restriction
  }
  class SchematronParser {
    +constructor(xmlParser, isRuleEnabled)
    +compile(text, qualifyNs) CompiledRules
  }
  class AppJs["app.js (existing)"] {
    parseXmlDoc()
    parseXsdModel()
    readRestriction()
    compileSchematron()
    validateXsd()
    runSchematron()
  }
  XsdParser o-- XmlParser
  SchematronParser o-- XmlParser
  AppJs --> XmlParser : delegates parseXmlDoc
  AppJs --> XsdParser : delegates parseXsdModel / readRestriction
  AppJs --> SchematronParser : delegates compileSchematron
```

`app.js` keeps its original function names as one-line delegations, so its 17 callers of `parseXmlDoc()` and the validators are untouched. `tests/refactors.json` lists each replaced baseline block and its delegation.

## Evidence of unchanged behavior

| Test | Runs in | What it proves |
| --- | --- | --- |
| `source-integrity.test.cjs` | Node | Reversing the declared delegations in `tests/refactors.json` reproduces the original script and HTML exactly, so nothing else in `app.js` changed. |
| `parsers.test.cjs` | Node | Each class and the original baseline function run on the same inputs and give identical output: valid and malformed XML, XSD declarations (duplicates, unnamed, foreign namespace, facets), Schematron with and without `sch:ns` prefixes, disabled rules, escaping, and the XPath helpers. Missing dependencies fail explicitly. |
| `browser-regression.test.cjs` | Headless Chromium | With the browser's real `DOMParser`, src's parse functions (now the classes) give the same XML, XSD model and compiled XSLT/metadata as the baseline, including malformed input. The full load → validate → filter → CSV/JSON export flow matches the baseline, with the recorded 3 warnings, 0 violations and 13/13 rules. |

Node tests use a small in-memory node model because Node has no `DOMParser`. The browser test covers real parsing.

## Not changed

XSD instance validation, Schematron execution, the SCIM connectivity check, RDF/XML parsing (which shares `xmlDocOf()`), the embedded RDF worker, and the user interface.
