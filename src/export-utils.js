/* Derived from CIM Assure v2.177.2 export utilities.
 * Copyright (c) 2026 Surveying And Mapping, LLC (SAM). All rights reserved.
 * Subject to the original evaluation terms; not for redistribution.
 */
(function (root) {
  "use strict";
  // BEGIN PRESERVED BASELINE
  const XML_ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
  const xesc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => XML_ESC[c])

    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "");
  const utf8 = (s) => new TextEncoder().encode(s);

  let CRC_TABLE = null;
  function crcTable() {
    if (CRC_TABLE) return CRC_TABLE;
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); t[i] = c >>> 0; }
    return (CRC_TABLE = t);
  }
  function crc32(bytes) {
    const t = crcTable(); let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = t[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function zipStore(files) {

    const enc = files.map(f => ({ name: utf8(f.name), data: f.data ? f.data : utf8(f.text) }));
    let size = 0;
    for (const f of enc) size += 30 + f.name.length + f.data.length + 46 + f.name.length;
    size += 22;
    const out = new Uint8Array(size), dv = new DataView(out.buffer);
    let off = 0;
    const u16 = (v) => { dv.setUint16(off, v, true); off += 2; };
    const u32 = (v) => { dv.setUint32(off, v >>> 0, true); off += 4; };
    const raw = (b) => { out.set(b, off); off += b.length; };
    const entries = [];
    for (const f of enc) {
      const crc = crc32(f.data), local = off;
      u32(0x04034b50); u16(20); u16(0); u16(0); u16(0); u16(0);
      u32(crc); u32(f.data.length); u32(f.data.length);
      u16(f.name.length); u16(0);
      raw(f.name); raw(f.data);
      entries.push({ f, crc, local });
    }
    const cdStart = off;
    for (const e of entries) {
      u32(0x02014b50); u16(20); u16(20); u16(0); u16(0); u16(0); u16(0);
      u32(e.crc); u32(e.f.data.length); u32(e.f.data.length);
      u16(e.f.name.length); u16(0); u16(0); u16(0); u16(0); u32(0); u32(e.local);
      raw(e.f.name);
    }
    const cdSize = off - cdStart;
    u32(0x06054b50); u16(0); u16(0); u16(entries.length); u16(entries.length); u32(cdSize); u32(cdStart); u16(0);
    return out;
  }

  function csvCell(v) {
    let t = String(v == null ? "" : v);
    if (/^[=+\-@\t\r]/.test(t) && !(t.trim() !== "" && isFinite(Number(t)))) t = "'" + t;
    return '"' + t.replace(/"/g, '""') + '"';
  }
  // END PRESERVED BASELINE
  const api = { xesc, zipStore, csvCell };
  root.CimExportUtils = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
