const fs = require('node:fs'),
  vm = require('node:vm'),
  zlib = require('node:zlib'),
  assert = require('node:assert/strict'),
  path = require('node:path');
const js = (name) => fs.readFileSync(path.resolve(__dirname, '../docs', name + '.js'), 'utf8');
const ctx = { window: {} };
vm.runInNewContext(js('flows'), ctx);
const data = JSON.parse(zlib.gunzipSync(Buffer.from(ctx.window.WASTE_DATA, 'base64')));
const model = vm.runInNewContext(js('model') + ';wasteModel(data)', { data });
const stats = model.update(63);
assert.equal(stats.count, 321);
assert.equal(stats.kg, 25150954451);
assert.equal(model.areas.length, 296);
assert.equal(model.edges.length, 20947);
const assigned = new Set(model.areas.flatMap((a) => [a.local, a.county]));
assert.equal(assigned.size, 321);
let geo = 0;
for (const a of model.authorities) {
  assert(assigned.has(a));
  assert(a.score >= 0 && a.score <= 1);
  for (const r of a.roots) {
    assert.equal(
      r.kg,
      r.bands.reduce((a, b) => a + b, 0),
    );
    if (r.site.point) geo += r.kg;
  }
  for (const r of a.rows) {
    assert(r.kg >= 0);
    assert(!r.checks, 'Private operator data in public build');
    if (r.kg) assert(r.quarters > 0 && r.quarters < 16);
    assert(r.history >= 0 && r.history < 1024);
    if (r.edge) assert(r.rank >= 0 && r.rank <= 4);
    if (r.site.proof[2]) assert(r.site.proof[2].startsWith('/government/publications/'));
    if (r.site.precision === 'UK PRTR fallback') assert.equal(r.site.proof[1], 'fallback');
    assert(r.site);
    if (r.parent) assert(r.parent.id < r.id);
  }
}
assert.equal(geo, 24686038747);
for (const edge of model.edges) {
  assert(edge.kg > 0);
  assert([...edge.from, ...edge.to, ...edge.control].every(Number.isFinite));
}
console.log('Verified all areas, route coordinates, receipts and score bands.');

assert(!model.internal);
assert.equal(model.edges.filter((e) => e.rank === 4).length, 12);
assert.equal(model.edges.filter((e) => e.rank === 0).length, 871);
assert.equal(model.edges.filter((e) => e.records.some((r) => r.history)).length, 10569);
assert.equal(model.authorities.find((a) => a.name === 'Cornwall').rows[65].rank, 0);
assert.equal(
  model.authorities.find((a) => a.name === 'Merseyside WDA (MBC)').rows[153].site.precision,
  'UK PRTR fallback',
);
