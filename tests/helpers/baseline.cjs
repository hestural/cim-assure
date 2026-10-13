const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const root = path.join(__dirname, '../..');
function originalComponent(module, exports) {
  const source = fs.readFileSync(path.join(root, 'baseline/cim-assure-eval.html'), 'utf8');
  const entries = JSON.parse(fs.readFileSync(path.join(root, 'tests/extractions.json'), 'utf8'));
  const entry = entries.find(item => item.module === module);
  assert.ok(entry, 'registered component');
  const code = entry.blocks.map(({start, end}) => {
    const from = source.indexOf(start), to = source.indexOf(end, from);
    assert.ok(from >= 0 && to > from);
    return source.slice(from, to);
  }).join('\n');
  const context = vm.createContext({ TextEncoder, Uint8Array, Uint32Array, DataView });
  vm.runInContext(code + '\nthis.api = { ' + exports.join(', ') + ' };', context);
  return context.api;
}
module.exports = { originalComponent };
