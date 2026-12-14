'use strict';
// =====================================================================
//  FRANCHISE UI (2) — recruiting, portal, staff, schedule, stats, rankings, league, coach career,
//  settings & data import, NFL cap/roster, free agency, trades, the draft war room, negotiations.
// =====================================================================
const FRUI2 = {
  // ---------------- small handlers ----------------
  x_sub(d) { FRUI.sub = d.v; FRUI.hub(); },
  x_dc(d) { const t = FR.userTeam(), p = FR.P(d.v), before = FR.depth(t), L = before[p.pos].map((x) => x.id), i = L.indexOf(p.id), j = U.clamp(i + +d.d, 0, L.length - 1); [L[i], L[j]] = [L[j], L[i]]; t.dc[p.pos] = L; FRPEOPLE.depthChanged(t, before); FRUI.hub(); },
  x_capt(d) { const t = FR.userTeam(); t.capts = t.capts || []; const i = t.capts.indexOf(d.v); if (i >= 0) { t.capts.splice(i, 1); const p = FR.P(d.v); p.mor = Math.max(0, p.mor - 12); p.tr = Math.max(0, p.tr - 8); UI.toast('Captaincy removed — he took it personally'); } else if (t.capts.length >= 3) UI.toast('You already have 3 captains'); else { t.capts.push(d.v); const p = FR.P(d.v); p.mor = Math.min(100, p.mor + 8); p.tr = Math.min(100, p.tr + 6); t.chem = Math.min(100, t.chem + (p.pers.includes('Leader') ? 3 : 1)); } FRUI.hub(); },
  async replayAwards() { const last = FR.U.hist.seasons[FR.U.hist.seasons.length - 1]; FR.U.awardsQueue = Object.entries(last.awards || {}).map(([k, id]) => ({ k, id })); await FRUI.awardsShow(); },
  async resign(d) { await this.negotiate(FR.P(d.v), 'resign'); FRUI.hub(); },
  tag(d) { const p = FR.P(d.v), t = FR.userTeam(); if (t.tagUsed === FR.U.year) return UI.toast('You already used the franchise tag this year'); t.tagUsed = FR.U.year; p.con = FRCAP.newContract(p, FRCAP.tagValue(p.pos, FR.U.year + 1), 1, FR.U.year + 1, { tag: true }); p.resigned = true; p.mor = Math.max(0, p.mor - 10); FR.news(`${t.name} franchise-tag ${FR.name(p)}`, `${FRCAP.fmt(FRCAP.tagValue(p.pos, FR.U.year + 1))} for one year`, { k: 'tx', t: t.id }); FRUI.hub(); },
  // ---------------- RECRUITING ----------------
  rf: { pos: 'ALL', stars: 0, mine: 0 },
  t_recruit() {
    const U_ = FR.U, t = FR.userTeam(), f = this.rf;
    if (!U_.recruits || !U_.recruits.length) return '<div class="card"><p>The next recruiting class appears after signing day.</p></div>';
    let L = U_.recruits.map((id) => FR.P(id)).filter((p) => p && p.team === 'HS');
    if (f.pos !== 'ALL') L = L.filter((p) => p.pos === f.pos); if (f.stars) L = L.filter((p) => p.stars === f.stars); if (f.mine) L = L.filter((p) => p.ri.off.includes(t.id) || (p.ri.i[t.id] || 0) > 15 || p.ri.com === t.id);
    L.sort((a, b) => a.ri.nat - b.ri.nat);
    const commits = U_.recruits.map((id) => FR.P(id)).filter((p) => p && p.ri && p.ri.com === t.id);
    const tops = (p) => Object.entries(p.ri.i).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, v]) => `<span class="${id === t.id ? 'me' : ''}" title="${U.esc(FR.T(id).name)}">${U.esc(FR.T(id).abbr)} ${Math.round(v)}</span>`).join('');
    return `<div class="rec-top"><div class="card"><h4>RECRUITING · WEEK ${U_.week}</h4><p><b>${U_.user.rp}</b> recruiting points left this week · <b>${commits.length}</b> commits · ${FRREC.openSlots(t)} open spots</p>
      <div class="seg sm">${['ALL'].concat(FRD.POS).map((p) => `<button class="${f.pos === p ? 'on' : ''}" data-act="rfilt" data-k="pos" data-v="${p}">${p}</button>`).join('')}</div>
      <div class="seg sm">${[0, 5, 4, 3, 2].map((s) => `<button class="${f.stars === s ? 'on' : ''}" data-act="rfilt" data-k="stars" data-v="${s}">${s ? s + '★' : 'ALL ★'}</button>`).join('')}<button class="${f.mine ? 'on' : ''}" data-act="rfilt" data-k="mine" data-v="${f.mine ? 0 : 1}">MY BOARD</button></div></div>
      <div class="card"><h4>COMMITTED (${commits.length})</h4><div class="mini-list">${commits.map((p) => `<div class="li">${FRUI.face(p, 26)}<b>${U.esc(FR.name(p))}</b><em>${p.stars}★ ${p.pos} · No. ${p.ri.nat}</em></div>`).join('') || '<p class="dim">No commits yet.</p>'}</div></div></div>
      <table class="tbl rec"><thead><tr><th></th><th>RK</th><th>NAME</th><th>POS</th><th>★</th><th>HOME</th><th>OVR</th><th>POT</th><th>WANTS</th><th>TOP SCHOOLS</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>
      ${L.slice(0, 120).map((p) => { const s = FRREC.seen(p), off = p.ri.off.includes(t.id); return `<tr><td>${FRUI.face(p, 30)}</td><td>${p.ri.nat}<small> · ${p.pos}${p.ri.posr}</small></td><td><b>${U.esc(FR.name(p))}</b><small>${U.esc(p.hs)}</small></td><td>${p.pos}</td><td>${FRUI.stars(p.stars)}</td><td>${U.esc(p.city)}, ${p.home}</td><td>${s.ovr != null ? s.ovr : '—'}</td><td>${s.pot != null ? s.pot : '—'}</td><td class="wants">${p.ri.wants.map((w, i) => `<em class="w${i}">${w}</em>`).join('')}</td><td class="tops">${tops(p)}</td><td>${p.ri.com ? `<em class="${p.ri.com === t.id ? 'up' : 'dim'}">${p.ri.com === t.id ? 'COMMITTED' : 'COMMIT: ' + U.esc(FR.T(p.ri.com).abbr)}</em>` : off ? '<em>OFFERED</em>' : ''}</td>
        <td class="acts"><button class="btn xs" data-act="rec" data-k="scout" data-v="${p.id}" title="6 pts">Scout</button><button class="btn xs" data-act="rec" data-k="call" data-v="${p.id}" title="8 pts">Call</button>${off ? '' : `<button class="btn xs gold" data-act="rec" data-k="offer" data-v="${p.id}">Offer</button>`}<button class="btn xs" data-act="pitch" data-v="${p.id}" title="12 pts">Pitch</button><button class="btn xs" data-act="visit" data-v="${p.id}" title="25 pts">Visit</button><button class="btn xs" data-act="nilOffer" data-v="${p.id}">NIL</button></td></tr>`; }).join('')}</tbody></table>`;
  },
  rfilt(d) { this.rf[d.k] = d.k === 'pos' ? d.v : +d.v; FRUI.hub(); },
  rec(d) { const r = FRREC.act(d.v, d.k); UI.toast(r); FRUI.hub(); },
  pitch(d) { const p = FR.P(d.v); UI.modal(`<h2>PITCH ${U.esc(FR.name(p).toUpperCase())}</h2><p class="dim">He cares most about: ${p.ri.wants.join(', ')}. Your grades are shown — selling a weakness can backfire.</p><div class="choices">${FRREC.PITCHES.map((k) => `<button class="btn" data-m="${k}">${k} <small>${'ABCDF'[4 - Math.min(4, Math.floor(FRREC.grade(FR.userTeam(), k, p) * 5))]}</small></button>`).join('')}<button class="btn ghost" data-m="close">Cancel</button></div>`, (m) => { if (m === 'close') return; UI.closeModal(); UI.toast(FRREC.act(p.id, 'pitch', m)); FRUI.hub(); }); },
  nilOffer(d) { const p = FR.P(d.v), t = FR.userTeam(), left = t.nil - FRREC.nilCommitted(t); UI.modal(`<h2>NIL OFFER</h2><p>Available NIL: <b>$${left.toFixed(2)}M</b>. ${p.ri.wants.includes('NIL opportunities') ? 'NIL is one of his top priorities.' : 'NIL is not one of his top priorities.'}</p><div class="choices">${[0.05, 0.15, 0.35, 0.75].map((v) => `<button class="btn" data-m="${v}" ${v > left ? 'disabled' : ''}>$${v}M / yr</button>`).join('')}<button class="btn ghost" data-m="close">Cancel</button></div>`, (m) => { if (m === 'close') return; UI.closeModal(); p.ri.nilT = t.id; UI.toast(FRREC.act(p.id, 'nil', +m)); FRUI.hub(); }); },
  // official visit: tour stops + family conversation, scored against what he wants
  async visit(d) {
    const p = FR.P(d.v), t = FR.userTeam(), U_ = FR.U; if (U_.user.rp < FRREC.cost.visit) return UI.toast('Not enough recruiting points');
    if ((p.ri.visDone || 0) >= 1 && p.ri.vis.includes(t.id)) return UI.toast('He already took his official visit to you');
    FRREC.act(p.id, 'visit');
    const STOPS = [['Stadium tour on the field', ['Program prestige', 'Championship contender']], ['Meet the position coach', ['Playing time', 'Player development']], ['Training & nutrition facility', ['Player development']], ['Academic center', ['Academic prestige']], ['NIL collective dinner', ['NIL opportunities']], ['Alumni from his home state', ['Close to home']], ['Coaching staff film session', ['Coaching stability', 'Player development']]];
    const rec = { seed: p.ap, c1: '#3a3f4a', c2: '#ddd', num: p.num, w: p.wt, name: FR.name(p), sub: `${p.stars}★ ${p.pos} · No. ${p.ri.nat} · ${p.city}, ${p.home}` }, me = FR.Co(U_.user.coach), coach = { seed: me.ap, c1: '#1c1f26', c2: t.c1, name: me.fn + ' ' + me.ln, sub: 'Head Coach' };
    let score = 0; const used = [];
    for (let k = 0; k < 2; k++) {
      const opts = STOPS.filter((s) => !used.includes(s[0])).sort(() => Math.random() - 0.5).slice(0, 4);
      const ch = await FRSCENE.show({ bg: k ? 'field' : 'office', title: 'OFFICIAL VISIT · STOP ' + (k + 1), left: rec, right: coach, lines: [k ? `${p.fn} and his family keep walking with you.` : `${p.fn} arrives on campus with his parents.`, 'Where do you take him next?'], choices: opts.map((o) => ({ t: o[0] })) }, { team: t });
      const s = opts[ch]; used.push(s[0]); score += s[1].reduce((a, w) => a + (p.ri.wants.indexOf(w) === 0 ? 9 : p.ri.wants.indexOf(w) === 1 ? 6 : p.ri.wants.indexOf(w) === 2 ? 4 : 0) * (0.4 + FRREC.grade(t, w, p)), 0) + 1;
    }
    const fam = U.pick([['His mother: "Will you look after my son?"', [['"He\'ll be family here. You have my word."', 'warm'], ['"I\'ll push him hard. That\'s how he grows."', 'tough'], ['"Here\'s our graduation rate and support staff."', 'honest']]], ['His father: "Be straight with us. Will he play?"', [['"He\'ll compete for the job day one."', 'honest'], ['"He\'ll start as a freshman."', 'demand'], ['"Talent wins out here."', 'tough']]]]);
    const ch = await FRSCENE.show({ bg: 'office', title: 'FAMILY MEETING', left: rec, right: coach, lines: [fam[0]], choices: fam[1].map((c) => ({ t: c[0] })) }, { team: t });
    const style = fam[1][ch][1]; score += FRPEOPLE.react(p, style) * 2.5 + (style === 'demand' ? 6 : 0); if (style === 'demand') p.promise = { w: 0, rec: 1 };
    score = Math.round(score); FRREC.visitResult(p, score);
    await FRSCENE.show({ bg: 'gym', title: 'VISIT RESULT', left: rec, right: null, lines: [score >= 18 ? `${p.fn} loved the visit. You're in great shape.` : score >= 10 ? `${p.fn} enjoyed it. You made up ground.` : `It was fine, but ${p.fn} didn't leave sold.`, `Interest +${score} (now ${Math.round(p.ri.i[t.id])})`], choices: [{ t: 'Continue' }] }, { team: t });
    FRUI.hub('recruit');
  },
  // ---------------- PORTAL ----------------
  t_portal() {
    const U_ = FR.U, t = FR.userTeam(), P = (U_.portal || []).map((id) => FR.P(id)).filter((p) => p && p.port);
    if (!P.length) return `<div class="card"><h4>TRANSFER PORTAL</h4><p>The portal opens after the season (Transfer Portal phase).</p>${U_.tx.filter((x) => x.kind === 'transfer' && (x.from === t.id || x.to === t.id)).slice(0, 12).map((x) => `<div class="li"><b>${U.esc(FR.P(x.pid) ? FR.name(FR.P(x.pid)) : 'Player')}</b><em>${x.y}: ${FR.T(x.from).abbr} → ${FR.T(x.to).abbr}</em></div>`).join('')}</div>`;
    const mine = P.filter((p) => p.port.from === t.id), others = P.filter((p) => p.port.from !== t.id).sort((a, b) => b.ovr - a.ovr);
    return `<div class="grid2"><div class="card"><h4>LEAVING YOUR PROGRAM (${mine.length})</h4>${mine.map((p) => `<div class="li" data-p="${p.id}">${FRUI.face(p, 26)}<b>${U.esc(FR.name(p))}</b><em>${p.pos} · ${p.ovr} · ${FRUI.cls(p)}</em></div>`).join('') || '<p class="dim">Nobody.</p>'}</div><div class="card"><h4>HOW IT WORKS</h4><p class="dim">Make offers below. Players choose by playing time, program, NIL and interest from other schools when the window closes (advance).</p></div></div>
      <table class="tbl"><thead><tr><th></th><th>NAME</th><th>POS</th><th>OVR</th><th>CLASS</th><th>FROM</th><th>STATS</th><th>YOUR OFFER</th></tr></thead><tbody>${others.slice(0, 80).map((p) => `<tr><td>${FRUI.face(p, 28)}</td><td data-p="${p.id}"><b>${U.esc(FR.name(p))}</b></td><td>${p.pos}</td><td>${FRUI.ovr(p.ovr)}</td><td>${FRUI.cls(p)}</td><td>${U.esc(FR.T(p.port.from).abbr)}</td><td>${FR.statLine(p.pos, (p.car[p.car.length - 1] || {}).s)}</td><td>${p.port.i[t.id] ? `<em class="up">OFFERED (${Math.round(p.port.i[t.id])})</em>` : `<button class="btn xs gold" data-act="portOffer" data-v="${p.id}">Offer</button>`}</td></tr>`).join('')}</tbody></table>`;
  },
  portOffer(d) { FRREC.portalOffer(d.v); FRUI.hub(); },
  // ---------------- STAFF ----------------
  t_staff() {
    const t = FR.userTeam(), nfl = t.id[0] === 'N', rows = [['hc', 'Head Coach'], ['oc', 'Offensive Coordinator'], ['dc_', 'Defensive Coordinator'], ['stc', 'Special Teams'], ['rc', 'Recruiting Coordinator']].filter(([k]) => !(nfl && k === 'rc'));
    return `<div class="staff-grid">${rows.map(([k, n]) => { const c = FR.Co(t[k]); return `<div class="card staff">${c ? APPEAR.portrait(c.ap, { c1: '#1c1f26', c2: t.c1, size: 90 }) : '<div class="vacant">VACANT</div>'}<div><div class="kicker">${n}</div><b>${c ? U.esc(c.fn + ' ' + c.ln) : '—'}</b>${c ? `<div class="sr"><span>OVR <b>${c.ovr}</b></span><span>RECRUIT <b>${c.recr}</b></span><span>DEVELOP <b>${c.devl}</b></span><span>REP <b>${c.rep}</b></span></div><p class="dim">${U.esc(c.off)} · ${U.esc(c.def)} · age ${c.age} · ${FRCAP.fmt(c.sal)}/yr · ${c.yrs} yr</p>` : ''}${k !== 'hc' ? `<div class="row">${c ? `<button class="btn sm ghost" data-act="fireCo" data-k="${k}">Fire</button>` : ''}<button class="btn sm" data-act="hireCo" data-k="${k}">${c ? 'Replace' : 'Hire'}</button></div>` : ''}</div></div>`; }).join('')}</div>
      <div class="card"><h4>SCHEME</h4><div class="set-row"><span>Offense</span><div class="seg wrap">${FRD.OFF_SCHEMES.map((s) => `<button class="${t.scheme[0] === s ? 'on' : ''}" data-act="scheme" data-k="0" data-v="${s}">${s}</button>`).join('')}</div></div><div class="set-row"><span>Defense</span><div class="seg wrap">${FRD.DEF_SCHEMES.map((s) => `<button class="${t.scheme[1] === s ? 'on' : ''}" data-act="scheme" data-k="1" data-v="${s}">${s}</button>`).join('')}</div></div><p class="hint">Scheme changes the simulator's play calling; players who fit (e.g. mobile QBs in Option/Spread) get more out of it.</p></div>
      ${nfl ? `<div class="card"><h4>SCOUTING DEPARTMENT</h4><p>Scout accuracy <b>${FR.U.user.scoutAcc}</b> · scouting points this offseason <b>${FR.U.user.scoutPts || 0}</b></p><button class="btn sm" data-act="scoutUp">Hire a better director of scouting (${FRCAP.fmt(1.5)})</button></div>` : `<div class="card"><h4>PROGRAM FINANCES</h4><p>NIL collective budget <b>$${t.nil}M</b> · committed <b>$${FRREC.nilCommitted(t)}M</b> · fan approval ${t.fan || 60}</p><p class="hint">Winning, fan approval and your athletic director relationship grow the collective. Ask your AD for more at your mid-season meeting.</p></div>`}`;
  },
  fireCo(d) { const t = FR.userTeam(); FRJOBS.fire(t, d.k); t.chem = Math.max(0, t.chem - 2); UI.toast('Coordinator fired'); FRUI.hub(); },
  hireCo(d) { const t = FR.userTeam(), role = { oc: 'OC', dc_: 'DC', stc: 'ST', rc: 'RC' }[d.k], L = FRJOBS.freeAgents(role).slice(0, 8);
    UI.modal(`<h2>HIRE ${role}</h2><table class="tbl"><tbody>${L.map((c) => `<tr><td>${APPEAR.portrait(c.ap, { c1: '#1c1f26', c2: t.c1, size: 34 })}</td><td><b>${U.esc(c.fn + ' ' + c.ln)}</b><small> ${c.hist.length ? U.esc(c.hist[c.hist.length - 1].team) : ''}</small></td><td>OVR ${c.ovr}</td><td>REC ${c.recr}</td><td>DEV ${c.devl}</td><td>${U.esc(c.off)} / ${U.esc(c.def)}</td><td><button class="btn sm" data-m="${c.id}">Hire</button></td></tr>`).join('')}</tbody></table><div class="row end"><button class="btn ghost" data-m="close">Cancel</button></div>`, (m) => { if (m === 'close') return; FRJOBS.hire(t, m, d.k); UI.closeModal(); FRUI.hub(); }); },
  scheme(d) { const t = FR.userTeam(); t.scheme[+d.k] = d.v; FRUI.hub(); },
  scoutUp() { const t = FR.userTeam(); if (FR.U.user.scoutAcc >= 92) return UI.toast('Your scouting department is already elite'); FR.U.user.scoutAcc += 6; t.deadCap = t.deadCap || {}; FR.U.user.staffSpend = (FR.U.user.staffSpend || 0) + 1.5; UI.toast('New director of scouting hired'); FRUI.hub(); },
  // ---------------- SCHEDULE ----------------
  t_sched() {
    const t = FR.userTeam(), G = FRL.gamesOf(t.id);
    return `<table class="tbl sched"><thead><tr><th>WK</th><th>OPPONENT</th><th>RESULT</th><th></th></tr></thead><tbody>${G.map((g) => { const o = FR.T(g.h === t.id ? g.a : g.h), my = g.h === t.id ? g.hs : g.as, th = g.h === t.id ? g.as : g.hs; return `<tr ${g.done ? `data-g="${g.id}"` : ''}><td>${g.w}</td><td>${FRUI.crest(o, 26)} ${g.h === t.id ? 'vs' : '@'} ${o.id[0] === 'C' && o.rank <= 25 ? '<i>#' + o.rank + '</i> ' : ''}<b>${U.esc(o.name)}</b> <small>${o.rec.w}-${o.rec.l}</small>${g.name ? ' · <em>' + U.esc(g.name) + '</em>' : ''}${g.rival ? ' <em>RIVALRY</em>' : ''}</td><td>${g.done ? `<b class="${my > th ? 'up' : 'dn'}">${my > th ? 'W' : my < th ? 'L' : 'T'} ${my}-${th}</b>${g.ot ? ' OT' : ''}` : ''}</td><td>${g.done ? 'Box score ›' : ''}</td></tr>`; }).join('')}</tbody></table>`;
  },
  // ---------------- STATS ----------------
  st: { lv: null, mode: 'season' },
  t_stats() {
    const s = this.st, lv = s.lv || (FR.isNFL() ? 'N' : 'C'), P = Object.values(FR.U.players).filter((p) => p.team && p.team[0] === lv);
    const val = (p, k) => s.mode === 'career' ? (FR.careerTotals(p, lv)[k] || 0) + (p.st[k] || 0) : (p.st[k] || 0);
    const cat = (k, lab, n = 10) => { const L = P.filter((p) => val(p, k) > 0).sort((a, b) => val(b, k) - val(a, k)).slice(0, n); return `<div class="card lead"><h4>${lab}</h4>${L.map((p, i) => `<div class="li" data-p="${p.id}"><span>${i + 1}</span>${FRUI.face(p, 24)}<b>${U.esc(FR.short(p))}</b><em>${U.esc(FR.T(p.team).abbr)}</em><strong>${(+val(p, k).toFixed ? +val(p, k).toFixed(1) : val(p, k)).toLocaleString()}</strong></div>`).join('') || '<p class="dim">—</p>'}</div>`; };
    const T = Object.values(FR.U.teams).filter((t) => t.id[0] === lv && t.ts && t.ts.g).sort((a, b) => (b.ts.yds / b.ts.g) - (a.ts.yds / a.ts.g)).slice(0, 15);
    return `<div class="row"><div class="seg"><button class="${lv === 'C' ? 'on' : ''}" data-act="stl" data-v="C">COLLEGE</button><button class="${lv === 'N' ? 'on' : ''}" data-act="stl" data-v="N">NFL</button></div><div class="seg"><button class="${s.mode === 'season' ? 'on' : ''}" data-act="stm" data-v="season">${FR.U.year} SEASON</button><button class="${s.mode === 'career' ? 'on' : ''}" data-act="stm" data-v="career">CAREER</button></div></div>
      <div class="lead-grid">${cat('pyd', 'PASSING YARDS')}${cat('ptd', 'PASSING TD')}${cat('ryd', 'RUSHING YARDS')}${cat('rtd', 'RUSHING TD')}${cat('recyd', 'RECEIVING YARDS')}${cat('rec', 'RECEPTIONS')}${cat('rectd', 'RECEIVING TD')}${cat('tkl', 'TACKLES')}${cat('sck', 'SACKS')}${cat('dint', 'INTERCEPTIONS')}${cat('fgm', 'FIELD GOALS')}${cat('kryd', 'KICK RETURN YARDS')}</div>
      <div class="card"><h4>TEAM OFFENSE (YARDS / GAME)</h4><table class="tbl sm"><thead><tr><th>TEAM</th><th>PTS/G</th><th>YDS/G</th><th>PASS/G</th><th>RUSH/G</th><th>TO</th><th>3RD %</th><th>RZ TD %</th><th>TOP</th></tr></thead><tbody>${T.map((t) => { const x = t.ts, g = x.g; return `<tr data-t="${t.id}"><td>${U.esc(t.abbr)}</td><td>${(x.pf / g).toFixed(1)}</td><td>${(x.yds / g).toFixed(0)}</td><td>${(x.pyds / g).toFixed(0)}</td><td>${(x.ryds / g).toFixed(0)}</td><td>${x.to}</td><td>${x.a3 ? Math.round(x.c3 / x.a3 * 100) : 0}%</td><td>${x.rz ? Math.round(x.rzt / x.rz * 100) : 0}%</td><td>${U.clock(Math.round(x.top / g / 3600 * 3600 / 4 * 4 / 4))}</td></tr>`; }).join('')}</tbody></table></div>`;
  },
  stl(d) { this.st.lv = d.v; FRUI.hub(); }, stm(d) { this.st.mode = d.v; FRUI.hub(); },
  // ---------------- RANKINGS ----------------
  t_rank() {
    const T = Object.values(FR.U.teams).filter((t) => t.id[0] === 'C').sort((a, b) => a.rank - b.rank), cfp = FR.U.cfp;
    return `<div class="grid2"><div class="card"><h4>AP TOP 25</h4><table class="tbl sm"><tbody>${T.slice(0, 25).map((t) => `<tr data-t="${t.id}" class="${t.id === FR.U.user.team ? 'me' : ''}"><td><b>${t.rank}</b></td><td>${t.prevRank && t.prevRank !== t.rank ? (t.prevRank > t.rank ? '<em class="up">▲' + (t.prevRank > 25 ? '' : t.prevRank - t.rank) + '</em>' : '<em class="dn">▼' + (t.rank - t.prevRank) + '</em>') : ''}</td><td>${FRUI.crest(t, 22)} ${U.esc(t.name)}</td><td>${t.rec.w}-${t.rec.l}</td><td class="dim">${CONF_NAMES[t.conf] || t.conf}</td></tr>`).join('')}</tbody></table></div>
      <div>${cfp ? `<div class="card"><h4>COLLEGE FOOTBALL PLAYOFF</h4>${this.bracket('cfp')}</div>` : ''}${FRL.P4.map((c) => `<div class="card"><h4>${CONF_NAMES[c].toUpperCase()}</h4><table class="tbl sm"><tbody>${FRL.confStandings(c).slice(0, 8).map((t) => `<tr data-t="${t.id}" class="${t.id === FR.U.user.team ? 'me' : ''}"><td>${U.esc(t.name)}</td><td>${t.rec.cw}-${t.rec.cl}</td><td>${t.rec.w}-${t.rec.l}</td></tr>`).join('')}</tbody></table></div>`).join('')}</div></div>`;
  },
  bracket(kind) {
    const U_ = FR.U, G = U_.games.filter((g) => g.y === U_.year && (kind === 'cfp' ? g.cfp : g.nflp)).sort((a, b) => (a.cfp || a.nflp) - (b.cfp || b.nflp));
    const rounds = {}; for (const g of G) { const r = g.cfp || g.nflp; (rounds[r] = rounds[r] || []).push(g); }
    const nm = kind === 'cfp' ? ['', 'FIRST ROUND', 'QUARTERFINALS', 'SEMIFINALS', 'CHAMPIONSHIP'] : ['', 'WILD CARD', 'DIVISIONAL', 'CONFERENCE', 'SUPER BOWL'];
    return `<div class="bracket">${Object.keys(rounds).map((r) => `<div class="br-col"><small>${nm[r]}</small>${rounds[r].map((g) => { const h = FR.T(g.h), a = FR.T(g.a); return `<div class="br-g" ${g.done ? `data-g="${g.id}"` : ''}><div class="${g.done && g.as > g.hs ? 'w' : ''}">${U.esc(a.abbr)} <b>${g.done ? g.as : ''}</b></div><div class="${g.done && g.hs > g.as ? 'w' : ''}">${U.esc(h.abbr)} <b>${g.done ? g.hs : ''}</b></div></div>`; }).join('')}</div>`).join('')}</div>`;
  },
  // ---------------- LEAGUE ----------------
  lg: 'news',
  t_league() {
    const s = this.lg, U_ = FR.U;
    const tabs = `<div class="seg">${[['news', 'NEWS'], ['tx', 'TRANSACTIONS'], ['nfl', 'NFL STANDINGS'], ['cfb', 'COLLEGE'], ['power', 'POWER RANKINGS'], ['hist', 'HISTORY & RECORDS']].map(([k, n]) => `<button class="${s === k ? 'on' : ''}" data-act="lgt" data-v="${k}">${n}</button>`).join('')}</div>`;
    if (s === 'news') return tabs + `<div class="card"><div class="news-list">${U_.news.slice(0, 60).map((n) => `<div class="nw ${n.k}"><small>${n.y} · ${n.w ? 'WK ' + n.w : 'OFFSEASON'} · ${n.k.toUpperCase()}</small><b>${U.esc(n.h)}</b><span>${U.esc(n.b)}</span></div>`).join('')}</div></div>`;
    if (s === 'tx') return tabs + `<div class="card"><table class="tbl sm"><tbody>${U_.tx.slice(0, 80).map((x) => { const p = x.pid ? FR.P(x.pid) : null; const desc = x.kind === 'trade' ? `${FR.T(x.a).abbr} send ${U.esc(x.ag)} to ${FR.T(x.b).abbr} for ${U.esc(x.bg)}` : x.kind === 'sign' ? `${FR.T(x.t).abbr} sign ${p ? U.esc(FR.name(p)) : ''} (${x.yrs} yr, ${FRCAP.fmt(x.aav)}/yr)` : x.kind === 'release' ? `${FR.T(x.t).abbr} release ${p ? U.esc(FR.name(p)) : ''}${x.dead ? ' · dead ' + FRCAP.fmt(x.dead) : ''}` : x.kind === 'transfer' ? `${p ? U.esc(FR.name(p)) : 'Player'} transfers ${FR.T(x.from).abbr} → ${FR.T(x.to).abbr}` : x.kind === 'extend' ? `${FR.T(x.t).abbr} extend ${p ? U.esc(FR.name(p)) : ''}` : x.kind; return `<tr><td>${x.y}</td><td>${x.kind.toUpperCase()}</td><td>${desc}</td></tr>`; }).join('')}</tbody></table></div>`;
    if (s === 'nfl') return tabs + `${U_.nflp ? `<div class="card"><h4>PLAYOFFS</h4>${this.bracket('nfl')}</div>` : ''}<div class="div-grid">${['AFC', 'NFC'].flatMap((c) => ['East', 'North', 'South', 'West'].map((d) => `<div class="card"><h4>${c} ${d.toUpperCase()}</h4><table class="tbl sm"><tbody>${FRL.divStandings(c, d).map((t) => `<tr data-t="${t.id}" class="${t.id === U_.user.team ? 'me' : ''}"><td>${FRUI.crest(t, 20)} ${U.esc(t.name)}</td><td>${t.rec.w}-${t.rec.l}${t.rec.t ? '-' + t.rec.t : ''}</td><td>${(t.rec.pf || 0)}-${(t.rec.pa || 0)}</td></tr>`).join('')}</tbody></table></div>`)).join('')}</div>`;
    if (s === 'cfb') return tabs + this.t_rank();
    if (s === 'power') { const L = (lv) => Object.values(U_.teams).filter((t) => t.id[0] === lv).map((t) => [t, FRL.pct(t) * 50 + FR.unitR(t).ovr * 0.6 + ((t.rec.pf || 0) - (t.rec.pa || 0)) * 0.05]).sort((a, b) => b[1] - a[1]).slice(0, 16); return tabs + `<div class="grid2">${['N', 'C'].map((lv) => `<div class="card"><h4>${lv === 'N' ? 'NFL' : 'COLLEGE'} POWER RANKINGS</h4><table class="tbl sm"><tbody>${L(lv).map(([t], i) => `<tr data-t="${t.id}"><td>${i + 1}</td><td>${FRUI.crest(t, 20)} ${U.esc(t.name)}</td><td>${t.rec.w}-${t.rec.l}</td><td>OVR ${FR.unitR(t).ovr}</td></tr>`).join('')}</tbody></table></div>`).join('')}</div>`; }
    if (s === 'hist') return tabs + this.history();
    return tabs;
  },
  lgt(d) { this.lg = d.v; FRUI.hub(); },
  history() {
    const H = FR.U.hist, R = H.records, recRow = (key, lab) => { const r = R[key]; return r ? `<tr><td>${lab}</td><td><b>${(+r[0]).toLocaleString()}</b></td><td>${U.esc(r[2])}</td><td>${r[3]}</td></tr>` : ''; };
    return `<div class="grid2"><div class="card"><h4>CHAMPIONS</h4><table class="tbl sm"><thead><tr><th>YEAR</th><th>SUPER BOWL</th><th>NATIONAL TITLE</th><th>HEISMAN</th><th>MVP</th></tr></thead><tbody>${H.seasons.slice().reverse().map((s) => `<tr><td>${s.y}</td><td>${s.sb ? U.esc(FR.T(s.sb).name) : '—'}</td><td>${s.cfp ? U.esc(FR.T(s.cfp).name) : '—'}</td><td>${this.awName(s.awards['Heisman Trophy'])}</td><td>${this.awName(s.awards.MVP)}</td></tr>`).join('') || '<tr><td class="dim">No completed seasons yet.</td></tr>'}</tbody></table></div>
      <div class="card"><h4>RECORDS</h4><table class="tbl sm"><tbody>${Object.entries(FRL.REC_KEYS).map(([k, n]) => recRow('N:s:' + k, 'NFL season · ' + n) + recRow('N:c:' + k, 'NFL career · ' + n) + recRow('C:s:' + k, 'College season · ' + n)).join('')}</tbody></table></div>
      <div class="card"><h4>DRAFT HISTORY</h4>${H.drafts.slice().reverse().slice(0, 4).map((d) => `<p><b>${d.y}</b>: ${d.picks.slice(0, 10).map((x) => `${x.pk}. ${FR.T(x.t).abbr} – ${U.esc(x.n)} (${x.pos}, ${U.esc(x.col || '')})`).join(' · ')}</p>`).join('') || '<p class="dim">No drafts yet.</p>'}</div>
      <div class="card"><h4>RETIRED GREATS</h4>${H.retired.slice(0, 20).map((r) => `<div class="li"><b>${U.esc(r.n)}</b><em>${r.pos} · ${r.teams.join(', ')} · ${r.aw.length} awards · retired ${r.y}</em></div>`).join('') || '<p class="dim">Nobody yet.</p>'}</div></div>`;
  },
  awName(id) { const p = FR.P(id); if (p) return U.esc(FR.name(p)); const r = FR.U.hist.retired.find((x) => x.id === id); return r ? U.esc(r.n) : '—'; },
  // ---------------- COACH CAREER ----------------
  t_career() {
    const U_ = FR.U, me = FR.Co(U_.user.coach), t = FR.userTeam(), b = FRPEOPLE.boss();
    const offers = (U_.offers || []);
    return `<div class="grid2"><div class="card coach-card">${APPEAR.portrait(me.ap, { c1: '#1c1f26', c2: t.c1, size: 150 })}<div><h2>${U.esc(me.fn + ' ' + me.ln)}</h2><p>Age ${me.age} · ${U.esc(me.off)} / ${U.esc(me.def)} · ${FRCAP.fmt(me.sal)}/yr</p><div class="pc-big"><div><small>CAREER</small><b>${me.w}-${me.l}</b></div><div><small>REPUTATION</small><b>${me.rep}</b></div><div><small>JOB SECURITY</small><b>${Math.round(me.sec || 60)}</b></div></div>
        ${this.meterH('Boss relationship', b.rel)}${me.aw ? `<div class="aw-list">${me.aw.map((a) => `<span>🏆 ${U.esc(a)}</span>`).join('')}</div>` : ''}</div></div>
      <div class="card"><h4>JOB MARKET</h4>${offers.length ? offers.map((o, i) => { const ot = FR.T(o.t); return `<div class="offer">${FRUI.crest(ot, 40)}<div><b>${U.esc(ot.name)}</b><span>${ot.id[0] === 'N' ? 'NFL' : CONF_NAMES[ot.conf]} · last season ${ot.hist.length ? ot.hist[ot.hist.length - 1].w + '-' + ot.hist[ot.hist.length - 1].l : ''}</span>${o.stage === 'offer' ? `<em class="up">OFFER: ${o.yrs} yrs · ${FRCAP.fmt(o.sal)}/yr · buyout ${FRCAP.fmt(o.buyout)}</em>` : o.stage === 'passed' ? `<em class="dn">Hired ${U.esc(o.rival || 'someone else')}</em>` : ''}</div>${o.stage === 'invite' ? `<button class="btn gold" data-act="interview" data-v="${i}">Interview</button>` : o.stage === 'offer' ? `<button class="btn gold" data-act="acceptJob" data-v="${i}">Accept</button><button class="btn ghost" data-act="negJob" data-v="${i}" ${o.neg ? 'disabled' : ''}>Negotiate</button>` : ''}</div>`; }).join('') : `<p class="dim">${U_.phase === 'carousel' ? 'No interview requests this year.' : 'Openings and interview requests arrive during the coaching carousel after the season.'}</p>`}</div></div>
      <div class="card"><h4>COACHING HISTORY</h4><table class="tbl sm"><thead><tr><th>YEAR</th><th>TEAM</th><th>ROLE</th><th>RECORD</th></tr></thead><tbody>${me.hist.slice().reverse().map((h) => `<tr><td>${h.y}</td><td>${U.esc(h.team)}</td><td>${h.role}</td><td>${h.w}-${h.l}</td></tr>`).join('')}</tbody></table></div>`;
  },
  meterH(l, v) { return FRUI.meter(l, v); },
  async interview(d) {
    const U_ = FR.U, o = U_.offers[+d.v], t = FR.T(o.t), me = FR.Co(U_.user.coach), nfl = t.id[0] === 'N';
    const boss = nfl ? t.owner : { n: U.pick(FRD.COACH_FIRST) + ' ' + U.pick(FRD.COACH_LAST) }, gm = nfl ? t.gm : null;
    const Q = FRJOBS.QUESTIONS.slice().sort(() => Math.random() - 0.5).slice(0, 3), picks = [];
    await FRSCENE.show({ bg: 'suite', title: 'INTERVIEW INVITATION', left: { seed: APPEAR.hash(boss.n), c1: '#262a33', c2: '#ddd', name: boss.n, sub: nfl ? 'Owner, ' + t.name : 'Athletic Director, ' + t.name }, right: { seed: me.ap, c1: '#1c1f26', c2: t.c1, name: me.fn + ' ' + me.ln, sub: 'Candidate' }, lines: [`The ${t.name} want to talk to you about their head coaching job.`, nfl ? `Owner's goal: ${t.owner.goal}. GM philosophy: ${t.gm.phil}.` : `Program prestige: ${'★'.repeat(Math.min(5, t.pr))}. Last season ${t.hist.length ? t.hist[t.hist.length - 1].w + '-' + t.hist[t.hist.length - 1].l : ''}.`], choices: [{ t: 'Begin the interview' }] }, { team: t });
    for (let i = 0; i < Q.length; i++) { const asker = i === 1 && gm ? gm : boss; const k = await FRSCENE.show({ bg: 'suite', title: 'INTERVIEW · ' + (i + 1) + '/3', left: { seed: APPEAR.hash(asker.n), c1: '#262a33', c2: '#ddd', name: asker.n, sub: asker === gm ? 'General Manager' : (nfl ? 'Owner' : 'Athletic Director') }, right: { seed: me.ap, c1: '#1c1f26', c2: t.c1, name: me.fn + ' ' + me.ln, sub: 'Candidate' }, lines: [`"${Q[i].q}"`], choices: Q[i].a.map((a) => ({ t: '"' + a[0] + '"' })) }, { team: t }); picks.push(Q[i].a[k][1]); }
    FRJOBS.interviewResult(o, picks);
    await FRSCENE.show({ bg: 'phone', title: o.stage === 'offer' ? 'JOB OFFER' : 'DECISION', left: { seed: APPEAR.hash(boss.n), c1: '#262a33', c2: '#ddd', name: boss.n, sub: t.name }, lines: o.stage === 'offer' ? [`"We'd like you to be our head coach."`, `${o.yrs} years · ${FRCAP.fmt(o.sal)} per year · buyout ${FRCAP.fmt(o.buyout)}`] : [`"We've decided to go another direction — ${o.rival}."`], choices: [{ t: 'OK' }] }, { team: t });
    FRUI.hub('career');
  },
  negJob(d) { const o = FR.U.offers[+d.v]; FRJOBS.negotiate(o); UI.toast(o.neg); if (o.cool && Math.random() < 0.35) { o.stage = 'passed'; o.rival = 'a cheaper candidate'; } FRUI.hub('career'); },
  async acceptJob(d) { const o = FR.U.offers[+d.v], t = FR.T(o.t); FRJOBS.accept(o); await FRSCENE.show({ bg: t.id[0] === 'N' ? 'podium' : 'press', title: 'NEW HEAD COACH', left: { seed: FR.Co(FR.U.user.coach).ap, c1: '#1c1f26', c2: t.c1, name: FR.U.user.name, sub: 'Head Coach, ' + t.name, smile: true }, lines: [`The ${t.name} introduce their new head coach.`, 'Your history, records and relationships come with you.'], choices: [{ t: 'Let\'s go to work' }] }, { team: t }); FRSAVE.autosave(); FRUI.hub('team'); },
  // ---------------- SETTINGS ----------------
  t_set() {
    const S = FR.U.settings, opt = (k, L, lab) => `<div class="set-row"><span>${lab}</span><div class="seg">${L.map(([v, n]) => `<button class="${String(S[k]) === String(v) ? 'on' : ''}" data-act="setk" data-k="${k}" data-v="${v}">${n}</button>`).join('')}</div></div>`;
    return `<div class="card">${opt('diff', [['Freshman', 'Freshman'], ['Varsity', 'Varsity'], ['All-American', 'All-American'], ['Heisman', 'Heisman']], 'Difficulty')}${opt('qlen', [[180, '3 min'], [300, '5 min'], [480, '8 min'], [720, '12 min']], 'Quarter length')}${opt('injuries', [[0, 'Off'], [0.6, 'Low'], [1, 'Normal'], [1.4, 'High']], 'Injuries')}${opt('recruit', [['manual', 'Manual'], ['auto', 'Automatic']], 'Recruiting')}${opt('trades', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']], 'Trades')}${opt('cutscenes', [['major', 'Major only'], ['normal', 'Normal'], ['all', 'All']], 'Cutscenes')}</div>
      <div class="card"><h4>SAVE</h4><p>Franchise slot ${FRSAVE.legacy(FRSAVE.slot || 'F1') ? (FRSAVE.slot || '1') + ' (older save)' : String(FRSAVE.slot).slice(1)} · ${U.esc(FR.U.franchiseName || '')}</p><div class="row"><button class="btn gold" data-act="saveNow">Save now</button><button class="btn" data-act="export">Export backup</button><button class="btn ghost" data-act="quit">Save & quit to title</button></div></div>
      <div class="card"><h4>DATA IMPORT</h4><p class="dim">Update players from a JSON file — e.g. <code>[{"name":"Josh Allen","pos":"QB","ovr":92,"source":"your source","date":"2026-12-10"}]</code>. Matching players get the new ratings; the source and date are recorded. The game never labels imported numbers as official.</p><button class="btn" data-act="importData">Import ratings JSON</button>${(FR.U.dataLog || []).map((l) => `<p class="dim">${U.esc(l.date)} · ${U.esc(l.source)} · ${l.n} players</p>`).join('')}</div>`;
  },
  setk(d) { FR.U.settings[d.k] = isNaN(+d.v) ? d.v : +d.v; FRUI.hub(); },
  async saveNow() { const ok = await FRSAVE.write(); UI.toast(ok ? 'Saved to your account' : 'Saved in this browser (cloud failed)'); },
  export() { FRSAVE.exportFile(); },
  async quit() { await FRSAVE.write(); FR.U = null; document.documentElement.style.removeProperty('--tc1'); CAREER.title(); },
  importData() {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json';
    inp.onchange = () => { const f = inp.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { try { const L = JSON.parse(r.result); let n = 0; const byName = {}; for (const p of Object.values(FR.U.players)) byName[(p.fn + ' ' + p.ln).toLowerCase()] = p;
      for (const x of L) { const p = byName[String(x.name || '').toLowerCase()]; if (!p || (x.pos && x.pos !== p.pos)) continue; if (x.attrs) Object.assign(p.r, x.attrs); if (x.ovr) { const d = x.ovr - p.ovr; for (const k in p.r) p.r[k] = U.clamp(p.r[k] + d, 30, 99); } FR.setOvr(p); n++; }
      FR.U.dataLog = (FR.U.dataLog || []).concat([{ source: (L[0] && L[0].source) || f.name, date: (L[0] && L[0].date) || new Date().toISOString().slice(0, 10), n }]); UI.toast(n + ' players updated'); FRUI.hub(); } catch (e) { UI.toast('Could not read that file'); } }; r.readAsText(f); };
    inp.click();
  },
  // ================= NFL: ROSTER & CAP =================
  t_roster() {
    const t = FR.userTeam(), U_ = FR.U, y = U_.phase === 'season' || U_.phase === 'preseason' ? U_.year : U_.year + 1, R = FR.roster(t.id).sort((a, b) => FRCAP.hit(b.con, y) - FRCAP.hit(a.con, y));
    const used = FRCAP.used(t, y), dead = (t.deadCap && t.deadCap[y]) || 0;
    return `<div class="cap-sum"><div><small>${y} SALARY CAP</small><b>${FRCAP.fmt(FR.cap(y))}</b></div><div><small>COMMITTED</small><b>${FRCAP.fmt(used)}</b></div><div><small>DEAD MONEY</small><b>${FRCAP.fmt(dead)}</b></div><div><small>CAP SPACE</small><b class="${FRCAP.space(t, y) < 0 ? 'dn' : 'up'}">${FRCAP.fmt(FRCAP.space(t, y))}</b></div><div><small>ROSTER</small><b>${R.length}/53</b></div></div>
      <table class="tbl"><thead><tr><th></th><th>POS</th><th>NAME</th><th>AGE</th><th>OVR</th><th>CAP HIT</th><th>AAV</th><th>YRS LEFT</th><th>DEAD IF CUT</th><th>VALUE</th><th></th></tr></thead><tbody>${R.map((p) => `<tr><td>${FRUI.face(p, 26)}</td><td>${p.pos}</td><td data-p="${p.id}"><b>${U.esc(FR.name(p))}</b>${p.con && p.con.rookie ? ' <em>ROOKIE</em>' : ''}${p.block ? ' <em class="dn">BLOCK</em>' : ''}</td><td>${p.age}</td><td>${FRUI.ovr(p.ovr)}</td><td>${FRCAP.fmt(FRCAP.hit(p.con, y))}</td><td>${p.con ? FRCAP.fmt(p.con.aav) : '—'}</td><td>${p.con ? FRCAP.left(p.con, y) : 0}</td><td>${FRCAP.fmt(FRCAP.dead(p.con, y))}</td><td>${FRCAP.fmt(FRCAP.value(p))}</td><td><button class="btn xs" data-p="${p.id}">Manage</button></td></tr>`).join('')}</tbody></table>`;
  },
  async release(p) {
    const t = FR.userTeam(), nfl = t.id[0] === 'N', dead = nfl ? FRCAP.dead(p.con) : 0, notable = p.ovr >= 75 || (t.capts || []).includes(p.id) || p.age >= 29;
    const ch = await FRSCENE.show({ bg: 'office', title: nfl ? 'RELEASE PLAYER' : 'DISMISS FROM TEAM', left: { seed: p.ap, num: p.num, w: p.wt, name: FR.name(p), sub: `${p.pos} · ${p.ovr} OVR · age ${p.age}` }, right: null,
      lines: nfl ? [`Releasing ${FR.name(p)} saves ${FRCAP.fmt(Math.max(0, FRCAP.hit(p.con) - dead))} this year and leaves ${FRCAP.fmt(dead)} in dead money.`, `Depth at ${p.pos} after the move: ${FR.depth(t)[p.pos].length - 1} players.`] : [`${FR.name(p)} will lose his scholarship spot and can transfer.`, `Depth at ${p.pos} after the move: ${FR.depth(t)[p.pos].length - 1} players.`], choices: [{ t: 'Confirm' }, { t: 'Cancel' }] }, { team: t });
    if (ch !== 0) return;
    if (notable) { const react = p.pers.includes('Temperamental') ? ['"You\'re making a mistake. I\'ll make you pay for this."', 'He storms out.'] : p.pers.includes('Loyal') || p.pers.includes('Team-first') ? ['"I gave everything to this place. Thank you for the opportunity, Coach."', 'He shakes your hand on the way out.'] : p.pers.includes('Confident') ? ['"Somebody\'s going to get a steal. Watch."', ''] : ['"Can I have one more chance? I\'ll be better."', 'You hold firm.'];
      await FRSCENE.show({ bg: 'office', title: 'THE CONVERSATION', left: { seed: p.ap, num: p.num, w: p.wt, name: FR.name(p), sub: p.pos }, right: { seed: FR.Co(FR.U.user.coach).ap, c1: '#1c1f26', c2: t.c1, name: FR.U.user.name, sub: 'Head Coach' }, lines: react.filter(Boolean), choices: [{ t: 'Continue' }] }, { team: t });
      t.chem = Math.max(0, t.chem - ((t.capts || []).includes(p.id) ? 5 : 2)); t.fan = Math.max(0, (t.fan || 60) - (p.ovr >= 82 ? 4 : 1)); }
    if (nfl) FRNFL.release(t, p); else { t.ros = t.ros.filter((x) => x !== p.id); FR.dropDepth(t, p.id); p.port = { from: t.id, i: {}, y: FR.U.year }; FR.U.portal = (FR.U.portal || []).concat([p.id]); FR.news(`${FR.name(p)} dismissed from ${t.name}`, 'He is expected to transfer.', { k: 'team', t: t.id }); }
    t.capts = (t.capts || []).filter((x) => x !== p.id); FRSAVE.autosave();
  },
  // contract negotiation with the player's agent
  async negotiate(p, kind) {
    const t = FR.userTeam(), d = FRCAP.demand(p, t); let aav = d.aav, yrs = d.yrs, tries = 0;
    return new Promise((res) => {
      const draw = (msg) => UI.modal(`<div class="neg"><div class="neg-h">${APPEAR.portrait(p.ap, { c1: t.c1, c2: t.c2, num: p.num, w: p.wt, size: 90 })}<div><div class="kicker">${kind === 'resign' ? 'RE-SIGN' : kind === 'fa' ? 'FREE AGENT' : 'EXTENSION'} · AGENT CALL</div><h2>${U.esc(FR.name(p))}</h2><p>${p.pos} · ${p.ovr} OVR · age ${p.age} · market value ${FRCAP.fmt(FRCAP.value(p))}/yr</p><p class="dim">Agent's ask: <b>${d.yrs} yrs · ${FRCAP.fmt(d.aav)}/yr</b></p></div></div>
        <div class="set-row"><span>Years</span><input type="range" min="1" max="6" value="${yrs}" id="ny"><b id="nyv">${yrs}</b></div><div class="set-row"><span>Per year</span><input type="range" min="${(FRCAP.value(p) * 0.6).toFixed(2)}" max="${(FRCAP.value(p) * 1.6).toFixed(2)}" step="0.05" value="${aav}" id="na"><b id="nav">${FRCAP.fmt(aav)}</b></div>
        <p>Cap space ${kind === 'extend' ? 'this year' : 'next year'}: <b>${FRCAP.fmt(FRCAP.space(t, FR.U.year + (kind === 'extend' ? 0 : 1)))}</b></p>${msg ? `<p class="${msg[0] === '✓' ? 'up' : 'dn'}">${U.esc(msg)}</p>` : ''}
        <div class="row end"><button class="btn gold" data-m="offer">Make offer</button><button class="btn ghost" data-m="walk">Walk away</button></div></div>`, (m) => {
        if (m === 'offer') {
          aav = +document.getElementById('na').value; yrs = +document.getElementById('ny').value; tries++;
          const ratio = aav / d.aav - Math.abs(yrs - d.yrs) * 0.03 + ((p.tr || 50) - 50) / 400, accept = Math.random() < U.clamp((ratio - 0.86) / 0.16, 0, 1);
          if (FRCAP.space(t, FR.U.year + (kind === 'extend' ? 0 : 1)) - (kind === 'extend' ? 0 : aav) < 0) return draw('✗ You don\'t have the cap space for that.');
          if (accept) { const y0 = kind === 'extend' ? FR.U.year : FR.U.year + 1; p.con = FRCAP.newContract(p, aav, kind === 'extend' ? yrs + Math.max(0, FRCAP.left(p.con) - 1) : yrs, y0); p.resigned = true; p.mor = Math.min(100, p.mor + 8); p.tr = Math.min(100, (p.tr || 50) + 4); FR.tx('extend', { pid: p.id, t: t.id }); FR.news(`${t.name} ${kind === 'resign' ? 're-sign' : 'extend'} ${FR.name(p)}`, `${yrs} yrs · ${FRCAP.fmt(aav)}/yr`, { k: 'tx', t: t.id }); UI.closeModal(); UI.toast('Deal done'); return res(true); }
          if (tries >= 3) { p.mor = Math.max(0, p.mor - 8); UI.closeModal(); UI.toast('His agent ended talks'); return res(false); }
          return draw(`✗ "We're not there yet." (${3 - tries} more tries)`);
        }
        UI.closeModal(); res(false);
      });
      draw(); setTimeout(() => { const ny = document.getElementById('ny'), na = document.getElementById('na'); if (ny) ny.oninput = () => { document.getElementById('nyv').textContent = ny.value; }; if (na) na.oninput = () => { document.getElementById('nav').textContent = FRCAP.fmt(+na.value); }; }, 30);
    });
  },
  // ================= NFL: FREE AGENCY =================
  t_fa() {
    const U_ = FR.U, t = FR.userTeam(), L = FRNFL.fa().filter((p) => p.ovr >= 55).sort((a, b) => FRCAP.value(b) - FRCAP.value(a)).slice(0, 80), y = U_.phase === 'season' ? U_.year : U_.year + 1;
    if (U_.user.role === 'HC') return '<div class="card"><p>Your GM runs free agency. Talk to him from the Home tab when he asks for a meeting.</p></div>';
    return `<div class="card"><p>Cap space ${y}: <b>${FRCAP.fmt(FRCAP.space(t, y))}</b>${U_.phase === 'fa' ? ` · Free agency round ${(U_.faR || 0) + 1}/3 <button class="btn sm gold" data-act="faRound">Resolve this round ›</button>` : ' · In-season signings are immediate if the player accepts.'}</p></div>
      <table class="tbl"><thead><tr><th></th><th>POS</th><th>NAME</th><th>AGE</th><th>OVR</th><th>LAST TEAM</th><th>ASKING</th><th>OTHER OFFERS</th><th></th></tr></thead><tbody>${L.map((p) => { const mine = (p.offers || []).find((o) => o.user); return `<tr><td>${FRUI.face(p, 26)}</td><td>${p.pos}</td><td data-p="${p.id}"><b>${U.esc(FR.name(p))}</b></td><td>${p.age}</td><td>${FRUI.ovr(p.ovr)}</td><td>${p.prevTeam ? U.esc(FR.T(p.prevTeam).abbr) : p.col ? U.esc(p.col) + ' (college)' : '—'}</td><td>${FRCAP.fmt(FRCAP.demand(p, t).aav)}/yr</td><td>${(p.offers || []).filter((o) => !o.user).length}</td><td>${mine ? `<em class="up">OFFERED ${FRCAP.fmt(mine.aav)}</em>` : `<button class="btn xs gold" data-act="faOffer" data-v="${p.id}">Offer</button>`}</td></tr>`; }).join('')}</tbody></table>`;
  },
  faOffer(d) {
    const p = FR.P(d.v), t = FR.userTeam(), dm = FRCAP.demand(p, t);
    UI.modal(`<h2>OFFER ${U.esc(FR.name(p).toUpperCase())}</h2><p>Asking ${dm.yrs} yrs · ${FRCAP.fmt(dm.aav)}/yr. He weighs money, winning, playing time and fit.</p><div class="choices">${[0.9, 1, 1.1, 1.25].map((k) => `<button class="btn" data-m="${k}">${dm.yrs} yrs · ${FRCAP.fmt(dm.aav * k)}/yr</button>`).join('')}<button class="btn ghost" data-m="close">Cancel</button></div>`, (m) => {
      if (m === 'close') return; const aav = +(dm.aav * +m).toFixed(2), y = FR.U.phase === 'season' ? FR.U.year : FR.U.year + 1; if (FRCAP.space(t, y) < aav) { UI.toast('Not enough cap space'); return; }
      UI.closeModal();
      if (FR.U.phase !== 'fa') { if (Math.random() < U.clamp((+m - 0.85) / 0.3, 0.1, 0.95)) { FRNFL.sign(t, p, aav, dm.yrs); UI.toast(FR.name(p) + ' signed!'); } else UI.toast(FR.name(p) + ' turned you down'); }
      else { p.offers = (p.offers || []).filter((o) => !o.user).concat([{ t: t.id, aav, yrs: dm.yrs, user: true }]); UI.toast('Offer submitted'); }
      FRUI.hub();
    });
  },
  faRound() { FRNFL.faRound(); FR.U.faR = (FR.U.faR || 0) + 1; FRUI.hub(); },
  // ================= NFL: TRADES =================
  tr: null,
  t_trade() {
    const U_ = FR.U, t = FR.userTeam(); if (U_.user.role === 'HC') return '<div class="card"><p>Your GM controls trades. You can make your case when he asks for a meeting.</p></div>';
    const closed = U_.phase === 'season' && U_.week > (U_.settings.deadline || 9); if (closed) return `<div class="card"><h4>TRADE DEADLINE HAS PASSED</h4><p>Trades reopen after the season.</p></div>`;
    const T = FRNFL.teams().filter((x) => x.id !== t.id), tr = this.tr || (this.tr = { ai: T[0].id, mine: [], theirs: [] }), ai = FR.T(tr.ai);
    const has = (L, a) => L.some((x) => (x.p && x.p === a.p) || (x.pick && x.pick === a.pick));
    const asset = (side, a, label, val) => `<div class="ta ${has(side === 'm' ? tr.mine : tr.theirs, a) ? 'on' : ''}" data-act="trTog" data-s="${side}" data-v='${JSON.stringify(a.p ? { p: a.p } : { pk: [a.pick.y, a.pick.r, a.pick.from] })}'>${label}<em>${val}</em></div>`;
    const plist = (team, side) => FR.roster(team.id).sort((a, b) => FRNFL.pv(b, ai) - FRNFL.pv(a, ai)).slice(0, 30).map((p) => asset(side, { p: p.id }, `${FRUI.face(p, 22)} <b>${p.pos}</b> ${U.esc(FR.short(p))} ${FRUI.ovr(p.ovr)} <small>${p.age}y · ${FRCAP.fmt(FRCAP.hit(p.con))}</small>`, FRNFL.pv(p, ai))).join('');
    const klist = (team, side) => team.picks.slice().sort((a, b) => a.y - b.y || a.r - b.r).map((k) => asset(side, { pick: k }, `🎟 ${FRNFL.pickName(k)}`, FRNFL.pickV(k, ai))).join('');
    const e = tr.mine.length || tr.theirs.length ? FRNFL.evalTrade(ai, tr.mine, tr.theirs) : null;
    FRUI.after = () => { const sel = document.getElementById('trTeam'); if (sel) sel.onchange = () => this.trTeam({}, sel); };
    return `<div class="card trade-top"><span>Trading with</span><select id="trTeam">${T.map((x) => `<option value="${x.id}" ${x.id === tr.ai ? 'selected' : ''}>${U.esc(x.name)} (${x.rec.w}-${x.rec.l} · ${x.strat})</option>`).join('')}</select><span class="dim">${ai.strat === 'rebuild' ? 'Rebuilding: values youth and picks.' : ai.strat === 'contend' ? 'Contending: values proven players now.' : 'Balanced.'} GM: ${U.esc(ai.gm.phil)}</span></div>
      <div class="trade"><div class="card"><h4>YOU SEND</h4><div class="tlist">${plist(t, 'm')}${klist(t, 'm')}</div></div>
        <div class="card tmid"><h4>DEAL</h4>${e ? `<div class="tv"><div><small>THEY GET</small><b>${e.get}</b></div><div><small>THEY GIVE</small><b>${e.give}</b></div></div><div class="tbar"><i style="width:${U.clamp(e.get / Math.max(1, e.give * 1.06) * 50, 0, 100)}%"></i></div><p class="${e.ok ? 'up' : 'dn'}">${e.ok ? 'They would accept.' : !e.capOK ? 'Cap problem for them.' : 'Not enough value for them.'}</p>` : '<p class="dim">Select assets on both sides.</p>'}
          <button class="btn gold" data-act="trGo" ${e ? '' : 'disabled'}>PROPOSE</button><button class="btn ghost" data-act="trClear">Clear</button><button class="btn" data-act="trBlock">Shop my trade block</button>${this.trMsg ? `<p class="hint">${U.esc(this.trMsg)}</p>` : ''}</div>
        <div class="card"><h4>YOU RECEIVE</h4><div class="tlist">${plist(ai, 't')}${klist(ai, 't')}</div></div></div>`;
  },
  trTeam(d, b) { this.tr = { ai: b.value, mine: [], theirs: [] }; this.trMsg = ''; FRUI.hub(); },
  trTog(d) { const tr = this.tr, v = JSON.parse(d.v), side = d.s === 'm' ? 'mine' : 'theirs', team = FR.T(d.s === 'm' ? FR.U.user.team : tr.ai); let a = v.p ? { p: v.p } : { pick: team.picks.find((k) => k.y === v.pk[0] && k.r === v.pk[1] && k.from === v.pk[2]) }; const L = tr[side], i = L.findIndex((x) => (x.p && x.p === a.p) || (x.pick && x.pick === a.pick)); if (i >= 0) L.splice(i, 1); else L.push(a); FRUI.hub(); },
  trClear() { this.tr.mine = []; this.tr.theirs = []; this.trMsg = ''; FRUI.hub(); },
  async trGo() {
    const tr = this.tr, ai = FR.T(tr.ai), me = FR.userTeam(), e = FRNFL.evalTrade(ai, tr.mine, tr.theirs);
    if (e.ok) { const ch = await FRSCENE.show({ bg: 'phone', title: 'TRADE CALL', left: { seed: APPEAR.hash(ai.gm.n), c1: '#262a33', c2: '#ddd', name: ai.gm.n, sub: 'GM, ' + ai.name }, lines: ['"We have a deal if you still want it."'], choices: [{ t: 'Done deal' }, { t: 'Never mind' }] }, { team: me }); if (ch === 0) { FRNFL.execTrade(me, ai, tr.mine, tr.theirs); this.trMsg = 'Trade completed.'; tr.mine = []; tr.theirs = []; FRSAVE.autosave(); } }
    else { const c = FRNFL.counter(ai, me, tr.mine, tr.theirs); this.trMsg = c.msg; if (c.add) { const ch = await FRSCENE.show({ bg: 'phone', title: 'COUNTEROFFER', left: { seed: APPEAR.hash(ai.gm.n), c1: '#262a33', c2: '#ddd', name: ai.gm.n, sub: 'GM, ' + ai.name }, lines: ['"' + c.msg + '"'], choices: [{ t: 'Accept the counter' }, { t: 'Decline' }] }, { team: me }); if (ch === 0) { tr.mine.push(c.add); FRNFL.execTrade(me, ai, tr.mine, tr.theirs); this.trMsg = 'Trade completed (with their counter).'; tr.mine = []; tr.theirs = []; } } }
    FRUI.hub();
  },
  trBlock() {
    const me = FR.userTeam(), blk = FR.roster(me.id).filter((p) => p.block); if (!blk.length) { this.trMsg = 'Put players on the trade block from their player card first.'; return FRUI.hub(); }
    const offers = []; for (const p of blk) for (const ai of FRNFL.teams().filter((x) => x.id !== me.id).sort(() => Math.random() - 0.5).slice(0, 10)) { const v = FRNFL.pv(p, ai), pk = ai.picks.filter((k) => FRNFL.pickV(k, ai) <= v * 1.02).sort((a, b) => FRNFL.pickV(b, ai) - FRNFL.pickV(a, ai))[0]; if (pk && FRCAP.space(ai) > FRCAP.hit(p.con)) offers.push({ ai: ai.id, p: p.id, pick: pk }); if (offers.length >= 5) break; }
    this.trMsg = offers.length ? offers.map((o) => `${FR.T(o.ai).abbr} offer ${FRNFL.pickName(o.pick)} for ${FR.short(FR.P(o.p))}`).join(' · ') : 'No offers right now.';
    if (offers[0]) { this.tr = { ai: offers[0].ai, mine: [{ p: offers[0].p }], theirs: [{ pick: offers[0].pick }] }; }
    FRUI.hub();
  },
  // ================= NFL: DRAFT =================
  t_draft() {
    const U_ = FR.U, t = FR.userTeam(), D = U_.draft;
    if (U_.phase === 'combine' || (!D && ['declare', 'portal', 'resign'].includes(U_.phase))) return this.board();
    if (!D) return this.futureBoard() + `<div class="card"><h4>LAST DRAFT${U_.hist.drafts.length && U_.hist.drafts[U_.hist.drafts.length - 1].real ? ' · built from real 2026 college rosters' : ''}</h4>${U_.hist.drafts.length ? this.draftRecap(U_.hist.drafts[U_.hist.drafts.length - 1]) : '<p>No drafts yet.</p>'}</div>`;
    if (D.done || D.i >= D.order.length) return `<div class="card"><h4>${D.y} DRAFT COMPLETE</h4>${D.grades ? `<p>Your class grade: <b>${D.grades[t.id] || '—'}</b></p>` : ''}${this.draftRecap({ y: D.y, picks: D.picks }, D.grades)}</div>`;
    const cur = D.order[D.i], mine = cur.team === t.id && U_.user.role !== 'HC', pool = D.pool.map((id) => FR.P(id)).filter(Boolean).sort((a, b) => this.boardRank(a) - this.boardRank(b));
    return `<div class="war"><div class="card otc ${mine ? 'me' : ''}"><div class="kicker">ROUND ${cur.r} · PICK ${cur.pk}</div><h3>${FRUI.crest(FR.T(cur.team), 40)} ${U.esc(FR.T(cur.team).name)} ${mine ? 'ARE ON THE CLOCK' : 'on the clock'}</h3>
        <div class="row">${mine ? '' : `<button class="btn gold" data-act="drSim" data-v="mine">Sim to my pick</button>`}<button class="btn" data-act="drSim" data-v="1">Sim 1 pick</button><button class="btn ghost" data-act="drSim" data-v="all">Sim the rest</button>${mine ? `<button class="btn" data-act="drTradeDown">Take trade offers</button>` : ''}</div>
        <div class="mypicks">Your picks: ${D.order.slice(D.i).filter((o) => o.team === t.id).map((o) => o.pk).join(', ') || 'none left'}</div></div>
      <div class="grid2"><div class="card"><h4>${mine ? 'MAKE YOUR PICK' : 'BEST AVAILABLE'}</h4><table class="tbl sm"><tbody>${pool.slice(0, 40).map((p) => { const s = FRNFL.scouted(p); return `<tr><td>${FRUI.face(p, 24)}</td><td>${p.pos}</td><td data-p="${p.id}"><b>${U.esc(FR.name(p))}</b> <small>${U.esc(FR.T(p.team) ? FR.T(p.team).abbr : p.col || '')}</small>${(D.board || []).includes(p.id) ? ' <em class="up">BOARD</em>' : ''}${U_.draft.int && U_.draft.int[p.id] ? ' <em>INT</em>' : ''}</td><td>GRADE ${s.grade}</td><td>${s.pot != null ? 'POT ' + s.pot : ''}</td><td>${p.comb ? p.comb.forty + 's' : ''}</td><td>${mine ? `<button class="btn xs gold" data-act="drPick" data-v="${p.id}">SELECT</button>` : ''}</td></tr>`; }).join('')}</tbody></table></div>
        <div class="card"><h4>THE BOARD SO FAR</h4><div class="picks">${D.picks.slice().reverse().slice(0, 30).map((x) => `<div class="li"><span>${x.pk}</span><b>${U.esc(FR.T(x.t).abbr)}</b><em>${U.esc(x.n)} · ${x.pos} · ${U.esc(x.col || '')}</em></div>`).join('')}</div></div></div></div>`;
  },
  // ---------------- future classes: the next three drafts, from the college players in the universe ----------------
  futureClasses() {
    const U_ = FR.U, y1 = U_.year + 1, out = { [y1]: [], [y1 + 1]: [], [y1 + 2]: [] };
    for (const p of Object.values(U_.players)) {
      if (!p.team || p.team[0] !== 'C' || p.declared) continue;
      const y = p.yr >= 3 ? y1 : p.yr === 2 ? y1 + 1 : p.yr === 1 ? y1 + 2 : null; if (!y) continue;
      const yrs = y - y1, proj = FRREC.draftGrade(p) + yrs * Math.max(0, (p.pot - p.ovr)) * 0.25;
      out[y].push({ p, proj });
    }
    for (const y in out) out[y].sort((a, b) => b.proj - a.proj);
    return out;
  },
  futureBoard() {
    const U_ = FR.U, C = this.futureClasses(), ys = Object.keys(C), sel = this._fy && C[this._fy] ? this._fy : ys[0], pos = this._fpos || 'ALL', fb = U_.user.fboard || [];
    const L = C[sel].filter((x) => pos === 'ALL' || x.p.pos === pos).slice(0, 40);
    return `<div class="card"><div class="row" style="justify-content:space-between;align-items:center"><h4 style="margin:0">FUTURE DRAFT CLASSES · BIG BOARD</h4>
        <div class="seg">${ys.map((y) => `<button class="${y === sel ? 'on' : ''}" data-act="fbYear" data-v="${y}">${y}</button>`).join('')}</div></div>
      <p class="dim">Scouting points: <b>${U_.user.scoutPts || 0}</b> (+3 a week during the season, 4 per scouting trip). ${sel} class: college players who will be draft-eligible that spring, ranked by projected grade (current rating plus expected growth, seen through your scouts). ★ = on your board. Real-roster players are marked REAL. Ratings for real players are estimates.</p>
      <div class="seg wrap">${['ALL', 'QB', 'HB', 'WR', 'TE', 'OT', 'OG', 'C', 'DE', 'DT', 'LB', 'CB', 'S', 'K', 'P'].map((x) => `<button class="${x === pos ? 'on' : ''}" data-act="fbPos" data-v="${x}">${x}</button>`).join('')}</div>
      <table class="tbl sm"><thead><tr><th>#</th><th></th><th>POS</th><th>PLAYER</th><th>SCHOOL</th><th>CLASS</th><th>PROJ</th><th>POT</th><th></th></tr></thead><tbody>${L.map((x, i) => { const p = x.p, s = FRNFL.scouted(p), t = FR.T(p.team); return `<tr><td>${i + 1}</td><td>${FRUI.face(p, 22)}</td><td>${p.pos}</td><td data-p="${p.id}"><b>${U.esc(FR.name(p))}</b>${p.real ? ' <span class="tag">REAL</span>' : ''}</td><td>${FRUI.crest(t, 18)} ${U.esc(t.abbr)}</td><td>${['', 'FR', 'SO', 'JR', 'SR', 'GR'][p.yr] || ''}${p.rs ? ' (RS)' : ''}</td><td>${Math.round(x.proj + (s.grade - FRREC.draftGrade(p)))}</td><td>${s.pot || '—'}</td><td><button class="btn xs" data-act="drScout" data-v="${p.id}" ${s.lvl >= 2 ? 'disabled' : ''}>Scout</button> <button class="btn sm ${fb.includes(p.id) ? 'gold' : 'ghost'}" data-act="fbStar" data-v="${p.id}">${fb.includes(p.id) ? '★' : '☆'}</button></td></tr>`; }).join('')}</tbody></table></div>`;
  },
  fbYear(d) { this._fy = d.v; FRUI.hub('draft'); },
  fbPos(d) { this._fpos = d.v; FRUI.hub('draft'); },
  fbStar(d) { const U_ = FR.U, B = U_.user.fboard = U_.user.fboard || []; const i = B.indexOf(d.v); if (i >= 0) B.splice(i, 1); else B.push(d.v); FRUI.hub('draft'); },
  boardRank(p) { const B = (FR.U.draft && FR.U.draft.board) || []; const i = B.indexOf(p.id); return i >= 0 ? i - 1000 : -FRNFL.scouted(p).grade; },
  board() {
    const U_ = FR.U, pool = Object.values(U_.players).filter((p) => p.declared).sort((a, b) => -FRNFL.scouted(a).grade + FRNFL.scouted(b).grade).slice(0, 150), D = U_.draft || (U_.draft = { board: [], int: {} }), B = D.board || (D.board = []), I = D.int || (D.int = {});
    const intLeft = 15 - Object.keys(I).length;
    return `<div class="card"><h4>DRAFT BOARD · SCOUTING</h4><p>Scouting points: <b>${U_.user.scoutPts || 0}</b> · Interviews left: <b>${intLeft}</b> · Scout accuracy ${U_.user.scoutAcc}. Grades are your scouts' estimates — they can be wrong.</p></div>
      <table class="tbl"><thead><tr><th></th><th>POS</th><th>NAME</th><th>SCHOOL</th><th>GRADE</th><th>POT</th><th>40</th><th>BENCH</th><th>VERT</th><th>3-CONE</th><th>MED</th><th>LAST SEASON</th><th></th></tr></thead><tbody>${pool.map((p) => { const s = FRNFL.scouted(p), c = p.comb || {}, last = p.car[p.car.length - 1]; return `<tr><td>${FRUI.face(p, 26)}</td><td>${p.pos}</td><td data-p="${p.id}"><b>${U.esc(FR.name(p))}</b>${B.includes(p.id) ? ' <em class="up">#' + (B.indexOf(p.id) + 1) + '</em>' : ''}</td><td>${U.esc(FR.T(p.team) ? FR.T(p.team).abbr : '')}</td><td>${s.grade}</td><td>${s.pot != null ? s.pot : '?'}</td><td>${c.forty || ''}</td><td>${c.bench || ''}</td><td>${c.vert || ''}</td><td>${c.cone || ''}</td><td class="${c.med === 'Flagged' ? 'dn' : ''}">${c.med || ''}</td><td>${last ? FR.statLine(p.pos, last.s) : ''}</td>
        <td class="acts"><button class="btn xs" data-act="drScout" data-v="${p.id}" ${s.lvl >= 2 ? 'disabled' : ''}>Scout</button><button class="btn xs" data-act="drInt" data-v="${p.id}" ${I[p.id] || intLeft <= 0 ? 'disabled' : ''}>Interview</button><button class="btn xs ${B.includes(p.id) ? 'gold' : ''}" data-act="drBoard" data-v="${p.id}">${B.includes(p.id) ? 'On board' : '+ Board'}</button></td></tr>`; }).join('')}</tbody></table>`;
  },
  drScout(d) { const U_ = FR.U; if ((U_.user.scoutPts || 0) < 4) return UI.toast('No scouting points left'); U_.user.scoutPts -= 4; U_.user.scout = U_.user.scout || {}; U_.user.scout[d.v] = (U_.user.scout[d.v] || 0) + 1; FRUI.hub(); },
  drBoard(d) { const D = FR.U.draft, B = D.board; const i = B.indexOf(d.v); if (i >= 0) B.splice(i, 1); else B.push(d.v); FRUI.hub(); },
  async drInt(d) {
    const p = FR.P(d.v), t = FR.userTeam(), D = FR.U.draft, me = FR.Co(FR.U.user.coach);
    const Qs = [['football IQ', 'Walk me through your favorite play — what were you reading?'], ['leadership', 'Tell me about a time your teammates followed you.'], ['work ethic', 'What does your offseason look like, hour by hour?'], ['adversity', 'What\'s the worst game you\'ve played, and what did you do after?'], ['fit', 'Why would you fit what we do here?']].sort(() => Math.random() - 0.5).slice(0, 3);
    const answer = (q) => { const t1 = p.pers[0], iq = (p.r.AWR || p.b + 8) + FR.gauss() * 6; if (q[0] === 'football IQ') return iq > 80 ? `He breaks down the protection, the rotation and his hot read without hesitation.` : iq > 68 ? 'He gives a solid answer but misses a detail or two.' : 'He talks mostly about effort and gets vague on the details.'; if (q[0] === 'leadership') return p.pers.includes('Leader') || p.pers.includes('Vocal') ? '"I was the guy who called the players-only meeting."' : p.pers.includes('Quiet') || p.pers.includes('Reserved') ? '"I lead by example. I\'m not a talker."' : '"I try to do my job and help where I can."'; if (q[0] === 'work ethic') return p.pers.includes('Competitive') || p.pers.includes('Coachable') ? '"5 a.m. lift, film, field work, recovery. Every day."' : '"I train hard when it matters."'; if (q[0] === 'adversity') return p.pers.includes('Temperamental') ? 'He gets defensive and blames the play calling.' : p.pers.includes('Confident') ? '"Bad games happen. I don\'t dwell."' : '"I watched every snap that night and fixed it."'; return p.pers.includes('Team-first') ? '"Whatever you need me to be."' : p.pers.includes('Ambitious') ? '"I want to be a star in this league."' : `"I can contribute right away."`; };
    const lines = []; for (const q of Qs) { await FRSCENE.show({ bg: 'war', title: 'PRIVATE INTERVIEW · ' + q[0].toUpperCase(), left: { seed: p.ap, c1: '#2b2f38', c2: '#ddd', w: p.wt, name: FR.name(p), sub: `${p.pos} · ${FR.T(p.team) ? FR.T(p.team).name : p.col}` }, right: { seed: me.ap, c1: '#1c1f26', c2: t.c1, name: FR.U.user.name, sub: t.name }, lines: [`"${q[1]}"`, answer(q)], choices: [{ t: 'Next question' }] }, { team: t }); lines.push(q[0]); }
    D.int[p.id] = { q: lines, hint: p.pers[Math.floor(Math.random() * 2)] }; FR.U.user.scout = FR.U.user.scout || {}; FR.U.user.scout[p.id] = Math.max(FR.U.user.scout[p.id] || 0, 1);
    UI.toast('Interview notes added. Impression: ' + D.int[p.id].hint); FRUI.hub('draft');
  },
  async drSim(d) {
    const U_ = FR.U, D = U_.draft, me = U_.user.team, gm = U_.user.role === 'HC'; let n = 0;
    while (D.i < D.order.length && n < 300) {
      const s = D.order[D.i];
      if (s.team === me && !gm) { if (d.v !== 'all') break; const best = D.pool.map((id) => FR.P(id)).filter(Boolean).sort((a, b) => this.boardRank(a) - this.boardRank(b))[0]; if (!best) break; FRNFL.makePick(best.id); }
      else { const ai = FRNFL.aiPick(FR.T(s.team), D); if (!ai) break; FRNFL.makePick(ai.id); }
      n++; if (d.v === '1') break;
    }
    if (D.i >= D.order.length && !D.done) { FRNFL.finishDraft(); FRREC.graduates(); }
    FRUI.hub('draft');
  },
  async drPick(d) {
    const U_ = FR.U, D = U_.draft, t = FR.userTeam(), p = FR.P(d.v), col = FR.T(p.team), slot = FRNFL.makePick(p.id);
    await FRSCENE.show({ bg: 'podium', title: `${D.y} NFL DRAFT · ROUND ${slot.r}, PICK ${slot.pk}`, left: { seed: p.ap, c1: t.c1, c2: t.c2, num: p.num, w: p.wt, name: FR.name(p), sub: `${p.pos} · ${col ? col.name : p.col}`, smile: true }, lines: [`"With the ${U.ordN(slot.pk)} pick in the ${D.y} NFL Draft, the ${t.name} select…"`, `"${FR.name(p)}, ${FRD.POS_NAME[p.pos]}, ${col ? col.name : p.col}."`, `${p.fn} hugs his family and walks to the stage. ${p.aw.length ? 'A ' + p.aw.slice(-1)[0] + '.' : ''}`], choices: [{ t: 'Welcome to the team' }] }, { team: t });
    FR.news(`${t.name} draft ${FR.name(p)} at No. ${slot.pk}`, `Analysts grade the pick: ${FRREC.draftGrade(p) >= 60 + (60 - slot.pk / 4) * 0.4 ? 'great value' : 'a reach'}.`, { k: 'draft', t: t.id });
    if (D.i >= D.order.length) { FRNFL.finishDraft(); FRREC.graduates(); }
    FRUI.hub('draft');
  },
  async drTradeDown() {
    const U_ = FR.U, D = U_.draft, me = FR.userTeam(), cur = D.order[D.i];
    const later = D.order.slice(D.i + 3, D.i + 20).filter((o) => o.team !== me.id); if (!later.length) return UI.toast('No offers');
    const o = U.pick(later), ai = FR.T(o.team), fut = ai.picks.find((k) => k.y === D.y + 1 && k.r === Math.min(7, cur.r + 1));
    const ch = await FRSCENE.show({ bg: 'war', title: 'TRADE OFFER ON THE CLOCK', left: { seed: APPEAR.hash(ai.gm.n), c1: '#262a33', c2: '#ddd', name: ai.gm.n, sub: 'GM, ' + ai.name }, lines: [`"We'll give you pick ${o.pk}${fut ? ' and our ' + FRNFL.pickName(fut) : ''} for pick ${cur.pk}."`], choices: [{ t: 'Accept — trade down' }, { t: 'No thanks' }] }, { team: me });
    if (ch === 0) { const a = cur.team; cur.team = o.team; o.team = a; if (fut) { ai.picks = ai.picks.filter((k) => k !== fut); me.picks.push(fut); } FR.news(`${me.name} trade down with ${ai.name}`, `Pick ${cur.pk} ↔ pick ${o.pk}${fut ? ' + ' + FRNFL.pickName(fut) : ''}`, { k: 'trade', t: me.id }); }
    FRUI.hub('draft');
  },
  draftRecap(d, grades) { if (!d) return ''; const me = FR.U.user.team; return `<table class="tbl sm"><tbody>${d.picks.filter((x) => x.r === 1 || x.t === me).map((x) => `<tr class="${x.t === me ? 'me' : ''}" ${FR.P(x.pid) ? `data-p="${x.pid}"` : ''}><td>${x.pk}</td><td>${U.esc(FR.T(x.t).abbr)}</td><td>${U.esc(x.n)}</td><td>${x.pos}</td><td>${U.esc(x.col || '')}</td>${grades ? `<td>${grades[x.t] || ''}</td>` : ''}</tr>`).join('')}</tbody></table>`; },
};
Object.assign(FRUI, { t_recruit: FRUI2.t_recruit.bind(FRUI2), t_portal: FRUI2.t_portal.bind(FRUI2), t_staff: FRUI2.t_staff.bind(FRUI2), t_sched: FRUI2.t_sched.bind(FRUI2), t_stats: FRUI2.t_stats.bind(FRUI2), t_rank: FRUI2.t_rank.bind(FRUI2), t_league: FRUI2.t_league.bind(FRUI2), t_career: FRUI2.t_career.bind(FRUI2), t_set: FRUI2.t_set.bind(FRUI2), t_roster: FRUI2.t_roster.bind(FRUI2), t_fa: FRUI2.t_fa.bind(FRUI2), t_trade: FRUI2.t_trade.bind(FRUI2), t_draft: FRUI2.t_draft.bind(FRUI2), negotiate: FRUI2.negotiate.bind(FRUI2) });

// ---------------- franchise load screen (separate from Road to Glory saves) ----------------
FRUI.loadScreen = async function () {
  UI.render('<div class="page"><div class="loading-big">LOADING SAVES…</div></div>');
  const L = await FRSAVE.list();
  const card = (s) => `<div class="slot"><div class="slot-n">${s.legacy ? 'OLDER FRANCHISE · SLOT ' + s.slot : 'FRANCHISE ' + s.slot.slice(1)}</div>
    ${s.meta ? `<div class="slot-i"><b>${U.esc(s.meta.name || 'Franchise')}</b>${s.meta.coach ? ' · ' + U.esc(s.meta.coach) : ''}<br>${U.esc(s.meta.phase || '')} · ${U.esc(s.meta.record || '')}${s.at ? ' · ' + new Date(s.at).toLocaleString() : ''}</div>
    <div class="row"><button class="btn" data-fl="${s.slot}">Load</button><button class="btn ghost" data-fd="${s.slot}">Delete</button></div>` : '<div class="slot-i dim">Empty</div>'}</div>`;
  UI.render(`<div class="page"><div class="page-head"><div><div class="kicker">FRANCHISE MODE</div><h2>LOAD FRANCHISE</h2></div><button class="btn ghost" id="back">Back</button></div>
    <div class="slots">${L.map(card).join('')}</div>
    <p class="hint">Franchise saves are kept apart from your Road to Glory careers. Older franchises that were saved in a career slot still load from here, and keep working where they are.</p></div>`);
  document.getElementById('back').onclick = () => FRUI.entry();
  UI.app().onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.fl) return CAREER.loadFranchise(b.dataset.fl);
    if (b.dataset.fd) UI.modal(`<div class="story"><div class="kicker">DELETE FRANCHISE</div><h2>DELETE THIS FRANCHISE?</h2><p>This can't be undone. Export it from Settings first if you might want it later.</p><div class="choices"><button class="btn" data-m="yes">Delete</button><button class="btn ghost" data-m="no">Cancel</button></div></div>`, async (m) => { UI.closeModal(); if (m === 'yes') { if (FRSAVE.legacy(b.dataset.fd)) await SAVE.remove(b.dataset.fd); else await FRSAVE.remove(b.dataset.fd); } FRUI.loadScreen(); });
  };
};
