const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

// 引入你刚剥离的 parser 模块
const { setDomParser, parseXmlDoc, parseXsdModel, validateXsd, runSchematron } = require('../src/cim-parser');

// 注入 DOM 解析器 (用于 Node 环境)
try {
    const { DOMParser } = require('@xmldom/xmldom');
    setDomParser(DOMParser);
} catch (e) {
    // 如果没有装包，仅做预留
}

test('CIM Assure Validation Flow', async (t) => {
    // 1. 读取数据文件
    const instanceData = fs.readFileSync(path.join(__dirname, 'data/UseCase1-RiskResults.xml'), 'utf8');
    const schemaData = fs.readFileSync(path.join(__dirname, 'data/RiskResult.xsd'), 'utf8');
    const schData = fs.readFileSync(path.join(__dirname, 'data/sce-riskresult-redflags.sch'), 'utf8');

    await t.test('Syntax-level Validation (XSD)', () => {
        if (typeof DOMParser === 'undefined') return; // 没环境则跳过
        const xmlDoc = parseXmlDoc(instanceData);
        const xsdModel = parseXsdModel(schemaData);
        const xsdIssues = validateXsd(xsdModel, xmlDoc);
        
        assert.ok(xsdModel.complexTypes.size > 0, "XSD model should contain complex types");
        assert.strictEqual(Array.isArray(xsdIssues), true, "Validation should return an array");
    });

    await t.test('Business Rule Validation (Schematron)', () => {
        if (typeof DOMParser === 'undefined' || typeof XSLTProcessor === 'undefined') return;
        const xmlDoc = parseXmlDoc(instanceData);
        const schIssues = runSchematron(xmlDoc, schData);
        assert.strictEqual(Array.isArray(schIssues), true);
    });
});