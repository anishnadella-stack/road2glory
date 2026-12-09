'use strict';
// =====================================================================
//  PLAYBOOK — formations, routes, offensive & defensive calls, situational AI play-calling
//  (extends the route/play tables declared in data.js)
// =====================================================================

// Formations: depth (yards behind LOS, negative) and lateral offset from the ball (+ = right side).
// role overrides let the SL slot be a fullback or second tight end.
const FORMATIONS = {
  GUN_TRIPS: { name: 'Gun Trips Rt', pers: '11', qb: -5, slots: { RB: [-5, -1.4], X: [-0.5, -18], Z: [-1.2, 18], SL: [-1.2, 11], TE: [-0.8, 4] } },
  GUN_DUBS:  { name: 'Gun Doubles', pers: '11', qb: -5, slots: { RB: [-5, 1.4], X: [-0.5, -18], SL: [-1.2, -10], Z: [-0.5, 18], TE: [-1.2, 10] } },
  BUNCH:     { name: 'Gun Bunch', pers: '11', qb: -5, slots: { RB: [-5, -1.4], X: [-0.5, -18], Z: [-0.6, 11.5], SL: [-1.8, 13], TE: [-1.4, 10.2] } },
  EMPTY:     { name: 'Gun Empty', pers: '10', qb: -5, slots: { RB: [-1.2, 7], X: [-0.5, -18], SL: [-1.2, -10], Z: [-0.5, 18], TE: [-1.2, 12.5] }, roles: { TE: 'WR' } },
  PISTOL:    { name: 'Pistol', pers: '11', qb: -3.8, slots: { RB: [-6.8, 0], X: [-0.5, -18], SL: [-1.2, -10], Z: [-0.5, 18], TE: [-0.8, 4] } },
  SINGLEBACK:{ name: 'Singleback Ace', pers: '11', qb: -1.1, uc: true, slots: { RB: [-6.5, 0], X: [-0.5, -18], Z: [-1.2, 18], SL: [-1.2, 10], TE: [-0.8, 4] } },
  I_FORM:    { name: 'I-Form Pro', pers: '21', qb: -1.1, uc: true, slots: { RB: [-7, 0], SL: [-4.4, 0], X: [-0.5, -18], Z: [-1.2, 17], TE: [-0.8, 4] }, roles: { SL: 'RB' } },
  GOAL_LINE: { name: 'Goal Line', pers: '22', qb: -1.1, uc: true, slots: { RB: [-6.5, 0], SL: [-0.8, -4], TE: [-0.8, 4], X: [-0.5, -12], Z: [-1.2, 11] }, roles: { SL: 'TE' } },
};

Object.assign(ROUTES, {
  in5: { pts: [[5, 0], [5.6, -12]] }, out5: { pts: [[5, 0], [5.6, 12]] }, stick: { pts: [[6, 0], [6, -1.5]], stop: true },
  screen: { pts: [[-2.5, 3], [-2, 6]], stop: true }, bubble: { pts: [[-1, 2.5], [-0.5, 6]], stop: true },
  sail: { pts: [[8, 0], [15, 7], [16, 16]] }, fade: { pts: [[4, 1.5], [26, 4]] }, shallow: { pts: [[1.5, 0], [3, -26]] },
  sluggo: { pts: [[2.5, 0], [5, -2.5], [40, -3]] }, outup: { pts: [[6, 0], [6.5, 4], [40, 5]] }, spot: { pts: [[6, 0], [5.5, -3]], stop: true },
  deepcross: { pts: [[3, 0], [14, -12], [16, -40]] }, angle: { pts: [[1, 4], [5, -2], [8, -14]] }, tunnel: { pts: [[-1, -3], [-0.5, -7]], stop: true },
  whip: { pts: [[5, -3], [5.5, 4], [6, 14]] },
});

// pull: offensive linemen who pull to the hole. cat drives the play-call tabs.
const PLAYBOOK = [
  // ---- pass ----
  { id: '4v', name: 'Four Verticals', cat: 'pass', type: 'pass', form: 'GUN_DUBS', routes: { X: 'go', Z: 'go', SL: 'seam', TE: 'seam', RB: 'block' }, read: ['SL', 'TE', 'X', 'Z'], drop: 1.7, depth: 8, tag: 'Deep', desc: 'Stretch the safeties with four vertical stems.' },
  { id: 'mesh', name: 'Mesh', cat: 'pass', type: 'pass', form: 'GUN_TRIPS', routes: { X: 'slant', Z: 'dig', SL: 'drag', TE: 'drag', RB: 'wheel' }, read: ['SL', 'TE', 'X', 'Z', 'RB'], drop: 1.1, depth: 6.5, tag: 'Quick', desc: 'Crossers rub man coverage underneath.' },
  { id: 'curl', name: 'Curl Flats', cat: 'pass', type: 'pass', form: 'GUN_TRIPS', routes: { X: 'curl', Z: 'curl', SL: 'flat', TE: 'hitch', RB: 'swing' }, read: ['X', 'SL', 'Z', 'TE', 'RB'], drop: 1.2, depth: 6.5, tag: 'Short', desc: 'High-low the flat defender.' },
  { id: 'smash', name: 'Smash', cat: 'pass', type: 'pass', form: 'GUN_DUBS', routes: { X: 'hitch', Z: 'hitch', SL: 'corner', TE: 'corner', RB: 'block' }, read: ['SL', 'X', 'TE', 'Z'], drop: 1.4, depth: 7, tag: 'Medium', desc: 'Hitch + corner beats Cover 2.' },
  { id: 'post', name: 'Post Wheel', cat: 'pass', type: 'pass', form: 'GUN_TRIPS', routes: { X: 'post', Z: 'comeback', SL: 'wheel', TE: 'out', RB: 'block' }, read: ['X', 'SL', 'Z', 'TE'], drop: 1.6, depth: 8, tag: 'Deep', desc: 'Post clears the middle for the wheel.' },
  { id: 'slants', name: 'Double Slants', cat: 'pass', type: 'pass', form: 'GUN_DUBS', routes: { X: 'slant', Z: 'slant', SL: 'out5', TE: 'flat', RB: 'swing' }, read: ['X', 'Z', 'SL', 'TE', 'RB'], drop: 0.8, depth: 5.5, tag: 'Quick', desc: 'Three-step timing throw vs off coverage.' },
  { id: 'levels', name: 'Levels', cat: 'pass', type: 'pass', form: 'GUN_DUBS', routes: { X: 'dig', SL: 'in5', Z: 'go', TE: 'out5', RB: 'swing' }, read: ['SL', 'X', 'TE', 'Z', 'RB'], drop: 1.3, depth: 7, tag: 'Medium', desc: 'Two in-breakers at different depths.' },
  { id: 'flood', name: 'Flood', cat: 'pass', type: 'pass', form: 'GUN_TRIPS', routes: { Z: 'go', SL: 'sail', TE: 'flat', X: 'post', RB: 'block' }, read: ['SL', 'TE', 'Z', 'X'], drop: 1.5, depth: 7.5, tag: 'Medium', desc: 'Three levels to one sideline vs Cover 3.' },
  { id: 'stick', name: 'Stick', cat: 'pass', type: 'pass', form: 'GUN_TRIPS', routes: { TE: 'stick', SL: 'flat', Z: 'go', X: 'slant', RB: 'block' }, read: ['TE', 'SL', 'X', 'Z'], drop: 0.9, depth: 5.5, tag: 'Quick', desc: 'Move the chains on 3rd and short.' },
  { id: 'dagger', name: 'Dagger', cat: 'pass', type: 'pass', form: 'GUN_DUBS', routes: { SL: 'seam', X: 'dig', Z: 'go', TE: 'shallow', RB: 'block' }, read: ['X', 'SL', 'TE', 'Z'], drop: 1.6, depth: 8, tag: 'Deep', desc: 'Seam clears the dig behind the linebackers.' },
  { id: 'spacing', name: 'Spacing', cat: 'pass', type: 'pass', form: 'BUNCH', routes: { Z: 'hitch', SL: 'stick', TE: 'flat', X: 'curl', RB: 'swing' }, read: ['SL', 'Z', 'TE', 'X', 'RB'], drop: 0.9, depth: 5.5, tag: 'Quick', desc: 'Spread the underneath zones horizontally.' },
  { id: 'drive', name: 'Drive', cat: 'pass', type: 'pass', form: 'SINGLEBACK', routes: { X: 'shallow', SL: 'dig', Z: 'go', TE: 'flat', RB: 'block' }, read: ['X', 'SL', 'TE', 'Z'], drop: 1.4, depth: 7, tag: 'Medium', desc: 'Shallow cross under a dig.' },
  { id: 'empty_ch', name: 'Empty Choice', cat: 'pass', type: 'pass', form: 'EMPTY', routes: { X: 'slant', SL: 'stick', Z: 'out5', TE: 'seam', RB: 'hitch' }, read: ['SL', 'RB', 'X', 'TE', 'Z'], drop: 0.8, depth: 5.5, tag: 'Quick', desc: 'Five out — get the ball out fast.' },
  { id: 'fade', name: 'Goal Line Fade', cat: 'pass', type: 'pass', form: 'GOAL_LINE', routes: { X: 'fade', Z: 'fade', TE: 'flat', SL: 'out5', RB: 'block' }, read: ['X', 'TE', 'Z', 'SL'], drop: 0.9, depth: 5, tag: 'Red Zone', desc: 'Back-shoulder fade in the red zone.' },
  { id: 'screen', name: 'HB Screen', cat: 'screen', type: 'pass', form: 'GUN_TRIPS', screen: true, routes: { X: 'go', Z: 'go', SL: 'go', TE: 'block', RB: 'screen' }, read: ['RB'], drop: 1.3, depth: 7, tag: 'Screen', desc: 'Let the rush come, dump it to the back.' },
  { id: 'bubble', name: 'Bubble Screen', cat: 'screen', type: 'pass', form: 'GUN_TRIPS', routes: { X: 'go', Z: 'block', SL: 'bubble', TE: 'block', RB: 'block' }, read: ['SL'], drop: 0.35, depth: 5.5, tag: 'Screen', desc: 'Quick perimeter screen to the slot.' },
  { id: 'rpo', name: 'Zone RPO Bubble', cat: 'rpo', type: 'pass', pa: true, form: 'GUN_DUBS', routes: { X: 'slant', SL: 'bubble', Z: 'go', TE: 'block', RB: 'block' }, read: ['SL', 'X'], drop: 0.6, depth: 5.5, tag: 'RPO', desc: 'Zone mesh — pull and throw the bubble or slant.' },
  { id: 'pa', name: 'PA Boot', cat: 'pa', type: 'pass', pa: true, boot: true, form: 'SINGLEBACK', routes: { X: 'post', Z: 'comeback', SL: 'corner', TE: 'drag', RB: 'flat' }, read: ['TE', 'Z', 'SL', 'X', 'RB'], drop: 1.8, depth: 7, tag: 'Play Action', desc: 'Sell the run, roll out to the flood.' },
  { id: 'pa_post', name: 'PA Shot Post', cat: 'pa', type: 'pass', pa: true, form: 'I_FORM', routes: { X: 'post', Z: 'dig', TE: 'out', SL: 'block', RB: 'block' }, read: ['X', 'Z', 'TE'], drop: 2.0, depth: 8, tag: 'Play Action', desc: 'Max protect, take the deep shot.' },
  { id: 'ycross', name: 'Y-Cross', cat: 'pass', type: 'pass', form: 'GUN_TRIPS', routes: { TE: 'deepcross', Z: 'go', SL: 'flat', X: 'post', RB: 'block' }, read: ['TE', 'SL', 'X', 'Z'], drop: 1.6, depth: 7.5, tag: 'Medium', desc: 'Deep crosser under a clear-out.' },
  { id: 'snag', name: 'Snag', cat: 'pass', type: 'pass', form: 'BUNCH', routes: { Z: 'corner', SL: 'spot', TE: 'flat', X: 'slant', RB: 'block' }, read: ['SL', 'TE', 'Z', 'X'], drop: 0.9, depth: 5.5, tag: 'Quick', desc: 'Spot, corner, flat triangle.' },
  { id: 'teseam', name: 'TE Seam', cat: 'pass', type: 'pass', form: 'SINGLEBACK', routes: { TE: 'seam', X: 'dig', Z: 'comeback', SL: 'flat', RB: 'block' }, read: ['TE', 'X', 'SL', 'Z'], drop: 1.5, depth: 7, tag: 'Medium', desc: 'Split the safeties with the tight end.' },
  { id: 'texas', name: 'HB Texas', cat: 'pass', type: 'pass', form: 'GUN_DUBS', routes: { RB: 'angle', X: 'go', Z: 'curl', SL: 'out5', TE: 'hitch' }, read: ['RB', 'SL', 'TE', 'Z'], drop: 1.1, depth: 6.5, tag: 'Short', desc: 'Back runs an angle route at the linebacker.' },
  { id: 'shallowx', name: 'Shallow Cross', cat: 'pass', type: 'pass', form: 'GUN_TRIPS', routes: { X: 'shallow', SL: 'dig', TE: 'stick', Z: 'go', RB: 'whip' }, read: ['X', 'SL', 'TE', 'RB', 'Z'], drop: 1.2, depth: 6.5, tag: 'Short', desc: 'Drag underneath, dig over the top.' },
  { id: 'sluggo', name: 'Sluggo', cat: 'pass', type: 'pass', form: 'GUN_DUBS', routes: { X: 'sluggo', Z: 'hitch', SL: 'out5', TE: 'flat', RB: 'block' }, read: ['Z', 'SL', 'X', 'TE'], drop: 1.7, depth: 8, tag: 'Deep', desc: 'Slant-and-go double move.' },
  { id: 'outup', name: 'Out & Up', cat: 'pass', type: 'pass', form: 'GUN_TRIPS', routes: { Z: 'outup', X: 'curl', SL: 'drag', TE: 'stick', RB: 'block' }, read: ['TE', 'SL', 'X', 'Z'], drop: 1.7, depth: 8, tag: 'Deep', desc: 'Sell the out, go over the top.' },
  { id: 'wrscreen', name: 'WR Tunnel Screen', cat: 'screen', type: 'pass', form: 'GUN_DUBS', screen: true, routes: { X: 'tunnel', Z: 'go', SL: 'block', TE: 'block', RB: 'block' }, read: ['X'], drop: 0.5, depth: 5, tag: 'Screen', desc: 'Receiver comes back inside behind blockers.' },
  { id: 'pa_cross', name: 'PA Crossers', cat: 'pa', type: 'pass', pa: true, form: 'I_FORM', routes: { X: 'post', Z: 'deepcross', TE: 'drag', RB: 'flat', SL: 'block' }, read: ['Z', 'TE', 'RB', 'X'], drop: 1.9, depth: 7.5, tag: 'Play Action', desc: 'Fake the run, cross the field.' },
  { id: 'hail', name: 'Hail Mary', cat: 'pass', type: 'pass', form: 'EMPTY', routes: { X: 'go', Z: 'go', SL: 'go', TE: 'go', RB: 'seam' }, read: ['X', 'SL', 'TE', 'Z', 'RB'], drop: 2.0, depth: 9, tag: 'Hail Mary', hail: true, desc: 'Everybody deep. Only when you need a miracle.' },
  // ---- run ----
  { id: 'iz', name: 'Inside Zone', cat: 'run', type: 'run', form: 'GUN_TRIPS', hole: 1.5, carrier: 'RB', tag: 'Run', desc: 'Read the playside A/B gap, cut back if it closes.' },
  { id: 'oz', name: 'Outside Zone', cat: 'run', type: 'run', form: 'PISTOL', hole: 7, carrier: 'RB', tag: 'Run', desc: 'Stretch the edge, one cut and go.' },
  { id: 'pwr', name: 'Power', cat: 'run', type: 'run', form: 'I_FORM', hole: -3, carrier: 'RB', pull: ['RG'], tag: 'Run', desc: 'Backside guard pulls and kicks out the edge.' },
  { id: 'counter', name: 'Counter', cat: 'run', type: 'run', form: 'SINGLEBACK', hole: 3.5, carrier: 'RB', pull: ['LG'], counter: true, tag: 'Run', desc: 'Jab step away, follow the puller back.' },
  { id: 'duo', name: 'Duo', cat: 'run', type: 'run', form: 'SINGLEBACK', hole: 0.8, carrier: 'RB', tag: 'Run', desc: 'Downhill double teams in the A gap.' },
  { id: 'toss', name: 'Toss Sweep', cat: 'run', type: 'run', form: 'I_FORM', hole: 10, carrier: 'RB', toss: true, tag: 'Run', desc: 'Pitch to the edge and get outside.' },
  { id: 'dive', name: 'HB Dive', cat: 'run', type: 'run', form: 'I_FORM', hole: 0.5, carrier: 'RB', quick: true, tag: 'Run', desc: 'Quick hitter for short yardage.' },
  { id: 'draw', name: 'HB Draw', cat: 'run', type: 'run', form: 'GUN_DUBS', hole: 1, carrier: 'RB', rbDraw: true, tag: 'Run', desc: 'Show pass, hand it off late.' },
  { id: 'qbp', name: 'QB Power', cat: 'run', type: 'run', form: 'GUN_TRIPS', hole: 2.5, carrier: 'QB', pull: ['LG'], tag: 'QB Run', desc: 'Designed QB run behind a puller.' },
  { id: 'qbd', name: 'QB Draw', cat: 'run', type: 'run', form: 'GUN_DUBS', hole: 1, carrier: 'QB', draw: true, tag: 'QB Run', desc: 'Drop like a pass, then take off.' },
  { id: 'ro', name: 'Read Option', cat: 'run', type: 'run', form: 'PISTOL', hole: 4, carrier: 'QB', option: true, tag: 'Option · 5 = give', desc: 'Read the end man: give (5) or keep.' },
  { id: 'stretch', name: 'Stretch', cat: 'run', type: 'run', form: 'SINGLEBACK', hole: 9, carrier: 'RB', tag: 'Run', desc: 'Get to the edge, cut up behind the tight end.' },
  { id: 'trap', name: 'Trap', cat: 'run', type: 'run', form: 'I_FORM', hole: 1, carrier: 'RB', pull: ['LG'], quick: true, tag: 'Run', desc: 'Let the tackle in, trap him with the guard.' },
  { id: 'pinpull', name: 'Pin & Pull', cat: 'run', type: 'run', form: 'PISTOL', hole: 8, carrier: 'RB', pull: ['LG', 'LT'], tag: 'Run', desc: 'Linemen pull and lead the sweep.' },
  { id: 'speedopt', name: 'Speed Option', cat: 'run', type: 'run', form: 'PISTOL', hole: 9, carrier: 'QB', option: true, tag: 'Option · 5 = pitch', desc: 'Attack the edge, pitch or keep.' },
  { id: 'qbcounter', name: 'QB Counter', cat: 'run', type: 'run', form: 'GUN_DUBS', hole: 3, carrier: 'QB', pull: ['LG'], counter: true, tag: 'QB Run', desc: 'Counter step, QB follows the puller.' },
  { id: 'sneak', name: 'QB Sneak', cat: 'run', type: 'run', form: 'GOAL_LINE', hole: 0, carrier: 'QB', quick: true, tag: 'QB Run', desc: 'Push the pile for a yard.' },
];
for (const p of PLAYBOOK) { if (!p.routes) p.routes = { X: 'block', Z: 'block', SL: 'block', TE: 'block', RB: 'block' }; }
PLAYS.length = 0; PLAYS.push(...PLAYBOOK);

// defensive calls: more coverage shells and pressure packages
DEF_CALLS.length = 0;
DEF_CALLS.push(
  { id: 'C1', name: 'Cover 1 Man', d: 'Man across, single-high safety.', rush: 4 },
  { id: 'C2', name: 'Cover 2 Zone', d: 'Two deep halves, corners squat the flats.', rush: 4 },
  { id: 'C3', name: 'Cover 3 Sky', d: 'Three deep, four under.', rush: 4 },
  { id: 'C4', name: 'Cover 4 Quarters', d: 'Four deep quarters. Safeties read the #2s.', rush: 4 },
  { id: 'FZ', name: 'Fire Zone Blitz', d: '5-man pressure, DE drops. 3 deep, 3 under.', rush: 5 },
  { id: 'SPY', name: 'Cover 1 QB Spy', d: 'Man coverage, MIKE mirrors the QB.', rush: 4 },
  { id: 'C0', name: 'Cover 0 Blitz', d: '6-man pressure. No help deep.', rush: 6 },
  { id: 'PREV', name: 'Prevent', d: '3-man rush, everybody deep.', rush: 3 },
);

// ---------------- situational AI play-calling ----------------
const CALLER = {
  sit(M) {
    const lead = M.poss === 'us' ? M.score.us - M.score.them : M.score.them - M.score.us;
    return { down: M.down, togo: M.toGo, ballOn: M.ballOn, q: M.q, clock: M.clock, lead, late: M.q >= 4 && M.clock < 300, rz: M.ballOn >= 80, gl: M.ballOn >= 95 };
  },
  // weight every play by situation; returns a weighted-random call (no immediate repeats)
  offense(M, filter) {
    const s = this.sit(M), recent = M.recentPlays || [];
    let passW = 0.5;
    if (s.down === 1) passW = 0.45; if (s.down >= 2 && s.togo >= 7) passW = 0.72; if (s.togo <= 2) passW = 0.3; if (s.down === 3 && s.togo >= 4) passW = 0.85;
    if (s.late && s.lead < 0) passW = 0.88; if (s.late && s.lead > 0) passW = 0.18; if (s.q === 2 && s.clock < 90 && s.lead <= 7) passW = 0.85;
    const runsThisDrive = M.driveRuns || 0;
    const scored = PLAYS.filter((p) => !filter || filter(p)).map((p) => {
      let w = p.type === 'pass' ? passW : 1 - passW;
      const deep = p.tag === 'Deep' || p.id === 'pa_post', quick = p.tag === 'Quick' || p.cat === 'screen';
      if (deep) w *= s.togo >= 10 || s.late && s.lead < 0 ? 1.5 : 0.6;
      if (quick) w *= s.togo <= 6 ? 1.4 : 0.9;
      if (p.cat === 'pa') w *= runsThisDrive >= 2 ? 1.8 : 0.5;
      if (p.form === 'GOAL_LINE') w *= s.gl ? 3 : 0.05;
      if (p.id === 'sneak') w *= s.togo <= 1 ? 2 : 0.02;
      if (p.id === 'fade') w *= s.rz ? 2.5 : 0.1;
      if (p.hail) w *= (s.late || (s.q === 2 && s.clock < 15)) && s.lead < 0 && s.ballOn < 70 && s.clock < 15 ? 20 : 0;
      if (p.form === 'I_FORM' && s.togo <= 3) w *= 1.4;
      if (p.carrier === 'QB' && !p.option) w *= 0.45;
      if (recent.includes(p.id)) w *= 0.25;
      return { p, w: Math.max(0.001, w) };
    });
    let tot = scored.reduce((a, b) => a + b.w, 0), r = Math.random() * tot;
    for (const x of scored) { r -= x.w; if (r <= 0) return x.p; }
    return scored[0].p;
  },
  recommend(M, n) { const out = []; for (let i = 0; i < 25 && out.length < n; i++) { const p = this.offense(M); if (!out.includes(p)) out.push(p); } return out; },
  defense(M) {
    const s = this.sit(M), r = Math.random();
    // defense perspective: "lead" here is the offense's lead
    if (s.late && s.lead < -8 && s.clock < 120) return r < 0.7 ? 'PREV' : 'C4';
    if (s.togo <= 2) return r < 0.45 ? 'C0' : r < 0.75 ? 'C1' : 'FZ';
    if (s.down >= 3 && s.togo >= 7) return r < 0.4 ? 'FZ' : r < 0.55 ? 'C0' : r < 0.8 ? 'C4' : 'C3';
    if (M.userScrambles >= 2 && r < 0.3) return 'SPY';
    return r < 0.25 ? 'C3' : r < 0.45 ? 'C2' : r < 0.65 ? 'C1' : r < 0.78 ? 'C4' : r < 0.88 ? 'FZ' : 'SPY';
  },
  remember(M, p) { M.recentPlays = [...(M.recentPlays || []), p.id].slice(-3); if (p.type === 'run') M.driveRuns = (M.driveRuns || 0) + 1; },
};

// ---------------- play scouting / overuse ----------------
// Call the same shot play too often and the defense sits on it: deep shots lock after 2 calls a half,
// any pass after 4 a game (6 for runs) — unless it's desperation time (3rd/4th & 20+, or the last 2:00 of a half).
// Every repeat also "keys" the defense: faster breaks on the ball, more INTs, tighter coverage.
const PLAYLOCK = {
  deep(p) { return p.tag === 'Deep' || p.id === 'pa_post' || p.id === '4v'; },
  desperate(G) { return (G.down >= 3 && G.toGo >= 20) || ((G.q === 2 || G.q >= 4) && G.clock <= 120); },
  hailOK(G) { return ((G.q === 2 || G.q >= 4) && G.clock <= 20) || (G.down >= 3 && G.toGo >= 25); },
  half(G) { return G.q <= 2 ? 1 : 2; },
  use(G, p) { return (G.playUse && G.playUse[p.id]) || 0; },
  hUse(G, p) { const h = G.playUseH; return h && h.h === this.half(G) ? h.c[p.id] || 0 : 0; },
  reason(G, p) {
    if (p.hail) return this.hailOK(G) ? null : 'LATE ONLY';
    if (this.desperate(G)) return null;
    if (this.deep(p) && this.hUse(G, p) >= 2) return 'SCOUTED';
    if (this.use(G, p) >= (p.type === 'pass' ? 4 : 6)) return 'SCOUTED';
    return null;
  },
  keyed(G, p) { return p ? U.clamp(this.use(G, p) * 0.12 + (this.deep(p) ? this.hUse(G, p) * 0.15 : 0), 0, 0.7) : 0; },
  mark(G, p) {
    G.playUse = G.playUse || {}; G.playUse[p.id] = (G.playUse[p.id] || 0) + 1;
    const h = this.half(G); if (!G.playUseH || G.playUseH.h !== h) G.playUseH = { h, c: {} };
    G.playUseH.c[p.id] = (G.playUseH.c[p.id] || 0) + 1;
  },
  flipped(p) { return p.flip ? p : Object.assign({}, p, { flip: true }); },
};
