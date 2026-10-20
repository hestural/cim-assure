/* Derived from CIM Assure v2.177.2 Schematron compilation.
 * Copyright (c) 2026 Surveying And Mapping, LLC (SAM). All rights reserved.
 * Subject to the original evaluation terms; not for redistribution.
 */
(function (root) {
  "use strict";

  const SCH = "http://purl.oclc.org/dsdl/schematron";
  const XSLT_NS = "http://www.w3.org/1999/XSL/Transform";
  // Skips reference-only elements such as <Terminal ref="..."/> when a rule context names a class.
  const NOT_REFERENCE = "[not((@ref or @*[local-name()='resource']) and not(*) and not(normalize-space()))]";
  // XPath that picks the asset identifier reported with each finding.
  const ASSET_XPATH = "(@id | @mRID | *[local-name()='mRID'][normalize-space()] | .//*[local-name()='mRID'][normalize-space()])[1]";

  function attrEsc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function xmlTextEsc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function schChildren(node, ...localNames) {
    return Array.from(node.children).filter(child => localNames.includes(child.localName) && child.namespaceURI === SCH);
  }

  /**
   * Compiles Schematron rules into an XSLT 1.0 stylesheet plus rule metadata.
   *
   * Parsing only: running the stylesheet against data stays with the existing
   * runSchematron() in app.js. Whether a rule is enabled is decided by the
   * application and passed in, so this class holds no application state.
   */
  class SchematronParser {
    /**
     * @param {{ parse(text: string): Document }} xmlParser Usually an XmlParser.
     * @param {{ isRuleEnabled?: (id: string) => boolean }} [options]
     */
    constructor(xmlParser, { isRuleEnabled = () => true } = {}) {
      if (!xmlParser || typeof xmlParser.parse !== "function") {
        throw new TypeError("SchematronParser needs an XmlParser to read rule text.");
      }
      if (typeof isRuleEnabled !== "function") throw new TypeError("isRuleEnabled must be a function.");
      this.xmlParser = xmlParser;
      this.isRuleEnabled = isRuleEnabled;
    }

    /**
     * @param {string} text Schematron source.
     * @param {string} [qualifyNs] Target namespace used when the rules declare no sch:ns prefixes.
     * @returns {{ xslt: string, meta: Object[], enabledIds: string[] }}
     * @throws {Error} When the Schematron is not well-formed XML.
     */
    compile(text, qualifyNs) {
      const doc = this.xmlParser.parse(text);
      const meta = [];
      let auto = 0, body = "";
      const nsMap = SchematronParser.namespacesOf(doc);
      const qNs = nsMap.size ? "" : qualifyNs;
      const prepare = expr => SchematronParser.qualifyNamespace(SchematronParser.expandPrefixes(expr, nsMap), qNs);

      for (const pattern of doc.getElementsByTagNameNS(SCH, "pattern")) {
        const patternId = pattern.getAttribute("id") || "";
        for (const rule of schChildren(pattern, "rule")) {
          const context = rule.getAttribute("context");
          if (!context) continue;
          let checks = "";
          const ruleIds = [];
          for (const assertion of schChildren(rule, "assert", "report")) {
            const isReport = assertion.localName === "report";
            const test = assertion.getAttribute("test");
            if (!test) continue;
            const id = assertion.getAttribute("id") || patternId || ("SCH-" + (++auto));
            const severity = SchematronParser.severityOf(assertion.getAttribute("role") || assertion.getAttribute("flag"), isReport);
            const condition = prepare(isReport ? test : `not(${test})`);
            const message = SchematronParser.messageToXslt(assertion, nsMap);
            if (!meta.some(m => m.id === id)) {
              const description = SchematronParser.messageText(assertion);
              meta.push({ id, family: "Schematron", severity, layer: "Business rule", title: description.slice(0, 90) || id, description });
            }
            if (!this.isRuleEnabled(id)) continue;
            if (!ruleIds.includes(id)) ruleIds.push(id);
            checks += `<xsl:if test="${attrEsc(condition)}"><finding id="${attrEsc(id)}" severity="${severity}">` +
              `<xsl:attribute name="asset"><xsl:value-of select="${ASSET_XPATH}"/></xsl:attribute>` +
              `<xsl:attribute name="layer"><xsl:value-of select="@layer"/></xsl:attribute>${message}</finding></xsl:if>`;
          }
          if (checks) {
            const select = SchematronParser.qualifyNamespace(SchematronParser.contextToXPath(SchematronParser.expandPrefixes(context, nsMap)), qNs);
            body += `<xsl:for-each select="${attrEsc(select)}"><matched ids="${attrEsc(ruleIds.join("|"))}"/>${checks}</xsl:for-each>`;
          }
        }
      }

      const xslt = `<?xml version="1.0" encoding="UTF-8"?>\n<xsl:stylesheet version="1.0" xmlns:xsl="${XSLT_NS}">` +
        `<xsl:output method="xml" omit-xml-declaration="yes"/><xsl:template match="/"><findings>${body}</findings></xsl:template></xsl:stylesheet>`;
      const enabledIds = meta.filter(m => this.isRuleEnabled(m.id)).map(m => m.id);
      return { xslt, meta, enabledIds };
    }

    /** Converts a rule context ("Class | /abs/path") into an XPath that ignores namespaces. */
    static contextToXPath(context) {
      return context.split("|").map(part => {
        part = part.trim();
        if (part.startsWith("/") || part.startsWith("descendant")) return part;
        const match = part.match(/^([\w.\-]+)(.*)$/);
        return match ? `//*[local-name()='${match[1]}']${NOT_REFERENCE}${match[2]}` : "//" + part;
      }).join(" | ");
    }

    /** Collects sch:ns prefix declarations, ignoring the reserved xsl prefix. */
    static namespacesOf(doc) {
      const map = new Map();
      for (const ns of doc.getElementsByTagNameNS(SCH, "ns")) {
        const prefix = ns.getAttribute("prefix"), uri = ns.getAttribute("uri");
        if (prefix && uri && prefix !== "xsl") map.set(prefix, uri);
      }
      return map;
    }

    /** Rewrites prefix:name steps into namespace-tolerant local-name() tests. */
    static expandPrefixes(expr, nsMap) {
      if (!expr || !nsMap || !nsMap.size) return expr;
      let out = expr;
      for (const [prefix, uri] of nsMap) {
        const quotedUri = String(uri).replace(/'/g, "&apos;");
        out = out.replace(new RegExp("@" + prefix + ":([\\w.\\-]+)", "g"), (_, name) => `@*[local-name()='${name}']`);
        out = out.replace(new RegExp("(^|[^\\w@:.\\-])" + prefix + ":([\\w.\\-]+)", "g"),
          (_, before, name) => `${before}*[local-name()='${name}' and (namespace-uri()='${quotedUri}' or namespace-uri()='')]`);
      }
      return out;
    }

    /** Adds a namespace test to every local-name() comparison when a target namespace is given. */
    static qualifyNamespace(xpath, ns) {
      if (!ns) return xpath;
      const nsTest = `(namespace-uri()='${ns.replace(/'/g, "&apos;")}' or namespace-uri()='')`;
      return xpath.replace(/local-name\(\)\s*=\s*(['"])([^'"]+)\1/g, (_, quote, name) => `local-name()=${quote}${name}${quote} and ${nsTest}`);
    }

    /** Maps a Schematron role/flag to error, warning or info. */
    static severityOf(role, isReport) {
      role = (role || "").toLowerCase();
      if (["error", "fatal", "assert"].includes(role)) return "error";
      if (["warn", "warning"].includes(role)) return "warning";
      if (["info", "information", "hint"].includes(role)) return "info";
      return isReport ? "info" : "error";
    }

    /** Converts an assertion's mixed content (text, sch:value-of, sch:name) into XSLT. */
    static messageToXslt(assertion, nsMap) {
      let out = "";
      for (const node of assertion.childNodes) {
        if (node.nodeType === 3) out += `<xsl:text>${xmlTextEsc(node.nodeValue)}</xsl:text>`;
        else if (node.nodeType === 1 && node.namespaceURI === SCH) {
          if (node.localName === "value-of") out += `<xsl:value-of select="${attrEsc(SchematronParser.expandPrefixes(node.getAttribute("select") || "", nsMap))}"/>`;
          else if (node.localName === "name") out += `<xsl:value-of select="name()"/>`;
          else out += `<xsl:text>${xmlTextEsc(node.textContent)}</xsl:text>`;
        }
      }
      return out;
    }

    /** Plain-text form of an assertion message, used for rule titles. */
    static messageText(assertion) { return assertion.textContent.replace(/\s+/g, " ").trim(); }
  }

  if (typeof module === "object" && module.exports) module.exports = SchematronParser;
  else root.CimSchematronParser = SchematronParser;
})(globalThis);
