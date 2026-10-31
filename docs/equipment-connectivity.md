# Equipment connectivity boundary

The existing XML workflow already checked whether equipment is referenced by a terminal when a SCIM rule-pack marker is present. `EquipmentConnectivityValidator` moves that algorithm into an object with an injected equipment-name predicate and child-text reader. Its `validate(document, options)` receives the rule source and a lazy enabled-rule callback. The page adapter supplies the current settings; the check does not read editor controls or mutate global state.

```mermaid
classDiagram
  class XmlValidationWorkflow
  class SchematronValidator
  class EquipmentConnectivityValidator {
    validate(document, options)
  }
  XmlValidationWorkflow --> SchematronValidator
  SchematronValidator ..> EquipmentConnectivityValidator : injected validateConnectivity adapter
```

The existing validator inheritance in `xml-workflow.js` is unchanged. This additional object is composed through the existing adapter; it does not introduce a second validator hierarchy.

Preserved behavior includes case-insensitive SCIM marker detection, no rule-toggle lookup when the marker is absent, attribute/child/qualified-child identifier precedence, whitespace trimming, finding order, skipping empty identifiers, and the PowerTransformer-to-TransformerBank reference exception. The equipment set stays in `app.js` because source-line lookup also uses it. The shared `scimChildText` helper stays there for map/tracing callers and is injected into this validator. No validation rules are added.

Differential tests compare actual adapters with the baseline functions for marker/toggle combinations and connected/unconnected equipment. The browser suite additionally runs real XML documents through both applications: a missing terminal alongside a bank-connected transformer, a connected breaker, an empty model, and recovery to the supplied RiskResult dataset. These checks run in the existing CI test job; a missing CI browser fails the job.

Validation: `npm run check`, `npm test`, and `git diff --check`. The baseline file and all unrelated application code remain protected by source-integrity reconstruction. These cases do not establish coverage of every possible SCIM model.
