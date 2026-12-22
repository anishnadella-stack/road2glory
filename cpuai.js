'use strict';
// =====================================================================
//  CPUAI (v34) — situational football decisions and tendency learning for CPU teams.
//   · fourthDown: go / field goal / punt from field position, distance, score, clock, kicker range and the OT format
//   · timeouts: when a CPU defence stops the clock, when an offence saves them
//   · TEND: tracks what the opponent's play-caller actually showed (run/pass by down & distance, run direction,
//     formation, target, red zone / 3rd down habits) and turns it into gradual, difficulty-scaled defensive adjustments.
//     It only ever sees plays after they were run — never the call being made.
// =====================================================================
const CPUAI = {
  // ctx: { level, ballOn, toGo, q, clock, diff (offence − defence), kickRange (max FG yards), flow, otSide, aggr (0..1) }
  fourthDown(c) {
    const fg = 100 - c.ballOn + 17, inRange = fg <= c.kickRange, aggr = c.aggr == null ? 0.5 : c.aggr, F = c.flow;
    const R = typeof GAMEFLOW !== 'undefined' ? GAMEFLOW.rules(c.level) : { otType: 'college' };
    if (F && F.ot) {
      if (R.otType !== 'nfl') {
        const second = F.otTurn % 2 === 1;   // the 2nd team of the period knows what it needs
        if (second) {
          if (c.diff < -3) return 'go';                       // down 4+: a field goal can't save it
          return inRange ? 'fg' : 'go';                        // down 3 ties, down 1-2 / tied wins
        }
        if (F.shootout) return 'go';
        return inRange && !(c.toGo <= 1 && c.ballOn >= 95) ? 'fg' : 'go';   // never punt in college / HS OT
      }
      // NFL OT: a field goal wins in sudden death; on the first possession it's worth taking when in range
      if (F.sudden && inRange) return 'fg';
      if (inRange && fg <= 50) return 'fg';
      if (c.ballOn >= 60 && c.toGo <= 3) return 'go';
    }
    const late = c.q >= 4, secs = c.clock, d = c.diff;
    // end of game: trailing teams keep the ball when a punt can't get it back
    if (late && d < 0) {
      const scores = d >= -3 ? 1 : d >= -8 ? 1 : d >= -11 ? 2 : 3;   // possessions needed (FG / TD / TD+FG …)
      if (d >= -3 && inRange && (secs < 60 || c.toGo > 3)) return 'fg';
      if (secs < 120 * scores || (secs < 300 && scores >= 2)) return c.toGo <= 15 ? 'go' : inRange && d >= -3 ? 'fg' : 'go';
      if (secs < 420 && c.toGo <= 4 && c.ballOn >= 40) return 'go';
    }
    if (late && d > 0 && secs < 120) return inRange ? 'fg' : 'punt';   // protect the lead, make them drive the length
    if (c.q === 2 && secs < 8 && inRange) return 'fg';
    // normal downs: short yardage in plus territory goes for it more the more aggressive the coach (difficulty)
    if (c.toGo <= 1 && c.ballOn >= 50 - 15 * aggr) return 'go';
    if (c.toGo <= 1 && c.ballOn >= 92) return 'go';                 // 4th & goal from the 1: punch it in
    if (inRange) return c.toGo <= 2 && aggr > 0.6 && c.ballOn >= 60 && c.ballOn < 85 ? 'go' : 'fg';
    if (c.toGo <= 2 && c.ballOn >= 45) return 'go';
    if (c.toGo <= 4 && c.ballOn >= 62 - 6 * aggr) return 'go';       // the dead zone: too far to kick, too close to punt
    return 'punt';
  },
  // should the CPU defence call timeout now? (trailing late, opponent clock running, saving the ball for itself)
  defTimeout(c) {
    if (!(c.to > 0) || !c.running) return false;
    if (c.q === 2 && c.clock <= 75 && c.offBallOn <= 45 && c.down >= 3) return true;
    return c.q >= 4 && c.diff < 0 && c.diff >= -16 && c.clock <= 150 + 40 * (c.to - 1);
  },
  // the offence's hurry-up / clock management: 'hurry' | 'chew' | 'normal'
  tempo(c) {
    const late = c.q >= 4 && c.clock <= 300;
    if (late && c.diff < 0) return 'hurry';
    if (c.q === 2 && c.clock <= 120 && c.ballOn >= 20) return 'hurry';
    if (late && c.diff > 0) return 'chew';
    return 'normal';
  },
  // ---------------------------------------------------------------- tendencies
  // one tracker per opposing play-caller per game. Counts decay (old habits fade), and the CPU only adjusts once a
  // pattern is real for its difficulty: Freshman needs a big sample and reacts little; Heisman learns fast, still capped.
  TEND: {
    create() { return { n: 0, rp: { '1': [0, 0], '2': [0, 0], '3s': [0, 0], '3l': [0, 0], rz: [0, 0] }, dir: [0, 0, 0], form: {}, tgt: {}, deep: [0, 0] }; },
    key(down, toGo, ballOn) { return ballOn >= 80 ? 'rz' : down === 3 || down === 4 ? (toGo <= 3 ? '3s' : '3l') : String(Math.min(2, down)); },
    // record a play AFTER it was run: { down, toGo, ballOn, type: 'run'|'pass', dir: -1|0|1 (run side, offence view), form, target slot, deep }
    see(T, p) {
      if (!T || !p) return; const k = 0.94;   // decay per play: about the last 15-20 plays matter
      for (const s in T.rp) { T.rp[s][0] *= k; T.rp[s][1] *= k; } T.dir = T.dir.map((v) => v * k); for (const f in T.form) T.form[f] *= k; for (const t in T.tgt) T.tgt[t] *= k; T.deep[0] *= k; T.deep[1] *= k;
      const b = T.rp[this.key(p.down, p.toGo, p.ballOn)]; b[p.type === 'run' ? 0 : 1] += 1; T.n++;
      if (p.type === 'run' && p.dir != null) T.dir[p.dir + 1] += 1;
      if (p.form) T.form[p.form] = (T.form[p.form] || 0) + 1;
      if (p.type === 'pass' && p.target) T.tgt[p.target] = (T.tgt[p.target] || 0) + 1;
      if (p.type === 'pass') T.deep[p.deep ? 1 : 0] += 1;
    },
    // what the CPU believes about the next play in this situation, shrunk toward neutral by sample size and difficulty.
    // learn: 0 (Freshman) .. 1 (Heisman). Returns { pass (0..1 lean), runSide (-1..1), target slot | null, conf (0..1) }
    read(T, down, toGo, ballOn, learn) {
      if (!T) return { pass: 0.5, runSide: 0, target: null, conf: 0 };
      const b = T.rp[this.key(down, toGo, ballOn)], n = b[0] + b[1], prior = 8 - 5 * learn;   // pseudo-plays of "no idea"
      const pass = (b[1] + prior * 0.5) / (n + prior), conf = n / (n + prior) * (0.35 + 0.65 * learn);
      const dn = T.dir[0] + T.dir[2] + T.dir[1] + prior, runSide = (T.dir[2] - T.dir[0]) / dn;
      let target = null, top = 0, tot = 0; for (const s in T.tgt) { tot += T.tgt[s]; if (T.tgt[s] > top) { top = T.tgt[s]; target = s; } }
      const tShare = tot ? top / (tot + prior * 0.6) : 0;
      return { pass, runSide, target: tShare > 0.42 - 0.08 * learn ? target : null, tShare, conf };
    },
  },
  // turn a read into a defensive call bias: returns weights the play caller multiplies into its call menu
  defBias(read, learn) {
    const k = read.conf * (0.55 + 0.45 * learn), lean = (read.pass - 0.5) * 2 * k;   // −1 (run) .. +1 (pass), capped by confidence
    return { pass: lean, runSide: read.runSide * k, bracket: read.target && k > 0.25 ? read.target : null };
  },
  // a defensive call for the CPU, nudged by what it has learned: run-heavy → run-stopping calls / box shaded,
  // pass-heavy → coverage / deeper safeties, a favourite target → bracket help. Returns { call, adj, bracket }
  defense(base, read, learn, sit) {
    const b = this.defBias(read, learn), adj = {}; let call = base;
    const RUNCALLS = ['C1', 'C3', 'SB', 'MIKE', 'DBLA', 'C0', 'OLB'], PASSCALLS = ['C3M', 'C4M', 'C2M', 'C2', 'C4', 'C6', 'PALM', 'FZ'];
    const lean = b.pass, pick = (L) => L[Math.floor(Math.random() * L.length)];
    if (!sit || !sit.forced) {
      if (lean < -0.2 && Math.random() < -lean * 0.9) call = pick(RUNCALLS);
      else if (lean > 0.2 && Math.random() < lean * 0.9) call = sit && sit.long && Math.random() < 0.35 ? pick(['C0', 'CBB', 'FZ', 'DELAY']) : pick(PASSCALLS);
    }
    if (lean < -0.3) { adj.lb = 'tight'; adj.safety = 'shallow'; } else if (lean > 0.35) { adj.lb = 'deep'; adj.safety = 'deep'; }
    if (Math.abs(b.runSide) > 0.18 && lean < 0.25) adj.slide = Math.sign(b.runSide);
    return { call, adj, bracket: b.bracket && lean > -0.2 ? b.bracket : null, lean };
  },
  // the CPU offence reads the user's defence the same way: blitz-happy → quick throws / screens; soft zone → runs and underneath
  offBias(TD, learn) {
    if (!TD || TD.n < 3) return null; const k = Math.min(1, TD.n / (TD.n + 8 - 5 * learn)) * (0.4 + 0.6 * learn);
    return { quick: TD.blitz / TD.n * k, deep: TD.man / TD.n * k * 0.6, run: (TD.zone / TD.n - 0.5) * k };
  },
  seeDef(TD, call) {
    if (!TD) return; const D = typeof DEF_CALLS !== 'undefined' ? DEF_CALLS.find((d) => d.id === call) : null; const k = 0.94;
    TD.blitz *= k; TD.man *= k; TD.zone *= k; TD.n = TD.n * k + 1;
    const cat = D ? D.cat : ''; if (cat === 'blitz' || /C0|SB|MIKE|DBLA|OLB|CBB|EDGE|DELAY|FZ/.test(call)) TD.blitz += 1; if (cat === 'man' || /^C[01]$|C2M/.test(call)) TD.man += 1; if (cat === 'zone' || /C3|C4|C6|C2$|PALM|PREV/.test(call)) TD.zone += 1;
  },
  learnOf(diffName) { return { Freshman: 0.1, Varsity: 0.4, 'All-American': 0.7, Heisman: 1 }[diffName] != null ? { Freshman: 0.1, Varsity: 0.4, 'All-American': 0.7, Heisman: 1 }[diffName] : 0.4; },
};
