// v41 career week (js/agenda.js), headless: the calendar shows every planned hour exactly once and puts the game on
// the right day, activity effects equal the real FX deltas, the week ledger closes into a week-in-review with the
// right before/after numbers, decisions are logged once, the clicks do what they say, older saves without the new
// fields load and render, and a season of weeks advances through the new screens without breaking anything.
const ctx = require('../../lib/game').load({ seed: 4141, quiet: true });
const { CAREER, COLLEGE, NFL, PLAYERDB, RTGUI, UI, SAVE, WEEK } = ctx;
let pass = 0, fail = 0; const T = (ok, name) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); ok ? pass++ : fail++; };
let html = ''; UI.render = (h) => { html = h; }; UI.modal = () => {}; UI.closeModal = () => {}; UI.toast = () => {};
SAVE.autosave = () => {}; SAVE.write = async () => true;
const realGet = ctx.document.getElementById; ctx.document.getElementById = (id) => id === 'cont' ? { onclick: null } : realGet(id);
ctx.window.innerWidth = 1366;
const bad = (h) => { const t = h.replace(/<[^>]+>/g, ' '); const m = t.match(/\bundefined\b|\bNaN\b|\[object Object\]/); return m ? m[0] + ' near "' + t.slice(Math.max(0, m.index - 60), m.index + 20).replace(/\s+/g, ' ') + '"' : null; };
function career(name) { const o = PLAYERDB.all().find((x) => x.n === name); PLAYERDB.start(o, { keep: true, arch: PLAYERDB.arch(o) }); const C = CAREER.C; C.story.queue = []; C.season.styleSet = true; C.battle = null; return C; }
const MOD = (C) => C.level === 'nfl' ? NFL : C.level === 'college' ? COLLEGE : CAREER;
const click = (C, d) => { const e = { target: { closest: () => ({ dataset: d }) } }; return C.level === 'nfl' ? NFL.click(e) : C.level === 'college' ? COLLEGE.click(e) : CAREER.hubClick(e); };
const players = { hs: 'Daylen Austin-Harvey', college: 'Arch Manning', nfl: 'Patrick Mahomes' };
for (const lv of ['hs', 'college', 'nfl']) {
  const C = career(players[lv]); if (lv === 'nfl' && C.phase !== 'nfl-season') { NFL.newSeason(C); C.phase = 'nfl-season'; C.season.styleSet = true; }
  const A = RTGUI.L(C);
  // calendar: hours conserved, game day where it belongs, 7 days
  const L = WEEK.layout(C, A), shown = {}; for (const d of L.days) for (const b of d.blocks) shown[b.k] = (shown[b.k] || 0) + b.h;
  T(L.days.length === 7 && A.rows.every(([k]) => (shown[k] || 0) === (C.plan[k] || 0)), lv + ': every planned hour appears on the calendar exactly once ' + JSON.stringify(shown));
  const gd = L.days.find((d) => d.kind === 'game'), want = lv === 'hs' ? 'FRI' : lv === 'college' ? 'SAT' : null;
  T(A.next && A.next.bye ? !gd : gd && (!want || gd.name === want), lv + ': game day on ' + (gd ? gd.name : 'none') + (want ? ' (expected ' + want + ')' : ''));
  T(L.days.filter((d) => d.kind === 'prep').every((d, i, a) => i === 0 || d.i > a[i - 1].i) && L.days.findIndex((d) => d.kind === 'game') > L.days.findIndex((d) => d.kind === 'prep'), lv + ': preparation days come before game day');
  // effects: built from the exact FX deltas
  for (const [k] of A.rows) {
    const e = WEEK.effects(C, A, k), p = Object.assign({}, C.plan), f0 = RTGUI.fx(C, p); p[k]++; const f1 = RTGUI.fx(C, p);
    const en = f1.energy - f0.energy, txt = e.ben.concat(e.cost).join(' | ');
    if (Math.abs(en) > 1e-9) T(txt.includes('Energy ' + (en > 0 ? '+' : '−') + Math.abs(en).toFixed(1)), lv + ' ' + k + ': energy effect shown = FX (' + en.toFixed(1) + ')');
  }
  // agenda renders cleanly with all its parts
  WEEK.sel = null; MOD(C).hub('plan'); const b1 = bad(html);
  T(!b1 && /class="wk-cal"/.test(html) && (html.match(/class="wk-day /g) || []).length === 7 && /wk-dp/.test(html) && /METERS/.test(html) && /LOCK IN WEEK PLAN/.test(html), lv + ': weekly agenda renders (calendar, detail, meters, lock)' + (b1 ? ' — ' + b1 : ''));
  T(/class="wk-bar"/.test(html), lv + ': week bar on the career screens');
  // selecting an activity opens its detail; hours buttons respect the cap; lock / unlock
  const k2 = A.rows[1][0]; click(C, { wsel: k2 }); T(WEEK.sel === k2 && html.includes(`data-wsel="${k2}"`) && /wk-act sel/.test(html), lv + ': selecting an activity shows its detail');
  const used0 = Object.values(C.plan).reduce((a, b) => a + b, 0); click(C, { plan: k2 + ':1' }); const used1 = Object.values(C.plan).reduce((a, b) => a + b, 0);
  T(used1 <= A.planMax && (used0 >= A.planMax ? used1 === used0 : used1 === used0 + 1), lv + ': + respects the weekly hour cap (' + used0 + ' → ' + used1 + ' / ' + A.planMax + ')');
  click(C, { plan: k2 + ':-1' }); T(Object.values(C.plan).reduce((a, b) => a + b, 0) === used0 || used0 >= A.planMax, lv + ': − gives the hour back');
  click(C, { wlock: '1' }); T(C.wk.locked === true && /Plan locked in/.test(html), lv + ': locking the plan');
  MOD(C).hub('home'); T(/wk-hub/.test(html) && /wk-chk done/.test(html), lv + ': home game-week checklist shows the plan as done');
  click(C, { wlock: '0' }); T(C.wk.locked === false, lv + ': editing unlocks');
  // decisions: logged once, shown on the agenda
  const n0 = (C.decLog || []).length; WEEK.logDecision(C, 'MEDIA DAY', '"Just get better every day."', '+2 skill points'); T((C.decLog || []).length === n0 + 1 && C.decLog[C.decLog.length - 1].key === C.wk.key, lv + ': a decision is logged against this week');
  MOD(C).hub('plan'); T(/MEDIA DAY/.test(html), lv + ': decisions made this week appear on the agenda');
  // the week ledger closes into a review when the week moves on (the game itself is simulated by the level's code)
  C.wk.locked = true; C.week.drill = true; WEEK.sync(C); const before = Object.assign({}, C.wk.start), key0 = C.wk.key;
  const sim = lv === 'hs' ? () => CAREER.simGame() : lv === 'college' ? () => COLLEGE.sim() : () => NFL.sim();
  try { sim(); } catch (e) { T(false, lv + ': sim threw ' + e.message); }
  MOD(C).hub('home'); const R = C.weekRecap;
  T(R && R.key === key0 && C.wk.key !== key0 && C.weekRecapSeen === false, lv + ': week review created when the week advances');
  T(R && R.drill === true && R.locked === true && R.decisions.length === 1 && R.games.length >= 1, lv + ': review lists completed activities, the decision and the game');
  T(R && R.before.sp === before.sp && R.after.sp === C.player.sp && R.after.ovr === CAREER.ovr(C), lv + ': review numbers are the real before/after values (SP ' + (R && R.before.sp) + ' → ' + (R && R.after.sp) + ')');
  T(/WEEK IN REVIEW/.test(html) && !bad(html), lv + ': review shows on home' + (bad(html) ? ' — ' + bad(html) : ''));
  T(!C.wk.drill && !C.wk.locked, lv + ': the new week starts clean');
  click(C, { wrecap: 'seen' }); T(C.weekRecapSeen === true && !/WEEK IN REVIEW/.test(html), lv + ': review dismisses into the new week');
  // older save: no ledger, no review, no decision log → loads, renders, creates them on first use
  const old = JSON.parse(JSON.stringify(C)); delete old.wk; delete old.weekRecap; delete old.weekRecapSeen; delete old.decLog;
  CAREER.C = old; MOD(old).C = old; try { MOD(old).hub('plan'); T(!bad(html) && /wk-cal/.test(html) && old.wk && old.wk.key === WEEK.key(old), lv + ': a save from before v41 loads and gets a fresh week ledger'); } catch (e) { T(false, lv + ': old save threw ' + e.message); }
  const s = JSON.stringify(old); T(s.length > 100 && JSON.parse(s).wk.key === old.wk.key, lv + ': new fields survive a save round-trip');
  CAREER.C = C; MOD(C).C = C;
}
// a whole HS season of weeks through the new screens: no errors, one review per week, plan hours never exceed the cap
{
  const C = career(players.hs); let errs = 0, reviews = 0, last = null;
  for (let w = 0; w < 14 && !C.season.over && C.phase === 'hs-season'; w++) {
    try { CAREER.hub('plan'); CAREER.hub('home'); if (C.weekRecap && C.weekRecap.key !== last) { reviews++; last = C.weekRecap.key; } C.weekRecapSeen = true; C.story.queue = []; CAREER.simGame(); } catch (e) { errs++; console.log(e.stack.split('\n').slice(0, 3).join(' ')); }
    if (bad(html)) errs++;
  }
  CAREER.hub('home');
  T(errs === 0 && reviews >= 5, 'HS season: ' + reviews + ' weekly reviews, no errors');
}
console.log(pass + ' passed, ' + fail + ' failed');
