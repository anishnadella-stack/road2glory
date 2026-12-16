'use strict';
// =====================================================================
//  STAGE 3 — THE NFL
//  Combine (arcade drills) → team interviews → animated draft night → rookie contract →
//  training camp & depth chart → 17-game/18-week season built from the NFL scheduling formula →
//  7-team playoffs per conference → Super Bowl → NFL Honors → offseason: aging & regression,
//  fifth-year options, extensions, franchise tag, free agency, releases, retirement & legacy.
//  Teams, divisions and uniforms are real. Rosters are generated (your pro career starts years
//  after today's rosters), money is anchored to 2026 published figures and projected forward.
// =====================================================================
const TAKE_HOME = 0.55; // rough share of gross pay kept after taxes and agent fees (estimate)
const NFL = {
  get C() { return CAREER.C; },
  tab: 'home',
  team(C) { return NFL_BY[(C || this.C).pro.team]; },
  colName(C) { const c = C.col && C.col.abbr && COLLEGE_BY[C.col.abbr]; return c ? c.name : 'college'; },
  tname(a) { const t = NFL_BY[a]; return t ? t.city + ' ' + t.name : a; },
  money: NFLM.fmt,

  // ================= entering Stage 3 =================
  begin(C) {
    const dy = (C.draft && C.draft.year) || C.calYear + 1;
    C.level = 'nfl'; C.phase = 'nfl-combine'; C.calYear = dy;
    C.colStats = C.col ? C.col.career : {}; C.colAwards = C.col ? C.col.awards.slice() : [];
    C.pro = { year: dy, age: C.proAge0 != null ? C.proAge0 : 18 + (dy - 2027), exp: 0, team: null, depth: 'Backup', history: [], awards: [], career: {}, cash: 0, earned: 0, endorse: 0,
      contract: null, boosts: [], perks: {}, owned: {}, injury: 0, draftAdj: 0, combine: {}, interviews: {}, draft: null, probowls: 0, allpro1: 0, allpro2: 0, rings: 0, mvps: 0, seasons: 0, trustHist: [] };
    if (C.col) { const c = C.col, saved = Math.max(0, (c.cash || 0)) + (c.invest || 0); C.pro.cash = saved / 1e6; if (saved > 0) CAREER.news(`<b>Money:</b> ${NIL.fmt(saved)} from your college NIL savings${c.invest ? ' and investments' : ''} carried into your pro account.`); }
    C.life.coachTrust = 50; C.life.energy = 90; C.plan = { train: 8, film: 5, rest: 6, brand: 3, team: 3, family: 2 };
    C.story.queue = []; C.news = C.news.filter((n) => /carried into/.test(n.t || ''));
    this.newLeague(C);
    if (this.beginQuiet) return;
    CAREER.release(`${C.player.first} ${C.player.last} invited to the NFL Scouting Combine`, `The former ${NFL.colName(C)} ${C.player.pos} will run, lift, jump and interview in front of all 32 teams ahead of the ${dy} NFL Draft.`, null, 'team');
    SAVE.autosave(C); this.route();
  },
  newLeague(C) {
    C.nfl = { teams: {}, place: {} };
    for (const t of NFL_TEAMS) C.nfl.teams[t.abbr] = { r: typeof NFLDB !== 'undefined' && NFLDB.ok() ? NFLDB.team(t.abbr).ovr : Math.round(U.rand(72, 88)), w: 0, l: 0, pf: 0, pa: 0, dw: 0, dl: 0, cw: 0, cl: 0 };
    // previous-season finish (drives the same-place games and draft order)
    for (const t of NFL_TEAMS) { const T = C.nfl.teams[t.abbr]; T.pw = Math.max(0, Math.min(17, Math.round(8.5 + (T.r - 80) * 0.7 + U.gauss() * 2.5))); }
    this.places(C, 'pw');
  },
  places(C, key) {
    for (const c of ['AFC', 'NFC']) for (const d of NFL_DIVS) NFL_TEAMS.filter((t) => t.conf === c && t.div === d).map((t) => t.abbr)
      .sort((a, b) => C.nfl.teams[b][key] - C.nfl.teams[a][key] || Math.random() - 0.5).forEach((a, i) => { C.nfl.place[a] = i + 1; });
  },
  route() {
    const C = this.C, ph = C.phase;
    if (ph === 'nfl-combine') return this.combine();
    if (ph === 'nfl-interviews') return this.interviews();
    if (ph === 'nfl-draft') return this.draftNight();
    if (ph === 'nfl-udfa') return this.udfa();
    if (ph === 'nfl-camp') return this.camp();
    if (ph === 'nfl-offseason') return this.offseason();
    if (ph === 'nfl-fa') return this.freeAgency();
    if (ph === 'nfl-retired') return this.retired();
    this.hub();
  },
  scene() { return null; },

  // ================= COMBINE =================
  DRILLS: [
    { id: 'forty', name: '40-YARD DASH', def: { type: 'mash', anim: 'forty', dur: 3.2, keys: ['KeyA', 'KeyD'], sub: 'Alternate A and D as fast as you can — your legs are your keys.' } },
    { id: 'bench', name: '225 BENCH PRESS', def: { type: 'timing', anim: 'bench', rounds: 8, label: 'PRESS', sub: 'Stop the needle in the window for each set of reps.' } },
    { id: 'vert', name: 'VERTICAL JUMP', def: { type: 'timing', anim: 'vert', rounds: 3, label: 'JUMP', sub: 'Three attempts. Hit the window to explode off the floor.' } },
    { id: 'broad', name: 'BROAD JUMP', def: { type: 'timing', anim: 'broad', rounds: 3, label: 'JUMP', sub: 'Three attempts. Timing is everything.' } },
    { id: 'cone', name: '3-CONE DRILL', def: { type: 'sequence', anim: 'cone', keys: ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'], n: 10, win: 0.75, sub: 'Plant and turn: hit each direction as it appears.' } },
    { id: 'pos', name: 'POSITION DRILLS', def: null },
  ],
  combineResult(C, id, sc) {
    const R = C.player.ratings, adj = (sc - 55) / 45, w = C.player.weight;
    if (id === 'forty') return +U.clamp(4.86 - (R.SPD - 60) / 39 * 0.6 + (w - 200) * 0.0025 - adj * 0.06, 4.21, 5.35).toFixed(2);
    if (id === 'bench') return Math.round(U.clamp(4 + (R.STR - 40) * 0.42 + (w - 200) * 0.05 + adj * 4, 2, 44));
    if (id === 'vert') return +U.clamp(28 + U.nr(R.JMP) * 12 + U.nr(R.ACC) * 3 + adj * 2.5, 24, 46).toFixed(1);
    if (id === 'broad') { const inch = Math.round(U.clamp(106 + U.nr(R.JMP) * 12 + U.nr(R.ACC) * 10 + adj * 4, 98, 142)); return inch; }
    if (id === 'cone') return +U.clamp(7.45 - U.nr(R.AGI) * 0.75 - adj * 0.08, 6.4, 7.8).toFixed(2);
    return sc;
  },
  fmtCombine(id, v) { if (v == null) return '—'; if (id === 'forty' || id === 'cone') return v.toFixed(2) + 's'; if (id === 'bench') return v + ' reps'; if (id === 'vert') return v + '"'; if (id === 'broad') return Math.floor(v / 12) + "'" + (v % 12) + '"'; return 'Grade ' + v; },
  combine() {
    const C = this.C, cb = C.pro.combine, P = C.player;
    const left = this.DRILLS.filter((d) => cb[d.id] == null).length;
    UI.render(`<div class="page post"><div class="kicker">NFL SCOUTING COMBINE · ${C.calYear}</div><h2>${U.esc(P.first)} ${U.esc(P.last)} · ${P.pos} · ${NFL.colName(C)}</h2>
      <p class="lead">Every team is here. Run the drills (each is a quick skill game — your ratings set the baseline, your execution moves the number), or skip a drill and let your tape speak.</p>
      <div class="grid2"><div class="card"><h4>WORKOUTS</h4><div class="sched">${this.DRILLS.map((d) => `<div class="sg"><span>${d.name}</span><b>${cb[d.id] != null ? this.fmtCombine(d.id, cb[d.id]) : '—'}${cb[d.id + 'S'] != null ? ' · drill ' + cb[d.id + 'S'] : ''}</b><span>${cb[d.id] == null ? `<button class="btn sm" data-drill="${d.id}">Run it</button> <button class="btn sm ghost" data-skip="${d.id}">Skip</button>` : '✓'}</span></div>`).join('')}</div></div>
      <div class="card"><h4>DRAFT STOCK</h4>${COLLEGE.draftCard(C, false)}<p>Combine adjustment: <b>${C.pro.draftAdj >= 0 ? '+' : ''}${C.pro.draftAdj.toFixed(1)}</b> to your draft grade</p>
        <div class="row">${left ? `<span class="dim">${left} workout${left === 1 ? '' : 's'} left</span>` : `<button class="btn big gold" data-act="toInterviews">GO TO TEAM INTERVIEWS</button>`}</div></div></div></div>`);
    UI.app().onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if (d.drill) return this.runDrill(d.drill);
      if (d.skip) { cb[d.skip] = d.skip === 'pos' ? 50 : this.combineResult(C, d.skip, 50); cb[d.skip + 'S'] = null; C.pro.draftAdj -= 0.25; SAVE.autosave(C); return this.combine(); }
      if (d.act === 'toInterviews') { C.phase = 'nfl-interviews'; this.setupInterviews(C); SAVE.autosave(C); return this.interviews(); }
    };
  },
  runDrill(id) {
    const C = this.C, D = this.DRILLS.find((d) => d.id === id);
    const def = id === 'pos' ? Object.assign({}, ARCADE.REPS[C.player.pos]) : Object.assign({ title: D.name }, D.def);
    def.kicker = 'NFL COMBINE'; def.title = D.name + (id === 'pos' ? ' · ' + ARCADE.REPS[C.player.pos].title : '');
    const live = id === 'pos' && typeof PRACTICE !== 'undefined' && PRACTICE.DRILLS[C.player.pos] && C.col;   // position drills: live reps in the Combine dome
    (live ? (k) => PRACTICE.run(C, (r) => { UI.show('app'); k({ score: Math.min(100, Math.round(100 * r.me / Math.max(1, r.n * 0.75))) }); }, { n: 5, combine: true, kicker: 'POSITION DRILLS' }) : (k) => ARCADE.run(def, COLLEGE_BY[C.col.abbr].c1, k))(({ score }) => {
      const v = this.combineResult(C, id, score), cb = C.pro.combine; cb[id] = v; cb[id + 'S'] = score;
      let adj = (score - 55) / 45 * 0.45;
      if (id === 'forty' && ['WR', 'CB', 'HB'].includes(C.player.pos)) adj += U.clamp((4.5 - v) * 4, -1.2, 1.2);
      if (id === 'forty' && C.player.pos === 'DE') adj += U.clamp((4.75 - v) * 3, -1, 1);
      C.pro.draftAdj += adj;
      if (id === 'forty' && v <= 4.35) CAREER.release(`${C.player.last} blazes a ${v.toFixed(2)} 40 at the Combine`, `The ${C.player.pos} from ${NFL.colName(C)} turned heads with one of the fastest times of the day.`, null, 'team');
      SAVE.autosave(C); this.combine();
    });
  },

  // ================= INTERVIEWS =================
  QUESTIONS: [
    { q: 'Walk us through the biggest mistake you made on the field and what you learned from it.', a: [{ t: 'Own it completely and explain the fix', v: 9 }, { t: 'Say the scheme put you in a bad spot', v: -6 }, { t: '"I don\'t really make mistakes."', v: -10, risky: 0.25 }] },
    { q: 'Our coordinator is going to put a play on the whiteboard. Draw up how you\'d beat it.', iq: true, a: [{ t: 'Break it down step by step (uses your Awareness)', v: 0, awr: true }, { t: 'Admit what you don\'t know and ask a question', v: 4 }, { t: 'Freestyle something flashy', v: -4, risky: 0.4 }] },
    { q: 'What do you plan to do with your first NFL check?', a: [{ t: 'Take care of my family and save', v: 7 }, { t: 'Invest in my training and recovery', v: 8 }, { t: 'Buy something nice — I earned it', v: -3, risky: 0.5 }] },
    { q: 'Why should we take you over the other players at your position in this class?', a: [{ t: 'Point to your tape and your work ethic', v: 7 }, { t: 'Talk about how you\'ll fit their scheme', v: 9 }, { t: 'Say you\'re simply better', v: -2, risky: 0.5 }] },
    { q: 'How do you handle a coach who benches you after one bad series?', a: [{ t: 'Earn it back in practice', v: 8 }, { t: 'Ask for a meeting to understand why', v: 5 }, { t: 'Let my agent handle it', v: -9 }] },
    { q: 'How would your college teammates describe you?', a: [{ t: 'First one in, last one out', v: 6 }, { t: 'A leader who holds people accountable', v: 8 }, { t: '"Ask them — they\'d say I\'m the best player."', v: -4, risky: 0.4 }] },
  ],
  setupInterviews(C) {
    const pos = C.player.pos, teams = NFL_TEAMS.map((t) => t.abbr).sort(() => Math.random() - 0.5).slice(0, 3);
    C.pro.interviews = { teams, i: 0, interest: Object.fromEntries(teams.map((a) => [a, U.randi(45, 65)])) };
  },
  interviews() {
    const C = this.C, I = C.pro.interviews;
    if (I.i >= I.teams.length) return this.preDraft();
    const ab = I.teams[I.i], T = NFL_BY[ab], qs = this.QUESTIONS.slice().sort(() => Math.random() - 0.5).slice(0, 2);
    let qi = 0;
    const askNext = () => {
      if (qi >= qs.length) { I.i++; SAVE.autosave(C); return this.interviews(); }
      const Q = qs[qi++];
      CUTSCENE.show({ kind: 'office', kicker: 'COMBINE INTERVIEW · ' + (I.i + 1) + ' / ' + I.teams.length, title: this.tname(ab).toUpperCase(), team: { c1: T.c1, c2: T.c2, abbr: T.abbr, name: T.city, mascot: T.name },
        lines: qi === 1 ? [{ who: '', text: `Fifteen minutes in a hotel suite with the ${T.name}' general manager, head coach and position coach. A whiteboard, a laptop of your tape, and a lot of questions.` }, { who: 'General Manager', text: Q.q }] : [{ who: 'Head Coach', text: Q.q }],
        choices: Q.a.map((a) => ({ t: a.t, fx: () => {
          let v = a.v; if (a.awr) v = Math.round((C.player.ratings.AWR - 68) * 0.6); if (a.risky && U.chance(a.risky)) v -= 6;
          I.interest[ab] = U.clamp(I.interest[ab] + v, 0, 100); C.pro.draftAdj += v / 40;
          return v >= 6 ? `The ${T.name} liked that answer.` : v <= -4 ? `That didn't land with the ${T.name}.` : `The ${T.name} wrote something down.`;
        } })) }, askNext);
    };
    askNext();
  },
  preDraft() {
    const C = this.C, I = C.pro.interviews;
    const v = COLLEGE.draftValue(C, C.pro.draftAdj);
    UI.render(`<div class="page post"><div class="kicker">PRE-DRAFT · ${C.calYear} NFL DRAFT</div><h2>DRAFT WEEK</h2>
      <div class="grid2"><div class="card"><h4>COMBINE RESULTS</h4><div class="sched">${this.DRILLS.map((d) => `<div class="sg"><span>${d.name}</span><b>${this.fmtCombine(d.id, C.pro.combine[d.id])}</b><span></span></div>`).join('')}</div></div>
      <div class="card"><h4>TEAM INTEREST AFTER INTERVIEWS</h4><div class="mini-list">${I.teams.map((a) => `<div class="ml"><i style="background:${NFL_BY[a].c1}"></i><b>${this.tname(a)}</b><span>${I.interest[a]}</span><div class="bar"><div style="width:${I.interest[a]}%"></div></div></div>`).join('')}</div>
        <h4>FINAL PROJECTION</h4>${COLLEGE.draftCard(C, false).replace(/PROJECTED PICK ~\d+/, v.pick ? 'PROJECTED PICK ~' + v.pick : 'UDFA')}
        <p class="dim">Combine & interview adjustment ${C.pro.draftAdj >= 0 ? '+' : ''}${C.pro.draftAdj.toFixed(1)}. Draft night always has surprises.</p>
        <div class="row"><button class="btn big gold" id="dn">WATCH THE DRAFT WITH YOUR FAMILY</button></div></div></div></div>`);
    document.getElementById('dn').onclick = () => { C.phase = 'nfl-draft'; SAVE.autosave(C); this.draftNight(); };
  },

  // ================= DRAFT NIGHT =================
  PROS: ['QB', 'RB', 'WR', 'WR', 'TE', 'OT', 'OT', 'IOL', 'EDGE', 'EDGE', 'DT', 'LB', 'CB', 'CB', 'S'],
  draftNight() {
    const C = this.C, I = C.pro.interviews || { teams: [], interest: {} };
    if (!C.pro.draft) {
      const order = NFL_TEAMS.map((t) => t.abbr).sort((a, b) => C.nfl.teams[a].pw - C.nfl.teams[b].pw || Math.random() - 0.5);
      const score = COLLEGE.draftProj(C).score + C.pro.draftAdj + U.gauss() * 1.4;
      let pick = score >= 88 ? 1 + (93 - score) / 5 * 31 : 32 + (88 - score) / 3 * 32; pick = Math.round(U.clamp(pick, 1, 300));
      let team = null, trade = null;
      if (pick <= 257) {
        team = order[(pick - 1) % 32];
        const rnd = Math.ceil(pick / 32);
        for (const a of I.teams) { const their = order.indexOf(a) + 1 + (rnd - 1) * 32; if (I.interest[a] >= 78 && their > pick && their - pick <= 12 && a !== team) { trade = { from: team, to: a }; team = a; break; } }
      }
      C.pro.draft = { pick: pick <= 257 ? pick : null, round: pick <= 257 ? Math.ceil(pick / 32) : null, team, trade, order, year: C.calYear,
        board: Array.from({ length: 32 }, () => ({ n: rndName(), p: U.pick(this.PROS), s: U.pick(COLLEGES).name })) };
      SAVE.autosave(C);
    }
    const D = C.pro.draft, P = C.player, me = COLLEGE_BY[C.col.abbr];
    UI.render(`<div class="page draft"><div class="dr-top"><div class="kicker">THE ${D.year} NFL DRAFT · ROUND <span id="drRound">1</span></div><div class="dr-clock">ON THE CLOCK <b id="drClock">0:10</b></div></div>
      <div class="dr-stage"><div class="dr-otc" id="drOtc"></div><div class="dr-feed" id="drFeed"></div></div>
      <div class="dr-you"><span>${U.esc(P.first)} ${U.esc(P.last)} · ${P.pos} · ${me.name}</span><small>Watching from home with your family</small><button class="btn sm ghost" id="drSkip">Skip ahead ▸▸</button></div></div>`);
    const feed = document.getElementById('drFeed'), otc = document.getElementById('drOtc');
    const total = D.pick || 257, fast = !D.pick || D.pick > 32;
    let n = 1, skip = false; document.getElementById('drSkip').onclick = () => { skip = true; };
    const showOTC = (pk) => { const t = NFL_BY[D.order[(pk - 1) % 32]]; otc.innerHTML = `<div class="otc-card" style="--c1:${t.c1};--c2:${t.c2}"><small>PICK ${pk}</small><b>${t.city.toUpperCase()}</b><span>${t.name.toUpperCase()}</span></div>`; document.getElementById('drRound').textContent = Math.ceil(pk / 32); };
    const addFeed = (pk, ab, who) => { const t = NFL_BY[ab]; const el = document.createElement('div'); el.className = 'df'; el.innerHTML = `<i style="background:${t.c1}"></i><b>${pk}. ${t.abbr}</b><span>${U.esc(who.n)} · ${who.p} · ${U.esc(who.s)}</span>`; feed.prepend(el); while (feed.children.length > 12) feed.lastChild.remove(); };
    const step = () => {
      if (n >= total || (skip && D.pick && n >= D.pick)) return this.yourPick();
      if (skip && !D.pick && n >= 257) return this.yourPick();
      showOTC(n); addFeed(n, D.order[(n - 1) % 32], n <= 32 ? D.board[n - 1] : { n: rndName(), p: U.pick(this.PROS), s: U.pick(COLLEGES).name });
      if (n % 32 === 0) AUDIO.pop && AUDIO.pop(0.2);
      n++;
      let delay = skip ? 4 : n <= 32 ? (fast ? 70 : D.pick - n < 4 ? 900 : 380) : (D.pick && D.pick - n < 5 ? 700 : 30);
      if (!D.pick && n > 64) delay = 6;
      setTimeout(step, delay);
    };
    if (D.pick === 1) this.yourPick(); else { showOTC(1); setTimeout(step, 600); }
  },
  yourPick() {
    const C = this.C, D = C.pro.draft, P = C.player;
    if (!D.pick) { C.phase = 'nfl-udfa'; SAVE.autosave(C); return this.udfa(); }
    const T = NFL_BY[D.team], ord = U.ordN(D.pick), code = String(U.randi(200, 989));
    const lines = [{ who: '', text: `Pick ${D.pick}. The ${T.name} are on the clock${D.trade ? ' — no, wait. The TV crawl says the ' + T.name + ' just traded up with ' + this.tname(D.trade.from) + '.' : '.'} Your phone lights up: an unknown ${code} number.` },
      { who: T.city + ' General Manager', text: `${P.first}? This is the general manager of the ${T.city} ${T.name}. How would you like to be a ${T.name.replace(/s$/, '')}?` },
      { who: 'Head Coach', text: `We've been on you since the Combine. Get some sleep tonight — you're on a plane in the morning.` }];
    CUTSCENE.show({ kind: 'home', kicker: 'DRAFT NIGHT · THE CALL', title: 'THE PHONE IS RINGING', team: { c1: T.c1, c2: T.c2, abbr: T.abbr, name: T.city, mascot: T.name }, lines, choices: [{ t: '"Yes sir. Let\'s go."', fx: () => { } }] }, () => {
      const ann = `With the ${ord} pick in the ${D.year} NFL Draft, the ${T.city} ${T.name} select…`;
      CUTSCENE.show({ kind: 'draft', kicker: 'ROUND ' + D.round + ' · PICK ' + D.pick, title: 'THE ANNOUNCEMENT', team: { c1: T.c1, c2: T.c2, abbr: T.abbr, name: T.city, mascot: T.name },
        lines: [{ who: 'At the podium', text: ann }, { who: 'At the podium', text: `${P.first} ${P.last}. ${POSITIONS[P.pos].name}. ${NFL.colName(C)}.` }],
        choices: [{ t: 'Pull on the hat', fx: () => { AUDIO.pop && AUDIO.pop(1.2); AUDIO.say && AUDIO.say(`${P.first} ${P.last}, ${POSITIONS[P.pos].name}, ${NFL.colName(C)}`); } }] }, () => this.signRookie());
      setTimeout(() => AUDIO.say && AUDIO.say(ann.replace('…', '')), 400);
    });
  },
  signRookie() {
    const C = this.C, D = C.pro.draft, T = NFL_BY[D.team], deal = NFLM.rookieDeal(D.pick, D.year);
    C.pro.team = D.team; C.pro.round = D.round;
    this.setContract(C, { team: D.team, years: 4, apy: deal.total / 4, total: deal.total, bonus: deal.bonus, guar: deal.guar, rookie: true, option: deal.option, start: D.year });
    C.pro.awards.push(`${D.year} NFL Draft: Round ${D.round}, Pick ${D.pick} (${T.city} ${T.name})`);
    CAREER.release(`${T.city} ${T.name} select ${C.player.first} ${C.player.last} with the No. ${D.pick} pick`, `The ${T.name} drafted the ${NFL.colName(C)} ${C.player.pos} in round ${D.round}. His rookie contract is worth an estimated ${this.money(deal.total)} over four years${deal.option ? ', with a fifth-year team option' : ''}.`, `"I've been dreaming about this since I was a kid at CBC," ${C.player.last} said.`);
    this.contractScreen('ROOKIE CONTRACT SIGNED', () => { C.phase = 'nfl-camp'; SAVE.autosave(C); this.camp(); });
  },
  udfa() {
    const C = this.C, teams = NFL_TEAMS.map((t) => t.abbr).sort(() => Math.random() - 0.5).slice(0, 3);
    UI.render(`<div class="page signing"><div class="kicker">${C.calYear} NFL DRAFT · DAY 3 IS OVER</div><h2>UNDRAFTED — BUT THE PHONE IS RINGING</h2>
      <p class="lead">Seven rounds, 257 picks, and your name wasn't called. Within minutes, undrafted free agent offers start coming in. Plenty of Pro Bowlers started right here.</p>
      <div class="hats">${teams.map((a) => { const t = NFL_BY[a], bonus = U.randi(15, 90) / 1000; return `<button class="hat" data-udfa="${a}" data-bonus="${bonus}" style="--c1:${t.c1};--c2:${t.c2}"><div class="cap"><span>${t.abbr}</span></div><b>${t.city} ${t.name}</b><small>3 yrs · rookie minimum · ${this.money(bonus)} bonus · team rating ${C.nfl.teams[a].r}</small></button>`; }).join('')}</div></div>`);
    UI.app().onclick = (e) => {
      const b = e.target.closest('[data-udfa]'); if (!b) return; const a = b.dataset.udfa, bonus = +b.dataset.bonus, y = C.calYear;
      C.pro.team = a; C.pro.round = null; C.pro.draft = Object.assign(C.pro.draft || {}, { team: a, udfa: true });
      const base = NFLM.minSalary(y, 0) + NFLM.minSalary(y + 1, 1) + NFLM.minSalary(y + 2, 2);
      this.setContract(C, { team: a, years: 3, apy: base / 3, total: base + bonus, bonus, guar: 0.05, rookie: true, option: false, start: y });
      C.pro.awards.push(`${y}: Signed as an undrafted free agent (${this.tname(a)})`);
      CAREER.release(`${this.tname(a)} sign undrafted ${C.player.pos} ${C.player.first} ${C.player.last}`, `The former ${NFL.colName(C)} player agreed to a three-year deal with a ${this.money(bonus)} signing bonus.`, null, 'team');
      this.contractScreen('UDFA CONTRACT SIGNED', () => { C.phase = 'nfl-camp'; SAVE.autosave(C); this.camp(); });
    };
  },
  setContract(C, k) {
    k.left = k.years; C.pro.contract = k;
    const take = k.bonus * TAKE_HOME; C.pro.cash += take; C.pro.earned += k.bonus;
  },
  contractScreen(title, next) {
    const C = this.C, k = C.pro.contract, T = NFL_BY[k.team], cap = NFLM.cap(C.calYear);
    UI.render(`<div class="page post" style="--c1:${T.c1}"><div class="kicker">${title}</div><h2>${this.tname(k.team).toUpperCase()}</h2>
      <div class="grid2"><div class="card"><h4>CONTRACT</h4><div class="dvg"><div><small>LENGTH</small><b>${k.years} yrs</b><span>${k.option ? '+ 5th-year option' : ''}</span></div><div><small>TOTAL</small><b>${this.money(k.total)}</b><span>${this.money(k.apy)}/yr avg</span></div><div><small>SIGNING BONUS</small><b>${this.money(k.bonus)}</b><span>${Math.round(k.guar * 100)}% guaranteed</span></div></div>
        <p class="dim">Cap hit ≈ ${(k.apy / cap * 100).toFixed(2)}% of the ${C.calYear} salary cap (${this.money(cap)}${NFLM.capProjected(C.calYear) ? ', projected' : ''}).</p></div>
      <div class="card"><h4>YOUR BANK ACCOUNT</h4><p>Signing bonus after estimated taxes & fees: <b>${this.money(k.bonus * TAKE_HOME)}</b><br>Cash on hand: <b>${this.money(C.pro.cash)}</b></p><p class="hint">Money buys training upgrades and boosts in the Shop. Take-home is a rough estimate (~${Math.round(TAKE_HOME * 100)}% of gross).</p>
        <div class="row end"><button class="btn big" id="kgo">CONTINUE</button></div></div></div></div>`);
    document.getElementById('kgo').onclick = next;
  },

  // ================= TRAINING CAMP / PRESEASON =================
  // rookies have to out-play a veteran by a clear margin; late picks and undrafted players even more so
  rookieTax(C) { const pr = C.pro; if (C.reprise && C.reprise.lg === 'nfl' && C.reprise.keep && C.reprise.team === pr.team) return -6; if (pr.exp > 1) return 0; const rd = pr.round || 8, t = rd === 1 ? -1.5 : rd <= 3 ? 1 : rd <= 5 ? 2.5 : rd <= 7 ? 3.5 : 5; return pr.exp === 1 ? t * 0.4 : t; },
  incumbent(C) { const T = C.nfl.teams[C.pro.team]; return Math.round(70 + (T.r - 72) * 0.45 + (C.pro.incRoll || 0)); },
  depthEval(C, quiet) {
    if (C.pro.incRoll == null) C.pro.incRoll = U.rand(-3, 3);
    const eff = CAREER.ovr(C) + (C.life.coachTrust - 50) * 0.1 + (C.pro.team && C.pro.chem ? (C.pro.chem - 50) * 0.03 : 0) - this.rookieTax(C);
    const gap = Math.round((eff - this.incumbent(C)) * 10) / 10, old = C.pro.depth;
    const bd = BATTLE.depth(C, gap); C.pro.rank = DEPTH.rank(C, gap, bd);
    C.pro.depth = DEPTH.depthOf(C, C.pro.rank); if (C.pro.depth === '3rd String' && !(gap >= -9 || C.pro.exp > 0 || C.pro.round)) C.pro.depth = 'Practice Squad';
    // off-character calls driven by the press room: benched for a week after calling the coach out; the start handed back to a loyal vet
    if (C.pro.benchedWk > 0 && C.pro.depth === 'Starter') C.pro.depth = 'Backup';
    else if (C.pro.coachNod && C.pro.depth === 'Backup' && gap > -4) { C.pro.depth = 'Starter'; C.pro.coachNod = 0; }
    C.pro.gap = gap;
    if (!quiet && old !== C.pro.depth) CAREER.release(C.pro.depth === 'Starter' ? `${C.player.first} ${C.player.last} named the ${this.team(C).name}' starting ${C.player.pos}` : `${this.team(C).name} shuffle depth chart at ${C.player.pos}`, `${C.player.last} is listed as ${C.pro.depth.toLowerCase()} on this week's depth chart.`, null, 'team');
    return gap;
  },
  camp() {
    const C = this.C, T = this.team(C);
    if (!C.season || C.season.year !== C.pro.year || C.season.kind !== 'nfl') this.newSeason(C);
    this.depthEval(C, true);
    if (!C.season.btStarted && C.player.pos !== 'K') { // camp battle: a real veteran, or the guy they just drafted
      C.season.btStarted = true;
      const gap = C.pro.gap, real = (typeof ROSTERS !== 'undefined') && NFL_ROSTER[C.pro.team] && NFL_ROSTER[C.pro.team][ROSTERS.POS_GROUP[C.player.pos]];
      const vet = real && (Array.isArray(real[0]) ? real[0] : real), mine = vet && vet[0] === C.player.first + ' ' + C.player.last;
      const pick = C.pro.exp > 0 && C.pro.depth === 'Starter' && U.chance(0.18);
      if (pick) BATTLE.start(C, { tag: 'Round 1 pick', ovr: CAREER.ovr(C) + U.randi(-4, 1), pts: 15, weeks: 4 });
      else if (Math.abs(gap) <= 6) BATTLE.start(C, Object.assign({ tag: 'Veteran', ovr: Math.round(this.incumbent(C)), pts: U.clamp(gap * 6, -40, 40), weeks: 4 }, vet && !mine ? { rival: vet[0] } : {}));
      this.depthEval(C, true);
    }
    const cut = C.pro.depth === 'Practice Squad';
    if (!C.story.seen['camp' + C.pro.year]) {
      C.story.seen['camp' + C.pro.year] = 1;
      if (C.pro.exp === 0 && C.pro.round && C.pro.round <= 2) C.story.queue.push({ pool: 'n_premiere', X: {} });
      C.story.queue.push({ pool: 'n_madden', X: { o: CAREER.ovr(C) } });
      if (U.chance(0.18)) C.story.queue.push({ pool: 'n_hardknocks', X: {} });
    }
    UI.render(`<div class="page post"><div class="kicker">${C.pro.year} TRAINING CAMP · ${T.city.toUpperCase()} ${T.name.toUpperCase()}</div><h2>${cut ? 'ROSTER CUTDOWN: PRACTICE SQUAD' : 'CUTDOWN DAY: YOU MADE THE 53'}</h2>
      <div class="grid2">${BATTLE.card(C)}<div class="card"><h4>DEPTH CHART · ${C.player.pos}</h4><p><b>${C.pro.depth === 'Practice Squad' ? '' : DEPTH.label(C, C.pro.rank || 1) + ' · '}${C.pro.depth}</b> · grade gap ${C.pro.gap >= 0 ? '+' : ''}${C.pro.gap}</p><p class="dim">${cut ? 'You were waived at cutdown and signed to the practice squad. You practice every day and can be promoted to the active roster when your grade passes the backup bar.' : 'Rosters were cut to 53. Starters are set by OVR, coach trust and team chemistry.'}</p>${CAREER.meters()}</div>
      <div class="card"><h4>${C.pro.year} SCHEDULE</h4><div class="sched">${C.season.schedule.slice(0, 18).map((g) => `<div class="sg"><span>${g.label}</span><b>${g.o ? (g.home ? 'vs ' : '@ ') + this.tname(g.o) : 'BYE'}</b><span>${g.prime || ''}</span></div>`).join('')}</div></div></div>
      <div class="row end"><button class="btn big" id="sgo">START THE SEASON</button></div></div>`);
    document.getElementById('sgo').onclick = () => { C.phase = 'nfl-season'; SAVE.autosave(C); this.tab = 'home'; this.hub('home'); };
    CAREER.showStory(() => { });
  },

  // ================= SCHEDULE (NFL formula) =================
  buildGames(C, year) {
    const place = C.nfl.place, D = NFL_DIVS;
    const div = (c, d) => NFL_TEAMS.filter((t) => t.conf === c && t.div === D[d]).map((t) => t.abbr).sort((a, b) => place[a] - place[b]);
    const G = [], add = (h, a) => G.push({ h, a });
    for (const c of ['AFC', 'NFC']) for (let d = 0; d < 4; d++) { const T = div(c, d); for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) { add(T[i], T[j]); add(T[j], T[i]); } }
    const intra = [[[0, 1], [2, 3]], [[0, 2], [1, 3]], [[0, 3], [1, 2]]][year % 3];
    for (const c of ['AFC', 'NFC']) for (const [a, b] of intra) { const A = div(c, a), B = div(c, b); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) ((i + j + year) % 2 ? add(A[i], B[j]) : add(B[j], A[i])); }
    for (let d = 0; d < 4; d++) { const A = div('AFC', d), B = div('NFC', (d + year) % 4); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) ((i + j + year + 1) % 2 ? add(A[i], B[j]) : add(B[j], A[i])); }
    for (const c of ['AFC', 'NFC']) { const paired = new Set(intra.map((p) => p.join())); for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) { if (paired.has(a + ',' + b)) continue; const A = div(c, a), B = div(c, b); for (let p = 0; p < 4; p++) ((p + year + a) % 2 ? add(A[p], B[p]) : add(B[p], A[p])); } }
    for (let d = 0; d < 4; d++) { const A = div('AFC', d), B = div('NFC', (d + year + 2) % 4); for (let p = 0; p < 4; p++) (year % 2 ? add(B[p], A[p]) : add(A[p], B[p])); }
    return G;
  },
  assignWeeks(G) {
    const teams = NFL_TEAMS.map((t) => t.abbr), sh = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = U.randi(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    for (let att = 0; att < 300; att++) {
      const byeN = [2, 2, 4, 4, 4, 4, 4, 4, 2, 2], byes = {}, order = sh(teams.slice()); let k = 0;
      for (let w = 0; w < 10; w++) for (let i = 0; i < byeN[w]; i++) byes[order[k++]] = w + 4; // byes in weeks 5–14
      let rem = G.slice(); const W = []; let ok = true;
      for (let w = 0; w < 18 && ok; w++) {
        const play = teams.filter((t) => byes[t] !== w); let found = null;
        for (let tr = 0; tr < 300 && !found; tr++) {
          const pool = sh(rem.filter((g) => byes[g.h] !== w && byes[g.a] !== w)), left = new Set(play), sel = []; let fail = false;
          while (left.size) {
            let best = null, bc = 1e9;
            for (const t of left) { let c = 0; for (const g of pool) if ((g.h === t || g.a === t) && left.has(g.h) && left.has(g.a)) c++; if (c < bc) { bc = c; best = t; } }
            if (!bc) { fail = true; break; }
            const opts = pool.filter((g) => (g.h === best || g.a === best) && left.has(g.h) && left.has(g.a)), g = U.pick(opts);
            sel.push(g); left.delete(g.h); left.delete(g.a);
          }
          if (!fail) found = sel;
        }
        if (!found) { ok = false; break; }
        W.push(found); rem = rem.filter((g) => !found.includes(g));
      }
      if (ok && !rem.length) return { W, byes };
    }
    return null;
  },
  newSeason(C) {
    const y = C.pro.year, L = C.nfl.teams;
    for (const t of NFL_TEAMS) { const T = L[t.abbr]; T.r = U.clamp(Math.round(T.r * 0.65 + 80 * 0.35 + U.rand(-4, 4)), 68, 92); Object.assign(T, { w: 0, l: 0, pf: 0, pa: 0, dw: 0, dl: 0, cw: 0, cl: 0 }); }
    let A = null; for (let i = 0; i < 5 && !A; i++) A = this.assignWeeks(this.buildGames(C, y));
    let W = A.W;
    // traditional Thanksgiving hosts: put a week where Detroit (and ideally Dallas) are home on Week 12
    const homeIn = (w, a) => W[w].some((g) => g.h === a);
    let tw = [11, 4, 5, 6, 7, 8, 9, 10, 12, 13].find((w) => homeIn(w, 'DET') && homeIn(w, 'DAL')); if (tw == null) tw = [11, 4, 5, 6, 7, 8, 9, 10, 12, 13].find((w) => homeIn(w, 'DET'));
    if (tw != null && tw !== 11) [W[11], W[tw]] = [W[tw], W[11]];
    const weeks = W.map((games, w) => {
      const byR = games.slice().sort((a, b) => (L[b.h].r + L[b.a].r) - (L[a.h].r + L[a.a].r));
      const out = games.map((g) => ({ h: g.h, a: g.a, hs: null, as: null, prime: null }));
      const tag = (g, t) => { const o = out.find((x) => x.h === g.h && x.a === g.a); if (o && !o.prime) o.prime = t; };
      if (w === 11) for (const g of games) if (NFL_THANKSGIVING_HOSTS.includes(g.h)) tag(g, 'Thanksgiving');
      if (w > 0 && byR[2]) tag(byR[2], 'Thursday Night'); if (w === 0 && byR[0]) tag(byR[0], 'Season Kickoff · Thursday');
      if (byR[0]) tag(byR[0], 'Sunday Night'); if (byR[1]) tag(byR[1], 'Monday Night');
      if (w >= 3 && w <= 9 && U.chance(0.45)) tag(U.pick(games), 'International Series');
      return out;
    });
    const me = C.pro.team;
    const sched = weeks.map((games, w) => {
      const g = games.find((x) => x.h === me || x.a === me);
      if (!g) return { week: w + 1, o: null, label: 'Week ' + (w + 1), t: 'bye', res: null };
      const o = g.h === me ? g.a : g.h, sameDiv = NFL_BY[o].conf === NFL_BY[me].conf && NFL_BY[o].div === NFL_BY[me].div;
      return { week: w + 1, o, home: g.h === me && g.prime !== 'International Series', neutral: g.prime === 'International Series', label: 'Week ' + (w + 1), t: 'reg', prime: g.prime, div: sameDiv, conf: NFL_BY[o].conf === NFL_BY[me].conf, res: null };
    });
    C.nfl.weeks = weeks;
    C.season = { kind: 'nfl', year: y, gi: 0, schedule: sched, w: 0, l: 0, over: false, grades: [], gradeAvg: 0, gp: 0, gs: 0, po: null, champion: false };
    C.stats = { season: {}, games: [] }; C.week = {};
  },

  // ================= MATCH CONTEXT =================
  gameCtx(C, gi) {
    const g = C.season.schedule[gi], me = this.team(C), O = NFL_BY[g.o], L = C.nfl.teams;
    let role = C.pro.depth === 'Starter' ? 'starter' : 'backup';
    if (C.pro.injury > 0 || C.pro.depth === 'Practice Squad') role = 'out';
    const homeT = g.home ? me : O;
    const night = !!(g.prime && /Night|Thursday/.test(g.prime));
    const weather = homeT.roof && !g.neutral ? { type: 'clear', temp: 72, night, indoor: true } : Object.assign(WEATHER.pick('nfl', g.week || 18, homeT.abbr), night ? { night: true } : { night: false });
    return { us: { abbr: me.abbr, name: me.city, mascot: me.name, c1: me.c1, c2: me.c2, r: L[me.abbr].r }, them: { abbr: O.abbr, name: O.city, mascot: O.name, c1: O.c1, c2: O.c2, r: L[O.abbr].r },
      home: g.neutral ? true : g.home, label: g.label + (g.prime ? ' · ' + g.prime : '') + (g.div ? ' · Division' : ''), po: g.t === 'po', rival: !!g.div, homeP: g.neutral ? 1 : 3, level: 'nfl', qlen: 900, kickFrom: 35, tb: 35, role, weather };
  },

  // ================= HUB =================
  hub(tab) {
    if (typeof LEAGUE !== 'undefined' && this.C && !LEAGUE.ready(this.C)) LEAGUE.load(this.C).catch(() => { });
    const C = this.C; this.tab = tab || this.tab || 'home';
    if (C.phase !== 'nfl-season') return this.route();
    if (!C.season.styleSet && C.season.gi === 0 && !C.currentMatch) return CAREER.seasonStyle(C, () => this.hub(tab));
    const P = C.player, T = this.team(C), ovr = CAREER.ovr(C), s = C.season;
    const tabs = [['home', 'HOME'], ['player', 'MY PLAYER'], ['team', 'STANDINGS'], ['plan', 'PLAN'], ['sched', 'SCHEDULE'], ['stats', 'STATS'], ['mates', 'TEAM STATS'], ['league', 'LEAGUE STATS'], ['races', 'AWARD RACES'], ['money', 'MONEY'], ['staff', 'YOUR TEAM'], ['shop', 'SHOP'], ['legacy', 'LEGACY'], ['save', 'SETTINGS']];
    UI.render(`<div class="hub">
      <header class="hub-head" style="--tc:${T.c1};--tc2:${T.c2}">
        <div class="pc-port">${APPEAR.portrait(P.ap != null ? P.ap : (P.ap = APPEAR.seedFor(P.first, P.last)), { c1: T.c1, c2: T.c2, num: P.num, w: P.weight, size: 92 })}</div>
        <div class="pc-main"><div class="pc-name"><span class="hub-logo">${BRANDING.logo(Object.assign({ lg: 'nfl' }, T), 40)}</span>${U.esc(P.first)} <b>${U.esc(P.last)}</b></div>
          <div class="pc-sub">${P.pos} · ${CAREER.arch(C).name} · Age ${C.pro.age} · ${C.pro.exp ? 'Year ' + (C.pro.exp + 1) : 'Rookie'} · ${T.city} ${T.name} · ${T.conf} ${T.div} · ${s.year} season</div></div>
        <div class="pc-stats"><div><small>OVR</small><b>${ovr}</b></div><div><small>DEPTH</small><b>${C.pro.depth === 'Practice Squad' ? 'PS' : DEPTH.label(C, C.pro.rank || (C.pro.depth === 'Starter' ? 1 : 2))}</b></div><div><small>TRUST</small><b>${Math.round(C.life.coachTrust)}</b></div><div><small>RECORD</small><b>${s.w}-${s.l}</b></div><div><small>CASH</small><b>${this.money(C.pro.cash)}</b></div></div>
      </header>
      <nav class="tabs">${tabs.map(([k, n]) => `<button class="${this.tab === k ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('')}</nav>
      <main id="hubBody">${(this['tab_' + this.tab] || CAREER['tab_' + this.tab]).call(this['tab_' + this.tab] ? this : CAREER)}</main></div>`);
    UI.app().onclick = (e) => this.click(e);
    CAREER.showStory(() => { });
  },
  click(e) {
    const b = e.target.closest('button,[data-act],th[data-ls]'); if (!b) return; const C = this.C, d = b.dataset;
    if (d.ls) return LSTATS.click(b);
    if (d.tab) return this.hub(d.tab);
    if ((d.act === 'nplay' || d.act === 'nsim') && BATTLE.pending(C)) return BATTLE.compete(C, () => d.act === 'nplay' ? this.play(false) : this.sim());
    if (d.act === 'nplay') return this.play(false);
    if (d.act === 'nresume') return this.play(true);
    if (d.act === 'nsim') return this.sim();
    if (d.act === 'nbye' && BATTLE.pending(C)) return BATTLE.compete(C, () => this.bye());
    if (d.act === 'nbye') return this.bye();
    if (d.trade) return TRADE.click(C, d.trade);
    if (d.buy) return this.buy(d.buy);
    if (d.plan) { const [k, dv] = d.plan.split(':'); const tot = Object.values(C.plan).reduce((a, b2) => a + b2, 0); const nv = C.plan[k] + +dv; if (nv >= 0 && (dv < 0 || tot < 30)) C.plan[k] = nv; SAVE.autosave(C); return this.hub('plan'); }
    return CAREER.hubClick(e);
  },
  tab_home() {
    const C = this.C, s = C.season, T = this.team(C), g = s.schedule[s.gi];
    let main;
    if (!g) main = `<div class="card hero"><div class="kicker">SEASON COMPLETE</div><h3>${s.champion ? 'SUPER BOWL CHAMPIONS' : 'Season over'}</h3></div>`;
    else if (g.t === 'bye') main = `<div class="card hero"><div class="kicker">${g.label}</div><h3>BYE WEEK</h3><p class="dim">No game this week. Rest, train, or handle business — your weekly plan still applies.</p><div class="row"><button class="btn big" data-act="nbye">ADVANCE THROUGH THE BYE</button>${C.week.drill ? '' : '<button class="btn ghost" data-act="drill">Extra reps (drill)</button>'}</div></div>`;
    else {
      const O = NFL_BY[g.o], inProg = C.currentMatch && C.currentMatch.gi === s.gi && C.currentMatch.level === 'nfl', ctx = this.gameCtx(C, s.gi);
      const roleTxt = { starter: 'You start this game', backup: 'Backup: rotation snaps and garbage time', out: C.pro.injury ? `Injured: out (${C.pro.injury} week${C.pro.injury === 1 ? '' : 's'})` : 'Practice squad: not on the game-day roster' }[ctx.role];
      const R = (a) => { const t = C.nfl.teams[a]; return a === C.pro.team ? s.w + '-' + s.l : t.w + '-' + t.l; };
      main = `<div class="card hero matchup"><div class="kicker">${U.esc(ctx.label)}${g.neutral ? ' · neutral site' : ''}</div>
        <div class="mu"><div class="mu-t" style="--tc:${T.c1}"><b>${T.abbr}</b><span>${T.city} ${T.name} · ${R(T.abbr)}</span></div><div class="mu-vs">${g.home ? 'VS' : '@'}</div><div class="mu-t" style="--tc:${O.c1}"><b>${O.abbr}</b><span>${O.city} ${O.name} · ${R(O.abbr)}</span></div></div>
        <p class="dim">${roleTxt} · Team ratings ${C.nfl.teams[T.abbr].r} vs ${C.nfl.teams[O.abbr].r} · ${WEATHER.label(ctx.weather)}</p>
        <div class="row">${inProg ? `<button class="btn big" data-act="nresume">RESUME GAME<small>${C.currentMatch.score.us}-${C.currentMatch.score.them}</small></button>` : (g.play === false ? `<button class="btn big" data-act="nsim">SIM WEEK<small>Not one of your 5</small></button><button class="btn ghost" data-act="nplay">Play anyway</button>` : `<button class="btn big" data-act="nplay">PLAY GAME</button><button class="btn ghost" data-act="nsim">Sim game</button>`)}<button class="btn ghost" data-tab="plan">Weekly plan</button>${C.week.drill ? '' : '<button class="btn ghost" data-act="drill">Extra reps (drill)</button>'}</div></div>`;
    }
    const div = this.divStandings(C, T.conf, T.div);
    return `<div class="grid2">${main}${BATTLE.card(C)}${ROSTERS.card(C)}
      <div class="card"><h4>${T.conf} ${T.div.toUpperCase()}</h4><div class="rtable">${div.map((r, i) => `<div class="rr st ${r.a === T.abbr ? 'me' : ''}"><span><i style="background:${NFL_BY[r.a].c1}"></i><b>${i + 1}. ${NFL_BY[r.a].city} ${NFL_BY[r.a].name}</b></span><span>${r.w}-${r.l}</span><span>${r.pf}-${r.pa}</span></div>`).join('')}</div></div>
      ${typeof TRADE !== 'undefined' ? TRADE.card(C) : ''}<div class="card"><h4>STATUS</h4><p>Depth: <b>${C.pro.depth}</b> (gap ${C.pro.gap >= 0 ? '+' : ''}${C.pro.gap})${C.pro.injury ? ' · <b class="dn">Injured ' + C.pro.injury + ' wk</b>' : ''}<br>Active boosts: ${(C.pro.boosts || []).map((b) => b.name + ' (' + b.games + ')').join(', ') || 'none'}</p>${CAREER.meters()}</div>
      <div class="card newsfeed"><h4>NEWS & PRESS</h4><div class="news">${CAREER.newsHTML(8)}</div></div></div>`;
  },
  rec(C, a) { if (a === C.pro.team) { const s = C.season, t = C.nfl.teams[a]; return { a, w: s.w, l: s.l, pf: t.pf, pa: t.pa, dw: t.dw, dl: t.dl, cw: t.cw, cl: t.cl, r: t.r }; } const t = C.nfl.teams[a]; return Object.assign({ a }, t); },
  sortRecs(list) { return list.sort((x, y) => (y.w - y.l) - (x.w - x.l) || (y.dw - y.dl) - (x.dw - x.dl) || (y.cw - y.cl) - (x.cw - x.cl) || (y.pf - y.pa) - (x.pf - x.pa) || y.r - x.r); },
  divStandings(C, conf, div) { return this.sortRecs(NFL_TEAMS.filter((t) => t.conf === conf && t.div === div).map((t) => this.rec(C, t.abbr))); },
  tab_team() {
    const C = this.C;
    return `<div class="grid2">${['AFC', 'NFC'].map((cf) => `<div class="card"><h4>${cf}</h4>${NFL_DIVS.map((d) => `<p class="dim" style="margin:10px 0 4px">${cf} ${d}</p><div class="rtable">${this.divStandings(C, cf, d).map((r) => `<div class="rr st ${r.a === C.pro.team ? 'me' : ''}"><span><i style="background:${NFL_BY[r.a].c1}"></i><b>${NFL_BY[r.a].city} ${NFL_BY[r.a].name}</b></span><span>${r.w}-${r.l}</span><span>${r.pf - r.pa >= 0 ? '+' : ''}${r.pf - r.pa}</span></div>`).join('')}</div>`).join('')}</div>`).join('')}</div>`;
  },
  tab_plan() {
    const C = this.C, p = C.plan, tot = Object.values(p).reduce((a, b) => a + b, 0);
    const rows = [['train', 'Training', 'Skill points (≈0.4 per hr), costs energy'], ['film', 'Film Study', '+AWR next game. Skipping film costs coach trust'], ['rest', 'Recovery', 'Energy & stamina; lowers injury risk'], ['brand', 'Endorsements & Media', 'Brand → weekly endorsement income'], ['team', 'Team & Coaches', 'Chemistry + coach trust (depth chart)'], ['family', 'Family & Life', 'Energy and a steadier mind']];
    return `<div class="card"><h4>WEEKLY PLAN · ${tot}/30 HOURS</h4><p class="dim">Applied after each week. Carries over week to week.</p>
      ${rows.map(([k, n, d]) => `<div class="plan"><div><b>${n}</b><small>${d}</small></div><button class="btn sm ghost" data-plan="${k}:-1">−</button><b class="pv">${p[k]}</b><button class="btn sm ghost" data-plan="${k}:1">+</button></div>`).join('')}
      <div style="margin-top:14px">${CAREER.meters()}</div></div>`;
  },
  tab_sched() {
    const C = this.C, s = C.season;
    return `<div class="card"><h4>${s.year} ${this.team(C).name.toUpperCase()} SCHEDULE</h4><div class="sched">${s.schedule.map((g, i) => `<div class="sg ${i === s.gi && !s.over ? 'cur' : ''}"><span>${U.esc(g.label)}${g.prime ? ' · ' + g.prime : ''}</span><b>${g.o ? (g.neutral ? 'vs ' : g.home ? 'vs ' : '@ ') + this.tname(g.o) : 'BYE'}</b><span>${g.res ? `<em class="${g.res.w ? 'w' : 'l'}">${g.res.w ? 'W' : 'L'} ${g.res.us}-${g.res.them}</em>${g.res.grade != null ? ' · grade ' + g.res.grade : ' · DNP'}` : ''}</span></div>`).join('')}</div></div>`;
  },
  tab_stats() {
    const C = this.C, pos = C.player.pos;
    return `<div class="card"><h4>${C.season.year} SEASON</h4><p class="statline">${CAREER.statLine(pos, C.stats.season) || '—'}</p>
      <h4>NFL CAREER</h4><div class="sched">${C.pro.history.map((h) => `<div class="sg"><span>${h.year} · ${h.team} · age ${h.age}</span><b>${h.w}-${h.l}${h.note ? ' · ' + h.note : ''}</b><span>${CAREER.statLine(pos, h.st)}${h.gp != null ? ' · ' + h.gp + ' GP' : ''}</span></div>`).join('') || '<div class="dim">Rookie season in progress.</div>'}</div>
      <p class="statline">Career: ${CAREER.statLine(pos, C.pro.career) || '—'}</p>
      <h4>GAME LOG</h4><div class="sched">${C.stats.games.map((g) => `<div class="sg"><span>${U.esc(g.label)}</span><b>${g.opp} · ${g.w ? 'W' : 'L'} ${g.us}-${g.them}</b><span>${g.grade != null ? CAREER.statLine(pos, g.st) + ' · grade ' + g.grade : 'Did not play'}</span></div>`).join('') || '<div class="dim">—</div>'}</div></div>`;
  },
  tab_money() {
    const C = this.C, k = C.pro.contract, y = C.season.year, cap = NFLM.cap(y), mk = NFLM.marketAPY(C.player.pos, CAREER.ovr(C), C.pro.age, y);
    return `<div class="grid2"><div class="card"><h4>CURRENT CONTRACT · ${this.tname(k.team)}</h4><div class="dvg"><div><small>YEARS LEFT</small><b>${k.left}</b><span>of ${k.years}${k.option && !k.optionUsed ? ' + option' : ''}</span></div><div><small>AVG / YEAR</small><b>${this.money(k.apy)}</b><span>${(k.apy / cap * 100).toFixed(2)}% of cap</span></div><div><small>TOTAL</small><b>${this.money(k.total)}</b><span>${Math.round(k.guar * 100)}% guaranteed</span></div></div>
        <p>${k.rookie ? 'Rookie-scale deal. Extensions are allowed after your third season.' : k.tag ? 'Franchise tag (one year).' : 'Veteran contract.'}</p>
        <h4>MARKET VALUE</h4><p>Your agent's estimate for a new deal today: <b>${this.money(mk)}/yr</b> (OVR ${CAREER.ovr(C)}, age ${C.pro.age}).</p></div>
      <div class="card"><h4>MONEY</h4>${this.weeklyMoney()}<p>Cash on hand: <b>${this.money(C.pro.cash)}</b><br>Career earnings (gross): <b>${this.money(C.pro.earned)}</b><br>Endorsements this season: <b>${this.money(C.pro.endorse || 0)}</b></p>
        <p class="hint">${y} salary cap ${this.money(cap)}${NFLM.capProjected(y) ? ' (projected — the published 2026 cap is $301.2M; later years assume +5.5%/yr)' : ' (published)'}. Take-home is estimated at ~${Math.round(TAKE_HOME * 100)}% of gross after taxes and agent fees.</p>
        <div class="row"><button class="btn" data-tab="shop">Go to the Shop</button></div></div></div>`;
  },
  // weekly in / out during the season (18 checks): take-home pay and endorsements in; Your Team out
  weeklyMoney() {
    const C = this.C, pr = C.pro, k = pr.contract, sal = k && k.left > 0 ? (k.total - k.bonus) / k.years / 18 : 0, end = (pr.endorse || 0) / 18;
    const tw = STAFF.weekly(C, { salary: sal }), take = TAKE_HOME + STAFF.fx(C, 'take'), inn = sal * take + end;
    return `<div class="dvg"><div><small>WEEKLY IN</small><b>${this.money(inn)}</b><span>pay after tax ${this.money(sal * take)}${end ? ' + endorsements' : ''}</span></div><div><small>WEEKLY OUT</small><b>${this.money(tw.total)}</b><span>your team</span></div><div><small>NET / WEEK</small><b class="${inn - tw.total < 0 ? 'dn' : ''}">${this.money(inn - tw.total)}</b><span>in season</span></div></div>
      ${tw.items.length ? `<p class="dim">Your Team each week: ${tw.items.map((x) => U.esc(x.name) + ' ' + this.money(x.amt)).join(' · ')}</p>` : ''}`;
  },
  tab_staff() { return STAFF.tab(this.C); },
  tab_shop() {
    const C = this.C, own = C.pro.owned || {};
    const row = (it) => { const pr = CAREER.priceOf(C, it), owned = it.once && own[it.id], can = C.pro.cash >= pr && !owned; return `<div class="shop-i ${it.kind}"><div><b>${it.name}</b><small>${it.d}</small></div><span>${this.money(pr)}</span>${owned ? '<em class="offer">OWNED</em>' : `<button class="btn sm ${can ? 'gold' : 'ghost'}" data-buy="${it.id}" ${can ? '' : 'disabled'}>Buy</button>`}</div>`; };
    return `<div class="card"><h4>SHOP · CASH ${this.money(C.pro.cash)}</h4>
      <h4 class="shop-h">PERFORMANCE BOOSTS (temporary)</h4>${SHOP.filter((i) => i.kind === 'boost').map(row).join('')}
      <h4 class="shop-h">PERMANENT UPGRADES</h4>${SHOP.filter((i) => i.kind === 'perm').map(row).join('')}
      <h4 class="shop-h">LIFESTYLE</h4>${SHOP.filter((i) => i.kind === 'life').map(row).join('')}
      <p class="hint">Boosts stack on your ratings for the listed number of games you play. Permanent upgrades change how you train, recover and age.</p></div>`;
  },
  buy(id) {
    const C = this.C, it = SHOP.find((x) => x.id === id), pr = it && CAREER.priceOf(C, it); if (!it || C.pro.cash < pr || (it.once && C.pro.owned[it.id])) return;
    C.pro.cash -= pr; CAREER.bought(C, it); if (it.once) C.pro.owned[it.id] = true;
    if (it.kind === 'boost') C.pro.boosts.push({ id: it.id, name: it.name, fx: it.fx, games: it.games, inj: it.inj || 1 });
    if (it.kind === 'perm') { C.pro.perks[it.id] = true; if (it.id === 'chef') C.player.ratings.STA = Math.min(99, C.player.ratings.STA + 2); if (it.id === 'found') C.life.brand += 6; }
    if (it.brand) C.life.brand += it.brand; if (it.energy) C.life.energy += it.energy;
    CAREER.clampLife(); CAREER.news('<b>SHOP:</b> bought ' + it.name + ' (' + this.money(pr) + ')'); UI.toast('Purchased: ' + it.name); SAVE.autosave(C); this.hub('shop');
  },
  tab_legacy() {
    const C = this.C, h = this.hofScore(C);
    return `<div class="grid2"><div class="card"><h4>HONORS</h4><div class="dvg"><div><small>PRO BOWLS</small><b>${C.pro.probowls}</b></div><div><small>ALL-PRO</small><b>${C.pro.allpro1}</b><span>+${C.pro.allpro2} 2nd team</span></div><div><small>RINGS</small><b>${C.pro.rings}</b><span>${C.pro.mvps} MVP</span></div></div>
        <div class="news">${C.pro.awards.map((a) => `<div>🏆 ${U.esc(a)}</div>`).join('') || '<div class="dim">None yet.</div>'}</div></div>
      <div class="card"><h4>HALL OF FAME METER</h4><div class="meter"><span>Legacy</span><div class="bar"><div style="width:${Math.min(100, h)}%"></div></div><b>${Math.round(h)}</b></div><p class="dim">${h >= 80 ? 'First-ballot Hall of Fame pace.' : h >= 55 ? 'On a Hall of Fame track.' : h >= 30 ? 'Building a strong career.' : 'Just getting started.'} Players become eligible for Canton five years after retiring.</p>
        <h4>BEFORE THE NFL</h4><p class="dim">${COLLEGE_BY[(C.col || {}).abbr] ? NFL.colName(C) + ' · ' + CAREER.statLine(C.player.pos, C.colStats || {}) : ''}<br>${(C.colAwards || []).slice(0, 6).map(U.esc).join(' · ')}</p></div></div>`;
  },
  hofScore(C) { const p = C.pro; return p.allpro1 * 9 + p.allpro2 * 4 + p.probowls * 3.5 + p.mvps * 15 + p.rings * 5 + p.seasons * 1.2 + p.awards.filter((a) => /Player of the Year/.test(a)).length * 8; },

  // ================= WEEKLY LOOP =================
  play(resume) {
    const C = this.C; const go = () => MATCH.start(C, C.season.gi, resume, (M) => this.postGame(M));
    if (C.story.queue.length) CAREER.showStory(go); else go();
  },
  sim() { const C = this.C; const go = () => { const M = MATCH.simWhole(C, C.season.gi); M.stats = CAREER.paceStats(C, M.stats); M.simmed = true; C.currentMatch = null; this.postGame(M); }; if (C.story.queue.length) CAREER.showStory(go); else go(); },
  bye() {
    const C = this.C, s = C.season, g = s.schedule[s.gi];
    g.res = { bye: true }; this.simWeek(C, g.week - 1, null);
    const wk = this.processWeek(null, true); s.gi++;
    STORY.queue(C, 'nfl', 1); C.week = { filmBoost: C.week.filmBoost }; SAVE.autosave(C);
    UI.toast('Bye week: rested up'); this.hub('home');
  },
  scoreLine(ra, rb, home) {
    const pa = U.sig((ra - rb + (home ? 1.6 : 0)) / 5.5), aw = U.chance(pa);
    let a = Math.max(0, Math.round(21 + (ra - rb) * 0.35 + U.gauss() * 8)), b = Math.max(0, Math.round(21 + (rb - ra) * 0.35 + U.gauss() * 8));
    if (aw && a <= b) a = b + U.pick([1, 3, 3, 4, 7, 7, 10, 14]); if (!aw && b <= a) b = a + U.pick([1, 3, 3, 4, 7, 7, 10, 14]);
    return [a, b];
  },
  bookGame(C, h, a, hs, as) {
    const L = C.nfl.teams, H = L[h], A = L[a], sameDiv = NFL_BY[h].conf === NFL_BY[a].conf && NFL_BY[h].div === NFL_BY[a].div, sameConf = NFL_BY[h].conf === NFL_BY[a].conf;
    H.pf += hs; H.pa += as; A.pf += as; A.pa += hs;
    const W = hs > as ? H : A, Lo = hs > as ? A : H; W.w++; Lo.l++;
    if (sameDiv) { W.dw++; Lo.dl++; } if (sameConf) { W.cw++; Lo.cl++; }
  },
  simWeek(C, w, mine) {
    for (const g of C.nfl.weeks[w]) {
      if (g.hs != null) continue;
      if (mine && (g.h === C.pro.team || g.a === C.pro.team)) { g.hs = mine.h; g.as = mine.a; this.bookGame(C, g.h, g.a, g.hs, g.as); continue; }
      // every other game is simulated play by play into the shared league database (falls back to a score line if it is not loaded yet)
      const r = typeof LEAGUE !== 'undefined' && LEAGUE.ready(C) ? LEAGUE.sim('N' + g.h, 'N' + g.a) : null;
      const [hs, as] = r || this.scoreLine(C.nfl.teams[g.h].r, C.nfl.teams[g.a].r, true); g.hs = hs; g.as = as; this.bookGame(C, g.h, g.a, hs, as);
    }
    if (typeof LEAGUE !== 'undefined') LEAGUE.week(C);
  },
  processWeek(grade, bye) {
    const C = this.C, p = C.plan, L = C.life, lines = [], pr = C.pro;
    const sp = Math.round(p.train * 0.28 + p.film * 0.08) + (pr.perks.gym ? 1 : 0) + (pr.perks.analytics ? 1 : 0); C.player.sp += sp;
    if (pr.perks.jet) L.energy += 5;
    L.energy += -p.train * 1.1 - 9 + p.rest * 3.5 + p.family * 2.5 + (bye ? 14 : 8);
    L.brand += Math.max(p.brand * 0.6 - 1.4, STAFF.fx(C, 'brandFloor') ? -1 : -99); pr.chem = U.clamp((pr.chem || 50) + (p.team - 3) * 1.1, 0, 100);
    L.coachTrust += p.team * 0.22 + (grade != null ? (grade - 66) / 6 : 0.6);
    C.week.filmBoost = Math.round(p.film * 0.8);
    if (p.film === 0) { L.coachTrust -= 6; lines.push('<b>Film:</b> you skipped the film room all week. Your position coach noticed. Coach Trust −6'); } else if (p.film <= 2) { L.coachTrust -= 2; lines.push('Your coaches want more film hours from you. Coach Trust −2'); }
    // pay: game checks across the 18-week regular season + endorsements
    const take = TAKE_HOME + STAFF.fx(C, 'take'), H = STAFF.hired(C), agentFee = H.agent ? 0.03 : 0;
    const k = pr.contract; if (k && k.left > 0 && !C.season.po) { const pay = (k.total - k.bonus) / k.years / 18; pr.cash += pay * (take - agentFee); pr.earned += pay; }
    const endorse = (L.brand >= 30 ? Math.pow(L.brand - 25, 1.6) * 0.0004 * (1 + pr.probowls * 0.1) : 0) * (1 + STAFF.fx(C, 'endorse'));
    if (endorse) { pr.cash += endorse * (take - (H.marketing ? 0.1 : 0)); pr.endorse = (pr.endorse || 0) + endorse; pr.earned += endorse; }
    STAFF.week(C);
    if (L.energy < 35) lines.push('You are running on fumes. Add recovery hours.');
    CAREER.clampLife(); for (const l of lines) CAREER.news(l);
    return { lines, sp, endorse };
  },
  postGame(M) {
    const C = this.C, s = C.season, g = s.schedule[s.gi], me = this.team(C), pos = C.player.pos, pr = C.pro;
    const win = M.score.us > M.score.them;
    const played = M.role !== 'out' && (M.grades.length > 0 || Object.keys(M.stats).length > 0 || M.role === 'starter');
    let grade = null;
    if (played) {
      const avg = M.grades.length ? M.grades.reduce((a, b) => a + b, 0) / M.grades.length : null, sg = CAREER.statGrade(pos, M.stats);
      grade = avg != null ? 0.62 * avg + 0.38 * sg : sg; if (M.role !== 'starter' && !M.grades.length) grade = 0.5 * sg + 0.5 * 62;
      grade = U.clamp(Math.round(grade + (win ? 3 : -2) + (g.t === 'po' && win ? 2 : 0)), 0, 100);
      s.grades.push(grade); s.gradeAvg = s.grades.reduce((a, b) => a + b, 0) / s.grades.length; s.gp++; if (M.role === 'starter') s.gs++;
      for (const k in M.stats) { if (/Lng$|fgLong/.test(k)) C.stats.season[k] = Math.max(C.stats.season[k] || 0, M.stats[k]); else C.stats.season[k] = (C.stats.season[k] || 0) + M.stats[k]; }
      // boosts tick down, injuries roll
      pr.boosts = pr.boosts.map((b) => Object.assign(b, { games: b.games - 1 })).filter((b) => b.games > 0);
      const injMul = pr.boosts.reduce((a, b) => a * (b.inj || 1), 1) * (pr.perks.cryo ? 0.8 : 1);
      if (U.chance((0.035 + (C.life.energy < 40 ? 0.03 : 0) + Math.max(0, pr.age - 29) * 0.004) * injMul)) {
        const wk = U.pick([1, 1, 1, 2, 2, 3, 4, 6]); pr.injury = wk;
        CAREER.release(`${C.player.last} injured; expected to miss ${wk} week${wk === 1 ? '' : 's'}`, `The ${me.name}' ${pos} was hurt during the game against the ${NFL_BY[g.o].name}.`, null, 'team');
      }
    } else if (pr.injury > 0) pr.injury = Math.max(0, pr.injury - (pr.perks.pool ? 2 : 1));
    TEAMSTATS.game(C, M);
    if (win) s.w++; else s.l++;
    g.res = { w: win, us: M.score.us, them: M.score.them, grade };
    C.stats.games.push({ label: g.label, opp: g.o, w: win, us: M.score.us, them: M.score.them, st: M.stats, grade, sim: !!M.simmed });
    const sp = played ? Math.round(grade / 26) + (win && grade >= 75 ? 1 : 0) : 0; C.player.sp += sp;
    const oldDepth = pr.depth;
    let note = '';
    if (typeof LEAGUE !== 'undefined') { LEAGUE.recordUser(C, M, g.o, !!(g.home || g.neutral), g.t === 'po'); if (g.t !== 'reg') LEAGUE.week(C); }
    if (g.t === 'reg') { const h = g.home || g.neutral ? me.abbr : g.o; const mine = g.home || g.neutral ? { h: M.score.us, a: M.score.them } : { h: M.score.them, a: M.score.us }; this.simWeek(C, g.week - 1, mine); }
    const wk = this.processWeek(grade, false);
    BATTLE.week(C, played ? grade : null, C.week.drill);
    this.depthEval(C);
    s.gi++;
    if (typeof TRADE !== 'undefined') { TRADE.week(C); PRESS.afterGame(C, M, grade, win, oldDepth); }
    if (g.t === 'po') note = this.afterPlayoffGame(C, g, win);
    else if (s.gi >= s.schedule.length && !s.po) note = this.toPlayoffs(C);
    if (!s.over) STORY.queue(C, 'nfl', U.chance(0.45) ? 2 : 1);
    C.week = { filmBoost: C.week.filmBoost }; C.currentMatch = null;
    if (s.over) this.finishSeason(C);
    SAVE.autosave(C);
    UI.render(`<div class="page post"><div class="kicker">${U.esc(g.label)}${g.prime ? ' · ' + g.prime : ''} · FINAL${M.ot ? ' / OT' : ''}</div>
      <div class="final"><div class="mu-t" style="--tc:${me.c1}"><b>${me.abbr}</b><span>${M.score.us}</span></div><div class="mu-vs">${win ? 'WIN' : 'LOSS'}</div><div class="mu-t" style="--tc:${M.oppCol[0]}"><b>${M.oppAbbr}</b><span>${M.score.them}</span></div></div>
      <div class="grid2"><div class="card"><h4>YOUR GAME</h4><p class="statline">${played ? CAREER.statLine(pos, M.stats) || 'No stats' : 'Did not play (' + (pr.injury ? 'injured' : pr.depth === 'Practice Squad' ? 'practice squad' : 'backup') + ')'}</p>
        ${played ? `<div class="grade-big">${CAREER.letter(grade)}<small>GAME GRADE ${grade}${M.grades.length ? ' · ' + M.grades.length + ' snaps played' : ' · simulated'}</small></div>` : ''}</div>
        <div class="card"><h4>TEAM UPDATE</h4><p>Record ${s.w}-${s.l}<br>Depth: ${oldDepth} → <b>${pr.depth}</b><br>Skill points +${sp} (+${wk.sp} practice) · Endorsements ${this.money(wk.endorse || 0)}</p>${note ? `<p class="gold"><b>${note}</b></p>` : ''}<div class="news">${wk.lines.map((l) => `<div>${l}</div>`).join('')}</div></div></div>
      <div class="row end"><button class="btn big" id="cont">CONTINUE</button></div></div>`);
    CAREER.release(`${me.name} ${win ? 'beat' : 'fall to'} the ${NFL_BY[g.o].name} ${Math.max(M.score.us, M.score.them)}-${Math.min(M.score.us, M.score.them)}`,
      played ? `${C.player.first} ${C.player.last} (${pos}) finished with ${CAREER.statLine(pos, M.stats) || 'limited stats'}. The ${me.name} are ${s.w}-${s.l}.` : `${C.player.last} was inactive. The ${me.name} are ${s.w}-${s.l}.`, CUTSCENE.quote(grade, me.name + ' head coach'));
    const nx = !s.over && s.schedule[s.gi] && s.schedule[s.gi].o ? this.tname(s.schedule[s.gi].o) : null;
    document.getElementById('cont').onclick = () => { if (typeof PRESS !== 'undefined' && PRESS.pending(C)) return PRESS.show(C, () => document.getElementById('cont').click()); this.tab = 'home'; if (M.liveSnaps) CUTSCENE.coachMeeting(C, { grade, line: played ? CAREER.statLine(pos, M.stats) : '', next: nx }, () => this.route()); else this.route(); };
  },

  // ================= PLAYOFFS =================
  seeds(C, conf) {
    const winners = this.sortRecs(NFL_DIVS.map((d) => this.divStandings(C, conf, d)[0]));
    const rest = this.sortRecs(NFL_TEAMS.filter((t) => t.conf === conf && !winners.some((w) => w.a === t.abbr)).map((t) => this.rec(C, t.abbr))).slice(0, 3);
    return [...winners, ...rest].map((r) => r.a);
  },
  toPlayoffs(C) {
    const s = C.season;
    s.po = { AFC: this.seeds(C, 'AFC'), NFC: this.seeds(C, 'NFC'), round: 0, alive: null, champ: null, results: [] };
    s.po.alive = { AFC: s.po.AFC.slice(), NFC: s.po.NFC.slice() };
    const conf = this.team(C).conf, sd = s.po[conf].indexOf(C.pro.team) + 1;
    if (!sd) { this.simPlayoffs(C); s.over = true; return `Missed the playoffs. ${this.tname(s.po.champ)} won the Super Bowl.`; }
    CAREER.release(`${this.team(C).name} clinch the No. ${sd} seed in the ${conf}`, `The ${this.team(C).name} finished ${s.w}-${s.l}.`, null, 'team');
    return this.nextPlayoff(C, `PLAYOFFS! You are the ${conf}'s No. ${sd} seed.`);
  },
  ROUNDS: ['Wild Card Round', 'Divisional Round', 'Conference Championship', 'Super Bowl'],
  matchups(C, conf) {
    const po = C.season.po, seeds = po[conf], al = po.alive[conf].slice().sort((a, b) => seeds.indexOf(a) - seeds.indexOf(b));
    if (po.round === 0) return [[al[1], al[6]], [al[2], al[5]], [al[3], al[4]]];
    if (po.round === 1) return [[al[0], al[3]], [al[1], al[2]]];
    if (po.round === 2) return [[al[0], al[1]]];
    return [];
  },
  playRound(C, skipUser) {
    const po = C.season.po;
    if (po.round === 3) { const a = po.alive.AFC[0], n = po.alive.NFC[0]; if (skipUser !== true && (a === C.pro.team || n === C.pro.team)) return true; const [x, y] = this.scoreLine(C.nfl.teams[a].r, C.nfl.teams[n].r, false); po.champ = x > y ? a : n; po.results.push(`Super Bowl: ${a} ${x}, ${n} ${y}`); return false; }
    for (const cf of ['AFC', 'NFC']) for (const [h, a] of this.matchups(C, cf)) {
      if ((h === C.pro.team || a === C.pro.team) && skipUser !== true) continue;
      const [x, y] = this.scoreLine(C.nfl.teams[h].r, C.nfl.teams[a].r, true); const lo = x > y ? a : h; po.alive[cf] = po.alive[cf].filter((t) => t !== lo); po.results.push(`${this.ROUNDS[po.round]}: ${h} ${x}, ${a} ${y}`);
    }
    return false;
  },
  simPlayoffs(C) { const po = C.season.po; while (!po.champ) { this.playRound(C, true); if (po.round < 3) po.round++; } },
  nextPlayoff(C, msg) {
    const s = C.season, po = s.po, me = C.pro.team, conf = this.team(C).conf;
    if (po.round === 0 && po[conf][0] === me) { this.playRound(C); po.round = 1; msg += ' First-round bye!'; }
    let opp = null, home = false;
    if (po.round < 3) { const m = this.matchups(C, conf).find((p) => p.includes(me)); if (m) { opp = m[0] === me ? m[1] : m[0]; home = m[0] === me; } }
    else { opp = conf === 'AFC' ? po.alive.NFC[0] : po.alive.AFC[0]; }
    const label = po.round === 2 ? conf + ' Championship' : this.ROUNDS[po.round];
    s.schedule.push({ week: 18 + po.round + 1, o: opp, home: po.round === 3 ? false : home, neutral: po.round === 3, label, t: 'po', prime: po.round === 3 ? 'Super Bowl' : null, res: null });
    return msg;
  },
  afterPlayoffGame(C, g, win) {
    const s = C.season, po = s.po, conf = this.team(C).conf;
    if (po.round === 3) { po.champ = win ? C.pro.team : g.o; s.over = true; if (win) { s.champion = true; return 'SUPER BOWL CHAMPIONS!'; } return 'Lost the Super Bowl.'; }
    this.playRound(C);
    if (!win) { po.alive[conf] = po.alive[conf].filter((t) => t !== C.pro.team); po.round++; while (!po.champ) { this.playRound(C, true); if (!po.champ && po.round < 3) po.round++; } s.over = true; return `Eliminated in the ${g.label}. ${this.tname(po.champ)} won the Super Bowl.`; }
    po.alive[conf] = po.alive[conf].filter((t) => t !== g.o);
    po.round++;
    if (po.round === 3) { for (const cf of ['AFC', 'NFC']) if (cf !== conf) { /* other conference already resolved in playRound */ } }
    return this.nextPlayoff(C, po.round === 3 ? 'ON TO THE SUPER BOWL!' : 'Advancing to the ' + (po.round === 2 ? conf + ' Championship' : this.ROUNDS[po.round]) + '!');
  },

  // award score: 1.0 = a typical Player-of-the-Year season at the position, scaled to a 17-game season
  awardScore(C, st, gs) {
    const n = (k) => (st[k] || 0) * 17 / Math.max(gs, 9), pos = C.player.pos;
    let v;
    if (pos === 'QB') v = Math.max(n('passYds') / 4800, n('passTD') / 44) * 0.75 + Math.min(n('passYds') / 4800, n('passTD') / 44) * 0.25 + n('rushYds') / 6000 + n('rushTD') / 60 - n('int') / 120;
    else if (pos === 'HB') v = (n('rushYds') + n('recYds')) / 2100 + (n('rushTD') + n('recTD')) / 90;
    else if (pos === 'WR' || pos === 'TE') v = n('recYds') / 2000 + n('recTD') / 100 + n('rec') / 1500;
    else if (pos === 'DE') v = n('sacks') / 20 + n('tfl') / 150 + n('ff') / 30;
    else if (pos === 'LB') v = n('tackles') / 170 + n('sacks') / 40 + n('ints') / 15 + n('tfl') / 100;
    else if (pos === 'CB') v = n('ints') / 8 + n('pd') / 30;
    else if (pos === 'K') v = (n('fgMade') / Math.max(1, n('fgAtt'))) * 0.7;
    else v = 0;
    return { v: Math.max(0, v) };
  },
  // ================= SEASON END: NFL HONORS =================
  finishSeason(C) {
    const s = C.season, pr = C.pro, y = s.year, avg = s.gradeAvg, gs = s.gs, pos = C.player.pos, A = [], st = C.stats.season, defense = ['DE', 'LB', 'CB'].includes(pos);
    if (s.champion) { A.push(`Super Bowl champion (${y} season)`); pr.rings++; }
    if (gs >= 9) {
      // Stat-driven honors, benchmarked to real seasons (17 games): e.g. OPOY Barkley 2,005 rush yds (2024),
      // Jefferson 1,809 rec yds (2022), Kupp 1,947 (2021), Smith-Njigba WR (2025); DPOY Garrett 23 sacks (2025);
      // MVP Stafford 4,707 yds / 46 TD (2025); OROY McMillan WR (2025), rookie record 1,486 rec yds (Nacua 2023).
      const sc = this.awardScore(C, st, gs), rook = pr.exp === 0, g = (avg - 80) * 0.006, noise = () => U.rand(0.94, 1.06);
      // the major awards come from the league database's final award races (same numbers as the leaderboards)
      const LW = typeof LEAGUE !== 'undefined' && LEAGUE.ready(C) ? LEAGUE.finalize(C) : null;
      if (LW) for (const w of LW) if (w.me && ['mvp', 'opoy', 'dpoy', 'oroy', 'droy', 'cpoy'].includes(w.id)) { A.push(`${y} AP ${w.award.replace('NFL Most Valuable Player', 'Most Valuable Player')}`); if (w.id === 'mvp') pr.mvps++; }
      if (sc.v * noise() + g >= 0.62 || (sc.v >= 0.55 && C.life.brand >= 65)) { A.push(`${y} Pro Bowl`); pr.probowls++; }
      if (sc.v * noise() + g >= 0.86) { A.push(`${y} First-Team All-Pro`); pr.allpro1++; } else if (sc.v * noise() + g >= 0.74) { A.push(`${y} Second-Team All-Pro`); pr.allpro2++; }
      const mvp = LW ? false : pos === 'QB' ? sc.v + (s.w - 11) * 0.03 >= 1.0 * noise() : sc.v >= 1.3 && s.w >= 12 && U.chance(0.35);
      if (mvp) { A.push(`${y} AP Most Valuable Player`); pr.mvps++; }
      if (!LW && !defense && sc.v * noise() + g >= 0.97 && !(mvp && pos === 'QB' && U.chance(0.5))) A.push(`${y} AP Offensive Player of the Year`);
      if (!LW && defense && sc.v * noise() + g >= 0.97) A.push(`${y} AP Defensive Player of the Year`);
      // the rookie bar is lower: ~1,100 yds receiving/rushing or ~3,500 & 25 TD passing usually wins it
      if (!LW && rook && sc.v * noise() + g >= 0.6) A.push(`${y} AP ${defense ? 'Defensive' : 'Offensive'} Rookie of the Year`);
    }
    if (pr.perks.found && C.life.brand >= 55) { A.push(`${y} Walter Payton Man of the Year nominee (${this.team(C).name})`); if (U.chance(0.12)) A.push(`${y} Walter Payton NFL Man of the Year`); }
    pr.awards.push(...A); s.newAwards = A;
    for (const a of A) if (/All-Pro|Player of the Year|Most Valuable|Rookie of the Year|Man of the Year$|Super Bowl/.test(a)) CAREER.release(`${C.player.first} ${C.player.last}: ${a.replace(/^\d{4} /, '')}`, `${this.team(C).city}'s ${pos} finished the ${y} season with ${CAREER.statLine(pos, st)}.`, null, 'team');
    for (const k in st) pr.career[k] = /Lng$|fgLong/.test(k) ? Math.max(pr.career[k] || 0, st[k]) : (pr.career[k] || 0) + st[k];
    pr.history.push({ year: y, team: pr.team, age: pr.age, w: s.w, l: s.l, gp: s.gp, st, note: s.champion ? 'Super Bowl champs' : s.po && s.po[this.team(C).conf].includes(pr.team) ? 'Playoffs' : '' });
    pr.seasons++;
    // record finishing places for next year's same-place games and draft order
    for (const t of NFL_TEAMS) C.nfl.teams[t.abbr].pw = t.abbr === pr.team ? s.w : C.nfl.teams[t.abbr].w;
    this.places(C, 'pw');
    C.phase = 'nfl-offseason'; C.pro.off = null;
  },

  // ================= OFFSEASON =================
  offseason() {
    const C = this.C, pr = C.pro, s = C.season, P = C.player;
    if ((s.newAwards || []).length && !s.awShown) { s.awShown = true; const T0 = this.team(C); return AWARDS.show(s.newAwards, P.first + ' ' + P.last + ' · ' + T0.name, T0.c1, () => this.offseason()); }
    if (typeof TRADE !== 'undefined' && pr.tradeReq && ['pending', 'offseason'].includes(pr.tradeReq.status)) TRADE.offseason(C);
    if (typeof TRADE !== 'undefined' && pr.tradeReq && pr.tradeReq.status === 'offers') {   // settle the trade before anything else this offseason
      UI.render(`<div class="page post"><div class="kicker">OFFSEASON · TRADE REQUEST</div><h2>WHERE TO NEXT?</h2>${TRADE.card(C)}</div>`);
      UI.app().onclick = (e) => { const b2 = e.target.closest('[data-trade]'); if (!b2) return; const v = b2.dataset.trade; if (v === 'stay') { pr.tradeReq = { status: 'withdrawn', year: pr.year }; } else TRADE.exec(C, v); SAVE.autosave(C); this.offseason(); };
      return;
    }
    if (!pr.off) pr.off = this.develop(C);
    const O = pr.off, k = pr.contract, T = this.team(C);
    const ovr = CAREER.ovr(C);
    // contract situation for the next league year
    let action = '';
    if (O.released) action = `<p class="dn"><b>The ${T.name} released you.</b> You're a free agent.</p><button class="btn big gold" data-off="fa">ENTER FREE AGENCY</button>`;
    else if (k.left <= 0) {
      if (O.tag) action = `<p>The ${T.name} placed the <b>franchise tag</b> on you: one year, ${this.money(O.tag)} fully guaranteed.</p><button class="btn big" data-off="tag">SIGN THE TAG</button> <button class="btn ghost" data-off="ext">Negotiate a long-term deal instead</button>`;
      else action = `<p>Your contract is up. ${O.teamWants ? `The ${T.name} want you back.` : `The ${T.name} are moving on.`}</p>${O.teamWants ? '<button class="btn big" data-off="ext">NEGOTIATE WITH ' + T.name.toUpperCase() + '</button> ' : ''}<button class="btn ${O.teamWants ? 'ghost' : 'big gold'}" data-off="fa">TEST FREE AGENCY</button>`;
    } else if (k.rookie && pr.exp >= 2 && !O.extDone && ovr >= 78) action = `<p>You're extension-eligible. The ${T.name} opened talks on a long-term deal.</p><button class="btn big" data-off="ext">NEGOTIATE AN EXTENSION</button> <button class="btn ghost" data-off="next">Play out your deal</button>`;
    else action = `<button class="btn big" data-off="next">START ${s.year + 1} TRAINING CAMP</button>`;
    UI.render(`<div class="page post"><div class="kicker">${s.year} SEASON REVIEW · ${T.city.toUpperCase()} ${T.name.toUpperCase()}</div><h2>${s.champion ? 'SUPER BOWL CHAMPIONS' : 'FINAL RECORD ' + s.w + '-' + s.l}</h2>
      <div class="grid2"><div class="card"><h4>YOUR SEASON · AGE ${pr.age}</h4><p class="statline">${CAREER.statLine(P.pos, C.stats.season) || 'Did not record stats'}</p><p>Games ${s.gp} (${s.gs} starts) · avg grade ${s.grades.length ? s.gradeAvg.toFixed(0) : '—'}</p>
        <h4>NFL HONORS</h4><div class="news">${(s.newAwards || []).map((a) => `<div>🏆 ${U.esc(a)}</div>`).join('') || '<div class="dim">None this season.</div>'}</div>
        <h4>OFFSEASON DEVELOPMENT · NOW AGE ${pr.age + 1}</h4><div class="news">${O.lines.map((l) => `<div>${l}</div>`).join('')}</div><p>OVR ${O.before} → <b>${ovr}</b></p></div>
      <div class="card"><h4>CONTRACT · ${k.left > 0 ? k.left + ' year' + (k.left === 1 ? '' : 's') + ' left' : 'EXPIRED'}</h4><p>${this.money(k.apy)}/yr · market value ${this.money(NFLM.marketAPY(P.pos, ovr, pr.age + 1, s.year + 1))}/yr</p>${O.option ? `<p class="gold">The ${T.name} exercised your fifth-year option: ${this.money(O.option)} for ${s.year + 2}.</p>` : ''}
        <div class="choices">${action}</div>
        <h4>OR</h4><button class="btn ghost" data-off="retire">RETIRE FROM THE NFL</button></div></div></div>`);
    UI.app().onclick = (e) => { const b = e.target.closest('[data-off]'); if (!b) return; this.offAction(b.dataset.off); };
  },
  // aging, regression and progression; contract bookkeeping for the new league year
  develop(C) {
    const pr = C.pro, P = C.player, R = P.ratings, lines = [], before = CAREER.ovr(C), age = pr.age + 1, onset = DECLINE[P.pos] || 30;
    const slow = 1 - (pr.perks.chef ? 0.25 : 0) - (pr.perks.trainer ? 0.15 : 0);
    if (age >= onset) for (const k of PHYS) { if (k === 'STR' && age < onset + 3) continue; const d = Math.round((age - onset + 1) * U.rand(0.5, 1.3) * slow * (k === 'STA' ? 0.7 : 1) * ((k === 'SPD' || k === 'ACC') && pr.perks.speedlab ? 0.8 : 1)); if (d > 0) { R[k] = Math.max(35, R[k] - d); lines.push(`${ATTR_NAMES[k]} −${d} (age)`); } }
    if (P.pos === 'K' && age >= onset) { const d = Math.round((age - onset + 1) * U.rand(0.3, 0.9)); R.KPW = Math.max(40, R.KPW - d); if (d) lines.push('Kick Power −' + d); }
    if (age <= 27) { for (const k of POSITIONS[P.pos].key.slice().sort(() => Math.random() - 0.5).slice(0, 3)) { const d = U.randi(0, 2); if (d) { R[k] = Math.min(99, R[k] + d); lines.push(`${ATTR_NAMES[k]} +${d} (growth)`); } } }
    if (age <= 31) { R.AWR = Math.min(99, R.AWR + 1); lines.push('Awareness +1 (experience)'); }
    if (pr.perks.trainer) for (const k of POSITIONS[P.pos].key.slice(0, 2)) { R[k] = Math.min(99, R[k] + 1); lines.push(`${ATTR_NAMES[k]} +1 (trainer)`); }
    if (pr.perks.mind) R.AWR = Math.min(99, R.AWR + 1);
    if (pr.perks.analytics) R.AWR = Math.min(99, R.AWR + 1);
    P.sp += 6;
    // contract year ticks
    const k = pr.contract, ovr = CAREER.ovr(C), O = { lines, before };
    k.left--;
    if (k.rookie && k.option && !k.optionUsed && pr.exp + 1 === 4 && k.left === 0) { /* option decision happens after year 3 */ }
    if (k.rookie && k.option && !k.optionUsed && pr.exp + 1 === 3 && ovr >= 76) { const v = NFLM.marketAPY(P.pos, Math.max(ovr, 80), age, C.season.year + 2) * 0.9; k.optionUsed = true; k.optionAPY = v; O.option = v; }
    if (k.left <= 0 && k.optionUsed && k.optionAPY && !k.optionDone) { k.optionDone = true; k.left = 1; k.total += k.optionAPY; k.apy = k.optionAPY; O.lines.push('Playing on your fifth-year option'); }
    if (k.left <= 0) { O.teamWants = ovr >= 66 && C.life.coachTrust >= 30; if (ovr >= 86 && U.chance(0.5)) O.tag = NFLM.cap(C.season.year + 1) * NFLM.TOP_SHARE[P.pos] * 0.78; }
    if (k.left > 0 && ovr < 66 && age >= 28 && k.apy > NFLM.minSalary(C.season.year, 4) * 3 && U.chance(0.6)) O.released = true;
    if (k.left > 0 && pr.depth === 'Practice Squad' && ovr < 63 && U.chance(0.4)) O.released = true;
    return O;
  },
  offAction(a) {
    const C = this.C, pr = C.pro, O = pr.off, T = this.team(C);
    if (a === 'retire') return this.retireConfirm();
    if (a === 'fa') { C.phase = 'nfl-fa'; pr.faOffers = null; SAVE.autosave(C); return this.freeAgency(); }
    if (a === 'tag') { this.setContract(C, { team: pr.team, years: 1, apy: O.tag, total: O.tag, bonus: 0, guar: 1, tag: true, start: C.season.year + 1 }); CAREER.release(`${C.player.last} signs the franchise tag`, `The ${T.name} ${C.player.pos} will play the ${C.season.year + 1} season on a one-year, ${this.money(O.tag)} tag.`, null, 'team'); return this.nextSeason(); }
    if (a === 'ext') return this.negotiate(pr.team, () => this.offseason());
    if (a === 'next') return this.nextSeason();
  },
  negotiate(team, back) {
    const C = this.C, P = C.player, pr = C.pro, ovr = CAREER.ovr(C), y = C.season.year + 1, mk = NFLM.marketAPY(P.pos, ovr, pr.age + 1, y), T = NFL_BY[team];
    const offer = mk * U.rand(0.82, 0.95) * (1 + STAFF.fx(C, 'offer')), top = NFLM.cap(y) * NFLM.TOP_SHARE[P.pos] * 1.02, yrs = pr.age + 1 <= 27 ? 5 : pr.age + 1 <= 30 ? 4 : pr.age + 1 <= 32 ? 2 : 1;
    const opt = [{ id: 'take', t: `Accept their offer: ${this.money(offer)}/yr × ${yrs}`, apy: offer, p: 1 }, { id: 'market', t: `Ask for market value: ${this.money(mk)}/yr × ${yrs}`, apy: mk, p: Math.min(0.97, (ovr >= 85 ? 0.8 : ovr >= 78 ? 0.6 : 0.4) + STAFF.fx(C, 'neg')) }, { id: 'top', t: `Demand top-of-market: ${this.money(top)}/yr × ${yrs}`, apy: top, p: Math.min(0.9, (ovr >= 92 ? 0.55 : ovr >= 88 ? 0.3 : 0.08) + STAFF.fx(C, 'neg')) }];
    CUTSCENE.show({ kind: 'office', kicker: 'CONTRACT TALKS', title: 'YOUR AGENT ON THE PHONE', team: { c1: T.c1, c2: T.c2, abbr: T.abbr, name: T.city, mascot: T.name },
      lines: [{ who: 'Your agent', text: `The ${T.name} put a number on the table: ${this.money(offer)} a year for ${yrs} years. The market for a ${ovr}-rated ${P.pos} your age is about ${this.money(mk)}.` }, { who: 'Your agent', text: `We can take it, push them to market, or swing for the fences. Push too hard and they might walk away.` }],
      choices: opt.map((o) => ({ t: o.t, fx: () => { pr._neg = U.chance(o.p) ? o : null; } })) }, () => {
      const r = pr._neg; delete pr._neg;
      if (r) {
        const total = r.apy * yrs, guar = U.clamp(0.35 + (ovr - 75) * 0.02, 0.25, 0.75), bonus = total * guar * 0.45;
        this.setContract(C, { team, years: yrs, apy: r.apy, total, bonus, guar, start: y });
        if (pr.off) pr.off.extDone = true;
        CAREER.release(`${C.player.first} ${C.player.last} signs ${yrs}-year deal with ${this.tname(team)}`, `The contract is worth a reported ${this.money(total)} (${this.money(r.apy)} per year) with ${Math.round(guar * 100)}% guaranteed.`, `"I wanted to be here," ${C.player.last} said.`);
        return this.contractScreen('CONTRACT SIGNED', () => this.nextSeason());
      }
      UI.modal(`<div class="story"><div class="kicker">TALKS STALLED</div><h2>NO DEAL</h2><p>The ${T.name} wouldn't go that high.${pr.contract.left > 0 ? ' You will play out your current contract.' : ' You can test free agency.'}</p><div class="choices"><button class="btn" data-m="ok">OK</button></div></div>`, () => { UI.closeModal(); C.life.coachTrust -= 3; if (pr.off) pr.off.extDone = true; if (pr.contract.left > 0) return this.nextSeason(); pr.off.teamWants = false; this.offseason(); });
    });
  },
  freeAgency() {
    const C = this.C, P = C.player, pr = C.pro, ovr = CAREER.ovr(C), y = C.season.year + 1;
    if (!pr.faOffers) {
      const n = ovr >= 85 ? 5 : ovr >= 78 ? 4 : ovr >= 70 ? 3 : ovr >= 63 ? 2 : ovr >= 58 ? 1 : 0;
      const mk = NFLM.marketAPY(P.pos, ovr, pr.age + 1, y);
      pr.faOffers = NFL_TEAMS.map((t) => t.abbr).filter((a) => a !== pr.team || !(pr.off && pr.off.released)).sort(() => Math.random() - 0.5).slice(0, n).map((a) => {
        const yrs = Math.max(1, Math.min(5, (pr.age + 1 <= 27 ? 4 : pr.age + 1 <= 30 ? 3 : 2) + U.randi(-1, 1))), apy = mk * U.rand(0.8, 1.18);
        return { a, yrs, apy, guar: U.clamp(0.3 + (ovr - 72) * 0.02 + U.rand(-0.1, 0.1), 0.1, 0.8), r: C.nfl.teams[a].r };
      });
      SAVE.autosave(C);
    }
    const offers = pr.faOffers;
    UI.render(`<div class="page signing"><div class="kicker">FREE AGENCY · ${y} LEAGUE YEAR</div><h2>${offers.length ? 'OFFERS ON THE TABLE' : 'THE PHONE ISN\'T RINGING'}</h2>
      <p class="lead">${offers.length ? 'Pick your next team. Better teams mean playoff runs; bigger guarantees mean security.' : 'No team has made an offer. You can wait for a call during the season (sit out), or retire.'}</p>
      <div class="hats">${offers.map((o, i) => { const t = NFL_BY[o.a]; return `<button class="hat" data-fa="${i}" style="--c1:${t.c1};--c2:${t.c2}"><div class="cap"><span>${t.abbr}</span></div><b>${t.city} ${t.name}</b><small>${o.yrs} yr · ${this.money(o.apy)}/yr · ${Math.round(o.guar * 100)}% gtd · team ${o.r}</small></button>`; }).join('')}</div>
      <div class="row">${offers.length ? '' : '<button class="btn" id="faWait">Sit out and wait for a call</button>'}<button class="btn ghost" id="faRet">Retire</button></div></div>`);
    UI.app().onclick = (e) => {
      const b = e.target.closest('[data-fa]'); if (e.target.id === 'faRet') return this.retireConfirm();
      if (e.target.id === 'faWait') {
        CAREER.news('You stayed in shape and waited by the phone.');
        pr.faOffers = U.chance(0.55) ? [{ a: U.pick(NFL_TEAMS).abbr, yrs: 1, apy: NFLM.minSalary(y, pr.exp + 1), guar: 0.1, r: 0 }] : [];
        if (!pr.faOffers.length) { pr.age++; for (const k2 of PHYS) P.ratings[k2] = Math.max(35, P.ratings[k2] - U.randi(0, 2)); CAREER.news('A full season passed without a call.'); }
        pr.faOffers.forEach((o) => { o.r = C.nfl.teams[o.a].r; }); SAVE.autosave(C); return this.freeAgency();
      }
      if (!b) return; const o = offers[+b.dataset.fa], total = o.apy * o.yrs;
      const moved = o.a !== pr.team; pr.team = o.a; pr.incRoll = null; pr.chem = 40; C.life.coachTrust = 48;
      this.setContract(C, { team: o.a, years: o.yrs, apy: o.apy, total, bonus: total * o.guar * 0.45, guar: o.guar, start: y });
      CAREER.release(`${this.tname(o.a)} sign ${P.pos} ${P.first} ${P.last}`, `${moved ? 'The free agent' : 'He'} agreed to a ${o.yrs}-year deal worth a reported ${this.money(total)}.`, null, 'team');
      pr.faOffers = null; this.contractScreen('FREE AGENT SIGNED', () => this.nextSeason());
    };
  },
  nextSeason() {
    STAFF.season(this.C);
    const C = this.C, pr = C.pro;
    if (!pr.contract || pr.contract.left <= 0) return this.offseason(); // must be under contract to report to camp
    pr.age++; pr.exp++; pr.year = C.season.year + 1; C.calYear = pr.year; pr.off = null; pr.endorse = 0; pr.incRoll = null; pr.injury = 0;
    C.life.energy = 92; C.life.coachTrust = U.clamp(C.life.coachTrust - 3, 30, 100); C.life.brand = Math.round(C.life.brand * 0.9);
    C.phase = 'nfl-camp'; this.newSeason(C); SAVE.autosave(C); this.camp();
  },
  retireConfirm() {
    UI.modal(`<div class="story"><div class="kicker">RETIREMENT</div><h2>HANG IT UP?</h2><p>This ends your Road to Glory career. Your legacy will be recorded.</p><div class="choices"><button class="btn gold" data-m="yes">RETIRE</button><button class="btn ghost" data-m="close">Not yet</button></div></div>`, (m) => { if (m !== 'yes') return; UI.closeModal(); this.C.phase = 'nfl-retired'; SAVE.autosave(this.C); this.retired(); });
  },
  retired() {
    const C = this.C, P = C.player, pr = C.pro, h = this.hofScore(C);
    const verdict = h >= 80 ? 'First-ballot Hall of Famer' : h >= 55 ? 'Likely Hall of Famer' : h >= 35 ? 'Hall of Fame debate' : 'A career to be proud of';
    UI.render(`<div class="page post"><div class="kicker">ROAD TO GLORY · CAREER COMPLETE</div><h2>${U.esc(P.first)} ${U.esc(P.last)} RETIRES</h2>
      <div class="grid2"><div class="card"><h4>NFL CAREER · ${pr.seasons} SEASONS</h4><p class="statline">${CAREER.statLine(P.pos, pr.career)}</p>
        <div class="dvg"><div><small>PRO BOWLS</small><b>${pr.probowls}</b></div><div><small>ALL-PRO</small><b>${pr.allpro1}</b></div><div><small>RINGS</small><b>${pr.rings}</b></div></div>
        <p>Career earnings ${this.money(pr.earned)} · teams: ${[...new Set(pr.history.map((x) => x.team))].map((a) => this.tname(a)).join(', ') || '—'}</p></div>
      <div class="card"><h4>LEGACY</h4><div class="grade-big">${Math.round(h)}<small>${verdict.toUpperCase()} · eligible for Canton 5 years after retirement</small></div>
        <p class="dim">CBC Cadets → ${C.col && COLLEGE_BY[C.col.abbr] ? NFL.colName(C) : ''} → NFL</p><div class="news">${pr.awards.map((a) => `<div>🏆 ${U.esc(a)}</div>`).join('')}</div>
        <div class="row"><button class="btn ghost" data-act="export">Export save file</button><button class="btn ghost" data-act="title">Title screen</button></div></div></div></div>`);
    UI.app().onclick = (e) => CAREER.hubClick(e);
  },
};

// ---------------- NFL story events (real league happenings + decisions) ----------------
STORY_POOL.push(
  { id: 'n_premiere', lvl: 'nfl-fixed', t: 'ROOKIE PREMIERE', b: () => 'The players association flies the top rookies in for the Rookie Premiere: trading-card photo shoots, licensing meetings, and a crash course on the business of football.',
    c: [{ t: 'Sign every licensing deal', fx: (C) => { FX.life(C, 'brand', 10); C.pro.cash += 0.15 * TAKE_HOME; return 'Brand +10, +$150K'; } }, { t: 'Focus on the financial-literacy sessions', fx: (C) => { C.pro.cash += 0.05; FX.life(C, 'coachTrust', 2); return 'Smart money habits'; } }] },
  { id: 'n_madden', lvl: 'nfl-fixed', setup: (C) => ({ o: CAREER.ovr(C) }), t: 'VIDEO GAME RATINGS REVEAL', b: (C, X) => `The new football video game ratings dropped. Yours: <b>${X.o} OVR</b>. Your phone is blowing up with screenshots.`,
    c: [{ t: 'Post a reaction video', fx: (C) => { FX.life(C, 'brand', 6); return 'Brand +6'; } }, { t: 'Screenshot it. Motivation.', fx: (C) => { FX.sp(C, 3); return '+3 SP'; } }] },
  { id: 'n_hardknocks', lvl: 'nfl-fixed', t: 'HARD KNOCKS', b: (C) => `HBO's <i>Hard Knocks</i> is filming ${NFL.team(C).name} training camp this summer. Cameras in the meeting rooms, the cafeteria, and your dorm room.`,
    c: [{ t: 'Be yourself on camera', fx: (C) => { FX.life(C, 'brand', 12); FX.life(C, 'energy', -6); return 'Brand +12 — you became a fan favorite'; } }, { t: 'Keep your head down', fx: (C) => { FX.life(C, 'coachTrust', 4); return 'Trust +4'; } }] },
  { id: 'n_short', lvl: 'nfl', cond: (C) => { const g = C.season.schedule[C.season.gi]; return g && g.prime && /Thursday/.test(g.prime); }, t: 'SHORT WEEK', b: () => 'Thursday night game. Four days from Sunday\'s whistle to Thursday\'s kickoff.',
    c: [{ t: 'Prioritize recovery', fx: (C) => { FX.life(C, 'energy', 12); return 'Energy +12'; } }, { t: 'Grind the film anyway', fx: (C) => { FX.film(C, 4); FX.life(C, 'energy', -6); return '+4 AWR this game'; } }] },
  { id: 'n_vet', lvl: 'nfl', cond: (C) => C.pro.exp <= 2, t: 'VETERAN TAKES YOU UNDER HIS WING', b: (C) => `A ten-year veteran at ${C.player.pos} invites you to his house for film on Tuesday — his off day.`,
    c: [{ t: 'Show up with a notebook', fx: (C) => { FX.attr(C, 'AWR', 2); C.pro.chem = (C.pro.chem || 50) + 5; return 'AWR +2'; } }, { t: 'Rest — it\'s a long season', fx: (C) => { FX.life(C, 'energy', 8); return 'Energy +8'; } }] },
  { id: 'n_mentor', lvl: 'nfl', cond: (C) => C.pro.exp >= 4, t: 'THE ROOKIE ASKS FOR HELP', b: (C) => `The team's rookie ${C.player.pos} keeps asking you questions after practice.`,
    c: [{ t: 'Mentor him', fx: (C) => { C.pro.chem = Math.min(100, (C.pro.chem || 50) + 8); FX.life(C, 'coachTrust', 4); FX.life(C, 'energy', -4); return 'Chemistry +8, Trust +4'; } }, { t: 'He\'s competition', fx: (C) => { FX.life(C, 'coachTrust', -3); return 'Trust −3'; } }] },
  { id: 'n_crucial', lvl: 'nfl', cond: (C) => C.season.gi >= 3 && C.season.gi <= 8, once: true, t: 'CRUCIAL CATCH', b: () => 'It\'s the league\'s cancer-awareness and screening campaign month. The team asks players to visit a local hospital.',
    c: [{ t: 'Go', fx: (C) => { FX.life(C, 'brand', 5); return 'Brand +5'; } }, { t: 'Treatment day', fx: (C) => { FX.life(C, 'energy', 5); return 'Energy +5'; } }] },
  { id: 'n_salute', lvl: 'nfl', cond: (C) => C.season.gi >= 8 && C.season.gi <= 12, once: true, t: 'SALUTE TO SERVICE', b: () => 'November\'s Salute to Service games honor veterans and military families. The team is hosting service members at practice.',
    c: [{ t: 'Spend the afternoon with them', fx: (C) => { FX.life(C, 'brand', 4); C.pro.chem = (C.pro.chem || 50) + 3; return 'Brand +4'; } }, { t: 'Sign autographs and get back to work', fx: (C) => { FX.film(C, 2); return '+2 AWR this game'; } }] },
  { id: 'n_mcmc', lvl: 'nfl', cond: (C) => C.season.gi >= 12 && C.season.gi <= 15, once: true, t: 'MY CAUSE MY CLEATS', b: () => 'December\'s My Cause My Cleats weekend: players wear custom cleats for a cause, then auction them for charity.',
    c: [{ t: 'Your hometown St. Louis youth football program', fx: (C) => { FX.life(C, 'brand', 6); return 'Brand +6'; } }, { t: 'A mental-health nonprofit', fx: (C) => { FX.life(C, 'brand', 5); FX.life(C, 'energy', 4); return 'Brand +5'; } }] },
  { id: 'n_fine', lvl: 'nfl', cond: (C) => ['DE', 'LB', 'CB'].includes(C.player.pos), setup: () => ({ v: U.pick([11, 17, 23, 46]) / 1000 }), t: 'LEAGUE FINE', b: (C, X) => `The league fined you ${NFLM.fmt(X.v)} for a hit last week. You can appeal.`,
    c: [{ t: 'Appeal it', fx: (C, X) => { if (U.chance(0.35)) return 'Fine reduced to zero.'; C.pro.cash -= X.v; return 'Appeal denied.'; } }, { t: 'Pay it, move on', fx: (C, X) => { C.pro.cash -= X.v; FX.life(C, 'coachTrust', 2); return 'Paid. Trust +2'; } }] },
  { id: 'n_shoe', lvl: 'nfl', cond: (C) => C.life.brand >= 45, once: true, setup: (C) => ({ v: Math.round((0.2 + C.life.brand * 0.02) * 100) / 100 }), t: 'SHOE DEAL', b: (C, X) => `A sneaker brand offers a multi-year endorsement worth about ${NFLM.fmt(X.v)} a year.`,
    c: [{ t: 'Sign it', fx: (C, X) => { C.pro.cash += X.v * TAKE_HOME; C.pro.earned += X.v; FX.life(C, 'brand', 6); return 'Brand +6'; } }, { t: 'Hold out for a signature shoe', fx: (C) => { if (CAREER.ovr(C) >= 88 && U.chance(0.5)) { C.pro.cash += 2 * TAKE_HOME; C.pro.earned += 2; FX.life(C, 'brand', 12); return 'SIGNATURE SHOE! Brand +12'; } return 'They walked away.'; } }] },
  { id: 'n_hurt', lvl: 'nfl', cond: (C) => C.pro.depth === 'Starter', t: 'PLAY THROUGH IT?', b: () => 'Your knee is swollen after Sunday. The doctors say you can play — it just might get worse.',
    c: [{ t: 'Sit a week', fx: (C) => { C.pro.injury = Math.max(C.pro.injury, 1); FX.life(C, 'energy', 20); return 'You will miss one game.'; } }, { t: 'Play', fx: (C) => { if (U.chance(0.25)) { FX.attr(C, 'SPD', -2); FX.attr(C, 'AGI', -1); return 'It got worse. SPD −2, AGI −1'; } FX.life(C, 'coachTrust', 4); return 'Tough as nails. Trust +4'; } }] },
  { id: 'n_coach', lvl: 'nfl', cond: (C) => C.season.l >= C.season.w + 3, once: true, t: 'COACHING CHANGE', b: (C) => { C.season.coachFired = true; return `The ${NFL.team(C).name} fired their head coach midseason. An interim coach takes over and says every job is open.`; },
    c: [{ t: 'Win his trust in practice (play the drill)', arcade: 'NEW COACH', fx: (C, X, sc) => { C.life.coachTrust = 50 + (sc - 50) * 0.4; return 'Trust reset to ' + Math.round(C.life.coachTrust); } }, { t: 'Request a trade', fx: (C) => { if (TRADE.can(C)) TRADE.request(C); return 'Trade requested. Trust −10, chemistry −8'; } }] },
  { id: 'n_contract_year', lvl: 'nfl', cond: (C) => C.pro.contract && C.pro.contract.left === 1, once: true, t: 'CONTRACT YEAR', b: () => 'Everyone knows it\'s a contract year. Your agent says every snap is a negotiation.',
    c: [{ t: 'Extra work: drill (play it)', arcade: 'CONTRACT YEAR', fx: (C, X, sc) => sc >= 70 ? 'The front office noticed.' : 'Keep grinding.' }, { t: 'Don\'t think about money', fx: (C) => { FX.life(C, 'coachTrust', 3); return 'Trust +3'; } }] },
  { id: 'n_probowl', lvl: 'nfl', cond: (C) => C.season.gi >= 10 && C.season.gi <= 14 && C.season.gradeAvg >= 75, once: true, t: 'PRO BOWL VOTING', b: () => 'Fan voting for the Pro Bowl Games is open. The team\'s social channels want to push your campaign.',
    c: [{ t: 'Campaign hard', fx: (C) => { FX.life(C, 'brand', 8); return 'Brand +8 (Pro Bowl odds up)'; } }, { t: 'Let the tape do it', fx: (C) => { FX.film(C, 2); return '+2 AWR this game'; } }] },
  { id: 'n_age', lvl: 'nfl', cond: (C) => C.pro.age >= 29 && !C.pro.perks.chef, once: true, t: 'FATHER TIME', b: () => 'The training staff shows you your sprint data. You\'re still fast — but not as fast as last year.',
    c: [{ t: 'Overhaul your diet & recovery ($350K)', fx: (C) => { if (C.pro.cash >= 0.35) { C.pro.cash -= 0.35; C.pro.perks.chef = true; C.pro.owned.chef = true; return 'Personal chef hired — slower decline'; } return 'Not enough cash yet.'; } }, { t: 'Lean on your experience', fx: (C) => { FX.attr(C, 'AWR', 1); return 'AWR +1'; } }] },
  { id: 'n_reps', lvl: 'nfl', t: 'PRACTICE BATTLE', b: (C) => `Wednesday is the most physical practice of the week. The coaches are grading every ${C.player.pos} rep.`,
    c: [{ t: 'Win the day (play the drill)', arcade: 'WEDNESDAY PRACTICE', fx: (C, X, sc) => sc >= 75 ? 'Graded a winning practice.' : 'The coaches want more.' }, { t: 'Veteran\'s day off', fx: (C) => { FX.life(C, 'energy', 10); FX.life(C, 'coachTrust', C.pro.exp >= 5 ? 0 : -3); return 'Energy +10'; } }] },
);
