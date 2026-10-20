# Supplied RiskResult fixture

The three XML/XSD/Schematron files are unchanged entries from the user-supplied `Data.zip`. They are test inputs, not application code or production defaults.

The original evaluation build and `src/` both produce **3 warnings, 0 violations, 0 informational findings, and 13/13 rules run**. This records the original application's behavior; it is not an independent certification of XML schema or Schematron compliance.

From the repository root, run `python -m http.server 8767 --bind 127.0.0.1`, open `http://127.0.0.1:8767/tests/browser-regression.html`, and click **Run regression**. Use a fresh localhost port to avoid existing application storage. The harness loads File objects through the real input change handlers, clicks Validate and export buttons in two same-origin frames and compares findings, severity filters, coverage, CSV content (excluding its Generated timestamp), and JSON findings/counts. It also compares malformed XML/XSD/Schematron, absent rules and recovery. It restores initial test-origin local storage between versions and afterwards. It does not exercise OS file-picker interactions, disk saves or report rendering. The original evaluation expiry remains effective.

This browser check is manual; `npm test` runs the dependency-free Node checks in CI. Fixture hashes are checked by `fixture-integrity.test.cjs`.
