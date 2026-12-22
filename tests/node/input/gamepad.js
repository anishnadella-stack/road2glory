// Controller support (v34): a standard-mapping gamepad drives the same key codes as the keyboard; both work together.
const { load } = require('../../lib/paths');
let pad = null; const ctx = load(['util', 'input'], { navigator: { getGamepads: () => [pad] } });
const IN = ctx.IN; let pass = 0, fail = 0; const T = (ok, name) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); ok ? pass++ : fail++; };
const mk = (o) => ({ connected: true, axes: o.axes || [0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: !!(o.b || []).includes(i), value: (o.b || []).includes(i) ? 1 : 0 })) });
pad = mk({ axes: [0.9, -0.8], b: [7] }); IN.padPoll();
T(IN.d('KeyD') && IN.d('KeyW') && IN.d('ShiftLeft') && !IN.d('KeyA'), 'left stick → WASD, right trigger → sprint');
pad = mk({ b: [0] }); IN.flush(); IN.padPoll(); T(IN.p('Space') && IN.d('Space') && IN.r('KeyD'), 'A pressed → Space (snap / dive); released stick → key released');
pad = mk({ b: [4, 2] }); IN.flush(); IN.padPoll(); T(IN.d('Digit3') && !IN.d('KeyF'), 'hold LB + X → receiver 3 (not the stiff arm)');
pad = mk({ b: [9] }); IN.flush(); IN.padPoll(); T(IN.p('Escape'), 'Start → pause');
IN.down.KeyA = true; pad = mk({}); IN.flush(); IN.padPoll(); T(IN.d('KeyA'), 'the keyboard keeps working alongside the pad');
pad = mk({ axes: [0.2, 0.1] }); IN.flush(); IN.padPoll(); T(!IN.d('KeyD') && !IN.d('KeyS'), 'stick dead zone ignores drift');
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
