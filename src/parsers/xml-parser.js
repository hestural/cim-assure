/* Derived from CIM Assure v2.177.2 XML parsing.
 * Copyright (c) 2026 Surveying And Mapping, LLC (SAM). All rights reserved.
 * Subject to the original evaluation terms; not for redistribution.
 */
(function (root) {
  "use strict";

  /**
   * Turns XML text into a DOM Document and reports malformed XML as an Error.
   *
   * The DOM factory is injected rather than read from a global, so the
   * application keeps control of which DOMParser is used (app.js setDomParser)
   * and tests can supply their own. XsdParser and SchematronParser receive an
   * instance of this class instead of parsing XML themselves.
   */
  class XmlParser {
    /**
     * @param {(text: string) => Document} createDocument Builds an XML Document from text.
     */
    constructor(createDocument) {
      if (typeof createDocument !== "function") {
        throw new TypeError("XmlParser needs a function that creates an XML Document from text.");
      }
      this.createDocument = createDocument;
    }

    /**
     * @param {string} text XML source.
     * @returns {Document}
     * @throws {Error} Carrying the parser's own message when the XML is malformed.
     */
    parse(text) {
      const doc = this.createDocument(text);
      const error = doc.querySelector("parsererror");
      if (error) throw new Error(error.textContent.replace(/\s+/g, " ").trim());
      return doc;
    }
  }

  // Classic-script global for the browser, CommonJS for Node tests,
  // following the existing findings-filter.js pattern.
  if (typeof module === "object" && module.exports) module.exports = XmlParser;
  else root.CimXmlParser = XmlParser;
})(globalThis);
