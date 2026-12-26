'use strict';
// =====================================================================
//  GAME MANAGER — drives, clock, scoring, sims, presnap, play loop
// =====================================================================
const OFF_POS = ['QB', 'HB', 'WR'], DEF_POS = ['DE', 'LB', 'CB'];
const LEVEL_MOD = (C) => C.level === 'nfl' ? NFL : C.level === 'college' ? COLLEGE : CAREER;

const MATCH = {
  M: null, S: null, C: null, raf: 0, last: 0, acc: 0, paused: false, onDone: null, bannerT: 0, msgShown: 0,

  // ---------- creation ----------
  newMatch(C, gi) {
    const G = LEVEL_MOD(C).gameCtx(C, gi), O = G.them, US = G.us;
    const windMph = U.rand(0, 14), wa = U.rand(0, Math.PI * 2);
    const ourR = US.r + Math.round((CAREER.ovr(C) - 70) * (G.role === 'starter' ? 0.15 : 0.04));
    const M = {
      gi, opp: O.abbr, home: G.home, label: G.label, oppName: O.name, oppMascot: O.mascot, oppAbbr: O.abbr, oppCol: [O.c1, O.c2],
      usAbbr: US.abbr, usName: US.name, usMascot: US.mascot, usCol: [US.c1, US.c2], level: G.level, qlen: G.qlen, kickFrom: G.kickFrom, tb: G.tb, role: G.role || 'starter',
      rival: !!G.rival, po: !!G.po, homeP: G.homeP || 2, mom: 0,
      oppR: O.r + (G.po ? 1 : 0), ourR, q: 1, clock: G.qlen, score: { us: 0, them: 0 },
      poss: 'us', ballOn: 25, down: 1, toGo: 10, mark: 35, hashY: 0,
      openRecv: U.chance(0.5) ? 'us' : 'them', kickoffPending: true, kicking: null, patPending: null,
      wind: { x: Math.cos(wa) * windMph * 0.4889, y: Math.sin(wa) * windMph * 0.4889 }, windMph: Math.round(windMph),
      style: C.settings.style, moments: 0, stats: {}, grades: [], log: [], over: false, simDrive: false, simGame: false, ot: false,
    };
    M.kicking = M.openRecv === 'us' ? 'them' : 'us';
    if (G.level === 'college' && typeof COLLEGE !== 'undefined') {
      M.usRank = COLLEGE.rank(C, US.abbr); M.oppRank = COLLEGE.rank(C, O.abbr);
      // College GameDay picks the week's biggest game: two top-15 teams, or a top-8 team in a rivalry
      const s = C.season, big = M.usRank && M.oppRank && ((M.usRank <= 15 && M.oppRank <= 15) || (M.rival && Math.min(M.usRank, M.oppRank) <= 8));
      if (s && big && !G.po && (s.gameday === gi || (s.gamedays || 0) < 3)) { if (s.gameday !== gi) { s.gameday = gi; s.gamedays = (s.gamedays || 0) + 1; } M.gameday = true; }
    }
    M.weather = G.weather || WEATHER.pick(G.level, gi, G.home ? US.abbr : O.abbr);
    if (M.weather.type === 'snow' || M.weather.type === 'rain') { M.wind.x *= 1.3; M.wind.y *= 1.3; }
    M.to = { us: 3, them: 3 };
    M.flow = GAMEFLOW.create(G.level, { post: !!G.po });   // v34 shared game flow
    return M;
  },
  pos() { return this.C.player.pos; },
  isOffUser() { return OFF_POS.includes(this.pos()); },
  isDefUser() { return DEF_POS.includes(this.pos()); },
  isK() { return this.pos() === 'K'; },
  abbr(t) { return t === 'us' ? this.M.usAbbr : this.M.oppAbbr; },
  other(t) { return t === 'us' ? 'them' : 'us'; },
  log(s) { this.M.log.push(s); if (this.M.log.length > 40) this.M.log.shift(); },

  // ---------- entry ----------
  start(C, gi, resume, onDone) {
    this.C = C; this.onDone = onDone;
    this.M = resume && C.currentMatch ? C.currentMatch : this.newMatch(C, gi);
    C.currentMatch = this.M; GAMEFLOW.adopt(this.M, this.M.level);
    if (!this.M.obj && !C.tutorial && typeof RTGUI !== 'undefined' && C.player) this.M.obj = C.week && C.week.obj && C.week.objGi === gi ? C.week.obj : RTGUI.objectives(C);   // v35 game objectives
    UI.show('match'); IN.active = true; this.paused = false;
    if (!RN.cv) RN.init(document.getElementById('field')); else RN.resize();
    if (!this.M.usAbbr) Object.assign(this.M, { usAbbr: 'CBC', usName: CBC.name, usMascot: 'Cadets', usCol: [CBC.c1, CBC.c2], level: 'hs', qlen: 720, kickFrom: 40, tb: 20, role: 'starter' });
    if (!this.M.weather) this.M.weather = { type: 'clear', temp: 65, night: true };
    RN.crowdKey = null; RN.initAgents(this.fieldInfo());
    this.renderBug(); this.hidePanels();
    if (this.M.gameday && !this.M.gdShown) {
      this.M.gdShown = true; const M = this.M;
      UI.modal(`<div class="gameday"><div class="kicker">SATURDAY · ${U.esc(M.home ? M.usName : M.oppName)}</div><h2>COLLEGE GAMEDAY<br>IS IN TOWN</h2>
        <p>${M.usRank ? '#' + M.usRank + ' ' : ''}${U.esc(M.usAbbr)} vs ${M.oppRank ? '#' + M.oppRank + ' ' : ''}${U.esc(M.oppAbbr)} · the whole country is watching. Louder crowd, tighter throws, more mistakes.</p>
        <div class="choices"><button class="btn gold big" data-m="go">KICK IT OFF</button></div></div>`, () => { UI.closeModal(); this.advance(); });
      AUDIO.say && AUDIO.say('College GameDay is in the building!', false, 2);
      return;
    }
    this.advance();
  },
  simWhole(C, gi) {
    this.C = C; this.M = C.currentMatch && C.currentMatch.gi === gi ? C.currentMatch : this.newMatch(C, gi);
    this.M.simGame = true; GAMEFLOW.adopt(this.M, this.M.level); let guard = 0;
    while (!this.M.over && guard++ < 5000) this.advance(true);
    return this.M;
  },

  // ---------- main event loop ----------
  advance(headless) {
    const M = this.M; let guard = 0;
    while (guard++ < 600) {
      if (M.over) { if (!headless) this.finish(); return; }
      if (M.flow && M.flow.ot && this.otHook()) continue;   // v34: overtime possessions, sudden death, OT end
      if (M.clock <= 0 && !M.patPending && !this.untimed()) { this.endQuarter(); continue; }
      if (M.patPending) { if (this.tryStep(headless) === 'wait') return; continue; }   // v34: the try is a real decision (kick / two)
      if (M.kickoffPending) {
        if (M.kicking === 'us' && this.isK() && M.role === 'starter' && !M.simGame && !headless) { this.launchKick('kickoff'); return; }
        if (M.kicking === 'them' && !M.koAdj && !M.simGame && !headless && this.isReturner()) { this.returnCall('kickoff'); return; }
        this.simKickoff(M.kicking); continue;
      }
      if (M.down === 4) {
        const dec = this.fourthDown();
        if (dec === 'fg') { if (M.poss === 'us' && this.isK() && M.role === 'starter' && !M.simGame && !headless) { this.launchKick('fg'); return; } this.simFG(M.poss); continue; }
        if (dec === 'punt') {
          if (!M.simGame && !headless && M.role === 'starter' && M.poss === 'us' && this.isK()) { this.launchKick('punt'); return; }
          if (!M.simGame && !headless && M.poss === 'them' && this.isReturner()) { this.returnCall('punt'); return; }
          this.simPunt(); continue;
        }
      }
      const userUnit = ((M.poss === 'us' && this.isOffUser()) || (M.poss === 'them' && this.isDefUser())) && this.onField();
      if (!userUnit || M.simGame || M.simDrive || headless) { this.restStamina(userUnit); this.applyResult(this.simSnap(userUnit)); continue; }
      if (M.style === 'moments' && !this.isMoment()) { this.restStamina(true); this.applyResult(this.simSnap(true)); continue; }
      this.showPresnap(); return;
    }
    if (!headless) this.showPresnap();
  },
  // ---------- v34: overtime and the try after a touchdown (rules from GAMEFLOW) ----------
  untimed() { const M = this.M; return !!(M.flow && M.flow.ot && GAMEFLOW.rules(M.level).otType !== 'nfl'); },
  otBegin(plan) {
    const M = this.M, F = M.flow, R = GAMEFLOW.rules(M.level);
    M.ot = true; M.q = 4 + plan.ot; M.to = { us: plan.timeouts, them: plan.timeouts }; M.patPending = null; M.clockRunning = false; M.simDrive = false; M.down = 1;
    if (plan.mode === 'kickoff') {
      const recv = plan.receive || (U.chance(0.5) ? 'us' : 'them'); if (!F.otFirst) F.otFirst = recv;
      M.clock = plan.clock; M.kickoffPending = true; M.kicking = this.other(recv); M.otSide = recv;
      this.log('— OVERTIME' + (plan.ot > 1 ? ' ' + plan.ot : '') + ' — ' + this.abbr(recv) + ' will receive · ' + Math.round(plan.clock / 60) + ':00 period');
      GAMEFLOW.go(F, 'kickoff', 'OT kickoff'); return;
    }
    M.clock = 0; M.kickoffPending = false; M.otSide = plan.first;
    if (plan.mode === 'shootout') { this.give(plan.first, plan.start); M.patPending = plan.first; this.log('— OVERTIME ' + plan.ot + ' — alternating 2-point plays · ' + this.abbr(plan.first) + ' first'); GAMEFLOW.go(F, 'try', 'shootout'); return; }
    this.give(plan.first, plan.start); this.log('— OVERTIME' + (plan.ot > 1 ? ' ' + plan.ot : '') + ' — ' + this.abbr(plan.first) + ' ball at the ' + (100 - plan.start) + (R.otType === 'hs' ? ' (4 downs, goal to go)' : ''));
    GAMEFLOW.go(F, 'scrimmage', 'OT possession');
  },
  otFinal(res) {
    const M = this.M; M.over = true; M.patPending = null; M.kickoffPending = false;
    this.log(res.tie ? 'FINAL · TIE after overtime' : 'FINAL / OT · ' + this.abbr(res.winner) + ' wins');
  },
  // called every step of the game loop during OT: ends possessions and the game by the level's OT rules
  otHook() {
    const M = this.M, F = M.flow, R = GAMEFLOW.rules(M.level), sides = ['us', 'them'];
    if (M.over) return false;
    if (R.otType === 'nfl') {
      if (F.sudden && M.score.us !== M.score.them) { GAMEFLOW.go(F, 'final', 'sudden death'); this.otFinal({ winner: M.score.us > M.score.them ? 'us' : 'them' }); return true; }
      if (M.clock <= 0 && !M.patPending) { const r = GAMEFLOW.otClockOut(F, M.score, sides); if (r.over) this.otFinal(r); else this.otBegin(r.plan); return true; }
    }
    const side = M.otSide; if (!side || M.patPending) return false;
    const ended = M.kickoffPending ? M.kicking === side : M.poss !== side;   // it scored (and now kicks), or the other team has the ball
    if (!ended) return false;
    const r = GAMEFLOW.otPossEnd(F, M.score, sides, side);
    if (r.over) { this.otFinal(r); return true; }
    if (R.otType === 'nfl') { M.otSide = M.kickoffPending ? this.other(M.kicking) : M.poss; return true; }
    if (r.plan) { this.otBegin(r.plan); return true; }
    M.kickoffPending = false; M.otSide = r.next;
    if (F.shootout) { this.give(r.next, r.start); M.patPending = r.next; GAMEFLOW.go(F, 'try', 'shootout'); }
    else { this.give(r.next, r.start); GAMEFLOW.go(F, 'scrimmage', 'OT possession'); }
    return true;
  },
  // the try after a touchdown: kick or two, decided by the user (his team scored) or the CPU chart; played live when the
  // user's unit is on the field, otherwise run headlessly through the same engine (never a fixed success rate)
  tryStep(headless) {
    const M = this.M, F = M.flow, t = M.patPending, o = this.other(t);
    const opt = GAMEFLOW.tryOptions(F, M.score, t, o, !F.ot && M.q >= 4 && M.clock <= 0);
    if (!opt) { M.patPending = null; this.log('No try · the result is decided'); M.kickoffPending = true; M.kicking = t; GAMEFLOW.go(F, 'kickoff', 'try waived'); return 'next'; }
    GAMEFLOW.go(F, 'try', 'touchdown');
    let choice = M.tryChoice; M.tryChoice = null;
    if (!choice) {
      if (!opt.kick) choice = 'two';
      else choice = this.coachTry(t, o);   // v36: in career you're a player — the head coach makes the call, from the game situation
      if (t === 'us' && !M.simGame && !headless) this.flash(choice === 'two' ? 'COACH: GOING FOR TWO' : 'COACH: KICKING THE EXTRA POINT');
    }
    if (choice === 'kick') {
      if (t === 'us' && this.isK() && M.role === 'starter' && !M.simGame && !headless) { this.launchKick('pat'); return 'wait'; }
      this.simPAT(t); return 'next';
    }
    const userUnit = ((t === 'us' && this.isOffUser()) || (t === 'them' && this.isDefUser())) && this.onField();
    this.setupTry(t, opt.twoFrom);
    if (userUnit && !M.simGame && !headless) { this.log(this.abbr(t) + ' going for two'); this.showPresnap(); return 'wait'; }
    this.simTwo(t); return 'next';
  },
  // what each CPU sees after a snap (never before): the user's team's offence, or the user's defensive call
  learnFrom(S) {
    const M = this.M, pl = S.setup.play; if (!pl || S.result && S.result.type === 'penalty' && S.preFoul) return;
    if (M.poss === 'us') { M.tend = M.tend || CPUAI.TEND.create(); CPUAI.TEND.see(M.tend, { down: M.down, toGo: M.toGo, ballOn: M.ballOn, type: pl.type, dir: pl.type === 'run' ? Math.sign(pl.hole || 0) : null, form: pl.form, target: S.pass && S.pass.target ? S.pass.target.slot : null, deep: !!(S.pass && S.pass.T > 1.45) }); }
    else if (this.isDefUser()) { M.tendD = M.tendD || { n: 0, blitz: 0, man: 0, zone: 0 }; CPUAI.seeDef(M.tendD, S.setup.defCall); }
  },
  setupTry(t, from) { const M = this.M; M.two = { side: t, from }; M.poss = t; M.ballOn = from; M.down = 1; M.mark = 100; M.toGo = 100 - from; M.hashY = 0; M.clockRunning = false; },
  // a 2-point try nobody controls: the two AI units play it out in the engine (about 60 ms), the result is the play's result
  simTwo(t) {
    const M = this.M, off = CALLER.offense(M), def = CALLER.defense(M);
    const st = this.setupFor('scrimmage', off, def); st.userSlot = 'none'; st.userSide = 'none';
    const S = createPlay(st); S.snapAt = 0.05; const NOIN = { d: () => false, p: () => false, r: () => false };
    for (let i = 0; i < 120 * 25 && !S.over; i++) stepPlay(S, 1 / 120, NOIN);
    this.resolveTry(t, 'two', S.result || { td: false });
  },
  resolveTry(t, kind, R) {
    const M = this.M, F = M.flow, o = this.other(t), p = GAMEFLOW.tryPoints(F, kind, R);
    M.score[t] += p.off; M.score[o] += p.def;
    this.log(this.abbr(t) + (kind === 'two' ? ' 2-PT TRY ' + (p.off ? 'GOOD' : 'FAILED') : ' PAT ' + (p.off ? 'good' : 'NO GOOD')) + (p.def ? ' · ' + this.abbr(o) + ' returns it for 2' : ''));
    if (kind === 'two' && t === 'us' && p.off && R.stats && (R.stats.twoMade || R.stats.passTD || R.stats.rushTD || R.stats.recTD)) this.addStats({ twoPt: 1 });
    this.scoreEv(p.def ? o : t, kind === 'two' ? (p.off ? 'two_good' : p.def ? 'def_two' : 'two_fail') : (p.off ? 'xp_good' : 'xp_miss'), p.off || p.def);
    M.patPending = null; M.two = null; M.kickoffPending = true; M.kicking = t; GAMEFLOW.go(F, 'kickoff', 'try over');
  },
  // the head coach's try decision (both teams): the shared chart (score margin, quarter, clock, OT rules) read through
  // this game — the kicker's accuracy and the weather, and a coach who is more aggressive when he's the underdog or late
  coachTry(t, o) {
    const M = this.M, W = M.weather || {}, wx = W.type === 'snow' ? 0.06 : W.type === 'rain' ? 0.03 : 0, wind = Math.min(0.06, Math.max(0, ((W.wind || 0) - 12) * 0.004));
    const kickPct = (t === 'us' && this.isK() ? 0.8 + 0.18 * U.nr(this.C.player.ratings.KAC) : M.level === 'hs' ? 0.86 : M.level === 'college' ? 0.95 : 0.955) - wx - wind;
    const myR = t === 'us' ? (M.ourR || 0) : (M.oppR || 0), theirR = t === 'us' ? (M.oppR || 0) : (M.ourR || 0);
    const aggressive = (myR && theirR && theirR - myR >= 6) || (M.q >= 4 && M.clock <= 120);
    return GAMEFLOW.cpuTry(M.flow, { diff: M.score[t] - M.score[o], q: M.q, clock: M.clock, kickPct, aggressive });
  },

  // ---------- game-long stamina: what you burn sprinting stays burned; only sideline time and breaks give some back ----------
  stam() { const M = this.M; if (M.stam == null) M.stam = this.userBlock().stamina; return M.stam; },
  restStamina(onField) { const M = this.M; this.stam(); M.stam = U.clamp(M.stam + (onField ? -0.006 : 0.008), 0.05, 1); },
  // college depth chart: backups only see rotation snaps and garbage time
  onField() {
    const M = this.M; if (M.role === 'starter') return true;
    if (M.role === 'redshirt-out' || M.role === 'out') return false;
    const margin = Math.abs(M.score.us - M.score.them);
    if (M.q >= 4 && margin >= 17) return true;
    if (M.q >= 3 && margin >= 24) return true;
    const rot = { QB: 0.03, HB: 0.25, WR: 0.22, DE: 0.25, LB: 0.18, CB: 0.15, K: 0 }[this.pos()] || 0.1;
    return U.chance(rot);
  },
  // ---------- STADIUM PULSE: home-crowd intensity (0-100). Hurts the road team, helps the home team ----------
  pulse() {
    const M = this.M; let v = M.level === 'nfl' ? 40 + M.homeP * 2 : M.level === 'college' ? 18 + M.homeP * 4 : 14;
    if (M.rival) v += 22; if (M.po) v += 16; if (M.gameday) v += 18;
    const margin = Math.abs(M.score.us - M.score.them);
    if (M.q >= 4 && margin <= 8) v += M.clock <= 60 ? 34 : M.clock <= 300 ? 18 : 8;
    if (M.down >= 3) v += 8;
    v += (M.mom || 0);
    const homeTeam = M.home ? 'us' : 'them', homeMargin = M.score[homeTeam] - M.score[this.other(homeTeam)];
    if (homeMargin < -21) v -= 25; else if (homeMargin > 24) v -= 10; // blowouts quiet the building
    return Math.round(U.clamp(v, 0, 100));
  },
  pulseLabel(v) { return v >= 80 ? 'DEAFENING' : v >= 60 ? 'ROCKING' : v >= 40 ? 'LOUD' : v >= 20 ? 'BUZZING' : 'QUIET'; },
  bumpMomentum(teamScored) { const M = this.M, home = M.home ? 'us' : 'them'; M.mom = U.clamp((M.mom || 0) + (teamScored === home ? 14 : -10), -20, 25); },
  isMoment() {
    const M = this.M;
    if (M.two || (M.flow && M.flow.ot)) return true;   // every overtime snap and every 2-point try is played
    const crit = M.down >= 3 || M.ballOn >= 80 || (M.q >= 4 && Math.abs(M.score.us - M.score.them) <= 8);
    let p = crit ? 0.62 : 0.3; if (M.moments >= 12) p = 0.06; if (M.moments < 3 && M.q >= 2) p += 0.2;
    return U.chance(p);
  },

  // ---------- clock / quarters ----------
  tick(sec) {
    const M = this.M;
    // NFL two-minute warning: the clock stops at 2:00 of each half, whatever was running it down
    if (M.level === 'nfl' && (M.q === 2 || M.q === 4) && M.clock > 120 && M.clock - sec <= 120 && !(M.warned = M.warned || {})[M.q]) { M.warned[M.q] = true; M.clock = 120; M.clockRunning = false; this.log('— TWO-MINUTE WARNING —'); return; }
    M.clock = Math.max(0, M.clock - sec);
  },
  // between-snaps clock with the clock running: Chew Clock walks it down to :12 on the play clock (28 s), NO-HUDDLE ~7 s,
  // the normal (accelerated) huddle 14 s. The AI chews when it leads late and hurries when it trails late.
  huddleBurn() {
    const M = this.M, late = M.q >= 4 && M.clock <= 300, lead = M.score[M.poss] - M.score[this.other(M.poss)];
    if (M.poss === 'us' && this.isOffUser()) return M.hurry ? 7 : M.chew ? 28 : 14;
    const t = CPUAI.tempo({ q: M.q, clock: M.clock, diff: lead, ballOn: M.ballOn });   // v34 shared CPU clock management
    return t === 'hurry' ? 7 : t === 'chew' ? 28 : 14;
  },
  spike() {
    const M = this.M; if (M.clockRunning) this.tick(2);
    const R = { type: 'inc', yards: 0, time: 0, sim: true, stats: this.pos() === 'QB' ? { passAtt: 1 } : {}, desc: 'QB SPIKES IT · CLOCK STOPPED' };
    this.log(M.usAbbr + ' spike at ' + U.clock(Math.ceil(M.clock))); this.applyResult(R); M.clockRunning = false; this.afterPlay();
  },
  endQuarter() {
    const M = this.M; M.q++;
    if (M.q === 3) { if (!M.simGame && typeof BOOTH !== 'undefined') { AUDIO.play({ t: 'whistle' }); BOOTH.endQuarter(2); } M.clock = M.qlen; M.kickoffPending = true; M.kicking = M.openRecv; this.log('— HALFTIME —'); M.down = 1; M.stam = U.clamp(this.stam() + 0.3, 0, 1); M.to = { us: 3, them: 3 }; M.clockRunning = false; return; }
    if (M.q === 5) {   // v34: end of regulation → final, or a real overtime played snap by snap (GAMEFLOW rules per level)
      GAMEFLOW.adopt(M, M.level);
      const plan = GAMEFLOW.endOfRegulation(M.flow, M.score, ['us', 'them'], U.chance(0.5) ? 'us' : 'them');
      if (plan.final) { M.over = true; return; }
      this.otBegin(plan); return;
    }
    M.clock = M.qlen; M.stam = U.clamp(this.stam() + 0.05, 0, 1); this.log('— END OF ' + U.ord(M.q - 1).toUpperCase() + ' QUARTER —');
    if (!M.simGame && typeof BOOTH !== 'undefined') { AUDIO.play({ t: 'whistle' }); AUDIO.react(0.3, 'home'); BOOTH.endQuarter(M.q - 1); }
  },
  gameGradeSoFar() { const g = this.M.grades; return g.length ? g.reduce((a, b) => a + b, 0) / g.length : 60; },

  // ---------- possession helpers ----------
  give(team, ballOn) {
    const M = this.M; M.driveRuns = 0; M.poss = team; M.ballOn = U.clamp(Math.round(ballOn), 1, 99); M.down = 1; M.toGo = Math.min(10, 100 - M.ballOn); M.mark = M.ballOn + M.toGo; M.simDrive = false; M.hashY = 0;
  },
  scoreTD(team, ev) { const M = this.M; M.score[team] += 6; M.patPending = team; this.log(this.abbr(team) + ' TOUCHDOWN'); M.simDrive = false; this.scoreEv(team, ev || 'td', 6); },
  // v35 scoring summary for the postgame screen: one entry per scoring event, classified by SCOREEV
  scoreEv(team, ev, pts) { const M = this.M; (M.scoring = M.scoring || []).push({ q: M.q, clock: Math.round(M.clock || 0), team, ev, pts }); },
  fourthDown() {   // v34: situational (CPUAI) — field position, distance, score, clock, kicker range, OT format
    const M = this.M, lvlRange = { nfl: 54, college: 47, hs: 38 }[M.level] || 44;
    const kR = M.poss === 'us' && this.isK() ? 28 + 26 * U.nr(this.C.player.ratings.KPW) : lvlRange;
    const aggr = M.poss === 'them' ? 0.35 + 0.15 * (['Freshman', 'Varsity', 'All-American', 'Heisman'].indexOf(this.C.settings.difficulty) + 1) : 0.5;
    return CPUAI.fourthDown({ level: M.level, ballOn: M.ballOn, toGo: M.toGo, q: M.q, clock: M.clock, diff: M.score[M.poss] - M.score[this.other(M.poss)], kickRange: kR, flow: M.flow, aggr });
  },
  simPAT(team) {
    const M = this.M; const p = team === 'us' && this.isK() ? 0.8 + 0.18 * U.nr(this.C.player.ratings.KAC) : 0.92;
    const good = U.chance(p); if (good) M.score[team] += 1; this.scoreEv(team, good ? 'xp_good' : 'xp_miss', good ? 1 : 0);
    if (team === 'us' && this.isK()) this.addStats({ xpAtt: 1, xpMade: good ? 1 : 0 });
    this.log(this.abbr(team) + ' PAT ' + (good ? 'good' : 'NO GOOD'));
    M.patPending = null; M.kickoffPending = true; M.kicking = team; if (M.flow) GAMEFLOW.go(M.flow, 'kickoff', 'PAT');
  },
  simKickoff(kick) {
    const M = this.M; const recv = this.other(kick), adj = M.koAdj && M.koAdj.team === kick ? M.koAdj.yds : 0; M.koAdj = null;
    if (adj) { const tbP = adj > 0 ? 0.65 : 0.08; M.kickoffPending = false; const st = U.chance(tbP) ? M.tb : U.clamp(U.randi(18, 40) - adj, 1, 60); this.give(recv, st); this.tick(6); this.log('Kickoff from the ' + (M.kickFrom + adj) + ' (15-yard enforcement) · ' + this.abbr(recv) + ' ball at own ' + M.ballOn); return; }
    if (kick === 'us' && this.isK()) { const tb = U.chance(0.15 + 0.5 * U.nr(this.C.player.ratings.KPW)); M.kickoffPending = false; this.give(recv, tb ? M.tb : U.randi(18, 34)); this.log('Kickoff · ' + (tb ? 'touchback' : 'returned to the ' + M.ballOn)); this.tick(6); return; }
    M.kickoffPending = false;
    if (U.chance(0.015)) { this.give(recv, 50); this.scoreTD(recv); this.log(this.abbr(recv) + ' KICK RETURN TD'); return; }
    this.give(recv, U.chance(0.25) ? M.tb : U.randi(18, 40)); this.tick(6);
    this.log(this.abbr(recv) + ' ball at own ' + M.ballOn);
  },
  simFG(team) {
    const M = this.M, dist = 100 - M.ballOn + 17;
    const user = team === 'us' && this.isK(), R = this.C.player.ratings;
    const base = user ? 0.55 + 0.4 * U.nr(R.KAC) : 0.8;
    const p = U.clamp(base + 0.25 - (dist - 20) * (user ? 0.03 - 0.012 * U.nr(R.KPW) : 0.022), 0.05, 0.98);
    const good = U.chance(p);
    if (user) this.addStats({ fgAtt: 1, fgMade: good ? 1 : 0, fgLong: good ? dist : 0 });
    this.tick(5);
    if (good) { M.score[team] += 3; this.scoreEv(team, 'fg_good', 3); this.log(this.abbr(team) + ' ' + dist + '-yd FG GOOD'); M.kickoffPending = true; M.kicking = team; M.down = 1; }
    else { this.log(this.abbr(team) + ' ' + dist + '-yd FG no good'); this.give(this.other(team), Math.max(20, 107 - M.ballOn)); }
  },
  simPunt() {
    const M = this.M;
    if (M.toGo <= 4 && M.ballOn >= 30 && M.ballOn <= 60 && U.chance(0.012)) {   // the rare fake (NFL: ~1 in 80 punting situations)
      const ok = U.chance(0.5); this.tick(6);
      if (ok) { const gain = M.toGo + U.randi(0, 9); this.log(this.abbr(M.poss) + ' FAKE PUNT! converted · ' + gain + ' yds'); const t = M.poss; this.give(t, M.ballOn + gain); M.poss = t; return; }
      this.log(this.abbr(M.poss) + ' FAKE PUNT stopped · turnover on downs'); this.give(this.other(M.poss), 100 - M.ballOn); return;
    }
    const net = U.randi(28, 42), land = M.ballOn + net;
    this.tick(8); this.log(this.abbr(M.poss) + ' punt · net ' + net);
    this.give(this.other(M.poss), land >= 100 ? 20 : 100 - land);
  },

  // ---------- statistical snap (sim) ----------
  simSnap(userUnit) {
    const M = this.M, us = M.poss === 'us';
    // v34 end of game: a team that can kneel out the clock does (victory formation), using the shared kneel math
    if (M.q >= 4 && !M.flow.ot && M.score[M.poss] > M.score[this.other(M.poss)] && !this.untimed()) {
      const k = GAMEFLOW.kneelOut(M.level, M.clock, M.down, (M.to || {})[this.other(M.poss)] || 0, M.clockRunning);
      if (k.ok) { const pc = GAMEFLOW.rules(M.level).playClock; const t = (M.clockRunning ? pc - 1 : 0) + 2; return { type: 'tackle', yards: -1, endX: M.ballOn - 1, time: t, sim: true, stats: {}, desc: 'QB kneels · victory formation', kneel: true }; }
    }
    const off = us ? M.ourR : M.oppR, def = us ? M.oppR : M.ourR, edge = (off - def) / 10;
    const pos = this.pos(), R = this.C.player.ratings, nrr = U.nr;
    let pass = U.chance(0.5);
    if (userUnit && pos === 'HB') pass = U.chance(0.4);
    if (userUnit && pos === 'WR') pass = U.chance(0.6);
    const r = { yards: 0, type: 'tackle', time: 30, stats: {}, sim: true };
    let comp = false, inc = false, sack = false, int = false, fum = false;
    if (pass) {
      const x = Math.random();
      let pSack = 0.06 - edge * 0.01, pInt = 0.03 - edge * 0.008, pComp = 0.58 + edge * 0.05;
      if (userUnit && pos === 'QB') { pComp += (nrr(R.SAC) + nrr(R.MAC) - 1) * 0.12; pInt -= (nrr(R.TUP) - 0.5) * 0.02; }
      if (userUnit && pos === 'DE') pSack += 0.03 * nrr(R.FMV + R.PMV - 60);
      if (userUnit && (pos === 'CB' || pos === 'LB')) { pComp -= 0.03 * nrr(R.MCV); pInt += 0.006; }
      const Wm = WEATHER.mods(M.weather); pComp -= Wm.catchPen * 1.3; pInt += Wm.err * 0.01;
      if (x < pSack) { sack = true; r.yards = -U.randi(3, 9); r.type = 'sack'; }
      else if (x < pSack + pInt) { int = true; r.turnover = true; r.yards = U.randi(5, 25); r.type = 'int'; }
      else if (x < pSack + pInt + pComp) { comp = true; r.yards = Math.round(4 + Math.abs(U.gauss()) * 7 + (U.chance(0.07 + edge * 0.02) ? U.randi(15, 50) : 0)); }
      else { inc = true; r.type = 'inc'; r.time = 9; }
    } else {
      let mu = 3.6 + edge * 1.2; if (userUnit && pos === 'HB') mu += (nrr(R.BCV) + nrr(R.BTK) - 1) * 2;
      if (userUnit && (pos === 'DE' || pos === 'LB')) mu -= 0.6 * nrr(R.TAK);
      r.yards = Math.round(mu + U.gauss() * 3.4 + (U.chance(0.05) ? U.randi(10, 45) : 0));
      if (U.chance(0.012 * WEATHER.mods(M.weather).fum)) { fum = true; r.turnover = true; r.type = 'fumble'; }
    }
    let endX = M.ballOn + (int ? r.yards : r.yards);
    if (int) { r.endX = M.ballOn + r.yards; }
    else {
      if (endX >= 100) { r.td = true; r.yards = 100 - M.ballOn; endX = 100; }
      if (endX <= 0 && !r.turnover) { r.safety = true; endX = 0; }
      r.endX = endX;
    }
    // ----- user credit -----
    const gv = userUnit ? CAREER.paceGov(this.C).f || 0 : 0;   // record pace: the sim schemes against you too
    const st = r.stats, sh = (typeof DEPTH !== 'undefined' ? DEPTH.share(this.C) : 1) / (1 + 0.5 * gv) * (M.role && M.role !== 'starter' ? 0.8 : 1); // WR3 sees fewer targets than WR1
    if (userUnit) {
      if (pos === 'QB') {
        if (pass) { if (sack) st.sacked = 1; else { st.passAtt = 1; if (comp) { st.comp = 1; st.passYds = r.yards; if (r.td) st.passTD = 1; } if (int) st.int = 1; } }
        else if (U.chance(0.15)) { st.rushAtt = 1; st.rushYds = r.yards; if (r.td) st.rushTD = 1; }
      } else if (pos === 'HB') {
        if (!pass && U.chance(0.68 * sh)) { st.rushAtt = 1; st.rushYds = r.yards; if (r.td) st.rushTD = 1; if (fum) st.fumbles = 1; }
        if (pass && (comp || inc) && U.chance(0.13 * sh)) { st.targets = 1; if (comp) { st.rec = 1; st.recYds = r.yards; if (r.td) st.recTD = 1; } }
      } else if (pos === 'WR') {
        if (pass && (comp || inc || int) && U.chance(0.3 * sh)) { st.targets = 1; if (comp) { st.rec = 1; st.recYds = r.yards; if (r.td) st.recTD = 1; } }
      } else if (pos === 'OL') {
        const R2 = this.C.player.ratings; st.snaps = 1;
        if (sack && U.chance(0.22 * (1.25 - nrr(R2.PBK)))) st.sacksAllowed = 1;
        else if (pass && U.chance(0.05 * (1.2 - nrr(R2.PBK)))) st.pressAllowed = 1;
        if (!pass && r.yards >= 4 && U.chance(0.08 + 0.16 * nrr(R2.RBK))) st.pancakes = 1;
        if (!sack && U.chance(0.1 + 0.1 * nrr(R2.PBK + R2.RBK - 60))) st.keyBlocks = 1;
      } else if (pos === 'DE') {
        const R2 = this.C.player.ratings, rush = nrr(Math.max(R2.PMV || 50, R2.FMV || 50));   // an elite edge gets ~30% of his team's sacks
        if (sack && U.chance((0.12 + 0.2 * rush) * sh)) { st.sacks = 1; st.tackles = 1; }
        else if (!inc && !int && !r.td && U.chance(0.1)) { st.tackles = 1; if (r.yards < 0) st.tfl = 1; }
      } else if (pos === 'LB') {
        if (int && U.chance(0.18)) st.ints = 1;
        else if (inc && U.chance(0.1)) st.pd = 1;
        else if (!inc && !int && !r.td && U.chance(0.18 * sh)) { st.tackles = 1; if (r.yards < 0) st.tfl = 1; if (sack && U.chance(0.3)) st.sacks = 1; }
      } else if (pos === 'CB') {
        if (int && U.chance(0.35)) st.ints = 1;
        else if (inc && U.chance(0.12)) st.pd = 1;
        else if (!inc && !int && !r.td && U.chance(0.08)) st.tackles = 1;
      }
    }
    r.box = { pass: pass && !sack || sack, comp, sack, int, td: !!r.td, yds: r.yards, fum: fum && !!r.turnover };
    // fouls on a simulated snap: same catalog, rates and enforcement as live plays (the coach decides accept/decline)
    if (typeof PEN !== 'undefined' && !r.safety) {
      const us = M.poss === 'us', disc = { O: PEN.teamDisc(us ? M.usAbbr : M.oppAbbr), D: PEN.teamDisc(us ? M.oppAbbr : M.usAbbr) };
      const F = PEN.simFouls({ level: M.level, los: M.ballOn, pass, yards: r.yards, disc, live: 1.15 });
      if (F.length) {
        const ctx = { los: M.ballOn, down: M.down, mark: M.mark, level: M.level, pass, comp, offAbbr: us ? M.usAbbr : M.oppAbbr, defAbbr: us ? M.oppAbbr : M.usAbbr };
        r.desc = r.td ? 'TOUCHDOWN' : int ? 'INTERCEPTION' : fum ? 'FUMBLE' : inc ? 'incomplete' : sack ? 'sack, loss of ' + Math.abs(r.yards) : (r.yards >= 0 ? 'gain of ' : 'loss of ') + Math.abs(r.yards);
        if (r.turnover && !int) r.endX = M.ballOn + r.yards;
        const adj = PEN.adjudicate(ctx, r, F); PEN.finalize(r, ctx, adj);
        if (r.type === 'penalty') r.time = F.some((f) => PEN.CAT[f.id].ph === 'pre') ? 3 : 8;
      }
    }
    return r;
  },

  // ---------- penalties: apply the rule book's enforcement (see penalties.js) ----------
  applyEnf(e, opp) {
    const M = this.M;
    if (e.safety) return;
    if (e.possChange) { this.log('Turnover on downs'); this.give(opp, 100 - Math.round(e.ballOn)); return; }
    M.ballOn = U.clamp(Math.round(e.ballOn), 1, 99);
    if (e.firstDown) { M.down = 1; M.toGo = Math.min(10, 100 - M.ballOn); M.mark = M.ballOn + M.toGo; }
    else { M.down = U.clamp(e.down, 1, 4); M.toGo = Math.max(1, M.mark - M.ballOn); }
  },
  // a foul carried to the next kickoff: kicking team (the scorer) moves up 15 if the other team fouled, back 15 if it fouled
  koPen(scorer, kp) { const M = this.M; const scorerSide = kp.scorer || 'O', yds = kp.yds || 15; M.koAdj = { team: scorer, yds: kp.against === scorerSide ? -yds : yds }; },
  penTally(R) {
    const M = this.M; if (!R.pen) return; M.penBox = M.penBox || { us: { n: 0, y: 0 }, them: { n: 0, y: 0 } };
    const offTeam = M.poss, defTeam = this.other(M.poss), acc = R.type === 'penalty' || R.type === 'safety';
    for (const f of R.pen.fouls) { if (!(f.post || (acc && R.penalty === f.name))) continue; const t = f.by === 'O' ? offTeam : defTeam; M.penBox[t].n++; M.penBox[t].y += Math.abs(f.post ? 15 : R.penYds || 0); }
  },
  // the referee's announcement; the user's team decides when the rules give a choice
  penaltyCall(R, done) {
    const M = this.M; if (!R.pen || M.simGame || typeof PEN === 'undefined') return done(R);
    const userTeamSide = M.poss === 'us' ? 'O' : 'D', mine = R.pen.chooser === userTeamSide;
    const ctx = R.penCtx;
    PEN.show(R, mine, (k) => {
      if (k == null || k === R.pen.pick || !R.penRaw) return done(R);
      const N = PEN.finalize(JSON.parse(JSON.stringify(R.penRaw)), ctx, R.penAdj, k); N.penRaw = R.penRaw; N.penAdj = R.penAdj; N.penCtx = ctx; N.pen.user = true;
      Object.assign(N, { time: R.time, endY: R.endY, grade: R.type === 'penalty' && N.type !== 'penalty' ? R.penRaw.grade : N.grade });
      this.log('Decision: ' + N.pen.options[k].label);
      done(N);
    }, { offAbbr: ctx.offAbbr, defAbbr: ctx.defAbbr });
  },

  // contact with the kicker on a field goal / try: the kicking team may keep the kick or take the yards
  kickFoulCall(R, done) {
    const M = this.M, S = this.S, f = (R.kickFouls || []).find((x) => x.by === 'D');
    if (!f || typeof PEN === 'undefined') return done();
    const ctx = { los: M.ballOn, down: M.down, mark: M.mark, level: M.level, offAbbr: M.usAbbr, defAbbr: M.oppAbbr }, nm = PEN.name(f.id, M.level);
    let keepLbl, keepV, accLbl, accV, acc = null;
    if (S.kind === 'pat') {
      keepLbl = R.good ? 'Keep the point' + (f.id === 'rtk' ? ' · 15 yards on the kickoff' : '') : 'Keep the miss'; keepV = R.good ? 1 : 0;
      accLbl = 'Accept · re-kick the try from half the distance closer'; accV = 0.985;
    } else {
      acc = PEN.enforce({ id: f.id, by: 'D' }, ctx, null);
      keepLbl = R.good ? 'Keep the ' + R.dist + '-yard field goal' : 'Decline · opponent takes over after the miss'; keepV = R.good ? 3 - 0.85 : -PEN.ep1(100 - Math.max(20, 107 - M.ballOn) + 0);
      accLbl = 'Accept ' + nm + ' · ' + PEN.stText(acc, ctx); accV = PEN.value(acc, ctx);
    }
    const ai = accV > keepV ? 0 : 1;
    R.pen = { fouls: [{ id: f.id, by: 'D', num: f.num, name: nm, team: M.oppAbbr }], chooser: 'O', forced: false, before: S.kind === 'pat' ? 'Try' : PEN.ddText(M.down, M.mark - M.ballOn, M.ballOn) + ' at ' + PEN.spotName(M.ballOn), after: '', options: [{ key: 'accept', label: accLbl, after: accLbl }, { key: 'decline', label: keepLbl, after: keepLbl }], pick: ai, ai, enfSpot: 'previous spot' };
    const go = (k) => {
      k = k == null ? ai : k;
      if (k === 0) { if (S.kind === 'pat') { R.good = U.chance(0.985); R.desc += ' · ' + nm + ' accepted, re-kick ' + (R.good ? 'GOOD' : 'NO GOOD'); } else { R.kickAccepted = acc; R.desc += ' · ' + nm + ' accepted'; } }
      else { R.desc += ' · ' + nm + ' declined'; if (S.kind === 'pat' && R.good && f.id === 'rtk') M.koAdj = { team: 'us', yds: 15 }; }
      this.log('🚩 ' + nm + ' #' + f.num + ' · ' + (k === 0 ? 'accepted' : 'declined')); done();
    };
    if (M.simGame) return go(null);
    PEN.show(R, true, go, { offAbbr: M.usAbbr, defAbbr: M.oppAbbr });
  },

  // ---------- apply any result (engine or sim) ----------
  applyResult(R) {
    const M = this.M, team = M.poss, opp = this.other(team);
    if (M.flow) { if (R.id != null && !GAMEFLOW.applyOnce(M.flow, R.id)) return; GAMEFLOW.deadBall(M.flow); }   // v34: a result applies once; a new dead ball
    if (M.poss && (R.kind === 'scrimmage' || R.kind === 'fg')) M.gmom = MOMENTUM.update(M.gmom, R, { toGo: M.toGo, down: M.down, redZone: M.ballOn >= 80, late: M.q >= 4 && Math.abs(M.score.us - M.score.them) <= 8 }, team === 'us');   // hidden gameplay momentum (v33)
    M.mom = (M.mom || 0) * 0.85;
    if (R.td || R.turnover) this.bumpMomentum(R.td ? team : opp); if (R.defTD) this.bumpMomentum(opp);
    if (R.stats) this.addStats(R.stats);
    if (R.box) (M.box = M.box || []).push(Object.assign({ o: M.poss === 'us', u: R.stats ? Object.assign({}, R.stats) : {}, fd: !R.turnover && R.type !== 'penalty' && !R.safety && (!!R.td || (R.yards || 0) >= (M.toGo || 99)) }, R.box));   // v37: first downs (to-go before the play)
    if (R.sim) M.clockRunning = !this.untimed() && !(R.type === 'inc' || R.turnover || R.td || R.safety);
    if (R.grade != null && !R.sim) M.grades.push(R.grade);
    const before = M.ballOn;
    if (!this.untimed()) this.tick(R.time ?? 30);
    if (R.type === 'penalty' && R.enf) { M.penalties = (M.penalties || 0) + 1; this.log(R.desc || 'Penalty'); this.penTally(R); this.applyEnf(R.enf, opp); return; }
    if (R.penalty && !R.enf && R.type === 'penalty') {
      let py = R.penYds == null ? 5 : R.penYds;
      if (py > 0 && M.ballOn + py >= 100) py = Math.floor((100 - M.ballOn) / 2); // half the distance to the goal
      if (py < 0 && M.ballOn + py <= 0) py = -Math.floor(M.ballOn / 2);
      M.ballOn = U.clamp(M.ballOn + py, 1, 99);
      if (R.autoFirst || M.ballOn >= M.mark) { M.down = 1; M.toGo = Math.min(10, 100 - M.ballOn); M.mark = M.ballOn + M.toGo; }
      else { M.toGo = M.mark - M.ballOn; if (R.lossOfDown) { M.down++; if (M.down > 4) { this.log('Turnover on downs'); this.give(opp, 100 - M.ballOn); return; } } }
      this.log(R.desc || 'Penalty'); M.penalties = (M.penalties || 0) + 1; return;
    }
    if (R.pen) this.penTally(R);
    if (M.flow && M.flow.ot && GAMEFLOW.rules(M.level).otType !== 'nfl' && (R.defTD || R.safety)) {
      if (GAMEFLOW.otDefScore(M.flow, R.defTD ? 'defTD' : 'safety')) { M.score[opp] += R.defTD ? 6 : 2; this.scoreEv(opp, R.defTD ? 'def_td' : 'safety', R.defTD ? 6 : 2); this.log((R.defTD ? 'DEFENSIVE TOUCHDOWN' : 'SAFETY') + ' · ' + this.abbr(opp) + ' wins it in overtime'); GAMEFLOW.go(M.flow, 'final', 'OT defensive score'); this.otFinal({ winner: opp }); return; }
      R = Object.assign({}, R, { defTD: false, turnover: true, endX: 50 });   // HS: the ball is dead on the change of possession
    }
    if (M.flow && M.flow.ot && GAMEFLOW.rules(M.level).otType === 'nfl' && R.safety) { M.score[opp] += 2; this.scoreEv(opp, 'safety', 2); this.log('SAFETY · ' + this.abbr(opp) + ' +2'); const r = GAMEFLOW.otScore(M.flow, M.score, ['us', 'them'], opp, 'safety', !Object.keys(M.flow.otHad).length); if (r.over) { this.otFinal(r); return; } M.kickoffPending = true; M.kicking = team; M.down = 1; return; }
    if (R.td) { M.ballOn = 100; if (R.kickPen) this.koPen(team, R.kickPen); this.scoreTD(team); return; }
    if (R.defTD) { if (R.kickPen) this.koPen(opp, R.kickPen); this.scoreTD(opp, 'def_td'); return; }
    if (R.safety) { M.score[opp] += 2; this.scoreEv(opp, 'safety', 2); this.log('SAFETY · ' + this.abbr(opp) + ' +2'); M.kickoffPending = true; M.kicking = team; M.down = 1; return; }
    if (R.turnover) {
      const nb = R.touchback ? 20 : 100 - Math.round(R.endX);
      this.log(this.abbr(team) + ' ' + (R.type === 'int' || R.desc === 'INTERCEPTION' ? 'INTERCEPTED' : 'TURNOVER') + ' → ' + this.abbr(opp) + ' ball');
      this.give(opp, nb);
      if (R.postAfterTurn) { const p = R.postAfterTurn, b0 = M.ballOn; M.ballOn = p.by === 'D' ? Math.max(1, Math.round(b0 - Math.min(p.yds, b0 / 2))) : Math.min(99, Math.round(b0 + Math.min(p.yds, (100 - b0) / 2))); M.toGo = Math.min(10, 100 - M.ballOn); M.mark = M.ballOn + M.toGo; }
      return;
    }
    M.ballOn = U.clamp(Math.round(R.endX), 1, 99);
    const gained = M.ballOn - before;
    if (R.desc) this.log(this.abbr(team) + ' · ' + R.desc.toLowerCase());
    else this.log(this.abbr(team) + ' · ' + (R.type === 'inc' ? 'incomplete' : R.type === 'sack' ? 'sack, ' + gained : (gained >= 0 ? '+' : '') + gained + ' yds'));
    if (M.ballOn >= M.mark) { M.down = 1; M.toGo = Math.min(10, 100 - M.ballOn); M.mark = M.ballOn + M.toGo; }
    else { M.down++; M.toGo = M.mark - M.ballOn; if (M.down > 4) { this.log('Turnover on downs'); this.give(opp, 100 - M.ballOn); } }
    if (R.enf && R.enf.post) this.applyEnf(R.enf, opp); // dead-ball foul after the play, from the succeeding spot
    if (R.endY != null) M.hashY = U.clamp(R.endY, -PHY.HASH, PHY.HASH);
  },
  addStats(s) { const t = this.M.stats; for (const k in s) { if (/Lng$|fgLong/.test(k)) t[k] = Math.max(t[k] || 0, s[k]); else t[k] = (t[k] || 0) + s[k]; } },

  // ---------- presnap UI ----------
  coachCall() {
    const pos = this.pos(), M = this.M;
    if (pos === 'HB') return CALLER.offense(M, (p) => (p.type === 'run' && p.carrier === 'RB') || (p.type === 'pass' && p.routes.RB && p.routes.RB !== 'block') || U.chance(0.15));
    if (pos === 'WR') return CALLER.offense(M, (p) => (p.type === 'pass' && p.routes.X && p.routes.X !== 'block') || U.chance(0.3));
    return CALLER.offense(M, null, CPUAI.offBias(M.tendD, CPUAI.learnOf(this.C.settings.difficulty))); // AI offense (user on defense) — v34: reads the user's defensive habits
  },
  situation() {
    const M = this.M;
    const spot = M.ballOn === 50 ? '50' : M.ballOn < 50 ? this.abbr(M.poss) + ' ' + M.ballOn : this.abbr(this.other(M.poss)) + ' ' + (100 - M.ballOn);
    const dd = M.two ? '2-POINT TRY' : U.ord(M.down).toUpperCase() + ' & ' + (M.mark >= 100 ? 'GOAL' : M.toGo);
    return { dd, spot };
  },
  showPresnap() {
    const M = this.M, pos = this.pos(), el = document.getElementById('presnap');
    this.renderBug(); this.saveMid();
    const { dd, spot } = this.situation();
    let cards = '', title, sub, tabs = '';
    this._call = null; this._def = null; this._press = false; this._uslot = null;
    if (pos === 'CB') this._uslot = U.chance(0.5) ? 'CB1' : 'CB2';
    if (pos === 'DE') this._uslot = U.chance(0.5) ? 'DE1' : 'DE2';
    if (pos === 'OL') this._uslot = this.C.player.olSlot || 'LT';
    if (pos === 'QB') {
      title = 'CALL YOUR PLAY'; sub = '';
      this._rec = CALLER.recommend(M, 10).filter((p) => !PLAYLOCK.reason(M, p)).slice(0, 4).map((p) => p.id);
      this._tab = this._tab || 'rec';
      tabs = `<div class="ps-tabs">${[['rec', 'RECOMMENDED'], ['run', 'RUN'], ['pass', 'PASS'], ['pa', 'PLAY ACTION / RPO'], ['screen', 'SCREENS']].map(([k, n]) => `<button class="${this._tab === k ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('')}<button class="flipb ${this._flip ? 'on' : ''}" data-flip="1">⇄ FLIP</button></div>`;
      cards = this.qbCards();
    } else if (this.isOffUser()) {
      let c = this.coachCall();
      if (pos === 'WR') { // line up all over the formation, not just split end left
        const opts = ['X', 'Z', 'SL'].filter((s) => c.routes[s] && (c.type === 'run' || c.routes[s] !== 'block'));
        const w = { X: 0.4, Z: 0.4, SL: 0.25 }; let r = Math.random() * opts.reduce((a, s) => a + w[s], 0);
        this._uslot = opts.find((s) => (r -= w[s]) <= 0) || 'X';
        if (U.chance(0.35)) c = PLAYLOCK.flipped(c);
      }
      this._call = c;
      const mine = c.routes[this._uslot || USER_SLOT[pos]];
      title = "COACH'S CALL"; sub = (FORMATIONS[c.form] || {}).name + ' · ' + (c.type === 'run' ? (pos === 'HB' ? (c.carrier === 'RB' ? 'Your carry — ' + c.desc : 'Fake/lead block') : 'Block your man') : (mine && mine !== 'block' ? 'Your route: ' + mine.toUpperCase() : 'Stay in and block'));
      cards = `<button class="pcard big art" data-go="1"><svg class="rsvg" viewBox="0 0 120 64" data-pid="${c.id}">${this.routeArt(c, 0, false)}</svg><b class="pname">${c.name}</b><span>${c.tag} · ${U.esc(c.desc || '')}</span></button>`;
    } else {
      const ai = this.coachCall(); this._aiPlay = ai; const F = FORMATIONS[ai.form] || {};
      title = 'DEFENSIVE CALL'; sub = `Offense shows ${F.name} (${F.pers} personnel)`;
      const sug = CALLER.defense(M); this._sug = sug;
      const st = this._dst = { form: CALLER.defForm(M, sug, ai), cat: (DEF_CALLS.find((d) => d.id === sug) || {}).cat || 'zone', adj: (this._dst && this._dst.adj) || {} };
      this._dmk = (call, form, adj) => Object.assign(this.setupFor('scrimmage', ai, call), { defForm: form, adj, userSlot: 'NONE', noPen: true });
      sub += ' · ' + DEF_FORMS[st.form].name;
      tabs = DEFART.controls(st, '');
      cards = this.defCardsHTML();
    }
    el.innerHTML = `<div class="ps-top"><div><div class="ps-dd">${dd}</div><div class="ps-spot">${spot} · ${U.ord(Math.min(M.q, 4))} ${U.clock(Math.ceil(M.clock))} · ${WEATHER.label(M.weather)}</div></div>
      <div class="ps-title"><b>${title}</b><span>${U.esc(sub)}</span>${this.pulseChip()}</div></div>
      ${tabs}<div class="ps-grid" id="psGrid">${cards}</div>
      <div class="ps-log">${M.log.slice(-4).map((l) => '<div>' + U.esc(l) + '</div>').join('')}</div>
      <div class="ps-actions">${M.clockRunning && (M.to ? M.to.us : 3) > 0 ? `<button data-act="to">TIMEOUT (${M.to ? M.to.us : 3})</button>` : ''}${this.isOffUser() && M.poss === 'us' ? `${M.clockRunning && M.down < 4 ? '<button data-act="spike">⏱ SPIKE</button>' : ''}<button data-act="chew" class="${M.chew ? 'on' : ''}">CHEW CLOCK ${M.chew ? 'ON' : 'OFF'}</button><button data-act="hurry" class="${M.hurry ? 'on' : ''}">NO-HUDDLE ${M.hurry ? 'ON' : 'OFF'}</button>` : ''}${this.lastRec ? '<button data-act="replay">REPLAY LAST PLAY</button>' : ''}<button data-act="snap">SIM SNAP</button><button data-act="drive">SIM DRIVE</button><button data-act="game">SIM TO END</button><button data-act="pause">${(typeof TOUCH !== 'undefined' && TOUCH.active) ? 'MENU' : 'MENU (ESC)'}</button></div>`;
    el.classList.remove('hidden');
    el.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.flip) { this._flip = !this._flip; b.classList.toggle('on', this._flip); document.getElementById('psGrid').innerHTML = this.qbCards(); return; }
      if (b.dataset.tab) { this._tab = b.dataset.tab; el.querySelectorAll('.ps-tabs button').forEach((x) => x.classList.toggle('on', x === b)); document.getElementById('psGrid').innerHTML = this.qbCards(); return; }
      if (b.dataset.play) { let pl = PLAYS.find((p) => p.id === b.dataset.play); if (PLAYLOCK.reason(M, pl)) return; PLAYLOCK.mark(M, pl); if (this._flip) pl = PLAYLOCK.flipped(pl); this.launchScrimmage(pl, null); }
      else if (b.dataset.go) this.launchScrimmage(this._call, null);
      else if (b.dataset.def) { this._press = false; this.launchScrimmage(this._aiPlay || this.coachCall(), b.dataset.def); }
      else if (this._dst && DEFART.click(this._dst, b)) { const g = document.getElementById('psGrid'); if (g) g.innerHTML = this.defCardsHTML(); el.querySelectorAll('[data-dform],[data-dcat],[data-adj]').forEach((x) => { const k = x.dataset.dform ? this._dst.form === x.dataset.dform : x.dataset.dcat ? this._dst.cat === x.dataset.dcat : (() => { const [a, v] = x.dataset.adj.split(':'); return ((this._dst.adj || {})[a] || DEF_ADJ[a][0][0]) === v; })(); x.classList.toggle('on', k); }); }
      else if (b.dataset.act === 'replay') { this.stopJumble(); el.classList.add('hidden'); REPLAY.play(this, this.lastRec, () => this.showPresnap()); }
      else if (b.dataset.act === 'to') { M.to = M.to || { us: 3, them: 3 }; if (!GAMEFLOW.useTimeout(M.flow, M.to, 'us')) return; M.clockRunning = false; this.log(M.usAbbr + ' timeout'); this.stopJumble(); this.showPresnap(); }
      else if (b.dataset.act === 'spike') { el.classList.add('hidden'); this.stopJumble(); this.spike(); }
      else if (b.dataset.act === 'chew') { M.chew = !M.chew; if (M.chew) M.hurry = false; this.stopJumble(); this.showPresnap(); }
      else if (b.dataset.act === 'hurry') { M.hurry = !M.hurry; if (M.hurry) M.chew = false; this.stopJumble(); this.showPresnap(); }
      else if (b.dataset.act === 'snap') { el.classList.add('hidden'); this.stopJumble(); this.restStamina(true); this.applyResult(this.simSnap(true)); this.afterPlay(); }
      else if (b.dataset.act === 'drive') { el.classList.add('hidden'); this.stopJumble(); M.simDrive = true; this.afterPlay(); }
      else if (b.dataset.act === 'game') { el.classList.add('hidden'); this.stopJumble(); AUDIO.silenceBeds(); M.simGame = true; this.afterPlay(); }
      else if (b.dataset.act === 'pause') this.pause();
    };
    this.drawIdle();
    const pv = this.pulse() / 100, vsUser = !M.home;
    AUDIO.pulseMix(pv, vsUser, false, 0);
    if (!M.simGame && typeof BOOTH !== 'undefined') {   // v43: build-up before big snaps, quiet when the home offense needs to hear
      if (BOOTH.M !== M) BOOTH.reset(M, this.C);
      const homeD = M.home ? M.poss === 'them' : M.poss === 'us', big = M.down >= 3 || (M.q >= 4 && Math.abs(M.score.us - M.score.them) <= 8);
      if (big) AUDIO.boost(homeD ? (M.down === 4 ? 0.32 : 0.18) : -0.08, 7);
      setTimeout(() => BOOTH.presnap(), 700);
    }
    this.stopJumble();
    if (pos === 'QB' && vsUser && pv > 0.4) this.startJumble(pv);
  },
  qbCards() {
    const tab = this._tab || 'rec', rec = this._rec || [];
    const M = this.M, list0 = tab === 'rec' ? rec.map((id) => PLAYS.find((p) => p.id === id)) : PLAYS.filter((p) => (tab === 'pa' ? (p.cat === 'pa' || p.cat === 'rpo') : p.cat === tab) && (!p.hail || PLAYLOCK.hailOK(M)));
    const list = list0.map((p) => (this._flip ? PLAYLOCK.flipped(p) : p));
    return list.map((p) => { const lk = PLAYLOCK.reason(M, p); return `<button class="pcard art ${lk ? 'locked' : ''}" ${lk ? 'disabled' : ''} data-play="${p.id}"><svg class="rsvg" viewBox="0 0 120 64" data-pid="${p.id}">${this.routeArt(p, 0, false)}</svg><b class="pname">${p.name}</b><span>${(FORMATIONS[p.form] || {}).name} · ${p.tag}</span>${lk ? `<em class="lockb">🔒 ${lk}</em>` : rec.includes(p.id) ? '<em class="recb">REC</em>' : ''}</button>`; }).join('');
  },
  // play art is generated from the real engine formation + routes, so the diagram always matches the play
  artData(p, mk) {
    this._art = this._art || {}; const key = (mk ? 'mp' : '') + p.id + (p.flip ? 'F' : '') + ':' + Math.round(mk ? 0 : this.M.hashY) + (mk ? '' : this._uslot || '');
    if (this._art[key]) return this._art[key];
    const S = createPlay(mk ? mk(p) : this.setupFor('scrimmage', p, 'C2')), L = S.los, by = S.by;
    const X = (y) => U.clamp(60 + (y - by) * 2.05, 3, 117), Y = (x) => U.clamp(46 - (x - L) * 1.2, 3, 61);
    const COL = { X: '#3ba9ff', SL: '#ff4d6d', TE: '#ffd23f', Z: '#3ddc84', RB: '#c084fc' };
    const D = { ol: [], qb: null, rec: [], run: null, pulls: [] };
    for (const q of S.P) {
      if (q.team !== 'O') continue;
      if (q.role === 'OL') { D.ol.push([X(q.y), Y(q.x)]); if (p.pull && p.pull.includes(q.slot)) D.pulls.push([X(q.y), Y(q.x), X(by + (p.hole || 0)), Y(L - 1.3)]); }
      else if (q.slot === 'QB') { D.qb = [X(q.y), Y(q.x)]; if (q.route && q.route.path) D.rec.push({ slot: 'QB', col: '#ffffff', s: D.qb, pts: q.route.pts.map(([x, y]) => [X(y), Y(x)]) }); }
      else D.rec.push({ slot: q.slot, col: COL[q.slot], s: [X(q.y), Y(q.x)], pts: q.route ? q.route.pts.map(([x, y]) => [X(y), Y(x)]) : null });
    }
    if (p.type === 'run' && !p.seq && !p.kneel) { const c = p.carrier === 'QB' ? S.P.find((q) => q.slot === 'QB') : S.P.find((q) => q.slot === 'RB'); const hy = by + (p.hole || 0); D.run = { col: p.carrier === 'QB' ? '#ffd23f' : '#c084fc', pts: [[X(c.y), Y(c.x)], [X(by + (p.hole || 0) * 0.3), Y(L - 3)], [X(hy), Y(L + 1)], [X(hy + Math.sign(p.hole || 0) * 2), Y(L + 12)]] }; }
    // trick plays: the ball's path from man to man (handoffs / pitches dashed white, the forward pass dotted yellow)
    if (p.seq) {
      const at = (slot) => { const r = D.rec.find((x) => x.slot === slot); if (r) return r.pts ? r.pts[Math.min(1, r.pts.length - 1)] : r.s; const q = S.P.find((z) => z.team === 'O' && z.slot === slot); return q ? [X(q.y), Y(q.x)] : null; };
      const last = (slot) => { const r = D.rec.find((x) => x.slot === slot); return r && r.pts ? r.pts[r.pts.length - 1] : at(slot); };
      let from = at(p.direct || 'QB'); D.chain = [];
      for (const st of p.seq) {
        const t = st.give || st.pitch || st.lat || st.catchLat; if (t) { const to = at(t); if (from && to) D.chain.push({ a: from, b: to, k: 'x' }); from = to; }
        if (st.pass) { const to = last(st.pass[0]); if (from && to) D.chain.push({ a: from, b: to, k: 'p' }); from = to; }
      }
    }
    if (p.kneel && D.qb) D.knee = D.qb;
    return (this._art[key] = D);
  },
  routeArt(p, amp, swap, mk) {
    const D = this.artData(p, mk), j = () => (Math.random() - 0.5) * amp;
    let routes = D.rec.map((r) => r.pts);
    if (swap) routes = routes.slice().sort(() => Math.random() - 0.5);
    let out = `<defs><marker id="ah" markerWidth="6" markerHeight="6" refX="3" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6z" fill="#ffd23f"/></marker></defs><line x1="2" y1="46" x2="118" y2="46" stroke="#3c82ff" stroke-width="1"/>`;
    for (const [x, y] of D.ol) out += `<rect x="${x - 2}" y="${y - 2}" width="4" height="4" fill="#cfd6e3"/>`;
    for (const [x1, y1, x2, y2] of D.pulls) out += `<path d="M${x1} ${y1 + 2} L${x1} ${y2 + 3} L${x2} ${y2 + 3} L${x2} ${y2 - 6}" stroke="#cfd6e3" stroke-dasharray="2 2" stroke-width="1.2" fill="none"/>`;
    if (D.qb) out += `<circle cx="${D.qb[0]}" cy="${D.qb[1]}" r="2.4" fill="#fff"/>`;
    if (D.run) out += `<path d="M${D.run.pts.map(([x, y]) => (x + j()).toFixed(1) + ' ' + (y + j()).toFixed(1)).join(' L')}" stroke="${D.run.col}" stroke-width="2.4" fill="none" marker-end="url(#ah)"/>`;
    D.rec.forEach((r, i) => {
      const pts = routes[i];
      out += `<circle cx="${r.s[0]}" cy="${r.s[1]}" r="2.2" fill="${r.col}"/>`;
      if (!pts) { out += `<path d="M${r.s[0]} ${r.s[1] - 2} l0 -3 m-2.5 0 l5 0" stroke="#7d879c" stroke-width="1.4" fill="none"/>`; return; }
      const sx = swap ? (D.rec[i].pts ? D.rec[i].pts[0][0] - pts[0][0] : 0) : 0;
      out += `<path d="M${r.s[0]} ${r.s[1]} L${pts.map(([x, y]) => (x + sx + j()).toFixed(1) + ' ' + (y + j()).toFixed(1)).join(' L')}" stroke="${r.col}" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    });
    if (D.chain) D.chain.forEach((c, i) => { out += `<path d="M${c.a[0].toFixed(1)} ${c.a[1].toFixed(1)} L${c.b[0].toFixed(1)} ${c.b[1].toFixed(1)}" stroke="${c.k === 'p' ? '#ffd23f' : '#ffffff'}" stroke-width="1.3" stroke-dasharray="${c.k === 'p' ? '1.5 2' : '3 2'}" fill="none"/><circle cx="${c.b[0].toFixed(1)}" cy="${c.b[1].toFixed(1)}" r="2.6" fill="none" stroke="#ffffff" stroke-width="0.8"/><text x="${(c.b[0] + 3).toFixed(1)}" y="${(c.b[1] - 2).toFixed(1)}" font-size="5" fill="#fff">${i + 1}</text>`; });
    if (D.knee) out += `<text x="${D.knee[0] + 4}" y="${D.knee[1] + 2}" font-size="6" fill="#ffd23f">KNEEL</text>`;
    return out;
  },
  startJumble(pv) {
    const el = document.getElementById('presnap'); el.classList.add('quake'); el.style.setProperty('--qa', (1 + pv * 4).toFixed(1) + 'px');
    const scramble = (s) => s.split('').sort(() => Math.random() - 0.5).join('');
    this._jt = setInterval(() => {
      for (const svg of el.querySelectorAll('.rsvg')) {
        const p = PLAYS.find((x) => x.id === svg.dataset.pid);
        svg.innerHTML = this.routeArt(p, pv * 22, U.chance((pv - 0.4) * 0.9));
        const nm = svg.parentNode.querySelector('.pname');
        nm.textContent = pv > 0.72 && U.chance((pv - 0.7) * 0.8) ? scramble(p.name.toUpperCase()) : p.name;
      }
      if (U.chance(0.45)) AUDIO.glitch(pv);
    }, Math.round(420 - pv * 220));
  },
  stopJumble() { clearInterval(this._jt); this._jt = 0; const el = document.getElementById('presnap'); if (el) el.classList.remove('quake'); },
  drawIdle() {
    // show a static formation preview behind the panel
    const M = this.M, pos = this.pos();
    const S = createPlay(this.setupFor('scrimmage', PLAYS[0], 'C2'));
    RN.follow(S, 0, true); RN.draw(S, this.fieldInfo());
  },
  hidePanels() { this.stopJumble(); for (const id of ['presnap', 'banner', 'pause', 'flash']) document.getElementById(id).classList.add('hidden'); },

  // ---------- engine play setup ----------
  userBlock() {
    const C = this.C, P = C.player, arch = (ARCHETYPES[P.pos] || []).find((a) => a.id === P.arch);
    const R = CAREER.effRatings(C);
    if (C.week && C.week.filmBoost) R.AWR = Math.min(99, (R.AWR || 60) + C.week.filmBoost);
    const st = this.M && this.M.stam != null ? this.M.stam : U.clamp((C.life.energy || 80) / 100, 0.55, 1);
    const hm = /(\d)'(\d+)/.exec(P.height || "6'0"), hin = hm ? +hm[1] * 12 + +hm[2] : 72;
    return { pos: P.pos, R, abil: CAREER.abilFx(C), num: P.num, w: P.weight, stamina: st, hin, last: P.last, ap: P.ap != null ? P.ap : (P.ap = APPEAR.seedFor(P.first, P.last)), lefty: !!(P.look && P.look.hand === 'L') };   // v43: lefty is presentation only (3D arm poses)
  },
  fieldInfo() {
    const M = this.M, home = M.home;
    const hc = home ? M.usCol[0] : M.oppCol[0], hc2 = home ? M.usCol[1] : M.oppCol[1];
    const mas = (home ? M.usMascot : M.oppMascot).toUpperCase();
    const tier = M.level === 'hs' ? 0 : M.level === 'nfl' || M.homeP >= 5 ? 3 : M.homeP >= 3 ? 2 : 1;
    const venue = [{ rows: 7, upper: 0, board: 0, press: false, fill: 0.75, light: true }, { rows: 10, upper: 0, board: 1, press: false, fill: 0.7, light: true }, { rows: 14, upper: 8, board: 1, press: true, fill: 0.88, light: true }, { rows: 16, upper: 14, board: 2, press: true, fill: 0.97, light: true }][tier];
    const ven = typeof BRANDING !== 'undefined' && BRANDING.venue ? BRANDING.venue(venue, home ? M.usAbbr : M.oppAbbr, M.level) : venue;
    if (M.rival || M.po) ven.fill = Math.min(1, ven.fill + 0.1);
    const board = { l: M.usAbbr + ' ' + M.score.us, r: M.oppAbbr + ' ' + M.score.them, c: 'Q' + Math.min(4, M.q) + ' ' + U.clock(Math.ceil(M.clock)) };
    return { weather: M.weather, venue: ven, board, homeCol: hc, homeCol2: hc2, awayCol: home ? M.oppCol[0] : M.usCol[0], homeAbbr: home ? M.usAbbr : M.oppAbbr, ezCol: [hc, hc], ezTxt: [mas, mas], level: M.level };
  },
  // college uniforms: home wears color, road wears white (high school too)
  uniFor(c, home, abbr) { const u = this.uniBase(c, home); return abbr && typeof BRANDING !== 'undefined' ? BRANDING.dress(u, abbr, home) : u; },
  uniBase(c, home) {
    const L = (h) => RN.isLight(h), c1 = c[0], c2 = c[1];
    if (home) return { jersey: c1, num: L(c2) || c2 === '#ffffff' ? c2 : '#ffffff', pants: L(c2) ? '#eeeeee' : c2, helmet: L(c1) ? c2 : c1, stripe: c2, socks: c1 };
    return { jersey: '#f4f4f4', num: L(c1) ? c2 : c1, pants: L(c1) ? c2 : c1, helmet: L(c1) ? c2 : c1, stripe: L(c2) ? c2 : '#ffffff', socks: '#f4f4f4' };
  },
  // real names/numbers by engine slot for offense (O) and defense (D)
  rostersFor(usOff) {
    if (typeof ROSTERS === 'undefined') return null;
    const M = this.M, mine = ROSTERS.slots(M.level, M.usAbbr, true, this.pos()), theirs = ROSTERS.slots(M.level, M.oppAbbr, false);
    if (!mine && !theirs) return null;
    return { O: (usOff ? mine : theirs) || null, D: (usOff ? theirs : mine) || null };
  },
  setupFor(kind, play, defCall) {
    const M = this.M;
    // goalposts: NFL & NCAA 18'6" wide, NFHS 23'4". Hashes: NFL 18'6" apart, NCAA 40', NFHS 53'4"
    PHY.POST_HALF = M.level === 'hs' ? 3.89 : 3.08; PHY.HASH = M.level === 'nfl' ? 3.08 : M.level === 'college' ? 6.67 : 8.89;
    const _ = 0, us = M.poss === 'us', diff = DIFFICULTY[this.C.settings.difficulty] || DIFFICULTY.Varsity;
    const cbc = M.usCol, opp = M.oppCol;
    const trust = this.C.life.coachTrust || 50;
    const s = {
      kind, career: true, los: M.ballOn, hashY: M.hashY, play, defCall: defCall || CALLER.defense(M), user: this.userBlock(),
      offR: us ? M.ourR : M.oppR, defR: us ? M.oppR : M.ourR, offCol: us ? cbc : opp, defCol: us ? opp : cbc,
      userSide: this.isDefUser() ? 'D' : 'O', firstDownX: M.mark, down: M.down, disc: typeof PEN !== 'undefined' ? { O: PEN.teamDisc(us ? M.usAbbr : M.oppAbbr), D: PEN.teamDisc(us ? M.oppAbbr : M.usAbbr) } : null, wind: M.wind, diff, press: this._press,
      pulse: { v: this.pulse() / 100, vsUser: !M.home }, weather: WEATHER.mods(M.weather), level: M.level,
      offUni: this.uniFor(us ? M.usCol : M.oppCol, us ? M.home : !M.home, us ? M.usAbbr : M.oppAbbr), defUni: this.uniFor(us ? M.oppCol : M.usCol, us ? !M.home : M.home, us ? M.oppAbbr : M.usAbbr),
      targetBias: this.pos() === 'WR' ? 0.3 + trust / 250 : this.pos() === 'HB' ? 0.25 : 0,
      offAbbr: us ? M.usAbbr : M.oppAbbr, defAbbr: us ? M.oppAbbr : M.usAbbr, gameday: !!M.gameday, chem: CAREER.chemOf(this.C), rosters: this.rostersFor(us), userSlot: kind === 'scrimmage' ? this._uslot || undefined : undefined, keyed: us && this.pos() === 'QB' && play ? PLAYLOCK.keyed(M, play) * 0.8 : 0,
      // v32: late in a half the offense wants the clock stopped: AI ball carriers near the sideline get out of bounds
      mom: kind === 'scrimmage' ? MOMENTUM.forOffense(M.gmom, M.poss === 'us') : 0,
      clockOut: kind === 'scrimmage' && ((M.q === 2 && M.clock <= 120) || (M.q >= 4 && M.clock <= 180 && (us ? M.score.us <= M.score.them : M.score.them <= M.score.us))),
      desperate: (M.q === 2 || M.q >= 4) && M.clock <= 10 && (M.q < 4 || (M.score.us < M.score.them && M.score.them - M.score.us <= 8 && us) || (M.score.them < M.score.us && M.score.us - M.score.them <= 8 && !us)),
    };
    if (((this.C.pro && this.C.pro.perks && this.C.pro.perks.mind) || (this.C.perks && this.C.perks.cmind)) && s.pulse) s.pulse.v *= 0.6;
    // record-pace governor: a QB on pace for an absurd TD season sees defenses built entirely around him
    const gov = CAREER.paceGov(this.C), pos = this.pos(), mine = us !== this.isDefUser();   // only when your unit is on the field
    if (gov && gov.f > 0 && mine) {
      s.diff = Object.assign({}, s.diff, { pd: (s.diff.pd || 1) * (1 + (pos === 'QB' || pos === 'WR' || pos === 'CB' ? 0.35 : 0.12) * gov.f), ai: (s.diff.ai || 0) + 3 * gov.f });
      if (pos === 'QB') s.keyed = Math.min(0.9, (s.keyed || 0) + 0.15 * gov.f);
      if (pos === 'DE' || pos === 'LB') s.focusUser = Math.min(1, 0.6 * gov.f);
      if (pos === 'WR' || pos === 'HB') s.targetBias = Math.max(0, (s.targetBias || 0) - 0.15 * gov.f);
    }
    // backups get no free lunch: rotation and garbage-time snaps are played against the other team's motivated depth,
    // and the coaches don't scheme for you
    if (M.role && M.role !== 'starter' && mine) { s.diff = Object.assign({}, s.diff, { user: (s.diff.user || 0) - 3, ai: (s.diff.ai || 0) + 2, pd: (s.diff.pd || 1) * 1.08 }); s.targetBias = (s.targetBias || 0) * 0.5; }
    // defensive front + adjustments: yours when you're on defense, otherwise the AI subs by the offense's personnel
    // v34 the CPU defence adapts to what the user's offence has shown this game (gradual, difficulty-scaled, never sees the call)
    if (kind === 'scrimmage' && play && us && !this.isDefUser() && !M.two) {
      const learn = CPUAI.learnOf(this.C.settings.difficulty), read = CPUAI.TEND.read(M.tend, M.down, M.toGo, M.ballOn, learn);
      const d = CPUAI.defense(s.defCall, read, learn, { long: M.down >= 3 && M.toGo >= 7, forced: s.defCall === 'PREV' });
      s.defCall = d.call; s.adj = Object.assign({}, s.adj || {}, d.adj); if (d.bracket) s.bracket = d.bracket; s.tendLean = d.lean;
    }
    if (kind === 'scrimmage' && play) { if (this.isDefUser() && this._dst) { s.defForm = this._dst.form; s.adj = Object.assign({}, this._dst.adj); } else s.defForm = CALLER.defForm(M, s.defCall, play); }
    if (kind !== 'scrimmage') { s.offR = M.ourR; s.defR = M.oppR; s.offCol = cbc; s.defCol = opp; s.userSide = 'O'; s.hashY = 0; s.offUni = this.uniFor(M.usCol, M.home); s.defUni = this.uniFor(M.oppCol, !M.home); }
    if (kind !== 'scrimmage') s.rosters = this.rostersFor(true);
    if (kind === 'pat') s.los = M.flow ? GAMEFLOW.rules(M.level).kickFrom : 97;
    if (kind === 'scrimmage' && M.two) { s.clockOut = false; s.desperate = false; s.isTry = true; }
    if (kind === 'scrimmage' && M.flow && GAMEFLOW.rules(M.level).deadOnChangeTry && (M.two || M.flow.ot)) s.deadOnChange = true;   // HS: no returns on a try or in OT
    if (kind === 'punt') s.userSlot = 'P';
    if (kind === 'kickoff') s.los = M.kickFrom + (M.koAdj && M.koAdj.team === M.kicking ? M.koAdj.yds : 0);
    return s;
  },
  launchScrimmage(play, defCall) { this.M.liveSnaps = (this.M.liveSnaps || 0) + 1;
    CALLER.remember(this.M, play); RN.showBlitz = this.pos() === 'QB' && ['Freshman', 'Varsity'].includes(this.C.settings.difficulty);
    document.getElementById('presnap').classList.add('hidden'); this.stopJumble();
    this.playClock = this.M.clockRunning ? (this.M.hurry ? 30 : this.M.chew ? 12 : 25) : 25;
    this.M.moments++;
    this.S = createPlay(this.setupFor('scrimmage', play, defCall));
    RN.hype = Math.max(RN.hype, this.S.setup.pulse.v * 0.7);
    this.flash(this.isDefUser() ? (DEF_CALLS.find((d) => d.id === this.S.setup.defCall) || {}).name + ' · ' + this.assignText() : play.name + (this.pos() === 'QB' ? (typeof TOUCH !== 'undefined' && TOUCH.active ? '' : play.type === 'pass' ? ' · SPACE to snap · 1-5 throw' : ' · SPACE to snap') : ''));
    this.run();
  },
  defCardsHTML() {
    const st = this._dst, slot = this._uslot || USER_SLOT[this.pos()] || 'LB2', sug = this._sug;
    return DEF_CALLS.filter((d) => d.cat === st.cat).map((d) => DEFART.card(d, st.form, slot, st.adj, this._dmk, d.id === sug ? '<em class="recb">COACH</em>' : '')).join('');
  },
  assignText() {
    const u = this.S.user; if (!u || !u.assign) return '';
    const A = u.assign; return A.type === 'man' ? 'MAN on ' + A.tgt : A.type === 'zone' ? (A.deep ? 'DEEP ZONE' : 'UNDER ZONE') : 'RUSH';
  },
  // a fast starting skill player is the team's returner (live kick and punt returns)
  isReturner() { const M = this.M; if (M.role !== 'starter' || !['WR', 'HB', 'CB'].includes(this.pos())) return false; const R = this.C.player.ratings; return (R.SPD || 0) >= 84 && (R.CTH || R.CAR || 0) >= 60; },
  returnCall(kind) {
    this.hidePanels(); this.renderBug(); this.saveMid();
    const calls = kind === 'punt' ? PR_CALLS : RET_CALLS;
    UI.modal(`<h2>${kind === 'punt' ? 'PUNT RETURN' : 'KICK RETURN'}</h2><p>You're deep. Pick the return — you have the ball once it's in your hands (V: knee in the end zone${kind === 'punt' ? ', F: fair catch' : ''}).</p>
      <div class="choices ret-calls">${calls.map((c) => `<button class="btn" data-m="${c.id}"><b>${c.name}</b><br><small>${c.tag}</small></button>`).join('')}</div>`, (id) => { UI.closeModal(); this.launchReturn(kind, id); });
  },
  launchReturn(kind, ret) {
    const M = this.M, s = this.setupFor(kind, null, null);
    // the opponent kicks: flip every side-dependent field; the user is the deep returner on the receiving team
    Object.assign(s, { userSide: 'D', userSlot: kind === 'punt' ? 'PR' : 'KR', ret, offR: M.oppR, defR: M.ourR, offCol: M.oppCol, defCol: M.usCol, offUni: this.uniFor(M.oppCol, !M.home, M.oppAbbr), defUni: this.uniFor(M.usCol, M.home, M.usAbbr), rosters: this.rostersFor(false), firstDownX: M.mark });
    if (kind === 'kickoff') s.los = M.kickFrom;
    this.S = createPlay(s); this.flash(kind === 'punt' ? 'PUNT RETURN · ' + ([...PR_CALLS].find((c) => c.id === ret) || {}).name : 'KICK RETURN · ' + (RET_CALLS.find((c) => c.id === ret) || {}).name);
    this.run();
  },
  launchKick(kind) {
    this.hidePanels(); this.renderBug(); this.saveMid();
    if (kind === 'fg') this.M.moments++;
    this.S = createPlay(this.setupFor(kind, null, null));
    this.flash(kind === 'kickoff' ? 'KICKOFF' : kind === 'punt' ? (typeof TOUCH !== 'undefined' && TOUCH.active ? 'PUNT' : 'PUNT · A/D AIM · W/S TRAJECTORY · SPACE') : kind === 'pat' ? 'PAT ATTEMPT' : 'FIELD GOAL · ' + (117 - this.M.ballOn) + ' YARDS');
    this.run();
  },

  // ---------- realtime loop ----------
  run() {
    cancelAnimationFrame(this.raf); this.last = performance.now(); this.acc = 0; this.msgShown = 0; this._live = true; this.idlePauseHook();
    RN.follow(this.S, 0, true); IN.flush(); REPLAY.begin(this.S); this._chantT = 0; RN.crowdBase = U.clamp((this.M.home ? 1 : -1) * (this.M.gmom || 0), 0, 1) * 0.35;   // the home crowd rides its team's momentum
    const loop = (now) => {
      this.raf = requestAnimationFrame(loop);
      if (typeof GFX !== 'undefined') { if (GFX.skip(now)) return; GFX.tick(now); }   // v44: optional draw cap; the skipped time is simulated next frame with the same fixed step
      let dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
      if (IN.p('Escape')) { IN.flush(); this.pause(); }
      if (IN.p('KeyO')) CAMUI.cycle((RN.meOf(this.S) || { team: 'O' }).team);
      if (this.paused) { IN.flush(); return; }
      if (this.S.phase === 'pre' && this.S.kind === 'scrimmage' && this.S.userSlot === 'QB' && this.S.user && this.S.user.team === 'O' && IN.p('KeyV')) this.audible();
      // student section claps on big downs when the home team is on defense
      if (this.S.phase === 'pre' && this.S.kind === 'scrimmage' && this.M.down >= 3 && (this.M.home ? this.M.poss === 'them' : this.M.poss === 'us') && (this._chantT -= dt) <= 0) { this._chantT = 2.6; AUDIO.chant(); }
      this.acc += dt; let first = true;
      while (this.acc >= PHY.DT) { RN.ipSnap(this.S); stepPlay(this.S, PHY.DT, IN); if (first) { IN.flush(); first = false; } this.acc -= PHY.DT; if (this.S.over) break; }
      this.clockTick(dt);
      if (this.S.cancelled) return;
      if (!this.M.simGame) try { BOOTH.live(this.S, this.M); } catch (e) { }   // v46: QB cadence before the snap, yard-line calls on breakaways
      RN.ipRun(this.S, this.acc / PHY.DT, () => { RN.follow(this.S, dt); RN.draw(this.S, this.fieldInfo()); });   // v52: drawn between the last two 120 Hz steps
      REPLAY.record(this.S, dt);
      if (this.S.sfx && this.S.sfx.length) { for (const e of this.S.sfx) AUDIO.play(e); this.S.sfx.length = 0; }
      if (this.S.setup.pulse) AUDIO.pulseMix(this.S.setup.pulse.v, this.S.setup.pulse.vsUser, this.S.phase === 'live', RN.hype * 0.25);
      this.showMsgs();
      // v48: the call (banner + ref signal) waits for the motion to finish — the dive lands, the runner slows
      if (this.S.phase === 'dead' && this.S.result && !this.bannerOn && (this.S.settled || this.S.settled === undefined)) { if (!this.M.simGame) OFFICIALS.call(this.S, this.M.level); this.banner(this.S.result); }
      if (this.S.over) {
        cancelAnimationFrame(this.raf); this._live = false; this.bannerOn = false; const rec = REPLAY.finish(); this.lastRec = rec;
        const ff = rec && PREFS.d.autoReplay && !this.M.simGame ? REPLAY.foulFocus(rec) : null;
        const go = () => { if (ff) { document.getElementById('banner').classList.add('hidden'); REPLAY.play(this, rec, () => this.playDone(), { focus: ff }); } else if (rec && PREFS.d.autoReplay && !this.M.simGame && REPLAY.worth(this.S.result)) { document.getElementById('banner').classList.add('hidden'); REPLAY.play(this, rec, () => this.playDone()); } else this.playDone(); };
        const Rz = this.S.result, u = this.S.user, scored = u && Rz && SCOREEV.celebrates(Rz) && (this.S.carrier === u || this.S.caught === u || this.S.intBy === u);
        if (scored && !this.M.simGame) this.celebrate(go); else go();
      }
    };
    this.raf = requestAnimationFrame(loop);
  },
  // v52: pause between plays. The realtime loop reads Escape (and the touch ❚❚ button, which sends Escape) only while a
  // play runs; in the gap after the whistle (banner, flag, the walk back to the huddle) the press did nothing on any
  // device. One listener, installed once: it pauses only when the match screen is up, no play loop / replay / menu is
  // running and nothing else (presnap panel, modal) is on screen — the loop keeps handling its own Escape.
  idlePauseHook() {
    if (this._idleHook) return; this._idleHook = true;
    document.addEventListener('keydown', (e) => {
      if (e.code !== 'Escape' || this._live || this.paused || !this.S || !this.M || this.M.simGame) return;
      const vis = (id) => { const el = document.getElementById(id); return el && !el.classList.contains('hidden'); };
      if (!vis('match') || vis('presnap') || vis('modal') || vis('pause') || (typeof REPLAY !== 'undefined' && REPLAY.raf) || (this._celeb && !this._celeb.done)) return;
      setTimeout(() => { if (!this._live && !this.paused && vis('match') && !vis('presnap') && !vis('modal')) { IN.flush(); this.pause(); } }, 0);
    });
  },
  // ---------- replay review and challenges (v33, OFFICIALS) ----------
  reviewFlow(S, next) {
    const M = this.M, rv = S.review, RL = OFFICIALS.rules(M.level); if (!RL.replay) return next();
    M.chal = M.chal || { us: OFFICIALS.newCounts(M.level), them: OFFICIALS.newCounts(M.level) }; M.to = M.to || { us: 3, them: 3 };
    const off = M.poss, side = OFFICIALS.hurt(rv) === 'O' ? off : (off === 'us' ? 'them' : 'us');
    const apply = (v, who) => {
      if (v === 'overturned') { S.result = rv.truthR; this.log('🎥 REVIEW: call overturned · ' + OFFICIALS.reason(rv, v)); }
      else this.log('🎥 REVIEW: call stands · ' + OFFICIALS.reason(rv, v));
      if (who !== 'booth') { const cnt = M.chal[who]; if (OFFICIALS.settle(cnt, v, M.level)) { M.to[who] = Math.max(0, M.to[who] - 1); this.log(this.abbr(who) + ' charged a timeout (failed challenge)'); } }
      S.review.verdict = v; this.banner(S.result); setTimeout(next, 900);
    };
    const review = (who) => { document.getElementById('banner').classList.add('hidden'); OFFICIALS.run(this, this.lastRec, rv, who === 'booth' ? 'booth' : this.abbr(who), (v) => apply(v, who)); };
    if (OFFICIALS.booth(rv, M.q, M.clock, M.ot) && Math.abs(rv.m) < 0.45) return review('booth');
    if (OFFICIALS.booth(rv, M.q, M.clock, M.ot)) return next();
    if (!OFFICIALS.canChallenge(M.chal[side], M.to[side], M.level)) return next();
    if (side === 'us') return OFFICIALS.prompt(rv, M.chal.us.left, (y) => y ? review('us') : next());
    const fd = S.setup.firstDownX || 999, firstDown = ((rv.truthR.endX || 0) >= fd) !== ((rv.fieldR.endX || 0) >= fd);
    if (OFFICIALS.cpuChallenge(rv, { late: M.q >= 4 && M.clock <= 420, left: M.chal.them.left, timeouts: M.to.them, firstDown })) return review('them');
    next();
  },
  // ---------- touchdown celebrations ----------
  // the menu comes from the league's library (CELEB.LIB); keys 1..n in order
  celebsFor(level) { return CELEB.libFor(level).map((c, i) => Object.assign({ key: String(i + 1) }, c)); },
  celebrate(done) {
    const S = this.S, M = this.M, C = this.C, u = S.user, el = document.getElementById('presnap'), LIBC = this.celebsFor(M.level);
    // stop any leftover celebration from the previous play before starting a new one
    if (this._celeb && !this._celeb.done) CELEB.reset(this._celeb);
    el.innerHTML = `<div class="celeb"><b>CELEBRATE</b>${LIBC.map((c) => `<button class="pcard" data-cel="${c.id}"><i>${c.key}</i><b>${c.n}</b><span>${c.cat} · ${c.d}</span></button>`).join('')}</div>`;
    el.classList.remove('hidden'); IN.flush(); let picked = null, ctl = null, wait = 0, last = performance.now();
    // the scorer's physical state is handled first (get up / slow down); the pick is queued until he is standing
    const pick = (id) => { if (picked) return; picked = LIBC.find((c) => c.id === id) || LIBC[0]; el.classList.add('hidden'); el.onclick = null; ctl = this._celeb = CELEB.start(S, u, picked.id, M.level); };
    el.onclick = (e) => { const b = e.target.closest('[data-cel]'); if (b) pick(b.dataset.cel); };
    const finish = () => {
      const k = picked.id;
      const fx = picked.fx || {}; if (fx.chem) FX.chem(C, fx.chem); if (fx.brand) FX.life(C, 'brand', fx.brand); if (fx.coachTrust) FX.life(C, 'coachTrust', fx.coachTrust);
      // celebration fouls: NCAA/NFHS flag far more celebrations than the NFL
      const pen = picked.pen * (M.level === 'nfl' ? 0.5 : M.level === 'hs' ? 1.2 : 1);
      if (pen && U.chance(pen)) { M.koAdj = { team: 'us', yds: -15 }; FX.life(C, 'coachTrust', -3); this.log('🚩 Unsportsmanlike conduct (celebration) · 15 yards on the kickoff'); UI.toast('🚩 FLAG: excessive celebration — 15 yards on the kickoff'); }
      CAREER.clampLife && CAREER.clampLife(); return done();
    };
    const loop = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; wait += dt;
      for (const c of LIBC) if (IN.p('Digit' + c.key)) pick(c.id);
      IN.flush();
      if (!picked && wait > 6) pick('ref');
      if (ctl && CELEB.step(ctl, dt)) { this._celebLog = ctl.log; return finish(); }
      if (ctl && ctl.t > 12) { CELEB.reset(ctl); this._celebLog = ctl.log.concat('safety reset'); return finish(); } // watchdog: never hang the game
      RN.follow(S, dt); RN.draw(S, this.fieldInfo());
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  },
  // live game clock: runs during plays (and pre-snap when the clock is running), plus a 25-second play clock
  clockTick(dt) {
    const S = this.S, M = this.M;
    const runs = S.kind !== 'pat' && !M.two && !this.untimed() && (S.phase === 'live' || (S.phase === 'pre' && S.kind === 'scrimmage' && M.clockRunning));
    if (runs && M.clock > 0) M.clock = Math.max(0, M.clock - dt);
    const pcEl = document.getElementById('playclock');
    if (S.kind === 'scrimmage' && S.phase === 'pre') {
      this.playClock -= dt; pcEl.classList.remove('hidden'); pcEl.textContent = Math.max(0, Math.ceil(this.playClock)); pcEl.classList.toggle('low', this.playClock < 5);
      if (this.playClock <= 0 && S.userSlot === 'QB' && S.user && S.user.team === 'O') { S.preFoul = flag(S, 'dog', S_get(S, 'QB', 'O') || S.user); S.falseStart = !S.preFoul; S.phase = 'live'; endPlay(S, 'penalty', S.los); if (!S.preFoul) S.result.desc = 'DELAY OF GAME · 5 YARDS'; }
      if (M.clock <= 0 && M.clockRunning && S.phase === 'pre' && !this.untimed() && !M.two) { S.cancelled = true; cancelAnimationFrame(this.raf); pcEl.classList.add('hidden'); this.afterPlay(); return; }
    } else pcEl.classList.add('hidden');
    if ((this._ct = (this._ct || 0) + dt) > 0.1) { this._ct = 0; const ce = document.getElementById('sbClock'); if (ce) { ce.textContent = U.clock(Math.ceil(M.clock)); ce.classList.toggle('run', runs); } }
  },
  // NFHS stops the clock on every first down; NCAA only inside two minutes of each half
  clockStops(R, firstDown) {
    const M = this.M;
    if (R.type === 'inc' || R.type === 'oob' || R.type === 'penalty' || R.td || R.defTD || R.safety || R.turnover || R.sack && false) return true;
    if (firstDown) return M.level === 'hs' || (M.level === 'college' && (M.q === 2 || M.q >= 4) && M.clock <= 120); // NFL: first downs don't stop the clock
    return false;
  },
  audible() {
    const S = this.S, cur = S.setup.play, same = PLAYS.filter((p) => p.form === cur.form);
    const next = same[(same.indexOf(cur) + 1) % same.length]; if (!next || next === cur) return;
    const keep = { stamina: S.user ? S.user.stamina : null };
    this.S = createPlay(this.setupFor('scrimmage', next, S.setup.defCall)); if (keep.stamina != null && this.S.user) this.S.user.stamina = keep.stamina;
    REPLAY.begin(this.S); this.flash('AUDIBLE · ' + next.name.toUpperCase()); AUDIO.say(['Kill, kill!', 'Alert, alert!', 'Check, check!'][U.randi(0, 2)]);
  },
  // crowd + announcer react to what actually happened on the play
  crowdReact(R) {
    const M = this.M, home = M.home ? 'us' : 'them', off = M.poss, def = this.other(M.poss), homeOff = off === home;
    const name = (t) => t === 'us' ? M.usMascot : M.oppMascot;
    if (typeof BOOTH !== 'undefined' && BOOTH.M !== M) BOOTH.reset(M, this.C);
    // v43: crowd size of the reaction scales with the moment; the away section answers its own team's big plays
    const late = M.q >= 4 && Math.abs(M.score.us - M.score.them) <= 8, H = late ? 2 : 1, heat = (late ? 1.25 : 1) * (M.rival || M.po ? 1.1 : 1) * (M.gameday ? 1.08 : 1);
    const cheer = (v) => homeOff ? AUDIO.react(v * heat, 'home') : AUDIO.react(v * heat, 'away');
    const sorrow = (v) => homeOff ? AUDIO.react(v * heat, 'homeSad') : AUDIO.react(v * heat, 'awaySad');
    if (R.type === 'penalty') { BOOTH.invalidate('score'); const onHome = (R.penYds < 0) === homeOff; onHome ? AUDIO.boo() : AUDIO.pop(0.4); AUDIO.say(R.desc.replace(/🚩|·/g, ',').toLowerCase(), true); return; }
    const S = this.S, u = S && S.user, isU = (p) => !!(p && u && p === u), who = S && S.carrier && S.carrier.name ? S.carrier.name : null;
    const carrierIsUser = !!S && (isU(S.carrier) || isU(S.caught)), defP = S && (S.intBy || (S.ev && S.ev.tackler)), defIsUser = isU(defP);
    const usOff = off === 'us', pts = R.td || R.defTD ? 6 : R.kind === 'fg' && R.good ? 3 : 0;
    const offScoreAfter = M.score[off] + (R.td || (R.kind === 'fg' && R.good) ? pts : 0), defScoreAfter = M.score[def] + (R.defTD ? 6 : 0);
    const goAhead = (R.td || (R.kind === 'fg' && R.good)) ? (M.score[off] <= M.score[def] && offScoreAfter > M.score[def]) : R.defTD ? (M.score[def] <= M.score[off] && defScoreAfter > M.score[off]) : false;
    const facts = { R, off, def, offName: name(off), defName: name(def), whoName: BOOTH.nameOf(S && (S.caught || S.carrier), carrierIsUser) || who, defWho: BOOTH.nameOf(defP, defIsUser), isUser: carrierIsUser || defIsUser, homeOff, usOff, late: M.q >= 4 && M.clock < 300 || late, goAhead, down: M.down, toGo: M.toGo, wasFourth: M.down === 4, tipCatch: !!(S && S.pass && S.pass.tipped && S.caught), contested: !!(S && S.caught && S.catchContest > 0.5), counted: !!(S && S._countdown) };
    if (R.conv) {   // v35: a try is called as a try, never as a touchdown
      const ev = SCOREEV.classify(R), good = ev === 'two_good', theirs = ev === 'def_two';
      (good ? homeOff : theirs ? !homeOff : !homeOff) ? AUDIO.pop(good || theirs ? 1 : 0.7) : AUDIO.groan();
      const cl = SCOREEV.call(ev, who); BOOTH.say(cl[U.randi(0, cl.length - 1)], 3, good && late ? 2 : 1); return;
    }
    if (R.td) { homeOff ? cheer(goAhead ? 1.45 : 1.25) : (sorrow(1), cheer(goAhead ? 0.8 : 0.6)); if (goAhead) AUDIO.boost(0.35, 8); BOOTH.play(facts); return; }
    if (R.defTD) { homeOff ? (sorrow(1.1), AUDIO.react(0.7, 'away')) : AUDIO.react(1.35 * heat, 'home'); BOOTH.play(facts); return; }
    if (R.turnover) { homeOff ? (sorrow(0.9), AUDIO.react(0.5, 'away')) : AUDIO.react(1.1 * heat, 'home'); BOOTH.play(facts); return; }
    if (R.sack) { homeOff ? AUDIO.ooh(0.8) : AUDIO.react(0.9 * heat, 'home'); BOOTH.play(facts); return; }
    if (R.safety) { homeOff ? AUDIO.groan() : AUDIO.react(1 * heat, 'home'); BOOTH.play(facts); return; }
    if (R.kind === 'fg' || R.kind === 'pat') { R.good ? (homeOff ? AUDIO.react((R.kind === 'fg' ? 0.8 : 0.5) * heat * (goAhead && late ? 1.4 : 1), 'home') : AUDIO.react(0.5, 'away')) : (homeOff ? AUDIO.groan() : AUDIO.react(0.8 * heat, 'home')); if (R.kind === 'fg') BOOTH.play(facts); return; }
    if (M.down === 4 && !R.turnover && R.yards < M.toGo && R.type !== 'penalty' && !R.td) { homeOff ? AUDIO.groan() : AUDIO.react(1.05 * heat, 'home'); facts.R = Object.assign({}, R, { turnover: true, downs: true }); BOOTH.play(facts); return; }
    if (R.yards >= 15) { homeOff ? cheer(R.yards >= 30 ? 0.95 : 0.75) : (AUDIO.groan(), cheer(0.4)); BOOTH.play(facts); return; }
    if (R.type === 'inc' && M.down >= 3) { homeOff ? AUDIO.groan() : AUDIO.react(0.6, 'home'); BOOTH.play(facts); return; }
    if (R.yards > 0 && R.yards >= M.toGo && M.toGo > 0) { if (homeOff) AUDIO.react(M.down === 4 ? 0.9 : 0.35, 'home'); AUDIO.say('First down.', true); BOOTH.play(facts); return; }
    BOOTH.play(facts);
  },
  aiTimeout() {
    const M = this.M; M.to = M.to || { us: 3, them: 3 };
    const late = (M.q === 2 || M.q >= 4) && M.clock < 120 && M.clockRunning;
    const want = late && (M.q === 2 ? M.poss === 'them' : M.score.them < M.score.us && M.score.us - M.score.them <= 16) || (M.poss === 'us' && CPUAI.defTimeout({ to: M.to.them, running: M.clockRunning, q: M.q, clock: M.clock, diff: M.score.them - M.score.us, offBallOn: M.ballOn, down: M.down }));
    if (want && GAMEFLOW.useTimeout(M.flow, M.to, 'them')) { M.clockRunning = false; this.log(M.oppAbbr + ' timeout'); this.flash(M.oppAbbr + ' TIMEOUT'); }
  },
  showMsgs() {
    const S = this.S; while (this.msgShown < S.msgs.length) { const m = S.msgs[this.msgShown++]; if (m) this.flash(m); }
  },
  playDone() {
    const S = this.S;
    if (S.review && !S.review._done && !this.M.simGame) { S.review._done = true; return this.reviewFlow(S, () => this.playDone()); }
    if (S.kind === 'scrimmage' && S.result && S.result.pen && !S.result._penShown) { S.result._penShown = true; return this.penaltyCall(S.result, (N) => { N._penShown = true; S.result = N; this.playDone(); }); }
    if ((S.kind === 'fg' || S.kind === 'pat') && S.result && S.result.kickFouls && !S.result._kfDone) { S.result._kfDone = true; return this.kickFoulCall(S.result, () => this.playDone()); }
    const R = S.result, M = this.M;
    document.getElementById('banner').classList.add('hidden');
    if (S.user) M.stam = U.clamp(S.user.stamina, 0.05, 1);
    if (R.scramble) M.userScrambles = (M.userScrambles || 0) + 1;
    document.getElementById('playclock').classList.add('hidden');
    R.time = 0; // the clock already ran live during the play
    if (S.carrier) R.endY = S.carrier.y;
    if (S.kind === 'scrimmage' && M.two) { this.resolveTry(M.two.side, 'two', R); this.afterPlay(); return; }   // v34 live 2-point try
    if (S.kind === 'scrimmage') this.learnFrom(S);
    if (S.kind === 'scrimmage') {
      const before = M.mark; this.applyResult(R);
      const fd = !R.penalty && M.down === 1 && M.mark !== before;
      M.clockRunning = !this.untimed() && !this.clockStops(R, fd); if (M.clockRunning) this.tick(this.huddleBurn()); // huddle / walk-up (tempo); college / HS OT is untimed
      this.aiTimeout();
    }
    else if (S.kind === 'pat') { this.addStats(R.stats); M.grades.push(R.grade); this.resolveTry('us', 'kick', R); }
    else if (S.kind === 'fg' && R.kickAccepted) { M.grades.push(R.grade); M.clockRunning = false; this.log(M.usAbbr + ' ' + R.desc.toLowerCase()); this.applyEnf(R.kickAccepted, 'them'); }
    else if (S.kind === 'fg') { this.addStats(R.stats); M.grades.push(R.grade); M.clockRunning = false; if (R.good) { M.score.us += 3; this.scoreEv('us', 'fg_good', 3); this.log(M.usAbbr + ' ' + R.dist + '-yd FG GOOD'); M.kickoffPending = true; M.kicking = 'us'; M.down = 1; } else { this.log(M.usAbbr + ' ' + R.dist + '-yd FG ' + (R.blocked ? 'BLOCKED' : 'no good')); this.give('them', Math.max(20, 107 - M.ballOn)); } }
    else if (S.setup.userSide === 'D' && (S.kind === 'kickoff' || S.kind === 'punt')) {   // the user returned it
      const st = { [S.kind === 'punt' ? 'prRet' : 'krRet']: R.fc || R.retYds == null && !R.retTD ? 0 : 1, [S.kind === 'punt' ? 'prYds' : 'krYds']: R.retYds || 0 };
      this.addStats(st); M.grades.push(R.retTD ? 99 : U.clamp(100 - (R.grade || 60), 20, 95)); M.kickoffPending = false; M.koAdj = null; M.clockRunning = false;
      if (R.retTD) this.scoreTD('us', 'st_td');
      else if (R.kickTeamBall != null) { this.give('them', R.kickTeamBall); this.log(M.oppAbbr + ' · ' + R.desc.toLowerCase()); }
      else { this.give('us', R.retSpot >= 100 ? 20 : 100 - R.retSpot); this.log((S.kind === 'punt' ? 'Punt' : 'Kickoff') + ' · ' + R.desc.toLowerCase()); }
    }
    else if (S.kind === 'punt') { this.addStats(R.stats); M.grades.push(R.grade); M.clockRunning = false;
      if (R.retTD) { this.give('them', 99); this.scoreTD('them', 'st_td'); }
      else if (R.kickTeamBall != null) { this.give('us', R.kickTeamBall); this.log(M.usAbbr + ' · ' + R.desc.toLowerCase()); }
      else { this.give('them', R.retSpot >= 100 ? 20 : 100 - R.retSpot); this.log(M.usAbbr + ' ' + R.desc.toLowerCase()); } }
    else if (S.kind === 'kickoff') { this.addStats(R.stats); M.grades.push(R.grade); M.kickoffPending = false; M.koAdj = null; M.clockRunning = false; if (R.retTD) { this.give('them', 99); this.scoreTD('them', 'st_td'); } else { this.give('them', R.retSpot === 80 && /TOUCHBACK/.test(R.desc) ? M.tb : 100 - R.retSpot); this.log('Kickoff · ' + R.desc.toLowerCase()); } }
    this.afterPlay();
  },
  afterPlay() { this.renderBug(); this.saveMid(); this.advance(); },
  saveMid() { this.C.currentMatch = this.M; SAVE.autosave(this.C); },

  // ---------- overlays ----------
  banner(R) {
    const el = document.getElementById('banner'); this.bannerOn = true;
    const big = R.td || R.defTD || R.turnover || R.safety || (R.good && R.kind !== 'scrimmage') || (R.conv && (R.conv.good || R.conv.def2));
    el.className = 'banner' + (big ? ' big' : '') + (R.conv ? ' conv' + (R.conv.good ? ' good' : ' fail') : '');
    if (big) RN.hype = 1; else if (R.yards >= 15) RN.hype = 0.6;
    this.crowdReact(R);
    el.innerHTML = `<div class="b-main">${U.esc(R.desc)}</div>${R.grade != null && R.kind !== 'kickoff' || R.kind === 'kickoff' ? `<div class="b-grade">PLAY GRADE <b>${R.grade}</b></div>` : ''}`;
  },
  flash(t) {
    const el = document.getElementById('flash'); el.textContent = t; el.classList.remove('hidden'); el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    clearTimeout(this._ft); this._ft = setTimeout(() => el.classList.add('hidden'), 1400);
  },
  pulseChip() {
    const M = this.M, v = this.pulse(), away = !M.home;
    return `<div class="pulse-chip ${v >= 60 ? 'hot' : ''}"><span>STADIUM PULSE · ${this.pulseLabel(v)}</span><div class="pbar"><div style="width:${v}%"></div></div><small>${away ? (v >= 40 ? 'Road crowd: throws, catches and kicks get harder' + (this.pos() === 'QB' ? ', routes shake' : '') : 'Road crowd is quiet') : (v >= 40 ? 'Your crowd is rattling the opponent' : 'Home crowd')}</small></div>`;
  },
  renderBug() {
    const M = this.M; if (!M) return; if (typeof RTGUI !== 'undefined') RTGUI.hud(this); let { dd, spot } = this.situation();
    if (M.patPending && !M.two) { dd = 'TRY'; spot = 'KICK OR TWO'; } else if (M.kickoffPending) { dd = 'KICKOFF'; spot = this.abbr(M.kicking) + ' ' + M.kickFrom; }
    const bug = document.getElementById('scorebug');
    const team = (t) => { const us = t === 'us'; const c = us ? M.usCol[0] : M.oppCol[0], rk = us ? M.usRank : M.oppRank; const to = (M.to || { us: 3, them: 3 })[t]; return `<div class="sb-team${M.poss === t ? ' has' : ''}" style="--tc:${c}"><span class="sb-abbr">${rk ? `<small class="sb-rk">${rk}</small>` : ''}${us ? M.usAbbr : M.oppAbbr}</span><span class="sb-score">${M.score[t]}</span>${M.poss === t ? '<i class="sb-poss"></i>' : ''}<i class="sb-to">${'<u></u>'.repeat(Math.max(0, to))}${'<u class="x"></u>'.repeat(Math.max(0, 3 - to))}</i></div>`; };
    const away = M.home ? 'them' : 'us', home = M.home ? 'us' : 'them';
    const pv = this.pulse();
    bug.innerHTML = `${team(away)}${team(home)}<div class="sb-pulse" title="Stadium Pulse"><small>PULSE</small><div class="pbar v"><div style="height:${pv}%;background:${pv >= 80 ? '#ff4d6d' : pv >= 60 ? '#ff9f1c' : '#ffd23f'}"></div></div></div><div class="sb-q">${M.flow && M.flow.ot ? (M.flow.ot > 1 ? M.flow.ot : '') + 'OT' : U.ord(Math.min(M.q, 4)).toUpperCase()}<b id="sbClock">${this.untimed() ? '—' : U.clock(Math.ceil(M.clock))}</b></div><div class="sb-pulse"><small>GAS</small><div class="pbar v"><div style="height:${Math.round(this.stam() * 100)}%;background:${this.stam() < 0.35 ? '#ff4d6d' : '#3ddc84'}"></div></div></div><div class="sb-dd">${dd}<small>${spot}</small></div>`;
  },
  pause() {
    this.paused = true; const el = document.getElementById('pause');
    el.innerHTML = `<div class="pm"><h2>PAUSED</h2><button data-a="resume">Resume</button><button data-a="cams">Camera</button><button data-a="controls">Controls</button><button data-a="sim">Sim to end of game</button><button data-a="quit">Save &amp; exit to hub</button><p class="hint">Mid-game progress is saved between snaps.</p></div>`;
    el.classList.remove('hidden');
    el.onclick = (e) => {
      const a = e.target.dataset.a; if (!a) return;
      if (a === 'resume') { el.classList.add('hidden'); this.paused = false; }
      if (a === 'controls') UI.controlsModal();
      if (a === 'cams') { UI.modal(`<h3>CAMERA</h3><div class="cam-box">${CAMUI.panel()}</div><div class="row"><button class="btn" data-m="close">Done</button></div>`); const mb = document.getElementById('modal'); if (mb && !mb._cam) { mb._cam = true; CAMUI.bind(mb); } }
      if (a === 'sim') { el.classList.add('hidden'); this.paused = false; cancelAnimationFrame(this.raf); this.M.simGame = true; document.getElementById('presnap').classList.add('hidden'); this.advance(); }
      if (a === 'quit') { AUDIO.silenceBeds(); this.stopJumble(); el.classList.add('hidden'); this.paused = false; cancelAnimationFrame(this.raf); IN.active = false; this.saveMid(); UI.show('hub'); if (this.C.tutorial) { TUTORIAL.exit(); return; } CAREER.hub(); }
    };
  },
  finish() {
    AUDIO.silenceBeds();
    cancelAnimationFrame(this.raf); IN.active = false; this.hidePanels();
    const M = this.M; this.C.currentMatch = null;
    if (this.onDone) this.onDone(M); else CAREER.postGame(M);
  },
};
