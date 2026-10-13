/* Derived from CIM Assure v2.177.2 CSV parsing.
 * Copyright (c) 2026 Surveying And Mapping, LLC (SAM). All rights reserved.
 * Subject to the original evaluation terms; not for redistribution.
 */
(function (root) {
  "use strict";
  // BEGIN PRESERVED BASELINE
  function csvDelimiter(text) {
    const first = (text.match(/^[^\n]*/) || [""])[0];
    let best = ",", bestN = -1;
    for (const d of [",", ";", "\t", "|"]) { const n = first.split(d).length - 1; if (n > bestN) { bestN = n; best = d; } }
    return bestN > 0 ? best : ",";
  }
  function parseCsvRows(text, delim) {
    const rows = []; let row = [], field = "", i = 0, q = false; const s = text.replace(/^﻿/, "");
    const pushF = () => { row.push(field); field = ""; }; const pushR = () => { pushF(); rows.push(row); row = []; };
    while (i < s.length) {
      const c = s[i];
      if (q) {
        if (c === '"') { if (s[i + 1] === '"') { field += '"'; i += 2; continue; } q = false; i++; continue; }
        field += c; i++; continue;
      }
      if (c === '"') { q = true; i++; continue; }
      if (c === delim) { pushF(); i++; continue; }
      if (c === "\r") { i++; continue; }
      if (c === "\n") { pushR(); i++; continue; }
      field += c; i++;
    }
    if (field.length || row.length) pushR();
    return rows.filter(r => r.length > 1 || (r.length === 1 && r[0].trim() !== ""));
  }

  // END PRESERVED BASELINE
  const api = { csvDelimiter, parseCsvRows };
  root.CimCsv = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
