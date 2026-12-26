'use strict';
// =====================================================================
//  PRACTICE — position-battle competition periods played as real reps on the game engine, at your school's practice
//  facility (empty stands, practice jerseys: the offense in white, the defense in team color). Each position has its
//  own drill and success rule; the rival's reps are simulated from his rating, so the battle is you vs. him.
// =====================================================================
const PRACTICE = {
  DRILLS: {
    QB: { title: '7-ON-7 · COMPLETION DRILL', n: 7, goal: 4, unit: 'completions', side: 'O', kind: 'pass', hint: 'SPACE snap · 1-5 throw to that receiver · complete it.', thint: 'SNAP · hold a receiver button (or touch his badge) to throw · complete it.', line: 'Live rush clock, scout defense in their coverages. Seven throws — complete four and you\'re taking ones.' },
    WR: { title: 'TEAM PERIOD · CATCH DRILL', n: 6, goal: 4, unit: 'catches', side: 'O', kind: 'pass', force: 'me', hint: 'Run your route — the ball is coming to you. ↓ to make the catch.', thint: 'Run your route — the ball is coming to you. CATCH when it arrives.', line: 'Every ball in this period is coming your way against the scout corners. Catch four of six.' },
    HB: { title: 'INSIDE RUN · 5+ YARDS', n: 8, goal: 3, unit: 'runs of 5+', side: 'O', kind: 'run', hint: 'Find the hole — 5 yards or more is a win. F stiff arm · R spin.', thint: 'Find the hole — 5 yards or more is a win. STIFF ARM · SPIN.', line: 'Inside zone and power against a full front. Eight carries — four that get four yards.' },
    DE: { title: 'PASS-RUSH PERIOD · WIN YOUR REP', n: 8, goal: 2, unit: 'rep wins', side: 'D', kind: 'pass', hint: 'Q / E pass-rush moves · beat your man (shed him and get past his hip), hit or sack the QB.', thint: 'SWIM / BULL when he engages you · shed him and get to the QB.', line: 'Team pass rush against the starting tackles. Win two reps out of eight — beat your man clean or get home.' },
    LB: { title: 'INSIDE DRILL · RUN FITS', n: 8, goal: 4, unit: 'stops', side: 'D', kind: 'run', hint: 'Read your key and fill. Hold it to 3 yards or make the tackle.', line: 'Inside run period. Fill your gap — four stops out of eight.' },
    CB: { title: 'MAN COVERAGE · BALL SKILLS', n: 7, goal: 4, unit: 'stops', side: 'D', kind: 'pass', force: 'man', hint: 'Mirror your man — the ball is coming at him. ↓ play the ball · J pick · L swat.', thint: 'Mirror your man — the ball is coming at him. PLAY BALL · PICK · SWAT.', line: 'Every ball goes at your man. No catch — break it up, pick it, or make him drop it — four of seven.' },
    K: { title: 'FIELD GOAL LADDER', n: 6, goal: 4, unit: 'makes', side: 'O', kind: 'fg', ladder: [33, 38, 42, 46, 49, 52], hint: 'A / D aim · SPACE ×3 meter.', thint: 'Stick to aim · KICK, POWER, AIM.', line: 'Whole team on the sideline, clock running. Six kicks, moving back each time. Make four.' },
  },
  ok(C) { return !!(this.DRILLS[C.player.pos] && typeof createPlay === 'function' && C.level !== 'hs' && (C.col || this.pro(C))); },
  pro(C) { return C.level === 'nfl' && C.pro && C.pro.team && NFL_BY[C.pro.team]; },   // before the draft (Combine) you're still in your college gear
  teamOf(C) { return this.pro(C) ? NFL_BY[C.pro.team] : COLLEGE_BY[C.col.abbr]; },
  abbrOf(C) { return this.pro(C) ? C.pro.team : C.col.abbr; },
  lvlOf(C) { return this.pro(C) ? 'nfl' : 'college'; },
  facility(C) { if (this.opts && this.opts.combine) return 'NFL Combine · Lucas Oil Stadium'; const t = this.teamOf(C); return this.pro(C) ? t.name + ' Indoor Training Facility' : t.name + ' Indoor Practice Facility'; },
  setup(C, D, i) {
    const t = this.teamOf(C), abbr = this.abbrOf(C), P = C.player, MB = MATCH, lvl = this.lvlOf(C);
    MB.C = C; const user = MB.userBlock.call({ C, M: null }); user.stamina = 1;
    const ro = ROSTERS.slots(lvl, abbr, true, P.pos), off = D.side === 'O';
    const cmbA = this.opts && this.opts.combine ? null : abbr;   // team helmets/brand at practice; plain gear at the Combine
    const white = ['#f2f2f2', t.c1], team = this.opts && this.opts.combine ? ['#2b2f3a', '#e8ecf4'] : [t.c1, t.c2], rat = lvl === 'nfl' ? (C.nfl && C.nfl.teams[abbr] ? C.nfl.teams[abbr].ovr || 80 : 80) : (t.p ? 64 + t.p * 4 : 74);
    const pool = PLAYS.filter((p) => !p.st && p.cat !== 'trick' && p.cat !== 'goal' && !p.hail && (D.kind === 'run' ? p.type === 'run' && (P.pos !== 'HB' || p.carrier === 'RB') : p.type === 'pass' && p.cat !== 'screen'));
    const play = pool[(i * 7 + (C.season ? C.season.week || 0 : 0) * 3) % pool.length];
    const calls = ['C1', 'C2', 'C3', 'C4', 'C3M', 'C2M', 'PALM'];
    const s = { kind: D.kind === 'fg' ? 'fg' : 'scrimmage', los: D.kind === 'fg' ? 100 - (D.ladder[i] - 17) : 35, hashY: 0, play, defCall: P.pos === 'CB' ? (i % 2 ? 'C1' : 'C2M') : calls[i % calls.length], user,
      offR: rat, defR: rat, offCol: off ? white : team, defCol: off ? team : white, offUni: MATCH.uniFor(off ? white : team, !off, cmbA), defUni: MATCH.uniFor(off ? team : white, off, cmbA), userSide: D.side, firstDownX: 45, down: 1, wind: { x: 0, y: 0 },
      diff: DIFFICULTY[C.settings && C.settings.difficulty] || DIFFICULTY.Varsity, level: lvl, rosters: { O: ro, D: ro }, noPen: true, practice: true,
      pulse: { v: 0, vsUser: false }, weather: null, userSlot: USER_SLOT[P.pos], defForm: D.kind === 'run' ? '43' : undefined };
    if (D.force === 'me') s.forceTarget = USER_SLOT[P.pos];
    if (P.pos === 'DE') s.qbHold = 1.1;   // rush period: the QB sits in the pocket a beat longer
    return s;
  },
  fieldInfo(C) {
    const t = this.teamOf(C), abbr = this.abbrOf(C), cmb = this.opts && this.opts.combine, nm = cmb ? 'NFL COMBINE' : (this.pro(C) ? t.name.split(' ').pop() : t.name).toUpperCase();
    const c1 = cmb ? '#013369' : t.c1, c2 = cmb ? '#d50a0a' : t.c2;   // Combine: league navy/red, no school logo
    return { weather: { type: 'clear', temp: 64, night: false }, venue: { rows: 3, upper: 0, board: 0, press: false, fill: 0, light: false, indoor: true }, board: { l: 'PRACTICE', r: '', c: '' }, homeCol: c1, homeCol2: c2, awayCol: c1, homeAbbr: cmb ? 'NFL' : abbr, ezCol: [c1, c1], ezTxt: [nm, nm], level: this.lvlOf(C) };
  },
  // did this rep count?
  judge(D, S, pos, pres) {
    const R = S.result || {}, u = S.user;
    if (R.type === 'penalty') return null;
    switch (pos) {
      case 'QB': return !!(S.thrown && S.caught && S.caught.team === 'O');
      case 'WR': return S.caught === u;
      case 'HB': return (R.yards || 0) >= 5 && !S.thrown && !R.turnover;
      case 'DE': return !!(R.sack || pres);
      case 'LB': return (R.yards || 0) <= 3 || (S.ev && (S.ev.tackler === u || (S.ev.assists || []).includes(u)));
      case 'CB': return !(S.thrown && S.caught && S.caught.team === 'O');
      case 'K': return !!R.good;
    }
    return false;
  },
  // run the period; done({ me, n, aborted })
  // opts: { n: reps (default the battle drill's), kicker, combine }
  run(C, done, opts) {
    this.opts = opts || {}; const P = C.player, D = Object.assign({}, this.DRILLS[P.pos]), fac = this.facility(C);
    if (opts && opts.n) { D.goal = Math.max(1, Math.round(D.goal * opts.n / D.n)); D.n = opts.n; if (D.ladder) D.ladder = D.ladder.slice(0, opts.n); }
    if (typeof ATTRACT !== 'undefined') ATTRACT.stop();
    UI.show('match'); if (!RN.cv) RN.init(document.getElementById('field')); else RN.resize();
    const mEl = document.getElementById('match'); mEl.classList.add('practice'); RN.crowdKey = null; RN.initAgents(this.fieldInfo(C));   // no score bug / play clock / game key hints at practice
    ['presnap', 'result'].forEach((id) => { const e = document.getElementById(id); if (e) e.classList.add('hidden'); });
    let hud = document.getElementById('pracHud'); if (!hud) { hud = document.createElement('div'); hud.id = 'pracHud'; hud.className = 'prac-hud'; document.getElementById('match').appendChild(hud); }
    const marks = []; let i = 0, raf = 0, quit = false;
    const draw = (msg) => { hud.innerHTML = `<div class="ph-k">${U.esc(fac.toUpperCase())} · ${U.esc(this.opts.kicker || 'POSITION BATTLE')}</div><b>${U.esc(D.title)}</b><div class="ph-reps">${Array.from({ length: D.n }, (_, k) => `<i class="${marks[k] === true ? 'ok' : marks[k] === false ? 'no' : k === i ? 'cur' : ''}"></i>`).join('')}</div><div class="ph-goal">${marks.filter(Boolean).length}/${D.goal} ${U.esc(D.unit)} · REP ${Math.min(i + 1, D.n)} OF ${D.n}</div><small>${U.esc(msg || (typeof TOUCH !== "undefined" && TOUCH.active && D.thint ? D.thint : D.hint))}</small><small class="dim">${(typeof TOUCH !== 'undefined' && TOUCH.active) ? '❚❚ ends the period' : 'Esc: end the period'}</small>`; hud.classList.remove('hidden'); };
    const finish = () => { cancelAnimationFrame(raf); mEl.classList.remove('practice'); document.removeEventListener('keydown', esc, true); hud.classList.add('hidden'); RN.camOverride = null; done({ me: marks.filter(Boolean).length, n: D.n, aborted: quit, marks }); };
    const esc = (e) => { if (e.code === 'Escape') { e.preventDefault(); quit = true; } };
    document.addEventListener('keydown', esc, true);
    const rep = () => {
      if (i >= D.n || quit) { while (marks.length < D.n) marks.push(false); draw('Period over.'); return setTimeout(finish, 900); }
      let S; try { S = createPlay(this.setup(C, D, i)); } catch (e) { console.warn('practice rep failed', e); marks.push(false); i++; return rep(); }
      if (P.pos !== 'QB' && S.kind === 'scrimmage') S.snapAt = 1.3;
      if (D.force === 'man') { const me = S.user, A = me && me.assign; if (A && A.tgt) S.setup.forceTarget = A.tgt; }
      MATCH.S = S; RN.follow(S, 0, true); IN.flush(); draw();
      let last = performance.now(), acc = 0, pres = false, endT = null, blk = null;
      const loop = (now) => {
        const dt = Math.min(0.05, (now - last) / 1000); last = now; acc += dt;
        let first = true;
        while (acc >= PHY.DT && !S.over && !quit) {
          // v51: clear the just-pressed / just-released keys after the first step, as every other play loop does — without
          // this a receiver key restarted the throw meter every frame (stuck at 0) and a stale release fired a 0-power lob
          RN.ipSnap(S); stepPlay(S, PHY.DT, IN); if (first) { IN.flush(); first = false; } acc -= PHY.DT;
          if (P.pos === 'DE' && !S.thrown && S.phase === 'live') { const q = S.P.find((p) => p.team === 'O' && p.slot === 'QB'); const u = S.user; if (u && u.eng && u.eng.b) blk = u.eng.b; if (q && u && (U.dist(q, u) < 2.4 || (blk && !u.eng && u.x < blk.x - 0.4))) pres = true; }   // a hit, a hurry, or you beat your man (shed him and got past his hip)   // a hit or a hurry counts
        }
        RN.ipRun(S, acc / PHY.DT, () => { RN.follow(S, dt); RN.draw(S, this.fieldInfo(C)); });
        if (S.over || quit) {
          if (endT == null) { endT = now; if (!quit) { const ok = this.judge(D, S, P.pos, pres); marks.push(ok === true); draw(ok ? '✔ ' + (S.result && S.result.desc || 'WIN') : '✘ ' + (S.result && S.result.desc || 'MISS')); } }
          if (now - endT > (quit ? 0 : 1400)) { i++; return rep(); }
        }
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    };
    rep();
  },
};
