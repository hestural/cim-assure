'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { createServer } = require('../tools/serve.cjs');

test('prototype launcher serves the workflow and fixtures without exposing repository metadata', async t => {
  const server = createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const port = server.address().port;
  const request = (url, method = 'GET') => new Promise((resolve, reject) => {
    const req = http.request({ hostname: '127.0.0.1', port, path: url, method }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString() }));
    });
    req.on('error', reject); req.end();
  });
  const home = await request('/');
  assert.equal(home.status, 302);
  assert.equal(home.headers.location, '/demo/');
  for (const url of ['/demo/', '/src/', '/src/parsers/xml-parser.js',
    '/baseline/cim-assure-eval.html', '/tests/browser-regression.html',
    '/tests/fixtures/risk-results/UseCase1-RiskResults.xml']) {
    const response = await request(url);
    assert.equal(response.status, 200, url);
    assert.ok(response.body.length > 0);
    assert.equal(response.headers['cache-control'], 'no-store');
  }
  assert.match((await request('/src/parsers/xml-parser.js')).headers['content-type'], /javascript/);
  const head = await request('/src/', 'HEAD');
  assert.equal(head.status, 200); assert.equal(head.body, '');
  assert.ok(Number(head.headers['content-length']) > 0);
  for (const url of ['/.git/config', '/package.json', '/.env', '/src/%2e%2e/.git/config',
    '/src/%5c..%5c.git/config', '/src/missing.js']) {
    assert.equal((await request(url)).status, 404, url);
  }
  assert.equal((await request('/src/%zz')).status, 400);
  assert.equal((await request('/src/', 'POST')).status, 405);
});
