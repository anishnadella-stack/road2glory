'use strict';
// =====================================================================
//  PEOPLE — personalities, coach-player relationships, meetings & dialogue with consequences,
//  discipline, benchings, captains, press conferences, owners / GMs / athletic directors,
//  and the coaching job market that connects college and the NFL.
// =====================================================================
const FRPEOPLE = {
  queue(ev) { const U_ = FR.U; if (!U_) return; ev.id = FR.nid('e'); ev.y = U_.year; ev.w = U_.week; if (U_.inbox.some((e) => e.k === ev.k && e.pid && e.pid === ev.pid && !e.done)) return; U_.inbox.push(ev); },
  pending() { return FR.U.inbox.filter((e) => !e.done); },
  // trait reaction to a coaching style: sum of the player's two traits
  react(p, style) { return p.pers.reduce((a, t) => a + ((FRD.TRAIT_FX[t] || {})[style] || 0), 0); },
  apply(p, fx, style) {
    const t = FR.userTeam(), r = style && p ? this.react(p, style) : 0, out = [];
    const d = (k, v, lab) => { if (!v) return; if (k === 'chem') t.chem = U.clamp(Math.round(t.chem + v), 0, 100); else if (k === 'rep') FR.U.media.rep = U.clamp(Math.round(FR.U.media.rep + v), 0, 100); else if (k === 'fan') t.fan = U.clamp(Math.round((t.fan || 60) + v), 0, 100); else p[k] = U.clamp(Math.round((p[k] || (k === 'form' ? 0 : 50)) + v), k === 'form' ? -6 : 0, k === 'form' ? 6 : 100); out.push((v > 0 ? '▲ ' : '▼ ') + lab + ' ' + (v > 0 ? '+' : '') + Math.round(v)); };
    if (p) { d('tr', (fx.tr || 0) + r * 4, 'Trust'); d('mor', (fx.mor || 0) + r * 5, 'Morale'); d('rp', (fx.rp || 0) + r * 2, 'Respect'); d('form', (fx.form || 0) + (r > 1 ? 1 : r < -1 ? -1 : 0), 'Form'); }
    d('chem', fx.chem || 0, 'Team chemistry'); d('rep', fx.rep || 0, 'Coach reputation'); d('fan', fx.fan || 0, 'Fan approval');
    if (p) p.mem = (p.mem || []).concat([{ y: FR.U.year, w: FR.U.week, s: style || '', r }]).slice(-8);
    return out;
  },
  // ---------------- weekly triggers on your team ----------------
  weeklyEvents() {
    const U_ = FR.U, t = FR.userTeam(); if (!t || U_.phase !== 'season') return;
    const R = FR.roster(t.id), D = FR.depth(t);
    // broken promises
    for (const p of R) if (p.promise && U_.week > p.promise.w + 1) { const idx = (D[p.pos] || []).indexOf(p); if (idx >= (FRD.STARTERS[p.pos] || 1)) { p.tr = Math.max(0, (p.tr || 50) - 22); p.mor = Math.max(0, p.mor - 18); t.chem = Math.max(0, t.chem - 2); FR.news(`${FR.name(p)} frustrated: "Coach told me one thing and did another."`, 'A broken promise hurts trust in the locker room.', { k: 'team', t: t.id }); } p.promise = null; }
    // playing-time complaints: a backup who is nearly as good as the starter
    for (const pos in FRD.STARTERS) { const L = D[pos] || [], n = FRD.STARTERS[pos], last = L[n - 1], nxt = L[n]; if (last && nxt && nxt.ovr >= last.ovr - 2 && !nxt.promise && Math.random() < 0.18 + (nxt.pers.includes('Ambitious') ? 0.1 : 0)) this.queue({ k: 'ptime', pid: nxt.id, vs: last.id }); }
    // discipline
    if (Math.random() < 0.17) { const cand = R.filter((p) => !p.sus); const p = FR.wpick(cand, (q) => 1 + (q.pers.includes('Temperamental') ? 4 : 0) + (q.pers.includes('Independent') ? 1.5 : 0) + (q.mor < 45 ? 2 : 0)); if (p) this.queue({ k: 'disc', pid: p.id, what: U.pick(['missed a team meeting', 'was late to practice twice this week', 'got into a shoving match with a teammate in practice', 'criticized the coaching staff on social media', 'drew a costly unsportsmanlike penalty and argued with officials', 'skipped a weight-room session']) }); }
    // development conversations & position change requests
    if (Math.random() < 0.15) { const p = U.pick(R.filter((q) => q.age <= 24 && q.pot - q.ovr >= 6)); if (p) this.queue({ k: 'dev', pid: p.id }); }
    if (Math.random() < 0.06) { const p = U.pick(R.filter((q) => (D[q.pos] || []).indexOf(q) >= (FRD.STARTERS[q.pos] || 1) + 1)); if (p) { const to = { WR: 'CB', CB: 'S', S: 'LB', HB: 'WR', TE: 'OT', LB: 'DE', DE: 'DT', QB: 'WR', OG: 'C', DT: 'DE' }[p.pos]; if (to) this.queue({ k: 'pos', pid: p.id, to }); } }
    if (t.id[0] === 'C' && U_.week >= 6 && Math.random() < 0.12) { const p = U.pick(R.filter((q) => q.ovr >= 72 && (D[q.pos] || []).indexOf(q) >= (FRD.STARTERS[q.pos] || 1) && q.yr <= 3)); if (p) this.queue({ k: 'transfer', pid: p.id }); }
    if (t.id[0] === 'N' && Math.random() < 0.12) { const p = U.pick(R.filter((q) => q.con && FRCAP.left(q.con) <= 1 && q.ovr >= 78)); if (p) this.queue({ k: 'ext', pid: p.id }); }
    if (Math.random() < 0.05) { const co = FR.Co(U.pick([t.oc, t.dc_])); const p = U.pick(R.filter((q) => q.mor < 55)); if (co && p) this.queue({ k: 'staff', pid: p.id, co: co.id }); }
    if (t.id[0] === 'N' && FR.U.user.role === 'HC' && Math.random() < 0.06) this.queue({ k: 'gm' });
    if (U_.week === 8) this.queue({ k: 'boss' });
    // chemistry drift: captains' leadership and morale
    const capt = (t.capts || []).map((id) => FR.P(id)).filter(Boolean), lead = capt.reduce((a, p) => a + (p.pers.includes('Leader') ? 1.2 : p.pers.includes('Vocal') ? 0.6 : 0.2), 0);
    const mor = R.reduce((a, p) => a + p.mor, 0) / Math.max(1, R.length);
    t.chem = U.clamp(Math.round(t.chem * 0.85 + (mor * 0.9 + lead * 3) * 0.15), 0, 100);
  },
  // depth chart changes on your team → reactions
  depthChanged(t, before) {
    const after = FR.depth(t);
    for (const pos in FRD.STARTERS) { const n = FRD.STARTERS[pos], B = (before[pos] || []).slice(0, n).map((p) => p.id), A = (after[pos] || []).slice(0, n).map((p) => p.id);
      for (const id of B) if (!A.includes(id)) { const p = FR.P(id); if (p && !(p.inj && p.inj.w > 0)) { this.queue({ k: 'bench', pid: id }); p.mor = Math.max(0, p.mor - 6); } }
      for (const id of A) if (!B.includes(id)) { const p = FR.P(id); if (p) { p.mor = Math.min(100, p.mor + 8); p.form = Math.min(6, (p.form || 0) + 1); if (p.promise) { p.promise = null; p.tr = Math.min(100, (p.tr || 50) + 10); } if (p.ovr >= 70) this.queue({ k: 'promo', pid: id }); } } }
  },
  // ---------------- after each of your games ----------------
  afterGame(g, G) {
    const U_ = FR.U, uid = U_.user.team; if (g.h !== uid && g.a !== uid) return;
    const t = FR.T(uid), me = g.h === uid ? G.H : G.A, them = g.h === uid ? G.A : G.H, win = me.sc > them.sc, marg = me.sc - them.sc;
    for (const id of me.used) { const p = FR.P(id); if (!p) continue; const s = FRSIM.gameScore(p, G); p.mor = U.clamp(Math.round(p.mor + (win ? 2 : -2) + U.clamp(s / 4, -3, 4)), 0, 100); }
    t.fan = U.clamp(Math.round((t.fan || 60) + (win ? 2 : -3) + (g.rival ? (win ? 4 : -4) : 0) + (g.post && win ? 4 : 0)), 0, 100);
    FR.U.media.rep = U.clamp(Math.round(FR.U.media.rep + (win ? 0.7 : -0.7) + (g.post ? (win ? 2 : -1) : 0)), 0, 100);
    const hc = FR.Co(t.hc); if (hc) hc.sec = U.clamp((hc.sec || 60) + (win ? 1.5 : -2), 0, 100);
    const qb = FR.depth(t).QB[0], qbBox = qb ? FRSIM.box(G, qb) : {};
    const big = g.post || g.rival || Math.abs(marg) >= 21 || (qbBox.int || 0) >= 3 || (them.t.rank <= 10 && t.id[0] === 'C') || Math.random() < 0.3;
    if (big) this.queue({ k: 'press', g: g.id, win, marg, qb: qb && qb.id, ints: qbBox.int || 0, rival: !!g.rival, post: !!g.post, name: g.name || '', opp: them.t.id });
    if (g.post && win && (g.cfp === 4 || g.nflp === 4)) this.queue({ k: 'title', g: g.id });
    if (g.post && !win) this.queue({ k: 'elim', g: g.id });
  },
  // ---------------- dialogue definitions ----------------
  // returns { bg, who:[left,right], title, lines:[], choices:[{t, style, fx, then}] }
  scene(ev) {
    const U_ = FR.U, t = FR.userTeam(), p = ev.pid ? FR.P(ev.pid) : null, coach = FR.Co(U_.user.coach), nm = p ? FR.name(p) : '', pos = p ? p.pos : '';
    const quiet = p && (p.pers.includes('Quiet') || p.pers.includes('Reserved')), hot = p && p.pers.includes('Temperamental');
    const say = (a, b) => quiet ? b : a;
    switch (ev.k) {
      case 'ptime': { const vs = FR.P(ev.vs); return { bg: 'office', title: 'PLAYER MEETING · ' + pos, lines: [`${nm} knocks on your office door after practice.`, `"${say(`Coach, I don't get it. I've been preparing all week and the reps keep going to ${vs ? vs.ln : 'the other guy'}.`, `Coach… can I ask why ${vs ? vs.ln : 'he'}'s getting the first-team reps?`)}"`],
        choices: [{ t: `"You're one of our guys. I'm pushing you to get even better."`, style: 'warm', fx: { tr: 3, mor: 4 } }, { t: `"Your play hasn't been good enough. Earn it."`, style: 'tough', fx: { rp: 4, mor: -6 } }, { t: `"I'm considering a change. Show me this week and the job's yours."`, style: 'demand', fx: { mor: 6, form: 1 }, then: 'promise' }, { t: `"Let's watch your film together and build a plan."`, style: 'honest', fx: { tr: 6, form: 1 } }] }; }
      case 'bench': return { bg: 'office', title: 'BENCHED · ' + pos, lines: [hot ? `${nm} storms into your office.` : `${nm} asks for a few minutes.`, `"${hot ? 'You\'re benching ME? After everything I\'ve done for this team?' : say('I saw the depth chart. I want to know what I need to do to get my spot back.', 'Is it… something I did?')}"`],
        choices: [{ t: '"It\'s about production. Here\'s exactly what I need to see."', style: 'honest', fx: { tr: 3, mor: -2 } }, { t: '"Nobody is entitled to a spot. Compete."', style: 'tough', fx: { rp: 3, mor: -6 } }, { t: '"It\'s temporary. You\'ll be back out there soon."', style: 'warm', fx: { mor: 4 }, then: 'promise' }, { t: '"The decision is made. That\'s all."', style: 'demand', fx: { tr: -6, mor: -8, chem: -1 } }] };
      case 'promo': return { bg: 'field', title: 'NEW STARTER · ' + pos, lines: [`You pull ${nm} aside before practice.`, `"${say('Coach — I won\'t let you down.', 'Thank you, Coach. I\'m ready.')}"`], choices: [{ t: '"You earned it. Go play fast."', style: 'warm', fx: { mor: 4, form: 1 } }, { t: '"Don\'t make me regret it."', style: 'tough', fx: { form: 1, mor: -1 } }] };
      case 'pos': return { bg: 'office', title: 'POSITION CHANGE REQUEST', lines: [`${nm} (${pos}) wants to talk about his future.`, `"Coach, I think I can help us more at ${ev.to}. I'm buried at ${pos}."`], choices: [{ t: `"Let's try it. Move to ${ev.to}."`, style: 'warm', fx: { tr: 6, mor: 8 }, then: 'changePos' }, { t: '"Stay with it — your time is coming."', style: 'honest', fx: { mor: -4 } }, { t: '"We need you where you are. End of discussion."', style: 'demand', fx: { tr: -5, mor: -8 } }] };
      case 'dev': return { bg: 'film', title: 'DEVELOPMENT TALK', lines: [`${nm} stays late in the film room.`, `"What's the one thing I should work on to take the next step?"`], choices: [{ t: '"Film study. Learn the defense before the snap."', style: 'honest', fx: { tr: 3 }, then: 'trainIQ' }, { t: '"The weight room. Get stronger."', style: 'tough', fx: { rp: 2 }, then: 'trainStr' }, { t: '"Your technique. Extra position drills with me."', style: 'warm', fx: { tr: 4 }, then: 'trainPos' }] };
      case 'disc': { const nfl = t.id[0] === 'N'; return { bg: 'office', title: 'DISCIPLINE', lines: [`Your staff reports that ${nm} ${ev.what}.`, hot ? `${p.ln} doesn't think it's a big deal.` : `${p.ln} looks like he knows he messed up.`],
        choices: [{ t: 'Private meeting and a warning', style: 'honest', fx: { tr: 2, chem: -1 } }, nfl ? { t: `Fine him (team rules: ${FRCAP.fmt(0.05 + Math.random() * 0.1)})`, style: 'demand', fx: { rp: 2, mor: -6, chem: 1 } } : { t: 'Team discipline: 5 a.m. stadium stairs', style: 'tough', fx: { rp: 3, mor: -4, chem: 1 } }, { t: 'Suspend him one game', style: 'demand', fx: { rp: 4, mor: -10, chem: 2 }, then: 'suspend' }, nfl ? { t: 'Refer it to the front office', style: 'honest', fx: { tr: -2 } } : { t: 'Refer it to the university (institutional discipline)', style: 'honest', fx: { tr: -3, chem: 1 } }].concat(nfl ? [] : [{ t: 'Collective pauses his NIL payments for a month', style: 'demand', fx: { mor: -14, chem: 1 }, then: 'nilCut' }]) }; }
      case 'transfer': return { bg: 'office', title: 'TRANSFER THOUGHTS', lines: [`${nm} has been quiet lately. His position coach says he's thinking about the portal.`, `"I love it here, Coach. But I need to play."`], choices: [{ t: '"You\'ll get real snaps. I promise."', style: 'warm', fx: { tr: 4, mor: 8 }, then: 'promise' }, { t: `"Let's add to your NIL deal (${FRCAP.fmt(0.1)})."`, style: 'warm', fx: { mor: 10 }, then: 'nilAdd' }, { t: '"Earn it here. Leaving is the easy way out."', style: 'tough', fx: { rp: 2, mor: -6 } }, { t: '"I\'ll support whatever you decide."', style: 'honest', fx: { tr: 5, mor: -2 }, then: 'mayLeave' }] };
      case 'ext': { const d = FRCAP.demand(p, t); return { bg: 'agent', title: 'CONTRACT EXTENSION', lines: [`${nm}'s agent calls about an extension.`, `They're asking around ${FRCAP.fmt(d.aav)} per year for ${d.yrs} years.`], choices: [{ t: `Agree: ${d.yrs} yrs at ${FRCAP.fmt(d.aav)}/yr`, style: 'warm', fx: { tr: 8, mor: 10 }, then: 'extend' }, { t: 'Open negotiations', style: 'honest', fx: {}, then: 'negotiate' }, { t: '"We\'ll talk after the season."', style: 'demand', fx: { mor: -8, tr: -3 } }] }; }
      case 'staff': { const co = FR.Co(ev.co); return { bg: 'office', title: 'COMPLAINT ABOUT THE STAFF', lines: [`${nm} says players are frustrated with ${co ? co.role + ' ' + co.fn + ' ' + co.ln : 'a coordinator'}.`, `"The calls don't fit what we do well, Coach."`], choices: [{ t: '"I back my staff 100%."', style: 'demand', fx: { mor: -5, tr: -2 } }, { t: '"I\'ll talk to him — good feedback."', style: 'honest', fx: { tr: 4, mor: 3 } }, { t: 'Fire the coordinator', style: 'tough', fx: { chem: 2, rep: -2 }, then: 'fireCo' }] }; }
      case 'gm': { const gm = t.gm || {}; return { bg: 'war', title: 'GENERAL MANAGER', lines: [`${gm.n || 'Your GM'} (${gm.phil || ''}) wants to talk roster.`, U.pick([`"I want to take a quarterback early next spring. Our veteran won't be here forever."`, `"Teams are calling about our best veteran. I think we sell high."`, `"I'd rather spend in free agency than wait on rookies."`])], choices: [{ t: '"Agreed — let\'s do it your way."', style: 'warm', fx: {}, then: 'gmAgree' }, { t: '"I disagree. We win now with who we have."', style: 'demand', fx: {}, then: 'gmDisagree' }, { t: '"Let\'s compromise and keep options open."', style: 'honest', fx: {}, then: 'gmMid' }] }; }
      case 'boss': { const nfl = t.id[0] === 'N', who = nfl ? (t.owner || {}).n : (U_.user.ad || {}).n, goal = nfl ? (t.owner || {}).goal : U_.user.ad && U_.user.ad.goal; return { bg: 'suite', title: nfl ? 'OWNER MEETING' : 'ATHLETIC DIRECTOR', lines: [`${who || 'Your boss'} invites you upstairs.`, `"Halfway through. ${FRL.pct(t) >= 0.6 ? 'I like what I\'m seeing.' : 'I expected more.'} The goal hasn't changed: ${goal || 'win'}."`], choices: [{ t: '"We\'re on track. Trust the process."', style: 'warm', fx: {}, then: 'bossCalm' }, { t: '"I need more resources to get there."', style: 'demand', fx: {}, then: 'bossAsk' }, { t: '"That\'s on me. We\'ll be better."', style: 'honest', fx: {}, then: 'bossOwn' }] }; }
      case 'declare': return { bg: 'office', title: 'NFL DRAFT DECISION', lines: [`${nm} is projected as a ${FRREC.draftGrade(p) >= 85 ? 'first-round' : 'mid-round'} pick.`, `"Coach, I need your honest advice. Go pro, or come back?"`], choices: [{ t: '"You\'re ready. Go chase it."', style: 'warm', fx: { tr: 8 } }, { t: '"Come back — one more year makes you a top pick."', style: 'honest', fx: {}, then: 'stay' }, { t: '"I can promise you a featured role if you stay."', style: 'demand', fx: {}, then: 'stayPromise' }] };
      case 'portalEnter': return { bg: 'office', title: 'TRANSFER PORTAL', lines: [`${nm} (${p.ovr} OVR ${pos}) has entered the transfer portal.`, 'You have a short window to convince him to stay.'], choices: [{ t: `Offer an NIL raise (${FRCAP.fmt(0.15)})`, style: 'warm', fx: { mor: 10 }, then: 'retainNil' }, { t: 'Promise a starting role', style: 'honest', fx: { tr: 6 }, then: 'retainRole' }, { t: 'Wish him well', style: 'honest', fx: { tr: 2 } }] };
      case 'press': return this.pressScene(ev);
      case 'commit': return { bg: 'gym', title: 'COMMITMENT CEREMONY', lines: [`${p.city}, ${p.home} · ${p.hs}`, `${p.stars}★ ${pos} ${nm} — No. ${p.ri ? p.ri.nat : ''} nationally — reaches past the other hats and pulls on a ${t.name} cap.`, `"I'm coming home to ${t.mascot}!"`], choices: [{ t: 'Call him tonight', style: 'warm', fx: {} }] , hats: true };
      case 'decommit': return { bg: 'phone', title: 'DECOMMITMENT', lines: [`${nm} has flipped to ${FR.T(ev.to).name}.`, `"It was a tough call, Coach. Respect."`], choices: [{ t: 'OK', style: 'honest', fx: {} }] };
      case 'signed': return { bg: 'podium', title: 'MAJOR SIGNING', lines: [`${nm} signs with the ${t.name}.`, `"I came here to win."`], choices: [{ t: 'Welcome him', style: 'warm', fx: { chem: 1, fan: 2 } }] };
      case 'title': return { bg: 'confetti', title: t.id[0] === 'N' ? 'SUPER BOWL CHAMPIONS' : 'NATIONAL CHAMPIONS', lines: ['Confetti falls. The trophy comes out on the stage.', `${t.name} are champions.`], choices: [{ t: 'Lift the trophy', style: 'warm', fx: { chem: 6, fan: 10, rep: 8 } }] };
      case 'elim': return { bg: 'locker', title: 'SEASON OVER', lines: ['The locker room is silent.', 'What do you tell them?'], choices: [{ t: '"Remember this feeling. We come back stronger."', style: 'honest', fx: { chem: 3 } }, { t: '"Not good enough. Changes are coming."', style: 'tough', fx: { chem: -2, rep: 1 } }] };
      case 'release': return null;
      default: return null;
    }
  },
  pressScene(ev) {
    const t = FR.userTeam(), opp = FR.T(ev.opp), qb = FR.P(ev.qb), out = { bg: 'press', title: 'PRESS CONFERENCE', lines: [], choices: [] };
    const outlet = U.pick(FRD.OUTLETS);
    if (ev.ints >= 3 && qb) { out.lines = [`${outlet}: "Coach, ${qb.ln} threw ${ev.ints} interceptions today. Do you still have confidence in him?"`]; out.pid = qb.id;
      out.choices = [{ t: '"Full confidence. He\'s our quarterback."', style: 'warm', fx: { tr: 6, mor: 6, rep: -1 } }, { t: '"That performance has to improve."', style: 'honest', fx: { mor: -3, rep: 1 } }, { t: '"I won\'t discuss individual players."', style: 'demand', fx: { rep: -1 } }, { t: '"Everything is on the table, including a QB competition."', style: 'tough', fx: { mor: -12, tr: -8, chem: -2, rep: 2, fan: 1 } }]; return out; }
    if (ev.win && ev.rival) { out.lines = [`${outlet}: "Rivalry win over ${opp.name}. What does this one mean to your program?"`]; out.choices = [{ t: '"It means everything to our fans."', style: 'warm', fx: { fan: 4, chem: 1 } }, { t: '"It\'s one game. We move on."', style: 'honest', fx: { rep: 1 } }, { t: '"We own this rivalry now."', style: 'tough', fx: { fan: 6, chem: 2, rep: -2 } }]; return out; }
    if (!ev.win && ev.marg <= -21) { out.lines = [`${outlet}: "That was a ${-ev.marg}-point loss. Is this a talent problem or a coaching problem?"`]; out.choices = [{ t: '"That\'s on me. I have to coach better."', style: 'honest', fx: { chem: 2, rep: 1 } }, { t: '"Our players didn\'t execute."', style: 'tough', fx: { chem: -4, rep: -1 } }, { t: '"Give credit to them. They were better today."', style: 'warm', fx: { rep: 1 } }, { t: '"Next question."', style: 'demand', fx: { rep: -3, fan: -2 } }]; return out; }
    if (ev.win) { out.lines = [`${outlet}: "${ev.post ? 'Big postseason win.' : 'Strong performance.'} What stood out to you?"`]; out.choices = [{ t: '"Our seniors / veterans set the tone."', style: 'warm', fx: { chem: 2 } }, { t: '"We still left points out there."', style: 'tough', fx: { rep: 1, chem: -1 } }, { t: '"The young guys stepped up."', style: 'honest', fx: { chem: 1, fan: 1 } }]; return out; }
    out.lines = [`${outlet}: "Tough loss. What has to change?"`]; out.choices = [{ t: '"We\'ll fix it in practice this week."', style: 'honest', fx: { rep: 1 } }, { t: '"Some guys need to look in the mirror."', style: 'tough', fx: { chem: -3, rep: 1 } }, { t: '"I believe in this group."', style: 'warm', fx: { chem: 2 } }]; return out;
  },
  // consequences that change the simulation (not just numbers on a card)
  resolve(ev, choice) {
    const U_ = FR.U, t = FR.userTeam(), p = ev.pid ? FR.P(ev.pid) : (choice.pid ? FR.P(choice.pid) : null), notes = [];
    const fxp = ev.k === 'press' && !p ? (ev.qb ? FR.P(ev.qb) : null) : p;
    notes.push(...this.apply(choice.applyTo === 'none' ? null : fxp, choice.fx || {}, choice.style));
    switch (choice.then) {
      case 'promise': if (p) { p.promise = { w: U_.week }; notes.push('You made a promise. Keep it.'); } break;
      case 'changePos': if (p) { const old = p.pos, o = p.ovr; p.pos = ev.to; const W = FRD.W[p.pos]; const nr = {}; for (const k in W) nr[k] = p.r[k] != null ? p.r[k] : U.clamp(o - 8 + U.randi(-4, 3), 35, 95); p.r = nr; FR.setOvr(p); FR.move(p, p.team); notes.push(`${FR.name(p)} moves ${old} → ${p.pos} (${p.ovr} OVR)`); } break;
      case 'trainIQ': if (p) { p.r.AWR = Math.min(99, (p.r.AWR || p.b + 8) + 2); p.train = (p.train || 0) + 2; FR.setOvr(p); notes.push('+2 Awareness'); } break;
      case 'trainStr': if (p) { p.r.STR = Math.min(99, (p.r.STR || p.b + 8) + 2); p.train = (p.train || 0) + 2; FR.setOvr(p); notes.push('+2 Strength'); } break;
      case 'trainPos': if (p) { const k = Object.keys(FRD.W[p.pos]).sort((a, b) => FRD.W[p.pos][b] - FRD.W[p.pos][a])[0]; p.r[k] = Math.min(99, p.r[k] + 2); p.train = (p.train || 0) + 2; FR.setOvr(p); notes.push('+2 ' + (ATTR_NAMES[k] || k)); } break;
      case 'suspend': if (p) { p.sus = 1; notes.push(`${FR.name(p)} is suspended for the next game.`); FR.news(`${t.name} suspend ${FR.name(p)} one game`, 'Violation of team rules.', { k: 'team', t: t.id }); } break;
      case 'nilCut': if (p) { p.nilDeal = 0; notes.push('NIL paused.'); } break;
      case 'nilAdd': if (p) { p.nilDeal = (p.nilDeal || 0) + 0.1; p.port = null; notes.push('NIL raised.'); } break;
      case 'mayLeave': if (p && Math.random() < 0.5) { p.mor = Math.max(0, p.mor - 10); notes.push(`${p.ln} will probably test the portal.`); } break;
      case 'extend': if (p) { const d = FRCAP.demand(p, t); p.con = FRCAP.newContract(p, d.aav, d.yrs + FRCAP.left(p.con), U_.year); FR.tx('extend', { pid: p.id, t: t.id }); FR.news(`${t.name} extend ${FR.name(p)}`, `${FRCAP.fmt(d.aav)}/yr`, { k: 'tx', t: t.id }); notes.push('Extension signed.'); } break;
      case 'negotiate': notes.push('negotiate'); break;
      case 'fireCo': { const co = FR.Co(ev.co); if (co) { FRJOBS.fire(t, co.role === 'OC' ? 'oc' : 'dc_'); notes.push(`${co.fn} ${co.ln} fired. Hire a replacement on the Staff tab.`); } break; }
      case 'gmAgree': t.gm.rel = Math.min(100, (t.gm.rel || 55) + 10); notes.push('▲ GM relationship +10'); break;
      case 'gmDisagree': t.gm.rel = Math.max(0, (t.gm.rel || 55) - 12); notes.push('▼ GM relationship −12'); break;
      case 'gmMid': t.gm.rel = Math.min(100, (t.gm.rel || 55) + 3); notes.push('▲ GM relationship +3'); break;
      case 'bossCalm': { const b = this.boss(); b.rel += FRL.pct(t) >= 0.5 ? 4 : -6; notes.push((FRL.pct(t) >= 0.5 ? '▲' : '▼') + ' Boss relationship'); break; }
      case 'bossAsk': { const b = this.boss(); if (b.rel >= 60) { if (t.id[0] === 'C') { t.nil = +(t.nil + 0.8).toFixed(1); notes.push('▲ NIL budget +$0.8M'); } else { t.staffBudget = (t.staffBudget || 0) + 2; notes.push('▲ Staff budget +$2M'); } } else { b.rel -= 5; notes.push('▼ Request denied; relationship −5'); } break; }
      case 'bossOwn': { const b = this.boss(); b.rel += 3; notes.push('▲ Boss relationship +3'); break; }
      case 'stay': if (p && Math.random() < 0.45 + (p.tr || 50) / 250) { p.declared = null; notes.push(`${FR.name(p)} will return next season!`); FR.news(`${FR.name(p)} returns to ${t.name}`, 'Passes on the NFL Draft.', { k: 'team', t: t.id }); } else notes.push(`${p.ln} decided to declare anyway.`); break;
      case 'stayPromise': if (p && Math.random() < 0.6 + (p.tr || 50) / 300) { p.declared = null; p.promise = { w: 0, y: U_.year + 1 }; notes.push(`${FR.name(p)} returns — you promised him a featured role.`); } else notes.push(`${p.ln} is declaring.`); break;
      case 'retainNil': if (p && Math.random() < 0.55 + (p.tr || 50) / 250) { p.port = null; p.nilDeal = (p.nilDeal || 0) + 0.15; U_.portal = (U_.portal || []).filter((x) => x !== p.id); notes.push(`${FR.name(p)} withdraws from the portal.`); } else notes.push('He stays in the portal.'); break;
      case 'retainRole': if (p && Math.random() < 0.45 + (p.tr || 50) / 200) { p.port = null; p.promise = { w: 0 }; U_.portal = (U_.portal || []).filter((x) => x !== p.id); notes.push(`${FR.name(p)} withdraws from the portal.`); } else notes.push('He stays in the portal.'); break;
    }
    ev.done = true; ev.res = choice.t; return notes;
  },
  boss() { const t = FR.userTeam(); if (t.id[0] === 'N') { t.owner = t.owner || FR.mkOwner(); return t.owner; } FR.U.user.ad = FR.U.user.ad || { n: U.pick(FRD.COACH_FIRST) + ' ' + U.pick(FRD.COACH_LAST), rel: 55, goal: t.pr >= 5 ? 'Make the College Football Playoff' : t.pr >= 3 ? 'Win 8+ games and a bowl' : 'Get to a bowl game', exp: t.pr >= 5 ? 10 : t.pr >= 3 ? 8 : 6 }; return FR.U.user.ad; },
};

// =====================================================================
//  COACHING JOB MARKET — firings, vacancies, interviews, offers (college ↔ NFL)
// =====================================================================
const FRJOBS = {
  expect(t) { if (t.id[0] === 'C') return [0, 0.35, 0.45, 0.55, 0.65, 0.74, 0.82][t.pr]; return { 'Win the Super Bowl': 0.65, 'Make the playoffs': 0.58, 'Win the division': 0.6, 'Develop young talent': 0.42 }[(t.owner || {}).goal] || 0.55; },
  perf(t) { const h = t.hist.slice(-2); if (!h.length) return 0.5; return h.reduce((a, x) => a + (x.w + (x.t || 0) / 2) / Math.max(1, x.w + x.l + (x.t || 0)), 0) / h.length + (h.some((x) => x.champ) ? 0.3 : 0); },
  fire(t, k) { const c = FR.Co(t[k]); if (c) { c.team = null; c.fired = FR.U.year; } t[k] = null; if (k === 'hc') t.coachChanged = FR.U.year; },
  pool() { return Object.values(FR.U.coaches).filter((c) => !c.team && !c.retired && c.id !== FR.U.user.coach); },
  // end of season: evaluate every head coach; open vacancies
  carousel() {
    const U_ = FR.U, vac = [], userT = FR.userTeam();
    for (const t of Object.values(U_.teams)) {
      const c = FR.Co(t.hc); if (!c) { vac.push(t); continue; }
      const gap = this.perf(t) - this.expect(t), years = c.hist.filter((h) => h.team === t.abbr).length;
      c.sec = U.clamp(Math.round((c.sec || 60) + gap * 60), 0, 100);
      if (t.id === userT.id) { this.userReview(t, c, gap); continue; }
      const fireP = years < 2 ? 0 : gap < -0.25 ? 0.75 : gap < -0.12 ? 0.35 : gap < -0.05 ? 0.1 : 0;
      if (c.age >= 68 && Math.random() < 0.35) { c.retired = true; this.fire(t, 'hc'); vac.push(t); FR.news(`${c.fn} ${c.ln} retires from ${t.name}`, `${c.w}-${c.l} career record.`, { k: 'coach' }); continue; }
      if (Math.random() < fireP) { this.fire(t, 'hc'); vac.push(t); FR.news(`${t.name} fire head coach ${c.fn} ${c.ln}`, `${this.perf(t) < 0.4 ? 'Results fell well short of expectations.' : 'The program wants a new direction.'}`, { k: 'coach' }); }
    }
    U_.vacancies = vac.map((t) => t.id);
    this.invites();
    return vac;
  },
  userReview(t, c, gap) {
    const U_ = FR.U, b = FRPEOPLE.boss(); b.rel = U.clamp((b.rel || 55) + Math.round(gap * 40), 0, 100);
    c.rep = U.clamp(Math.round(c.rep + gap * 20 + (t.hist[t.hist.length - 1] || {}).champ * 10), 20, 99); U_.media.rep = c.rep;
    const years = c.hist.filter((h) => h.team === t.abbr).length;
    if (years >= 2 && b.rel < 25 && gap < -0.15) { U_.user.fired = true; FR.news(`${t.name} fire ${c.fn} ${c.ln}`, 'The search for a new head coach begins.', { k: 'coach', t: t.id }); FRPEOPLE.queue({ k: 'fired' }); }
  },
  // interview invitations for the user, based on reputation and the team's desirability
  invites() {
    const U_ = FR.U, me = FR.Co(U_.user.coach), rep = me.rep + (U_.user.fired ? -8 : 0);
    U_.offers = [];
    for (const id of U_.vacancies) { const t = FR.T(id); if (id === U_.user.team) continue; const need = t.id[0] === 'N' ? 70 + FRL.pct(t) * 10 : 40 + t.pr * 8; const chance = U.clamp((rep - need + 12) / 30, 0, 0.9) * (me.hist.length >= 1 ? 1 : 0.5); if (Math.random() < chance) U_.offers.push({ t: id, stage: 'invite', score: 0 }); }
    if (U_.offers.length) FR.news(`${U_.offers.length} program${U_.offers.length > 1 ? 's' : ''} want to interview you`, U_.offers.map((o) => FR.T(o.t).name).join(', '), { k: 'coach', t: U_.user.team });
  },
  QUESTIONS: [
    { q: 'What is your offensive philosophy?', a: [['We adapt to our personnel.', 'balanced'], ['Spread them out and throw it.', 'pass'], ['Run the ball, control the clock.', 'run']] },
    { q: 'How do you build a roster?', a: [['Draft and develop.', 'develop'], ['Win now — go get proven players.', 'win'], ['Value: never overpay.', 'value']] },
    { q: 'How do you handle a star player who breaks team rules?', a: [['Same rules for everyone.', 'discipline'], ['Handle it privately and protect the locker room.', 'players'], ['It depends on the situation.', 'flex']] },
    { q: 'Why this job, and why now?', a: [['I want to win championships here.', 'ambition'], ['I believe in the people in this building.', 'culture'], ['The fit with the roster is perfect.', 'fit']] },
    { q: 'What do you expect from your quarterback?', a: [['Leadership first.', 'culture'], ['Make the right read every time.', 'develop'], ['Make plays when it breaks down.', 'ambition']] },
  ],
  likes(t) { const ph = t.id[0] === 'N' ? (t.gm || {}).phil : null; const L = ['balanced', 'culture', 'discipline']; if (ph === 'Build through the draft') L.push('develop'); if (ph === 'Win-now veterans') L.push('win', 'ambition'); if (ph === 'Analytics & value') L.push('value', 'fit'); if (ph === 'Quarterback first') L.push('develop', 'pass'); if (t.id[0] === 'C') L.push(t.pr >= 5 ? 'ambition' : 'develop', 'players'); return L; },
  interviewResult(o, picks) {
    const t = FR.T(o.t), me = FR.Co(FR.U.user.coach), likes = this.likes(t);
    const fit = picks.filter((k) => likes.includes(k)).length; o.score = me.rep + fit * 6 + U.randi(-5, 5);
    // other candidates compete
    const rivals = FRJOBS.pool().concat(Object.values(FR.U.coaches).filter((c) => c.role !== 'HC' && c.team)).sort((a, b) => b.rep - a.rep).slice(0, 4);
    const best = rivals[0] ? rivals[0].rep + U.randi(0, 12) : 60; o.rival = rivals[0] ? rivals[0].fn + ' ' + rivals[0].ln : 'another candidate';
    o.stage = o.score >= best ? 'offer' : 'passed';
    if (o.stage === 'offer') { const nfl = t.id[0] === 'N'; o.sal = +(nfl ? 7 + (me.rep - 60) * 0.25 : 2 + t.pr * 1.5 + (me.rep - 60) * 0.1).toFixed(1); o.yrs = nfl ? 5 : 6; o.buyout = +(o.sal * o.yrs * 0.6).toFixed(1); }
    return o;
  },
  negotiate(o) { if (Math.random() < 0.55) { o.sal = +(o.sal * 1.12).toFixed(1); o.neg = 'They agreed to the raise.'; } else { o.neg = 'They held firm — and are less excited now.'; o.cool = true; } return o; },
  // take a new job: the user moves; staff, relationships and history carry on in the same universe
  accept(o) {
    const U_ = FR.U, from = FR.userTeam(), to = FR.T(o.t), me = FR.Co(U_.user.coach);
    if (from && from.hc === me.id) { from.hc = null; from.coachChanged = U_.year; }
    const prev = FR.Co(to.hc); if (prev && prev.id !== me.id) { prev.team = null; }
    to.hc = me.id; me.team = to.id; me.sal = o.sal; me.yrs = o.yrs; me.sec = 65; me.hist.push({ y: U_.year + 1, team: to.abbr, role: 'HC', w: 0, l: 0 });
    U_.user.team = to.id; U_.user.fired = false; U_.offers = []; U_.user.ad = null;
    FR.news(`${to.name} hire ${me.fn} ${me.ln} as head coach`, from ? `${me.fn} ${me.ln} leaves ${from.name} after compiling a ${me.w}-${me.l} record.` : '', { k: 'coach', t: to.id });
    U_.hist.coach.push({ y: U_.year, from: from ? from.id : null, to: to.id });
    if (from && from.id !== to.id) this.fillHC(from);
  },
  fillHC(t) { const c = this.pool().concat(Object.values(FR.U.coaches).filter((x) => ['OC', 'DC'].includes(x.role) && x.team && x.team !== t.id)).sort((a, b) => b.rep + b.ovr - a.rep - a.ovr + Math.random() * 10)[0] || FR.mkCoach('HC', t.id[0] === 'N' ? 'nfl' : 'college', 70);
    const old = FR.T(c.team); if (old && old.id !== t.id) { for (const k of ['oc', 'dc_']) if (old[k] === c.id) old[k] = null; }
    c.role = 'HC'; c.team = t.id; t.hc = c.id; c.sec = 60; c.hist.push({ y: FR.U.year + 1, team: t.abbr, role: 'HC', w: 0, l: 0 });
    FR.news(`${t.name} hire ${c.fn} ${c.ln}`, `Former ${old ? old.name + ' ' + (c.hist.length > 1 ? 'coordinator' : 'coach') : 'coach'}.`, { k: 'coach' }); },
  // fill every remaining hole (head coaches and coordinators) with AI hires
  fillAll() {
    for (const t of Object.values(FR.U.teams)) { if (t.id !== FR.U.user.team && !t.hc) this.fillHC(t); for (const [k, r] of [['oc', 'OC'], ['dc_', 'DC']]) if (!t[k]) { const c = this.pool().filter((x) => x.role === r)[0] || FR.mkCoach(r, t.id[0] === 'N' ? 'nfl' : 'college', 66); c.team = t.id; t[k] = c.id; c.hist.push({ y: FR.U.year + 1, team: t.abbr, role: r, w: 0, l: 0 }); } }
    for (const c of Object.values(FR.U.coaches)) { c.age++; if (!c.team && (c.age > 70 || Math.random() < 0.15)) { delete FR.U.coaches[c.id]; } }
  },
  hire(t, cid, k) { const c = FR.Co(cid); if (!c) return; const old = FR.Co(t[k]); if (old) old.team = null; c.team = t.id; c.role = { oc: 'OC', dc_: 'DC', stc: 'ST', rc: 'RC' }[k] || c.role; t[k] = c.id; c.hist.push({ y: FR.U.year, team: t.abbr, role: c.role, w: 0, l: 0 }); FR.news(`${t.name} hire ${c.fn} ${c.ln} as ${c.role}`, '', { k: 'coach', t: t.id }); },
  freeAgents(role) { const L = this.pool().filter((c) => !role || c.role === role || (role !== 'HC' && c.role !== 'HC')); while (L.length < 8) { const c = FR.mkCoach(role || 'OC', FR.isNFL() ? 'nfl' : 'college', 64 + U.randi(0, 14)); L.push(c); } return L.sort((a, b) => b.ovr - a.ovr); },
};
