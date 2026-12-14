'use strict';
// =====================================================================
//  TEAM STATS (Road to Glory) — every teammate in your position groups gets a real stat line.
//  After each game the team's box score is built from the final score, your own stats are taken
//  out of it, and the rest is split among your teammates by depth. The numbers add up: your QB's
//  completions are your receivers' catches, the team's TDs match the score, and so on.
//  Season totals roll into "with this team" career totals every year you stay.
// =====================================================================
// ---------------- multi-slot depth charts (WR1–WR4, RB1–RB3, DE/LB/CB rotations) ----------------
const DEPTH = {
  // starters per position, and how far down the chart still plays snaps
  ROLE: { QB: [1, 2], HB: [1, 3], WR: [3, 5], TE: [1, 3], DE: [2, 4], LB: [3, 4], CB: [2, 4], K: [1, 1], OL: [5, 7] },
  STEP: 2.75,
  // rank on the chart from the grade gap to the starter-level incumbent (+1.5 = top of the chart)
  rank(C, gap, battleDepth) {
    const pos = C.player.pos === 'OL' ? 'OL' : C.player.pos, [n] = this.ROLE[pos] || [1];
    let r = gap >= 1.5 ? 1 : 1 + Math.ceil((1.5 - gap) / this.STEP);
    if (battleDepth === 'Starter') r = Math.min(r, n); else if (battleDepth === 'Backup') r = Math.max(r, n + 1) === n + 1 ? n + 1 : Math.min(r, n + 1);
    return Math.max(1, r);
  },
  depthOf(C, r) { const [n] = this.ROLE[C.player.pos] || [1]; return r <= n ? 'Starter' : r === n + 1 ? 'Backup' : '3rd String'; },
  label(C, r) { if (C.player.pos === 'OL') return r <= 5 ? (C.player.olSlot || 'OL') : 'OL' + r; return (C.player.pos === 'HB' ? 'RB' : C.player.pos) + r; },
  // share of the position group's work at this rank (targets, carries, snaps)
  share(C) {
    const r = (C.level === 'college' && C.col ? C.col.rank : C.level === 'nfl' && C.pro ? C.pro.rank : C.hs ? C.hs.rank : 1) || 1, pos = C.player.pos;
    const T = { WR: [1, 0.8, 0.62, 0.36, 0.15], HB: [1, 0.45, 0.15], TE: [1, 0.35, 0.1], DE: [1, 0.9, 0.5, 0.2], LB: [1, 0.9, 0.8, 0.3], CB: [1, 0.95, 0.55, 0.2] }[pos];
    return T ? T[Math.min(r, T.length) - 1] : 1;
  },
};
const TEAMSTATS = {
  view: 'season',
  QUOTA: { QB: 2, HB: 3, WR: 5, TE: 2, DE: 3, DT: 3, LB: 4, CB: 3, S: 3, K: 1 },
  CLS: ['FR', 'SO', 'JR', 'SR'],
  team(C) { return C.level === 'nfl' && C.pro ? C.pro.team : C.level === 'college' && C.col ? C.col.abbr : 'CBC'; },
  year(C) { return (C.season && C.season.year) || C.calYear || 2026; },
  level(C) { return C.level === 'nfl' ? 'nfl' : C.level === 'college' ? 'college' : 'hs'; },
  // ---------------- roster ----------------
  build(C) {
    const lv = this.level(C), ab = this.team(C), me = (C.player.first + ' ' + C.player.last).toLowerCase(), out = [], seen = new Set([me]);
    const add = (n, num, pos, cls) => { if (!n || seen.has(n.toLowerCase())) return; if (out.filter((m) => m.pos === pos).length >= this.QUOTA[pos]) return; seen.add(n.toLowerCase()); out.push({ n, num: num == null ? U.randi(1, 99) : num, pos, cls: cls || '', st: {}, car: {}, gp: 0, cgp: 0 }); };
    if (lv === 'hs') {
      const D = CBC_DEPTH, map = { QB: 'QB', RB: 'HB', WR: 'WR', TE: 'TE', DE: 'DE', DT: 'DT', LB: 'LB', CB: 'CB', S: 'S' };
      for (const g in map) for (const a of D[g] || []) add(a[0], a[1], map[g], a[2]);
    } else if (lv === 'college' && typeof REAL_CFB !== 'undefined' && REAL_CFB[ab]) {
      const R = REAL_CFB[ab], st = new Set(R.st || []), rows = R.rows.map((r) => r.split('|')).sort((a, b) => st.has(b[1]) - st.has(a[1]));
      for (const [num, nm, pos0, cls, ht, wt] of rows) { const H = +ht, hin = Math.floor(H / 1000) * 12 + Math.floor((H % 1000) / 10); let pos = FR.realPos(pos0, hin, +wt); if (pos === 'OT' || pos === 'OG' || pos === 'C' || pos === 'P' || !pos) continue; const [last, first] = nm.split(',').map((x) => x.trim()); add((first ? first + ' ' : '') + last, +num, pos, cls.replace('/TR', '')); }
    } else if (lv === 'nfl' && typeof NFLDB !== 'undefined' && NFLDB.ok()) {
      for (const p of NFLDB.players(ab)) if (this.QUOTA[p.pos]) add(p.n, p.num, p.pos, '');
    } else if (lv === 'nfl' && typeof NFL_ROSTER !== 'undefined') {
      const R = NFL_ROSTER[ab] || NFL_ROSTER[{ ARZ: 'ARI', ARI: 'ARZ' }[ab]] || {}, map = { QB: 'QB', RB: 'HB', TE: 'TE', WR: 'WR', DE: 'DE', DT: 'DT', LB: 'LB', CB: 'CB', S: 'S' };
      for (const g in map) { const v = R[g]; if (!v) continue; for (const a of Array.isArray(v[0]) ? v : [v]) add(a[0], a[1], map[g], ''); }
    }
    for (const pos in this.QUOTA) while (out.filter((m) => m.pos === pos).length < this.QUOTA[pos]) add(U.pick(FIRST) + ' ' + U.pick(LAST), null, pos, lv === 'nfl' ? '' : U.pick(this.CLS));
    // stable order: depth inside each group
    return out;
  },
  ensure(C) {
    const key = this.level(C) + '|' + this.team(C), y = this.year(C);
    let T = C.mates;
    if (!T || T.key !== key) { T = C.mates = { key, year: y, list: this.build(C), log: [] }; return T; }
    if (T.year !== y) { // new season, same team: roll the season into team-career totals
      for (const m of T.list) { this.sum(m.car, m.st); m.cgp += m.gp; m.st = {}; m.gp = 0; const i = this.CLS.indexOf(m.cls); if (i >= 0 && i < 3) m.cls = this.CLS[i + 1]; }
      T.year = y; T.log = [];
    }
    return T;
  },
  sum(a, b) { for (const k in b) a[k] = /Lng$|fgLong/.test(k) ? Math.max(a[k] || 0, b[k]) : (a[k] || 0) + b[k]; return a; },
  // ---------------- one game ----------------
  // integer split of n units by weights (random, so lines vary game to game)
  split(n, w) { const out = w.map(() => 0), s = w.reduce((a, b) => a + b, 0); if (!s || n <= 0) return out; let last = 0; w.forEach((x, j) => { if (x > 0) last = j; }); for (let i = 0; i < n; i++) { let r = Math.random() * s, j = 0; for (; j < w.length; j++) { r -= w[j]; if (r < 0 && w[j] > 0) break; } out[j < w.length ? j : last]++; } return out; },
  // spread yards over players by their counts; returns integers that add to the total
  yards(total, counts, per) { const raw = counts.map((c) => c > 0 ? Math.max(0, c * per * (0.6 + Math.random() * 0.8)) : 0), s = raw.reduce((a, b) => a + b, 0) || 1; const out = raw.map((r) => Math.round(r / s * total)); const d = total - out.reduce((a, b) => a + b, 0); const i = out.indexOf(Math.max(...out)); if (i >= 0) out[i] += d; return out; },
  r(a, b) { return Math.max(0, Math.round(a + U.gauss() * b)); },
  game(C, M) {
    const T = this.ensure(C), S = M.score || { us: 0, them: 0 }, mine = M.stats || {}, up = C.player.pos, played = Object.keys(mine).length > 0;
    const group = (p) => T.list.filter((m) => m.pos === p), lead = (p) => group(p)[0];
    // 1) team box score from the final score
    const td = Math.max(0, Math.floor(S.us / 7.4 + Math.random() * 0.6)), fg = Math.max(0, Math.round((S.us - td * 7) / 3));
    const passTD = this.split(td, [0.56, 0.44])[0], rushTD = td - passTD;
    const lvl = this.level(C), att = this.r(lvl === 'hs' ? 22 : 33, 5) + (S.us < S.them ? 4 : 0), comp = Math.min(att, this.r(att * (lvl === 'nfl' ? 0.65 : 0.61), 2));
    const B = { passAtt: att, comp, passYds: this.r(comp * 11.4 + td * 6, 30), passTD, int: this.split(this.r(0.9, 0.8), [1])[0], rushAtt: this.r(29 + (S.us > S.them ? 5 : 0), 4), rushTD };
    B.rushYds = this.r(B.rushAtt * 4.4, 22);
    const D = { tackles: this.r(lvl === 'hs' ? 48 : 62, 7), sacks: this.r(2.2, 1.3), tfl: this.r(5.5, 2), ints: this.r(0.9, 0.8), pd: this.r(4.5, 1.8), ff: U.chance(0.45) ? 1 : 0 };
    D.tfl = Math.max(D.tfl, D.sacks);
    const K = { fgAtt: fg + (U.chance(0.3) ? 1 : 0), fgMade: fg, xpAtt: td, xpMade: td, fgLong: fg ? U.randi(24, 52) : 0 };
    // 1b) a played game has a real play-by-play: use its actual team totals instead
    const box = (M.box || []).filter((b) => b && b.o != null), named = {};
    if (box.length >= 20) {
      const O = box.filter((b) => b.o), Dp = box.filter((b) => !b.o), sum = (L, f) => L.reduce((a, b) => a + f(b), 0);
      B.passAtt = sum(O, (b) => b.pass && !b.sack ? 1 : 0); B.comp = sum(O, (b) => b.comp ? 1 : 0); B.passYds = sum(O, (b) => b.comp ? b.yds : 0); B.passTD = sum(O, (b) => b.comp && b.td ? 1 : 0); B.int = sum(O, (b) => b.int ? 1 : 0);
      B.rushAtt = sum(O, (b) => !b.pass ? 1 : 0); B.rushYds = sum(O, (b) => !b.pass ? b.yds : 0); B.rushTD = sum(O, (b) => !b.pass && b.td ? 1 : 0);
      D.sacks = sum(Dp, (b) => b.sack ? 1 : 0); D.ints = sum(Dp, (b) => b.int ? 1 : 0); D.ff = sum(Dp, (b) => b.fum ? 1 : 0);
      D.tackles = sum(Dp, (b) => (b.comp || !b.pass || b.sack) && !b.td && !b.int ? 1 : 0); D.tfl = sum(Dp, (b) => (b.sack || (!b.pass && b.yds < 0)) ? 1 : 0); D.pd = Math.round(sum(Dp, (b) => b.pass && !b.comp && !b.sack && !b.int ? 1 : 0) * 0.4);
      // credit the actual players the engine named (by slot + jersey number), skipping plays credited to you
      const grp = (slot) => /^QB/.test(slot) ? 'QB' : /^(RB|HB|FB)/.test(slot) ? 'HB' : /^TE/.test(slot) ? 'TE' : /^(X|Z|SL|WR)/.test(slot) ? 'WR' : /^DE/.test(slot) ? 'DE' : /^DT|^NT/.test(slot) ? 'DT' : /^(LB|OLB|MLB)/.test(slot) ? 'LB' : /^(CB|NB)/.test(slot) ? 'CB' : /^(S|FS|SS)/.test(slot) ? 'S' : null;
      const who = (ref) => { if (!ref) return null; const g = grp(String(ref[0])); return g && T.list.find((m) => m.pos === g && +m.num === +ref[1]); };
      const give = (m, k, v) => { if (!m || !v) return; m.st[k] = (m.st[k] || 0) + v; named[k] = (named[k] || 0) + v; };
      for (const b of O) {
        if (b.rcv && !b.u.rec) { const m = who(b.rcv); give(m, 'rec', 1); give(m, 'targets', 1); give(m, 'recYds', b.yds); if (b.td) give(m, 'recTD', 1); }
        if (b.car && !b.u.rushAtt) { const m = who(b.car); if (m && m.pos !== 'QB') { give(m, 'rushAtt', 1); give(m, 'rushYds', b.yds); if (b.td) give(m, 'rushTD', 1); } }
      }
      for (const b of Dp) {
        if (b.tk && !b.u.tackles) { const m = who(b.tk); give(m, 'tackles', 1); if (b.sack) give(m, 'sacks', 1); if (b.sack || b.yds < 0) give(m, 'tfl', 1); }
        if (b.intBy && !b.u.ints) { const m = who(b.intBy); give(m, 'ints', 1); give(m, 'pd', 1); }
        if (b.pd && !b.u.pd) give(who(b.pd), 'pd', 1);
        if (b.ff && !b.u.ff) give(who(b.ff), 'ff', 1);
      }
      T.real = (T.real || 0) + 1;
    }
    // 2) your own numbers count toward the team — the team totals are never smaller than yours
    if (played && up === 'QB') for (const k of ['passAtt', 'comp', 'passYds', 'passTD', 'int']) B[k] = Math.max(B[k], mine[k] || 0);
    if (played) { // what you did has to fit inside the team's numbers
      B.comp = Math.max(B.comp, mine.rec || 0); B.passAtt = Math.max(B.passAtt, B.comp); B.passYds = Math.max(B.passYds, mine.recYds || 0);
      B.passTD = Math.max(B.passTD, mine.recTD || 0); B.rushTD = box.length >= 20 ? Math.max(B.rushTD, mine.rushTD || 0) : Math.max(td - B.passTD, mine.rushTD || 0, 0);
      B.rushAtt = Math.max(B.rushAtt, mine.rushAtt || 0); B.rushYds = Math.max(B.rushYds, mine.rushYds || 0);
      if (up === 'K') { K.fgMade = mine.fgMade || 0; K.fgAtt = mine.fgAtt || 0; }
    }
    const userQBfull = played && up === 'QB' && (mine.passAtt || 0) >= B.passAtt * 0.7; // you threw the passes
    // 3) passing
    const qbs = group('QB');
    if (!(up === 'QB' && played)) { const q = qbs[0]; if (q) { q.st.passAtt = (q.st.passAtt || 0) + B.passAtt; q.st.comp = (q.st.comp || 0) + B.comp; q.st.passYds = (q.st.passYds || 0) + B.passYds; q.st.passTD = (q.st.passTD || 0) + B.passTD; q.st.int = (q.st.int || 0) + B.int; } }
    else if (!userQBfull && qbs[0]) { const rest = { passAtt: B.passAtt - (mine.passAtt || 0), comp: B.comp - (mine.comp || 0), passYds: B.passYds - (mine.passYds || 0), passTD: B.passTD - (mine.passTD || 0), int: B.int - (mine.int || 0) }; for (const k in rest) if (rest[k] > 0) qbs[0].st[k] = (qbs[0].st[k] || 0) + rest[k]; }
    // 4) receiving = completions (minus your catches)
    const rcv = [...group('WR'), ...group('TE'), ...group('HB')], rw = rcv.map((m, i) => ({ WR: [30, 23, 16, 7, 3], TE: [13, 4], HB: [9, 4, 2] }[m.pos][group(m.pos).indexOf(m)] || 1));
    if (played && (up === 'WR' || up === 'HB')) { const ix = rcv.findIndex((m) => m.pos === up); if (ix >= 0) rw[ix] *= C.level && this.starter(C) ? 0.2 : 0.6; }
    const catches = Math.max(0, B.comp - (played ? mine.rec || 0 : 0) - (named.rec || 0)), rc = this.split(catches, rw), ry = this.yards(Math.max(0, B.passYds - (played ? mine.recYds || 0 : 0) - (named.recYds || 0)), rc, 11.5);
    const rtd = this.split(Math.max(0, B.passTD - (played ? mine.recTD || 0 : 0) - (named.recTD || 0)), ry.map((y, i) => rc[i] ? y + 1 : 0));
    rcv.forEach((m, i) => { if (!rc[i] && !rtd[i]) return; m.st.rec = (m.st.rec || 0) + rc[i]; m.st.targets = (m.st.targets || 0) + rc[i] + this.r(rc[i] * 0.5, 0.8); m.st.recYds = (m.st.recYds || 0) + ry[i]; if (rtd[i]) m.st.recTD = (m.st.recTD || 0) + rtd[i]; });
    // 5) rushing (minus yours)
    const rb = [...group('HB'), qbs[0]].filter(Boolean), bw = rb.map((m) => m.pos === 'QB' ? (up === 'QB' && played ? 0 : 5) : [58, 24, 8][group('HB').indexOf(m)] || 3);
    if (played && up === 'HB') bw[0] *= this.starter(C) ? 0.15 : 0.6;
    const car = this.split(Math.max(0, B.rushAtt - (played ? mine.rushAtt || 0 : 0) - (named.rushAtt || 0)), bw), cy = this.yards(Math.max(0, B.rushYds - (played ? mine.rushYds || 0 : 0) - (named.rushYds || 0)), car, 4.4);
    const ctd = this.split(Math.max(0, B.rushTD - (played ? mine.rushTD || 0 : 0) - (named.rushTD || 0)), car.map((c) => c ? c + 0.2 : 0));
    rb.forEach((m, i) => { if (!car[i] && !ctd[i]) return; m.st.rushAtt = (m.st.rushAtt || 0) + car[i]; m.st.rushYds = (m.st.rushYds || 0) + cy[i]; if (ctd[i]) m.st.rushTD = (m.st.rushTD || 0) + ctd[i]; });
    // 6) defense (minus yours)
    const dfs = [...group('LB'), ...group('S'), ...group('CB'), ...group('DE'), ...group('DT')];
    const W = { LB: [26, 22, 12, 4], S: [17, 14, 4], CB: [11, 9, 4], DE: [9, 8, 3], DT: [7, 6, 2] }, dw = dfs.map((m) => W[m.pos][group(m.pos).indexOf(m)] || 2);
    const myD = ['DE', 'LB', 'CB'].includes(up) && played;
    if (myD) { const ix = dfs.findIndex((m) => m.pos === up); if (ix >= 0) dw[ix] *= this.starter(C) ? 0.25 : 0.7; }
    const sub = (k) => Math.max(0, D[k] - (myD ? mine[k] || 0 : 0) - (named[k] || 0));
    const tk = this.split(sub('tackles'), dw), sk = this.split(sub('sacks'), dfs.map((m, i) => ({ DE: 6, DT: 3, LB: 2, S: 0.4, CB: 0.2 }[m.pos]) * (dw[i] > 3 ? 1 : 0.4)));
    const tf = this.split(Math.max(0, sub('tfl') - sk.reduce((a, b) => a + b, 0)), dfs.map((m, i) => ({ DE: 4, DT: 3, LB: 3, S: 1, CB: 0.5 }[m.pos]) * (dw[i] > 3 ? 1 : 0.4)));
    const it = this.split(sub('ints'), dfs.map((m) => ({ CB: 4, S: 4, LB: 1.2, DE: 0.1, DT: 0.1 }[m.pos]))), pd = this.split(sub('pd'), dfs.map((m) => ({ CB: 5, S: 3, LB: 1.2, DE: 0.3, DT: 0.3 }[m.pos]))), ff = this.split(sub('ff'), dw);
    dfs.forEach((m, i) => { const add = (k, v) => { if (v) m.st[k] = (m.st[k] || 0) + v; }; add('tackles', tk[i] + sk[i]); add('sacks', sk[i]); add('tfl', sk[i] + tf[i]); add('ints', it[i]); add('pd', pd[i] + it[i]); add('ff', ff[i]); });
    // 7) kicking
    const k = lead('K'); if (k && !(up === 'K' && played)) { for (const x of ['fgAtt', 'fgMade', 'xpAtt', 'xpMade']) k.st[x] = (k.st[x] || 0) + K[x]; k.st.fgLong = Math.max(k.st.fgLong || 0, K.fgLong); }
    // games played: starters always, backups when they recorded something
    for (const m of T.list) if (Object.keys(m.st).length && (group(m.pos).indexOf(m) === 0 || m._last !== JSON.stringify(m.st))) { m.gp++; m._last = JSON.stringify(m.st); }
    T.log.push({ us: S.us, them: S.them });
  },
  starter(C) { return C.level === 'nfl' ? C.pro && C.pro.depth === 'Starter' : C.level === 'college' ? C.col && C.col.depth === 'Starter' : true; },
  // ---------------- view ----------------
  mine(C, car) {
    if (!car) return C.stats.season || {};
    const t = this.team(C), base = Object.assign({}, C.stats.season || {});
    if (C.level === 'college' && C.col) for (const h of C.col.history) if (h.school === t) this.sum(base, h.st || {});
    if (C.level === 'nfl' && C.pro) for (const h of C.pro.history || []) if ((h.team || h.t) === t) this.sum(base, h.st || {});
    return base;
  },
  tab(C) {
    const T = this.ensure(C), car = this.view === 'career', me = { n: C.player.first + ' ' + C.player.last, num: C.player.num, pos: C.player.pos, me: true, st: this.mine(C, car), gp: (C.season && C.season.gp) || (C.stats.games || []).length };
    const rows = T.list.map((m) => ({ n: m.n, num: m.num, pos: m.pos, cls: m.cls, st: car ? this.sum(Object.assign({}, m.car), m.st) : m.st, gp: car ? m.cgp + m.gp : m.gp })).concat([me]);
    const f = (v) => v == null ? 0 : v, avg = (a, b) => b ? (a / b).toFixed(1) : '—', nm = (p) => `<span class="ts-n">${p.me ? '<b>YOU</b> · ' : ''}#${p.num} ${U.esc(p.n)}${p.cls ? ` <small>${U.esc(p.cls)}</small>` : ''}</span>`;
    const table = (title, cols, pick, sortK) => { const L = rows.filter(pick).sort((a, b) => f(b.st[sortK]) - f(a.st[sortK])); if (!L.length) return ''; return `<div class="card ts"><h4>${title}</h4><table class="ts-t"><tr><th>PLAYER</th><th>POS</th>${cols.map((c) => `<th>${c[0]}</th>`).join('')}</tr>${L.map((p) => `<tr class="${p.me ? 'me' : ''}"><td>${nm(p)}</td><td>${p.pos}</td>${cols.map((c) => `<td>${c[1](p.st)}</td>`).join('')}</tr>`).join('')}</table></div>`; };
    const had = (...ks) => (p) => ks.some((k) => f(p.st[k]) > 0);
    const name = C.level === 'nfl' ? NFL.tname(this.team(C)) : C.level === 'college' ? COLLEGE_BY[this.team(C)].name : 'CBC Cadets';
    return `<div class="card"><div class="row" style="justify-content:space-between;align-items:center"><h4 style="margin:0">${U.esc(name).toUpperCase()} · ${car ? 'WITH THIS TEAM (ALL SEASONS)' : this.year(C) + ' SEASON'} · ${T.log.length} GAME${T.log.length === 1 ? '' : 'S'}</h4>
        <div class="seg"><button class="${car ? '' : 'on'}" data-mv="season">Season</button><button class="${car ? 'on' : ''}" data-mv="career">Team career</button></div></div>
        <p class="dim">Stats for you and your teammates in every game this season, played or simulated. ${C.level === 'college' && REAL_CFB[this.team(C)] ? 'Names are the real roster (Ourlads); the numbers are the game\'s.' : C.level === 'nfl' ? 'Starters are the real players; depth is generated.' : ''}</p></div>
      <div class="grid2">
      ${table('PASSING', [['C/ATT', (s) => f(s.comp) + '/' + f(s.passAtt)], ['PCT', (s) => s.passAtt ? Math.round(100 * f(s.comp) / s.passAtt) + '%' : '—'], ['YDS', (s) => f(s.passYds)], ['TD', (s) => f(s.passTD)], ['INT', (s) => f(s.int)]], had('passAtt'), 'passYds')}
      ${table('RUSHING', [['CAR', (s) => f(s.rushAtt)], ['YDS', (s) => f(s.rushYds)], ['AVG', (s) => avg(f(s.rushYds), f(s.rushAtt))], ['TD', (s) => f(s.rushTD)]], had('rushAtt'), 'rushYds')}
      ${table('RECEIVING', [['REC', (s) => f(s.rec)], ['YDS', (s) => f(s.recYds)], ['AVG', (s) => avg(f(s.recYds), f(s.rec))], ['TD', (s) => f(s.recTD)]], had('rec'), 'recYds')}
      ${table('DEFENSE', [['TKL', (s) => f(s.tackles)], ['TFL', (s) => f(s.tfl)], ['SACK', (s) => f(s.sacks)], ['INT', (s) => f(s.ints)], ['PD', (s) => f(s.pd)], ['FF', (s) => f(s.ff)]], had('tackles', 'ints', 'sacks'), 'tackles')}
      ${C.player.pos === 'OL' ? table('BLOCKING (YOU)', [['SNAPS', (s) => f(s.snaps)], ['PANCAKES', (s) => f(s.pancakes)], ['KEY BLK', (s) => f(s.keyBlocks)], ['SACKS ALW', (s) => f(s.sacksAllowed)], ['PRESS ALW', (s) => f(s.pressAllowed)]], (p) => p.me, 'pancakes') : ''}
      ${table('KICKING', [['FG', (s) => f(s.fgMade) + '/' + f(s.fgAtt)], ['LONG', (s) => f(s.fgLong)], ['XP', (s) => f(s.xpMade) + '/' + f(s.xpAtt)]], had('fgAtt', 'xpAtt'), 'fgMade')}
      </div>`;
  },
};
// ---------------- CBC depth chart (high school) ----------------
// A created player starts where his star rating puts him; a reprised CBC player starts at his real spot.
// Good games move you up the chart, bad ones move you down. Underclassmen play more than one season.
const HSDEPTH = {
  GROUP: { QB: 'QB', HB: 'RB', WR: 'WR', OL: 'OL', DE: 'DE', LB: 'LB', CB: 'CB', K: null },
  init(C, o) {
    const [n] = DEPTH.ROLE[C.player.pos] || [1];
    let rank = { 5: 1, 4: 1, 3: n + 1, 2: n + 2 }[C.player.stars] || 1, grad = 2027;
    if (o && o.lg === 'hs') { const g = this.GROUP[C.player.pos], L = (g && CBC_DEPTH[g]) || [], i = L.findIndex((a) => a[0] === o.n); if (i >= 0) rank = i + 1; const r = CBC_ROSTER.players.find((p) => p.n === o.n && p.num === o.num); if (r) grad = r.grad; }
    C.hs = { rank, grad, year: 2026, seasons: [] };
  },
  year(C) { return (C.hs && C.hs.year) || 2026; },
  under(C) { return !!(C.hs && C.hs.grad > this.year(C) + 1); },
  clsName(C) { const y = C.hs ? C.hs.grad - this.year(C) : 1; return { 1: 'Senior', 2: 'Junior', 3: 'Sophomore', 4: 'Freshman' }[y] || 'Senior'; },
  label(C) { return C.hs ? DEPTH.label(C, C.hs.rank) + ' · ' + this.clsName(C) : DEPTH.label(C, 1); },
  role(C) { if (!C.hs) return 'starter'; const [n] = DEPTH.ROLE[C.player.pos] || [1]; return C.hs.rank <= n ? 'starter' : 'backup'; },
  afterGame(C, grade) {
    if (!C.hs || grade == null) return; const [n] = DEPTH.ROLE[C.player.pos] || [1], h = C.hs, old = h.rank;
    const g = this.GROUP[C.player.pos], ahead = (g && CBC_DEPTH[g] || [])[h.rank - 2];
    if (grade >= 74 && h.rank > 1 && U.chance(0.35 + (grade - 74) * 0.03)) h.rank--;
    else if (grade < 50 && h.rank <= n && U.chance(0.35)) h.rank++;
    if (h.rank !== old) CAREER.news(`<b>DEPTH CHART:</b> ${h.rank < old ? 'You moved up' : 'You slipped'} to <b>${DEPTH.label(C, h.rank)}</b>${h.rank < old && ahead ? ', ahead of ' + U.esc(ahead[0]) : ''}.`);
  },
  nextSeason(C) {
    const h = C.hs, s = C.season;
    h.seasons.push({ year: h.year, w: s.w, l: s.l, champion: s.champion, st: C.stats.season, rank: h.rank });
    h.year++;
    // seniors ahead of you on the real chart graduate
    const g = this.GROUP[C.player.pos], L = (g && CBC_DEPTH[g]) || [], gone = L.slice(0, h.rank - 1).filter((a) => (+String(a[2]).length && CBC_ROSTER.players.find((p) => p.n === a[0] && p.grad <= h.year))).length;
    h.rank = Math.max(1, h.rank - gone - 1);
    for (const k of POSITIONS[C.player.pos].key) C.player.ratings[k] = Math.min(99, C.player.ratings[k] + 2); C.player.sp = (C.player.sp || 0) + 4;
    const sched = SCHED_FULL.map((x) => Object.assign({}, x, { res: null, play: true }));
    C.season = { gi: 0, schedule: sched, w: 0, l: 0, over: false, champion: false, styleSet: true };
    C.stats = { season: {}, games: [] }; C.phase = 'hs-season'; C.week = {};
    CAREER.news(`<b>${h.year} SEASON:</b> you're a ${this.clsName(C).toLowerCase()} now, starting at <b>${DEPTH.label(C, h.rank)}</b>.`);
    SAVE.autosave(C); CAREER.hub('home');
  },
};
