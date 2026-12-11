'use strict';
// =====================================================================
//  FRANCHISE FLOW — new franchise setup and the season → offseason → season pipeline
// =====================================================================
const FRFLOW = {
  OFF: ['awards', 'carousel', 'declare', 'portal', 'resign', 'combine', 'draft', 'fa', 'signing', 'training', 'preseason'],
  LABEL: { preseason: 'Preseason', season: 'Regular season', awards: 'Awards', carousel: 'Coaching carousel', declare: 'Draft declarations', portal: 'Transfer portal', resign: 'Re-sign players', combine: 'Combine & scouting', draft: 'NFL Draft', fa: 'Free agency', signing: 'National Signing Day', training: 'Offseason training' },
  // o: { mode:'college'|'nfl'|'cu', team, coach:{fn,ln,age,exp,off,def,arch}, role, settings, year }
  start(o) { FR.newUniverse({ mode: o.mode, year: o.year || 2027, settings: o.settings }); return this.attach(o); },
  attach(o) {
    const U_ = FR.U, t = FR.T(o.team); U_.mode = o.mode; Object.assign(U_.settings, o.settings || {});
    const exp = o.coach.exp || 'Veteran', base = { Rookie: 66, Coordinator: 72, Veteran: 78, Legend: 86 }[exp] || 74;
    const c = FR.mkCoach('HC', t.id[0] === 'N' ? 'nfl' : 'college', base); Object.assign(c, { fn: o.coach.fn || 'Coach', ln: o.coach.ln || 'You', age: o.coach.age || 42, off: o.coach.off || c.off, def: o.coach.def || c.def, user: true, ap: APPEAR.hash((o.coach.fn || '') + (o.coach.ln || '') + 'coach'), rep: base, recr: o.coach.arch === 'Recruiter' ? 92 : 72, devl: o.coach.arch === 'Developer' ? 92 : 72, hist: [] });
    if (o.coach.arch === 'Motivator') c.mot = 1; if (o.coach.arch === 'Tactician') c.ovr = Math.min(95, c.ovr + 4);
    const prev = FR.Co(t.hc); if (prev) prev.team = null;
    t.hc = c.id; c.team = t.id; c.hist.push({ y: U_.year, team: t.abbr, role: 'HC', w: 0, l: 0 });
    t.scheme = [c.off, c.def];
    U_.user = { team: t.id, coach: c.id, role: o.role || 'HCGM', rp: 0, scout: {}, scoutPts: 0, scoutAcc: 72, fired: false, name: c.fn + ' ' + c.ln };
    U_.franchiseName = o.name || (t.name + ' ' + (o.mode === 'cu' ? 'Universe' : o.mode === 'nfl' ? 'Franchise' : 'Dynasty'));
    U_.media.rep = c.rep; FRPEOPLE.boss();
    for (const T of Object.values(U_.teams)) { const R = FR.roster(T.id).sort((a, b) => b.ovr - a.ovr); T.capts = R.filter((p) => p.pers.includes('Leader') || p.age >= 21).slice(0, 3).map((p) => p.id); }
    FRL.startSeason(); FRL.poll(); FRREC.weekly(); U_.user.rp = FRREC.weeklyPoints();
    FR.news(`${t.name} name ${c.fn} ${c.ln} head coach`, `${exp} coach · ${c.off} offense · ${c.def} defense`, { k: 'coach', t: t.id });
    return U_;
  },
  // advance one offseason phase; returns the new phase
  next() {
    const U_ = FR.U, ph = U_.phase;
    switch (ph) {
      case 'awards': FR.archiveSeason(); FRJOBS.carousel(); U_.phase = 'carousel'; break;
      case 'carousel': if (U_.user.fired && !U_.offersAccepted) { /* unemployed: forced to the next job (best remaining vacancy) */ const v = (U_.vacancies || []).map((id) => FR.T(id)).filter((t) => !t.hc).sort((a, b) => (a.pr || 3) - (b.pr || 3))[0]; if (v) FRJOBS.accept({ t: v.id, sal: 2, yrs: 4 }); }
        FRJOBS.fillAll(); FRREC.declarations(); U_.phase = 'declare'; break;
      case 'declare': FRREC.openPortal(); U_.phase = 'portal'; break;
      case 'portal': FRREC.closePortal(); FRNFL.aiResign(); U_.phase = 'resign'; break;
      case 'resign': FRNFL.userExpire(); for (const p of Object.values(U_.players)) if (p.declared) p.comb = FRNFL.combine(p); U_.user.scoutPts = 40 + Math.round((U_.user.scoutAcc - 60) / 2); U_.phase = 'combine'; break;
      case 'combine': FRNFL.startDraft(); U_.phase = 'draft'; break;
      case 'draft': if (!U_.draft.done) { while (U_.draft.i < U_.draft.order.length) { const s = U_.draft.order[U_.draft.i]; const p = FRNFL.aiPick(FR.T(s.team), U_.draft); if (!p) break; FRNFL.makePick(p.id); } FRNFL.finishDraft(); FRREC.graduates(); } U_.phase = 'fa'; U_.faR = 0; break;
      case 'fa': FRNFL.faRound(); FRNFL.faRound(); FRNFL.faRound(); U_.phase = 'signing'; break;
      case 'signing': FRREC.signingDay(); U_.phase = 'training'; break;
      case 'training': this.training(); U_.phase = 'preseason'; break;
      case 'preseason': this.newYear(); break;
    }
    return U_.phase;
  },
  training() {
    const U_ = FR.U;
    for (const p of Object.values(U_.players)) { if (p.team && p.team[0] === 'C' && p.yr === 1 && !p.rs && (p.st.gp || 0) <= 4 && p.team !== U_.user.team && Math.random() < 0.6) p.redshirting = true; if (p.team && p.team[0] === 'N') p.exp = (p.exp || 0) + 1; if (p.inj && p.inj.tot >= 12) p.cmbk = true; }
    FRL.progress(); FRL.careerRecords(); const ret = FRL.retirements();
    FRREC.trim(); FRREC.newClass(U_.year + 2);
    FR.news(`${ret.length} players retire this offseason`, ret.filter((p) => p.ovr >= 80).slice(0, 5).map((p) => FR.name(p)).join(', '), { k: 'tx' });
  },
  newYear() {
    const U_ = FR.U; U_.year++; U_.draft = null; U_.vacancies = []; U_.offers = [];
    for (const t of Object.values(U_.teams)) { t.coachChanged = t.coachChanged === U_.year - 1 ? t.coachChanged : null; if (t.deadCap) for (const y in t.deadCap) if (+y < U_.year) delete t.deadCap[y]; }
    FRNFL.cutdown(); FRNFL.rollPicks();
    // free agents nobody wants leave football; old seasons' games shrink to results only
    const fa = FRNFL.fa().sort((a, b) => FRCAP.value(b) - FRCAP.value(a)); for (const p of fa.slice(220)) { if (p.aw.length) FRL.retire(p); else delete U_.players[p.id]; }
    U_.games = U_.games.filter((g) => g.y >= U_.year - 1 || ((g.h === U_.user.team || g.a === U_.user.team) && g.y >= U_.year - 6)).map((g) => g.y < U_.year - 1 || (g.h !== U_.user.team && g.a !== U_.user.team && g.y < U_.year) ? { id: g.id, y: g.y, w: g.w, h: g.h, a: g.a, hs: g.hs, as: g.as, done: g.done, name: g.name, post: g.post, cfp: g.cfp, nflp: g.nflp, cc: g.cc } : g);
    for (const c of Object.values(U_.coaches)) if (c.team) { const t = FR.T(c.team); const h = c.hist[c.hist.length - 1]; if (!h || h.y !== U_.year || h.team !== t.abbr) c.hist.push({ y: U_.year, team: t.abbr, role: c.role, w: 0, l: 0 }); }
    FRL.startSeason(); FRREC.weekly(); U_.user.rp = FRREC.weeklyPoints();
    for (const t of Object.values(U_.teams)) t.capts = (t.capts || []).filter((id) => FR.P(id) && FR.P(id).team === t.id);
  },
  // simulate whole seasons (for testing and for 'sim to' features)
  simSeason(autoUser) {
    const U_ = FR.U; let n = 0;
    while (U_.phase === 'season' && n++ < 40) { if (FRL.userGame()) { if (!autoUser) return 'play'; FRL.simGame(FRL.userGame()); } FRL.advance(); this.autoInbox(); }
    return U_.phase;
  },
  autoInbox() { for (const e of FRPEOPLE.pending()) { const sc = FRPEOPLE.scene(e); if (sc && sc.choices && sc.choices.length) FRPEOPLE.resolve(e, sc.choices[Math.floor(Math.random() * sc.choices.length)]); else e.done = true; } FR.U.inbox = FR.U.inbox.filter((e) => !e.done || e.y === FR.U.year).slice(-60); },
  simOffseason() { let n = 0; while (FR.U.phase !== 'season' && n++ < 20) { this.next(); this.autoInbox(); } },
};
