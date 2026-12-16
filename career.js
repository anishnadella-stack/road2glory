'use strict';
const PHYS_K = ['SPD', 'ACC', 'AGI', 'JMP', 'STA', 'STR'];
// strength & power ratings are earned in the weight room, not bought with skill points
const LIFT_K = ['STR', 'TRK', 'BTK', 'PMV', 'HPW', 'SFA'];
// =====================================================================
//  ROAD TO GLORY — STAGE 1: HIGH SCHOOL (CBC senior season → signing day → freshman move-in)
// =====================================================================
const CAREER = {
  C: null,

  // ---------------- ratings helpers ----------------
  ovr(C) {
    const P = C.player, w = POSITIONS[P.pos].w; let s = 0, t = 0;
    for (const k in w) { s += (P.ratings[k] || 50) * w[k]; t += w[k]; }
    return Math.round(s / t);
  },
  ovrScore(C) { return U.clamp((this.ovr(C) - 45) * 2.2, 0, 100); },
  recruitScore(C) { return Math.round(0.4 * this.ovrScore(C) + 0.6 * C.tape); },
  starsFor(rs) { return rs >= 82 ? 5 : rs >= 68 ? 4 : rs >= 52 ? 3 : 2; },
  reqScore(p) { return [0, 30, 42, 50, 57, 64, 70][p]; },
  // skill point cost to raise a rating one point. Steeper every stage, plus an OVR tax near the top.
  // NFL is a different system: pros specialize (off-position skills cost double) and aging bodies cost more to train.
  upCost(r, k) {
    const C = this.C || {}, lv = C.level || 'hs', ovr = C.player ? this.ovr(C) : 60;
    const T = lv === 'nfl' ? [[75, 2], [82, 3], [88, 5], [93, 9], [99, 15]] : lv === 'college' ? [[70, 1], [76, 2], [82, 3], [88, 5], [93, 8], [99, 13]] : [[65, 1], [72, 2], [80, 3], [87, 5], [93, 8], [99, 12]];
    let c = (T.find(([cap]) => r < cap) || T[T.length - 1])[1];
    c += Math.max(0, Math.floor((ovr - 80) / 5));
    // development curve: a rating can't race past where a player of this age realistically is.
    // Above the age ceiling each point costs a lot more, so players peak around their position's prime.
    const cap = this.ageCap(C);
    if (r >= cap) c = Math.ceil(c * (1.6 + (r - cap) * 0.3));
    if (lv === 'nfl' && k) {
      if (!POSITIONS[C.player.pos].key.includes(k) && k !== 'AWR') c *= 2;
      if (PHYS_K.includes(k) && C.pro && C.pro.age >= 30) c = Math.ceil(c * 1.5);
    }
    return c;
  },
  age(C) { return C.level === 'nfl' && C.pro ? C.pro.age : C.level === 'college' && C.col ? 17 + (C.col.year || 1) + (C.col.rsUsed ? 1 : 0) : 17; },
  ageCap(C) { const PR = { QB: 28, HB: 25, WR: 26, TE: 27, OL: 27, DE: 26, DT: 27, LB: 26, CB: 26, S: 26, K: 29, P: 29 }; const pr = PR[C.player && C.player.pos] || 26; return Math.round(U.clamp(99 - (pr - this.age(C)) * 2.6, 74, 99)); },
  arch(C) { return ARCHETYPES[C.player.pos].find((a) => a.id === C.player.arch); },
  // ratings actually used on the field: base + active shop boosts
  effRatings(C) {
    const R = Object.assign({}, C.player.ratings), B = [...((C.pro && C.pro.boosts) || []), ...(C.level === 'college' ? C.boosts || [] : [])];
    for (const b of B) { const fx = b.fx === 'pos3' ? Object.fromEntries(POSITIONS[C.player.pos].key.slice(0, 3).map((k) => [k, 3])) : b.fx === 'pos5' ? Object.fromEntries(POSITIONS[C.player.pos].key.slice(0, 2).map((k) => [k, 5])) : (b.fx || {}); for (const k in fx) R[k] = Math.min(99, (R[k] || 50) + fx[k]); }
    return R;
  },
  // abilities: every archetype ability at your position can be unlocked (story choices or skill points)
  abilList(C) { return ARCHETYPES[C.player.pos].map((a) => a.ab).filter((a, i, arr) => arr.findIndex((b) => b.name === a.name) === i); },
  abilFx(C) { const own = C.player.abilities || []; return this.abilList(C).filter((a) => own.includes(a.name)).map((a) => a.fx).join(','); },
  abilCost(C) { return (C.level === 'nfl' ? 16 : C.level === 'college' ? 12 : 10) + 7 * Math.max(0, (C.player.abilities || []).length - 1); },
  abilReq(C) { return (C.level === 'nfl' ? 80 : 76) + 4 * (C.player.abilities || []).length; },
  rank(C) { // national position rank estimate from recruit score
    const rs = this.recruitScore(C); return Math.max(1, Math.round(420 * Math.exp(-(rs - 30) / 11.5)));
  },

  // ---------------- creation ----------------
  newCareer(o) {
    const build = STAR_BUILDS.find((b) => b.stars === o.stars);
    const pos = POSITIONS[o.pos], arch = ARCHETYPES[o.pos].find((a) => a.id === o.arch);
    const R = {};
    for (const k of ATTRS) R[k] = U.clamp(build.base - 16 + U.randi(-4, 4), 30, 99);
    for (const k of pos.key) R[k] = U.clamp(build.base + U.randi(-3, 3), 35, 99);
    if (['QB', 'K'].includes(o.pos)) { R.SPD = U.clamp(R.SPD + 6, 30, 99); }
    if (o.pos === 'DE' || o.pos === 'LB') { R.STR = U.clamp(build.base + U.randi(-2, 3), 35, 99); }
    for (const k in arch.b) R[k] = U.clamp((R[k] || 50) + arch.b[k], 30, 99);
    R.STA = U.clamp(build.base + 2, 40, 99); R.AWR = U.clamp(R.AWR, 40, 99);
    const SHOW = [0, 4, 6, 13, 14]; // showcase: the 5 games you play; the rest are simulated with ranking-driven stat lines
    const sched = SCHED_FULL.map((g, i) => Object.assign({}, g, { res: null, play: o.season === 'showcase' ? SHOW.includes(i) : true }));
    const C = {
      slot: o.slot || '1', phase: 'hs-season', created: new Date().toISOString(),
      player: { first: o.first, last: o.last, num: o.num, pos: o.pos, arch: o.arch, startStars: o.stars, stars: o.stars, height: o.height, weight: o.weight,
        hometown: o.hometown || 'St. Louis, MO', ratings: R, abilities: o.stars >= 4 ? [arch.ab.name] : [], sp: 4 },
      settings: { difficulty: o.difficulty || 'Varsity', style: o.style || 'moments', season: o.season || 'full' },
      season: { gi: 0, schedule: sched, w: 0, l: 0, over: false, champion: false, styleSet: true, showcase: o.season === 'showcase' },
      tape: build.tape, life: { gpa: 3.3, energy: 85, brand: 10 + o.stars * 5, coachTrust: 50 },
      plan: { train: 6, film: 4, study: 4, recruit: 4, rest: 2 }, week: {},
      stats: { season: {}, games: [] }, news: [], story: { queue: ['intro', 'media'], seen: {} },
      recruit: { schools: {}, committed: null, visits: 0, visitThisWeek: null }, currentMatch: null, signed: null, college: null,
    };
    C.player.stars = this.starsFor(this.recruitScore(C));
    HSDEPTH.init(C, o.reprise);
    this.C = C;
    for (const s of SCHOOLS) {
      const gap = C.player.stars - (s.p - 1);
      const need = U.rand(0.65, 1.35);
      const st = { interest: Math.round(U.clamp(32 + gap * 13 + U.rand(-8, 8) + (s.mi < 300 ? 8 : 0), 2, 82)), offered: false, visited: false, need };
      C.recruit.schools[s.abbr] = st;
    }
    this.checkOffers(C, true);
    return C;
  },

  // ---------------- screens ----------------
  async title() {
    IN.active = false;
    const saves = await SAVE.list(); const latest = saves.filter((s) => s.data && s.data.kind !== 'franchise').sort((a, b) => (b.data._savedAt || '').localeCompare(a.data._savedAt || ''))[0];
    UI.render(`<div class="title-screen live"><div class="t-ver" title="Game version">${GAME_VERSION}</div>
      <div class="t-logo"><div class="t-kicker">HS · COLLEGE · NFL</div><h1>ROAD TO<br>GLORY</h1></div>
      <div class="t-menu">
        ${latest ? `<button class="t-btn hot" id="tContinue"><i>▶</i><span>CONTINUE<small>${U.esc(latest.data._meta.name)} · ${latest.data._meta.pos}</small></span></button>` : ''}
        <button class="t-btn" id="tNew"><i>＋</i><span>NEW CAREER<small>Create a player · HS, college or NFL start</small></span></button>
        <button class="t-btn" id="tReal"><i>★</i><span>PLAY AS A REAL PLAYER<small>Search the database and reprise his role</small></span></button>
        <button class="t-btn" id="tFR"><i>🏆</i><span>FRANCHISE<small>Dynasty · NFL · Connected Universe</small></span></button>
        <button class="t-btn" id="tMP"><i>⚔</i><span>1V1<small>Play a friend</small></span></button>
        <button class="t-btn" id="tLoad"><i>☰</i><span>SAVES</span></button>
        <button class="t-btn" id="tCtrl"><i>⌨</i><span>CONTROLS</span></button>
      </div>
      <div class="t-foot">${U.esc((ACCOUNT.user && ACCOUNT.user.email) || '')} · <a href="#" id="tOut">Sign out</a></div>
    </div>`);
    if (typeof ATTRACT !== 'undefined') ATTRACT.start();
    document.getElementById('tOut').onclick = async (e) => { e.preventDefault(); await ACCOUNT.signOut(); ACCOUNT.screen(async () => { await ACCOUNT.offerImport(); this.title(); }); };
    const $ = (id) => document.getElementById(id);
    if (latest) $('tContinue').onclick = () => this.load(latest.data);
    $('tNew').onclick = () => this.create();
    $('tReal').onclick = () => PLAYERDB.screen();
    $('tLoad').onclick = () => this.loadScreen();
    $('tMP').onclick = () => MP.menu();
    $('tFR').onclick = () => FRUI.entry();
    if (typeof MP !== 'undefined' && !MP._auto && new URLSearchParams(location.search).get('mp')) { MP._auto = true; MP.autoJoin(); }
    $('tCtrl').onclick = () => UI.controlsModal();
  },
  async loadScreen() {
    const saves = await SAVE.list(), legacy = (await SAVE.listLegacy()).filter((s) => s.data && s.data.player);
    UI.render(`<div class="page"><div class="page-head"><h2>SAVES</h2><button class="btn ghost" id="back">Back</button></div>
      <div class="slots">${saves.map((s) => `<div class="slot"><div class="slot-n">${s.slot === 'auto' ? 'AUTOSAVE' : 'SLOT ' + s.slot}</div>
        ${s.data && s.data.kind === 'franchise' ? `<div class="slot-i dim">Holds an older Franchise save (${U.esc(s.data._meta ? s.data._meta.name : '')}). Open it from FRANCHISE → Load.</div>` : s.data ? `<div class="slot-i"><b>${U.esc(s.data._meta.name)}</b> · ${s.data._meta.pos} · ${U.stars(s.data._meta.stars)}<br>${s.data._meta.phase} · ${s.data._meta.record} · ${new Date(s.data._savedAt).toLocaleString()}</div>
        <div class="row"><button class="btn" data-load="${s.slot}">Load</button><button class="btn ghost" data-del="${s.slot}">Delete</button></div>` : '<div class="slot-i dim">Empty</div>'}</div>`).join('')}</div>
      <div class="row"><button class="btn" id="imp">Import save file (.json)</button></div>
      <p class="hint">Saves are stored in your account (<b>${U.esc((ACCOUNT.user && ACCOUNT.user.email) || '')}</b>) and follow you to any computer.</p>
      ${legacy.length ? `<h3 style="margin-top:22px">SAVES ON THIS COMPUTER (NOT IN YOUR ACCOUNT)</h3><p class="dim">From before accounts existed. They stay on this computer untouched; copying puts a copy in your account.</p>
      <div class="slots">${legacy.map((s) => `<div class="slot"><div class="slot-n">DEVICE · ${s.slot === 'auto' ? 'AUTOSAVE' : 'SLOT ' + s.slot}</div><div class="slot-i"><b>${U.esc(s.data._meta ? s.data._meta.name : s.data.player.first + ' ' + s.data.player.last)}</b> · ${s.data.player.pos}<br>${U.esc(s.data.phase || '')} · ${s.data._savedAt ? new Date(s.data._savedAt).toLocaleString() : ''}</div><div class="row"><button class="btn" data-copy="${s.slot}">Copy to my account</button></div></div>`).join('')}</div>` : ''}</div>`);
    document.getElementById('back').onclick = () => this.title();
    document.getElementById('imp').onclick = async () => { try { const d = await SAVE.importFile(); this.load(d); UI.toast('Save imported'); } catch (e) { UI.toast('Could not import that file'); } };
    UI.app().onclick = async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.load) { const d = await SAVE.read(b.dataset.load); if (d) this.load(d); }
      if (b.dataset.copy) { const s = legacy.find((x) => x.slot === b.dataset.copy); const n = s ? await SAVE.importLegacy([s]) : 0; UI.toast(n ? 'Copied into your account' : 'No empty slot — delete an account save first'); this.loadScreen(); }
      if (b.dataset.del) { UI.modal(`<div class="story"><div class="kicker">DELETE SAVE</div><h2>DELETE THIS CAREER FROM YOUR ACCOUNT?</h2><p>This can't be undone. Export a backup first if you might want it later.</p><div class="choices"><button class="btn" data-m="yes">Delete</button><button class="btn ghost" data-m="no">Cancel</button></div></div>`, async (m) => { UI.closeModal(); if (m === 'yes') { await SAVE.remove(b.dataset.del); } this.loadScreen(); }); }
    };
  },
  load(d) {
    if (d && d.kind === 'franchise') return this.loadFranchise(d.slot);
    UI.app().onclick = null; d = SAVE.migrate(d); this._storyBusy = false; this._storyWait = [];
    this.C = d; if (!this.C.slot) this.C.slot = '1';
    this.route();
  },
  async loadFranchise(slot) {
    UI.render('<div class="page"><div class="loading-big">LOADING FRANCHISE…</div></div>');
    try { const U_ = await FRSAVE.read(slot); if (!U_) { UI.toast('Could not load that franchise'); return this.title(); } FR.U = U_; FRSAVE.slot = slot; FRUI.tab = 'home'; FRUI.hub('home'); }
    catch (e) { console.warn(e); UI.toast('Could not load that franchise'); this.title(); }
  },
  route() {
    const C = this.C;
    if (C.level === 'nfl') return NFL.route();
    if (C.level === 'college') return COLLEGE.route();
    if (C.phase === 'signing') return this.signingDay();
    if (C.phase === 'summer') return this.moveIn();
    if (C.phase === 'stage1-complete') return this.stageComplete();
    this.hub();
  },

  create() {
    const st = { stars: 3, pos: null, arch: null, step: 0 };
    const step = () => {
      UI.app().onclick = null;
      if (st.step === 0) {
        UI.render(`<div class="page"><div class="page-head"><div><div class="kicker">ROAD TO GLORY SETUP · 1 / 4</div><h2>CHOOSE YOUR STARTING STAR RATING</h2></div><button class="btn ghost" id="back">Back</button></div>
          <p class="lead">Your star rating sets your starting attributes and whether you start with an ability. A 5-star can slide and a 2-star can rise — it all comes down to your tape.</p>
          <div class="cards four">${STAR_BUILDS.map((b) => `<button class="ccard" data-s="${b.stars}"><div class="cc-stars">${U.stars(b.stars)}</div><b>${b.name}</b><span>${b.d}</span></button>`).join('')}</div></div>`);
        document.getElementById('back').onclick = () => this.title();
        UI.app().onclick = (e) => { const b = e.target.closest('[data-s]'); if (b) { st.stars = +b.dataset.s; st.step = 1; step(); } };
      } else if (st.step === 1) {
        UI.render(`<div class="page"><div class="page-head"><div><div class="kicker">ROAD TO GLORY SETUP · 2 / 4</div><h2>CHOOSE YOUR POSITION</h2></div><button class="btn ghost" id="back">Back</button></div>
          <div class="cards">${Object.entries(POSITIONS).map(([k, p]) => `<button class="ccard pos" data-p="${k}"><div class="cc-pos">${k}</div><b>${p.name}</b><span>${{ QB: 'Throwing: read the defense, place the ball.', HB: 'Running: jukes, spins, stiff arms, trucks.', WR: 'Receiving: win routes, choose your catch.', DE: 'Pass rush: get off the ball, win with moves.', LB: 'Run fits, coverage and interceptions.', CB: 'Man & zone coverage, play the ball, pick it off.', K: 'Kick meter physics: power, accuracy, wind.', OL: 'Block your man: anchor, punch, drive and pancake.' }[k]}</span></button>`).join('')}</div></div>`);
        document.getElementById('back').onclick = () => { st.step = 0; step(); };
        UI.app().onclick = (e) => { const b = e.target.closest('[data-p]'); if (b) { st.pos = b.dataset.p; st.step = 2; step(); } };
      } else if (st.step === 2) {
        UI.render(`<div class="page"><div class="page-head"><div><div class="kicker">ROAD TO GLORY SETUP · 3 / 4</div><h2>CHOOSE YOUR ARCHETYPE · ${POSITIONS[st.pos].name.toUpperCase()}</h2></div><button class="btn ghost" id="back">Back</button></div>
          <p class="lead">Your archetype defines your playstyle and how college staffs evaluate you.${st.stars >= 4 ? ' As a ' + st.stars + '-star you start with its ability.' : ' Abilities unlock as your OVR climbs.'}</p>
          <div class="cards">${ARCHETYPES[st.pos].map((a) => `<button class="ccard" data-a="${a.id}"><b>${a.name}</b><span>${a.d}</span><div class="boosts">${Object.entries(a.b).map(([k, v]) => `<i class="${v > 0 ? 'up' : 'dn'}">${k} ${v > 0 ? '+' : ''}${v}</i>`).join('')}</div><div class="abil">ABILITY · ${a.ab.name}<small>${a.ab.d}</small></div></button>`).join('')}</div></div>`);
        document.getElementById('back').onclick = () => { st.step = 1; step(); };
        UI.app().onclick = (e) => { const b = e.target.closest('[data-a]'); if (b) { st.arch = b.dataset.a; st.step = 3; step(); } };
      } else {
        const P = POSITIONS[st.pos];
        UI.render(`<div class="page"><div class="page-head"><div><div class="kicker">ROAD TO GLORY SETUP · 4 / 4</div><h2>CREATE YOUR PLAYER</h2></div><button class="btn ghost" id="back">Back</button></div>
          <div class="form">
            <label>First name<input id="fFirst" value="${U.pick(FIRST)}" maxlength="16"></label>
            <label>Last name<input id="fLast" value="${U.pick(LAST)}" maxlength="18"></label>
            <label>Jersey #<input id="fNum" type="number" min="0" max="99" value="${{ QB: 7, HB: 23, WR: 11, DE: 94, LB: 45, CB: 2, K: 39 }[st.pos]}"></label>
            <label>Height<select id="fHt">${["5'8\"", "5'9\"", "5'10\"", "5'11\"", "6'0\"", "6'1\"", "6'2\"", "6'3\"", "6'4\"", "6'5\"", "6'6\""].map((h) => `<option ${h === P.ht ? 'selected' : ''}>${h}</option>`).join('')}</select></label>
            <label>Weight (lb)<input id="fWt" type="number" min="150" max="300" value="${P.wt}"></label>
            <label>Hometown<input id="fHome" value="St. Louis, MO" maxlength="30"></label>
            ${st.pos === 'OL' ? `<label>Line spot<select id="fOL">${OLINE.SLOTS.map((s) => `<option value="${s}">${OLINE.NAMES[s]} (${s})</option>`).join('')}</select></label>` : ''}
            <label class="wide">Start your career<select id="fStart"><option value="hs">High school — CBC senior season, recruiting, signing day</option><option value="college">College — true freshman at a school you pick</option><option value="nfl">NFL — combine and draft after 3 college seasons</option></select></label>
            <label class="wide" id="wSchool" style="display:none">${'College'}<select id="fSchool">${COLLEGES.slice().sort((a, b) => b.p - a.p || a.name.localeCompare(b.name)).map((t) => `<option value="${t.abbr}" ${t.abbr === 'MIZ' ? 'selected' : ''}>${U.esc(t.name)} · ${CONF_NAMES[t.conf]} · ${'★'.repeat(t.p)}</option>`).join('')}</select></label>
            <label id="wWalk" style="display:none">Roster spot<select id="fWalk"><option value="0">Scholarship</option><option value="1">Preferred walk-on</option></select></label>
            <label class="wide" id="wHS">High school<input value="Christian Brothers College HS (CBC) · Cadets · Town and Country, MO" disabled></label>
            <p class="hint wide" id="startNote"></p>
            <label>Difficulty<select id="fDiff">${Object.keys(DIFFICULTY).map((d) => `<option ${d === 'Varsity' ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
            <label>Game style<select id="fStyle"><option value="moments">Key Moments (play ~8–12 snaps/game)</option><option value="full">Every Snap (play all of your unit's snaps)</option></select></label>
            <label>Senior season<select id="fSeason"><option value="full">Full season (10 games + Class 6 playoffs)</option><option value="showcase">Showcase (5 games, like CFB 26)</option></select></label>
            <label>Save slot<select id="fSlot"><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select></label>
          </div>
          <div class="summary">${U.stars(st.stars)} ${STAR_BUILDS.find((b) => b.stars === st.stars).name} · ${P.name} · ${ARCHETYPES[st.pos].find((a) => a.id === st.arch).name}</div>
          <div class="row end"><button class="btn big" id="go">START SENIOR YEAR</button></div></div>`);
        document.getElementById('back').onclick = () => { st.step = 2; step(); };
        const sync = () => {
          const v = document.getElementById('fStart').value, col = v !== 'hs', sc = COLLEGE_BY[document.getElementById('fSchool').value], walk = document.getElementById('fWalk');
          document.getElementById('wSchool').style.display = col ? '' : 'none'; document.getElementById('wWalk').style.display = v === 'college' ? '' : 'none'; document.getElementById('wHS').style.display = col ? 'none' : '';
          const canOffer = sc.p <= st.stars + 2; walk.options[0].disabled = !canOffer; if (!canOffer) walk.value = '1';
          document.getElementById('go').textContent = v === 'hs' ? 'START SENIOR YEAR' : v === 'college' ? 'START FRESHMAN YEAR' : 'GO TO THE NFL COMBINE';
          document.getElementById('startNote').innerHTML = v === 'college' ? (canOffer ? `${U.esc(sc.name)} will offer a ${st.stars}-star a scholarship. True freshmen rarely start at a top program; walk-ons almost never do.` : `<b>${U.esc(sc.name)} doesn't offer ${st.stars}-stars.</b> You can join as a preferred walk-on and fight for a scholarship.`) : v === 'nfl' ? `You played three seasons at ${U.esc(sc.name)} (stats are generated from your star rating) and declared for the draft. Your draft stock depends on your ratings, program and combine.` : '';
        };
        ['fStart', 'fSchool', 'fWalk'].forEach((id) => { document.getElementById(id).onchange = sync; }); sync();
        document.getElementById('go').onclick = async () => {
          const v = (id) => document.getElementById(id).value.trim();
          const taken = (await SAVE.list()).find((s) => s.slot === v('fSlot') && s.data);
          if (taken && taken.data.kind === 'franchise') return UI.toast('Slot ' + v('fSlot') + ' holds a Franchise save — pick another slot');
          this.C = this.newCareer({ stars: st.stars, pos: st.pos, arch: st.arch, first: v('fFirst') || 'Player', last: v('fLast') || 'One', num: U.clamp(+v('fNum') || 0, 0, 99),
            height: v('fHt'), weight: U.clamp(+v('fWt') || P.wt, 150, 300), hometown: v('fHome'), difficulty: v('fDiff'), style: v('fStyle'), season: v('fSeason'), slot: v('fSlot') });
          if (this.C.player.pos === 'OL' && document.getElementById('fOL')) this.C.player.olSlot = v('fOL');
          const start = v('fStart');
          if (start === 'college') return this.startCollege(this.C, v('fSchool'), v('fWalk') === '1');
          if (start === 'nfl') return this.startNFL(this.C, v('fSchool'));
          await SAVE.write(this.C.slot, this.C);
          this.offerTutorial();
        };
      }
    };
    step();
  },

  // ---------------- skip ahead: start in college or the NFL ----------------
  startCollege(C, abbr, walk) {
    const s = COLLEGE_BY[abbr] || COLLEGE_BY.MIZ, P = C.player;
    for (const k of POSITIONS[P.pos].key) P.ratings[k] = Math.min(99, P.ratings[k] + 2); // a senior season of development
    C.startAt = 'college'; C.recruit.committed = s.abbr;
    { const sc = (typeof SCHOOLS !== 'undefined' && SCHOOLS.find((x) => x.abbr === s.abbr)) || s, st = C.recruit.schools && C.recruit.schools[s.abbr]; if (!walk && st && st.offered) NIL.takeDeal(C, s.abbr, NIL.hsOffer(C, sc, st.interest)); }
    C.signed = { abbr: s.abbr, name: s.name, c1: s.c1, c2: s.c2, p: s.p, walkOn: !!walk || s.p > P.stars + 2 };
    C.college = { school: s.name, abbr: s.abbr, year: 'Freshman', roommate: U.pick(FIRST) + ' ' + U.pick(LAST) };
    UI.closeModal && UI.closeModal(); COLLEGE.begin(C);
  },
  startNFL(C, abbr) {
    const s = COLLEGE_BY[abbr] || COLLEGE_BY.MIZ, P = C.player, keys = POSITIONS[P.pos].key;
    for (const k in P.ratings) P.ratings[k] = Math.min(99, P.ratings[k] + (keys.includes(k) ? 9 : 4)); // three college seasons of growth
    P.sp += 10; C.startAt = 'nfl'; C.signed = { abbr: s.abbr, name: s.name, c1: s.c1, c2: s.c2, p: s.p, walkOn: false };
    C.col = { abbr: s.abbr, year: 4, seasons: 3, rsUsed: false, rsYear: false, depth: 'Starter', chem: 60, nil: 0, roommate: '', captain: true, injured: 0, inelig: 0, heismanHype: 0, draftBuzz: P.stars * 2, history: [], awards: [], career: {}, walkOn: false, transfers: 0, cash: 0, invest: 0 };
    const grades = [];
    ['FR', 'SO', 'JR'].forEach((cls, i) => {
      const y = 2024 + i, g = U.clamp(56 + (P.stars - 2) * 6 + i * 4 + U.gauss() * 3, 40, 95), st = {}, gp = i === 0 ? 8 : 12;
      for (let k = 0; k < gp; k++) TEAMSTATS.sum(st, this.fakeStats(P.pos, U.clamp(g + U.gauss() * 6, 30, 99)));
      const w = U.clamp(Math.round(4 + s.p * 1.2 + U.gauss() * 1.5), 2, 12);
      C.col.history.push({ year: y, school: s.abbr, cls, w, l: 12 - w, st, note: '' }); TEAMSTATS.sum(C.col.career, st); grades.push(g);
      if (i === 2 && g >= 78) C.col.awards.push(`${y} ${g >= 86 ? 'First' : 'Second'}-Team All-${CONF_NAMES[s.conf]}`);
    });
    C.level = 'college'; C.calYear = 2026; C.stats = { season: {}, games: [] };
    C.season = { year: 2026, gi: 0, schedule: [], w: 0, l: 0, grades: grades.map(Math.round), gradeAvg: grades.reduce((a, b) => a + b, 0) / 3, gp: 12, redshirt: false };
    const v = COLLEGE.draftValue(C);
    C.draft = { year: 2027, proj: v.label, pick: v.pick, round: v.round, range: v.range, total: v.total, bonus: v.bonus, posRank: v.posRank };
    C.proAge0 = 21; C.phase = 'stage3-pending';
    NFL.begin(C);
  },
  offerTutorial() {
    UI.modal(`<div class="story"><div class="kicker">WELCOME TO ROAD TO GLORY</div><h2>INTERACTIVE TUTORIAL</h2>
      <p>Learn your position by actually doing it: the coach walks you through every control on a practice field, one step at a time, and waits until you get each one right.</p>
      <div class="choices"><button class="btn gold" data-m="yes">START TUTORIAL</button><button class="btn ghost" data-m="no">Skip — I know the controls</button></div></div>`, (m) => {
      UI.closeModal(); if (m === 'yes') TUTORIAL.start(this.C, () => this.hub()); else this.hub();
    });
  },
  // ---------------- story ----------------
  scene(id) {
    if (this.C.level === 'college') return null;
    const C = this.C, P = C.player, g = C.season.schedule[C.season.gi], top = this.topSchools(1)[0];
    const name = P.first;
    const S = {
      intro: { t: 'SENIOR YEAR', b: `August 2026. Two-a-days in the heat at CBC. You're a senior now — #${P.num}, ${POSITIONS[P.pos].name.toLowerCase()}, purple and gold. Coach Hollis (head coach) calls you into his office after the first practice.<br><br>"${name}, scouts are going to be at every game this fall. Your tape is your résumé. Every snap matters. Every week you make choices — practice, film, school, recruiting, rest. Don't neglect any of them."`, c: [{ t: "Let's work", fx: () => { } }] },
      media: { t: 'MEDIA DAY', b: `A reporter asks: "What's the goal for your senior season?"`, c: [
        { t: '"State title. Nothing else matters."', fx: () => { C.life.coachTrust += 6; this.news('Coach liked your answer at media day. Coach Trust +6'); } },
        { t: '"Earn a Power Four offer."', fx: () => { C.life.brand += 8; this.bumpAll(2); this.news('Your quote made the rounds. Brand +8, small interest bump'); } },
        { t: '"Just get better every day."', fx: () => { C.player.sp += 2; C.life.coachTrust += 3; this.news('+2 skill points, Coach Trust +3'); } }] },
      rival: { t: 'RIVALRY WEEK', b: `${HS_OPPS[g.o].name} week. The hallways are loud. A teammate wants you to post something on social media to fire everyone up.`, c: [
        { t: 'Lock in on film instead', fx: () => { C.week.filmBoost = (C.week.filmBoost || 0) + 4; C.life.coachTrust += 3; this.news('Extra film study: +4 AWR for the rivalry game'); } },
        { t: 'Post it — let them hear it', fx: () => { C.life.brand += 10; C.life.coachTrust -= 4; C.week.rivalHype = true; this.news('Brand +10. Coach Trust -4. Better back it up.'); } }] },
      call: { t: 'A COLLEGE COACH CALLS', b: `The position coach from <b>${top ? top.s.name : 'a college'}</b> calls during lunch. "We've been watching your tape. We like how you compete."`, c: [
        { t: 'Play it cool', fx: () => { if (top) top.st.interest += 3; } },
        { t: 'Tell him you\'re very interested', fx: () => { if (top) top.st.interest += 8; this.news((top ? top.s.name : 'They') + ' interest +8'); } }] },
      midterm: { t: 'MIDTERMS', b: 'Chemistry midterm Friday — same week as a game. NCAA eligibility needs at least a 2.3 core GPA, and some schools want a lot more.', c: [
        { t: 'Study late (−energy, +GPA)', fx: () => { C.life.gpa += 0.12; C.life.energy -= 10; } },
        { t: 'Wing it (+rest)', fx: () => { C.life.gpa -= 0.12; C.life.energy += 5; } }] },
      senior: { t: 'SENIOR NIGHT', b: `Your family walks out with you before kickoff. The CBC student section has your name on a sign. This is your last regular-season home game in purple and gold.`, c: [{ t: 'Make it count', fx: () => { C.week.filmBoost = (C.week.filmBoost || 0) + 2; } }] },
      playoffs: { t: 'THE PLAYOFFS', b: 'Class 6 postseason. Lose and your high school career is over. Recruiters circle playoff games — big performances move rankings.', c: [{ t: 'Win or go home', fx: () => { } }] },
    };
    return S[id];
  },
  showStory(done) {
    if (this._storyBusy) { if (done) (this._storyWait = this._storyWait || []).push(done); return; } // one story chain at a time
    const C = this.C, q = C.story.queue;
    if (!q.length) { const w = this._storyWait || []; this._storyWait = []; done && done(); w.forEach((f) => f()); return; }
    const id = q.shift(); const sc = typeof id === 'string' ? (this.scene(id) || COLLEGE.scene(id) || NFL.scene(id)) : STORY.build(C, id);
    if (!sc) return this.showStory(done);
    const sid = typeof id === 'string' ? id : id.pool;
    // split long story text into dialogue beats; quoted speech gets attributed to the coach
    const beats = String(sc.b).split(/<br><br>/).map((t) => ({ who: /^\s*"/.test(t) ? (C.level !== 'hs' && C.level ? CUTSCENE.coachName(C) : 'Coach Hollis') : '', text: t }));
    this._storyBusy = true;
    CUTSCENE.show({ kind: sc.kind || CUTSCENE.kindFor(sid), kicker: sc.kicker || 'STORY', title: sc.t, lines: beats, choices: sc.c.map((ch) => ({ t: ch.t, arcade: ch.arcade, fx: (res) => ch.fx(res) })) }, () => { C.story.seen[sid] = true; this._storyBusy = false; this.showStory(done); });
  },
  news(t) { this.C.news.unshift({ t, w: this.C.season.gi }); if (this.C.news.length > 40) this.C.news.pop(); },
  clampLife() { const L = this.C.life; L.gpa = U.clamp(L.gpa, 1.5, 4.0); L.energy = U.clamp(L.energy, 15, 100); L.coachTrust = U.clamp(L.coachTrust, 0, 100); L.brand = U.clamp(L.brand, 0, 100); },

  // ---------------- hub ----------------
  hub(tab) {
    const C = this.C; if (C.level === 'nfl') return NFL.hub(tab); if (C.level === 'college') return COLLEGE.hub(tab);
    if (C.phase === 'hs-season' && !C.season.styleSet && C.season.gi === 0 && !C.currentMatch) return this.seasonStyle(C, () => this.hub(tab));
    this.tab = tab || this.tab || 'home';
    if (C.phase === 'hs-offseason') this.tab = tab || (this.tab === 'home' ? 'home' : this.tab);
    const P = C.player, ovr = this.ovr(C), arch = this.arch(C);
    const tabs = [['home', 'HOME'], ['player', 'MY PLAYER'], ['recruit', 'RECRUITING'], ['plan', 'PLAN'], ['sched', 'SCHEDULE'], ['stats', 'STATS'], ['mates', 'TEAM STATS'], ['save', 'SETTINGS']];
    UI.render(`<div class="hub">
      <header class="hub-head" style="--tc:${CBC.c1};--tc2:${CBC.c2}">
        <div class="pc-port">${APPEAR.player(P.ap != null ? P.ap : (P.ap = APPEAR.seedFor(P.first, P.last)), { c1: CBC.c1, c2: CBC.c2, num: P.num, w: P.weight, hin: APPEAR.hinOf(P.height), pos: P.pos, name: P.last, size: 92 })}</div>
        <div class="pc-main"><div class="pc-name"><span class="hub-logo">${BRANDING.logo({ abbr: 'CBC', c1: CBC.c1, c2: CBC.c2, lg: 'hs' }, 40)}</span>${U.esc(P.first)} <b>${U.esc(P.last)}</b></div>
          <div class="pc-sub">${P.pos} · ${arch.name} · ${P.height} ${P.weight} lb · CBC Cadets · Class of ${C.hs ? C.hs.grad : 2027} · ${HSDEPTH.label(C)}</div></div>
        <div class="pc-stats"><div><small>OVR</small><b>${ovr}</b></div><div><small>STARS</small><b class="gold">${U.stars(P.stars)}</b></div><div><small>TAPE</small><b>${Math.round(C.tape)}</b></div><div><small>POS RANK</small><b>#${this.rank(C)}</b></div><div><small>RECORD</small><b>${C.season.w}-${C.season.l}</b></div></div>
      </header>
      <nav class="tabs">${tabs.map(([k, n]) => `<button class="${this.tab === k ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('')}</nav>
      <main id="hubBody">${this['tab_' + this.tab]()}</main></div>`);
    UI.app().onclick = (e) => this.hubClick(e);
    this.showStory(() => { });
  },
  hubClick(e) {
    const b = e.target.closest('button,[data-act]'); if (!b) return; const C = this.C, d = b.dataset;
    if (d.tab) return this.hub(d.tab);
    if (d.mv) { TEAMSTATS.view = d.mv; return this.hub('mates'); }
    if (d.staffHire) { STAFF.hire(C, d.staffHire); return this.hub('staff'); }
    if (d.staffFire) { STAFF.fire(C, d.staffFire); return this.hub('staff'); }
    if (d.act === 'comp') return BATTLE.compete(C, () => this.hub());
    if (d.abil) { const a = this.abilList(C).find((x) => x.name === d.abil), cost = this.abilCost(C); if (a && !C.player.abilities.includes(a.name) && C.player.sp >= cost && this.ovr(C) >= this.abilReq(C)) { C.player.sp -= cost; C.player.abilities.push(a.name); this.news('ABILITY UNLOCKED: ' + a.name); UI.toast('Ability unlocked: ' + a.name); SAVE.autosave(C); } return this.hub('player'); }
    if (d.act === 'drill') { if (C.week.drill) return UI.toast('You already did extra reps this week'); C.week.drill = true; return ARCADE.practice(C, () => this.hub()); }
    if (d.act === 'tutorial') return TUTORIAL.start(C, () => this.hub());
    if (d.lift) return this.lift(d.lift);
    if (d.up) { const k = d.up; if (LIFT_K.includes(k)) return; const r = C.player.ratings[k], c = this.upCost(r, k); if (r < 99 && C.player.sp >= c) { C.player.ratings[k]++; C.player.sp -= c; this.checkAbility(); SAVE.autosave(C); this.hub('player'); } return; }
    if (d.plan) { const [k, dv] = d.plan.split(':'); const tot = Object.values(C.plan).reduce((a, b2) => a + b2, 0); const nv = C.plan[k] + +dv; if (nv >= 0 && (dv < 0 || tot < (C.level === 'college' ? 24 : 20))) C.plan[k] = nv; SAVE.autosave(C); return this.hub('plan'); }
    if (d.visit) { if (C.recruit.visits < 5 && !C.recruit.visitThisWeek) { C.recruit.visitThisWeek = d.visit; UI.toast('Official visit scheduled this week'); SAVE.autosave(C); } return this.hub('recruit'); }
    if (d.commit) { C.recruit.committed = d.commit; const s = SCHOOLS.find((x) => x.abbr === d.commit); this.news('You committed to ' + s.name + '!'); this.release(`${C.player.first} ${C.player.last} commits to ${s.name}`, `The CBC ${C.player.pos} announced his verbal commitment, choosing the ${s.name} program over ${Object.values(C.recruit.schools).filter((x) => x.offered).length - 1} other offers.`, `"It felt like home from the first visit," ${C.player.last} said.`, 'offer'); UI.toast('Committed to ' + s.name); SAVE.autosave(C); return this.hub('recruit'); }
    if (d.decommit) { const s = SCHOOLS.find((x) => x.abbr === C.recruit.committed); C.recruit.schools[C.recruit.committed].interest -= 15; C.recruit.committed = null; this.news('You decommitted from ' + s.name); SAVE.autosave(C); return this.hub('recruit'); }
    if (d.act === 'play') return this.playGame(false);
    if (d.act === 'resume') return this.playGame(true);
    if (d.act === 'sim') return this.simGame();
    if (d.act === 'hsNext') return HSDEPTH.nextSeason(C);
    if (d.act === 'signing') { const n = SCHOOLS.filter((x) => C.recruit.schools[x.abbr].offered).length; if (n >= 2 && !C.recruit.top3Done) return this.topThree(); C.phase = 'signing'; SAVE.autosave(C); return this.signingDay(); }
    if (d.save) { SAVE.write(d.save, C).then(() => { if (d.save !== 'auto') C.slot = d.save; UI.toast('Saved to slot ' + d.save + ' in your account'); }); return; }
    if (d.act === 'export') return SAVE.exportFile(C);
    if (d.act === 'import') return SAVE.importFile().then((dd) => { this.load(dd); UI.toast('Imported'); }).catch(() => UI.toast('Import failed'));
    if (d.act === 'title') return SAVE.flush().then(() => this.title());
    if (d.act === 'controls') return UI.controlsModal();
    if (d.act === 'stage2') return COLLEGE.begin(C);
    if (d.act === 'stage3') return NFL.begin(C);
    if (d.pref) { const [k, v] = d.pref.split(':'); if (k === 'vol') AUDIO.setVol(+v); else if (k === 'mute') AUDIO.toggle(); else PREFS.set(k, v === 'true' ? true : v === 'false' ? false : v); return this.hub('save'); }
    if (d.set) { const [k, v] = d.set.split(':'); C.settings[k] = v; SAVE.autosave(C); return this.hub('save'); }
  },

  tab_home() {
    const C = this.C, s = C.season;
    let main;
    if (C.phase === 'hs-offseason' && HSDEPTH.under(C)) {
      main = `<div class="card hero"><div class="kicker">${HSDEPTH.year(C)} SEASON COMPLETE · ${U.esc(HSDEPTH.clsName(C))}</div><h3>${s.champion ? 'CLASS 6 STATE CHAMPIONS' : 'On to next season'}</h3>
        <p>Final record ${s.w}-${s.l}. You're in the class of ${C.hs.grad}, so there's more high school football to play. Seniors graduate and the depth chart opens up; colleges keep watching.</p>
        <div class="row"><button class="btn big" data-act="hsNext">START THE ${HSDEPTH.year(C) + 1} SEASON</button><button class="btn ghost" data-tab="recruit">My Recruitment</button></div></div>`;
    } else if (C.phase === 'hs-offseason') {
      main = `<div class="card hero"><div class="kicker">SEASON COMPLETE</div><h3>${s.champion ? 'CLASS 6 STATE CHAMPIONS' : 'Your high school career is over'}</h3>
        <p>Final record ${s.w}-${s.l}. Use your remaining official visits (${5 - C.recruit.visits} left), then head to Early Signing Day in December.</p>
        <div class="row"><button class="btn big" data-act="signing">GO TO SIGNING DAY</button><button class="btn ghost" data-tab="recruit">My Recruitment</button></div></div>`;
    } else {
      const g = s.schedule[s.gi], O = HS_OPPS[g.o];
      const inProg = C.currentMatch && C.currentMatch.gi === s.gi;
      main = `<div class="card hero matchup"><div class="kicker">${U.esc(g.label)}${g.t === 'po' ? ' · PLAYOFFS' : ''}</div>
        <div class="mu"><div class="mu-t" style="--tc:${CBC.c1}"><b>CBC</b><span>Cadets</span></div><div class="mu-vs">${g.home ? 'VS' : '@'}</div><div class="mu-t" style="--tc:${O.c1}"><b>${O.abbr}</b><span>${O.name} ${O.mascot}</span></div></div>
        <p class="dim">Opponent rating ${O.r} · ${g.home ? 'Home' : 'Away'}${C.recruit.visitThisWeek ? ' · Official visit this weekend: ' + SCHOOLS.find((x) => x.abbr === C.recruit.visitThisWeek).name : ''}</p>
        <div class="row">${inProg ? `<button class="btn big" data-act="resume">RESUME GAME<small>${C.currentMatch.score.us}-${C.currentMatch.score.them} · Q${Math.min(4, C.currentMatch.q)}</small></button>` : `<button class="btn big" data-act="play">PLAY GAME</button>`}<button class="btn ghost" data-act="sim">Sim game</button><button class="btn ghost" data-tab="plan">Weekly plan</button>${C.week.drill ? '' : '<button class="btn ghost" data-act="drill">Extra reps (drill)</button>'}</div></div>`;
    }
    const offers = Object.entries(C.recruit.schools).filter(([, v]) => v.offered).length;
    return `<div class="grid2">${main}${ROSTERS.card(C)}
      <div class="card"><h4>RECRUITING SNAPSHOT</h4><div class="mini-list">${this.topSchools(5).map(({ s, st }) => `<div class="ml"><i style="background:${s.c1}"></i><b>${s.name}</b><span>${st.offered ? '<em class="offer">OFFER</em>' : ''}${C.recruit.committed === s.abbr ? '<em class="commit">COMMITTED</em>' : ''}</span><div class="bar"><div style="width:${st.interest}%"></div></div></div>`).join('')}</div>
        <p class="dim">${offers} offer${offers === 1 ? '' : 's'} · Recruit score ${this.recruitScore(C)} · GPA ${C.life.gpa.toFixed(2)}</p></div>
      <div class="card"><h4>WEEKLY STATUS</h4>${this.meters()}</div>
      <div class="card newsfeed"><h4>NEWS & PRESS</h4><div class="news">${this.newsHTML(8)}</div></div></div>`;
  },
  meters() {
    const L = this.C.life;
    const m = (n, v, max, f) => `<div class="meter"><span>${n}</span><div class="bar"><div style="width:${U.clamp(v / max * 100, 0, 100)}%"></div></div><b>${f || Math.round(v)}</b></div>`;
    return m('Energy', L.energy, 100) + m('Coach Trust', L.coachTrust, 100) + m('Chemistry', this.chemOf(this.C), 100) + m('Brand', L.brand, 100) + (this.C.level === 'nfl' ? '' : m('GPA', L.gpa, 4, L.gpa.toFixed(2))) + m('Skill Points', this.C.player.sp, 30, this.C.player.sp);
  },
  // teammate chemistry (0-100): better catches/throws between you and teammates, harder blocking for you
  chemOf(C) { return Math.round(C.level === 'nfl' && C.pro ? (C.pro.chem || 50) : C.level === 'college' && C.col ? (C.col.chem || 50) : (C.chem || 50)); },
  tab_player() {
    const C = this.C, P = C.player, arch = this.arch(C);
    const keys = POSITIONS[P.pos].key.concat(['STR', 'STA', 'AWR']).filter((k, i, a) => a.indexOf(k) === i);
    const wk = C.week || {}, lifts = [['bench', '🏋', 'BENCH'], ['squat', '🦵', 'SQUAT'], ['sled', '🛷', 'SLED PUSH'], ['clean', '⚡', 'POWER CLEAN'], ['deadlift', '🏗', 'DEADLIFT'], ['tire', '🛞', 'TIRE FLIP'], ['boxjump', '📦', 'BOX JUMPS'], ['ropes', '〰', 'BATTLE ROPES'], ['carry', '🧳', "FARMER'S CARRY"]];
    const wr = `<div class="card weight"><h4>WEIGHT ROOM · ${wk.lifted ? 'DONE THIS WEEK' : '1 SESSION / WEEK'}</h4>${wk.lifted ? `<p class="lift-res">${U.esc(wk.lifted)}</p>` : [0, 3, 6].map((o) => `<div class="ss-row three">${lifts.slice(o, o + 3).map(([k, i, n]) => `<button class="ss-tile" data-lift="${k}" title="${U.esc(this.LIFTS[k].sub)}"><i>${i}</i><b>${n}</b><small>${this.LIFTS[k].focus}</small></button>`).join('')}</div>`).join('')}</div>`;
    return `<div class="grid2">${wr}<div class="card"><h4>ATTRIBUTES · <span class="gold">${P.sp} SKILL POINTS</span></h4>
      <div class="attrs">${keys.map((k) => { const r = P.ratings[k], c = this.upCost(r, k); return `<div class="attr"><span title="${ATTR_NAMES[k]}">${ATTR_NAMES[k]}</span><div class="bar"><div style="width:${r}%"></div></div><b>${r}</b>${LIFT_K.includes(k) ? '<button class="up lift" disabled title="Earned in the weight room">🏋</button>' : `<button class="up" data-up="${k}" ${P.sp < c || r >= 99 ? 'disabled' : ''}>+<small>${c}</small></button>`}</div>`; }).join('')}</div></div>
      <div class="card"><h4>ARCHETYPE & ABILITY TREE</h4><p><b>${arch.name}</b> — ${arch.d}</p>
      ${this.abilList(C).map((a) => { const own = P.abilities.includes(a.name), cost = this.abilCost(C), req = this.abilReq(C), ok = P.sp >= cost && this.ovr(C) >= req;
        return `<div class="abil ${own ? '' : 'locked'}">${a.name}<small>${a.d}${own ? ' · EQUIPPED' : ` · needs ${req} OVR · ${cost} SP`}</small>${own ? '' : `<button class="btn sm ${ok ? 'gold' : 'ghost'}" data-abil="${U.esc(a.name)}" ${ok ? '' : 'disabled'}>Unlock</button>`}</div>`; }).join('')}
      <p class="dim">Story decisions can also teach you new abilities. Every ability you own is active in games.</p>
      <h4 style="margin-top:18px">HOW TO EARN SKILL POINTS</h4><p class="dim">Game grades, wins, practice hours and extra-rep drills. Upgrade cost rises with the rating (1 → 8 SP).</p></div></div>`;
  },
  tab_recruit() {
    const C = this.C, rs = this.recruitScore(C);
    const rows = SCHOOLS.map((s) => ({ s, st: C.recruit.schools[s.abbr] })).sort((a, b) => (b.st.offered - a.st.offered) || (b.st.interest - a.st.interest));
    const canVisit = C.phase === 'hs-season' || C.phase === 'hs-offseason';
    return `<div class="card"><h4>MY RECRUITMENT</h4><p class="dim">Recruit score <b>${rs}</b> (${U.stars(this.starsFor(rs))}) · Official visits used ${C.recruit.visits}/5${C.recruit.visitThisWeek ? ' · visit booked this week' : ''} · Committed: <b>${C.recruit.committed ? SCHOOLS.find((x) => x.abbr === C.recruit.committed).name : '—'}</b></p>
      <p class="dim">NIL offers are first-season packages (school revenue share + collective money), sized to the 2025-26 market for your star rating and position. A program has to offer before it puts money on the table.</p>
      <div class="rtable nilcol"><div class="rh"><span>School</span><span>Prestige</span><span>Interest</span><span>Status</span><span>NIL offer</span><span></span></div>
      ${rows.map(({ s, st }) => `<div class="rr"><span><i style="background:${s.c1};border-color:${s.c2}"></i><b>${s.name}</b><small>${s.mi} mi · Academics ${'A+ABCD'[5 - s.ac] || 'B'}</small></span>
        <span class="gold">${U.stars(Math.min(5, s.p - (s.p > 5 ? 1 : 0)))}</span><span><div class="bar"><div style="width:${st.interest}%"></div></div>${Math.round(st.interest)}</span>
        <span>${C.recruit.committed === s.abbr ? '<em class="commit">COMMITTED</em>' : st.offered ? '<em class="offer">OFFERED</em>' : rs >= this.reqScore(s.p) ? 'Watching' : 'Need ' + this.reqScore(s.p) + ' RS'}${st.visited ? ' · visited' : ''}</span>
        <span class="nilv">${st.offered ? (() => { const o = NIL.hsOffer(C, s, st.interest); return `<b>${NIL.fmt(o.total)}</b><small>${NIL.fmt(o.rev)} rev share · ${NIL.fmt(o.nil)} NIL</small>`; })() : '<small class="dim">—</small>'}</span>
        <span>${canVisit && !st.visited && st.interest >= 40 && C.recruit.visits < 5 && !C.recruit.visitThisWeek ? `<button class="btn sm" data-visit="${s.abbr}">Official visit</button>` : ''}
        ${st.offered && C.recruit.committed !== s.abbr ? `<button class="btn sm gold" data-commit="${s.abbr}">Commit</button>` : ''}${C.recruit.committed === s.abbr ? '<button class="btn sm ghost" data-decommit="1">Decommit</button>' : ''}</span></div>`).join('')}</div></div>`;
  },
  tab_plan() {
    const C = this.C, p = C.plan, tot = Object.values(p).reduce((a, b) => a + b, 0), max = C.level === 'college' ? 24 : 20;
    const rows = C.level === 'college' ? [['train', 'Training', 'Skill points (≈0.45 per hr), costs energy'], ['film', 'Film Study', '+AWR next game, small SP'], ['study', 'Academics', 'GPA — below 2.0 = ineligible'], ['brand', 'NIL & Brand', 'Brand → weekly NIL income'], ['team', 'Team & Coaches', 'Chemistry + coach trust (depth chart)'], ['rest', 'Rest & Recovery', 'Energy (stamina in games)']] : [['train', 'Practice / Training', 'Skill points (≈0.6 per hr), costs energy'], ['film', 'Film Study', '+AWR next game, small SP'], ['study', 'Academics', 'GPA (eligibility & academic schools)'], ['recruit', 'Recruiting', 'Calls & camps: interest + brand'], ['rest', 'Rest & Recovery', 'Energy (stamina in games)']];
    return `<div class="card"><h4>WEEKLY PLAN · ${tot}/${max} HOURS</h4><p class="dim">Applied when the week's game is finished. Your plan carries over week to week.</p>
      ${rows.map(([k, n, d]) => `<div class="plan"><div><b>${n}</b><small>${d}</small></div><button class="btn sm ghost" data-plan="${k}:-1">−</button><b class="pv">${p[k]}</b><button class="btn sm ghost" data-plan="${k}:1">+</button></div>`).join('')}
      <div style="margin-top:14px">${this.meters()}</div></div>`;
  },
  tab_sched() {
    const s = this.C.season;
    return `<div class="card"><h4>2026 CBC CADETS</h4><div class="sched">${s.schedule.map((g, i) => { const O = HS_OPPS[g.o]; return `<div class="sg ${i === s.gi && !s.over ? 'cur' : ''}"><span>${U.esc(g.label)}</span><b>${g.home ? 'vs' : '@'} ${O.name}</b><span>${g.res ? `<em class="${g.res.w ? 'w' : 'l'}">${g.res.w ? 'W' : 'L'} ${g.res.us}-${g.res.them}</em> · grade ${g.res.grade}` : (s.over && i > s.gi ? '—' : '')}</span></div>`; }).join('')}</div></div>`;
  },
  tab_mates() { return TEAMSTATS.tab(this.C); },
  tab_stats() {
    const C = this.C, st = C.stats.season, pos = C.player.pos;
    const line = this.statLine(pos, st) || 'No stats yet.';
    return `<div class="card"><h4>SEASON TOTALS</h4><p class="statline">${line}</p><h4>GAME LOG</h4>
      <div class="sched">${C.stats.games.map((g) => `<div class="sg"><span>${U.esc(g.label)}</span><b>${g.opp} · ${g.w ? 'W' : 'L'} ${g.us}-${g.them}</b><span>${this.statLine(pos, g.st) || '—'} · grade ${g.grade}</span></div>`).join('') || '<div class="dim">—</div>'}</div></div>`;
  },
  tab_save() {
    const C = this.C;
    const pb = (k, v, n) => `<button class="btn sm ${PREFS.d[k] === v ? '' : 'ghost'}" data-pref="${k}:${v}">${n}</button>`;
    const opt = (k, v, n) => `<button class="btn sm ${C.settings[k] === v ? '' : 'ghost'}" data-set="${k}:${v}">${n}</button>`;
    return `<div class="grid2"><div class="card"><h4>SAVE GAME</h4><p class="dim">Auto-saves to your account (<b>${U.esc((ACCOUNT.user && ACCOUNT.user.email) || '')}</b>) as you play — at most every 10 seconds, and immediately when you leave.</p>
      <div class="row"><button class="btn" data-save="1">Save slot 1</button><button class="btn" data-save="2">Save slot 2</button><button class="btn" data-save="3">Save slot 3</button><button class="btn" data-save="4">Save slot 4</button><button class="btn" data-save="5">Save slot 5</button></div>
      <div class="row"><button class="btn ghost" data-act="export">Export save file</button><button class="btn ghost" data-act="import">Import save file</button></div>
      <div class="row"><button class="btn ghost" data-act="title">Save &amp; quit to title</button></div></div>
      <div class="card"><h4>SETTINGS</h4><p>Difficulty</p><div class="row">${Object.keys(DIFFICULTY).map((d) => opt('difficulty', d, d)).join('')}</div>
      <p>Game style</p><div class="row">${opt('style', 'moments', 'Key Moments')}${opt('style', 'full', 'Every Snap')}</div>
      <div class="row"><button class="btn ghost" data-act="controls">Controls</button><button class="btn ghost" data-act="tutorial">Replay interactive tutorial</button></div></div>
      <div class="card"><h4>GAMEPLAY PRESENTATION</h4>
      <p>Camera</p><div class="row">${Object.entries(CAMERAS).map(([k, v]) => `<button class="btn sm ${PREFS.d.camera === k ? '' : 'ghost'}" data-pref="camera:${k}">${v.name}</button>`).join('')}</div>
      <p>Instant replays after big plays</p><div class="row">${pb('autoReplay', true, 'On')}${pb('autoReplay', false, 'Off')}</div>
      <p>PA announcer / referee mic (browser speech)</p><div class="row">${pb('announcer', true, 'On')}${pb('announcer', false, 'Off')}</div>
      <p>HUD</p><div class="row">${pb('hud', 'full', 'Full')}${pb('hud', 'minimal', 'Minimal')}</div>
      <p>Player models${typeof P3D !== 'undefined' && P3D.supported() ? (P3D.soft ? ' · <span class="dim">software graphics detected (Auto uses 2D)</span>' : '') : ' · <span class="dim">3D needs WebGL (using 2D)</span>'}</p><div class="row">${pb('models', 'auto', 'Auto')}${pb('models', 'high', 'High (3D)')}${pb('models', 'performance', 'Performance (3D)')}${pb('models', '2d', 'Classic 2D')}</div>
      <p>Volume ${Math.round(AUDIO.vol * 100)}%${AUDIO.on ? '' : ' (muted — M)'}</p><div class="row"><button class="btn sm ghost" data-pref="vol:${Math.max(0, AUDIO.vol - 0.1).toFixed(2)}">−</button><button class="btn sm ghost" data-pref="vol:${Math.min(1, AUDIO.vol + 0.1).toFixed(2)}">+</button><button class="btn sm ghost" data-pref="mute:1">${AUDIO.on ? 'Mute' : 'Unmute'}</button></div></div></div>`;
  },
  statLine(pos, s) {
    if (!s) return '';
    const n = (k) => s[k] || 0;
    if (pos === 'QB') return `${n('comp')}/${n('passAtt')} · ${n('passYds')} yds · ${n('passTD')} TD · ${n('int')} INT · ${n('rushAtt')} car ${n('rushYds')} yds ${n('rushTD')} TD`;
    if (pos === 'HB') return `${n('rushAtt')} car · ${n('rushYds')} yds · ${n('rushTD')} TD · ${n('rec')} rec ${n('recYds')} yds · ${n('fumbles')} fum`;
    if (pos === 'WR') return `${n('rec')} rec (${n('targets')} tgt) · ${n('recYds')} yds · ${n('recTD')} TD`;
    if (pos === 'K') return `FG ${n('fgMade')}/${n('fgAtt')} · long ${n('fgLong')} · XP ${n('xpMade')}/${n('xpAtt')}`;
    return `${n('tackles')} tkl · ${n('tfl')} TFL · ${n('sacks')} sacks · ${n('ints')} INT · ${n('pd')} PD · ${n('ff')} FF`;
  },
  statGrade(pos, s) {
    const n = (k) => s[k] || 0; let g;
    if (pos === 'QB') g = 50 + n('passYds') * 0.06 + n('passTD') * 7 - n('int') * 10 + n('rushYds') * 0.08 + n('rushTD') * 6 + (n('passAtt') ? (n('comp') / n('passAtt') - 0.55) * 40 : 0);
    else if (pos === 'HB') g = 50 + n('rushYds') * 0.12 + n('rushTD') * 7 + n('recYds') * 0.1 - n('fumbles') * 12;
    else if (pos === 'WR') g = 50 + n('recYds') * 0.15 + n('recTD') * 8 + n('rec') * 1.5;
    else if (pos === 'DE') g = 50 + n('tackles') * 3 + n('sacks') * 10 + n('tfl') * 5 + n('ff') * 8;
    else if (pos === 'LB') g = 50 + n('tackles') * 2.5 + n('tfl') * 4 + n('sacks') * 8 + n('ints') * 14 + n('pd') * 5;
    else if (pos === 'CB') g = 55 + n('pd') * 6 + n('ints') * 15 + n('tackles') * 1.5;
    else g = 55 + n('fgMade') * 6 - (n('fgAtt') - n('fgMade')) * 10 + n('xpMade') - (n('xpAtt') - n('xpMade')) * 6 + n('fgLong') * 0.2;
    return U.clamp(Math.round(g), 0, 100);
  },
  topSchools(n) { const C = this.C; return SCHOOLS.map((s) => ({ s, st: C.recruit.schools[s.abbr] })).sort((a, b) => b.st.interest - a.st.interest).slice(0, n); },
  bumpAll(v) { for (const k in this.C.recruit.schools) this.C.recruit.schools[k].interest = U.clamp(this.C.recruit.schools[k].interest + v, 0, 100); },
  checkAbility() {
    const C = this.C; if (!C.player.abilities.length && this.ovr(C) >= 80) { const a = this.arch(C).ab.name; C.player.abilities.push(a); this.news('ABILITY UNLOCKED: ' + a); UI.toast('Ability unlocked: ' + a); }
  },

  // ---------------- games ----------------
  pregameStory() {
    const C = this.C, g = C.season.schedule[C.season.gi];
    if (g.rival && !C.story.seen['rival' + C.season.gi]) { C.story.queue.push('rival'); C.story.seen['rival' + C.season.gi] = 1; }
    if (g.senior && !C.story.seen.senior) C.story.queue.push('senior');
    if (g.t === 'po' && !C.story.seen.playoffs) C.story.queue.push('playoffs');
  },
  playGame(resume) {
    const C = this.C; this.pregameStory();
    const go = () => MATCH.start(C, C.season.gi, resume, (M) => this.postGame(M));
    if (C.story.queue.length) this.showStory(go); else go();
  },
  simGame() {
    const C = this.C; this.pregameStory();
    const go = () => { const M = MATCH.simWhole(C, C.season.gi); M.stats = this.paceStats(C, M.stats); M.simmed = true; C.currentMatch = null; this.postGame(M); };
    if (C.story.queue.length) this.showStory(go); else go();
  },
  letter(g) { return g >= 93 ? 'A+' : g >= 87 ? 'A' : g >= 80 ? 'B+' : g >= 73 ? 'B' : g >= 65 ? 'C+' : g >= 58 ? 'C' : g >= 50 ? 'D' : 'F'; },
  // expected grade for games you don't play, driven by your ranking/OVR (can go up OR down)
  rankGrade(C) { return U.clamp(54 + (this.ovr(C) - 64) * 0.9 + (C.player.stars - 3) * 3 + (C.tape - 60) * 0.3 + ((C.lastPlayed || 65) - 65) * 0.35 + ((C.life.energy || 80) - 70) * 0.08, 30, 94); },
  fakeStats(pos, g) {
    const n = (g - 55) / 10, r = (a, b) => Math.max(0, Math.round(a + U.gauss() * b));
    if (pos === 'QB') { const att = r(24, 5), comp = Math.min(att, r(att * (0.55 + n * 0.035), 2)), car = r(5 + n, 2); return { passAtt: att, comp, passYds: r(comp * (10.5 + n * 0.8), 25), passTD: r(1.1 + n * 0.55, 0.8), int: r(0.9 - n * 0.25, 0.7), rushAtt: car, rushYds: r(car * (3.6 + n * 0.6), 10), rushTD: r(0.2 + n * 0.15, 0.4) }; }
    if (pos === 'HB') { const car = r(15 + n, 3), rec = r(2, 1); return { rushAtt: car, rushYds: r(car * (4 + n * 0.8), 15), rushTD: r(0.6 + n * 0.4, 0.7), rec, targets: rec + r(1, 1), recYds: r(rec * 8, 6), fumbles: U.chance(0.06 - n * 0.01) ? 1 : 0 }; }
    if (pos === 'WR') { const rec = r(3.5 + n * 1.1, 1.3); return { rec, targets: rec + r(2.5, 1), recYds: r(rec * (11 + n * 1.4), 12), recTD: r(0.35 + n * 0.3, 0.6) }; }
    if (pos === 'DE') { return { tackles: r(3 + n * 0.8, 1.2), sacks: r(0.4 + n * 0.35, 0.6), tfl: r(0.7 + n * 0.3, 0.6), ff: U.chance(0.06 + n * 0.02) ? 1 : 0 }; }
    if (pos === 'LB') { return { tackles: r(6 + n * 1.3, 2), tfl: r(0.6 + n * 0.3, 0.6), sacks: r(0.2 + n * 0.2, 0.4), ints: U.chance(0.06 + n * 0.03) ? 1 : 0, pd: r(0.3 + n * 0.2, 0.5) }; }
    if (pos === 'CB') { return { tackles: r(3 + n * 0.5, 1.2), pd: r(0.7 + n * 0.4, 0.7), ints: U.chance(0.1 + n * 0.05) ? 1 : 0 }; }
    const att = U.randi(0, 3), made = Math.min(att, r(att * (0.65 + n * 0.08), 0.5)), xp = U.randi(2, 6);
    return { fgAtt: att, fgMade: made, fgLong: made ? U.randi(25, 38 + Math.round(n * 4)) : 0, xpAtt: xp, xpMade: xp - (U.chance(0.08) ? 1 : 0) };
  },
  // weight room: an animated lift session raises Strength (and your position's power rating) — no skill points
  // weight room: one session a week, nine lifts on five minigame types
  LIFTS: {
    bench: { type: 'timing', anim: 'bench', rounds: 6, label: 'PRESS', title: 'BENCH PRESS', sub: 'Stop the needle in the window to drive each rep.', focus: 'Strength' },
    squat: { type: 'timing', anim: 'squat', rounds: 6, label: 'DRIVE', title: 'BACK SQUAT', sub: 'Hit the window to drive out of the hole.', focus: 'Strength' },
    sled: { type: 'mash', anim: 'sled', dur: 4, keys: ['KeyA', 'KeyD'], title: 'SLED PUSH', sub: 'Alternate A and D to drive the sled 20 yards.', focus: 'Strength' },
    clean: { type: 'hold', anim: 'clean', rounds: 5, speed: 0.8, label: 'catch it', title: 'POWER CLEAN', sub: 'Hold SPACE through the pull, release in the green to catch the bar on your shoulders.', focus: 'Strength · explosive' },
    deadlift: { type: 'balance', anim: 'deadlift', dur: 8, title: 'DEADLIFT', sub: 'Lock it out and keep the bar level with A / D as the load shifts.', focus: 'Strength' },
    tire: { type: 'hold', anim: 'tire', rounds: 4, speed: 0.6, label: 'flip it', title: 'TIRE FLIP', sub: 'Hold SPACE to drive the tire up, release in the green to flip it over.', focus: 'Strength · contact', sec: ['TRK', 'BTK', 'PMV', 'HPW'] },
    boxjump: { type: 'rhythm', anim: 'boxjump', n: 14, gap: 0.75, keys: ['Space'], title: 'BOX JUMPS', sub: 'Jump on the beat — SPACE as each marker hits the line. The box gets taller.', focus: 'Jumping · Accel', trains: ['JMP', 'ACC'] },
    ropes: { type: 'rhythm', anim: 'ropes', n: 22, gap: 0.42, keys: ['ArrowUp', 'ArrowDown'], alt: true, title: 'BATTLE ROPES', sub: 'Alternate ↑ and ↓ on the beat and keep the waves going.', focus: 'Stamina', trains: ['STA'] },
    carry: { type: 'balance', anim: 'carry', dur: 9, title: "FARMER'S CARRY", sub: 'Walk the heavy handles 30 yards — A / D to stay balanced.', focus: 'Strength · grip' },
  },
  lift(kind) {
    const C = this.C; C.week = C.week || {}; if (C.week.lifted) return;
    const D = Object.assign({}, this.LIFTS[kind]); D.kicker = 'WEIGHT ROOM';
    const col = (LEVEL_MOD(C) === COLLEGE && COLLEGE_BY[C.col.abbr] ? COLLEGE_BY[C.col.abbr].c1 : C.level === 'nfl' && NFL_BY[C.pro.team] ? NFL_BY[C.pro.team].c1 : CBC.c1);
    ARCADE.run(D, col, ({ score }) => {
      const R = C.player.ratings, P = C.player, old = C.level === 'nfl' && C.pro && C.pro.age >= 31;
      const lines = [], cond = D.trains;   // conditioning lifts train their own attribute instead of strength
      if (cond) {
        let g = score >= 92 ? 2 : score >= 72 ? 1 : score >= 45 && U.chance(0.35) ? 1 : 0; if (R[cond[0]] >= 90 && g && U.chance(0.5)) g--; if (old && g) g--;
        if (g) { R[cond[0]] = Math.min(99, R[cond[0]] + g); lines.push(`${ATTR_NAMES[cond[0]]} +${g}`); }
        if (cond[1] && score >= 88 && R[cond[1]] != null) { R[cond[1]] = Math.min(99, R[cond[1]] + 1); lines.push(`${ATTR_NAMES[cond[1]]} +1`); }
      } else {
        let g = score >= 88 ? 2 : score >= 65 ? 1 : score >= 40 && U.chance(0.4) ? 1 : 0;
        if (R.STR >= 88 && g && U.chance(0.5)) g--; if (old && g) g--;
        if (g) { R.STR = Math.min(99, R.STR + g); lines.push(`Strength +${g}`); }
        const sec = LIFT_K.filter((k) => k !== 'STR' && POSITIONS[P.pos].key.includes(k) && (!D.sec || D.sec.includes(k)));
        if (sec.length && score >= 75) { const k = U.pick(sec); R[k] = Math.min(99, R[k] + 1); lines.push(`${ATTR_NAMES[k]} +1`); }
      }
      C.life.energy = U.clamp(C.life.energy - 6, 0, 100);
      C.week.lifted = (lines.join(' · ') || 'No gains this time — chase the green window next week') + ` (drill ${score})`;
      this.checkAbility && this.checkAbility(); SAVE.autosave(C); LEVEL_MOD(C).hub('player');
    });
  },
  // passing-TD pace governor: ~60 is a college ceiling (50 in the NFL); the closer you push it, the more defenses sell out to stop you
  // Record-pace governor (every position): when you're on pace for a season nobody has ever had at this level, the rest
  // of the schedule game-plans for you — better opponents' effort, double teams / slide protection, coverage rolled
  // your way. f: 0 = normal, ~1 = record pace, up to 1.6.
  PACE_CAPS: {   // roughly the single-season records (NFL / FBS)
    QB: { k: 'passTD', nfl: 55, col: 60, n: 'TD passes' }, HB: { k: 'rushYds', nfl: 2105, col: 2628, n: 'rushing yards' }, WR: { k: 'recYds', nfl: 1964, col: 2211, n: 'receiving yards' },
    DE: { k: 'sacks', nfl: 22.5, col: 24, n: 'sacks' }, LB: { k: 'tackles', nfl: 214, col: 211, n: 'tackles' }, CB: { k: 'ints', nfl: 14, col: 14, n: 'interceptions' },
  },
  paceGov(C) {
    const g = (C.stats && C.stats.games) || []; if (g.length < 2) return { f: 0 };
    const P = this.PACE_CAPS[C.player.pos]; if (!P) return { f: 0 };
    let tot = g.reduce((a, x) => a + ((x.st && x.st[P.k]) || 0), 0);
    if (C.player.pos === 'LB') { const sk = g.reduce((a, x) => a + ((x.st && x.st.sacks) || 0), 0); tot = Math.max(tot, sk / 22 * 214); }   // a pass-rushing backer is governed on sacks too
    const n = ((C.season && C.season.schedule) || []).filter((x) => x.t !== 'bye').length || 12;
    const pace = tot / g.length * n, cap = C.level === 'nfl' ? P.nfl : P.col;
    const f = U.clamp((Math.max(tot, pace) - cap * 0.72) / (cap * 0.35), 0, 1.6);
    if (f > 0.3 && C.season && !C.season.govNote) { C.season.govNote = true; this.news(`<b>SCOUTING:</b> You're on pace for ${Math.round(pace)} ${P.n}. Every opponent left on the schedule is building its game plan around you.`); }
    return { f, pace, td: tot, cap };
  },
  // prices climb with your OVR, your years in, and every repeat purchase (investments stay at face value)
  priceOf(C, it) {
    if (it.id === 'cinvest') return it.cost;
    const n = (C.buys && C.buys[it.id]) || 0, yrs = C.level === 'nfl' ? (C.pro && C.pro.exp) || 0 : (C.col && C.col.seasons) || 0;
    const m = (1 + Math.max(0, this.ovr(C) - 60) * 0.035) * Math.pow(1.3, n) * (1 + yrs * 0.12);
    return it.kind === 'perm' || it.once ? it.cost * m : Math.round(it.cost * m * 1000) / 1000;
  },
  bought(C, it) { C.buys = C.buys || {}; C.buys[it.id] = (C.buys[it.id] || 0) + 1; },
  // start of every season (HS, college, NFL): how much do you want to play?
  seasonStyle(C, done) {
    const s = C.season, curStyle = C.settings.style || 'moments', curShow = !!s.showcase;
    const tile = (k, ic, n, on) => `<button class="ss-tile ${on ? 'on' : ''}" data-ss="${k}"><i>${ic}</i><b>${n}</b></button>`;
    const html = () => `<div class="story ss"><div class="kicker">${C.level === 'nfl' ? 'NFL SEASON ' + s.year : C.level === 'college' ? 'COLLEGE SEASON ' + (s.year || '') : 'SENIOR SEASON'}</div><h2>HOW DO YOU WANT TO PLAY?</h2>
      <div class="ss-row">${tile('all', '🏈', 'Every Game', !this._ssShow)}${tile('show', '⭐', '5 Big Games', this._ssShow)}</div>
      <div class="ss-row">${tile('moments', '⚡', 'Key Moments', this._ssStyle === 'moments')}${tile('full', '🎮', 'Every Snap', this._ssStyle === 'full')}</div>
      <div class="choices"><button class="btn gold big" data-m="go">LET'S GO</button></div></div>`;
    this._ssShow = curShow; this._ssStyle = curStyle;
    const click = (m) => {
      if (m === 'go') {
        UI.closeModal(); C.settings.style = this._ssStyle; s.styleSet = true; s.showcase = this._ssShow;
        const reg = s.schedule.map((g, i) => ({ g, i })).filter((x) => x.g.t !== 'bye' && x.g.t !== 'po' && !x.g.res);
        const pick = new Set(); if (this._ssShow) { const n = reg.length; [0, 0.25, 0.5, 0.75, 1].forEach((f) => { const x = reg[Math.round(f * (n - 1))]; if (x) pick.add(x.i); }); }
        reg.forEach((x) => { x.g.play = !this._ssShow || pick.has(x.i); });
        if (C.level === 'hs' || !C.level) { C.settings.season = this._ssShow ? 'showcase' : 'full'; s.schedule.forEach((g, i) => { if (!g.res) g.play = !this._ssShow || [0, 4, 6, 13, 14].includes(i); }); }
        SAVE.autosave(C); return done();
      }
    };
    UI.modal(html(), click);
    const root = document.querySelector('.ss'); if (root) root.parentElement.addEventListener('click', (e) => {
      const b = e.target.closest('[data-ss]'); if (!b) return; const k = b.dataset.ss;
      if (k === 'all' || k === 'show') this._ssShow = k === 'show'; else this._ssStyle = k;
      root.querySelectorAll('[data-ss]').forEach((x) => { const v = x.dataset.ss; x.classList.toggle('on', v === (this._ssShow ? 'show' : 'all') || v === this._ssStyle); });
    });
  },
  // simmed games follow the pace you've set in games you actually played (stochastic rounding keeps rare stats rare)
  paceStats(C, st) {
    const pl = ((C.stats && C.stats.games) || []).filter((g) => !g.auto && !g.sim && g.st && Object.keys(g.st).length);
    if (!pl.length) return st;
    const w = Math.min(0.85, 0.5 + pl.length * 0.08), keys = new Set(Object.keys(st)), out = {};
    pl.forEach((g) => Object.keys(g.st).forEach((k) => keys.add(k)));
    const sr = (v) => { const f = Math.floor(v); return Math.max(0, f + (Math.random() < v - f ? 1 : 0)); };
    for (const k of keys) {
      if (/Lng$|fgLong/.test(k)) { out[k] = st[k] || 0; continue; }
      const avg = pl.reduce((a, g) => a + (g.st[k] || 0), 0) / pl.length;
      out[k] = sr(w * avg * (0.7 + Math.random() * 0.6) + (1 - w) * (st[k] || 0));
    }
    const cap = (a, b) => { if (out[a] != null && out[b] != null) out[a] = Math.min(out[a], out[b]); };
    cap('comp', 'passAtt'); cap('rec', 'targets'); cap('fgMade', 'fgAtt'); cap('xpMade', 'xpAtt');
    for (const [l, y] of [['passLng', 'passYds'], ['rushLng', 'rushYds'], ['recLng', 'recYds']]) if (out[l] != null) out[l] = Math.min(out[l], out[y] || 0);
    if (out.passTD) { const gv = this.paceGov(C); if (gv.f > 0) out.passTD = Math.round(out.passTD * (1 - 0.35 * Math.min(1, gv.f))); if (gv.td >= gv.cap) out.passTD = Math.min(out.passTD, 1); }
    return out;
  },
  // shared bookkeeping after any HS game (played, simmed or auto)
  applyGame(M, grade, auto) {
    const C = this.C, s = C.season, g = s.schedule[s.gi];
    const win = M.score.us > M.score.them;
    C.tape = auto ? C.tape * 0.75 + grade * 0.25 : C.tape * 0.6 + grade * 0.4;
    if (!auto) C.lastPlayed = grade;
    if (win) s.w++; else s.l++;
    g.res = { w: win, us: M.score.us, them: M.score.them, grade, auto: !!auto };
    for (const k in M.stats) { if (/Lng$|fgLong/.test(k)) C.stats.season[k] = Math.max(C.stats.season[k] || 0, M.stats[k]); else C.stats.season[k] = (C.stats.season[k] || 0) + M.stats[k]; }
    TEAMSTATS.game(C, M); HSDEPTH.afterGame(C, grade);
    C.stats.games.push({ label: g.label, opp: HS_OPPS[g.o].abbr, w: win, us: M.score.us, them: M.score.them, st: M.stats, grade, auto: !!auto, sim: !!M.simmed });
    const sp = Math.round(grade / 20) + (win ? 1 : 0) - (auto ? 1 : 0);
    C.player.sp += Math.max(1, sp); C.life.coachTrust = U.clamp(C.life.coachTrust + (grade - 62) / 6, 0, 100);
    const wk = this.processWeek(grade);
    C.player.stars = this.starsFor(this.recruitScore(C));
    const last = s.gi >= s.schedule.length - 1;
    if (g.t === 'po' && !win) s.over = true;
    else if (last) { s.over = true; if (g.final && win) s.champion = true; }
    else s.gi++;
    if (s.over) { C.phase = 'hs-offseason'; this.news(s.champion ? 'CBC wins the Class 6 state championship!' : 'Season over. Final record ' + s.w + '-' + s.l + '.'); }
    C.week = { filmBoost: C.week.filmBoost }; C.currentMatch = null;
    return { win, sp: Math.max(1, sp), wk, g };
  },
  // weeks you don't play in Showcase mode: CBC's result is simulated and you get a ranking-driven stat line
  autoWeeks() {
    const C = this.C, s = C.season, out = [];
    while (!s.over && s.schedule[s.gi].play === false) {
      const g = s.schedule[s.gi], beforeT = C.tape;
      const M = MATCH.simWhole(C, s.gi); C.currentMatch = null;
      const grade = U.clamp(Math.round(this.rankGrade(C) + U.gauss() * 10 + (M.score.us > M.score.them ? 2 : -3)), 15, 99);
      M.stats = this.paceStats(C, this.fakeStats(C.player.pos, grade));
      const r = this.applyGame(M, grade, true);
      out.push({ label: g.label, opp: HS_OPPS[g.o].name, res: `${r.win ? 'W' : 'L'} ${M.score.us}-${M.score.them}`, line: this.statLine(C.player.pos, M.stats), grade, d: C.tape - beforeT });
    }
    return out;
  },
  postGame(M) {
    const C = this.C, s = C.season, pos = C.player.pos;
    const win = M.score.us > M.score.them, g0 = s.schedule[s.gi];
    const played = M.grades.length, avg = played ? M.grades.reduce((a, b) => a + b, 0) / played : null;
    const sg = this.statGrade(pos, M.stats);
    let grade = avg != null ? 0.62 * avg + 0.38 * sg : sg;
    grade += win ? 4 : -3; if (g0.t === 'po') grade += win ? 2 : 0; if (C.week.rivalHype && !win) grade -= 4;
    grade = U.clamp(Math.round(grade), 0, 100);
    const oldStars = C.player.stars, oldTape = C.tape, oldRank = this.rank(C);
    const r = this.applyGame(M, grade, false), g = r.g;
    const autos = this.autoWeeks();
    if (!s.over) STORY.queue(C, 'hs', U.chance(0.4) ? 2 : 1);
    SAVE.autosave(C);
    const letter = this.letter(grade);
    const starTxt = C.player.stars > oldStars ? `<em class="up">▲ NOW ${U.stars(C.player.stars)}</em>` : C.player.stars < oldStars ? `<em class="dn">▼ NOW ${U.stars(C.player.stars)}</em>` : U.stars(C.player.stars);
    const autoCard = autos.length ? `<div class="card"><h4>AROUND YOUR SEASON · GAMES SIMULATED</h4><div class="sched">${autos.map((a) => `<div class="sg"><span>${U.esc(a.label)}</span><b>vs ${U.esc(a.opp)} · ${a.res}</b><span>${a.line} · <b>${this.letter(a.grade)}</b> <em class="${a.d >= 0 ? 'up' : 'dn'}">${a.d >= 0 ? '▲' : '▼'} tape ${Math.abs(a.d).toFixed(1)}</em></span></div>`).join('')}</div></div>` : '';
    UI.render(`<div class="page post"><div class="kicker">${U.esc(g.label)} · FINAL${M.ot ? ' / OT' : ''}</div>
      <div class="final"><div class="mu-t" style="--tc:${CBC.c1}"><b>CBC</b><span>${M.score.us}</span></div><div class="mu-vs">${win ? 'WIN' : 'LOSS'}</div><div class="mu-t" style="--tc:${M.oppCol[0]}"><b>${M.oppAbbr}</b><span>${M.score.them}</span></div></div>
      <div class="grid2"><div class="card"><h4>YOUR GAME</h4><p class="statline">${this.statLine(pos, M.stats) || 'No stats'}</p>
        <div class="grade-big">${letter}<small>GAME GRADE ${grade}${played ? ' · ' + played + ' moments played' : ' · simulated'}</small></div></div>
        <div class="card"><h4>RECRUITING IMPACT</h4>
          <p>Tape score ${Math.round(oldTape)} → <b>${Math.round(C.tape)}</b><br>Stars: ${starTxt}<br>Position rank #${oldRank} → <b>#${this.rank(C)}</b><br>Skill points +${r.sp}${r.wk.sp ? ' (+' + r.wk.sp + ' practice)' : ''}</p>
          <div class="news">${r.wk.lines.slice(0, 6).map((l) => `<div>${l}</div>`).join('')}</div></div></div>
      ${autoCard}
      <div class="row end"><button class="btn big" id="cont">CONTINUE</button></div></div>`);
    // press release + weekly coach meeting cutscene
    const P = C.player, opp = HS_OPPS[g.o];
    this.release(`CBC ${win ? 'tops' : 'falls to'} ${opp.name} ${Math.max(M.score.us, M.score.them)}-${Math.min(M.score.us, M.score.them)}${grade >= 85 ? '; ' + P.last + ' stars' : ''}`,
      `${P.first} ${P.last} (${P.pos}, #${P.num}) finished with ${this.statLine(pos, M.stats) || 'limited stats'} as the Cadets ${win ? 'improved' : 'fell'} to ${s.w}-${s.l}. ${U.stars(C.player.stars)} recruit, tape score ${Math.round(C.tape)}.`, CUTSCENE.quote(grade, 'CBC coach Hollis'));
    const nextG = s.over ? null : s.schedule[s.gi];
    document.getElementById('cont').onclick = () => { this.tab = 'home'; if (M.liveSnaps) CUTSCENE.coachMeeting(C, { grade, line: this.statLine(pos, M.stats), next: nextG ? HS_OPPS[nextG.o].name : null }, () => this.hub()); else this.hub(); };
  },
  gameCtx(C, gi) {
    const g = C.season.schedule[gi], O = HS_OPPS[g.o];
    return { us: { abbr: 'CBC', name: CBC.name, mascot: 'Cadets', c1: CBC.c1, c2: CBC.c2, r: CBC.rating }, them: { abbr: O.abbr, name: O.name, mascot: O.mascot, c1: O.c1, c2: O.c2, r: O.r },
      home: g.home, label: g.label, po: g.t === 'po', rival: !!g.rival, homeP: 2, level: 'hs', qlen: 720, kickFrom: 40, tb: 20, role: HSDEPTH.role(C) };
  },
  processWeek(grade) {
    const C = this.C, p = C.plan, L = C.life, lines = [];
    const sp = Math.round(p.train * 0.38 + p.film * 0.12); C.player.sp += sp;
    L.energy += -p.train * 1.4 - 10 + p.rest * 5 + 12; L.gpa += (p.study - 4) * 0.025; L.brand += p.recruit * 0.6;
    C.week.filmBoost = Math.round(p.film * 0.8);
    if (p.film === 0) { L.coachTrust -= 4; lines.push('<b>Film:</b> you skipped film all week and Coach noticed. Coach Trust −4'); } else if (p.film === 1) { L.coachTrust -= 1.5; lines.push('Coach wants to see you in the film room more. Coach Trust −1.5'); }
    if (L.energy < 35) lines.push('You look worn down. Consider more rest hours.');
    if (L.gpa < 2.3) lines.push('<b>Eligibility warning:</b> core GPA below 2.3.');
    // recruiting
    const rs = this.recruitScore(C), stars = this.starsFor(rs);
    const visit = C.recruit.visitThisWeek;
    const top = this.topSchools(8).map((x) => x.s.abbr);
    for (const s of SCHOOLS) {
      const st = C.recruit.schools[s.abbr];
      const gap = stars - (s.p - 1);
      let d = (grade - 62) * 0.26 * st.need + (gap >= 0 ? Math.min(gap, 2) * 1.1 : gap * 0.45) + (s.mi < 300 ? 0.6 : 0) + U.rand(-1.2, 1.2);
      if (grade >= 82 && gap < 0) d += 1.5 + (grade - 82) * 0.25; // standout tape gets bigger programs to look
      if (s.ac >= 5 && L.gpa < 3.4) d -= 1.5;
      if (rs < this.reqScore(s.p) - 12) d -= 1.2;
      if (top.includes(s.abbr)) d += p.recruit * 0.35;
      if (C.recruit.committed && C.recruit.committed !== s.abbr) d -= 0.8;
      if (d > 0) d *= 1 - st.interest / 125; // diminishing returns
      if (visit === s.abbr) { d += 14; st.visited = true; C.recruit.visits++; lines.push(`Official visit to <b>${s.name}</b>: tour, facilities, dinner with the staff. Interest +14.`); }
      st.interest = U.clamp(st.interest + d, 0, 100);
    }
    C.recruit.visitThisWeek = null;
    lines.push(...this.checkOffers(C));
    this.clampLife();
    for (const l of lines) this.news(l);
    return { lines, sp };
  },
  checkOffers(C, quiet) {
    const rs = this.recruitScore(C), lines = [];
    for (const s of SCHOOLS) {
      const st = C.recruit.schools[s.abbr];
      if (st.bar == null) st.bar = this.reqScore(s.p) + U.randi(-2, 4);
      if (!st.offered && st.interest >= 72 && rs >= st.bar && (s.ac < 5 || C.life.gpa >= 3.2) && C.life.gpa >= 2.3) {
        st.offered = true; lines.push(`<b>OFFER:</b> ${s.name} has offered you a scholarship!`);
        if (!quiet) this.release(`${s.name} extends scholarship offer to CBC ${C.player.pos} ${C.player.first} ${C.player.last}`, `The ${U.stars(Math.min(5, s.p))}-prestige program becomes offer No. ${Object.values(C.recruit.schools).filter((x) => x.offered).length} for the Class of 2027 prospect.`, null, 'offer');
      }
      if (st.offered && st.interest < 40 && C.recruit.committed !== s.abbr) { st.offered = false; lines.push(`${s.name} pulled its offer.`); }
    }
    if (quiet) for (const l of lines) this.news(l);
    return lines;
  },

  // ---------------- final week: narrow to a top 3 (or skip it to walk on) ----------------
  topThree() {
    const C = this.C, offers = SCHOOLS.filter((s) => C.recruit.schools[s.abbr].offered).sort((a, b) => b.p - a.p || C.recruit.schools[b.abbr].interest - C.recruit.schools[a.abbr].interest);
    const need = Math.min(3, offers.length), pick = new Set(C.recruit.committed && offers.some((s) => s.abbr === C.recruit.committed) ? [C.recruit.committed] : []);
    const draw = () => {
      UI.render(`<div class="page signing"><div class="kicker">ONE WEEK TO SIGNING DAY · FINAL LIST</div><h2>NARROW IT TO YOUR TOP ${need}</h2>
        <p class="lead">Coaches get one last in-home visit. The schools that make the cut push hard; the rest move on.</p>
        <div class="hats">${offers.slice(0, 12).map((s) => `<button class="hat${pick.has(s.abbr) ? ' sel' : ''}" data-t3="${s.abbr}" style="--c1:${s.c1};--c2:${s.c2}"><div class="cap"><span>${s.abbr}</span></div><b>${s.name}</b><small>${U.stars(Math.min(5, s.p - (s.p > 5 ? 1 : 0)))} prestige · interest ${Math.round(C.recruit.schools[s.abbr].interest)}${C.recruit.committed === s.abbr ? ' · COMMITTED' : ''}</small>${pick.has(s.abbr) ? '<em class="t3n">TOP ' + need + '</em>' : ''}</button>`).join('')}</div>
        <div class="row" style="margin-top:18px"><button class="btn big gold" data-t3go ${pick.size === need ? '' : 'disabled'}>ANNOUNCE TOP ${need} (${pick.size}/${need})</button><button class="btn ghost" data-t3walk>Skip — I'm walking on somewhere</button><button class="btn ghost" data-t3back>Back</button></div></div>`);
    };
    draw();
    UI.app().onclick = (e) => {
      const t = e.target.closest('[data-t3]');
      if (t) { const a = t.dataset.t3; if (pick.has(a)) pick.delete(a); else if (pick.size < need) pick.add(a); return draw(); }
      if (e.target.closest('[data-t3back]')) return this.hub('home');
      if (e.target.closest('[data-t3walk]')) { C.recruit.top3Done = true; C.recruit.top3 = null; C.recruit.walkOnly = true; C.phase = 'signing'; SAVE.autosave(C); return this.signingDay(); }
      if (e.target.closest('[data-t3go]') && pick.size === need) {
        const L = [...pick]; C.recruit.top3 = L; C.recruit.top3Done = true;
        for (const a of L) C.recruit.schools[a].interest = Math.min(100, C.recruit.schools[a].interest + 8);
        if (C.recruit.committed && !L.includes(C.recruit.committed)) C.recruit.committed = null;
        const nm = L.map((a) => SCHOOLS.find((x) => x.abbr === a).name);
        this.news('Top ' + need + ' announced: ' + nm.join(', ') + '.');
        this.release(`${C.player.first} ${C.player.last} cuts list to ${need}`, `The CBC ${C.player.pos} is down to ${nm.join(', ')} with signing day one week out.`);
        C.phase = 'signing'; SAVE.autosave(C); return this.signingDay();
      }
    };
  },
  // ---------------- signing day ----------------
  signingDay() {
    const C = this.C; C.phase = 'signing';
    let offers = SCHOOLS.filter((s) => C.recruit.schools[s.abbr].offered).sort((a, b) => (b.abbr === C.recruit.committed) - (a.abbr === C.recruit.committed) || b.p - a.p || C.recruit.schools[b.abbr].interest - C.recruit.schools[a.abbr].interest);
    let walk = false;
    if (C.recruit.top3 && C.recruit.top3.length) offers = offers.filter((s) => C.recruit.top3.includes(s.abbr));
    if (C.recruit.walkOnly) offers = [];
    if (!offers.length) { walk = true; offers = this.topSchools(4).map((x) => x.s); }
    const com = C.recruit.committed;
    const dream = walk ? [] : SCHOOLS.filter((s) => !C.recruit.schools[s.abbr].offered).sort((a, b) => b.p - a.p || C.recruit.schools[b.abbr].interest - C.recruit.schools[a.abbr].interest).slice(0, 4);
    UI.render(`<div class="page signing"><div class="kicker">EARLY SIGNING DAY · DECEMBER 2026 · CBC GYM</div><h2>${walk ? 'NO SCHOLARSHIP OFFERS — CHOOSE A PREFERRED WALK-ON SPOT' : 'PICK YOUR HAT'}</h2>
      <p class="lead">Family in the front row, teammates in the bleachers, a local TV camera. ${walk ? 'You can still walk on and earn it.' : 'Hats on the table. One choice.'}</p>
      <div class="hats">${offers.slice(0, 10).map((s) => `<button class="hat" data-hat="${s.abbr}" style="--c1:${s.c1};--c2:${s.c2}"><div class="cap"><span>${s.abbr}</span></div><b>${s.name}</b><small>${U.stars(Math.min(5, s.p - (s.p > 5 ? 1 : 0)))} prestige · interest ${Math.round(C.recruit.schools[s.abbr].interest)}${com === s.abbr ? ' · COMMITTED' : ''}</small></button>`).join('')}</div>
      ${dream.length ? `<div class="kicker" style="margin-top:22px">OR BET ON YOURSELF · PREFERRED WALK-ON</div><div class="hats walk">${dream.map((s) => `<button class="hat walkon" data-hat="${s.abbr}" data-walk="1" style="--c1:${s.c1};--c2:${s.c2}"><div class="cap"><span>${s.abbr}</span></div><b>${s.name}</b><small>No scholarship · earn it</small></button>`).join('')}</div>` : ''}</div>`);
    UI.app().onclick = (e) => {
      const b = e.target.closest('[data-hat]'); if (!b) return;
      const s = SCHOOLS.find((x) => x.abbr === b.dataset.hat);
      if (b.dataset.walk) walk = true;
      const flip = com && com !== s.abbr;
      C.signed = { abbr: s.abbr, name: s.name, c1: s.c1, c2: s.c2, p: s.p, walkOn: walk };
      this.release(`${C.player.first} ${C.player.last} signs with ${s.name}`, `On Early Signing Day in the CBC gym, the ${U.stars(C.player.stars)} ${C.player.pos} ${walk ? 'accepted a preferred walk-on spot' : 'signed his National Letter of Intent'} with ${s.name}.`, `"This is for my family and everybody at CBC," ${C.player.last} said.`);
      UI.modal(`<div class="story"><div class="kicker">SIGNING DAY</div><h2>${U.esc(C.player.first)} ${U.esc(C.player.last)} → ${s.name.toUpperCase()}</h2>
        <p>${flip ? 'A flip! The gym gasps as you push the ' + SCHOOLS.find((x) => x.abbr === com).name + ' hat aside. ' : ''}You reach for the ${s.name} hat and pull it on. The CBC gym erupts. ${walk ? 'You sign on as a preferred walk-on — no scholarship yet, but a real shot.' : 'You sign your National Letter of Intent with your parents beside you.'}</p>
        <p class="dim">Class of 2027 · ${U.stars(C.player.stars)} ${C.player.pos} · Final position rank #${this.rank(C)}</p>
        <div class="choices"><button class="btn big" data-m="go">CONTINUE TO SUMMER</button></div></div>`, (m) => { if (m === 'go') { UI.closeModal(); C.phase = 'summer'; SAVE.autosave(C); this.moveIn(); } });
      UI.app().onclick = null;
    };
  },

  moveIn() {
    const C = this.C, s = C.signed, P = C.player, ovr = this.ovr(C);
    if (!C.college) {
      const big = Math.max(0, s.p - 3), gap = ovr - (60 + s.p * 4) - 1 - big * 1.2 + (s.walkOn ? -3 - big * 1.6 : 0);
      const depth = gap >= 6 ? 'Starter' : gap >= -1 ? 'Second string' : 'Bench (redshirt candidate)';
      C.college = { school: s.name, abbr: s.abbr, year: 'Freshman', depth, roommate: U.pick(FIRST) + ' ' + U.pick(LAST), dorm: 'Freshman residence hall', moveIn: 'June 2027' };
    }
    const c = C.college;
    UI.render(`<div class="page movein" style="--c1:${s.c1};--c2:${s.c2}"><div class="kicker">MAY – JUNE 2027</div><h2>GRADUATION → MOVE-IN DAY</h2>
      <div class="card"><p>May 2027: you walk at CBC graduation in a purple gown, ${C.season.w}-${C.season.l} senior season behind you${C.season.champion ? ' and a state title ring on your finger' : ''}.</p>
      <p>${c.moveIn}: your family's car is packed to the roof. You pull up to the ${c.dorm} at <b>${s.name}</b> for summer enrollment and workouts. Your roommate, ${c.roommate}, is a freshman too.</p>
      <p>That afternoon the position coach hands you a playbook the size of a phone book and tells you where you stand: <b>${c.depth}</b>. "Nothing's given here. Earn it in summer workouts and fall camp."</p></div>
      <div class="row end"><button class="btn big" id="fin">FINISH STAGE 1</button></div></div>`);
    document.getElementById('fin').onclick = () => { C.phase = 'stage1-complete'; SAVE.autosave(C); this.stageComplete(); };
  },
  stageComplete() {
    const C = this.C, P = C.player;
    UI.render(`<div class="page post"><div class="kicker">ROAD TO GLORY</div><h2>STAGE 1 COMPLETE · HIGH SCHOOL</h2>
      <div class="grid2"><div class="card"><h4>CAREER CARD</h4><p><b>${U.esc(P.first)} ${U.esc(P.last)}</b> · #${P.num} ${P.pos} · ${this.arch(C).name}<br>${U.stars(P.stars)} · OVR ${this.ovr(C)} · Position rank #${this.rank(C)}<br>Signed: <b>${C.signed.name}</b>${C.signed.walkOn ? ' (walk-on)' : ''} · Depth: ${C.college.depth}</p>
        <p class="statline">Senior season: ${C.season.w}-${C.season.l}${C.season.champion ? ' · STATE CHAMPIONS' : ''}<br>${this.statLine(P.pos, C.stats.season)}</p></div>
      <div class="card"><h4>NEXT: STAGE 2 · COLLEGE</h4><p class="dim">Your player, ratings and story carry into college at ${U.esc(C.signed.name)}.</p><div class="row"><button class="btn big" data-act="stage2">BEGIN STAGE 2: COLLEGE</button></div><h4>SAVE YOUR CAREER</h4>
        <div class="row"><button class="btn" data-save="1">Slot 1</button><button class="btn" data-save="2">Slot 2</button><button class="btn" data-save="3">Slot 3</button><button class="btn" data-save="4">Slot 4</button><button class="btn" data-save="5">Slot 5</button></div>
        <div class="row"><button class="btn ghost" data-act="export">Export save file</button><button class="btn ghost" data-act="title">Title screen</button></div></div></div></div>`);
    UI.app().onclick = (e) => this.hubClick(e);
  },
};
