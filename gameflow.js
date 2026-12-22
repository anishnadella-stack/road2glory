'use strict';
// =====================================================================
//  GAMEFLOW (v34) — the game-flow rules shared by career (match.js), franchise (fr_sim.js / fr_play.js) and 1v1 (mp.js).
//
//  Each mode keeps its own game record (career M, 1v1 G, franchise G) and asks GAMEFLOW what the rules say:
//    · rulesets: NFL / college / high school (try spots, OT format, OT timeouts, who may score on a try, play clock)
//    · periods: end of regulation → final or overtime, OT period plans, OT possession bookkeeping, sudden death, ties
//    · the try after a touchdown: kick or two allowed / forced / skipped, who scores what, CPU choice from a 2-point chart
//    · explicit flow states with legal transitions (kickoff → scrimmage → try → …) and guards against contradictory states
//      (a snap during a review, a timeout charged twice in one dead ball, a result applied twice, a game ending with a try owed)
//    · kneel-down math and the clock facts the CPU uses
//  State lives in a small `flow` object inside the mode's record, so it saves with it and survives a reload or a resync.
//  Sides are plain strings chosen by the mode ('us'/'them', 'A'/'B', 'H'/'A').
//  Sources (Dec 2026): NFL 2025 OT rule (10-min period, both teams possess, safety on the first possession wins, postseason
//  15-min periods / no ties); NCAA OT (25-yard line, 2-point try forced from the 2nd OT, alternating 2-point plays from the
//  3rd OT, 1 timeout per period, defence may score on a try); NFHS (10-yard line, first down only by penalty, never forced to
//  go for two, the ball is dead when the defence gains possession on a try or in OT, no try when the winner is decided).
// =====================================================================
const GAMEFLOW = {
  RULES: {
    nfl: { name: 'NFL', kickFrom: 85, twoFrom: 98, otType: 'nfl', otLen: 600, otPostLen: 900, otTO: 2, otPostTO: 3, twoMin: true, playClock: 40, defTry: true, deadOnChangeTry: false, deadOnChangeOT: false, toPerHalf: 3 },
    college: { name: 'College', kickFrom: 97, twoFrom: 97, otType: 'college', otStart: 75, otTO: 1, force2From: 2, shootoutFrom: 3, playClock: 40, defTry: true, deadOnChangeTry: false, deadOnChangeOT: false, toPerHalf: 3 },
    hs: { name: 'High school', kickFrom: 97, twoFrom: 97, otType: 'hs', otStart: 90, otTO: 1, force2From: 99, playClock: 40, defTry: false, deadOnChangeTry: true, deadOnChangeOT: true, toPerHalf: 3 },
  },
  rules(level) { return this.RULES[level] || this.RULES.college; },
  // legal flow transitions. 'live' is a snap in progress; 'review' a replay review; 'break' quarter / half / OT intermission
  NEXT: {
    pregame: ['kickoff', 'scrimmage', 'live', 'try', 'break', 'final', 'review'],   // a game resumed from an older save starts here
    kickoff: ['live', 'scrimmage', 'try', 'break', 'final', 'kickoff'],
    scrimmage: ['live', 'scrimmage', 'kickoff', 'try', 'break', 'final', 'review'],
    live: ['review', 'scrimmage', 'kickoff', 'try', 'break', 'final', 'live'],
    review: ['scrimmage', 'kickoff', 'try', 'break', 'final', 'live'],
    try: ['live', 'kickoff', 'scrimmage', 'break', 'final', 'try'],
    break: ['kickoff', 'scrimmage', 'try', 'final', 'break'],
    final: ['final'],
  },
  create(level, opts) {
    opts = opts || {};
    return { v: 1, level, post: !!opts.post, state: 'pregame', ot: 0, otFirst: null, otTurn: 0, otHad: {}, sudden: false, shootout: false, tryFor: null, dead: 0, toWin: {}, review: false, applied: [], bad: [] };
  },
  // a game saved before v34 (no flow) gets one built from what its record shows
  adopt(M, level) {
    if (!M) return null;
    if (!M.flow) {
      M.flow = this.create(level || M.level || 'college', { post: !!M.post });
      M.flow.state = M.over ? 'final' : M.patPending ? 'try' : M.kickoffPending ? 'kickoff' : 'scrimmage';
      if (M.patPending) M.flow.tryFor = M.patPending;
    }
    return M.flow.state;
  },
  // move the flow to a new state; an illegal move is recorded (tests assert none happen) and still applied so play goes on
  go(F, next, why) {
    if (!F) return;
    const ok = (this.NEXT[F.state] || []).includes(next);
    if (!ok) { F.bad.push(F.state + '→' + next + (why ? ' (' + why + ')' : '')); if (F.bad.length > 20) F.bad.shift(); if (typeof console !== 'undefined' && this.debug) console.warn('GAMEFLOW illegal', F.state, '→', next, why || ''); }
    F.state = next;
  },
  // ---------------------------------------------------------------- guards
  canSnap(F) { return !!F && !F.review && F.state !== 'final' && F.state !== 'break' && F.state !== 'live'; },
  beginReview(F) { if (!F) return false; if (F.review) return false; F.review = true; this.go(F, 'review', 'replay review'); return true; },
  endReview(F, next) { if (!F) return; F.review = false; this.go(F, next || 'scrimmage', 'review over'); },
  // every play result carries an id; the same result can never be applied twice (a resent packet, a double click, a resync)
  applyOnce(F, id) {
    if (!F || id == null) return true;
    if (F.applied.includes(id)) return false;
    F.applied.push(id); if (F.applied.length > 12) F.applied.shift(); return true;
  },
  deadBall(F) { if (F) F.dead++; },
  // one timeout per team per dead ball, and only when the team has one left and the flow allows it
  useTimeout(F, to, side) {
    if (!to || !(to[side] > 0)) return false;
    if (F) {
      if (F.review || F.state === 'live' || F.state === 'final') return false;
      if (F.toWin[side] === F.dead) return false;
      F.toWin[side] = F.dead;
    }
    to[side]--; return true;
  },
  // ---------------------------------------------------------------- the try after a touchdown
  // what the scoring team may do: kick (1) and/or run a play (2), from where; null = no try (game decided / NFL walk-off)
  tryOptions(F, sc, side, other, clockOut) {
    const R = this.rules(F.level);
    if (F.ot && R.otType === 'nfl' && F.sudden) return null;   // NFL sudden death: the touchdown ended it
    const diff = (sc[side] || 0) - (sc[other] || 0);
    // no try when the winner is already decided: time is out in the 4th quarter (or a college / HS OT possession that
    // cannot change the order) and the try could not change the result
    if (clockOut && !F.ot && Math.abs(diff) > 2) return null;
    if (F.ot && R.otType !== 'nfl' && F.otTurn % 2 === 1 && diff > 0) return null;   // 2nd team of an OT period goes ahead with the touchdown: that wins it
    const shoot = F.shootout;
    const kick = !shoot && !(R.force2From && F.ot >= R.force2From);
    return { kick, two: true, kickFrom: R.kickFrom, twoFrom: R.twoFrom, forced: !kick };
  },
  // points for a try: 1 kick, 2 play; a defensive return to the other end zone scores 2 for the defence where allowed
  tryPoints(F, kind, R) {
    const RR = this.rules(F.level);
    if (kind === 'kick') return { off: R && R.good ? 1 : 0, def: 0 };
    if (R && R.conv) return { off: R.conv.good ? 2 : 0, def: R.conv.def2 && RR.defTry ? 2 : 0 };   // v35: engine-classified try
    if (R && R.defTD) return { off: 0, def: RR.defTry ? 2 : 0 };   // results built before v35 / by hand
    return { off: R && R.td && !R.turnover ? 2 : 0, def: 0 };
  },
  // CPU try choice. Late in the 4th quarter (or OT) the 2-point chart decides, by the margin after the touchdown;
  // earlier it kicks unless the kick is a poor bet for this kicker. Deterministic (no dice).
  cpuTry(F, opts) {
    const o = opts || {}, R = this.rules(F.level);
    if (F.shootout || (R.force2From && F.ot >= R.force2From)) return 'two';
    const d = o.diff;   // scoring team's margin after the 6 points, before the try
    if (F.ot) return o.aggressive && d === -1 ? 'two' : 'kick';   // in OT a kick that ties keeps the game going; only an aggressive coach goes for the win from one down
    const late = o.q >= 4 && o.clock <= 600, veryLate = o.q >= 4 && o.clock <= 180;
    if (late) {
      if ([-2, -5, -9, -10, -12, -13, -16, -17, -18].includes(d)) return 'two';
      if ([1, 4, 5, 12, 15, 19].includes(d) && !(veryLate && d === 4)) return 'two';
      if (veryLate && d === -1) return o.aggressive ? 'two' : 'kick';
    }
    if (o.kickPct != null && o.kickPct < 0.7) return 'two';
    return 'kick';
  },
  // ---------------------------------------------------------------- end of regulation and overtime
  // plan for the end of the 4th quarter: { final } or { ot, mode: 'kickoff' | 'drives', clock, timeouts, start }
  endOfRegulation(F, sc, sides) {
    const R = this.rules(F.level), [a, b] = sides;
    if (sc[a] !== sc[b]) { this.go(F, 'final', 'regulation over'); return { final: true }; }
    return this.openOT(F, sides);
  },
  openOT(F, sides, firstSide) {
    const R = this.rules(F.level);
    F.ot = (F.ot || 0) + 1; F.otTurn = 0; F.otHad = {}; F.sudden = F.sudden && R.otType === 'nfl';
    this.go(F, 'break', 'overtime ' + F.ot);
    if (R.otType === 'nfl') {
      // one 10-minute period in the regular season (ties possible), 15-minute periods in the postseason until there is a winner
      if (F.ot === 1) F.otFirst = firstSide || null;
      return { ot: F.ot, mode: 'kickoff', clock: F.post ? R.otPostLen : R.otLen, timeouts: F.post ? R.otPostTO : R.otTO, receive: F.otFirst };
    }
    // college / HS: one possession each per period from the 25 / the 10; the first team alternates by period
    if (F.ot === 1) F.otFirst = firstSide || sides[0];
    else F.otFirst = F.otFirst === sides[0] ? sides[1] : sides[0];
    F.shootout = R.shootoutFrom && F.ot >= R.shootoutFrom;
    return { ot: F.ot, mode: F.shootout ? 'shootout' : 'drives', first: F.otFirst, start: F.shootout ? R.twoFrom : R.otStart, clock: 0, timeouts: R.otTO };
  },
  // a possession in OT ended (after its try, a field goal try, a turnover, downs, a punt). Returns { over, winner, tie, next, plan }
  otPossEnd(F, sc, sides, side) {
    const R = this.rules(F.level), [a, b] = sides;
    if (!F.ot) return { over: false };
    F.otHad[side] = (F.otHad[side] || 0) + 1; F.otTurn++;
    if (R.otType === 'nfl') {
      const both = F.otHad[a] && F.otHad[b];
      if (both) F.sudden = true;
      if (both && sc[a] !== sc[b]) { this.go(F, 'final', 'OT decided'); return { over: true, winner: sc[a] > sc[b] ? a : b }; }
      return { over: false };   // the normal flow continues (kickoff after a score, takeover after a turnover / punt)
    }
    // college / HS
    if (F.otTurn % 2 === 0) {
      if (sc[a] !== sc[b]) { this.go(F, 'final', 'OT decided'); return { over: true, winner: sc[a] > sc[b] ? a : b }; }
      return { over: false, plan: this.openOT(F, sides) };
    }
    const next = side === a ? b : a;
    return { over: false, next, start: F.shootout ? R.twoFrom : R.otStart };
  },
  // a score during NFL overtime: safety by the defence on the first possession, or any score once both teams have possessed, ends it
  otScore(F, sc, sides, scoringSide, kind, firstPossession) {
    const R = this.rules(F.level), [a, b] = sides;
    if (!F.ot || R.otType !== 'nfl') return { over: false };
    if (kind === 'safety' && firstPossession) { this.go(F, 'final', 'OT safety'); return { over: true, winner: scoringSide }; }
    if (F.sudden && sc[a] !== sc[b]) { this.go(F, 'final', 'OT sudden death'); return { over: true, winner: sc[a] > sc[b] ? a : b }; }
    return { over: false };
  },
  // a college / HS overtime possession: a defensive touchdown (college) or a safety ends the game for the defence
  otDefScore(F, kind) {
    const R = this.rules(F.level); if (!F.ot || R.otType === 'nfl') return false;
    return kind === 'safety' || (kind === 'defTD' && !R.deadOnChangeOT);
  },
  // the NFL OT clock ran out: regular season ends tied (if still level), postseason starts another period
  otClockOut(F, sc, sides) {
    const R = this.rules(F.level), [a, b] = sides;
    if (sc[a] !== sc[b]) { this.go(F, 'final', 'OT clock'); return { over: true, winner: sc[a] > sc[b] ? a : b }; }
    if (!F.post) { this.go(F, 'final', 'OT tie'); return { over: true, tie: true }; }
    return { over: false, plan: this.openOT(F, sides) };
  },
  // OT in college / HS: no clock; a first down in HS only by penalty (the series is 4 downs from the 10)
  otDowns(F) { const R = this.rules(F.level); return F.ot && R.otType === 'hs' ? { goal: true, firstDownByPenaltyOnly: true } : null; },
  // ---------------------------------------------------------------- kneel-downs and clock facts
  // can the offence end the game with kneels? clock = seconds left, oppTO = defence timeouts, running = clock running now
  kneelOut(level, clock, down, oppTO, running) {
    const pc = this.rules(level).playClock; let t = clock, to = oppTO, run = running, n = 0;
    for (let d = down; d <= 4; d++) {
      if (run) t -= pc - 1;            // let the play clock run down before the snap
      if (t <= 0) return { ok: true, kneels: n };
      t -= 2; n++;                     // the kneel itself
      if (t <= 0) return { ok: true, kneels: n };
      if (to > 0) { to--; run = false; } else run = true;   // the defence stops it with a timeout if it has one
    }
    return { ok: false, kneels: n, left: Math.max(0, t) };
  },
  // ---------------------------------------------------------------- invariants
  // contradictory states that must never exist; returns a list of problems (empty = fine). Works on career M, 1v1 G,
  // franchise G with a small accessor: { score:{side:n}, to:{side:n}, down, toGo, ballOn, q, clock, try:bool, kickoff:bool, over }
  check(x) {
    const out = [];
    for (const s in x.score || {}) { const v = x.score[s]; if (!(v >= 0) || v !== Math.floor(v)) out.push('score ' + s + '=' + v); }
    for (const s in x.to || {}) { const v = x.to[s]; if (!(v >= 0 && v <= 3)) out.push('timeouts ' + s + '=' + v); }
    if (x.down != null && !(x.down >= 1 && x.down <= 4)) out.push('down ' + x.down);
    if (x.ballOn != null && !(x.ballOn >= 1 && x.ballOn <= 99)) out.push('ballOn ' + x.ballOn);
    if (x.toGo != null && x.ballOn != null && !(x.toGo >= 1 && x.ballOn + x.toGo <= 100)) out.push('toGo ' + x.toGo + ' at ' + x.ballOn);
    if (x.clock != null && x.clock < 0) out.push('clock ' + x.clock);
    if (x.try && x.kickoff) out.push('try and kickoff both pending');
    if (x.over && x.try) out.push('game over with a try owed');
    if (x.flow && x.flow.bad && x.flow.bad.length) out.push('illegal transitions: ' + x.flow.bad.join(', '));
    return out;
  },
};

// =====================================================================
//  SCOREEV (v35) — one classification of every scoring outcome, used by every consumer (score, scorebug, banner,
//  announcer, celebrations, replays, momentum, play-by-play, stats). A touchdown and the try after it are different
//  events: the try is xp_* or two_* and is never a touchdown.
// =====================================================================
const SCOREEV = {
  TYPES: {
    td: { pts: 6, td: true, label: 'TOUCHDOWN' },
    def_td: { pts: 6, td: true, def: true, label: 'DEFENSIVE TOUCHDOWN' },
    st_td: { pts: 6, td: true, label: 'RETURN TOUCHDOWN' },
    xp_good: { pts: 1, label: 'EXTRA POINT GOOD' },
    xp_miss: { pts: 0, label: 'EXTRA POINT NO GOOD' },
    two_good: { pts: 2, label: 'TWO-POINT CONVERSION GOOD' },
    two_fail: { pts: 0, label: 'TWO-POINT TRY FAILED' },
    def_two: { pts: 2, def: true, label: 'DEFENSIVE 2-POINT RETURN' },
    fg_good: { pts: 3, label: 'FIELD GOAL GOOD' },
    fg_miss: { pts: 0, label: 'FIELD GOAL NO GOOD' },
    safety: { pts: 2, def: true, label: 'SAFETY' },
  },
  // R: a play result. Returns the event type, or null when the play scored nothing and was not a try / kick at goal
  classify(R) {
    if (!R) return null;
    if (R.conv) return R.conv.good ? 'two_good' : R.conv.def2 ? 'def_two' : 'two_fail';
    if (R.kind === 'pat') return R.good ? 'xp_good' : 'xp_miss';
    if (R.kind === 'fg' && !R.retTD) return R.good ? 'fg_good' : 'fg_miss';
    if (R.retTD || R.kickTeamTD) return 'st_td';
    if (R.defTD) return 'def_td';
    if (R.td) return 'td';
    if (R.safety) return 'safety';
    return null;
  },
  pts(ev) { return ev && this.TYPES[ev] ? this.TYPES[ev].pts : 0; },
  isTD(ev) { return !!(ev && this.TYPES[ev] && this.TYPES[ev].td); },
  // a touchdown celebration plays for touchdowns only — never for a try, a field goal or a safety
  celebrates(R) { return this.isTD(this.classify(R)); },
  isTry(ev) { return /^(xp_|two_|def_two)/.test(ev || ''); },
  label(ev) { return ev && this.TYPES[ev] ? this.TYPES[ev].label : ''; },
  // announcer lines for each event (who = the scorer's name if known)
  call(ev, who) {
    const L = {
      td: [`Touchdown!`, `${who ? who + '! ' : ''}He's in! Touchdown!`, `Into the end zone! Six!`],
      def_td: [`The defense scores! Touchdown!`, `Pick six! Touchdown!`],
      st_td: [`Took it all the way! Touchdown!`],
      xp_good: [`Extra point is good.`], xp_miss: [`The extra point is no good!`],
      two_good: [`Two-point conversion is good!`, `${who ? who + ' ' : ''}gets in! The conversion is good!`, `They convert! Two points!`],
      two_fail: [`The two-point try fails!`, `Stopped short! No good on the conversion!`],
      def_two: [`Defense takes it back! Two points the other way!`],
      fg_good: [`The kick is good!`], fg_miss: [`No good!`], safety: [`Safety! Two points!`],
    }[ev] || [];
    return L;
  },
};
