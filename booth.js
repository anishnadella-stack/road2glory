'use strict';
// =====================================================================
//  BOOTH (v43) — the commentary booth. Sits on top of the old one-liners in MATCH.crowdReact:
//  a large situational library, name variation, real stat references (this game, this season,
//  career history), light smack talk, cooldowns + recent-line memory, priorities and pacing.
//  Speech goes through AUDIO.say (Commentary channel); every line is also captioned on screen.
//  Nothing here reads or writes gameplay state — it only reads M / S / C to describe them.
// =====================================================================
const BOOTH = {
  recent: [], cool: {}, busyUntil: 0, curPri: 0, lastTalk: 0, M: null, C: null, _cap: null, _capT: 0,
  now() { return performance.now() / 1000; },
  reset(M, C) { if (typeof CROWD !== 'undefined' && M) CROWD.venue(M.level, M.rival || M.po);   // v45: crowd size / reverb per venue
    this.M = M; this.C = C || null; this.recent = []; this.cool = {}; this.busyUntil = 0; this.curPri = 0; this.lastTalk = this.now(); this.seen = {}; },
  // ---------- names ----------
  POSN: { QB: 'quarterback', HB: 'running back', RB: 'running back', WR: 'receiver', TE: 'tight end', LB: 'linebacker', MLB: 'linebacker', OLB: 'linebacker', CB: 'corner', S: 'safety', FS: 'safety', SS: 'safety', DL: 'defensive lineman', DE: 'edge rusher', DT: 'tackle', K: 'kicker', P: 'punter', OL: 'lineman' },
  cls(C) {
    if (!C) return '';
    if (C.level === 'college' && typeof COLLEGE !== 'undefined' && C.col) return (COLLEGE.yearName(C) || '').replace(/^RS /, 'redshirt ').toLowerCase();
    if (C.level === 'nfl' && C.pro) return C.pro.exp ? (C.pro.exp >= 5 ? 'veteran' : '') : 'rookie';
    return C.level === 'hs' ? 'senior' : '';
  },
  me() { const C = this.C; return C && C.player ? C.player : null; },
  // isUser → the user's career player with a varied reference; otherwise the on-field name (last name)
  nameOf(p, isUser) {
    const P = this.me();
    if (isUser && P) {
      const pos = this.POSN[P.pos] || 'playmaker', c = this.cls(this.C), opts = [P.last, P.last, `${P.first} ${P.last}`, P.first, `number ${P.num}`, `the ${c ? c + ' ' : ''}${pos}`];
      return opts[U.randi(0, opts.length - 1)];
    }
    return p && p.name ? p.name : null;
  },
  // ---------- line library: {n} name, {y} yards, {us}/{them} mascots, {sc} score phrase ----------
  L: {
    td: ['Walked in untouched. Touchdown!', 'Somebody finally reached the end zone, and it is {n}! Touchdown!', '{n}! Touchdown!', 'He is in! {n} scores!', 'Six points, and {n} made it look easy.', 'Into the end zone goes {n}! Touchdown!', 'Touchdown! The {off} faithful are on their feet!', 'Nobody laid a hand on {n}. Touchdown!', '{n} will not be denied. Touchdown!', 'And that is how you finish a drive. Touchdown {off}!', 'Pay dirt! {n} punches it in for six!', 'What a moment for {n}. Touchdown!'],
    tdLong: ['{n} is gone! {y} yards to the house! Touchdown!', 'Daylight, and he is not getting caught! {y}-yard touchdown!', 'One cut and he was gone. {n} scores from {y} yards!', 'Somebody tackle him! Nobody can! {y} yards, touchdown {off}!'],
    tdOpp: ['Touchdown {off}. That one stings.', 'The {off} answer back with a touchdown, and the building goes quiet.', '{n} scores for the {off}.', 'Credit the {off}. Clean drive, and six points.'],
    tdWin: ['TOUCHDOWN! The {off} have taken the lead late!', 'Are you kidding me?! {n} scores the go-ahead touchdown!', 'This place is shaking! Touchdown, and the {off} lead!'],
    pick: ['Bad decision, worse result. Intercepted by {d}.', 'The defense was sitting on that route all night.', 'Picked off! {d} reads it all the way!', 'Intercepted! {d} jumps the route!', 'Oh, that ball should never have been thrown. {d} has it!', 'Turnover! {d} with the interception!', 'He stared that one down, and {d} made him pay!', 'Off the hands and into the arms of {d}!'],
    pick6: ['Pick six! {d} takes it the other way!', 'The defense scores! {d} goes the distance!', 'He jumped it and he is gone! Pick six!'],
    fum: ['He tried to do too much and the ball came out.', 'Ball is out! Fumble!', 'He coughs it up! The defense has it!', 'Punched loose! Turnover!', 'Ball security, and that was not it. Fumble recovered by the defense.'],
    sack: ['{d} with a strip of the pocket and a sack.', 'Coverage held, and the rush got there.', 'Sacked! {d} gets home!', 'Down goes the quarterback!', '{d} wins the rep and drops him!', 'Nowhere to go, and {d} cleans it up.', 'The pocket collapsed in a hurry. Sack!', 'That was a free run, and {d} took advantage.'],
    big: ['{n} with room to roam!', 'Find the seam, hit the seam. {y} yards for {n}.', 'That is the kind of run that changes a game.', '{n} breaks free! {y} yards!', 'Look at {n} go!', 'Big play! {n} picks up {y}!', '{n} found a crease and hit it hard.', 'Explosive play from {n}, {y} yards!', 'That is a chunk play. {y} yards for {n}!', '{n} makes the first man miss and keeps going!', 'Wow. {n} with a {y}-yard gain!'],
    bigOpp: ['The {off} find some running room.', 'The {off} rip off {y} yards there.', 'Big gain for the {off}. The defense has to regroup.', 'Missed tackle, and the {off} take advantage.'],
    fourthStop: ['Stopped on fourth down! Turnover on downs!', 'They gambled and lost. The defense holds!', 'Stuffed! That is a huge stand.'],
    fourthConv: ['They go for it, and they get it!', 'Fourth down conversion! Gutsy call pays off.', 'Moved the chains on fourth down. Huge.'],
    fgGood: ['Plenty of leg on that one.', 'Kicker earns his scholarship there.', 'The kick is good.', 'Right down the middle.', 'No doubt about that one.', 'Three points on the board.'],
    fgWin: ['IT IS GOOD! IT IS GOOD!', 'Through the uprights! Ballgame!', 'Ice in his veins. The kick is good!'],
    fgMiss: ['Wide right. The holder can only shake his head.', 'No good! Wide.', 'He pushed it. No good.', 'Off the upright! No good!', 'That one hooked wide. Points left on the field.'],
    safety: ['Safety! Two points the other way!', 'Caught in the end zone. Safety!'],
    firstDown: ['Gets just enough.', 'Chains move again.', 'First down.', 'Moves the chains.', 'That will be a first down.', 'Keeps the drive alive.'],
    incThird: ['Batted down at the line. Fourth down coming.', 'Incomplete on third down.', 'Can not connect, and that brings up fourth.', 'Off target. They will need to punt.'],
    // situational, before the snap
    fourth: ['No punt team. They are rolling the dice.', 'Fourth down. Here we go.', 'Big decision, and they are staying on the field.', 'Fourth and {tg}. Everything on this snap.', 'They are going for it!'],
    thirdLong: ['Third and long. Has to be a pass here.', 'Third and {tg}. The defense knows what is coming.'],
    redzone: ['Inside the twenty. Field shrinks, windows get tight.', 'Inside the red zone now.', 'Knocking on the door.', 'Red zone. Can they finish this time?'],
    goalLine: ['Goal to go.', 'Right at the doorstep.'],
    twoMin: ['Clock management time. Every snap matters now.', 'Under two minutes. Clock is a factor now.', 'Two-minute drill. Every second counts.'],
    tight: ['One-score game, fourth quarter. This is what it is all about.', 'You can feel it. This one is coming down to the wire.'],
    blowout: ['This one has gotten away from the {trail}.', 'At this point it is about pride for the {trail}.'],
    // end of quarter / half
    endQ: ['We will flip the field. {sc}', 'That will do it for the {q} quarter. {sc}', 'End of the {q}. {sc}'],
    half: ['Thirty minutes in the books. {sc}', 'That is halftime. {sc}', 'Into the locker rooms we go. {sc}'],
    // colour: real stats only
    gameStat: ['{n} already has {v} {what} tonight.', 'That gives {n} {v} {what} in this one.', '{v} {what} so far for {n}. Quite a night.'],
    seasonStat: ['{n} came into this game with {v} {what} on the season.', 'Coming in, {n} had {v} {what} this year.'],
    history: ['A reminder: {n} put up {hist} back in {yr}.', 'Last season at {school}, {n} posted {hist}.'],
    // playful, never mean
    smackUs: ['He made that defender look like a traffic cone.', 'That one is going on the highlight reel, and the defender is not going to like it.', 'The {def} defense might want to file a missing person report on {n}.', 'Somebody check on that defender. He is fine, just embarrassed.', 'The {def} sideline is staring at their shoes right now.', 'That tackler grabbed a handful of air.', 'You could hear that hit up in the press box!', 'The {def} secondary will be watching that one on film all week.'],
    smackOpp: ['The {off} sideline is letting everyone know about that one.', 'Well, the {off} are not going to let the {def} forget that one.', 'The visiting section is enjoying itself a little too much.', 'Somewhere a coach is drawing that play on a whiteboard, angrily.'],
    quiet: ['You could hear a pin drop in here a minute ago. Not anymore.', 'The student section is losing its mind.', 'Listen to this crowd.', 'The noise in this place right now.', 'You can feel the momentum swinging.'],
  },
  fill(t, v) { return t.replace(/\{(\w+)\}/g, (_, k) => v[k] != null && v[k] !== '' ? v[k] : (k === 'n' || k === 'd' ? 'he' : '')); },
  pick(cat, v) {
    const a = this.L[cat]; if (!a || !a.length) return null;
    const fresh = a.filter((x) => !this.recent.includes(x)); const pool = fresh.length ? fresh : a;
    const t = pool[U.randi(0, pool.length - 1)]; this.recent.push(t); if (this.recent.length > 48) this.recent.shift();
    return this.fill(t, v).replace(/^he\b/, 'He').replace(/\s+([.!?,])/g, '$1').replace(/\s{2,}/g, ' ').trim();
  },
  // ---------- delivery ----------
  // pri 3 = big moments (interrupt), 2 = play calls, 1 = colour/situational (only into silence)
  say(text, pri, hype, cat) {
    if (!text || !this.M || (typeof MATCH !== 'undefined' && MATCH.M && MATCH.M !== this.M)) return false;   // a delayed colour line never plays after its game
    const t = this.now(); pri = pri || 2;
    if (cat && this.cool[cat] && t < this.cool[cat]) return false;
    if (t < this.busyUntil && (pri < this.curPri || (pri === this.curPri && pri < 3))) return false;   // never talks over itself (a new big moment cuts the old line off cleanly)
    if (pri === 1 && t - this.lastTalk < 4.5) return false;                         // leave room to breathe
    const dur = 0.9 + text.split(' ').length * 0.34;
    this.busyUntil = t + dur; this.curPri = pri; this.lastTalk = t + dur;
    if (cat) this.cool[cat] = t + ({ big: 6, gameStat: 40, seasonStat: 70, history: 140, smackUs: 50, smackOpp: 60, quiet: 45, fourth: 8, redzone: 30, twoMin: 120, tight: 150, blowout: 240, firstDown: 9, thirdLong: 25 }[cat] || 3);
    AUDIO.say(text, false, hype == null ? 1 : hype);
    this.caption(text, dur, pri);
    return true;
  },
  line(cat, v, pri, hype) { const t = this.pick(cat, v || {}); return t ? this.say(t, pri, hype, cat) : false; },
  caption(text, dur, pri) {
    if (typeof PREFS !== 'undefined' && PREFS.d.captions === false) return;
    const host = document.getElementById('match'); if (!host) return;
    let el = document.getElementById('boothCap');
    if (!el) { el = document.createElement('div'); el.id = 'boothCap'; el.setAttribute('aria-live', 'polite'); host.appendChild(el); }
    el.innerHTML = `<span class="bc-mic">BOOTH</span><span class="bc-t"></span>`; el.querySelector('.bc-t').textContent = text;
    el.className = 'show' + (pri >= 3 ? ' big' : ''); clearTimeout(this._capT);
    this._capT = setTimeout(() => { el.className = ''; }, Math.max(1800, dur * 1000 + 600));
  },
  hide() { const el = document.getElementById('boothCap'); if (el) el.className = ''; clearTimeout(this._capT); },
  // ---------- stat helpers (only real numbers from M.stats / C.stats / history) ----------
  statFor(st, pos) {
    if (!st) return null; const n = (k) => st[k] || 0;
    if (pos === 'QB') return n('passYds') >= 40 ? [n('passYds'), 'passing yards'] : n('passTD') >= 1 ? [n('passTD'), n('passTD') === 1 ? 'touchdown pass' : 'touchdown passes'] : null;
    if (pos === 'HB' || pos === 'RB') return n('rushYds') >= 30 ? [n('rushYds'), 'rushing yards'] : null;
    if (pos === 'WR' || pos === 'TE') return n('recYds') >= 30 ? [n('recYds'), 'receiving yards'] : n('rec') >= 3 ? [n('rec'), 'catches'] : null;
    if (pos === 'K') return n('fgMade') >= 1 ? [n('fgMade'), n('fgMade') === 1 ? 'field goal' : 'field goals'] : null;
    return n('tackles') >= 3 ? [n('tackles'), 'tackles'] : n('sacks') >= 1 ? [n('sacks'), n('sacks') === 1 ? 'sack' : 'sacks'] : null;
  },
  colour(isUser) {   // after a play involving the user's player, sometimes add a stat-backed line
    const C = this.C, P = this.me(), M = this.M; if (!C || !P || !isUser || !U.chance(0.45)) return;
    const nm = this.nameOf(null, true), g = this.statFor(M.stats, P.pos);
    if (g && U.chance(0.6)) return this.line('gameStat', { n: nm, v: g[0], what: g[1] }, 1, 1);
    const ss = C.stats && C.stats.season, s = this.statFor(ss, P.pos);
    if (s && !this.seen.season && U.chance(0.5)) { this.seen.season = 1; return this.line('seasonStat', { n: nm, v: s[0], what: s[1] }, 1, 0); }
    const h = (C.level === 'nfl' && C.pro && C.pro.history) || (C.level === 'college' && C.col && C.col.history) || null, last = h && h.length ? h[h.length - 1] : null;
    if (last && last.st && !this.seen.hist && typeof CAREER !== 'undefined') {
      const line = this.statFor(last.st, P.pos); if (!line) return; this.seen.hist = 1;
      return this.line('history', { n: nm, hist: `${line[0]} ${line[1]}`, yr: last.year || 'his last season', school: last.school || last.team || 'his last stop' }, 1, 0);
    }
  },
  scorePhrase() {
    const M = this.M, a = M.score.us, b = M.score.them, us = M.usMascot, th = M.oppMascot;
    return a === b ? `All square at ${a}.` : a > b ? `${us} ${a}, ${th} ${b}.` : `${th} ${b}, ${us} ${a}.`;
  },
  // ---------- hooks ----------
  presnap() {
    const M = this.M; if (!M || M.simGame) return;
    const offName = M.poss === 'us' ? M.usMascot : M.oppMascot, tg = M.toGo, inRZ = M.ballOn >= 80, diff = Math.abs(M.score.us - M.score.them);
    if (M.down === 4 && tg > 0) return this.line('fourth', { tg }, 1, 1);
    if (M.q >= 4 && M.clock <= 120 && !this.seen.two) { this.seen.two = 1; return this.line('twoMin', {}, 1, 1); }
    if (M.q >= 4 && diff <= 8 && !this.seen.tight) { this.seen.tight = 1; return this.line('tight', {}, 1, 1); }
    if (M.q >= 3 && diff >= 28 && !this.seen.blow) { this.seen.blow = 1; return this.line('blowout', { trail: M.score.us < M.score.them ? M.usMascot : M.oppMascot }, 1, 0); }
    if (M.down === 3 && tg >= 8) return this.line('thirdLong', { tg }, 1, 1);
    if (M.ballOn >= 90 && tg >= 100 - M.ballOn - 1) return this.line('goalLine', { off: offName }, 1, 1);
    if (inRZ && U.chance(0.5)) return this.line('redzone', { off: offName }, 1, 1);
  },
  endQuarter(q) {
    const M = this.M; if (!M || M.simGame) return;
    if (q === 2) return this.line('half', { sc: this.scorePhrase() }, 2, 0);
    if (q === 1 || q === 3) this.line('endQ', { q: U.ord(q), sc: this.scorePhrase() }, 2, 0);
  },
  // called from MATCH.crowdReact with the facts it has already worked out
  // f: { R, off, def, offName, defName, who, isUser, homeOff, usOff, late, lead }
  play(f) {
    const R = f.R, v = { n: f.whoName, d: f.defWho || ('the ' + f.defName + ' defense'), y: R.yards, off: f.offName, def: f.defName }, usOff = f.usOff;
    if (R.td) {
      if (f.goAhead && f.late) return this.line('tdWin', v, 3, 2);
      if (!usOff && !f.isUser) return this.line('tdOpp', v, 3, 1);
      const ok = this.line(R.yards >= 40 ? 'tdLong' : 'td', v, 3, 2);
      if (ok && f.isUser && U.chance(0.35)) setTimeout(() => this.line('smackUs', v, 1, 1), 3200);
      return ok;
    }
    if (R.defTD) return this.line('pick6', v, 3, 2);
    if (R.turnover) { const pk = /INTERCEPT|PICK/.test(R.desc || ''); if (R.downs) return this.line('fourthStop', v, 3, 2); return this.line(pk ? 'pick' : 'fum', v, 3, f.late ? 2 : 1); }
    if (R.sack) return U.chance(0.75) && this.line('sack', v, 2, 1);
    if (R.safety) return this.line('safety', v, 3, 2);
    if (R.kind === 'fg') return this.line(R.good ? (f.late && f.goAhead ? 'fgWin' : 'fgGood') : 'fgMiss', v, R.good && f.late ? 3 : 2, f.late ? 2 : 1);
    if (R.yards >= 15) {
      const ok = usOff || f.isUser ? this.line('big', v, 2, R.yards >= 30 ? 2 : 1) : this.line('bigOpp', v, 2, 1);
      if (ok && f.isUser) setTimeout(() => this.colour(true), 2600 + R.yards * 10);
      else if (ok && !usOff && U.chance(0.15)) setTimeout(() => this.line('smackOpp', v, 1, 0), 3000);
      return ok;
    }
    if (f.wasFourth && R.yards >= f.toGo && f.toGo > 0) return this.line('fourthConv', v, 2, 2);
    if (R.type === 'inc' && f.down === 3) return this.line('incThird', v, 2, 0);
    if (R.yards > 0 && R.yards >= f.toGo && f.toGo > 0) { const ok = U.chance(0.45) && this.line('firstDown', v, 2, 0); if (f.isUser) setTimeout(() => this.colour(true), 1600); return ok; }
    if (f.isUser) setTimeout(() => this.colour(true), 1200);
    return false;
  },
};
