// v43 headless: commentary booth (no repeats inside its memory, cooldowns, priorities, only real stats quoted),
// crowd reactions never crash on any result, career look merges into APPEAR (old saves without a look are unchanged),
// the look never touches ratings, and the audio mixer persists with old {on,vol} saves still loading.
const ctx = require('../../lib/game').load({ seed: 4343, quiet: true });
const { CAREER, APPEAR, BOOTH, AUDIO, MATCH, PLAYERDB, U } = ctx;
let pass = 0, fail = 0; const T = (ok, name) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); ok ? pass++ : fail++; };
const said = []; AUDIO.say = (t) => said.push(String(t)); AUDIO.speakNow = (t) => { said.push(String(t)); return false; };   // v48: the booth speaks through its queue
const o = PLAYERDB.all()[0]; PLAYERDB.start(o, { keep: true, arch: PLAYERDB.arch(o) }); const C = CAREER.C;
// ---- APPEAR / look
const seed = ctx.RTGUI.ap(C.player), base = JSON.stringify(APPEAR.of(seed));
T(!C.player.look && JSON.stringify(APPEAR.of(seed)) === JSON.stringify(APPEAR.base(seed)), 'old career without a look: appearance is the generated one');
const R0 = JSON.stringify(C.player.ratings), w0 = C.player.weight, h0 = C.player.height;
C.player.look = { v: 1, hand: 'L', skinI: 6, hairC: 2, hair: 4, beard: 3, visor: true, visorC: 1, sleeve: 2, gloves: 1, cleat: 1, fm: 2, tat: 1, tatSide: 1, morph: { jaw: 0.8, power: 1.1 } };
APPEAR.bump(); const A = APPEAR.of(seed);
T(A.skin === APPEAR.SKIN[6] && A.hairC === APPEAR.HAIRC[2] && A.hair === 4 && A.beard === 3 && A.visor === true && A.visorC === APPEAR.VISORC[1] && A.sleeve === 2 && A.gloves === 1 && A.cleat === '#f2f2f2' && A.fm === 2 && A.tat === 1 && A.morph.jaw === 0.8, 'career look merges into the appearance');
T(JSON.stringify(C.player.ratings) === R0 && C.player.weight === w0 && C.player.height === h0, 'a look never changes ratings, height or weight');
MATCH.C = C; const us = MATCH.userBlock(); T(us.lefty === true && us.w === w0, 'lefty reaches the match setup as a presentation flag; weight unchanged');
T(APPEAR.of(seed + 1).custom !== true || !!APPEAR.look(seed + 1), 'other players are not affected by the career look');
const json = JSON.parse(JSON.stringify(C)); T(json.player.look.hand === 'L' && json.player.look.morph.power === 1.1, 'the look round-trips through JSON (save format)');
delete C.player.look; APPEAR.bump(); T(JSON.stringify(APPEAR.of(seed)) === base, 'removing the look restores the generated appearance');
// ---- booth
const M = MATCH.newMatch(C, C.season.gi || 0); MATCH.C = C; MATCH.M = M; BOOTH.reset(M, C);
const lines = new Set(); let rep = 0;
for (let i = 0; i < 12; i++) { BOOTH.busyUntil = 0; BOOTH.cool = {}; const t = BOOTH.pick('big', { n: 'Smith', y: 20, off: 'Cadets' }); if (lines.has(t)) rep++; lines.add(t); }
T(rep <= 12 - BOOTH.L.big.length, 'no line repeats until the category is used up (' + rep + ' repeats in 12)');
said.length = 0; BOOTH.reset(M, C); BOOTH.say('first line here', 2); BOOTH.say('second line', 2); T(said.length === 1, 'never talks over itself at the same priority');
BOOTH.say('TOUCHDOWN big', 3); T(said.length === 1 && BOOTH.q.length >= 1 && BOOTH.q[0].pri === 3, 'a big moment waits for the line to finish, first in the queue (v48)');
said.length = 0; BOOTH.reset(M, C); BOOTH.line('redzone', {}, 2); BOOTH.speaking = false; BOOTH.hardEnd = 0; BOOTH.busyUntil = 0; BOOTH.line('redzone', {}, 2); T(said.length === 1, 'category cooldown holds a repeat back');
M.stats = { rushYds: 87, rushAtt: 12 }; C.player.pos = 'HB'; const g = BOOTH.statFor(M.stats, 'HB'); T(g && g[0] === 87 && g[1] === 'rushing yards', 'stat lines quote the real game numbers');
T(BOOTH.statFor({ rushYds: 3 }, 'HB') === null, 'no stat line when there is nothing real to say');
const allT = Object.values(BOOTH.L).flat(); T(allT.length >= 120, 'library has ' + allT.length + ' lines');
const filled = BOOTH.fill('{n} with {y} for the {off}', { n: 'Ray', y: 12, off: 'Tigers' }); T(filled === 'Ray with 12 for the Tigers', 'templates fill');
// every result kind through crowdReact without throwing
MATCH.S = { user: null, carrier: { name: 'Lee' }, ev: {} }; let threw = null;
const RS = [{ td: true, yards: 45 }, { defTD: true }, { turnover: true, desc: 'INTERCEPTED' }, { turnover: true, desc: 'FUMBLE' }, { sack: true, yards: -7 }, { safety: true }, { kind: 'fg', good: true }, { kind: 'fg', good: false }, { kind: 'pat', good: true }, { yards: 22 }, { type: 'inc', yards: 0 }, { yards: 11 }, { yards: 2 }, { type: 'penalty', penYds: -10, desc: 'Holding' }];
for (const late of [false, true]) { M.q = late ? 4 : 1; M.clock = 60; for (const r of RS) { M.down = r.type === 'inc' ? 3 : 4; M.toGo = 5; try { MATCH.crowdReact(Object.assign({ yards: 0, desc: '' }, r)); } catch (e) { threw = e.message; } } }
T(!threw, 'crowd + booth handle every result type ' + (threw || ''));
// ---- audio settings
T(AUDIO.pref('amute', 'crowd') && AUDIO.mute.crowd === true && AUDIO.chan('crowd') === 0, 'muting a channel zeroes it');
AUDIO.setMix('comm', 0.4); const st = JSON.parse(ctx.localStorage.getItem('rtg_audio')); T(st.mix.comm === 0.4 && st.mute.crowd === true && st.vol != null, 'mixer persists with the old keys');
ctx.localStorage.setItem('rtg_audio', JSON.stringify({ on: true, vol: 0.5 })); AUDIO.load(); T(AUDIO.vol === 0.5 && AUDIO.on === true, 'old {on,vol} audio settings still load');
T(/data-amix="master"/.test(AUDIO.settingsHTML()) && (AUDIO.settingsHTML().match(/data-amix=/g) || []).length === 6, 'settings section has master + 5 channels (v45: music)');
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
