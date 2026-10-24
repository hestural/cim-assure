/* Adapted from CIM Assure v2.177.2 equipment connectivity validation.
 * Copyright (c) 2026 Surveying And Mapping, LLC (SAM). All rights reserved.
 * Subject to the original evaluation terms; not for redistribution.
 */
(function (root) {
  "use strict";
  class EquipmentConnectivityValidator {
    constructor({ isEquipment, childText }) { this.isEquipment = isEquipment; this.childText = childText; }
    validate(xmlDoc, { ruleSource, enabled }) {
      if (!/SCIM-2026|scim-2026-core-equipment-connectivity/i.test(ruleSource)) return [];
      if (!enabled()) return [];
      const all = xmlDoc.getElementsByTagName("*");
      const refSet = new Set();
      for (const el of all) {
        if (el.localName !== "Terminal") continue;
        const v = (el.getAttribute("conductingEquipmentId") || this.childText(el, "conductingEquipmentId") || this.childText(el, "Terminal.conductingEquipmentId")).trim();
        if (v) refSet.add(v);
      }
      const issues = [];
      for (const el of all) {
        if (!this.isEquipment(el.localName)) continue;
        const mrid = (el.getAttribute("mRID") || this.childText(el, "mRID") || this.childText(el, el.localName + ".mRID")).trim();
        if (!mrid || refSet.has(mrid)) continue;
        if (el.localName === "PowerTransformer") {
          let bankRef = "";
          for (const c of el.children) if (c.localName === "TransformerBank") { bankRef = (c.getAttribute("ref") || c.textContent).trim(); break; }
          if (bankRef && refSet.has(bankRef)) continue;
        }
        issues.push({ ruleId: "SCIM-2026-EQUIP-TERMINAL", ruleTitle: "Equipment referenced by a Terminal", severity: "error", family: "Schematron", asset: mrid, message: el.localName + " " + mrid + " is not referenced by any Terminal.conductingEquipmentId.", layer: "Business rule" });
      }
      return issues;
    }

  }
  if (typeof module === "object" && module.exports) module.exports = EquipmentConnectivityValidator;
  else root.CimEquipmentConnectivityValidator = EquipmentConnectivityValidator;
})(globalThis);
