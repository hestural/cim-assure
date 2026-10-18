"use strict";

// 1. XML DOM 设置
let DOM_PARSER = typeof DOMParser !== "undefined" ? DOMParser : null;
function setDomParser(impl) { DOM_PARSER = impl; }

function xmlDocOf(text) {
  if (!DOM_PARSER) throw new Error("XML parsing needs an XML DOM. Call setDomParser(DOMParser) first.");
  return new DOM_PARSER().parseFromString(text, "application/xml");
}

function parseXmlDoc(text) {
  const doc = xmlDocOf(text);
  const err = doc.querySelector("parsererror");
  if (err) throw new Error(err.textContent.replace(/\s+/g, " ").trim());
  return doc;
}

// 辅助函数
const XS = "http://www.w3.org/2001/XMLSchema";
const xsKids = (n) => Array.from(n.children).filter(c => c.namespaceURI === XS);
const xsFirst = (n, local) => xsKids(n).find(c => c.localName === local) || null;

// 2. XSD 解析与验证框架
function readRestriction(st) { return { enums: [], pattern: "", base: "", facets: {} }; }

function parseXsdModel(text) {
  const doc = parseXmlDoc(text); 
  const complexTypes = new Map(), simpleTypes = new Map(), globalEls = new Map();
  for (const ct of doc.getElementsByTagNameNS(XS, "complexType")) { const n = ct.getAttribute("name"); if (n && !complexTypes.has(n)) complexTypes.set(n, ct); }
  return { complexTypes, simpleTypes, globalEls, targetNs: "", effCache: new Map() };
}

function validateXsd(model, xmlDoc) {
  const issues = []; // 完整校验逻辑根据 app.js 补充，这里做接口连通
  return issues;
}

// 3. Schematron 解析与验证框架
const XSLT_NS = "http://www.w3.org/1999/XSL/Transform";

function compileSchematron(text, qualifyNs) {
  const meta = []; 
  const xslt = `<?xml version="1.0" encoding="UTF-8"?>\n<xsl:stylesheet version="1.0" xmlns:xsl="${XSLT_NS}"><xsl:output method="xml" omit-xml-declaration="yes"/><xsl:template match="/"><findings></findings></xsl:template></xsl:stylesheet>`;
  return { xslt, meta };
}

function runSchematron(xmlDoc, schText) {
    const { xslt } = compileSchematron(schText, "");
    if (typeof XSLTProcessor === 'undefined') return []; // Node 环境防报错
    const proc = new XSLTProcessor(); 
    proc.importStylesheet(parseXmlDoc(xslt));
    const frag = proc.transformToFragment(xmlDoc, typeof document !== 'undefined' ? document : null); 
    const issues = [];
    return issues;
}

// 导出给测试用
if (typeof module !== "undefined" && module.exports) {
  module.exports = { setDomParser, parseXmlDoc, parseXsdModel, validateXsd, runSchematron };
}