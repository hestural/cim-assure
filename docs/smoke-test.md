# Browser smoke test

This fixture is synthetic and contains one CIM100 Breaker with no name or BaseVoltage. It intentionally fails the two built-in core checks.

1. Start the local server using the README command and open `/src/`.
2. If prompted for a local session label, use a test name and `test@example.invalid`. This is the existing browser-local identity feature, not server authentication.
3. Open Explore -> Source and paste the contents of `tests/fixtures/missing-breaker-fields.rdf`.
4. Open Validate -> Library and click Use beside Core identity & voltage. Ensure the rules use `http://iec.ch/TC57/CIM100#`, matching the fixture.
5. Click Validate after the source editor has updated. Click Show results if needed.
6. Expect 2/2 rules evaluated, two violations, zero warnings, with findings for `cim:Lib_Identity` and `cim:Lib_BaseVoltage`.
7. Open Filter and choose Warnings. Expect “No results match the current filters.”
8. Choose Violations and tick `cim:Lib_Identity`. Expect one finding for the missing name.
9. Open Export. Expect JSON (1) and CSV (1); the full HTML report intentionally ignores filters, as in the baseline.

Repeat these steps at `/baseline/cim-assure-eval.html` when reviewing baseline behavior. Browser storage is shared between these paths on the same origin, so use a clean browser session or clear only this test session before an independent comparison.
