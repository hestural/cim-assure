# XML finding mapping

`XmlFindingMapper` owns the existing source-line interpretation and conversion from a validation issue to a finding row. It receives an equipment-name predicate instead of reading the page's equipment set. It has no DOM, storage, or global-cache dependency.

```mermaid
classDiagram
  class XmlFindingMapper {
    sourceLines(text)
    missingMridLines(text)
    toFinding(issue)
  }
  class AppAdapter {
    buildLineMap(text)
    equipMissingMridLines(text)
    xmlIssueToResult(issue)
  }
  class XmlValidationWorkflow {
    run(input)
  }
  XmlValidationWorkflow ..> AppAdapter : injected mapping functions
  AppAdapter --> XmlFindingMapper : delegates
```

The shared `LINE_MAP_CACHE`, its `dataDocKey`, and `resetDataCaches` stay in `app.js`. Other workflows also call `buildLineMap`, so moving or replacing that cache would expand this change beyond the selected slice. The original regex matching, first-occurrence lookup, approximate cache key, severity labels, missing-value fallbacks and line-number formatting are preserved. This is not a new XML parser or a correction to legacy source-location heuristics.

`tests/xml-findings.test.cjs` compares the actual page adapters with functions loaded from the unchanged baseline: duplicate identifiers, prefixed tags, CRLF, nested equipment, missing identifiers, cache reuse/reset/generation changes, and finding-field combinations. Source-integrity reconstruction verifies that all unrelated application code remains intact. The full browser regression separately compares visible findings, source lines, filters, coverage and exports in the existing workflow.

Run `npm run check` and `npm test`. No feature or schema changes are intended.
