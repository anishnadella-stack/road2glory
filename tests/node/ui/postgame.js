// v37 postgame presentation: every number on the screen comes from the match / career data (controlled fixtures +
// real simulated games), scores and the scoring timeline agree, position-appropriate stats, progression signs, the
// news wire's categories, the next-game preview, and rendering never changes the career.
const ctx = require('../../lib/game').load({ seed: 3737, quiet: true });
const { CAREER, PLAYERDB, RTGUI, UI, NFL, COLLEGE, SAVE } = ctx;
let pass = 0, fail = 0; const T = (ok, name) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); ok ? pass++ : fail++; };
let html = ''; UI.render = (h) => { html = h; }; UI.modal = () => {}; UI.closeModal = () => {}; UI.toast = () => {}; SAVE.autosave = () => {};
const txt = () => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const bad = () => { const m = txt().match(/\bundefined\b|\bNaN\b|\[object Object\]/); return m ? txt().slice(Math.max(0, m.index - 60), m.index + 20) : null; };
function career(name) { const o = PLAYERDB.all().find((x) => x.n === name); const C = PLAYERDB.start(o, { keep: true, arch: PLAYERDB.arch(o) }); C.story.queue = []; C.season.styleSet = true; C.battle = null; return C; }
const box = (o, n, f) => Array.from({ length: n }, (_, i) => Object.assign({ o, pass: false, comp: false, sack: false, int: false, fum: false, td: false, yds: 0, fd: false }, f(i)));
function fixture(C, opt) {
  const s = C.season, g = s.schedule[s.gi];
  const M = { score: opt.score, ot: false, stats: opt.stats || {}, liveSnaps: 9, grades: [70], scoring: opt.scoring || [], box: opt.box || [], obj: RTGUI.objectives(C) };
  return { C, game: g, lvl: C.level || 'hs', kicker: g.label, us: { abbr: RTGUI.L(C).team.abbr, score: opt.score.us }, them: { abbr: C.level === 'college' || C.level === 'nfl' ? g.o : (ctx.HS_OPPS[g.o] || {}).abbr, score: opt.score.them }, win: opt.score.us > opt.score.them, M,
    line: CAREER.statLine(C.player.pos, M.stats), grade: opt.grade, gradeSub: '9 snaps played', obj: RTGUI.objEval(C, M), before: opt.before || RTGUI.snap(C, true), after: RTGUI.snap(C) };
}
// ---------------------------------------------------------------- A convincing win, high-performing QB, every scoring type incl. a failed 2-pt
{ const C = career('Arch Manning');
  const scoring = [{ q: 1, clock: 512, team: 'us', ev: 'td', pts: 6 }, { q: 1, clock: 512, team: 'us', ev: 'xp_good', pts: 1 }, { q: 2, clock: 300, team: 'them', ev: 'fg_good', pts: 3 }, { q: 2, clock: 41, team: 'us', ev: 'td', pts: 6 }, { q: 2, clock: 41, team: 'us', ev: 'two_fail', pts: 0 },
    { q: 3, clock: 610, team: 'us', ev: 'safety', pts: 2 }, { q: 4, clock: 200, team: 'them', ev: 'td', pts: 6 }, { q: 4, clock: 200, team: 'them', ev: 'two_good', pts: 2 }, { q: 4, clock: 90, team: 'us', ev: 'td', pts: 6 }, { q: 4, clock: 90, team: 'us', ev: 'xp_miss', pts: 0 }];
  const B = box(true, 20, (i) => ({ pass: i < 14, comp: i < 11, yds: i < 14 ? 15 : 4, fd: i % 2 === 0, sack: i === 13 })).concat(box(false, 15, (i) => ({ pass: i < 6, comp: i < 3, yds: i < 6 ? 6 : 3, int: i === 5, fd: i < 4 })));
  RTGUI.ap(C.player); const o = fixture(C, { score: { us: 21, them: 11 }, grade: 93, stats: { comp: 22, passAtt: 28, passYds: 341, passTD: 3, int: 0, rushAtt: 4, rushYds: 21, rushTD: 0, sacked: 1 }, scoring, box: B });
  const snapC = JSON.stringify(C); RTGUI.post(o);
  T(!bad(), 'win: no undefined / NaN on the screen' + (bad() ? ' — ' + bad() : ''));
  T(JSON.stringify(C) === snapC, 'rendering the postgame doesn\'t change the career');
  T(/class="bres w">WIN/.test(html) && /bb-t l won/.test(html) && /bb-t r [^"]*lost/.test(html) && />21</.test(html) && />11</.test(html), 'score band: WIN, winner emphasized, both final scores');
  T(/Texas Longhorns/.test(txt()) && /FINAL/.test(txt()), 'full team names + FINAL');
  T(/22\/28 <\/b><small>C\/ATT|22\/28<\/b><small>C\/ATT/.test(html) && /341<\/b><small>PASS YDS/.test(html) && /78\.6%<\/b><small>COMP %/.test(html) && /1<\/b><small>SACKED/.test(html) && /21<\/b><small>RUSH YDS/.test(html), 'QB tiles: C/ATT, yards, comp % (22/28 = 78.6%), sacks, rushing');
  T(!/TACKLES/.test(html), 'QB card shows no defensive stats');
  T(/>A\+<\/b>/.test(html) && /GAME GRADE 93/.test(txt()) && /DOMINANT/.test(txt()), 'grade A+, 93, "DOMINANT"');
  // timeline: running score ends at the final score, types, failed / good 2-pt
  const runs = [...html.matchAll(/class="btl-s">(\d+)–(\d+)</g)].map((m) => [+m[1], +m[2]]), last = runs[runs.length - 1];
  T(runs.length === scoring.length && last[0] === 21 && last[1] === 11, 'timeline: ' + runs.length + ' events, running score ends 21–11');
  const H = html.replace(/<svg[^]*?<\/svg>/g, ''); T(/btl-r miss us[^>]*>.*?2-pt failed/.test(H) && /btl-r two them[^>]*>.*?2-pt good/.test(H) && /btl-r saf us/.test(H) && /btl-r fg them/.test(H) && /btl-r miss us[^>]*>(?:(?!btl-r ).)*PAT no good/.test(H), 'timeline: failed vs good 2-pt, safety, FG, missed PAT each styled');
  T(/btl-q">Q1</.test(html) && /btl-q">Q4</.test(html) && (html.match(/btl-q"/g) || []).length === 4, 'timeline grouped by quarter');
  // team stats from the box
  const cm = (k) => { const m = new RegExp('<b class="[^"]*">([^<]+)</b><div class="bc-mid"><small>' + k + '</small>.*?</div></div><b class="[^"]*">([^<]+)</b>').exec(html); return m ? [m[1], m[2]] : null; };
  T(JSON.stringify(cm('TOTAL PLAYS')) === '["20","15"]' && JSON.stringify(cm('TOTAL YARDS')) === '["234","63"]' && JSON.stringify(cm('PASSING YARDS')) === '["195","36"]' && JSON.stringify(cm('RUSHING YARDS')) === '["24","27"]', 'team stats: plays / yards / passing / rushing computed from the box (' + JSON.stringify([cm('TOTAL PLAYS'), cm('TOTAL YARDS'), cm('PASSING YARDS'), cm('RUSHING YARDS')]) + ')');
  T(JSON.stringify(cm('FIRST DOWNS')) === '["10","4"]' && JSON.stringify(cm('COMP / ATT')) === '["11/13","3/6"]' && JSON.stringify(cm('TURNOVERS')) === '["0","1"]' && JSON.stringify(cm('SACKS TAKEN')) === '["1","0"]', 'team stats: first downs, comp/att (sacks excluded), turnovers, sacks');
  T(/UP NEXT/.test(html) && /bnext/.test(html) && /id="cont"/.test(html), 'up next preview + CONTINUE');
}
// ---------------------------------------------------------------- a loss, poor QB, progression signs, objectives
{ const C = career('Arch Manning'); const before = RTGUI.snap(C, true); C.life.coachTrust -= 4; C.life.energy -= 12; C.player.sp += 3; C.player.ratings.THP += 1;
  const o = fixture(C, { score: { us: 10, them: 13 }, grade: 41, stats: { comp: 9, passAtt: 27, passYds: 88, passTD: 0, int: 3 }, before, scoring: [{ q: 1, clock: 100, team: 'them', ev: 'fg_good', pts: 3 }, { q: 2, clock: 100, team: 'us', ev: 'td', pts: 6 }, { q: 2, clock: 100, team: 'us', ev: 'xp_good', pts: 1 }, { q: 3, clock: 100, team: 'them', ev: 'td', pts: 6 }, { q: 3, clock: 100, team: 'them', ev: 'xp_good', pts: 1 }, { q: 4, clock: 5, team: 'us', ev: 'fg_good', pts: 3 }, { q: 4, clock: 1, team: 'them', ev: 'fg_good', pts: 3 }] });
  RTGUI.post(o);
  T(/class="bres l">LOSS/.test(html) && /bb-t l [^"]*lost/.test(html), 'close loss: LOSS, our side de-emphasized');
  T(/>F<\/b>/.test(html) && /ROUGH DAY/.test(txt()) && /3<\/b><small>INT/.test(html) && /bst neg"><b>3/.test(html), 'poor game: F, "ROUGH DAY", 3 INT shown in red');
  T(/bp-r dn" data-help="tr"/.test(html) && /bp-r dn" data-help="en"/.test(html) && /bp-r up" data-help="sp"/.test(html) && /bp-r " data-help="gpa"/.test(html), 'progression: trust/energy down (red), skill points up (green), GPA unchanged (neutral)');
  T(/Throw Power \+1/.test(txt()), 'attribute progression listed (Throw Power +1)');
  T(/data-help="tr"[^]*?Coach trust[^]*?bp-help">How much the coaches trust you/.test(html) , 'tooltips: coach trust explained in plain words');
  T(/0\/3<\/b> OBJECTIVES/.test(html), 'objectives: 0/3 met shown');
}
// ---------------------------------------------------------------- positions: HB, WR, defense, kicker — only relevant stats
{ const C = career('Arch Manning');
  const cases = { HB: [{ rushAtt: 20, rushYds: 130, rushTD: 2, rec: 3, recYds: 25 }, /6\.5<\/b><small>YDS\/CAR/, /PASS YDS/], WR: [{ rec: 7, recYds: 112, recTD: 1, targets: 10 }, /16\.0<\/b><small>YDS\/REC/, /RUSH YDS|PASS YDS/], CB: [{ tackles: 6, tfl: 1, sacks: 0, ints: 1, pd: 2 }, /6<\/b><small>TACKLES/, /PASS YDS|REC YDS/], K: [{ fgMade: 3, fgAtt: 4, fgLong: 48, xpMade: 2, xpAtt: 2 }, /3\/4<\/b><small>FG/, /TACKLES|PASS YDS/] };
  for (const [pos, [st, want, not]] of Object.entries(cases)) { C.player.pos = pos; RTGUI.post(fixture(C, { score: { us: 20, them: 3 }, grade: 80, stats: st })); T(want.test(html) && !not.test(html) && !bad(), pos + ': position stats only (' + (html.match(/<small>([A-Z /%]+)<\/small>/g) || []).slice(0, 7).map((x) => x.replace(/<\/?small>/g, '')).join(', ') + ')'); }
  C.player.pos = 'QB';
}
// ---------------------------------------------------------------- news wire categories (from the game's own news entries)
{ const W = (items) => RTGUI.wire(items);
  T(/bw offer[^]*SCHOLARSHIP OFFER[^]*Indiana/.test(W([{ t: '<b>OFFER:</b> Indiana has offered you a scholarship!' }])), 'wire: a scholarship offer is a gold milestone');
  T(/bw visit/.test(W([{ t: 'Official visit to <b>Alabama</b>: tour, facilities, dinner with the staff. Interest +14.' }])), 'wire: official visit');
  T(/bw money[^]*NIL OFFER/.test(W([{ t: '<b>NIL offer:</b> Local gym — open the NIL & Money tab.' }])) && !/SCHOLARSHIP/.test(W([{ t: '<b>NIL offer:</b> Local gym' }])), 'wire: an NIL offer is money, not a scholarship');
  T(/bw press[^]*PRESS RELEASE/.test(W([{ kind: 'release', head: 'CBC tops X 31-10', body: 'b' }])), 'wire: press release');
  T(/quiet week/.test(W([])), 'wire: no events → a quiet-week line, nothing invented'); }
// ---------------------------------------------------------------- real simulated games at every level through the real postgame code
for (const [lvl, who] of [['hs', 'Daylen Austin-Harvey'], ['college', 'Arch Manning'], ['nfl', 'Patrick Mahomes']]) {
  const C = career(who); if (lvl === 'nfl' && C.phase !== 'nfl-season') { NFL.newSeason(C); C.phase = 'nfl-season'; C.season.styleSet = true; }
  html = ''; try { if (lvl === 'hs') CAREER.simGame(); else (lvl === 'nfl' ? NFL : COLLEGE).sim(); } catch (e) { T(false, lvl + ': postgame crashed ' + e.message); continue; }
  const M = ctx.MATCH.M, runs = [...html.matchAll(/class="btl-s">(\d+)–(\d+)</g)].map((m) => [+m[1], +m[2]]), last = runs[runs.length - 1] || [0, 0];
  T(/bpost/.test(html) && !bad(), lvl + ': real game postgame renders cleanly' + (bad() ? ' — ' + bad() : ''));
  T(last[0] === M.score.us && last[1] === M.score.them, lvl + ': scoring timeline adds up to the final score ' + M.score.us + '–' + M.score.them);
  const pl = (M.box || []).filter((x) => x.o === true).length; T(new RegExp('<b class="[^"]*">' + pl + '</b><div class="bc-mid"><small>TOTAL PLAYS').test(html), lvl + ': team stats show the ' + pl + ' plays in the box');
}
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
