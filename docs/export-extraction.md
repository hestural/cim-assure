# Export utility extraction

`src/export-utils.js` owns the original XML escaping, CSV cell escaping, CRC32 and ZIP STORE implementation. `app.js` keeps its existing entry points and report composition. No behavior changes, dependencies or build step are introduced. The original evaluation file remains untouched.

`tests/extractions.json` declares the moved source ranges and exact app delegations. Source integrity tests verify each extracted body against the original, reverse the delegations, and reconstruct the entire original HTML. This catches accidental changes elsewhere in the large script.

Validation: 12 Node tests pass, including 44 byte-for-byte ZIP comparisons, escaping edge cases/generated strings, a known CRC32 vector and archive headers, browser-global loading, baseline integrity and the existing 7,680 filter combinations. Syntax checks pass. The supplied dataset browser regression passes with 3 warnings and 13/13 rules; CSV/JSON comparisons and a 4,225-byte DOCX builder package match the original. DOCX layout in Word and full report rendering are not covered by this package comparison.

Review after the regression-fixtures PR. New code is concentrated in the small component and tests; removed helper bodies are reproduced verbatim in the component.
