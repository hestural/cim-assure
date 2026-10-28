/* Adapted from CIM Assure v2.177.2 XML finding mapping.
 * Copyright (c) 2026 Surveying And Mapping, LLC (SAM). All rights reserved.
 * Subject to the original evaluation terms; not for redistribution.
 */
(function (root) {
  "use strict";
  class XmlFindingMapper {
    constructor({ isEquipment }) { this.isEquipment = isEquipment; }
    sourceLines(text) {
      const map = {};
      text.split(/\n/).forEach((ln, i) => {
        for (const m of ln.matchAll(/\bid="([^"]+)"/g)) if (!(m[1] in map)) map[m[1]] = i + 1;
        for (const m of ln.matchAll(/\brdf:ID="([^"]+)"/g)) if (!(m[1] in map)) map[m[1]] = i + 1;
        for (const m of ln.matchAll(/<(?:\w+:)?mRID>([^<]+)<\/(?:\w+:)?mRID>/g)) { const v = m[1].trim(); if (v && !(v in map)) map[v] = i + 1; }
      });
      return map;
    }

    missingMridLines(text) {
      const lines = text.split(/\n/), stack = [], out = [];
      for (let i = 0; i < lines.length; i++) {
        const ln = lines[i].trim(); let m;
        if ((m = ln.match(/^<(?:\w+:)?([A-Za-z_][\w.\-]*)(?:\s[^>]*)?>(.*?)<\/(?:\w+:)?\1>\s*$/))) {
          if (m[1] === "mRID" && m[2].trim() === "" && stack.length && this.isEquipment(stack[stack.length - 1])) out.push(i + 1);
        } else if ((m = ln.match(/^<(?:\w+:)?([A-Za-z_][\w.\-]*)(?:\s[^>]*)?\/>\s*$/))) {
          if (m[1] === "mRID" && stack.length && this.isEquipment(stack[stack.length - 1])) out.push(i + 1);
        } else if ((m = ln.match(/^<(?:\w+:)?([A-Za-z_][\w.\-]*)(?:\s[^>]*)?>\s*$/))) { stack.push(m[1]); }
        else if (ln.match(/^<\/(?:\w+:)?[A-Za-z_][\w.\-]*>\s*$/)) { stack.pop(); }
      }
      return out;
    }

    toFinding(is) {
      const sev = is.severity === "error" ? "Violation" : is.severity === "warning" ? "Warning" : "Info";

      const kind = is.family === "Schematron" ? "rule" : "structure";
      return { severity: sev, kind, focus: is.asset || "-", focusTerm: null, path: is.ruleId || is.family, value: is.line ? "line " + is.line : "—", valueTerm: null, message: is.message };
    }
  }
  if (typeof module === "object" && module.exports) module.exports = XmlFindingMapper;
  else root.CimXmlFindingMapper = XmlFindingMapper;
})(globalThis);
