/* Derived from CIM Assure v2.177.2 XSD schema parsing.
 * Copyright (c) 2026 Surveying And Mapping, LLC (SAM). All rights reserved.
 * Subject to the original evaluation terms; not for redistribution.
 */
(function (root) {
  "use strict";

  const XS = "http://www.w3.org/2001/XMLSchema";
  const FACETS = ["minInclusive", "maxInclusive", "minExclusive", "maxExclusive", "length", "minLength", "maxLength"];

  function localPart(qname) { return String(qname || "").includes(":") ? qname.split(":").pop() : (qname || ""); }
  function schemaChildren(node) { return Array.from(node.children).filter(child => child.namespaceURI === XS); }
  function firstSchemaChild(node, localName) { return schemaChildren(node).find(child => child.localName === localName) || null; }

  // Indexes named declarations; the first declaration of a name wins.
  function indexByName(nodes, toValue) {
    const index = new Map();
    for (const node of nodes) {
      const name = node.getAttribute("name");
      if (name && !index.has(name)) index.set(name, toValue(node));
    }
    return index;
  }

  /**
   * Parses XSD text into the schema model consumed by the existing XSD
   * validator in app.js (validateXsd). Parsing only: no instance validation.
   */
  class XsdParser {
    /**
     * @param {{ parse(text: string): Document }} xmlParser Usually an XmlParser.
     */
    constructor(xmlParser) {
      if (!xmlParser || typeof xmlParser.parse !== "function") {
        throw new TypeError("XsdParser needs an XmlParser to read schema text.");
      }
      this.xmlParser = xmlParser;
    }

    /**
     * @param {string} text XSD source.
     * @returns {{ complexTypes: Map, simpleTypes: Map, globalEls: Map, groupDefs: Map,
     *   attrGroupDefs: Map, targetNs: string, effCache: Map }} The model shape app.js expects.
     * @throws {Error} When the XSD is not well-formed XML.
     */
    parse(text) {
      const doc = this.xmlParser.parse(text);
      const declarations = localName => doc.getElementsByTagNameNS(XS, localName);
      const complexTypes = indexByName(declarations("complexType"), node => node);
      const simpleTypes = indexByName(declarations("simpleType"), node => this.readRestriction(node));

      // Global elements are direct children of xs:schema; a later duplicate replaces an earlier one.
      const globalEls = new Map();
      for (const el of schemaChildren(doc.documentElement)) {
        if (el.localName === "element" && el.getAttribute("name")) globalEls.set(el.getAttribute("name"), el);
      }

      const groupDefs = indexByName(declarations("group"), node => node);
      const attrGroupDefs = indexByName(declarations("attributeGroup"), node => node);
      const targetNs = (doc.documentElement && doc.documentElement.getAttribute("targetNamespace")) || "";
      return { complexTypes, simpleTypes, globalEls, groupDefs, attrGroupDefs, targetNs, effCache: new Map() };
    }

    /**
     * Reads the xs:restriction of a simple type: enumerations, pattern, base type and facets.
     * @param {Element} simpleType An xs:simpleType (or element holding an xs:restriction).
     * @returns {{ enums: string[], pattern: string, base: string, facets: Object<string, string> }}
     */
    readRestriction(simpleType) {
      const restriction = firstSchemaChild(simpleType, "restriction");
      if (!restriction) return { enums: [], pattern: "", base: "", facets: {} };
      const parts = schemaChildren(restriction);
      const enums = parts.filter(part => part.localName === "enumeration").map(part => part.getAttribute("value"));
      const pattern = parts.find(part => part.localName === "pattern");
      const facets = {};
      for (const part of parts) {
        if (!FACETS.includes(part.localName)) continue;
        const value = part.getAttribute("value");
        if (value != null && value !== "") facets[part.localName] = value;
      }
      return { enums, pattern: pattern ? pattern.getAttribute("value") : "", base: localPart(restriction.getAttribute("base") || ""), facets };
    }
  }

  if (typeof module === "object" && module.exports) module.exports = XsdParser;
  else root.CimXsdParser = XsdParser;
})(globalThis);
