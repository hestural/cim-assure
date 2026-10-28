# Schematron execution boundary

`SchematronParser` compiles rule text. `SchematronExecutor` takes that compiler,
an XML parser and a browser XSLT processor factory as dependencies. It receives
the XML document, schema source and rule source explicitly. Its result contains
issues, rule metadata, enabled IDs and match counts. It does not query editors,
render findings or own the application's global state.

`app.js` retains `runSchematron()` as the compatibility adapter. It supplies the
current editor values, then publishes the result to the existing metadata and
coverage fields. Other callers and UI behavior remain connected to the same API.
Rule-title lookup accepts the current run's metadata explicitly so it cannot use
titles left over from the preceding run.

```mermaid
classDiagram
  class ExistingAppAdapter {
    +runSchematron(document) issues
  }
  class SchematronExecutor {
    +run(document, sources) outcome
  }
  class SchematronParser {
    +compile(text, namespace) compiledRules
  }
  class BrowserXSLTProcessor
  ExistingAppAdapter --> SchematronExecutor : sources / outcome
  SchematronExecutor --> SchematronParser : injected compiler
  SchematronExecutor --> BrowserXSLTProcessor : injected factory
```

## Preserved behavior

- Namespace detection still inspects the first 8,000 schema characters.
- Existing compilation, XSLT execution, issue order, whitespace normalization,
  field defaults and rule-title precedence remain unchanged.
- Match counts accumulate as before. Empty results remain successful empty runs.
- Any compilation, transformation or result-reading error returns `SCH-ERROR`
  and clears rule metadata, enabled IDs and match counts. Recovery uses fresh state.
- The XSD engine, SCIM connectivity check, UI and report formats are outside this change.

## Verification

`tests/schematron-executor.test.cjs` executes the actual app adapter and original
baseline function with the same dependencies. It compares successful findings,
titles, metadata, coverage, engine call order, namespace lookup, empty runs and
eight failure points followed by recovery. This isolates failure paths without
pretending Node implements XSLT.

`npm test` also runs the existing browser regression using the real parser and
XSLT engine, including file input handlers, validation, filtering, exports and
invalid-input recovery. The supplied dataset must retain 3 warnings and 13/13
rules. Baseline hash and reconstruction checks constrain the app changes to the
declared adapter and title-lookup boundary.
