/* Adapted from CIM Assure v2.177.2 Schematron execution.
 * Copyright (c) 2026 Surveying And Mapping, LLC (SAM). All rights reserved.
 * Subject to the original evaluation terms; not for redistribution.
 */
(function (root) {
  "use strict";

  // Owns one execution, not the page or persistent application state. The
  // existing compiler and browser XSLT implementation remain injected engines.
  class SchematronExecutor {
    constructor({ compile, parseXml, createProcessor, outputDocument, titleFor }) {
      this.compile = compile;
      this.parseXml = parseXml;
      this.createProcessor = createProcessor;
      this.outputDocument = outputDocument;
      this.titleFor = titleFor;
    }

    run(xmlDocument, { schemaSource, ruleSource }) {
      try {
        // Preserve the baseline's namespace lookup and its 8,000-character limit.
        const match = (schemaSource || "").slice(0, 8000).match(/targetNamespace\s*=\s*["']([^"']+)["']/);
        const { xslt, meta, enabledIds } = this.compile(ruleSource, match ? match[1] : "");
        const processor = this.createProcessor();
        processor.importStylesheet(this.parseXml(xslt));
        const fragment = processor.transformToFragment(xmlDocument, this.outputDocument);
        const issues = [], matches = {};
        fragment.querySelectorAll("matched").forEach(node => {
          for (const id of (node.getAttribute("ids") || "").split("|")) {
            if (id) matches[id] = (matches[id] || 0) + 1;
          }
        });
        fragment.querySelectorAll("finding").forEach(node => issues.push({
          ruleId: node.getAttribute("id"), ruleTitle: this.titleFor(node.getAttribute("id"), meta),
          severity: node.getAttribute("severity") || "error", family: "Schematron",
          asset: node.getAttribute("asset") || "-", message: node.textContent.replace(/\s+/g, " ").trim(),
          layer: node.getAttribute("layer") || "Business rule"
        }));
        return { issues, metadata: meta, enabledIds, matches };
      } catch (error) {
        // A failed run must clear metadata and coverage from any previous run.
        return { metadata: [], enabledIds: [], matches: null, issues: [{
          ruleId: "SCH-ERROR", ruleTitle: "Schematron error", severity: "error", family: "Schematron",
          asset: "schema", message: "Could not compile/run Schematron: " + error.message, layer: "Schematron"
        }] };
      }
    }
  }

  if (typeof module === "object" && module.exports) module.exports = SchematronExecutor;
  else root.CimSchematronExecutor = SchematronExecutor;
})(globalThis);
