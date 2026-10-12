# Initial modernization

## Boundary

This change imports the supplied evaluation build unchanged in `baseline/` and creates a working copy under `src/`. The stylesheet and main script are extracted without rewriting their contents, except for delegation of `filteredResults()` to the new filtering component.

`src/index.html` retains the RDF worker source, original script ordering, CDN dependencies, evaluation notice, and expiry script. `src/app.js` remains a large classic script deliberately: converting all globals and event handlers to ES modules in the same change would greatly expand the regression surface. `src/findings-filter.js` uses a small classic-script bridge and a CommonJS export for dependency-free Node tests.

## Behavior change

The filter receives findings, filter state, and domain helpers explicitly. Existing severity, check type, selected feature, blocker, triage, Network Adapter, rule, and substring search behavior is retained. Row references and ordering are preserved.

Previously, substring search wrote a `_search` cache onto a finding. If that finding's searchable fields changed in place, the next search could read stale text. The extracted component reads current fields and does not mutate findings. Search still uses the original case-insensitive substring semantics and the same five fields. It does not introduce new rule classification or validation behavior.

## Verification

- Baseline bytes matched the archive entry at import; SHA-256 is recorded in `baseline/manifest.json`.
- JavaScript syntax checks passed on Node 24.15.0.
- Seven tests passed, including 7,680 combinations compared directly against the original filter, stale-cache cases, immutable findings, and a browser-global bridge check.
- Source integrity tests reconstruct the original HTML and verify that the only application logic change is the filter delegation.
- Browser smoke check: pasted the synthetic CIM100 RDF/XML fixture, selected Core identity & voltage, and observed 2/2 rules evaluated, two violations, and zero warnings. Warning filtering produced no matches; severity plus the identity-rule filter produced one row. JSON/CSV export controls showed a count of one. No browser console errors were recorded for that smoke run.

The browser test did not verify downloaded report contents. Full sponsor dataset parity, large-model performance, map behavior, and every report format remain unverified. The synthetic smoke fixture is not the sponsor acceptance matrix.
