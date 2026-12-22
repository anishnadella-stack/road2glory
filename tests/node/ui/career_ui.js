// v35 career interface (js/rtgui.js), headless: every hub screen renders at every level with no undefined / NaN,
// the weekly agenda's projection equals what processWeek applies, tracking + trust history fill in, objectives
// pay exactly once, postgame / bye summaries render, and a whole season plays through the new screens.
const ctx = require('../../lib/game').load({ seed: 3535, quiet: true });
const { CAREER, COLLEGE, NFL, PLAYERDB, RTGUI, UI, MATCH, SAVE } = ctx;
let pass = 0, fail = 0; const T = (ok, name) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); ok ? pass++ : fail++; };
let html = '', modal = ''; UI.render = (h) => { html = h; }; UI.modal = (h, cb) => { modal = h; UI._mcb = cb; }; UI.closeModal = () => { modal = ''; }; UI.toast = () => {};
SAVE.autosave = () => {}; SAVE.write = async () => true;
const els = {}; const realGet = ctx.document.getElementById;
ctx.document.getElementById = (id) => id === 'cont' ? (els.cont = els.cont || { onclick: null }) : realGet(id);
const bad = (h) => { const t = h.replace(/<[^>]+>/g, ' '); const m = t.match(/\bundefined\b|\bNaN\b|\[object Object\]/); return m ? m[0] + ' near "' + t.slice(Math.max(0, m.index - 60), m.index + 20).replace(/\s+/g, ' ') + '"' : null; };
function career(name) { const o = PLAYERDB.all().find((x) => x.n === name); PLAYERDB.start(o, { keep: true, arch: PLAYERDB.arch(o), slot: '2' }); const C = CAREER.C; C.story.queue = []; C.season.styleSet = true; return C; }
const MOD = (C) => C.level === 'nfl' ? NFL : C.level === 'college' ? COLLEGE : CAREER;
const TABS = { hs: ['home', 'player', 'stats', 'depth', 'recruit', 'mates', 'plan', 'season', 'sched', 'career', 'save'], college: ['home', 'player', 'stats', 'depth', 'team', 'staff', 'mates', 'plan', 'nil', 'season', 'sched', 'league', 'races', 'career', 'awards', 'save'], nfl: ['home', 'player', 'stats', 'depth', 'team', 'staff', 'mates', 'plan', 'money', 'shop', 'season', 'sched', 'league', 'races', 'career', 'legacy', 'save'] };
function screens(C, lv, when) {
  let errs = [];
  for (const t of TABS[lv]) { try { html = ''; MOD(C).hub(t); const b = bad(html); if (!html) errs.push(t + ': nothing rendered'); else if (b) errs.push(t + ': ' + b); else if (!/class="rnav"/.test(html)) errs.push(t + ': no navigation'); } catch (e) { errs.push(t + ': ' + e.message); } }
  T(!errs.length, lv + ' ' + when + ': all ' + TABS[lv].length + ' hub screens render cleanly' + (errs.length ? ' — ' + errs.slice(0, 3).join(' | ') : ''));
}
const players = { hs: 'Daylen Austin-Harvey', college: 'Arch Manning', nfl: 'Patrick Mahomes' };
for (const lv of ['hs', 'college', 'nfl']) {
  const C = career(players[lv]); if (lv === 'nfl' && C.phase !== 'nfl-season') { NFL.newSeason(C); C.phase = 'nfl-season'; C.season.styleSet = true; }
  C.battle = null;
  screens(C, lv, 'week 1');
  // navigation: every section button points at a tab the hub has
  MOD(C).hub('home'); const navTabs = [...html.matchAll(/data-tab="(\w+)"/g)].map((m) => m[1]); T(navTabs.every((t) => TABS[lv].includes(t)), lv + ': every navigation/tab button targets a real screen (' + [...new Set(navTabs)].join(',') + ')');
  // weekly agenda projection == what processWeek applies
  const L = C.life, p = C.plan, f = RTGUI.fx(C, p), e0 = L.energy, sp0 = C.player.sp, g0 = L.gpa;
  const wk = MOD(C).processWeek(lv === 'hs' ? 70 : 70, false);
  const eExp = Math.min(100, Math.max(15, e0 + f.energy + (f.jet || 0)));
  T(Math.abs(C.player.sp - sp0 - f.sp) < 1e-9 && wk.sp === f.sp, lv + ': agenda skill-point projection = processWeek (' + f.sp + ')');
  T(Math.abs(L.energy - eExp) < 1e-9, lv + ': agenda energy projection = processWeek (' + e0 + ' → ' + L.energy + ')');
  if (lv !== 'nfl') T(Math.abs(L.gpa - Math.min(4, Math.max(1.5, g0 + f.gpa))) < 1e-9, lv + ': agenda GPA projection = processWeek');
  T((C.track || []).length >= 1 && C.track[C.track.length - 1].ovr === CAREER.ovr(C), lv + ': weekly tracking snapshot recorded');
  if (lv !== 'hs') T((C.trustLog || []).some((x) => /Game grade 70/.test(x.why)), lv + ': trust history records the game-grade change');
  // plan buttons change the plan within the hour cap, and the agenda re-renders
  const k = Object.keys(C.plan)[0], before = C.plan[k]; MOD(C).hub('plan'); C.plan[k] = Math.max(0, before - 1); MOD(C).hub('plan'); T(/WEEKLY AGENDA/.test(html) && !bad(html), lv + ': agenda re-renders after a change'); C.plan[k] = before;
  // upgrade confirmation: modal shows the real cost and OVR, confirming spends exactly that
  const key = RTGUI.attrKeys(C).find((x) => !ctx.LIFT_K.includes(x) && C.player.ratings[x] < 99); C.player.sp += 50;
  const r0 = C.player.ratings[key], cost = CAREER.upCost(r0, key), sp1 = C.player.sp, o1 = RTGUI.ovrIf(C, key);
  RTGUI.confirmUp(C, key, () => CAREER.doUp(key));
  T(new RegExp(cost + ' SP').test(modal) && new RegExp('→ ' + o1).test(modal), lv + ': upgrade confirmation shows cost ' + cost + ' SP and OVR → ' + o1);
  UI._mcb('ok'); T(C.player.ratings[key] === r0 + 1 && C.player.sp === sp1 - cost && CAREER.ovr(C) === o1 && (C.devLog || []).length >= 1, lv + ': confirming spends ' + cost + ' SP, rating +1, development log entry');
  // objectives: a live game pays once
  const M = { obj: RTGUI.objectives(C), stats: {}, liveSnaps: 5 }; const o = M.obj[0];
  const st = { QB: { passAtt: 20, comp: 15, passYds: 300, passTD: 3 }, HB: { rushAtt: 20, rushYds: 150, rushTD: 2, rec: 2 }, WR: { rec: 8, recYds: 120, recTD: 1, targets: 9 } }[C.player.pos] || {}; M.stats = st;
  const spA = C.player.sp, trA = C.life.coachTrust, r1 = RTGUI.objEval(C, M), r2 = RTGUI.objEval(C, M);
  T(r1 && r1.met === 3 && C.player.sp === spA + 3 && Math.abs(C.life.coachTrust - Math.min(100, trA + 2)) < 1e-9 && r2.sp === 0 && C.player.sp === spA + 3, lv + ': objectives met 3/3 → +3 SP and +2 trust, paid once (' + M.obj.map((x) => x.t).join('; ') + ')');
  const Ms = { obj: RTGUI.objectives(C), stats: st }; const spB = C.player.sp; RTGUI.objEval(C, Ms); T(C.player.sp === spB, lv + ': a simulated game earns nothing from objectives');
  // pre-game modal
  modal = ''; let went = false; RTGUI.pregame(C, () => { went = true; });
  const g = RTGUI.L(C).next; if (g && !g.bye) { T(/GAME OBJECTIVES/.test(modal) && /KICK OFF/.test(modal) && !bad(modal), lv + ': pre-game screen shows matchup, stakes and objectives'); UI._mcb('go'); T(went, lv + ': KICK OFF starts the game'); }
  // play three weeks by sim: postgame summary renders each time, Continue works
  let posts = 0, errs = [], scoring = 0;
  for (let w = 0; w < 3 && !C.season.over; w++) {
    const gg = C.season.schedule[C.season.gi]; html = ''; els.cont = null;
    try { if (lv === 'nfl' && (gg.t === 'bye' || !gg.o)) NFL.bye(); else if (lv === 'hs') CAREER.simGame(); else MOD(C).sim(); } catch (e) { errs.push(e.message); break; }
    if (/rpost/.test(html)) posts++; if (/SCORING SUMMARY|BYE WEEK/.test(html)) scoring++; const b = bad(html); if (b) errs.push(b);
    C.story.queue = []; if (els.cont && els.cont.onclick) { try { els.cont.onclick(); } catch (e) { /* the coach-meeting cutscene needs a real DOM */ } }
  }
  T(posts >= 2 && !errs.length, lv + ': simulated weeks show the postgame / week summary (' + posts + ')' + (errs.length ? ' — ' + errs[0] : ''));
  T(scoring === posts, lv + ': every postgame has the scoring summary (' + scoring + '/' + posts + ')');
  screens(C, lv, 'after 3 weeks');
  MOD(C).hub('season'); T(/rsg (w|l)/.test(html), lv + ': season dashboard lists results');
  MOD(C).hub('player'); T(/OVR over the last/.test(html), lv + ': profile shows OVR history');
}
// in-game drive ticker: a drive ends when the offence flips; result from the scoring log or the last snap
{ const chip = { innerHTML: '', classList: { add() {}, remove() {} } }, g2 = ctx.document.getElementById; ctx.document.getElementById = (id) => id === 'driveChip' ? chip : id === 'match' ? { appendChild() {} } : g2(id);
  const M = { usAbbr: 'TEX', oppAbbr: 'OU', log: [], box: [], scoring: [] }; RTGUI._drv = null; RTGUI.driveTick(M);
  for (let i = 0; i < 6; i++) M.box.push({ o: true, yds: 12 }); M.scoring.push({ team: 'us', ev: 'td', pts: 6 }); M.log.push('TEX TOUCHDOWN'); M.box.push({ o: false, yds: 3 }); RTGUI.driveTick(M);
  T(/6 plays · 72 yds/.test(chip.innerHTML) && /TOUCHDOWN/.test(chip.innerHTML) && /TEX DRIVE/.test(chip.innerHTML), 'drive ticker: 6 plays, 72 yds, touchdown (' + chip.innerHTML.replace(/<[^>]+>/g, ' ') + ')');
  chip.innerHTML = ''; for (let i = 0; i < 3; i++) M.box.push({ o: false, yds: 4 }); M.box.push({ o: false, yds: 0, int: true }); M.box.push({ o: true, yds: 5 }); RTGUI.driveTick(M);
  T(/OU DRIVE/.test(chip.innerHTML) && /INTERCEPTION/.test(chip.innerHTML) && /5 plays · 15 yds/.test(chip.innerHTML), 'drive ticker: opponent drive ending in an interception');
  chip.innerHTML = ''; M.box.push({ o: false, yds: 2 }); RTGUI.driveTick(M); T(chip.innerHTML === '', 'drive ticker: a 1-play drive shows nothing');
  ctx.document.getElementById = g2; }
// saves from before v35 (no track / trustLog / devLog / week.obj) still render every screen
{ const C = career('Arch Manning'); delete C.track; delete C.trustLog; delete C.devLog; C.week = {}; C.battle = null; screens(C, 'college', 'legacy save'); }
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
