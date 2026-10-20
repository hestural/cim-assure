# Supplied RiskResult fixture

The three XML/XSD/Schematron files are unchanged entries from the user-supplied `Data.zip`. They are test inputs, not application code or production defaults.

The original evaluation build and `src/` both produce **3 warnings, 0 violations, 0 informational findings, and 13/13 rules run**. This records the original application's behavior; it is not an independent certification of XML schema or Schematron compliance.

From the repository root, run `python -m http.server 8767 --bind 127.0.0.1`, open `http://127.0.0.1:8767/tests/browser-regression.html`, and click **Run regression**. Use a fresh localhost port to avoid existing application storage. The harness loads File objects through the real input change handlers, clicks Validate and export buttons in two same-origin frames and compares findings, severity filters, coverage, CSV content (excluding its Generated timestamp), and JSON findings/counts. It also compares malformed XML/XSD/Schematron, absent rules and recovery. It restores initial test-origin local storage between versions and afterwards. It does not exercise OS file-picker interactions, disk saves or report rendering. The original evaluation expiry remains effective.

Before validating, the harness also calls each version's XML, XSD and Schematron parse functions directly (in `src/` these are the classes in `src/parsers/`) and requires identical output, including for malformed input. The same harness also runs one malformed XML, one malformed XSD and one malformed Schematron input, then the valid files again to confirm recovery. Baseline and `src/` must match exactly in every case.

`npm test` runs this harness automatically through `tests/browser-regression.test.cjs`, using headless Chromium, Chrome or Edge (set `BROWSER_BIN` to choose one). In CI, or with `REQUIRE_BROWSER_TESTS=1`, a missing browser fails the run. Locally without a browser, the test is reported as skipped, not passed. Expected findings are recorded in `expected-results.json`; set `PRINT_BROWSER_SUMMARY=1` to print the actual summary when updating it.

`expected-results.json` is a recorded test expectation, not part of `Data.zip`, and is not covered by `manifest.json`. Fixture hashes are checked by `fixture-integrity.test.cjs`.
