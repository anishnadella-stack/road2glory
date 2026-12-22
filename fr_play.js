'use strict';
// =====================================================================
//  FRANCHISE SAVES — compressed universe in Realtime Database (fr/{uid}/{slot}), with a
//  small stub in the normal save slot so it appears in CONTINUE / SAVES, and a browser cache.
// =====================================================================
const FRSAVE = {
  slot: null, _t: 0,
  meta() { const U_ = FR.U, t = FR.userTeam(), c = FR.Co(U_.user.coach); return { name: U_.franchiseName || (t ? t.name : 'Franchise'), pos: 'FRANCHISE', stars: 0, phase: FRFLOW.LABEL[U_.phase] || U_.phase, record: t ? t.rec.w + '-' + t.rec.l : '', school: t ? t.name : '', coach: c ? c.fn + ' ' + c.ln : '', year: U_.year, week: U_.week }; },
  // Franchise slots F1–F5 are separate from Road to Glory career slots (1–5). Franchises made before v15
  // live in a career slot (a stub there points at the universe); they keep working where they are.
  FSLOTS: ['F1', 'F2', 'F3', 'F4', 'F5'],
  legacy(slot) { return !/^F/.test(String(slot)); },
  idxKey() { return 'rtg_fridx_' + ACCOUNT.uid(); },
  async list() {
    let idx = {}; try { idx = JSON.parse(localStorage.getItem(this.idxKey()) || '{}'); } catch (e) { }
    if (ACCOUNT.rtdb && ACCOUNT.uid()) { try { const s = await ACCOUNT.rtdb.ref('fr/' + ACCOUNT.uid() + '/_idx').once('value'); const v = s.val() || {}; for (const k in v) if (!idx[k] || (v[k].at || '') >= (idx[k].at || '')) idx[k] = v[k]; } catch (e) { console.warn('franchise index read failed', e); } }
    const out = this.FSLOTS.map((slot) => ({ slot, meta: idx[slot] && idx[slot].meta, at: idx[slot] && idx[slot].at }));
    for (const s of await SAVE.list()) if (s.data && s.data.kind === 'franchise') out.push({ slot: s.slot, meta: s.data._meta, at: s.data._savedAt, legacy: true });
    return out;
  },
  async write(slot) {
    slot = slot || this.slot || 'F1'; this.slot = slot; if (!ACCOUNT.uid()) return false;
    const blob = await FR.pack(), at = new Date().toISOString(), meta = this.meta();
    try { localStorage.setItem('rtg_fr_' + ACCOUNT.uid() + '_' + slot, blob); } catch (e) { }
    let ok = true;
    if (ACCOUNT.rtdb) { try { await ACCOUNT.rtdb.ref('fr/' + ACCOUNT.uid() + '/' + slot).set({ d: blob, at }); } catch (e) { ok = false; console.warn('franchise cloud save failed', e); } }
    if (!this.legacy(slot)) {
      try { const idx = JSON.parse(localStorage.getItem(this.idxKey()) || '{}'); idx[slot] = { meta, at }; localStorage.setItem(this.idxKey(), JSON.stringify(idx)); } catch (e) { }
      if (ACCOUNT.rtdb) { try { await ACCOUNT.rtdb.ref('fr/' + ACCOUNT.uid() + '/_idx/' + slot).set({ meta, at }); } catch (e) { ok = false; } }
      if (!ok && !this._warned) { this._warned = true; UI.toast('Cloud save failed — your franchise is cached in this browser'); }
      return ok;
    }
    const stub = { kind: 'franchise', slot, _savedAt: at, _meta: meta, _v: SAVE.VERSION, size: blob.length };
    try { localStorage.setItem(SAVE.ckey(slot), JSON.stringify(stub)); await ACCOUNT.saves().doc(slot).set({ data: JSON.stringify(stub), savedAt: at, meta, v: SAVE.VERSION }); } catch (e) { ok = false; }
    if (!ok && !this._warned) { this._warned = true; UI.toast('Cloud save failed — your franchise is cached in this browser'); }
    return ok;
  },
  autosave() { if (!FR.U) return; clearTimeout(this._t); this._t = setTimeout(() => this.write(), 4000); },
  async read(slot) {
    let blob = null;
    if (ACCOUNT.rtdb && ACCOUNT.uid()) { try { const s = await ACCOUNT.rtdb.ref('fr/' + ACCOUNT.uid() + '/' + slot).once('value'); const v = s.val(); if (v) blob = v.d; } catch (e) { console.warn('franchise cloud read failed', e); } }
    if (!blob) { try { blob = localStorage.getItem('rtg_fr_' + ACCOUNT.uid() + '_' + slot); } catch (e) { } }
    if (!blob) return null; return FR.unpack(blob);
  },
  async remove(slot) {
    if (!this.legacy(slot)) { try { const idx = JSON.parse(localStorage.getItem(this.idxKey()) || '{}'); delete idx[slot]; localStorage.setItem(this.idxKey(), JSON.stringify(idx)); } catch (e) { } if (ACCOUNT.rtdb) try { await ACCOUNT.rtdb.ref('fr/' + ACCOUNT.uid() + '/_idx/' + slot).remove(); } catch (e) { } }
    try { localStorage.removeItem('rtg_fr_' + ACCOUNT.uid() + '_' + slot); } catch (e) { } if (ACCOUNT.rtdb) try { await ACCOUNT.rtdb.ref('fr/' + ACCOUNT.uid() + '/' + slot).remove(); } catch (e) { } },
  async exportFile() { const blob = await FR.pack(); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ kind: 'franchise', d: blob })], { type: 'application/json' })); a.download = ('Franchise_' + (FR.U.franchiseName || 'save') + '_' + FR.U.year).replace(/[^A-Za-z0-9_-]/g, '') + '.json'; document.body.appendChild(a); a.click(); a.remove(); },
};

// =====================================================================
//  PLAYING A FRANCHISE GAME IN THE ENGINE
//  The game state (score, clock, downs) is the simulator's; you take the snaps you choose
//  (full game, offense only, defense only, or key moments) and the rest are simulated.
//  Every snap credits the same stat function, so played and simmed games count identically.
// =====================================================================
const FRPLAY = {
  G: null, g: null, mode: 'full', S: null, raf: 0,
  start(g, mode) {
    this.g = g; this.mode = mode; const H = FR.T(g.h), A = FR.T(g.a);
    this.G = FRSIM.newGame(H, A, { post: !!g.post, neutral: !!g.neutral });
    this.me = g.h === FR.U.user.team ? this.G.H : this.G.A; this.G.qlen = FR.U.settings.qlen || 300;
    UI.show('match'); IN.active = true; if (!RN.cv) RN.init(document.getElementById('field')); else RN.resize();
    RN.crowdKey = null; RN.initAgents(this.fieldInfo());
    this.bug(); this.loop();
  },
  fieldInfo() {
    const G = this.G, H = G.H.t, A = G.A.t, nfl = G.nfl;
    return { weather: { type: G.wx.type === 'dome' ? 'clear' : G.wx.type, temp: G.wx.temp || 60, night: this.g.w % 3 !== 1 }, venue: BRANDING.venue(nfl ? { rows: 22, upper: 16, board: 2, press: true, fill: 0.98, light: true, roof: G.wx.type === 'dome' } : { rows: 18 + (H.pr || 3) * 2, upper: (H.pr || 3) >= 4 ? 14 : 6, board: 2, press: true, fill: 0.9 + (H.pr || 3) * 0.015, light: true }, H.abbr, nfl ? 'nfl' : 'college'),
      board: { l: A.abbr + ' ' + G.A.sc, r: H.abbr + ' ' + G.H.sc, c: FRSIM.clockStr(G) }, homeCol: H.c1, homeCol2: H.c2, awayCol: A.c1, homeAbbr: H.abbr, ezCol: [H.c1, H.c1], ezTxt: [(H.mascot || H.abbr).toUpperCase(), (H.mascot || H.abbr).toUpperCase()], level: nfl ? 'nfl' : 'college' };
  },
  // does the user take this snap?
  userSnap() {
    const G = this.G, mine = G.poss === this.me, m = this.mode, late = G.q >= 4 && G.clock <= 480 && Math.abs(G.H.sc - G.A.sc) <= 8;
    if (G.down === 4 && mine) return false; // 4th-down decision handled by the call panel / sim
    if (m === 'full') return true; if (m === 'offense') return mine; if (m === 'defense') return !mine; if (m === 'moments') return late || (G.q === 2 && G.clock <= 120 && mine);
    return false;
  },
  loop() {
    const G = this.G; if (G.over) return this.finish();
    // fourth down on your possession: you decide
    if (this.askFourth()) return this.fourth();
    if (this.userSnap()) return G.poss === this.me ? this.callOffense() : this.callDefense();
    // simulate until the next snap you take
    let n = 0; const before = G.log.length;
    while (!G.over && !this.userSnap() && n++ < 400 && !this.askFourth()) FRSIM.step(G);
    this.ticker(G.log.slice(before)); this.bug();
    setTimeout(() => this.loop(), G.log.length > before ? 900 : 50);
  },
  askFourth() { const G = this.G, m = this.mode; return G.poss === this.me && G.down === 4 && !G.over && (m === 'full' || m === 'offense' || (m === 'moments' && this.userSnapLate())); },
  userSnapLate() { const G = this.G; return G.q >= 4 && G.clock <= 480 && Math.abs(G.H.sc - G.A.sc) <= 8; },
  ticker(lines) { const el = document.getElementById('frTick') || (() => { const d = document.createElement('div'); d.id = 'frTick'; d.className = 'fr-tick'; document.getElementById('match').appendChild(d); return d; })(); el.innerHTML = lines.slice(-4).map((l) => `<div class="${l.big ? 'big' : ''}"><i>${l.c}</i>${U.esc(l.t)}</div>`).join(''); el.classList.toggle('on', lines.length > 0); },
  bug() {
    const G = this.G, H = G.H.t, A = G.A.t, el = document.getElementById('frBug') || (() => { const d = document.createElement('div'); d.id = 'frBug'; d.className = 'fr-bug'; document.getElementById('match').appendChild(d); return d; })();
    const rk = (t) => t.id[0] === 'C' && t.rank <= 25 ? `<sup>${t.rank}</sup>` : '';
    const poss = (S) => G.poss === S && !G.over ? '<b class="ps">●</b>' : '';
    el.innerHTML = `<div class="t" style="--c:${A.c1}">${rk(A)}<span>${A.abbr}</span>${poss(G.A)}<em>${G.A.sc}</em></div><div class="t" style="--c:${H.c1}">${rk(H)}<span>${H.abbr}</span>${poss(G.H)}<em>${G.H.sc}</em></div><div class="c"><b>${FRSIM.clockStr(G).replace('Q', 'Q')}</b><span>${G.over ? 'FINAL' : ['1st', '2nd', '3rd', '4th'][G.down - 1] + ' & ' + (G.toGo >= 100 - G.ballOn ? 'Goal' : G.toGo) + ' · ' + (G.ballOn > 50 ? 'OPP ' + (100 - G.ballOn) : 'OWN ' + G.ballOn)}</span></div>`;
  },
  panel(html, onClick) { const el = document.getElementById('presnap'); el.innerHTML = html; el.classList.remove('hidden'); el.onclick = (e) => { const b = e.target.closest('[data-c]'); if (b) { el.classList.add('hidden'); onClick(JSON.parse(b.dataset.c)); } }; },
  fourth() {
    const G = this.G, fg = 100 - G.ballOn + 17;
    this.panel(`<div class="ps-title"><b>4TH & ${G.toGo} · ${G.ballOn > 50 ? 'OPP ' + (100 - G.ballOn) : 'OWN ' + G.ballOn}</b></div><div class="ps-grid">
      <button class="pcard" data-c='{"k":"go"}'><b>GO FOR IT</b><span>Call a play</span></button>
      <button class="pcard" data-c='{"k":"fg"}' ${fg > 62 ? 'disabled' : ''}><b>FIELD GOAL</b><span>${fg} yards</span></button>
      <button class="pcard" data-c='{"k":"punt"}'><b>PUNT</b><span>Flip the field</span></button>
      <button class="pcard" data-c='{"k":"sim"}'><b>LET THE COACH DECIDE</b><span>Simulate</span></button></div>`, (c) => {
      if (c.k === 'go') return this.callOffense(true);
      if (c.k === 'fg') FRSIM.fg(G, G.poss); else if (c.k === 'punt') FRSIM.punt(G, G.poss); else FRSIM.step(G);
      FRSIM.tick(G); this.ticker(G.log.slice(-2)); this.bug(); setTimeout(() => this.loop(), 700);
    });
  },
  callOffense() {
    const G = this.G, tabs = { pass: 'PASS', run: 'RUN', pa: 'PLAY ACTION', screen: 'SCREEN' }; let tab = G.toGo >= 7 ? 'pass' : 'run';
    const draw = () => {
      const list = PLAYS.filter((p) => !p.hail && (tab === 'pass' ? p.cat === 'pass' : tab === 'run' ? p.cat === 'run' || p.cat === 'rpo' : p.cat === tab)).slice(0, 16);
      this.panel(`<div class="ps-title"><b>${['1ST', '2ND', '3RD', '4TH'][G.down - 1]} & ${G.toGo} · YOUR BALL</b><button class="sim-btn" data-c='{"k":"simdrive"}'>Sim drive</button><button class="sim-btn" data-c='{"k":"simgame"}'>Sim to end</button></div>
        <div class="ps-tabs">${Object.entries(tabs).map(([k, n]) => `<button class="${k === tab ? 'on' : ''}" data-c='{"tab":"${k}"}'>${n}</button>`).join('')}</div>
        <div class="ps-grid">${list.map((p) => `<button class="pcard" data-c='{"id":"${p.id}"}'><b>${U.esc(p.name)}</b><span>${U.esc((FORMATIONS[p.form] || {}).name || p.form || '')}</span></button>`).join('')}</div>`, (c) => {
        if (c.tab) { tab = c.tab; return draw(); }
        if (c.k === 'simdrive') { FRSIM.simDrive(G); this.ticker(G.log.slice(-4)); this.bug(); return setTimeout(() => this.loop(), 600); }
        if (c.k === 'simgame') { this.mode = 'sim'; return this.loop(); }
        this.runSnap(PLAYS.find((p) => p.id === c.id), true);
      });
    };
    draw();
  },
  callDefense() {
    const G = this.G;
    this.panel(`<div class="ps-title"><b>DEFENSE · ${['1ST', '2ND', '3RD', '4TH'][G.down - 1]} & ${G.toGo}</b><button class="sim-btn" data-c='{"k":"simdrive"}'>Sim drive</button><button class="sim-btn" data-c='{"k":"simgame"}'>Sim to end</button></div>
      <div class="ps-tabs">${['LB2', 'CB1', 'S1', 'DE1'].map((s) => `<button data-c='{"slot":"${s}"}' class="${(this.defSlot || 'LB2') === s ? 'on' : ''}">${{ LB2: 'MIKE LB', CB1: 'CORNER', S1: 'SAFETY', DE1: 'EDGE' }[s]}</button>`).join('')}</div>
      <div class="ps-grid">${DEF_CALLS.map((d) => `<button class="pcard" data-c='{"def":"${d.id}"}'><b>${d.name}</b><span>${U.esc(d.d)}</span></button>`).join('')}</div>`, (c) => {
      if (c.slot) { this.defSlot = c.slot; return this.callDefense(); }
      if (c.k === 'simdrive') { FRSIM.simDrive(G); this.ticker(G.log.slice(-4)); this.bug(); return setTimeout(() => this.loop(), 600); }
      if (c.k === 'simgame') { this.mode = 'sim'; return this.loop(); }
      const kind = FRSIM.call(G), type = kind === 'run' ? 'run' : 'pass', pool = PLAYS.filter((p) => p.type === type && !p.hail && !p.st && p.cat !== 'trick');
      this.runSnap(U.pick(pool), false, c.def);
    });
  },
  // slot → player map and engine rosters from the depth chart
  rosters(S) {
    const D = S.D, O = {}, map = {};
    for (const [slot, [pos, i]] of Object.entries(FRD.SLOTMAP)) { const p = (D[pos] || [])[i] || (D[pos] || [])[0]; if (!p) continue; map[slot] = p.id; O[slot] = { name: p.ln, num: p.num, R: FR.engineR(p), ap: p.ap, w: p.wt, hin: p.ht, pid: p.id }; }
    map.LB3cb = (D.CB[2] || D.CB[0] || {}).id; if (D.CB[2]) O.LB3cb = O.NB;
    return { O, map };
  },
  runSnap(play, offense, defCall) {
    const G = this.G, off = G.poss, def = FRSIM.other(G, off), ro = this.rosters(off), rd = this.rosters(def);
    const meU = offense ? off : def, qb = (off.D.QB || [])[0];
    let user;
    if (offense) user = { pos: 'QB', R: FR.engineR(qb), num: qb.num, w: qb.wt, hin: qb.ht, last: qb.ln, ap: qb.ap, pid: qb.id, abil: '', stamina: 1 };
    else { const slot = this.defSlot || 'LB2', [pos, i] = FRD.SLOTMAP[slot], p = (def.D[pos] || [])[i] || (def.D[pos] || [])[0]; user = { pos: { LB2: 'LB', CB1: 'CB', S1: 'CB', DE1: 'DE' }[slot], R: FR.engineR(p), num: p.num, w: p.wt, hin: p.ht, last: p.ln, ap: p.ap, pid: p.id, abil: '', stamina: 1 }; }
    const H = G.H.t, diff = DIFFICULTY[FR.U.settings.diff] || DIFFICULTY['All-American'];
    const uniO = MATCH.uniFor([off.t.c1, off.t.c2], off === G.H, off.t.abbr), uniD = MATCH.uniFor([def.t.c1, def.t.c2], def === G.H, def.t.abbr);
    const setup = { kind: 'scrimmage', los: G.ballOn, hashY: U.rand(-3, 3), play, defCall: defCall || U.pick(['C1', 'C2', 'C3', 'C3', 'C2']), user, userSlot: offense ? 'QB' : (this.defSlot || 'LB2'),
      offR: Math.round(off.u.off), defR: Math.round(def.u.def), offCol: [off.t.c1, off.t.c2], defCol: [def.t.c1, def.t.c2], offAbbr: off.t.abbr, defAbbr: def.t.abbr, offUni: uniO, defUni: uniD, userSide: offense ? 'O' : 'D',
      firstDownX: G.ballOn + G.toGo, down: G.down, disc: { O: PEN.teamDisc(off.t.abbr), D: PEN.teamDisc(def.t.abbr) }, wind: { x: 0, y: 0 }, diff, level: G.nfl ? 'nfl' : 'college', targetBias: 0, weather: null, pulse: { v: 0.3, vsUser: false }, rosters: { O: ro.O, D: rd.O }, keyed: 0 };
    // v34: hidden momentum in franchise live games too (same model as career / 1v1; never a visible meter)
    setup.mom = MOMENTUM.forOffense(G.gmom || 0, off === G.H);
    if (offense && !defCall) {   // v34: the CPU defence adapts to what the user's offence has shown this game
      const learn = CPUAI.learnOf(FR.U.settings.diff), d = CPUAI.defense(setup.defCall, CPUAI.TEND.read(G.tend, G.down, G.toGo, G.ballOn, learn), learn, { long: G.down >= 3 && G.toGo >= 7 });
      setup.defCall = d.call; setup.adj = Object.assign({}, setup.adj || {}, d.adj); if (d.bracket) setup.bracket = d.bracket;
    }
    if (G.ot && GAMEFLOW.rules(setup.level).deadOnChangeOT) setup.deadOnChange = true;
    this.cur = { offense, off, def, ro, rd, play, down: G.down, toGo: G.toGo, ballOn: G.ballOn };
    const S = this.S = createPlay(setup); RN.follow(S, 0, true); IN.flush();
    let last = performance.now(), acc = 0; const t0 = G.clock;
    const loop = (now) => {
      if (this.S !== S) return; this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now; acc += dt;
      if (IN.p('KeyO')) CAMUI.cycle((RN.meOf(S) || { team: 'O' }).team);
      while (acc >= PHY.DT) { stepPlay(S, PHY.DT, IN); IN.flush(); acc -= PHY.DT; if (S.over) break; }
      if (S.phase === 'live') G.clock = Math.max(0, G.clock - dt * (900 / (this.G.qlen || 300)) * 0.35);
      RN.follow(S, dt); RN.draw(S, this.fieldInfo());
      if (S.sfx && S.sfx.length) { for (const e of S.sfx) AUDIO.play(e); S.sfx.length = 0; }
      if (S.over) { cancelAnimationFrame(this.raf); this.S = null; const R0 = S.result, mine = this.cur.offense ? 'O' : 'D';
        if (R0 && R0.pen && typeof PEN !== 'undefined') return PEN.show(R0, R0.pen.chooser === mine, (k) => { if (k != null && k !== R0.pen.pick && R0.penRaw) { const N = PEN.finalize(JSON.parse(JSON.stringify(R0.penRaw)), R0.penCtx, R0.penAdj, k); N.penRaw = R0.penRaw; N.penAdj = R0.penAdj; N.penCtx = R0.penCtx; S.result = N; } this.apply(S); }, { offAbbr: this.cur.off.t.abbr, defAbbr: this.cur.def.t.abbr });
        this.apply(S); }
    };
    this.raf = requestAnimationFrame(loop);
  },
  // engine result → shared stats + game state
  apply(S) {
    const G = this.G, C = this.cur, R = S.result, off = C.off, def = C.def;
    const pid = (side, slot) => { if (!slot) return null; const m = side === 'O' ? C.ro.map : C.rd.map; const p = slot.slot ? slot : null; const sl = p ? p.slot : slot; if (p && p.pid) return FR.P(p.pid); return FR.P(m[sl]) || null; };
    const P = (pl) => pl ? (pl.pid ? FR.P(pl.pid) : FR.P((pl.team === 'O' ? C.ro.map : C.rd.map)[pl.slot === 'LB3' && pl.role === 'CB' ? 'LB3cb' : pl.slot])) : null;
    for (const pl of S.P) { const p = P(pl); if (p) (pl.team === 'O' ? off : def).used.add(p.id); }
    if (G.driveStart) G.driveStart.plays++;
    const tk = P(S.ev.tackler), ast = S.ev.assists && S.ev.assists[0] ? P(S.ev.assists[0]) : null, qb = P(S.P.find((x) => x.slot === 'QB'));
    let ev;
    if (R.type === 'penalty' && R.enf) {
      const fo = R.pen && R.pen.fouls.find((f) => f.name === R.penalty), by = fo ? (fo.by === 'O' ? off : def) : (R.yards < 0 ? off : def); by.ts.pen++; by.ts.peny += Math.abs(R.penYds || 0);
      FRSIM.say(G, R.desc); G.clock -= 4; const e = R.enf;
      if (e.possChange) { FRSIM.endDrive(G, 'Downs'); FRSIM.turnover(G, U.clamp(e.ballOn, 1, 99)); return this.after(R); }
      G.ballOn = U.clamp(Math.round(e.ballOn), 1, 99); if (e.firstDown) { G.down = 1; G.toGo = Math.min(10, 100 - G.ballOn); } else { G.down = U.clamp(e.down, 1, 4); G.toGo = Math.max(1, (S.setup.firstDownX || G.ballOn + 10) - G.ballOn); }
      return this.after(R);
    }
    if (R.type === 'penalty') { const by = R.yards < 0 ? off : def; by.ts.pen++; by.ts.peny += Math.abs(R.yards); G.ballOn = U.clamp(G.ballOn + R.yards, 1, 99); G.toGo = Math.max(1, G.toGo - R.yards); FRSIM.say(G, '🚩 ' + R.desc); G.clock -= 4; return this.after(R); }
    if (R.type === 'safety' && R.pen) { FRSIM.say(G, R.desc, true); FRSIM.score(G, def, 2); FRSIM.endDrive(G, 'Safety'); FRSIM.setBall(G, 20); FRSIM.punt(G, off); return this.after(R); }
    if (R.sack) ev = { type: 'sack', qb, sackBy: tk || ast, yds: R.yards };
    else if (S.thrown) { const tgt = S.pass && S.pass.target ? P(S.pass.target) : null; ev = { type: 'pass', qb, tgt, cmp: !!(S.caught && S.caught.team === 'O'), yds: R.yards, td: R.td, int: !!S.intBy, intBy: P(S.intBy), intTD: R.defTD, pd: P(S.pd), tkl: R.td ? null : tk, ast }; if (ev.cmp && S.caught) ev.tgt = P(S.caught); }
    else { const car = P(S.ev.fumbleBy) || P(S.carrier) || P(S.P.find((x) => x.slot === 'RB')); ev = { type: 'run', rusher: car, yds: R.yards, td: R.td, tkl: tk, ast }; }
    if (S.ev.fumbleBy) { ev.fum = true; ev.fumBy = P(S.ev.fumbleBy); ev.ffBy = P(S.ev.forcedBy); ev.lost = !!(S.recovered && S.recovered.team === 'D'); ev.frBy = ev.lost ? P(S.recovered) : null; }
    FRSIM.credit(G, off, def, ev);
    if (C.offense && S.setup.play) { G.tend = G.tend || CPUAI.TEND.create(); const pl = S.setup.play; CPUAI.TEND.see(G.tend, { down: C.down, toGo: C.toGo, ballOn: C.ballOn, type: pl.type, dir: pl.type === 'run' ? Math.sign(pl.hole || 0) : null, form: pl.form, target: S.pass && S.pass.target ? S.pass.target.slot : null, deep: !!(S.pass && S.pass.T > 1.45) }); }
    G.gmom = MOMENTUM.update(G.gmom || 0, R, { toGo: C.toGo, down: C.down, redZone: C.ballOn >= 80, late: G.q >= 4 && Math.abs(G.H.sc - G.A.sc) <= 8 }, off === G.H);
    FRSIM.say(G, `${R.desc}${ev.qb && ev.type === 'pass' && ev.cmp ? ' · ' + FR.short(ev.qb) + ' to ' + FR.short(ev.tgt) : ev.type === 'run' && ev.rusher ? ' · ' + FR.short(ev.rusher) : ''}`, R.td || R.turnover);
    const runoff = R.type === 'inc' || R.type === 'oob' || R.td || R.turnover ? 0 : (G.nfl ? 22 : 16);
    G.clock = Math.max(0, G.clock - runoff - 4);
    if (R.turnover) { FRSIM.endDrive(G, S.intBy ? 'INT' : 'Fumble'); if (R.defTD) { FRSIM.score(G, def, 6); G.poss = def; FRSIM.pat(G, def); } else FRSIM.turnover(G, U.clamp(R.endX, 1, 99)); }
    else if (R.td) FRSIM.afterSnap(G, 100 - G.ballOn, true);
    else FRSIM.afterSnap(G, R.yards, false);
    if (R.enf && R.enf.post && !R.turnover && !R.td && G.poss === off) { const e = R.enf; if (!e.possChange) { G.ballOn = U.clamp(Math.round(e.ballOn), 1, 99); if (e.firstDown) { G.down = 1; G.toGo = Math.min(10, 100 - G.ballOn); } else { G.down = U.clamp(e.down, 1, 4); G.toGo = Math.max(1, (S.setup.firstDownX || G.ballOn + 10) - G.ballOn); } } }
    if (R.pen) for (const fo of R.pen.fouls) if (fo.post || (R.type === 'penalty' && fo.name === R.penalty)) { const t = fo.by === 'O' ? off : def; if (fo.post) { t.ts.pen++; t.ts.peny += 15; } }
    this.after(R);
  },
  after(R) { const G = this.G; FRSIM.tick(G); this.bug(); MATCH && document.getElementById('flash') && this.flash(R.desc); setTimeout(() => this.loop(), 1300); },
  flash(t) { const el = document.getElementById('flash'); el.textContent = t; el.classList.remove('hidden'); clearTimeout(this._ft); this._ft = setTimeout(() => el.classList.add('hidden'), 1200); },
  finish() {
    const G = this.G, g = this.g; cancelAnimationFrame(this.raf); IN.active = false;
    document.getElementById('presnap').classList.add('hidden'); const tk = document.getElementById('frTick'); if (tk) tk.remove(); const bg = document.getElementById('frBug'); if (bg) bg.remove();
    FRL.finish(g, G); g.played = this.mode;
    UI.show('app'); FRUI.boxScore(g, true);
  },
};
