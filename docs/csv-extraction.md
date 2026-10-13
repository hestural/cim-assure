# CSV parser extraction

The existing delimiter detector and row parser now live in `src/csv-parser.js`. Existing callers in `app.js` keep their signatures and delegate to this component. Higher-level model construction, MiddleLink handling, mapping and validation stay in the main script.

The parser bodies are unchanged. This deliberately preserves existing permissive handling of malformed quotes and the first-line delimiter heuristic, including its handling of delimiter characters inside quotes. Changing import semantics would be a separate feature or bug fix with its own acceptance criteria.

Validation: all 16 Node tests and syntax checks pass. CSV tests include 400 generated quoted-document round trips across comma, semicolon, tab and pipe; direct original-code comparisons; malformed inputs, BOM, Unicode, blank rows and line endings; and classic-script loading. Strict source reconstruction and the original baseline hash continue to pass.

The combined browser regression passes with the supplied XML/XSD/Schematron data: 3 warnings, 13/13 rules run, matching findings/filter results and CSV/JSON exports. DOCX builder bytes and four CSV model imports also match. Browser file-picker interactions, every MiddleLink variant, maps, Word layout, full HTML report rendering and large-model performance are not covered.

Review order: regression fixtures (#2), export utilities (#3), then CSV parser. The latter PRs use their predecessor as the base to keep each diff small. After merging a predecessor, retarget the next PR to `main` if GitHub has not already done so. None of these PRs is merged automatically.
