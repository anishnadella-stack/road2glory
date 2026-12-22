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
  // ---- special-teams looks for trick plays. ident: which special-teams roster slot plays each engine slot (real names/numbers);
  //      st: the look the defense sees (it lines up in its return / block unit, not a base defense)
  PUNT_FAKE: { name: 'Punt', pers: 'st', st: 'punt', qb: -14, qbRole: 'K', slots: { RB: [-6.5, 0.8], X: [-0.6, -23], Z: [-0.6, 23], TE: [-1.4, 3.6], SL: [-1.4, -3.6] }, roles: { RB: 'S', X: 'CB', Z: 'CB' },
    ident: { QB: 'P', RB: 'PP', X: 'G2', Z: 'G1', TE: 'PW1', SL: 'PW2', C: 'LS', LG: 'PG2', RG: 'PG1', LT: 'PT2', RT: 'PT1' } },
  FG_FAKE: { name: 'Field Goal', pers: 'st', st: 'fg', qb: -7, qbY: 0.4, slots: { RB: [-9.6, -1.6], TE: [-0.8, 3.9], SL: [-0.8, -3.9], X: [-1.4, 5.1], Z: [-1.4, -5.1] }, roles: { RB: 'K', X: 'TE', Z: 'TE', SL: 'OL' },
    ident: { QB: 'H', RB: 'K', C: 'OL0', LG: 'OL-1', RG: 'OL1', LT: 'OL-2', RT: 'OL2', TE: 'OL3', SL: 'OL-3', X: 'OL4', Z: 'OL-4' } },
  WILDCAT: { name: 'Wildcat', pers: '21', qb: -0.6, qbY: 15, uc: false, slots: { RB: [-5, 0], SL: [-5, 1.8], X: [-0.5, -18], Z: [-1.2, 19], TE: [-0.8, 4] }, roles: { SL: 'RB' } },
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
// direct: the snap goes straight to that slot (no QB exchange). fake: special-teams fake (the defense reads it late).
// st: only from that special-teams situation ('punt' = 4th down, 'fg' = 4th down in range or a try).
const TRICK_PLAYS = [
  { id: 'fp_run', name: 'Fake Punt · Up Back Run', cat: 'trick', type: 'run', form: 'PUNT_FAKE', st: 'punt', fake: true, direct: 'RB', carrier: 'RB', hole: 6.5, tag: 'Fake', desc: 'Direct snap to the personal protector, he bounces outside the wing.' },
  { id: 'fp_pass', name: 'Fake Punt · Punter Pass', cat: 'trick', type: 'pass', form: 'PUNT_FAKE', st: 'punt', fake: true, routes: { X: 'go', Z: 'slant', TE: 'flat', SL: 'block', RB: 'block' }, read: ['TE', 'Z', 'X'], drop: 0.95, depth: 13.5, tag: 'Fake', desc: 'Punter catches it and finds the wing in the flat or the gunner on the slant.' },
  { id: 'ffg_pass', name: 'Fake FG · Holder Pass', cat: 'trick', type: 'pass', form: 'FG_FAKE', st: 'fg', fake: true, routes: { X: 'flat', Z: 'corner', TE: 'seam', SL: 'block', RB: 'swing' }, read: ['X', 'TE', 'Z', 'RB'], drop: 0.75, depth: 7, tag: 'Fake', desc: 'Holder pops up and throws to the wing.' },
  { id: 'ffg_run', name: 'Fake FG · Holder Sweep', cat: 'trick', type: 'run', form: 'FG_FAKE', st: 'fg', fake: true, carrier: 'QB', hole: 7, tag: 'Fake', desc: 'Holder takes it around the edge.' },
  { id: 'ffg_k', name: 'Fake FG · Kicker Keep', cat: 'trick', type: 'run', form: 'FG_FAKE', st: 'fg', fake: true, direct: 'RB', carrier: 'RB', hole: -9, tag: 'Fake', desc: 'Direct snap to the kicker, he bends it to the short side.' },
  { id: 'wc_pwr', name: 'Wildcat Power', cat: 'trick', type: 'run', form: 'WILDCAT', direct: 'RB', carrier: 'RB', hole: -3, pull: ['RG'], tag: 'Direct snap', desc: 'Direct snap to the back, guard pulls, QB split wide.' },
  { id: 'wc_sweep', name: 'Wildcat Jet', cat: 'trick', type: 'run', form: 'WILDCAT', direct: 'SL', carrier: 'SL', hole: 8, tag: 'Direct snap', desc: 'Direct snap to the jet back, sweep wide.' },
  // two-point / goal-to-go specials
  { id: 'gl_fade', name: 'Corner Fade', cat: 'goal', type: 'pass', form: 'GOAL_LINE', routes: { X: 'fade', Z: 'fade', SL: 'flat', TE: 'corner', RB: 'block' }, read: ['X', 'TE', 'Z', 'SL'], drop: 0.9, depth: 5, tag: 'Goal line', desc: 'Back-shoulder fades to both corners.' },
  { id: 'gl_snag', name: 'Snag', cat: 'goal', type: 'pass', form: 'BUNCH', routes: { X: 'slant', Z: 'corner', SL: 'spot', TE: 'flat', RB: 'block' }, read: ['SL', 'Z', 'TE', 'X'], drop: 0.9, depth: 5.5, tag: 'Goal line', desc: 'Corner-spot-flat triangle on one side.' },
  { id: 'gl_sprint', name: 'Sprint Out Option', cat: 'goal', type: 'pass', boot: true, form: 'GUN_TRIPS', routes: { X: 'post', Z: 'out5', SL: 'corner', TE: 'flat', RB: 'block' }, read: ['TE', 'SL', 'Z'], drop: 1.2, depth: 6, tag: 'Goal line', desc: 'QB rolls right: flat, corner, or run it in.' },
  { id: 'gl_qbsneak', name: 'QB Sneak', cat: 'goal', type: 'run', form: 'GOAL_LINE', carrier: 'QB', hole: 0.4, tag: 'Goal line', desc: 'Behind the center.' },
];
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
PLAYBOOK.push(...TRICK_PLAYS);
for (const p of PLAYBOOK) { if (!p.routes) p.routes = { X: 'block', Z: 'block', SL: 'block', TE: 'block', RB: 'block' }; }
PLAYS.length = 0; PLAYS.push(...PLAYBOOK);

// ---------------- defensive fronts / personnel ----------------
// roles: who plays what in this package; ident: which roster player (sub-package slots NB / DIME / DOLLAR / LB4 / DL5 come
// from the real depth chart). front: [slot, y] on the line; lbs: [slot, depth, y]; slotDB: [slot, receiver he aligns over];
// safeties: [slot, extra depth, y].
const DEF_FORMS = {
  '43': { name: '4-3 Base', short: '4-3', pers: '4 DL · 3 LB · 4 DB' },
  '34': { name: '3-4 Base', short: '3-4', pers: '3 DL · 4 LB · 4 DB', roles: { DT2: 'LB' }, ident: { DT2: 'LB4' },
    front: [['DE1', -2.7], ['DT1', 0], ['DE2', 2.7]], lbs: [['LB1', 1.3, -5.8], ['DT2', 1.3, 5.8], ['LB2', 5, -1.9], ['LB3', 5, 1.9]] },
  NICKEL: { name: 'Nickel 4-2-5', short: 'NICKEL', pers: '4 DL · 2 LB · 5 DB', roles: { LB3: 'CB' }, ident: { LB3: 'NB' }, lbs: [['LB1', 5, -2.6], ['LB2', 5.5, 1.6]], slotDB: [['LB3', 'SL']] },
  DIME: { name: 'Dime 4-1-6', short: 'DIME', pers: '4 DL · 1 LB · 6 DB', roles: { LB3: 'CB', LB1: 'CB' }, ident: { LB3: 'NB', LB1: 'DIME' }, lbs: [['LB2', 5.5, 0]], slotDB: [['LB3', 'SL'], ['LB1', 'TE']] },
  DOLLAR: { name: 'Dollar 4-0-7', short: 'DOLLAR', pers: '4 DL · 0 LB · 7 DB', roles: { LB3: 'CB', LB1: 'CB', LB2: 'S' }, ident: { LB3: 'NB', LB1: 'DIME', LB2: 'DOLLAR' }, lbs: [['LB2', 9, 0]], slotDB: [['LB3', 'SL'], ['LB1', 'TE']] },
  GL: { name: 'Goal Line 5-3-3', short: 'GOAL LINE', pers: '5 DL · 3 LB · 3 DB', roles: { LB3: 'DL', S1: 'LB' }, ident: { LB3: 'DL5', S1: 'LB4' },
    front: [['DE1', -4.2], ['DT1', -1.3], ['DT2', 1.3], ['DE2', 4.2], ['LB3', 6.6]], lbs: [['LB1', 3.4, -3], ['LB2', 3.4, 0], ['S1', 3.4, 3]], safeties: [['S2', -4, 0]] },
  PREV: { name: 'Prevent 3-2-6', short: 'PREVENT', pers: '3 DL · 2 LB · 6 DB', roles: { DT2: 'S', LB3: 'CB' }, ident: { DT2: 'DOLLAR', LB3: 'NB' },
    front: [['DE1', -3.6], ['DT1', 0], ['DE2', 3.6]], lbs: [['LB1', 10, -8], ['LB2', 12, 0], ['DT2', 21, 0]], slotDB: [['LB3', 'SL']], safeties: [['S1', 8, -10], ['S2', 8, 10]] },
};

// defensive calls: coverage shells (man / zone / match) and pressure packages. cat drives the playsheet tabs.
DEF_CALLS.length = 0;
DEF_CALLS.push(
  { id: 'C0', name: 'Cover 0', cat: 'man', d: 'All-out pressure, man across, no deep help.', rush: 6 },
  { id: 'C1', name: 'Cover 1 Man', cat: 'man', d: 'Man across, single-high free safety.', rush: 4 },
  { id: 'C2M', name: '2 Man Under', cat: 'man', d: 'Trail man underneath, two deep halves over the top.', rush: 4 },
  { id: 'SPY', name: 'Cover 1 QB Spy', cat: 'man', d: 'Man coverage, the MIKE mirrors the QB.', rush: 4 },
  { id: 'C2', name: 'Cover 2 Zone', cat: 'zone', d: 'Two deep halves, corners squat the flats.', rush: 4 },
  { id: 'C3', name: 'Cover 3 Sky', cat: 'zone', d: 'Three deep, four under.', rush: 4 },
  { id: 'C4', name: 'Cover 4 Quarters', cat: 'zone', d: 'Four deep quarters, three under.', rush: 4 },
  { id: 'C6', name: 'Cover 6', cat: 'zone', d: 'Quarter-quarter-half: quarters to the left, Cover 2 to the right.', rush: 4 },
  { id: 'C3M', name: 'Cover 3 Match', cat: 'match', d: 'Three-deep zone that carries verticals man-to-man.', rush: 4 },
  { id: 'C4M', name: 'Quarters Match', cat: 'match', d: 'Quarters: safeties read #2 and carry him vertical.', rush: 4 },
  { id: 'PALM', name: 'Cover 2 Palms', cat: 'match', d: '2-read: corners trap the flat at 8, safeties cap #1.', rush: 4 },
  { id: 'MIKE', name: 'Mike A-Gap', cat: 'blitz', d: 'Inside linebacker through the A gap, Cover 1 behind.', rush: 5 },
  { id: 'DBLA', name: 'Double A-Gap', cat: 'blitz', d: 'Both inside backers sugar the A gaps. Cover 0.', rush: 6 },
  { id: 'OLB', name: 'Outside LB Fire', cat: 'blitz', d: 'Outside backer off the edge, Cover 3 behind.', rush: 5 },
  { id: 'CBB', name: 'Corner Blitz', cat: 'blitz', d: 'Boundary corner comes, the safety rotates down to his man.', rush: 5 },
  { id: 'SB', name: 'Safety Blitz', cat: 'blitz', d: 'Strong safety off the edge, Cover 1 behind.', rush: 5 },
  { id: 'FZ', name: 'Fire Zone', cat: 'blitz', d: 'Zone blitz: 5 rush, the end drops. 3 deep, 3 under.', rush: 5 },
  { id: 'EDGE', name: 'Edge Pressure', cat: 'blitz', d: 'Both edges + four down, man behind.', rush: 6 },
  { id: 'DELAY', name: 'Delayed Mike', cat: 'blitz', d: 'The MIKE reads it for a beat, then comes late.', rush: 5 },
  { id: 'PREV', name: 'Prevent', cat: 'prevent', d: '3-man rush, everybody deep.', rush: 3 },
);
const DEF_CATS = [['man', 'MAN'], ['zone', 'ZONE'], ['match', 'MATCH'], ['blitz', 'BLITZ'], ['prevent', 'PREVENT']];
// pre-snap adjustments (all change alignment or technique in the engine)
const DEF_ADJ = {
  press: [['default', 'DEFAULT'], ['press', 'PRESS'], ['off', 'OFF']],
  lev: [['in', 'INSIDE LEV'], ['out', 'OUTSIDE LEV']],
  safety: [['normal', 'SAFETIES 12'], ['deep', 'DEEP 15'], ['shallow', 'DOWN 8']],
  line: [['default', 'LINE NORMAL'], ['pinch', 'PINCH'], ['wide', 'WIDE 9']],
  lb: [['default', 'LB NORMAL'], ['tight', 'LB UP'], ['deep', 'LB DEEP']],
};

// ---------------- situational AI play-calling ----------------
const CALLER = {
  sit(M) {
    const lead = M.poss === 'us' ? M.score.us - M.score.them : M.score.them - M.score.us;
    return { down: M.down, togo: M.toGo, ballOn: M.ballOn, q: M.q, clock: M.clock, lead, late: M.q >= 4 && M.clock < 300, rz: M.ballOn >= 80, gl: M.ballOn >= 95 };
  },
  // weight every play by situation; returns a weighted-random call (no immediate repeats)
  offense(M, filter, bias) {
    const s = this.sit(M), recent = M.recentPlays || [];
    let passW = 0.5;
    if (s.down === 1) passW = 0.45; if (s.down >= 2 && s.togo >= 7) passW = 0.72; if (s.togo <= 2) passW = 0.3; if (s.down === 3 && s.togo >= 4) passW = 0.85;
    if (s.late && s.lead < 0) passW = 0.88; if (s.late && s.lead > 0) passW = 0.18; if (s.q === 2 && s.clock < 90 && s.lead <= 7) passW = 0.85;
    const runsThisDrive = M.driveRuns || 0;
    const scored = PLAYS.filter((p) => !p.st && p.cat !== 'trick' && (p.cat !== 'goal' || s.gl) && (!filter || filter(p))).map((p) => {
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
      if (bias) { if (quick) w *= 1 + 1.6 * bias.quick; if (deep) w *= 1 + bias.deep; if (p.type === 'run') w *= Math.max(0.4, 1 + bias.run); }   // v34: what the CPU has learned about the other defence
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
    if (s.togo <= 2) return r < 0.3 ? 'C0' : r < 0.5 ? 'C1' : r < 0.62 ? 'DBLA' : r < 0.75 ? 'MIKE' : r < 0.88 ? 'EDGE' : 'FZ';
    if (s.down >= 3 && s.togo >= 7) return r < 0.25 ? 'FZ' : r < 0.35 ? 'C0' : r < 0.45 ? 'CBB' : r < 0.55 ? 'DELAY' : r < 0.75 ? 'C4M' : r < 0.88 ? 'C3M' : 'C2M';
    if (M.userScrambles >= 2 && r < 0.3) return 'SPY';
    const base = r < 0.2 ? 'C3' : r < 0.33 ? 'C2' : r < 0.48 ? 'C1' : r < 0.58 ? 'C4' : r < 0.65 ? 'C3M' : r < 0.71 ? 'C4M' : r < 0.76 ? 'C2M' : r < 0.8 ? 'C6' : r < 0.84 ? 'PALM' : r < 0.88 ? 'FZ' : r < 0.91 ? 'MIKE' : r < 0.94 ? 'OLB' : r < 0.96 ? 'SB' : r < 0.98 ? 'DELAY' : 'SPY';
    return base;
  },
  // the defense reads the offense's personnel before it subs: dime vs 4 wide, nickel vs 3, goal line vs heavy, prevent late
  defForm(M, call, play) {
    const F = play && FORMATIONS[play.form]; const s = this.sit(M);
    if (call === 'PREV') return 'PREV';
    if (F && F.pers === '22') return 'GL';
    const wr = F ? ['X', 'Z', 'SL', 'TE'].filter((k) => ((F.roles || {})[k] || ({ X: 'WR', Z: 'WR', SL: 'WR', TE: 'TE' })[k]) === 'WR').length : 3;
    if (s.down >= 3 && s.togo >= 12 && wr >= 3) return 'DOLLAR';
    if (wr >= 4) return 'DIME'; if (wr >= 3) return 'NICKEL';
    const abbr = M.oppAbbr || ''; let h = 0; for (const c of abbr) h = (h * 31 + c.charCodeAt(0)) % 97;
    return h % 3 === 0 ? '34' : '43';   // about a third of defenses are 3-4 base teams (stable per team)
  },
  remember(M, p) { M.recentPlays = [...(M.recentPlays || []), p.id].slice(-3); if (p.type === 'run') M.driveRuns = (M.driveRuns || 0) + 1; },
};

// ---------------- play scouting / overuse ----------------
// Call the same shot play too often and the defense sits on it: deep shots lock after 2 calls a half,
// any pass after 4 a game (6 for runs) — unless it's desperation time (3rd/4th & 20+, or the last 2:00 of a half).
// Every repeat also "keys" the defense: faster breaks on the ball, more INTs, tighter coverage.
// =====================================================================================================================
//  v30 · 1v1-ONLY PLAYBOOK. These plays live in MP_PLAYS (not PLAYS), so career, franchise, practice and the AI play
//  callers elsewhere never see them. `seq` is executed by the engine (trickStep): every exchange is a real handoff or a
//  pitch that flies and has to be caught; `paths` are scripted waypoints [dx from LOS, dy] for the men in the chain.
// =====================================================================================================================
Object.assign(FORMATIONS, {
  TUSH:    { name: 'Tush Push', pers: '22', qb: -1.1, uc: true, slots: { RB: [-2.3, 0.55], SL: [-2.3, -0.55], TE: [-0.8, 3.9], X: [-0.8, -3.9], Z: [-1.2, 6.2] }, roles: { SL: 'RB', X: 'TE', Z: 'TE' } },
  VICTORY: { name: 'Victory', pers: '22', qb: -1.1, uc: true, slots: { RB: [-7.5, 0], SL: [-2.6, -1.6], TE: [-2.6, 1.6], X: [-0.8, -3.9], Z: [-0.8, 3.9] }, roles: { SL: 'RB', X: 'TE', Z: 'TE' } },
  PHILLY:  { name: 'Gun Philly', pers: '11', qb: -5, slots: { RB: [-5, 1.5], TE: [-0.8, -4], SL: [-1.2, 10], X: [-0.5, -18], Z: [-0.5, 18] } },
});
const B5 = { X: 'block', Z: 'block', SL: 'block', TE: 'block', RB: 'block' };
const MP_PLAYS = [
  // ---- special situations / short yardage
  { id: 'victory', name: 'Victory Formation', cat: 'situ', type: 'run', form: 'VICTORY', carrier: 'QB', kneel: true, hole: 0, routes: B5, risk: 'LOW', exch: 0,
    desc: 'Snap, the QB takes a knee. Burns the clock while you protect a lead.', assign: { QB: 'Take the snap, kneel', RB: 'Safety valve deep', SL: 'Up-back protect', TE: 'Up-back protect', X: 'Wing block', Z: 'Wing block' } },
  { id: 'tush', name: 'Tush Push', cat: 'short', type: 'run', form: 'TUSH', carrier: 'QB', tush: true, hole: 0.2, routes: B5, risk: 'LOW', exch: 0,
    desc: 'QB under center, two backs on his hips. The line fires out and the pile pushes him over. Forward progress decides it.', assign: { QB: 'Sneak behind the center', RB: 'Push (right hip)', SL: 'Push (left hip)', TE: 'Down block', X: 'Down block', Z: 'Wing seal' } },
  // ---- trick plays
  { id: 'philly', name: 'Philly Special', cat: 'trick', type: 'pass', form: 'PHILLY', direct: 'RB', carrier: 'script', hole: -4, risk: 'HIGH', exch: 2,
    routes: { X: 'go', Z: 'post', SL: 'corner', TE: 'block', RB: 'block' },
    paths: { RB: [[-5.3, -3], [-5, -7], [-4.2, -10]], TE: [[-2.5, -1], [-6.5, -4], [-7, -9]], QB: [[-4.5, 3.5], [0, 7], [4, 9], [8, 10]] },
    seq: [{ pitch: 'TE', min: 0.25, call: 'REVERSE PITCH TO THE TE' }, { pass: ['QB', 'SL', 'Z'], after: 0.55 }],
    desc: 'Direct snap to the back, he pitches to the tight end coming the other way, and the tight end throws to the QB who slipped out.', assign: { RB: 'Direct snap · run left · pitch', TE: 'Reverse · catch pitch · throw', QB: 'Leak to the right flat', X: 'Go', Z: 'Post', SL: 'Corner' } },
  { id: 'flea', name: 'Flea Flicker', cat: 'trick', type: 'pass', form: 'SINGLEBACK', carrier: 'script', hole: 0, risk: 'HIGH', exch: 2,
    routes: { X: 'post', Z: 'go', SL: 'seam', TE: 'block' },
    paths: { RB: [[-3.4, 0.3], [-2.8, 1.6], [-2.7, 1.8]], QB: [[-3, -0.6], [-7.5, -0.3]] },
    seq: [{ give: 'RB' }, { lat: 'QB', min: 0.75, call: 'FLEA FLICKER!' }, { pass: ['Z', 'X', 'SL'], after: 0.65 }],
    desc: 'Handoff, the back runs to the line and pitches it back to the QB, who throws deep while the safeties bite.', assign: { QB: 'Hand off · drop · catch pitch · throw', RB: 'Run fake · pitch back', Z: 'Go', X: 'Post', SL: 'Seam' } },
  { id: 'dbl_rev', name: 'Double Reverse', cat: 'trick', type: 'run', form: 'SINGLEBACK', carrier: 'script', hole: 9, risk: 'HIGH', exch: 3, routes: B5,
    paths: { RB: [[-4, -2], [-3.8, -4.5]], SL: [[-1.5, -4], [-3.8, -10], [-4, -18], [-4, -24]], X: [[-1, -1, 1.1], [-5.5, -9], [-6, -20], [-3, -32]] },
    seq: [{ give: 'RB' }, { give: 'SL', call: 'REVERSE!' }, { give: 'X', call: 'DOUBLE REVERSE!' }, { run: true }],
    desc: 'Handoff left, reverse to the slot coming back, then a second reverse to the X heading right.', assign: { QB: 'Hand off', RB: 'Run left · hand to SL', SL: 'Reverse · hand to X', X: 'Double reverse · run' } },
  { id: 'rev_pass', name: 'Reverse Pass', cat: 'trick', type: 'pass', form: 'SINGLEBACK', carrier: 'script', hole: -6, risk: 'HIGH', exch: 2,
    routes: { X: 'go', TE: 'seam', Z: 'post', RB: 'block' },
    paths: { RB: [[-4, -2], [-3.8, -4.5]], SL: [[-1.5, -4], [-3.8, -10], [-4.5, -16], [-5, -21]] },
    seq: [{ give: 'RB' }, { give: 'SL', call: 'REVERSE!' }, { pass: ['X', 'TE', 'Z'], after: 0.7 }],
    desc: 'Handoff, reverse to the slot, and he pulls up and throws deep.', assign: { QB: 'Hand off', RB: 'Run left · hand to SL', SL: 'Reverse · throw', X: 'Go', TE: 'Seam', Z: 'Post' } },
  { id: 'hb_pass', name: 'Halfback Pass', cat: 'trick', type: 'pass', form: 'I_FORM', carrier: 'script', hole: 7, risk: 'MED', exch: 1,
    routes: { TE: 'corner', X: 'post', Z: 'go', SL: 'block' },
    paths: { RB: [[-6.5, 4], [-5.5, 9], [-4.5, 12]] },
    seq: [{ pitch: 'RB', min: 0.15, call: 'TOSS' }, { pass: ['TE', 'Z', 'X'], after: 0.9 }],
    desc: 'Toss sweep look; the back pulls up and throws.', assign: { QB: 'Toss to the back', RB: 'Catch the toss · throw', TE: 'Corner', Z: 'Go', X: 'Post', SL: 'Lead block' } },
  { id: 'fk_hand_pass', name: 'Fake Handoff · Boot', cat: 'trick', type: 'pass', form: 'SINGLEBACK', carrier: 'script', hole: 1, risk: 'LOW', exch: 0,
    routes: { X: 'deepcross', Z: 'go', TE: 'flat', SL: 'post' },
    paths: { RB: [[-3.5, 0.8], [0, 3], [1, 6]], QB: [[-3.2, 0.6], [-6, -5], [-6.5, -9]] },
    seq: [{ fake: 'RB' }, { pass: ['TE', 'X', 'Z'], after: 0.9 }],
    desc: 'Fake the handoff, the QB boots away from the flow and throws.', assign: { QB: 'Fake · boot left · throw', RB: 'Fake through the line', TE: 'Flat', X: 'Deep cross', Z: 'Go', SL: 'Post' } },
  { id: 'fk_pass_hand', name: 'Fake Pass · Delay Handoff', cat: 'trick', type: 'pass', form: 'SINGLEBACK', carrier: 'script', hole: 1, risk: 'MED', exch: 1,
    routes: { X: 'go', Z: 'go', SL: 'seam', TE: 'block' },
    paths: { QB: [[-4.5, 0], [-5.2, 0]], RB: [[-5.6, 0.9], [-5.4, 0.5]] },
    seq: [{ wait: 0.85, pump: true }, { give: 'RB', call: 'DELAYED HANDOFF' }, { run: true }],
    desc: 'Show pass: the QB drops and pumps, then hands it to the back sitting in protection.', assign: { QB: 'Drop · pump · hand off', RB: 'Show protection · take the delay', X: 'Clear', Z: 'Clear', SL: 'Clear' } },
  { id: 'end_around', name: 'End Around', cat: 'trick', type: 'run', form: 'SINGLEBACK', carrier: 'script', hole: -10, risk: 'MED', exch: 1, routes: B5,
    paths: { Z: [[-1.5, -6], [-3.4, -13], [-3, -20], [1, -28]] },
    seq: [{ give: 'Z', min: 0.3, call: 'END AROUND!' }, { run: true }],
    desc: 'The Z comes back behind the QB and takes it around the other end.', assign: { QB: 'Hand to Z', Z: 'End around', RB: 'Lead block' } },
  { id: 'hook_lat', name: 'Hook and Lateral', cat: 'trick', type: 'pass', form: 'GUN_TRIPS', carrier: 'script', hole: -10, risk: 'HIGH', exch: 2,
    routes: { SL: 'hitch', Z: 'go', X: 'post', TE: 'block' },
    paths: { RB: [[-3, 5], [-1, 8.5], [1, 10.5], [1.5, 11.5]] },
    seq: [{ pass: ['SL'], after: 1.45 }, { catchLat: 'RB', min: 0.05, call: 'HOOK AND LATERAL!' }, { run: true }],
    desc: 'Hitch to the slot, the back trails him and takes the lateral up the sideline.', assign: { QB: 'Throw the hitch', SL: 'Hitch · catch · lateral', RB: 'Trail the slot', Z: 'Go (clear)', X: 'Post', TE: 'Flat' } },
  { id: 'statue', name: 'Statue of Liberty', cat: 'trick', type: 'pass', form: 'SINGLEBACK', carrier: 'script', hole: 8, risk: 'MED', exch: 1,
    routes: { X: 'go', Z: 'go', SL: 'seam', TE: 'block' },
    paths: { QB: [[-5.5, 0], [-6, 0]], RB: [[-4, -1.5], [-6.6, -1.4], [-6.9, 1.2], [-4.5, 6], [0, 9]] },
    seq: [{ wait: 1.0, statue: true }, { give: 'RB', call: 'STATUE OF LIBERTY!' }, { run: true }],
    desc: 'The QB drops and holds the ball up like he is about to throw; the back circles behind and takes it from his hand.', assign: { QB: 'Drop · statue pose', RB: 'Circle behind · take it', X: 'Clear', Z: 'Clear', SL: 'Clear' } },
  { id: 'fk_sneak', name: 'Fake QB Sneak · Pitch', cat: 'trick', type: 'run', form: 'I_FORM', carrier: 'script', hole: 8, risk: 'MED', exch: 1, routes: B5,
    paths: { QB: [[-0.6, 0], [-0.5, 0]], RB: [[-6.5, 3], [-5, 8], [-3, 12]] },
    seq: [{ wait: 0.45 }, { pitch: 'RB', call: 'FAKE SNEAK · PITCH!' }, { run: true }],
    desc: 'The line surges like a sneak, the QB spins and pitches to the back on the edge.', assign: { QB: 'Sneak step · pitch', RB: 'Sweep right', SL: 'Lead' } },
  { id: 'dbl_lat', name: 'Double Lateral', cat: 'trick', type: 'run', form: 'GUN_TRIPS', carrier: 'script', hole: 10, risk: 'HIGH', exch: 2, routes: B5,
    paths: { RB: [[-5, 4], [-3.5, 9], [-1.5, 13]], SL: [[-3, -2], [-6, -1], [-5, 2], [-3, 6], [-1, 9]] },
    seq: [{ pitch: 'RB', min: 0.15 }, { lat: 'SL', min: 0.5, call: 'DOUBLE LATERAL!' }, { run: true }],
    desc: 'Pitch to the back on the sweep, he laterals to the slot trailing outside.', assign: { QB: 'Pitch', RB: 'Sweep · lateral', SL: 'Trail outside · finish' } },
  { id: 'rev_lat', name: 'Reverse Lateral', cat: 'trick', type: 'run', form: 'SINGLEBACK', carrier: 'script', hole: -12, risk: 'HIGH', exch: 3, routes: B5,
    paths: { RB: [[-4, -2], [-3.8, -4.5]], SL: [[-1.5, -4], [-3.8, -10], [-4, -20], [-2, -26]], X: [[-3, -1], [-8, -1.5], [-8.5, -3]] },
    seq: [{ give: 'RB' }, { give: 'SL', call: 'REVERSE!' }, { lat: 'X', min: 0.6, call: 'LATERAL!' }, { run: true }],
    desc: 'Handoff, reverse to the slot, and he laterals to the X trailing behind him.', assign: { QB: 'Hand off', RB: 'Run left · hand to SL', SL: 'Reverse · lateral', X: 'Trail · finish' } },
  { id: 'multi_lat', name: 'Triple Lateral', cat: 'trick', type: 'run', form: 'GUN_TRIPS', carrier: 'script', hole: 12, risk: 'HIGH', exch: 3, routes: B5,
    paths: { RB: [[-5, 4], [-3, 9], [-1, 12]], SL: [[-3, -2], [-6, -1], [-5, 2], [-3, 6], [-1, 9]], Z: [[-2, -3], [-7, -4], [-7.5, -2], [-6.5, 1]] },
    seq: [{ pitch: 'RB', min: 0.15 }, { lat: 'SL', min: 0.6 }, { lat: 'Z', min: 0.6, call: 'TRIPLE LATERAL!' }, { run: true }],
    desc: 'Pitch, lateral, lateral: the back, the slot and the Z each have to secure it before it goes again.', assign: { QB: 'Pitch', RB: 'Sweep · lateral', SL: 'Trail · lateral', Z: 'Trail wide · finish' } },
];
MP_PLAYS.forEach((p) => { p.mp = true; p.read = p.read || (p.seq && (p.seq.find((s) => s.pass) || {}).pass) || ['X']; p.drop = p.drop || 1; p.depth = p.depth || 7; p.tag = p.tag || (p.cat === 'trick' ? 'Trick' : p.cat === 'short' ? 'Short yardage' : 'Situational'); });
// play lookup for 1v1 (stock playbook + the 1v1-only plays)
function mpPlayById(id) { return PLAYS.find((p) => p.id === id) || MP_PLAYS.find((p) => p.id === id) || null; }
const PLAYLOCK = {
  deep(p) { return p.tag === 'Deep' || p.id === 'pa_post' || p.id === '4v'; },
  desperate(G) { return (G.down >= 3 && G.toGo >= 20) || ((G.q === 2 || G.q >= 4) && G.clock <= 120); },
  hailOK(G) { return ((G.q === 2 || G.q >= 4) && G.clock <= 20) || (G.down >= 3 && G.toGo >= 25); },
  half(G) { return G.q <= 2 ? 1 : 2; },
  use(G, p) { return (G.playUse && G.playUse[p.id]) || 0; },
  hUse(G, p) { const h = G.playUseH; return h && h.h === this.half(G) ? h.c[p.id] || 0 : 0; },
  // special-teams fakes: fake punt on 4th down only; fake FG on 4th down (in range) or a try (fake XP)
  trickOK(G, p, two) { if (p.st === 'punt') return !two && G.down === 4; if (p.st === 'fg') return two || (G.down === 4 && 100 - G.ballOn + 17 <= 62); return true; },
  reason(G, p) {
    if (p.st && !this.trickOK(G, p, G.two)) return p.st === 'punt' ? '4TH DOWN ONLY' : '4TH DOWN / TRY';
    if (p.mp && p.cat === 'trick' && this.hUse(G, p) >= 1) return 'USED THIS HALF';   // they've seen it
    if (p.kneel || p.tush) return null;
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
