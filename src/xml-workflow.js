/* XML workflow adapted from CIM Assure v2.177.2.
 * Copyright (c) 2026 Surveying And Mapping, LLC (SAM). All rights reserved.
 * Subject to the original evaluation terms; not for redistribution.
 */
(function (root) {
  "use strict";

  // These objects compose the existing engines. They do not implement a new
  // XSD/Schematron dialect or own the page, storage, or global application state.
  class XsdValidator {
    constructor(engine) { this.engine = engine; }

    validate(document, source) {
      const { model, error } = this.engine.schema();
      let issues = [];
      if (model) issues = issues.concat(this.engine.validate(model, document));
      else if (source.trim()) issues.push({ ruleId: "XSD-SCHEMA", ruleTitle: "XSD schema error", severity: "error", family: "XSD", asset: "schema", message: "The XSD could not be parsed, so the document could not be validated against it" + (error ? ": " + error : "."), layer: "Schema" });
      return { issues, ruleCount: model ? this.engine.categoryCount() : 0, error: !model && error ? "XSD: " + error : "" };
    }
  }

  class SchematronValidator {
    constructor(engine) { this.engine = engine; }

    validate(document, source) {
      let issues = [];
      if (source.trim()) issues = issues.concat(this.engine.validate(document));
      else this.engine.setMetadata([]);

      // Preserve the original indexed SCIM connectivity check and rule metadata.
      const references = this.engine.validateConnectivity(document);
      if (references.length || /SCIM-2026|scim-2026-core-equipment-connectivity/i.test(source)) {
        const metadata = this.engine.metadata();
        if (!metadata.some(m => m.id === "SCIM-2026-EQUIP-TERMINAL")) this.engine.setMetadata(metadata.concat([{ id: "SCIM-2026-EQUIP-TERMINAL", family: "Schematron", severity: "error", layer: "Business rule", title: "Equipment referenced by a Terminal", description: "Every ConductingEquipment mRID must appear in some Terminal.conductingEquipmentId (indexed referential check)." }]));
      }
      const metadata = this.engine.metadata();
      return { issues: issues.concat(references), ruleCount: metadata ? metadata.length : 0 };
    }
  }

  class XmlValidationWorkflow {
    constructor({ parseDocument, xsd, schematron, lineMap, missingMridLines, toFinding, mergeFindings }) {
      this.parseDocument = parseDocument;
      this.xsd = xsd;
      this.schematron = schematron;
      this.lineMap = lineMap;
      this.missingMridLines = missingMridLines;
      this.toFinding = toFinding;
      this.mergeFindings = mergeFindings;
    }

    run({ dataText, xsdText, schText }) {
      let document;
      try { document = this.parseDocument(); }
      catch (error) {
        return { errors: { data: "XML: " + error.message, xsd: "" }, ruleCount: 0,
          findings: [{ severity: "Violation", kind: "structure", focus: "document", focusTerm: null, path: "XML-PARSE", value: "", valueTerm: null, message: error.message }] };
      }
      const structural = this.xsd.validate(document, xsdText);
      const business = this.schematron.validate(document, schText);
      const issues = structural.issues.concat(business.issues);
      const lines = this.lineMap(dataText);
      issues.forEach(issue => { issue.line = lines[issue.asset] || null; });
      if (issues.some(issue => issue.ruleId === "SCIM-2026-MRID")) {
        const missing = this.missingMridLines(dataText);
        let index = 0;
        for (const issue of issues) if (issue.ruleId === "SCIM-2026-MRID" && index < missing.length) issue.line = missing[index++];
      }
      const native = issues.map(this.toFinding);
      return { findings: this.mergeFindings(native), ruleCount: structural.ruleCount + business.ruleCount,
        errors: { data: "", xsd: structural.error } };
    }
  }

  const api = { XmlValidationWorkflow, XsdValidator, SchematronValidator };
  root.CimXmlWorkflow = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
