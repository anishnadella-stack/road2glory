'use strict';
// =====================================================================================
//  PENALTIES — one catalog, three rule books (NFL / NCAA / NFHS), real enforcement.
//
//  * CAT: every foul with its own yardage, enforcement spot, automatic-first-down and
//    loss-of-down rules per level, whether it is a live-ball or dead-ball foul, and its
//    base occurrence rate *per opportunity* (see RATE_NOTES below for the statistical basis).
//  * Detection lives in the engine (engine.js calls PEN.flag only when the football
//    situation happens: a lineman moves before the snap, a defender grabs a receiver,
//    a rusher hits the passer after the release ...). Simulated snaps use PEN.simFouls.
//  * PEN.adjudicate builds every legal option (accept / decline / enforce on kickoff /
//    offset), values each with an expected-points model, and says who chooses and
//    whether a choice exists at all. PEN.finalize turns the chosen option into the
//    result the game applies (R.enf = new ball spot, down, distance).
// =====================================================================================
const PEN = {
  lv(level) { return level === 'nfl' ? 'nfl' : level === 'hs' ? 'hs' : 'col'; },
  L3: (nfl, col, hs) => ({ nfl, col, hs: hs === undefined ? col : hs }),
  // per-level frequency multiplier on top of the NFL per-opportunity rates (see RATE_NOTES)
  LEVEL_RATE: { nfl: 1, col: 0.92, hs: 1.15 },
  RATE_SCALE: 1, // global knob (settings may scale this)
};
{
  const L3 = PEN.L3, Y5 = L3(5, 5, 5), Y10 = L3(10, 10, 10), Y15 = L3(15, 15, 15), NO = L3(false, false, false), ALL = L3(true, true, true), PRO_COL = L3(true, true, false);
  // ph: pre (dead ball before the snap) | snap (live-ball foul at the snap, play continues) | live | post (dead ball after the play)
  // enf: prev | basic (3-and-1: offense fouls behind the basic spot from the foul spot; defense fouls from the end of a run beyond the line)
  //      | endRun (end of a completed pass/run beyond the line, else previous spot) | spot | pass (spot of the pass) | succ (succeeding spot)
  // rate.p is the NFL base probability per opportunity; rate.opp names the opportunity; tgt = 2024 NFL accepted per game (both teams)
  PEN.CAT = {
    fs: { n: 'FALSE START', side: 'O', ph: 'pre', y: Y5, enf: 'prev', af: NO, rate: { opp: 'offensive player in a set stance, per snap (OL .0033, TE .0022, backs/WR .0005)', p: 0.0035 }, tgt: 2.49 },
    dog: { n: 'DELAY OF GAME', side: 'O', ph: 'pre', y: Y5, enf: 'prev', af: NO, rate: { opp: 'AI-run snap (user QBs are judged by the real play clock)', p: 0.0055 }, tgt: 0.62 },
    doff: { n: 'OFFSIDE, DEFENSE', side: 'D', ph: 'snap', y: Y5, enf: 'prev', af: NO, rate: { opp: 'front-seven defender aligned on the ball, per snap', p: 0.00166 }, tgt: 0.57 },
    nzi: { n: L3('NEUTRAL ZONE INFRACTION', 'OFFSIDE, DEFENSE', 'ENCROACHMENT'), side: 'D', ph: 'pre', y: Y5, enf: 'prev', af: NO, rate: { opp: 'defensive lineman, per snap', p: 0.00055 }, tgt: 0.34 },
    enc: { n: 'ENCROACHMENT', side: 'D', ph: 'pre', y: Y5, enf: 'prev', af: NO, rate: { opp: 'defensive lineman, per snap', p: 0.00015 }, tgt: 0.12 },
    iform: { n: 'ILLEGAL FORMATION', side: 'O', ph: 'snap', y: Y5, enf: 'prev', af: NO, rate: { opp: 'offensive formation, per snap', p: 0.006 }, tgt: 0.43 },
    ishift: { n: 'ILLEGAL SHIFT', side: 'O', ph: 'snap', y: Y5, enf: 'prev', af: NO, rate: { opp: 'snap with a shifted player (motion/shift plays x2)', p: 0.0027 }, tgt: 0.26 },
    imot: { n: 'ILLEGAL MOTION', side: 'O', ph: 'snap', y: Y5, enf: 'prev', af: NO, rate: { opp: 'snap with a player in motion', p: 0.00105 }, tgt: 0.06 },
    d12: { n: 'TOO MANY MEN ON THE FIELD, DEFENSE', side: 'D', ph: 'snap', y: Y5, enf: 'prev', af: NO, rate: { opp: 'defensive substitution, per snap', p: 0.0013 }, tgt: 0.18 },
    oh: { n: 'HOLDING, OFFENSE', side: 'O', ph: 'live', y: Y10, enf: 'basic', af: NO, rate: { opp: 'beaten blocker grabbing near the ball (pass) / blocker whose man reaches the run lane (run)', p: 0.0206 }, tgt: 2.43 },
    iuhO: { n: 'ILLEGAL USE OF HANDS, OFFENSE', side: 'O', ph: 'live', y: L3(10, 10, 10), enf: 'basic', af: NO, rate: { opp: 'pass-pro rep lasting > 1s', p: 0.0004 }, tgt: 0.06 },
    opi: { n: 'OFFENSIVE PASS INTERFERENCE', side: 'O', ph: 'live', y: L3(10, 10, 15), enf: 'prev', af: NO, rate: { opp: 'contested catch where the receiver initiated contact', p: 0.059 }, tgt: 0.26 },
    idp: { n: 'INELIGIBLE MAN DOWNFIELD', side: 'O', ph: 'live', y: Y5, enf: 'prev', af: NO, rate: { opp: 'lineman beyond the legal depth when a pass crosses the line (NFL 1 yd, NCAA 3 yds, NFHS 2 yds)', p: 0.11 }, tgt: 0.26 },
    ig: { n: 'INTENTIONAL GROUNDING', side: 'O', ph: 'live', special: 'ground', af: NO, lod: ALL, rate: { opp: 'throw-away under pressure inside the tackle box with no eligible receiver nearby (NCAA/NFHS: unless outside the box and past the line)', p: 0.85 }, tgt: 0.13 },
    ifp: { n: 'ILLEGAL FORWARD PASS', side: 'O', ph: 'live', y: Y5, enf: 'pass', af: NO, lod: ALL, rate: { opp: 'passer entirely beyond the line of scrimmage at release', p: 0.95 }, tgt: 0.03 },
    itouch: { n: 'ILLEGAL TOUCHING', side: 'O', ph: 'live', y: L3(5, 0, 0), enf: 'prev', af: NO, lod: ALL, rate: { opp: 'receiver who stepped out of bounds is first to touch the pass', p: 0.9 }, tgt: 0.01 },
    ibb: { n: 'ILLEGAL BLOCK IN THE BACK', side: 'O', ph: 'live', y: Y10, enf: 'spot', af: NO, rate: { opp: 'downfield block made from behind on a run or return', p: 0.029 }, tgt: 0.14 },
    clip: { n: 'CLIPPING', side: 'O', ph: 'live', y: Y15, enf: 'spot', af: NO, pf: true, rate: { opp: 'block from behind at or below the waist (share of block-in-back opportunities)', p: 0.0005 }, tgt: 0.004 },
    chop: { n: 'CHOP BLOCK', side: 'O', ph: 'live', y: Y15, enf: 'basic', af: NO, pf: true, rate: { opp: 'second blocker arriving on an engaged run defender', p: 0.0007 }, tgt: 0.02 },
    urO: { n: 'UNNECESSARY ROUGHNESS, OFFENSE', side: 'O', ph: 'live', y: Y15, enf: 'basic', af: NO, pf: true, rate: { opp: 'block finished through the whistle on a run', p: 0.0018 }, tgt: 0.15 },
    fmO: { n: 'FACE MASK, OFFENSE', side: 'O', ph: 'live', y: Y15, enf: 'basic', af: NO, pf: true, rate: { opp: 'stiff arm thrown by the ball carrier', p: 0.0025 }, tgt: 0.07 },
    dpi: { n: 'PASS INTERFERENCE, DEFENSE', side: 'D', ph: 'live', special: 'dpi', af: PRO_COL, rate: { opp: 'catchable ball with a trailing/undercutting defender making contact before it arrives', p: 0.34 }, tgt: 1.13 },
    dh: { n: 'DEFENSIVE HOLDING', side: 'D', ph: 'live', y: L3(5, 10, 10), enf: 'basic', af: PRO_COL, rate: { opp: 'defender in phase-contact with a route runner before the throw / tackler grabbing a blocker on runs', p: 0.028 }, tgt: 0.73 },
    icon: { n: L3('ILLEGAL CONTACT', 'DEFENSIVE HOLDING', 'DEFENSIVE HOLDING'), side: 'D', ph: 'live', y: L3(5, 10, 10), enf: 'prev', af: PRO_COL, rate: { opp: 'contact with a receiver more than 5 yards downfield before the throw', p: 0.12 }, tgt: 0.21 },
    iuhD: { n: 'ILLEGAL USE OF HANDS, DEFENSE', side: 'D', ph: 'live', y: L3(5, 10, 10), enf: 'prev', af: PRO_COL, rate: { opp: 'pass-rush rep with a hand to the face (rush moves)', p: 0.0011 }, tgt: 0.19 },
    rtp: { n: 'ROUGHING THE PASSER', side: 'D', ph: 'live', y: Y15, enf: 'endRun', af: ALL, pf: true, rate: { opp: 'forcible hit on the passer after the release', p: 0.0217 }, tgt: 0.37 },
    ur: { n: 'UNNECESSARY ROUGHNESS', side: 'D', ph: 'live', y: Y15, enf: 'basic', af: PRO_COL, pf: true, rate: { opp: 'high-speed tackle (scaled by hit power)', p: 0.0031 }, tgt: 0.44 },
    fm: { n: 'FACE MASK', side: 'D', ph: 'live', y: Y15, enf: 'basic', af: PRO_COL, pf: true, rate: { opp: 'tackle attempt, per tackle', p: 0.0028 }, tgt: 0.23 },
    hc: { n: 'HORSE-COLLAR TACKLE', side: 'D', ph: 'live', y: Y15, enf: 'basic', af: PRO_COL, pf: true, rate: { opp: 'tackle made from behind on a runner', p: 0.009 }, tgt: 0.06 },
    late: { n: 'UNNECESSARY ROUGHNESS (LATE HIT)', side: 'D', ph: 'post', y: Y15, enf: 'succ', af: PRO_COL, pf: true, rate: { opp: 'defender arriving at speed as the runner steps out of bounds', p: 0.05 }, tgt: 0.1 },
    uc: { n: 'UNSPORTSMANLIKE CONDUCT', side: 'any', ph: 'post', y: Y15, enf: 'succ', af: NO, pf: true, rate: { opp: 'dead-ball taunting/fight after the whistle (more after big plays and scores)', p: 0.0012 }, tgt: 0.23 },
    taunt: { n: 'UNSPORTSMANLIKE CONDUCT (LIVE BALL)', side: 'O', ph: 'live', y: Y15, enf: 'spot', af: NO, pf: true, levels: ['col'], rate: { opp: 'NCAA only: runner taunting before crossing the goal line on a long TD', p: 0.015 }, tgt: 0 },
    rik: { n: 'RUNNING INTO THE KICKER', side: 'D', ph: 'live', y: Y5, enf: 'prev', af: NO, rate: { opp: 'rusher who missed the block attempt and slid into the kicker', p: 0.25 }, tgt: 0.02 },
    rtk: { n: 'ROUGHING THE KICKER', side: 'D', ph: 'live', y: Y15, enf: 'prev', af: ALL, pf: true, rate: { opp: 'same contact but forcible (share of kicker contacts)', p: 0.12 }, tgt: 0.02 },
    kci: { n: 'KICK CATCH INTERFERENCE', side: 'K', ph: 'live', y: Y15, enf: 'spot', af: NO, rate: { opp: 'cover man inside 1 yd of the returner before the catch', p: 0.6 }, tgt: 0.03 },
    fci: { n: 'FAIR CATCH INTERFERENCE', side: 'K', ph: 'live', y: Y15, enf: 'spot', af: NO, rate: { opp: 'punt fair catch with a cover man arriving early (simulated punts)', p: 0.02 }, tgt: 0.02 },
    khold: { n: 'HOLDING, RECEIVING TEAM', side: 'R', ph: 'live', y: Y10, enf: 'spot', af: NO, rate: { opp: 'kick return with blockers engaged', p: 0.012 }, tgt: 0.1 },
    kbib: { n: 'ILLEGAL BLOCK IN THE BACK, RECEIVING TEAM', side: 'R', ph: 'live', y: Y10, enf: 'spot', af: NO, rate: { opp: 'kick return block from behind', p: 0.013 }, tgt: 0.1 },
    koff: { n: 'OFFSIDE, KICKING TEAM', side: 'K', ph: 'snap', y: Y5, enf: 'succ', af: NO, rate: { opp: 'kickoff', p: 0.004 }, tgt: 0.02 },
    kdog: { n: 'DELAY OF GAME', side: 'O', ph: 'pre', y: Y5, enf: 'prev', af: NO, rate: { opp: 'field-goal / try unit lining up', p: 0.004 }, tgt: 0.03 },
    kform: { n: 'ILLEGAL FORMATION', side: 'O', ph: 'pre', y: Y5, enf: 'prev', af: NO, rate: { opp: 'field-goal / try unit lining up', p: 0.003 }, tgt: 0.02 },
  };
  PEN.RATE_NOTES = 'Base rates are per opportunity and were set so that full simulated games reproduce the 2024 NFL accepted-penalty totals (pro-football-reference.com/years/2024/penalties.htm: false start 2.49/g, offensive holding 2.43, DPI 1.13, defensive holding .73, delay .62, defensive offside .57, defensive UR .44, illegal formation .43, roughing the passer .37, NZI .34 ...; about 12.9 accepted penalties per game for both teams on ~123 scrimmage snaps). College: Action Network 2020–24 Division I average 5.97 penalties per team per game (11.9 per game) on more snaps (~142); calibrated NCAA per-opportunity multiplier x0.92. High school: no reliable national dataset; NFHS rates are an estimate (x1.15 for less experienced players) and configurable. Ratings and team discipline change the probabilities (x0.6–x1.6), never guarantee a flag.';
}

PEN.cfg = (id) => PEN.CAT[id];
PEN.name = (id, level) => { const c = PEN.CAT[id]; if (!c) return id.toUpperCase(); return typeof c.n === 'string' ? c.n : c.n[PEN.lv(level)]; };
PEN.yds = (id, level) => { const c = PEN.CAT[id]; return c && c.y ? c.y[PEN.lv(level)] : 0; };
PEN.af = (id, level) => { const c = PEN.CAT[id]; return !!(c && c.af && c.af[PEN.lv(level)]); };
PEN.lod = (id, level) => { const c = PEN.CAT[id]; return !!(c && c.lod && c.lod[PEN.lv(level)]); };
PEN.on = (id, level) => { const c = PEN.CAT[id]; return !!c && (!c.levels || c.levels.includes(PEN.lv(level))); };

// ------------------------------------------------------------------ tendencies
PEN.hash = (s) => { let h = 2166136261; s = String(s || ''); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 1000) / 1000; };
// a team's discipline (stable per program; 0.8 disciplined … 1.25 sloppy)
PEN._disc = {}; PEN.teamDisc = (abbr) => { const v = PEN._disc[abbr]; return v != null ? v : (PEN._disc[abbr] = 0.8 + 0.45 * PEN.hash('disc' + abbr)); };   // v44: pure, memoized
// a player's tendency for a given foul: awareness lowers procedural/holding fouls, hit power and aggression raise personal fouls
PEN.playerF = (p, id) => {
  if (!p || !p.R) return 1;
  const nr = (v) => U.clamp(((v == null ? 60 : v) - 40) / 59, 0, 1), c = PEN.CAT[id] || {};
  let f = 1.3 - 0.6 * nr(p.R.AWR);
  if (c.pf) f *= 0.75 + 0.6 * nr(p.R.HPW) + 0.2 * nr(p.R.PUR);
  if (id === 'oh' || id === 'iuhO') f *= 1.25 - 0.5 * nr(Math.max(p.R.PBK || 0, p.R.RBK || 0));
  if (id === 'dpi' || id === 'dh' || id === 'icon') f *= 1.2 - 0.4 * nr(Math.max(p.R.MCV || 0, p.R.ZCV || 0));
  f *= 0.85 + 0.3 * PEN.hash((p.name || '') + p.num + p.slot); // personal habit
  return U.clamp(f, 0.55, 1.7);
};
// probability for one opportunity of foul `id` by player p (team side 'O'/'D'); S provides level & discipline
PEN.prob = (S, id, p, side, mult) => {
  const c = PEN.CAT[id]; if (!c || !PEN.on(id, S.setup.level)) return 0;
  const lvl = PEN.lv(S.setup.level), disc = (S.setup.disc && S.setup.disc[side]) || 1;
  return c.rate.p * (mult || 1) * PEN.LEVEL_RATE[lvl] * PEN.RATE_SCALE * disc * PEN.playerF(p, id);
};

// ------------------------------------------------------------------ expected points (offense perspective)
PEN.ep1 = (b) => U.clamp(0.6 + 0.058 * (b - 20), -1.6, 5.4); // 1st & 10 from the offense's ballOn
PEN.epDD = (b, down, toGo) => {
  b = U.clamp(b, 0.5, 99.5); toGo = Math.max(1, toGo);
  let v = PEN.ep1(b) - [0, 0.35, 0.9, 1.9][down - 1] + (10 - Math.min(toGo, 25)) * [0.03, 0.05, 0.09, 0.16][down - 1];
  if (toGo >= 100 - b) v += 0.25 * (down - 1); // goal to go: distance is the end zone
  if (down === 4) { const alt = b >= 62 ? 3 * U.clamp(1.3 - (117 - b) / 60, 0.3, 0.97) - 0.4 : -PEN.ep1(100 - Math.min(92, b + 40)); v = Math.max(v, alt); }
  return v;
};
PEN.TD = 6.95 - 0.85; // touchdown and try, minus the kickoff the scorer then gives up
// value of a state for the offense
PEN.value = (st, ctx) => {
  let v = 0;
  if (st.offset || st.res === 'none') return PEN.epDD(ctx.los, ctx.down, ctx.mark - ctx.los);
  if (st.td) v = PEN.TD + (st.kick ? st.kick * 0.017 : 0);
  else if (st.defTD) v = -PEN.TD;
  else if (st.safety) v = -2 - PEN.ep1(42);
  else if (st.fg) v = 3 - 0.85;
  else if (st.possChange) v = -PEN.ep1(100 - st.ballOn);
  else v = PEN.epDD(st.ballOn, st.firstDown ? 1 : st.down, st.firstDown ? Math.min(10, 100 - st.ballOn) : st.toGo);
  return v;
};

// ------------------------------------------------------------------ the result of the play itself (as the "decline" option)
PEN.playState = (ctx, R) => {
  const st = { res: 'play' };
  if (R.td) { st.td = true; return st; }
  if (R.defTD) { st.defTD = true; return st; }
  if (R.safety) { st.safety = true; return st; }
  if (R.turnover) { st.possChange = true; st.ballOn = R.touchback ? 80 : U.clamp(R.endX, 1, 99); return st; }
  const b = U.clamp(R.endX, 1, 99); st.ballOn = b;
  if (b >= ctx.mark) { st.firstDown = true; return st; }
  st.down = ctx.down + 1; st.toGo = ctx.mark - b;
  if (st.down > 4) { st.possChange = true; st.downs = true; }
  return st;
};

// ------------------------------------------------------------------ enforce one accepted foul
// ctx: { los, down, mark, level, pass(bool), comp(bool) }  R: play result (endX, turnover, ...)
PEN.enforce = (f, ctx, R) => {
  const lvl = PEN.lv(ctx.level), c = PEN.CAT[f.id], by = f.by, los = ctx.los, end = R && R.endX != null ? R.endX : los;
  let y = c.y ? c.y[lvl] : 0, spot = los, nb, note = '';
  const runBeyond = R && !ctx.pass && !R.turnover && end > los, compBeyond = R && ctx.pass && ctx.comp && !R.turnover && end > los;
  if (c.special === 'dpi') {
    const at = f.spot != null ? f.spot : los + 15;
    if (lvl === 'nfl') { nb = at >= 100 ? 99 : Math.max(los + 1, at); note = at >= 100 ? 'ball at the 1' : 'spot foul'; }
    else if (lvl === 'col') { const d = Math.max(1, at - los); nb = Math.min(99, los + Math.min(d, 15)); note = d >= 15 ? '15-yard maximum' : 'spot foul'; if (at >= 100 && los >= 83) { nb = 98; note = 'ball at the 2'; } }
    else { y = 15; nb = null; }
    if (nb != null) return PEN.after({ by, nb, af: PEN.af(f.id, ctx.level), lod: false, ctx, y: Math.round(nb - los), note, enfSpot: 'previous spot' });
  }
  if (c.special === 'ground') {
    const ps = f.spot != null ? f.spot : los - 7;
    if (ps <= 0) return { res: 'pen', safety: true, y: 0, note: 'pass thrown from the end zone: safety' };
    if (lvl === 'nfl') nb = Math.min(los - 10, ps); else if (lvl === 'col') nb = ps; else nb = ps - 5;
    if (nb <= 0) return { res: 'pen', safety: true, y: 0, note: 'enforced in the end zone: safety' };
    return PEN.after({ by: 'O', nb, af: false, lod: true, ctx, y: Math.round(nb - los), note: lvl === 'nfl' ? '10 yards or the spot of the pass' : lvl === 'col' ? 'spot of the pass' : '5 yards from the spot of the pass', enfSpot: 'spot of the pass' });
  }
  let where = 'previous spot';
  switch (c.enf) {
    case 'spot': spot = f.spot != null ? f.spot : los; where = 'spot of the foul'; break;
    case 'pass': spot = f.spot != null ? f.spot : los; where = 'spot of the pass'; break;
    case 'endRun': if (compBeyond || runBeyond) { spot = end; where = 'end of the run'; } break;
    case 'basic': {
      const basic = runBeyond ? end : los;
      // offense fouls behind the basic spot are spot fouls (all-but-one); NFL pass plays enforce from the previous spot unless the foul is in the end zone
      const spotFoul = f.spot != null && f.spot < basic && !(lvl === 'nfl' && ctx.pass && f.spot > 0);
      if (by === 'O') { if (spotFoul) { spot = f.spot; where = 'spot of the foul'; } else { spot = basic; where = runBeyond ? 'end of the run' : 'previous spot'; } }
      else { spot = basic; where = runBeyond ? 'end of the run' : 'previous spot'; }
      break;
    }
    default: spot = los;
  }
  if (by === 'O' && spot <= 0) return { res: 'pen', safety: true, y: 0, note: 'foul in the end zone: safety', enfSpot: where };
  // half the distance to the goal
  if (by === 'O') { if (y > spot / 2) { y = spot / 2; note = 'half the distance to the goal'; } nb = spot - y; }
  else { const dist = 100 - spot; if (y > dist / 2) { y = dist / 2; note = 'half the distance to the goal'; } nb = spot + y; }
  nb = Math.round(nb * 2) / 2;
  return PEN.after({ by, nb, af: by === 'D' && PEN.af(f.id, ctx.level), lod: PEN.lod(f.id, ctx.level), ctx, y: nb - los, py: y, note, enfSpot: where });
};
PEN.after = (o) => {
  const { ctx } = o; let nb = U.clamp(o.nb, 0.5, 99.5);
  const st = { res: 'pen', ballOn: nb, y: o.y, py: o.py != null ? o.py : Math.abs(o.y), note: o.note, enfSpot: o.enfSpot, af: !!o.af, lod: !!o.lod };
  if (o.af || nb >= ctx.mark) { st.firstDown = true; return st; }
  st.down = ctx.down + (o.lod ? 1 : 0); st.toGo = ctx.mark - nb;
  if (st.down > 4) { st.possChange = true; st.downs = true; }
  return st;
};

// ------------------------------------------------------------------ adjudicate
// fouls: [{ id, by:'O'|'D', num, name, spot, post, beforeChange }]
PEN.adjudicate = (ctx, R, fouls) => {
  const lvl = PEN.lv(ctx.level), live = fouls.filter((f) => !f.post), post = fouls.filter((f) => f.post);
  const out = { fouls, chooser: null, forced: true, opts: [], post, lvl };
  const play = PEN.playState(ctx, R);
  const mk = (key, label, st, foul) => ({ key, label, st, foul, v: PEN.value(st, ctx) });
  if (!live.length) { out.opts.push(mk('play', 'Result of the play', play)); out.pick = 0; return out; }
  const pre = live.filter((f) => PEN.CAT[f.id].ph === 'pre');
  if (pre.length) { // dead-ball foul before the snap: no play happened, nothing to decline into
    const f = pre[0]; out.opts.push(mk('accept', 'Enforced (dead-ball foul before the snap)', PEN.enforce(f, ctx, null), f)); out.pick = 0; out.forced = true; out.reason = 'dead ball before the snap'; return out;
  }
  const O = live.filter((f) => f.by === 'O'), D = live.filter((f) => f.by === 'D');
  if (O.length && D.length) {
    const maj = (a) => a.filter((f) => PEN.yds(f.id, ctx.level) >= 15 || f.id === 'dpi');
    if (lvl === 'nfl' && !R.turnover) {
      const mO = maj(O), mD = maj(D);
      if (mO.length && !mD.length && D.every((f) => PEN.yds(f.id, ctx.level) <= 5)) { out.opts.push(mk('accept', '15-yard foul enforced over a 5-yard foul (NFL 14-3-1)', PEN.enforce(mO[0], ctx, null), mO[0])); out.pick = 0; out.reason = 'major vs minor'; return out; }
      if (mD.length && !mO.length && O.every((f) => PEN.yds(f.id, ctx.level) <= 5)) { out.opts.push(mk('accept', '15-yard foul enforced over a 5-yard foul (NFL 14-3-1)', PEN.enforce(mD[0], ctx, null), mD[0])); out.pick = 0; out.reason = 'major vs minor'; return out; }
    }
    out.opts.push(mk('offset', 'Offsetting fouls — replay the down', { res: 'offset', offset: true, ballOn: ctx.los, down: ctx.down, toGo: ctx.mark - ctx.los })); out.pick = 0; out.reason = 'offsetting'; return out;
  }
  const by = O.length ? 'O' : 'D', mine = O.length ? O : D;
  out.chooser = by === 'O' ? 'D' : 'O'; out.forced = false;
  for (const f of mine) {
    const c = PEN.CAT[f.id], nm = PEN.name(f.id, ctx.level);
    let st = PEN.enforce(f, ctx, R);
    // a defensive foul before a change of possession lets the offense keep the ball (enforced from the previous spot)
    if (by === 'D' && R.turnover) st = PEN.enforce(f, ctx, Object.assign({}, R, { endX: ctx.los }));
    out.opts.push(mk('accept', 'Accept ' + nm, st, f));
    // personal fouls by the defense on a scoring play may be enforced on the next kickoff instead
    if (by === 'D' && R.td && c.pf) out.opts.push(mk('kick', 'Decline, keep the TD · ' + nm + ' enforced on the kickoff', Object.assign({}, play, { kick: 15 }), f));
  }
  out.opts.push(mk('decline', 'Decline — keep the result of the play', play));
  // the chooser maximises (offense) or minimises (defense) the offense's expected points
  let best = 0; out.opts.forEach((o, i) => { if (out.chooser === 'O' ? o.v > out.opts[best].v : o.v < out.opts[best].v) best = i; });
  out.pick = best;
  return out;
};

// ------------------------------------------------------------------ text helpers for the presentation
PEN.spotName = (b) => { b = Math.round(b); if (b <= 0) return 'own end zone'; if (b >= 100) return 'the goal line'; if (b === 50) return 'the 50'; return b < 50 ? 'OWN ' + b : 'OPP ' + (100 - b); };
PEN.ddText = (down, toGo, ballOn) => { if (down > 4) return 'turnover on downs'; const g = ballOn + toGo >= 100; return ['1st', '2nd', '3rd', '4th'][down - 1] + ' & ' + (g ? 'Goal' : Math.max(1, Math.round(toGo))); };
PEN.stText = (st, ctx) => {
  if (st.offset) return 'Replay ' + PEN.ddText(ctx.down, ctx.mark - ctx.los, ctx.los) + ' at ' + PEN.spotName(ctx.los);
  if (st.td) return 'Touchdown stands' + (st.kick ? ' · 15 yards on the kickoff' : '');
  if (st.defTD) return 'Defensive touchdown stands';
  if (st.safety) return 'Safety';
  if (st.downs) return 'Turnover on downs at ' + PEN.spotName(st.ballOn);
  if (st.possChange) return 'Turnover · defense takes over';
  if (st.firstDown) return '1st & ' + (st.ballOn >= 90 ? 'Goal' : 10) + ' at ' + PEN.spotName(st.ballOn) + (st.af ? ' (automatic first down)' : '');
  return PEN.ddText(st.down, st.toGo, st.ballOn) + ' at ' + PEN.spotName(st.ballOn) + (st.lod ? ' (loss of down)' : '');
};

// ------------------------------------------------------------------ finalize: turn the chosen option into the result the game applies
PEN.finalize = (R, ctx, adj, idx) => {
  const opt = adj.opts[idx == null ? adj.pick : idx], st = opt.st, f = opt.foul, team = (side) => side === 'O' ? ctx.offAbbr : ctx.defAbbr;
  const fouls = adj.fouls.map((x) => Object.assign({}, x, { name: PEN.name(x.id, ctx.level), team: team(x.by) }));
  R.pen = { fouls, chose: opt.key, chooser: adj.chooser, forced: adj.forced, reason: adj.reason, before: PEN.ddText(ctx.down, ctx.mark - ctx.los, ctx.los) + ' at ' + PEN.spotName(ctx.los), after: PEN.stText(st, ctx), options: adj.opts.map((o) => ({ key: o.key, label: o.label, after: PEN.stText(o.st, ctx), v: +o.v.toFixed(2) })), pick: idx == null ? adj.pick : idx, ai: adj.pick, enfSpot: st.enfSpot, note: st.note };
  const tag = (x) => x.name + (x.num != null ? ' · #' + x.num : '') + ' (' + (x.team || (x.by === 'O' ? 'offense' : 'defense')) + ')';
  if (opt.key === 'play' || opt.key === 'decline' || opt.key === 'kick') {
    if (opt.key !== 'play') { R.desc += ' · ' + (f ? tag(fouls[adj.fouls.indexOf(f)]) : 'penalty') + (opt.key === 'kick' ? ' — enforced on the kickoff' : ' declined'); if (opt.key === 'decline') for (const x of fouls.filter((y) => !y.post)) if (!R.desc.includes(x.name)) R.desc += ' · ' + tag(x) + ' declined'; }
    if (opt.key === 'kick') R.kickPen = { against: 'D', scorer: 'O', yds: 15 };
    R.penDeclined = opt.key === 'decline';
  } else {
    const keepStats = false;
    const y = st.y != null ? st.y : 0;
    Object.assign(R, { type: 'penalty', penalty: f ? PEN.name(f.id, ctx.level) : 'OFFSETTING', penYds: Math.round(y), td: false, defTD: false, safety: false, turnover: false, sack: false, touchback: false, autoFirst: !!st.af, lossOfDown: !!st.lod });
    if (!keepStats) R.stats = {};
    R.box = null;
    if (st.offset) R.desc = '🚩 OFFSETTING PENALTIES · ' + fouls.filter((x) => !x.post).map(tag).join(' & ') + ' · REPLAY THE DOWN';
    else if (st.safety) { R.desc = '🚩 ' + tag(fouls[adj.fouls.indexOf(f)]) + ' · ' + (st.note || 'SAFETY'); R.safety = true; R.type = 'safety'; }
    else R.desc = '🚩 ' + tag(fouls[adj.fouls.indexOf(f)]) + ' · ' + (st.py ? Math.round(st.py * 2) / 2 + ' YARDS' + (st.enfSpot && st.enfSpot !== 'previous spot' ? ' FROM THE ' + st.enfSpot.toUpperCase() : '') : (f && f.id === 'ig' && PEN.lv(ctx.level) === 'col') ? 'AT THE SPOT OF THE PASS' : 'NO YARDAGE') + (st.note ? ' (' + st.note + ')' : '') + (st.af ? ' · AUTOMATIC FIRST DOWN' : st.lod ? ' · LOSS OF DOWN' : st.firstDown ? ' · FIRST DOWN' : ' · REPEAT ' + PEN.ddText(ctx.down, 1, 1).split(' ')[0].toUpperCase() + ' DOWN');
    R.enf = st.safety ? { safety: true } : { ballOn: st.ballOn, down: st.firstDown ? 1 : st.down, toGo: st.toGo, firstDown: !!st.firstDown, possChange: !!st.possChange, downs: !!st.downs };
    R.endX = st.ballOn != null ? st.ballOn : ctx.los; R.yards = Math.round(y);
  }
  // dead-ball fouls after the play: enforced from the succeeding spot, no option
  for (const p of adj.post) {
    const yy = PEN.yds(p.id, ctx.level), nm = tag(Object.assign({}, p, { name: PEN.name(p.id, ctx.level), team: team(p.by) }));
    if (R.td || R.defTD || (R.type === 'safety')) { R.kickPen = { against: p.by, scorer: R.defTD ? 'D' : 'O', yds: yy }; R.desc += ' · 🚩 ' + nm + ' (dead ball) — 15 yards on the kickoff'; continue; }
    if (R.turnover || (R.enf && R.enf.possChange)) { R.postAfterTurn = { by: p.by, yds: yy }; R.desc += ' · 🚩 ' + nm + ' (dead ball) enforced after the change of possession'; continue; }
    // succeeding spot: ball after the play / accepted penalty
    const base = R.enf ? R.enf.ballOn : U.clamp(R.endX, 1, 99), afD = PEN.af(p.id, ctx.level) && p.by === 'D';
    const dist = p.by === 'D' ? 100 - base : base, d = Math.min(yy, dist / 2), nb = Math.round((p.by === 'D' ? base + d : base - d) * 2) / 2;
    const mark = R.enf && R.enf.firstDown ? base + Math.min(10, 100 - base) : ctx.mark;
    const prevDown = R.enf ? R.enf.down : (base >= ctx.mark ? 1 : ctx.down + 1);
    const fd = afD || nb >= mark || (R.enf ? R.enf.firstDown : base >= ctx.mark);
    R.enf = { ballOn: nb, down: fd ? 1 : prevDown, toGo: mark - nb, firstDown: fd && !(R.enf && R.enf.firstDown && nb < base) ? true : !!(R.enf && R.enf.firstDown), possChange: prevDown > 4 && !fd, downs: prevDown > 4 && !fd, post: true, fromPlay: R.type !== 'penalty' };
    if (R.enf.firstDown && R.enf.toGo < 1) R.enf.toGo = Math.min(10, 100 - nb);
    R.desc += ' · 🚩 ' + nm + ' (dead ball) · ' + d + ' YARDS' + (afD ? ' · AUTOMATIC FIRST DOWN' : '');
  }
  return R;
};

// ------------------------------------------------------------------ simulated snaps (no engine): same catalog, rates per snap
// rates per scrimmage snap derived from the 2024 NFL accepted totals / 123 snaps (pass-only fouls use pass share 0.57)
PEN.SIM = [
  ['fs', 0.0202, 'any'], ['dog', 0.005, 'any'], ['doff', 0.0046, 'any'], ['nzi', 0.0028, 'any'], ['enc', 0.001, 'any'], ['iform', 0.0035, 'any'], ['ishift', 0.0021, 'any'], ['imot', 0.0005, 'any'], ['d12', 0.0015, 'any'],
  ['oh', 0.024, 'any'], ['dpi', 0.0165, 'pass'], ['dh', 0.0085, 'pass'], ['dh', 0.0025, 'run'], ['icon', 0.003, 'pass'], ['iuhD', 0.0016, 'any'], ['rtp', 0.0054, 'pass'],
  ['ur', 0.0038, 'any'], ['urO', 0.0012, 'any'], ['fm', 0.0019, 'any'], ['fmO', 0.0006, 'run'], ['hc', 0.0005, 'run'], ['opi', 0.0038, 'pass'], ['idp', 0.0037, 'pass'], ['ig', 0.0019, 'pass'], ['ifp', 0.0004, 'pass'],
  ['ibb', 0.002, 'run'], ['chop', 0.0002, 'run'], ['uc', 0.0019, 'any'], ['late', 0.0008, 'any'],
];
// returns fouls for a simulated snap; r = { pass, comp, yards, turnover, td, sack } (offense-relative)
PEN.simFouls = (o) => {
  const lvl = PEN.lv(o.level), sc = PEN.LEVEL_RATE[lvl] * PEN.RATE_SCALE, out = [];
  const LIST = (PEN._simL || (PEN._simL = {}))[lvl] || (PEN._simL[lvl] = PEN.SIM.filter(([id]) => PEN.on(id, o.level)));   // v44: level filter cached (no randomness involved)
  for (const [id, p, when] of LIST) {
    if (when === 'pass' && !o.pass) continue; if (when === 'run' && o.pass) continue;
    const c = PEN.CAT[id], side = c.side === 'any' ? (Math.random() < 0.5 ? 'O' : 'D') : c.side, disc = (o.disc && o.disc[side]) || 1;
    if (Math.random() >= p * sc * disc * (c.ph === 'live' ? (o.live || 1) : 1) / (when === 'pass' ? 0.57 : when === 'run' ? 0.43 : 1)) continue;
    const f = { id, by: side, num: null, post: c.ph === 'post' };
    if (id === 'dpi') f.spot = o.los + U.randi(6, 32); else if (id === 'oh') f.spot = o.pass ? o.los - U.randi(1, 5) : o.los + U.randi(-2, Math.max(0, o.yards)); else if (id === 'ig') f.spot = o.los - U.randi(5, 9); else if (id === 'ifp') f.spot = o.los + U.randi(1, 3); else f.spot = o.los + Math.max(0, o.yards || 0);
    if (c.ph === 'pre') return [f]; // dead ball before the snap: nothing else happens
    if (!out.some((x) => x.id === id && x.by === side)) out.push(f);
    if (out.length >= 2) break;
  }
  return out;
};

// ------------------------------------------------------------------ referee presentation (DOM); cb(pickIndex)
PEN.show = (R, userChooses, cb, o) => {
  const P = R.pen; if (!P) return cb(null);
  o = o || {};
  let el = document.getElementById('penCard');
  if (!el) { el = document.createElement('div'); el.id = 'penCard'; document.body.appendChild(el); }
  const fl = P.fouls.filter((f) => !f.post), post = P.fouls.filter((f) => f.post);
  const row = (f) => `<div class="pc-foul"><b>${U.esc(f.name)}</b><span>${U.esc(f.team || (f.by === 'O' ? 'Offense' : 'Defense'))}${f.num != null ? ' · #' + f.num + (f.player ? ' ' + U.esc(f.player) : '') : ''}${f.post ? ' · dead ball' : ''}</span></div>`;
  const yds = (k) => { const x = P.options[k]; return x ? x.after : ''; };
  const choose = userChooses && !P.forced && P.options.length > 1;
  el.className = 'pen-card';
  el.innerHTML = `<div class="pc-in"><div class="pc-flag">🚩 FLAG</div>${fl.map(row).join('')}${post.map(row).join('')}
    <div class="pc-dd"><div><i>BEFORE</i><b>${U.esc(P.before)}</b></div><div><i>${choose ? 'IF ACCEPTED' : 'AFTER'}</i><b>${U.esc(choose ? yds(P.options.findIndex((x) => x.key === 'accept')) : P.after)}</b></div></div>
    ${P.enfSpot ? `<div class="pc-note">Enforced from the ${U.esc(P.enfSpot)}${P.note ? ' · ' + U.esc(P.note) : ''}</div>` : ''}
    ${P.forced ? `<div class="pc-note">${P.reason === 'offsetting' ? 'Fouls by both teams offset — no option.' : P.reason === 'dead ball before the snap' ? 'Dead-ball foul before the snap — no option to decline.' : P.reason ? 'Mandatory enforcement (' + U.esc(P.reason) + ').' : ''}</div>` : ''}
    ${choose ? `<div class="pc-opts">${P.options.map((x, i) => `<button class="btn ${i === P.ai ? 'primary' : ''}" data-pk="${i}"><b>${U.esc(x.label)}</b><span>${U.esc(x.after)}</span>${i === P.ai ? '<em>coach recommends</em>' : ''}</button>`).join('')}</div>` : `<div class="pc-opts"><button class="btn primary" data-pk="-1">${P.chooser && !P.forced ? U.esc((P.chooser === 'O' ? o.offAbbr || 'Offense' : o.defAbbr || 'Defense') + ' ' + (P.options[P.pick].key === 'decline' || P.options[P.pick].key === 'kick' ? 'declines' : 'accepts')) : 'Continue'}</button></div>`}</div>`;
  el.classList.remove('hidden');
  let done = false; const fin = (k) => { if (done) return; done = true; el.classList.add('hidden'); el.onclick = null; clearTimeout(t); cb(k); };
  el.onclick = (e) => { const b = e.target.closest('[data-pk]'); if (b) fin(+b.dataset.pk < 0 ? null : +b.dataset.pk); };
  const t = choose ? 0 : setTimeout(() => fin(null), o.auto || 2600);
};
