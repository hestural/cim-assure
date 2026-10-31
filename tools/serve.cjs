'use strict';
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8', '.xsd': 'application/xml; charset=utf-8',
  '.sch': 'application/xml; charset=utf-8', '.rdf': 'application/xml; charset=utf-8'
};
const inside = (root, file) => file === root || file.startsWith(root + path.sep);

// Only the application, reference build, demo and browser fixtures are served.
// Repository metadata, local configuration and unrelated files stay outside the server.
function createServer(root = ROOT) {
  return http.createServer(async (req, res) => {
    const reply = (status, text) => {
      res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(req.method === 'HEAD' ? undefined : text);
    };
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.setHeader('Allow', 'GET, HEAD');
      reply(405, 'Use GET or HEAD.');
      return;
    }
    let pathname;
    try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
    catch { reply(400, 'Invalid URL.'); return; }
    if (pathname === '/') {
      res.writeHead(302, { Location: '/demo/' }).end();
      return;
    }
    if (pathname.includes('\\') || pathname.includes('\0') ||
        pathname.split('/').some(part => part.startsWith('.'))) {
      reply(404, 'Not found.'); return;
    }
    const allowed = /^\/(src|demo|baseline)\//.test(pathname) ||
      /^\/tests\/fixtures\//.test(pathname) ||
      /^\/tests\/browser-regression\.(html|js)$/.test(pathname);
    if (!allowed) { reply(404, 'Not found.'); return; }
    let file = path.resolve(root, '.' + pathname);
    try {
      if (!inside(root, file)) { reply(404, 'Not found.'); return; }
      if ((await fs.stat(file)).isDirectory()) file = path.join(file, 'index.html');
      const real = await fs.realpath(file);
      // A symlink must not expose files outside its allowed top-level directory.
      const sectionRoot = await fs.realpath(path.join(root, pathname.split('/')[1]));
      if (!inside(sectionRoot, real) || !inside(await fs.realpath(root), real)) {
        reply(404, 'Not found.'); return;
      }
      const data = await fs.readFile(real);
      res.writeHead(200, {
        'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream',
        'Content-Length': data.length,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      });
      res.end(req.method === 'HEAD' ? undefined : data);
    } catch (error) {
      reply(['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM'].includes(error.code) ? 404 : 500,
        'Unable to read this file.');
    }
  });
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const validArgs = args.length === 0 || (args.length === 2 && args[0] === '--port');
  const port = args.length ? Number(args[1]) : 8766;
  if (!validArgs || !Number.isInteger(port) || port < 1 || port > 65535) {
    console.error('Usage: npm start -- --port 8766 (port must be 1–65535)');
    process.exitCode = 1;
  } else {
    const server = createServer();
    server.on('error', error => {
      console.error(error.code === 'EADDRINUSE'
        ? `Port ${port} is in use. Choose another: npm start -- --port ${port === 65535 ? 8766 : port + 1}`
        : `Could not start the local server: ${error.message}`);
      process.exitCode = 1;
    });
    server.listen(port, '127.0.0.1', () => {
      console.log(`CIM Assure prototype: http://127.0.0.1:${port}/`);
      console.log('Local computer only. Press Ctrl+C to stop.');
    });
    for (const signal of ['SIGINT', 'SIGTERM']) {
      process.on(signal, () => { server.close(); server.closeAllConnections(); });
    }
  }
}

module.exports = { createServer };
