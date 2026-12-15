'use strict';
// =====================================================================
//  NFL DATABASE — the one source for NFL players in every mode.
//  Built from MADDEN26 (js/madden_data.js: Madden NFL 26 final ratings, leaguestation.com).
//  Franchise rosters, career NFL teams and teammates, multiplayer/quick-game lineups, the player
//  search and team ratings all read from here. NFL_ROSTER (rosters.js) is rebuilt from it at load.
//  Not on the source site (so not invented): jersey numbers (kept from the game's old roster where the
//  name matches, otherwise assigned and flagged), ages, development traits, contracts, kick ratings.
// =====================================================================
const NFLDB = {
  _cache: {},
  ok() { return typeof MADDEN26 !== 'undefined'; },
  teams() { return this.ok() ? Object.keys(MADDEN26.teams) : []; },
  key(ab) { return this.ok() && MADDEN26.teams[ab] ? ab : ({ ARZ: 'ARI', ARI: 'ARZ' }[ab] || ab); },
  // number ranges by position (NFL numbering rules), used only when the number isn't known
  NUMS: { QB: [[1, 19]], HB: [[20, 49], [0, 9]], WR: [[10, 19], [80, 89], [0, 9]], TE: [[80, 89], [40, 49]], OT: [[60, 79]], OG: [[60, 79], [50, 59]], C: [[50, 79]], DE: [[90, 99], [50, 59], [40, 49]], DT: [[90, 99], [50, 79]], LB: [[40, 59], [0, 9]], CB: [[20, 49], [0, 9]], S: [[20, 49], [0, 9]], K: [[1, 19]], P: [[1, 19]] },
  players(ab) {
    ab = this.key(ab); if (this._cache[ab]) return this._cache[ab];
    const rows = this.ok() && MADDEN26.teams[ab]; if (!rows) return [];
    const A = MADDEN26.attrs;
    const L = rows.filter((r) => r[2]).map((r, i) => {
      const [n, mp, pos, num, ht, wt, ovr, s] = r, R = {};
      A.forEach((k, j) => { R[k] = +s.substr(j * 2, 2); });
      // kicking ratings aren't on the site: kickers/punters get KPW/KAC from their Madden OVR (estimate); everyone else a non-kicker floor
      R.KPW = pos === 'K' || pos === 'P' ? U.clamp(ovr + 3, 50, 99) : 30; R.KAC = pos === 'K' || pos === 'P' ? U.clamp(ovr, 50, 99) : 30;
      const sp = n.split(' '); return { n, first: sp[0], last: sp.slice(1).join(' ') || sp[0], mp, pos, num, numAssigned: num == null, ht, wt, ovr, R, src: 'M26' };
    });
    // jersey numbers come from the verified table (js/numbers_data.js: official 2025 NFL rosters, Madden site as fallback).
    // A player with no verified number wears none ('') — the game never makes one up for a real player.
    const V = (typeof NFL_NUMS !== 'undefined' && NFL_NUMS[ab]) || {};
    for (const p of L) { const v = V[p.n]; if (v != null) { p.num = v; p.numVerified = true; } else { p.num = ''; p.numVerified = false; } }
    // depth order inside each position: Madden OVR
    L.sort((a, b) => b.ovr - a.ovr);
    return (this._cache[ab] = L);
  },
  at(ab, pos) { return this.players(ab).filter((p) => p.pos === pos); },
  find(name, ab) { const L = ab ? this.players(ab) : this.teams().flatMap((t) => this.players(t)); return L.find((p) => p.n === name); },
  // team ratings from the starters (same weights in every mode)
  team(ab) {
    const g = (pos, n) => { const L = this.at(ab, pos).slice(0, n); return L.length ? L.reduce((a, p) => a + p.ovr, 0) / L.length : 70; };
    const ol = [...this.at(ab, 'OT').slice(0, 2), ...this.at(ab, 'OG').slice(0, 2), ...this.at(ab, 'C').slice(0, 1)], olv = ol.length ? ol.reduce((a, p) => a + p.ovr, 0) / ol.length : 70;
    const off = 0.24 * g('QB', 1) + 0.1 * g('HB', 1) + 0.2 * g('WR', 3) + 0.08 * g('TE', 1) + 0.38 * olv;
    const def = 0.17 * g('DE', 2) + 0.15 * g('DT', 2) + 0.2 * g('LB', 3) + 0.28 * g('CB', 3) + 0.2 * g('S', 2);
    const st = 0.6 * g('K', 1) + 0.4 * g('P', 1);
    return { off: Math.round(off), def: Math.round(def), st: Math.round(st), ovr: Math.round(0.45 * off + 0.45 * def + 0.1 * st) };
  },
  // in-game lineup for the engine (names, numbers and real ratings)
  slots(ab) {
    const P = (pos, i) => this.at(ab, pos)[i], e = (p) => p && { name: ROSTERS.last(p.n), full: p.n, num: p.num, R: Object.assign({}, p.R) }, o = {};
    o.QB = e(P('QB', 0)); o.RB = e(P('HB', 0)); o.TE = e(P('TE', 0)); o.X = e(P('WR', 0)); o.Z = e(P('WR', 1)); o.SL = e(P('WR', 2));
    o.LT = e(P('OT', 0)); o.RT = e(P('OT', 1)); o.LG = e(P('OG', 0)); o.RG = e(P('OG', 1)); o.C = e(P('C', 0));
    o.DE1 = e(P('DE', 0)); o.DE2 = e(P('DE', 1)); o.DT1 = e(P('DT', 0)); o.DT2 = e(P('DT', 1));
    o.LB1 = e(P('LB', 0)); o.LB2 = e(P('LB', 1)); o.LB3 = e(P('LB', 2)); o.CB1 = e(P('CB', 0)); o.CB2 = e(P('CB', 1)); o.NB = e(P('CB', 2)); o.S1 = e(P('S', 0)); o.S2 = e(P('S', 1));
    o.KR = e(P('WR', 3) || P('WR', 2)); o.KR2 = e(P('HB', 1) || P('HB', 0)); o.K = e(P('K', 0)); o.P = e(P('P', 0));
    for (const k in o) if (!o[k]) delete o[k];
    return o;
  },
  // NFL_ROSTER (the older starters-only shape some code still reads) rebuilt from this database
  rebuildRoster() {
    if (!this.ok() || typeof NFL_ROSTER === 'undefined') return;
    for (const ab of this.teams()) {
      const t = (pos, n) => this.at(ab, pos).slice(0, n).map((p) => [p.n, p.num]);
      NFL_ROSTER[ab] = { QB: t('QB', 1)[0], RB: t('HB', 1)[0], TE: t('TE', 1)[0], WR: t('WR', 3), DE: t('DE', 2), DT: t('DT', 2), LB: t('LB', 3), CB: t('CB', 2), S: t('S', 2), OL: [...t('OT', 2), ...t('OG', 2), ...t('C', 1)], K: t('K', 1)[0], P: t('P', 1)[0], _src: 'M26' };
    }
  },
};
NFLDB.rebuildRoster();
