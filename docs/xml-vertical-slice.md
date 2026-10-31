# XML file-to-findings-to-export slice

## Scope agreed for this implementation

Demonstrate one working end-to-end workflow using the supplied RiskResult files: load XML data, load its XSD and Schematron rules, validate, review/filter findings, and export JSON or CSV. Modernize the coordinator shallowly while reusing the existing engines and screens. This is the project lead's chosen implementation of the client's broad request, not a claim that the client supplied detailed acceptance criteria.

This does not require an 80% rewrite. The new object boundary covers XML validation orchestration. File loading, parsing caches, findings rendering, filtering, provenance, persistence and report formatting remain connected through their existing functions. Schematron execution now has an explicit outcome boundary described in [Schematron execution](schematron-execution.md). RDF/SHACL, tabular imports, maps, the embedded worker and evaluation checks are outside the new refactor.

## Object responsibilities

| Object or boundary | Responsibility |
| --- | --- |
| Existing file-input handlers | Read File objects, populate editors, detect XML mode and trigger validation |
| Existing `runXmlValidation()` adapter | Persist the session, clear error text, call the workflow, publish findings, and refresh the existing UI |
| `XmlValidationWorkflow` | Coordinate document parsing, the two validators, source-line enrichment, native finding conversion and merging; return findings, rule count and errors |
| `XsdValidator` | Reuse schema parsing/cache and the existing XSD engine; preserve missing/invalid-schema behavior |
| `SchematronValidator` | Reuse the existing Schematron and indexed SCIM connectivity checks, including rule metadata |
| Existing findings/export controls | Display/filter those results and export the same JSON/CSV formats |

These are composed objects: the workflow **has** an XSD validator and a Schematron validator. They are not interchangeable engines—their inputs and metadata differ—so no artificial common superclass is introduced. Engine dependencies are supplied explicitly, allowing tests to exercise orchestration without constructing the entire DOM. There is no parallel findings store: the application still owns the displayed results.

```mermaid
classDiagram
  class XmlValidationWorkflow {
    +run(inputs) outcome
  }
  class XsdValidator {
    +validate(document, source) structuralResult
  }
  class SchematronValidator {
    +validate(document, source) businessResult
  }
  class ExistingAppAdapter {
    +runXmlValidation()
    +finishXml(ruleCount)
  }
  class ExistingEngines
  ExistingAppAdapter --> XmlValidationWorkflow : supplies inputs / publishes outcome
  XmlValidationWorkflow o-- XsdValidator
  XmlValidationWorkflow o-- SchematronValidator
  XsdValidator --> ExistingEngines : cached XSD model and validation
  SchematronValidator --> ExistingEngines : rules and connectivity
```

```mermaid
sequenceDiagram
  actor User
  participant UI as Existing page
  participant Workflow as XmlValidationWorkflow
  participant Engines as Existing validators
  User->>UI: Open XML, XSD and Schematron files
  UI->>UI: Read files / populate editors / detect mode
  User->>UI: Validate
  UI->>Workflow: run(current inputs)
  Workflow->>Engines: Parse document; validate schema and rules
  Engines-->>Workflow: Issues and metadata
  Workflow-->>UI: Findings, rule count, errors
  UI->>UI: Coverage / findings / existing view refresh
  User->>UI: Review and filter findings
  User->>UI: Export JSON or CSV
  UI-->>User: Existing report format
```

File loading also triggers validation automatically, as it did before. The explicit Validate button reruns the same path.

## Acceptance and verification

1. Import the three unchanged files in `tests/fixtures/risk-results/` through the file-input handlers. Preserve filenames and mode detection.
2. Produce **3 warnings, 0 violations, 0 informational findings and 13/13 rules run**, matching the original evaluation build. This records existing behavior, not independent standards certification.
3. Preserve findings content/order, severity filtering, rule coverage and exported JSON/CSV findings. Exclude only the CSV Generated timestamp and JSON run metadata from comparisons.
4. Report malformed XML, malformed XSD and malformed Schematron as the original does; support absent rules and recover to the expected three warnings after restoring valid files.
5. Keep the baseline file unchanged. Reconstruct the original main script and HTML by reversing only explicitly declared integrations/extractions; compare unchanged extracted bodies separately.

Run `npm run check` and `npm test`. The Node suite covers 64 original-versus-new coordinator combinations, repeat runs, SCIM metadata, source-line overrides, engine failure propagation and module loading, in addition to the earlier filter/CSV/export checks.

For the real-engine browser check, serve the repository on a fresh port:

```sh
python -m http.server 8771 --bind 127.0.0.1
```

Open `http://127.0.0.1:8771/tests/browser-regression.html` and click **Run regression**. The harness feeds File objects through the actual input change handlers, clicks Validate and the export buttons, and compares the original and working application. It restores the test origin's initial local storage between versions and afterwards. Use a fresh port to isolate existing sessions and cached scripts. The same harness also runs automatically under `npm test`; GitHub Actions requires a browser and fails if one is unavailable.

For a user-facing demonstration, open `/src/`, supply a local test session label if prompted, open the XML data and XSD schema from the Open controls, open the `.sch` file from Validate's rules controls, then Validate and review the three warnings. Export JSON and CSV from the findings export menu. The original page design and automatic validation behavior remain.

The harness captures generated download blobs; it does not test the OS file chooser or final disk save. It does not establish full XSD/Schematron compliance, large-file performance, every SCIM variant, map behavior or HTML/Word layout. Those remain outside this slice.

## Review boundary

The slice reorganizes the XML coordinator, parsers and Schematron execution adapter without replacing the original validation algorithms. `tests/refactors.json` records the exact new adapter, while `tests/extractions.json` continues to describe earlier verbatim extractions. Read the new module, adapter, differential tests and this scope together.

Earlier PRs #3 and #4 were merged into intermediate branches after their predecessors had been merged. The delivery PR targets `main` and carries those already-reviewed export/CSV changes forward as well. Nothing is merged automatically.
