// v40: stadium style resolution + visual-only guard. The style system must give every venue a sensible look from the
// data the game already has (roofs, shapes, levels), and nothing outside the renderers may read it.
const fs = require('fs'), vm = require('vm'), JS = require('../../lib/paths').JS;
const ctx = { console, Math, JSON, Object, Array, Set }; vm.createContext(ctx);
vm.runInContext('var RN = {}; var PHY = { HALFW: 26.65 }; var U = { clamp: (v, a, b) => Math.max(a, Math.min(b, v)) };', ctx);
vm.runInContext(fs.readFileSync(JS + '/stadium.js', 'utf8').replace(/^'use strict';/, '').replace(/^const (\w+) =/gm, 'var $1 ='), ctx, { filename: 'stadium.js' });
let pass = 0, fail = 0; const T = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); c ? pass++ : fail++; };
const S = (ab, level, venue, weather) => ctx.RN.stadiumStyle({ homeAbbr: ab, level, venue: venue || { rows: 16, upper: 14 }, weather: weather || {} });
const IN = { type: 'clear', indoor: true };
T(S('DET', 'nfl', null, IN).key === 'dome', 'Ford Field: fixed dome');
T(S('NO', 'nfl', null, IN).key === 'dome' && S('MIN', 'nfl', null, IN).key === 'dome' && S('LV', 'nfl', null, IN).key === 'dome', 'Superdome / U.S. Bank / Allegiant: fixed roofs');
for (const ab of ['ATL', 'ARI', 'HOU', 'IND', 'DAL']) T(S(ab, 'nfl', null, IN).key === 'retract' && S(ab, 'nfl', null, IN).closed, ab + ': retractable roof, drawn closed for an indoor game');
T(S('DAL', 'nfl', null, { type: 'clear' }).key === 'modern', 'a retractable roof without an indoor game is drawn open');
T(S('LAR', 'nfl', null, IN).key === 'canopy' && S('LAC', 'nfl', null, IN).key === 'canopy', 'SoFi: translucent canopy');
T(S('SEA', 'nfl').key === 'partial' && !S('SEA', 'nfl').closed, 'Lumen Field: open bowl with roofs over the seats');
T(S('KC', 'nfl').key === 'modern', 'open-air NFL stadium: modern');
T(S('XYZ', 'nfl', null, IN).key === 'dome', 'any game the schedule marks indoors gets a roof (never sky)');
for (const ab of ['SYR', 'NDSU', 'UNI', 'UTSA']) T(S(ab, 'college', { rows: 16, upper: 10, roof: true }).key === 'dome', ab + ': college dome');
T(S('MICH', 'college', { rows: 24, upper: 0, shape: 'bowl' }).key === 'bowl', 'the Big House: single bowl');
T(S('OSU', 'college', { rows: 16, upper: 14, shape: 'horseshoe' }).key === 'multitier', 'the Horseshoe: multi-tier');
T(S('APP', 'college', { rows: 12, upper: 0, shape: 'sides' }).key === 'open', 'sideline-only stadium: open');
T(S('CBC', 'hs', { rows: 9, shape: 'hs' }).key === 'hs', 'high school field');
T(S('', 'college', { rows: 3, indoor: true }).key === 'facility', 'practice facility keeps its indoor look');
T(ctx.RN.stadiumStyle(null).key === 'bowl' || ctx.RN.stadiumStyle(null).key === 'multitier', 'no match info: a safe default');
// visual-only: only the renderers may touch the style system or the v40 drawing helpers
const allowed = new Set(['render.js', 'stadium.js', 'player3d.js', 'field3d.js']), offenders = [];   // v49: FIELD3D is a renderer too
for (const f of fs.readdirSync(JS)) { if (!f.endsWith('.js') || allowed.has(f)) continue; const s = fs.readFileSync(JS + '/' + f, 'utf8'); if (/stadiumStyle|_sty\(|crowdSurf|texSurf|roof40|ROOFS\b/.test(s)) offenders.push(f); }
T(!offenders.length, 'no gameplay/save/sync file reads the visual style system ' + JSON.stringify(offenders));
console.log(pass + ' passed, ' + fail + ' failed');
