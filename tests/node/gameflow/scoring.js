// v35 scoring-event regression: a touchdown and the try after it are different events, in every consumer.
// Real engine plays (createPlay → endPlay) are fed through the real career MATCH and 1v1 MP code. For each case the
// test checks points, scorebug/banner text, announcer call, play-by-play log, player stats, team box score,
// replay classification and the celebration trigger. Rulesets: HS, college, NFL.
const ctx = require('../../lib/game').load({ seed: 3505, quiet: true });
const { MATCH, PLAYERDB, CAREER, GAMEFLOW, SCOREEV, REPLAY, MOMENTUM, MP, AUDIO } = ctx;
let pass = 0, fail = 0; const T = (ok, name) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); ok ? pass++ : fail++; };

// a few elements whose text we need to read back (the loader's DOM stubs forget what they are given)
const els = {};
const fakeEl = () => ({ innerHTML: '', textContent: '', className: '', style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } }, appendChild() {}, remove() {}, addEventListener() {}, querySelector: () => fakeEl(), querySelectorAll: () => [] });
const realGet = ctx.document.getElementById;
ctx.document.getElementById = (id) => (['banner', 'flash'].includes(id) ? (els[id] = els[id] || fakeEl()) : realGet(id));
const said = []; AUDIO.say = (t) => { said.push(String(t)); }; AUDIO.speakNow = (t) => { said.push(String(t)); return false; };   // v48: booth lines go through BOOTH's queue → speakNow AUDIO.pop = AUDIO.groan = AUDIO.ooh = () => {};
const realAdvance = MATCH.advance; MATCH.advance = function () {};   // one play at a time: playDone must not run the rest of the game
MATCH.saveMid = () => {};

function career(name) {
  const o = PLAYERDB.all().find((x) => x.n === name); PLAYERDB.start(o, { keep: true, arch: PLAYERDB.arch(o) });
  const C = CAREER.C; C.story.queue = []; return C;
}
function freshMatch(C) {
  const M = MATCH.newMatch(C, C.season.gi); MATCH.C = C; MATCH.M = M; M.simGame = true; GAMEFLOW.adopt(M, M.level);
  M.q = 2; M.clock = 400; M.kickoffPending = false; M.score = { us: 10, them: 10 }; M.scoring = []; return M;
}
// a real engine play. how: 'passTD' (user QB throws, WR scores), 'runTD' (user carries), 'stopped' (tackled at the 1),
// 'pick6' (defender returns an interception), 'safety' (user tackled in his own end zone)
function enginePlay(M, how) {
  const st = MATCH.setupFor('scrimmage', ctx.CALLER.offense(M), ctx.CALLER.defense(M));
  const S = ctx.createPlay(st); S.snapAt = 0.02; const NOIN = { d: () => false, p: () => false, r: () => false };
  for (let i = 0; i < 120 && S.phase !== 'live'; i++) ctx.stepPlay(S, 1 / 120, NOIN);
  const u = S.user, wr = S.P.find((p) => p.team === 'O' && p !== u && ['X', 'Z', 'SL', 'TE'].includes(p.slot)), db = S.P.find((p) => p.team === 'D');
  const hold = (p, x) => { S.carrier = p; S.ball.st = 'held'; S.ball.holder = p; p.x = x; };
  if (how === 'passTD') { S.thrown = true; S.pass = { target: wr }; S.caught = wr; hold(wr, 101); ctx.endPlay(S, 'td', 101); }
  else if (how === 'runTD') { S.play = Object.assign({}, S.play, { type: 'run', carrier: 'QB' }); hold(u, 100.5); ctx.endPlay(S, 'td', 100.5); }
  else if (how === 'stopped') { S.play = Object.assign({}, S.play, { type: 'run', carrier: 'QB' }); hold(u, 99.2); ctx.endPlay(S, 'tackle', 99.2); }
  else if (how === 'pick6') { S.thrown = true; S.pass = { target: wr }; S.intBy = db; hold(db, -0.5); ctx.endPlay(S, 'td', -0.5); }
  else if (how === 'safety') { S.play = Object.assign({}, S.play, { type: 'run', carrier: 'QB' }); hold(u, -0.6); ctx.endPlay(S, 'tackle', -0.6); }
  S.over = true; S.phase = 'dead'; return S;
}
const statSum = (M, k) => (M.stats && M.stats[k]) || 0;
// play one result through the career code exactly as the live loop does, and record every consumer's view of it
function careerPlay(M, S) {
  MATCH.S = S; const R = S.result; said.length = 0; els.banner = fakeEl(); { const B = ctx.BOOTH; if (B && B.q) { B.q.length = 0; B.speaking = false; B.hardEnd = 0; B.lastTalk = -99; } }
  MATCH.bannerOn = false; MATCH.banner(R);
  const view = { R, ev: SCOREEV.classify(R), banner: els.banner.innerHTML, bannerCls: els.banner.className, call: said.slice(), celebrate: SCOREEV.celebrates(R) && (S.carrier === S.user || S.caught === S.user || S.intBy === S.user),
    anyCelebrate: SCOREEV.celebrates(R), replayWorth: !!REPLAY.worth(R), mom: MOMENTUM.delta(R, { toGo: 3, down: 1 }) };
  const shots = REPLAY.shots({ R, n: 200, snapI: 20, ev: [{ k: 'whistle', i: 190, x: 100, y: 26 }], S: { ball: { x: 100, y: 26 } } });
  view.replayTag = shots.map((x) => x.tag || x.ang.name).join(',');
  const before = { score: Object.assign({}, M.score), log: M.log.length, box: (M.box || []).length, scoring: M.scoring.length, passTD: statSum(M, 'passTD'), rushTD: statSum(M, 'rushTD'), twoPt: statSum(M, 'twoPt'), passYds: statSum(M, 'passYds'), rushYds: statSum(M, 'rushYds') };
  try { MATCH.playDone(); } catch (e) { view.err = e.message; }
  view.d = { us: M.score.us - before.score.us, them: M.score.them - before.score.them };
  view.log = M.log.slice(before.log).join(' | '); view.box = (M.box || []).slice(before.box); view.events = M.scoring.slice(before.scoring).map((e) => e.ev);
  for (const k of ['passTD', 'rushTD', 'twoPt', 'passYds', 'rushYds']) view['d_' + k] = statSum(M, k) - before[k];
  return view;
}
const noTD = (v) => !/TOUCHDOWN/i.test(v.banner) && !v.call.some((c) => /touchdown|six!/i.test(c)) && !/TOUCHDOWN/.test(v.log);

const players = { hs: 'Daylen Austin-Harvey', college: 'Arch Manning', nfl: 'Patrick Mahomes' };
for (const lvl of ['hs', 'college', 'nfl']) {
  const C = career(players[lvl]); const L = lvl + ': ';
  if (C.player.pos !== 'QB') { T(false, L + 'test career is a QB (' + C.player.pos + ')'); continue; }
  // 1. regular touchdown
  { const M = freshMatch(C); M.poss = 'us'; MATCH.give('us', 92); const v = careerPlay(M, enginePlay(M, 'passTD'));
    T(!v.err && v.ev === 'td' && v.d.us === 6 && M.patPending === 'us', L + 'TD: +6 and a try pending (' + v.ev + ', +' + v.d.us + (v.err ? ', ' + v.err : '') + ')');
    T(/TOUCHDOWN/.test(v.banner) && v.call.some((c) => /touchdown|six|scores/i.test(c)) && /TOUCHDOWN/.test(v.log), L + 'TD: banner, call and log say touchdown');
    T(v.d_passTD === 1 && v.box.length === 1 && v.box[0].td, L + 'TD: QB passing TD +1, box score row marked TD');
    T(v.anyCelebrate && v.replayWorth && /BROADCAST/.test(v.replayTag) && v.mom > 0.3 && v.events.join() === 'td', L + 'TD: touchdown celebration (scorer is the WR), replay package, momentum, scoring summary'); }
  // 2. TD then 2-point try GOOD (live engine try)
  { const M = freshMatch(C); M.poss = 'us'; MATCH.give('us', 92); careerPlay(M, enginePlay(M, 'passTD'));
    const sc = M.score.us; MATCH.setupTry('us', GAMEFLOW.rules(M.level).twoFrom); const S = enginePlay(M, 'passTD'); const v = careerPlay(M, S);
    T(S.setup.isTry && v.R.conv && !v.R.td && !v.R.defTD, L + '2PT good: engine marks the try as a conversion, never a touchdown');
    T(v.ev === 'two_good' && v.d.us === 2 && M.score.us === sc + 2, L + '2PT good: exactly +2 (' + v.d.us + ')');
    T(/TWO-POINT CONVERSION GOOD/.test(v.banner) && /conv good/.test(v.bannerCls) && noTD(v), L + '2PT good: banner "' + v.banner.replace(/<[^>]+>/g, ' ').trim().slice(0, 40) + '", no touchdown text');
    T(v.call.length && v.call.every((c) => /conver|two/i.test(c)), L + '2PT good: announcer calls the conversion ("' + v.call[0] + '")');
    T(/2-PT TRY GOOD/.test(v.log) && v.events.join() === 'two_good', L + '2PT good: play-by-play and scoring summary');
    T(v.d_passTD === 0 && v.d_passYds === 0 && v.d_twoPt === 1 && v.box.length === 0, L + '2PT good: no TD / yards credited, 2-point conversion +1, no box row');
    T(!v.anyCelebrate && !v.celebrate, L + '2PT good: no touchdown celebration');
    T(v.replayWorth && /TWO-POINT CONVERSION GOOD/.test(v.replayTag) && !/BROADCAST/.test(v.replayTag), L + '2PT good: replay tagged as the conversion (' + v.replayTag + ')');
    T(v.mom > 0 && v.mom < 0.2, L + '2PT good: small momentum swing (' + v.mom + ')');
    T(M.kickoffPending && M.kicking === 'us' && !M.two && !M.patPending, L + '2PT good: then a kickoff, nothing pending'); }
  // 2b. the user himself runs it in: touchdown celebrates, his conversion run does not
  { const M = freshMatch(C); M.poss = 'us'; MATCH.give('us', 95); const a = careerPlay(M, enginePlay(M, 'runTD'));
    MATCH.setupTry('us', GAMEFLOW.rules(M.level).twoFrom); const b = careerPlay(M, enginePlay(M, 'runTD'));
    T(a.celebrate && a.d_rushTD === 1 && a.d.us === 6, L + 'user TD run: celebrates, rushing TD +1');
    T(!b.celebrate && b.ev === 'two_good' && b.d_rushTD === 0 && b.d_rushYds === 0 && b.d_twoPt === 1 && b.d.us === 2, L + 'user 2-point run: +2, conversion credited, no TD / yards, no celebration'); }
  // 3. TD then 2-point try FAILED
  { const M = freshMatch(C); M.poss = 'us'; MATCH.setupTry('us', GAMEFLOW.rules(M.level).twoFrom); M.patPending = 'us'; const v = careerPlay(M, enginePlay(M, 'stopped'));
    T(v.ev === 'two_fail' && v.d.us === 0 && v.d.them === 0, L + '2PT failed: no points');
    T(/TWO-POINT TRY FAILED/.test(v.banner) && /conv fail/.test(v.bannerCls) && noTD(v) && /2-PT TRY FAILED/.test(v.log), L + '2PT failed: banner + log say failed, no touchdown text');
    T(v.d_rushYds === 0 && v.d_twoPt === 0 && !v.anyCelebrate && !/BROADCAST|PYLON/.test(v.replayWorth ? 'x' : ''), L + '2PT failed: no stats, no celebration');
    T(v.events.join() === 'two_fail' && M.kickoffPending, L + '2PT failed: summary + kickoff'); }
  // 4/5. TD then extra point good / no good
  for (const good of [true, false]) {
    const M = freshMatch(C); M.poss = 'us'; M.patPending = 'us'; said.length = 0; { const B = ctx.BOOTH; if (B && B.q) { B.q.length = 0; B.speaking = false; B.hardEnd = 0; B.lastTalk = -99; } } const R = { kind: 'pat', good, desc: good ? 'EXTRA POINT IS GOOD' : 'NO GOOD', stats: {} };
    els.banner = fakeEl(); MATCH.banner(R); const b = els.banner.innerHTML; const s0 = M.score.us; MATCH.resolveTry('us', 'kick', R);
    T(SCOREEV.classify(R) === (good ? 'xp_good' : 'xp_miss') && M.score.us - s0 === (good ? 1 : 0) && !/TOUCHDOWN/.test(b) && !SCOREEV.celebrates(R) && M.scoring.slice(-1)[0].ev === (good ? 'xp_good' : 'xp_miss'),
      L + 'XP ' + (good ? 'good: +1' : 'missed: +0') + ', no touchdown presentation');
  }
  // 6. defensive touchdown (pick six) — a touchdown for the other team
  { const M = freshMatch(C); M.poss = 'us'; MATCH.give('us', 40); const v = careerPlay(M, enginePlay(M, 'pick6'));
    T(v.ev === 'def_td' && v.d.them === 6 && v.d.us === 0 && M.patPending === 'them', L + 'pick six: +6 for the defence, their try (' + v.ev + ' ' + JSON.stringify(v.d) + ')');
    T(/PICK SIX/.test(v.banner) && v.anyCelebrate && !v.celebrate && v.events.join() === 'def_td', L + 'pick six: banner, no celebration for the user, summary'); }
  // 6b. defence returns a 2-point try (college / NFL only)
  { const M = freshMatch(C); M.poss = 'us'; MATCH.setupTry('us', GAMEFLOW.rules(M.level).twoFrom); M.patPending = 'us'; const v = careerPlay(M, enginePlay(M, 'pick6'));
    const pts = GAMEFLOW.rules(M.level).defTry ? 2 : 0;
    T(v.ev === 'def_two' && v.d.them === pts && v.d.us === 0 && !v.anyCelebrate && noTD(v), L + 'defence returns the try: +' + pts + ' (' + JSON.stringify(v.d) + '), no touchdown'); }
  // 7. safety
  { const M = freshMatch(C); M.poss = 'us'; MATCH.give('us', 2); const v = careerPlay(M, enginePlay(M, 'safety'));
    T(v.ev === 'safety' && v.d.them === 2 && /SAFETY/.test(v.banner) && !v.anyCelebrate && v.events.join() === 'safety', L + 'safety: +2 for the defence, no celebration (' + JSON.stringify(v.d) + ')'); }
  // 8. field goal
  { const M = freshMatch(C); M.poss = 'them'; MATCH.give('them', 75); const s0 = M.score.them; let n = 0;
    while (M.score.them === s0 && n++ < 40) { MATCH.give('them', 75); MATCH.simFG('them'); }
    const R = { kind: 'fg', good: true, dist: 35 };
    T(M.score.them - s0 === 3 && M.scoring.slice(-1)[0].ev === 'fg_good' && SCOREEV.classify(R) === 'fg_good' && !SCOREEV.celebrates(R), L + 'FG: +3, classified fg_good, no celebration'); }
  // 9. repeated scoring: TD + 2 twice, then TD + XP — no double counting anywhere
  { const M = freshMatch(C); const s0 = M.score.us, tds0 = statSum(M, 'passTD'); let ok = true;
    for (let k = 0; k < 2; k++) {
      M.poss = 'us'; M.kickoffPending = false; MATCH.give('us', 92); careerPlay(M, enginePlay(M, 'passTD'));
      MATCH.setupTry('us', GAMEFLOW.rules(M.level).twoFrom); const v = careerPlay(M, enginePlay(M, 'passTD')); ok = ok && v.ev === 'two_good';
    }
    M.poss = 'us'; M.kickoffPending = false; MATCH.give('us', 92); careerPlay(M, enginePlay(M, 'passTD')); MATCH.resolveTry('us', 'kick', { kind: 'pat', good: true });
    const evs = M.scoring.map((e) => e.ev).join(',');
    T(ok && M.score.us - s0 === 23 && evs === 'td,two_good,td,two_good,td,xp_good', L + 'repeated scoring: 8+8+7 = ' + (M.score.us - s0) + ' (' + evs + ')');
    T(statSum(M, 'passTD') - tds0 === 3 && statSum(M, 'twoPt') >= 2, L + 'repeated scoring: 3 passing TDs, 2 conversions credited'); }
  // simulated (CPU / sim) try through the engine — same classification
  { const M = freshMatch(C); M.poss = 'them'; MATCH.setupTry('them', GAMEFLOW.rules(M.level).twoFrom); M.patPending = 'them'; const s0 = M.score.them;
    MATCH.simTwo('them'); const e = M.scoring.slice(-1)[0];
    T(e && /^two_(good|fail)$|^def_two$/.test(e.ev) && M.score.them - s0 === (e.ev === 'two_good' ? 2 : 0) && !/TOUCHDOWN/.test(M.log.slice(-1)[0]), L + 'simulated 2-point try: ' + (e && e.ev) + ', +' + (M.score.them - s0)); }
}

// 10. multiplayer (host): the try is played by the engine with isTry set, applied once, presented as a conversion
{ MP.send = () => {}; MP.push = () => {}; MP.toastAll = () => {}; MP.renderBug = () => {}; MP.role = 'host'; MP.nextPhase = () => {}; MP.maybeReplay = (R, cb) => cb && cb();
  for (const level of ['hs', 'college', 'nfl']) {
    MP.G = { level, qlen: 300, teams: { A: { abbr: 'AAA' }, B: { abbr: 'BBB' } }, score: { A: 14, B: 7 }, q: 2, clock: 200, poss: 'A', ballOn: 97, down: 1, toGo: 3, mark: 100, hashY: 0, to: { A: 3, B: 3 }, phase: 'two', kicking: 'A',
      stats: { A: {}, B: {}, inj: [] }, inj: [], log: [], use: { A: {}, B: {} }, playN: 0, ot: 0, warned: {}, chew: true, burnPending: false, flow: GAMEFLOW.create(level), chal: { A: { left: 2 }, B: { left: 2 } } };
    const G = MP.G, st = MP.mkSetup('scrimmage', ctx.PLAYS.find((p) => p.type === 'pass') || ctx.PLAYS[0], 'C3', 'LB2', true);
    T(st.isTry === true && st.los === GAMEFLOW.rules(level).twoFrom, 'MP ' + level + ': try setup is flagged as a try from the ' + (100 - st.los));
    const S = ctx.createPlay(st); S.snapAt = 0.02; for (let i = 0; i < 120 && S.phase !== 'live'; i++) ctx.stepPlay(S, 1 / 120, { d: () => false, p: () => false, r: () => false });
    const wr = S.P.find((p) => p.team === 'O' && ['X', 'Z', 'SL', 'TE'].includes(p.slot)); S.thrown = true; S.pass = { target: wr }; S.caught = wr; S.carrier = wr; S.ball.st = 'held'; S.ball.holder = wr; wr.x = 101;
    ctx.endPlay(S, 'td', 101); const R = S.result; MP.S = S; MP.two = true; const rtd0 = (G.stats.A.rtd || 0) + (G.stats.A.ptd || 0) + (G.stats.A.td || 0);
    said.length = 0; els.banner = fakeEl(); MP.showResult(MP.slimR(R), null); const banner = els.banner.innerHTML, call = said.slice();
    MP.afterPlayApply(R);
    const tdStats = (G.stats.A.rtd || 0) + (G.stats.A.ptd || 0) + (G.stats.A.td || 0) - rtd0;
    T(R.conv && R.conv.good && !R.td && G.score.A === 16 && G.score.B === 7, 'MP ' + level + ': conversion scores exactly 2 (' + G.score.A + '-' + G.score.B + ')');
    T(/TWO-POINT CONVERSION GOOD/.test(banner) && !/TOUCHDOWN/.test(banner) && call.length === 1 && !/touchdown/i.test(call[0]), 'MP ' + level + ': banner + call are the conversion ("' + call[0] + '")');
    T(/2-PT GOOD/.test(G.log.join('|')) && !/TOUCHDOWN/.test(G.log.join('|')) && tdStats === 0 && !SCOREEV.celebrates(MP.slimR(R)), 'MP ' + level + ': log, no TD stat, no celebration (guest sees the same slim result)');
    T(G.phase !== 'two' && G.phase !== 'pat', 'MP ' + level + ': try is over (phase ' + G.phase + ')');
  }
}
// the classifier itself
{ const C = SCOREEV.classify;
  T(C({ td: true }) === 'td' && C({ defTD: true }) === 'def_td' && C({ retTD: true, kind: 'kickoff' }) === 'st_td' && C({ safety: true }) === 'safety' && C({ kind: 'fg', good: true }) === 'fg_good' && C({ kind: 'fg' }) === 'fg_miss'
    && C({ kind: 'pat', good: true }) === 'xp_good' && C({ kind: 'pat' }) === 'xp_miss' && C({ conv: { good: true } }) === 'two_good' && C({ conv: { good: false } }) === 'two_fail' && C({ conv: { def2: true } }) === 'def_two' && C({ yards: 4 }) === null,
  'SCOREEV classifies every scoring outcome');
  T(['td', 'def_td', 'st_td'].every((e) => SCOREEV.isTD(e)) && !['two_good', 'xp_good', 'fg_good', 'safety', 'def_two'].some((e) => SCOREEV.isTD(e)), 'only touchdowns count as touchdowns');
  T(SCOREEV.pts('two_good') === 2 && SCOREEV.pts('td') === 6 && SCOREEV.pts('xp_good') === 1 && SCOREEV.pts('fg_good') === 3 && SCOREEV.pts('safety') === 2, 'point values');
  // results built before v35 (no conv field) still score the same way
  const F = GAMEFLOW.create('college'); T(GAMEFLOW.tryPoints(F, 'two', { td: true }).off === 2 && GAMEFLOW.tryPoints(F, 'two', { conv: { good: true } }).off === 2 && GAMEFLOW.tryPoints(F, 'two', { conv: { good: false } }).off === 0, 'tryPoints: old and new results'); }
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
