// Save compatibility: SAVE.migrate must only ADD fields. Every value present in an old save survives unchanged
// (news entries that are null are the one documented clean-up). Run on real saves from earlier versions.
const { load } = require('../../lib/paths');
const fs = require('fs'), path = require('path');
const ctx = load(['util', 'data', 'save'], { location: { protocol: 'file:' }, localStorage: { getItem: () => null } });
const FIX = path.join(__dirname, '..', '..', 'fixtures');
let pass = 0, fail = 0; const T = (ok, name) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); ok ? pass++ : fail++; };
function lost(a, b, p, out) {   // every leaf of a must exist with the same value in b
  if (a === null || typeof a !== 'object') { if (a !== b) out.push(p + ': ' + JSON.stringify(a) + ' → ' + JSON.stringify(b)); return out; }
  if (b === null || typeof b !== 'object') { out.push(p + ': object → ' + JSON.stringify(b)); return out; }
  for (const k of Object.keys(a)) { if (p === '.news' || k === '_v') continue; lost(a[k], b[k], p + '.' + k, out); }
  return out;
}
for (const f of fs.readdirSync(FIX).filter((n) => /^career_.*\.json$/.test(n))) {
  const orig = JSON.parse(fs.readFileSync(path.join(FIX, f), 'utf8'));
  const m = ctx.SAVE.migrate(JSON.parse(JSON.stringify(orig)));
  const diff = lost(orig, m, '', []);
  T(diff.length === 0, f + ': nothing changed or dropped' + (diff.length ? ' — ' + diff.slice(0, 5).join(' | ') : ''));
  T(m._v === ctx.SAVE.VERSION, f + ': stamped with the current save version ' + ctx.SAVE.VERSION);
  const again = ctx.SAVE.migrate(JSON.parse(JSON.stringify(m)));
  T(JSON.stringify(again) === JSON.stringify(m), f + ': migrating twice changes nothing');
  // a save with an unfinished game from an older version keeps it, and gets the new fields the game needs
  for (const g of fs.readdirSync(FIX).filter((n) => /^match_.*\.json$/.test(n))) {
    const mid = JSON.parse(JSON.stringify(orig)); mid.currentMatch = JSON.parse(fs.readFileSync(path.join(FIX, g), 'utf8'));
    const mm = ctx.SAVE.migrate(JSON.parse(JSON.stringify(mid)));
    const d2 = lost(mid.currentMatch, mm.currentMatch, '.currentMatch', []);
    T(d2.length === 0, f + ' + unfinished game ' + g + ': game state kept' + (d2.length ? ' — ' + d2.slice(0, 5).join(' | ') : ''));
    if (ctx.GAMEFLOW && ctx.GAMEFLOW.adopt) { const st = ctx.GAMEFLOW.adopt(mm.currentMatch); T(!!st, g + ': shared game flow adopts the resumed game (' + st + ')'); }
  }
}
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
