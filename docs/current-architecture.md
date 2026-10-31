# Current architecture — incremental modernization

The original evaluation application is preserved unchanged in `baseline/cim-assure-eval.html`. The working application separates the XML workflow, parsers and Schematron execution into explicit objects. Most other behavior remains in `app.js`, so the modernization stays within the selected XML slice.

| File | Current responsibility |
| --- | --- |
| `index.html` | Page markup, embedded RDF worker source, evaluation expiry script, script/style loading |
| `styles.css` | Original stylesheet and embedded font |
| `app.js` | Most original application logic: parsing, validation, rule packs, state, UI, storage, and exports |
| `parsers/` | XML document parsing, XSD schema-model parsing and Schematron compilation, one class per file |
| `validation/schematron-executor.js` | Execute compiled Schematron and return findings, rule metadata and match counts without reading the page |
| `validation/xml-findings.js` | Source-line lookup and issue-to-finding mapping; shared cache stays in the page adapter |
| `validation/equipment-connectivity.js` | Existing equipment-to-terminal check, including transformer-bank references, with explicit rule settings |
| `xml-workflow.js` | XML validation coordinator objects; composes existing XSD and Schematron engines |
| `csv-parser.js` | Delimiter detection and CSV row parsing, called by the existing import workflows |
| `export-utils.js` | XML escaping, CSV cell escaping, and deterministic ZIP packaging |
| `findings-filter.js` | Extracted findings filtering, with explicit inputs and domain helpers supplied by app.js |

```mermaid
flowchart LR
  subgraph SRC["src/ — working application"]
    HTML["«component» index.html<br/>Page + embedded RDF worker<br/>+ evaluation expiry script"]
    CSS["«component» styles.css<br/>Appearance + font"]
    APP["«component» app.js<br/>Most original application logic<br/>Parsing · validation · UI · reports"]
    FILTER["«component» findings-filter.js<br/>Findings filtering"]
    WORKFLOW["«component» xml-workflow.js<br/>XML workflow + validator objects"]
    APP -. inputs / outcomes .-> WORKFLOW
    WORKFLOW -. reuses engines .-> APP
    HTML -. loads first .-> WORKFLOW
    PARSERS["«component» parsers/<br/>XML · XSD · Schematron"]
    EXECUTOR["«component» SchematronExecutor<br/>Execution outcomes"]
    HTML -. loads first .-> PARSERS
    HTML -. loads first .-> EXECUTOR
    APP -. calls .-> PARSERS
    APP -. sources / outcomes .-> EXECUTOR
    EXECUTOR -. injected compiler .-> PARSERS
    MAPPER["«component» XmlFindingMapper<br/>Source lines · finding records"]
    HTML -. loads first .-> MAPPER
    APP -. source / issue .-> MAPPER
    CONNECTIVITY["«component» EquipmentConnectivityValidator<br/>Equipment · terminal references"]
    HTML -. loads first .-> CONNECTIVITY
    APP -. document / rule settings .-> CONNECTIVITY
    CSV["«component» csv-parser.js<br/>Delimiter detection · row parsing"]
    APP -. calls .-> CSV
    HTML -. loads first .-> CSV
    EXPORT["«component» export-utils.js<br/>XML · CSV · ZIP utilities"]
    APP -. calls .-> EXPORT
    HTML -. loads first .-> EXPORT
    HTML -. loads .-> CSS
    HTML -. loads .-> APP
    HTML -. loads first .-> FILTER
    APP -. "reads / updates page<br/>starts embedded worker" .-> HTML
    APP -. "calls with findings, criteria,<br/>and domain helpers" .-> FILTER
  end
  ORIGINAL["«artifact» baseline/cim-assure-eval.html<br/>Unchanged reference; no runtime dependency"]
```

A formal PlantUML component-diagram source is also available in [current-architecture.puml](current-architecture.puml). Dependencies on external libraries, browser storage, and individual functions are omitted for readability.

## What changed

The stylesheet and main script moved out of the single HTML file. Findings filtering became a separate component, with a small fix to avoid stale cached search text. The validation engine, rule packs, and existing UI design remain. Application code was separated; no mock dataset was extracted from it.

## Named dataset archive

The user supplied `Data.zip`, containing `RiskResult.xsd`, `sce-riskresult-redflags.sch`, and `UseCase1-RiskResults.xml`. Unchanged copies now live in `tests/fixtures/risk-results/`. Both original and modernized applications produce 3 warnings and 13/13 rules run. The browser regression harness compares findings, severity filters, coverage, and CSV/JSON exports. See the fixture README for exclusions and instructions.

Export utilities were moved verbatim into a separate component. Existing app-level entry points delegate to it; report composition stays in `app.js`. Source integrity tests reconstruct the entire original script and HTML after reversing declared delegations, and independently check the extracted bodies against the baseline.

CSV delimiter detection and row parsing are also extracted verbatim. Model construction, MiddleLink detection, validation, mapping, and UI orchestration still live in `app.js`. Most application behavior still remains in the main script.

See the [bounded XML vertical slice](xml-vertical-slice.md) for object responsibilities, UML class/sequence diagrams, acceptance criteria, and explicit exclusions. The parser classes and coordinator compose existing algorithms. Schematron execution now lives in its own object and returns state explicitly. The XSD validation algorithm remains in `app.js`; the existing SCIM check delegates to `EquipmentConnectivityValidator`. See [Schematron execution](schematron-execution.md) for the boundary and parity checks.

[XML finding mapping](xml-finding-mapping.md) describes the extracted mapping object and unchanged shared-cache ownership.

[Equipment connectivity](equipment-connectivity.md) explains rule gating, the bank exception and browser comparisons.
