'use strict';
// =====================================================================
//  JERSEY NUMBERS & TEAM ROSTERS
//  A player's number is a property of his roster record. Every screen and the 3D jersey read that one field;
//  nothing assigns numbers to models. Real rosters keep their verified numbers (CBC sheet, Ourlads college
//  depth charts, official NFL rosters); a real player without a verified number wears none.
//  Teams without real data get a generated roster that is fixed per team (seeded), so names, numbers, looks and
//  ratings stay the same every play, every game and every screen.
//  Special teams units are staffed from the same roster (never invented numbers).
// =====================================================================
const JERSEY = {
  // league numbering rules (legal) — NFL 2023+ rule set; NCAA / NFHS: ineligible offensive linemen 50-79
  legal(num, pos, level) {
    if (num === '' || num == null) return true; const n = +num; if (!(n >= 0 && n <= 99)) return false;
    const g = this.group(pos), r = (a, b) => n >= a && n <= b;
    if (level === 'nfl') return {
      QB: r(0, 19), K: r(0, 49) || r(90, 99), P: r(0, 49) || r(90, 99), RB: r(0, 49) || r(80, 89), WR: r(0, 49) || r(80, 89), TE: r(0, 49) || r(80, 89),
      OL: r(50, 79), DL: r(50, 79) || r(90, 99), DE: r(0, 59) || r(90, 99), LB: r(0, 59) || r(90, 99), CB: r(0, 49), S: r(0, 49), LS: r(40, 99),
    }[g] ?? true;
    if (g === 'OL') return r(50, 79);                      // NCAA 1-4-2 / NFHS 1-5-1: interior linemen in the scrimmage formation
    if (['RB', 'WR', 'TE'].includes(g)) return !r(50, 79); // eligible receivers wear 1-49 / 80-99
    return true;
  },
  group(pos) { return { HB: 'RB', FB: 'RB', OT: 'OL', OG: 'OL', C: 'OL', DT: 'DL', NT: 'DL', EDGE: 'DE', MLB: 'LB', OLB: 'LB', ILB: 'LB', FS: 'S', SS: 'S', DB: 'CB', PK: 'K', PT: 'P' }[pos] || pos; },
  // conventional numbers per position (used only to number GENERATED players)
  range(pos, level) {
    const R = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i), g = this.group(pos);
    return ({ QB: R(1, 19), RB: [...R(20, 49), ...R(1, 9)], WR: [...R(10, 19), ...R(80, 89), ...R(1, 9)], TE: [...R(80, 89), ...R(40, 49)], OL: R(50, 79),
      DL: [...R(90, 99), ...R(50, 79)], DE: [...R(90, 99), ...R(40, 59)], LB: [...R(40, 59), ...R(1, 9)], CB: [...R(20, 39), ...R(1, 9)], S: [...R(20, 49), ...R(1, 9)],
      K: [...R(1, 19), ...R(90, 99)], P: [...R(1, 19), ...R(90, 99)], LS: [...R(40, 49), ...R(90, 99)] }[g] || R(1, 99));
  },
  // roster audit: flags, never fixes (a real player's identity is not changed to make the data tidy)
  audit(list, level) {
    const out = { dup: [], illegal: [], unverified: [] }, by = {};
    for (const p of list) {
      if (p.num === '' || p.num == null) { out.unverified.push(p.full || p.name); continue; }
      (by[p.num] = by[p.num] || []).push(p.full || p.name);
      if (!this.legal(p.num, p.pos, level)) out.illegal.push(`#${p.num} ${p.full || p.name} (${p.pos})`);
    }
    // NCAA / NFHS allow two players to share a number if they're never on the field together (one offense, one defense)
    const side = (pos) => { const g = this.group(pos); return ['QB', 'RB', 'WR', 'TE', 'OL'].includes(g) ? 'O' : ['DL', 'DE', 'LB', 'CB', 'S'].includes(g) ? 'D' : 'ST'; };
    const posOf = new Map(list.map((p) => [p.full || p.name, p.pos]));
    for (const k in by) if (by[k].length > 1) {
      if (level !== 'nfl') { const s = by[k].map((n) => side(posOf.get(n))); if (new Set(s).size === s.length) continue; }
      out.dup.push(`#${k}: ${by[k].join(', ')}`);
    }
    return out;
  },
};

const TEAMROSTER = {
  _c: new Map(),
  rng(seed) { return APPEAR.rng(seed >>> 0); },
  // generated roster for a team with no real data: same team -> same men, every time
  generated(level, abbr) {
    const key = 'g|' + level + '|' + abbr; if (this._c.has(key)) return this._c.get(key);
    const r = this.rng(APPEAR.hash(key)), pick = (a) => a[Math.floor(r() * a.length)], used = new Set(), list = [];
    const F = typeof FIRST !== 'undefined' ? FIRST : ['Alex'], L = typeof LAST !== 'undefined' ? LAST : ['Smith'];
    const COUNT = { QB: 3, RB: 4, WR: 7, TE: 3, OL: 10, DE: 4, DT: 4, LB: 7, CB: 6, S: 4, K: 1, P: 1, LS: 1 };
    const SIZE = { QB: [74, 215], RB: [70, 210], WR: [72, 190], TE: [77, 245], OL: [77, 305], DE: [76, 255], DT: [75, 295], LB: [73, 230], CB: [71, 185], S: [72, 200], K: [72, 190], P: [74, 205], LS: [74, 235] };
    for (const pos in COUNT) for (let i = 0; i < COUNT[pos]; i++) {
      const R = JERSEY.range(pos, level); let num = '';
      for (let k = 0, s = Math.floor(r() * R.length); k < R.length; k++) { const n = R[(s + k) % R.length]; if (!used.has(n)) { num = n; break; } }
      if (num !== '') used.add(num);
      const first = pick(F), last = pick(L), full = first + ' ' + last, [h0, w0] = SIZE[pos];
      list.push({ full, name: last, num, pos, depth: i, hin: h0 + Math.round((r() - 0.5) * 4), w: w0 + Math.round((r() - 0.5) * 30), ap: ROSTERS.apFor(full + '|' + abbr), gen: true });
    }
    this._c.set(key, list); return list;
  },
  // every man on the team, real where we have the data
  full(level, abbr, mine) {
    const key = 'f|' + level + '|' + abbr + '|' + (mine ? 1 : 0); if (this._c.has(key)) return this._c.get(key);
    let list = null;
    if ((level === 'hs' || !level) && mine && typeof CBC_DEPTH !== 'undefined') {
      list = []; for (const g in CBC_DEPTH) CBC_DEPTH[g].forEach((a, i) => list.push({ full: a[0], name: ROSTERS.last(a[0]), num: a[1], pos: g, depth: i, hin: a[3], w: a[4], ap: ROSTERS.apFor(a[0]) }));
      list.push({ full: 'Kicker', name: 'Kicker', num: '', pos: 'K', depth: 0, unlisted: true, hin: 72, w: 185, ap: ROSTERS.apFor('CBC kicker') });   // the CBC sheet lists no kicker/punter
    } else if (level === 'nfl' && typeof NFLDB !== 'undefined' && NFLDB.ok() && NFLDB.players(abbr).length) {
      const G = { HB: 'RB', OT: 'OL', OG: 'OL', C: 'OL', DT: 'DT', DE: 'DE' }, d = {};
      list = NFLDB.players(abbr).map((p) => { const g = G[p.pos] || p.pos; d[g] = (d[g] || 0) + 1; return { full: p.n, name: ROSTERS.last(p.n), num: p.num, pos: g, depth: d[g] - 1, hin: p.ht, w: p.wt, R: p.R, ap: ROSTERS.apFor(p.n) }; });
    } else if (level === 'college' && typeof REAL_CFB !== 'undefined' && REAL_CFB[abbr] && REAL_CFB[abbr].rows) {
      const POS = { PT: 'P', PK: 'K', LS: 'LS', QB: 'QB', RB: 'RB', HB: 'RB', FB: 'RB', WR: 'WR', TE: 'TE', OT: 'OL', OG: 'OL', OL: 'OL', C: 'OL', DE: 'DE', EDGE: 'DE', DL: 'DT', DT: 'DT', NT: 'DT', LB: 'LB', ILB: 'LB', OLB: 'LB', MLB: 'LB', CB: 'CB', DB: 'CB', S: 'S', SAF: 'S', FS: 'S', SS: 'S', ATH: 'WR' }, d = {};
      list = [];
      for (const row of REAL_CFB[abbr].rows) {
        const [num, nm, p0, , ht, wt] = row.split('|'), pos = POS[p0] || null; if (!pos) continue; const [last, first] = nm.split(',').map((x) => x.trim()), full = (first ? first + ' ' : '') + last, H = +ht;
        d[pos] = (d[pos] || 0) + 1; list.push({ full, name: last, num: num === '' ? '' : +num, pos, depth: d[pos] - 1, hin: H ? Math.floor(H / 1000) * 12 + Math.floor((H % 1000) / 10) : undefined, w: +wt || undefined, ap: ROSTERS.apFor(full) });
      }
    }
    if (!list || !list.length) list = this.generated(level || 'hs', abbr || 'OPP');
    this._c.set(key, list); return list;
  },
  by(list) { const b = {}; for (const p of list) (b[p.pos] = b[p.pos] || []).push(p); for (const k in b) b[k].sort((a, c) => a.depth - c.depth); return b; },
  // special-teams units, staffed from the roster with no two men wearing the same number on the field
  special(list, exclude) {
    const B = this.by(list.filter((p) => !(exclude && exclude.has(p.full)))), o = {};
    const spd = (p) => (p.R ? p.R.SPD : { CB: 88, WR: 88, S: 85, RB: 87, LB: 80, TE: 74, DE: 76, QB: 72, OL: 55, DT: 62, K: 50, P: 55, LS: 60 }[p.pos] || 70) - p.depth * 1.5;
    const unit = (slots, pools, sortBy, pre = []) => {
      const nums = new Set(pre.filter((p) => p && p.num !== '').map((p) => p.num)), used = new Set(pre);
      for (const [slot, pp] of slots.map((s, i) => [s, pools[i] || pools[pools.length - 1]])) {
        let cand = pp.flatMap((pos) => B[pos] || []).filter((p) => !used.has(p) && !(p.num !== '' && nums.has(p.num)));
        if (sortBy) cand = cand.sort((a, b) => sortBy(b) - sortBy(a));
        const p = cand[0]; if (!p) continue; used.add(p); if (p.num !== '') nums.add(p.num); o[slot] = p;
      }
    };
    const k = (B.K || [])[0], pu = (B.P || [])[0] || k;
    if (k) o.K = k; if (pu) o.P = pu;
    // kickoff coverage: fast backups from the skill and linebacker groups
    // coverage men are chosen for speed AND tackling (special-teams units are linebackers, safeties, corners, backs)
    const cov = (p) => (p.R ? 0.55 * p.R.SPD + 0.45 * (p.R.TAK || 50) : { LB: 84, S: 83, CB: 80, RB: 76, TE: 72, WR: 66 }[p.pos] || 65) - p.depth * 0.8 + ({ LB: 3, S: 3, CB: 1, RB: 0, TE: -1, WR: -6 }[p.pos] || 0);
    unit(['KC0', 'KC1', 'KC2', 'KC3', 'KC4', 'KC5', 'KC6', 'KC7', 'KC8', 'KC9'].reverse(), [['LB', 'S', 'CB', 'RB', 'TE', 'WR']], cov, [k]);
    // kickoff return (one unit): returners first (fastest), then front line (TE/LB/DE) and second wave
    unit(['KR', 'KR2'], [['WR', 'RB', 'CB'], ['RB', 'WR', 'CB']], spd);
    unit(['FL0', 'FL1', 'FL2', 'FL3', 'BL0', 'BL1', 'BL2', 'BL3', 'BL4'], [['TE', 'LB', 'DE'], ['TE', 'LB', 'DE'], ['TE', 'LB', 'DE'], ['TE', 'LB', 'DE'], ['LB', 'TE', 'RB', 'S'], ['LB', 'TE', 'RB', 'S'], ['OL', 'TE', 'LB'], ['LB', 'TE', 'RB', 'S'], ['LB', 'TE', 'RB', 'S']], null, [o.KR, o.KR2]);
    // field goal / try: line, holder (punter or backup QB), long snapper
    unit(['OL0', 'OL-1', 'OL1', 'OL-2', 'OL2', 'OL-3', 'OL3', 'OL-4', 'OL4', 'H'], [['LS', 'OL'], ['OL'], ['OL'], ['OL'], ['OL'], ['OL', 'TE'], ['OL', 'TE'], ['TE', 'OL'], ['TE', 'OL'], ['P', 'QB']], null, [k]);
    // field goal block: defensive line, linebackers, a tall corner off each edge, a safety for fakes
    unit(['R0', 'R-1', 'R1', 'R-2', 'R2', 'R-3', 'R3', 'R-4', 'R4', 'R-5', 'RS'], [['DT'], ['DT', 'DE'], ['DT', 'DE'], ['DE'], ['DE'], ['LB'], ['LB'], ['LB', 'DE'], ['CB', 'LB'], ['CB', 'S'], ['S', 'CB']]);
    // punt: snapper, interior line, wings, personal protector, gunners
    unit(['LS', 'PG1', 'PG2', 'PT1', 'PT2', 'PW1', 'PW2', 'PP', 'G1', 'G2'], [['LS', 'OL'], ['OL'], ['OL'], ['OL', 'TE'], ['OL', 'TE'], ['TE', 'LB'], ['TE', 'LB'], ['S', 'LB', 'RB'], ['CB', 'S', 'WR'], ['CB', 'S', 'WR']], null, [pu]);
    // punt return: returner, jammers on the gunners, rush/hold-up line, wall
    unit(['PR', 'J1', 'J2', 'J3', 'J4', 'PRL0', 'PRL1', 'PRL2', 'PRL3', 'PRB0', 'PRB1'], [['WR', 'CB', 'RB'], ['CB'], ['CB'], ['CB', 'S'], ['CB', 'S'], ['DE', 'DT'], ['DT', 'DE'], ['DT', 'DE'], ['DE', 'LB'], ['LB', 'S'], ['LB', 'S']], null);
    return o;
  },
};
