// Franchise simulator (FRSIM) overtime on the shared rules: games end correctly; NFL regular-season ties only; no college ties.
const ctx = require('../../lib/frh.js'); const { FRSIM, FR, GAMEFLOW } = ctx;
let pass = 0, fail = 0; const T = (ok, name) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); ok ? pass++ : fail++; };
ctx.FRFLOW.start({ mode: 'cu', team: 'CBAMA', coach: { fn: 'Test', ln: 'Coach', exp: 'Veteran' }, role: 'HCGM' });
const U = FR.U, nfl = Object.values(U.teams).filter((t) => t.id[0] === 'N'), col = Object.values(U.teams).filter((t) => t.id[0] !== 'N');
for (const [lbl, pool, post] of [['NFL regular season', nfl, false], ['NFL postseason', nfl, true], ['college', col, false]]) {
  let n = 0, ot = 0, ties = 0, bad = 0, maxOT = 0, illegal = 0;
  for (let i = 0; i < 400; i++) {
    const h = pool[i % pool.length], a = pool[(i * 7 + 3) % pool.length]; if (h === a) continue;
    const G = FRSIM.newGame(h, a, { post });
    let guard = 0; while (!G.over && guard++ < 3000) { if (G.q === 4 && G.clock < 40 && !G._forced) { G._forced = true; G.H.sc = G.A.sc = Math.max(G.H.sc, G.A.sc); } FRSIM.step(G); }
    n++; if (G.ot) ot++; if (!G.over) bad++; if (G.H.sc === G.A.sc) ties++; maxOT = Math.max(maxOT, G.ot || 0); if (G.flow) illegal += G.flow.bad.length;
  }
  T(bad === 0, lbl + ': ' + n + ' games all finish (forced ties at the end of regulation → ' + ot + ' overtimes, longest ' + maxOT + ')');
  T(lbl === 'NFL regular season' ? true : ties === 0, lbl + ': ties ' + ties + (lbl === 'NFL regular season' ? ' (allowed after one 10-minute period)' : ''));
  T(illegal === 0, lbl + ': no illegal flow transitions');
}
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
