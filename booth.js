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
  reset(M, C) { this.q = []; this.speaking = false; this.cur = null; this.playN = 0; if (typeof CROWD !== 'undefined' && M) CROWD.venue(M.level, M.rival || M.po);   // v45: crowd size / reverb per venue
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
    // v46: signature calls for the plays people replay for years (original lines)
    tdHuge: ['{y} yards! He went the distance! Nobody was catching him!', 'From one end of this field to the other! {y} yards! Unbelievable!', 'He is gone! Goodbye! {y} yards and he never looked back!', '{n} has {y} yards! Touchdown! Are you kidding me?!'],
    tdAfterCount: ['Touchdown! {n} goes {y} yards!', 'And he is in! What a run by {n}!', 'Touchdown! The whole stadium is on its feet!'],
    wow: ['What a play! I cannot believe what I just saw!', 'Off the defender and into his hands! What a play!', 'The ball bounces around and somehow he comes down with it! Unbelievable!'],
    wowTD: ['WHAT A PLAY! Off a hand, into his arms, and into the end zone! Touchdown!', 'I have never seen anything like it! Tipped, caught, touchdown!'],
    contestedTD: ['He went up and took it away from him! Touchdown!', 'Highest point, strongest hands! Touchdown {n}!'],
    pick6Long: ['Picked off and he is GONE! {y} yards the other way!', 'Interception! He is at midfield, the forty, nobody is going to catch him! Pick six!'],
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
  // ---------- v48: one voice, a queue, complete sentences ----------
  // A line that has started always finishes (speech 'end' event, with a timer fallback if the engine never reports it).
  // While it plays, new lines wait in a short queue ordered by priority (3 big moments · 2 play-by-play / PA · 1 colour):
  //  · colour never waits — if the booth is talking it's simply dropped;
  //  · no duplicates (same text, or the same category already waiting);
  //  · at most 2 waiting — a big moment pushes out lesser lines rather than building a backlog;
  //  · every queued line carries its play: when the next play starts (or the game changes, or a flag wipes out a score)
  //    whatever is still waiting is thrown away, so nothing plays a play late.
  // Only two things cut a line short, on purpose: the QB's snap count (the field mic owns the moment) and leaving the game.
  q: [], speaking: false, hardEnd: 0, gapUntil: 0, playN: 0, cur: null,
  say(text, pri, hype, cat, o) {
    if (!text || !this.M || (typeof MATCH !== 'undefined' && MATCH.M && MATCH.M !== this.M)) return false;   // a delayed colour line never plays after its game
    const t = this.now(); pri = pri || 2;
    if (cat && this.cool[cat] && t < this.cool[cat]) return false;
    if (pri === 1 && t - this.lastTalk < 4.5) return false;                         // leave room to breathe
    const it = { text: String(text), pri, hype, cat, at: t, play: this.playN, ref: !!(o && o.ref), tag: o && o.tag };
    const coolIt = () => { if (cat) this.cool[cat] = t + ({ big: 6, gameStat: 40, seasonStat: 70, history: 140, smackUs: 50, smackOpp: 60, quiet: 45, fourth: 8, redzone: 30, twoMin: 120, tight: 150, blowout: 240, firstDown: 9, thirdLong: 25 }[cat] || 3); };
    this.pump();
    if (!this.busy() && !this.q.length) { coolIt(); this.start(it); return true; }
    if (pri <= 1) return false;
    if (o && o.supersede && it.tag) this.q = this.q.filter((x) => x.tag !== it.tag);   // a newer version of the same running call replaces the waiting one (latest yard line wins)
    if ((this.cur && this.cur.text === it.text) || this.q.some((x) => x.text === it.text || (cat && x.cat === cat))) return false;
    this.q.push(it); this.q.sort((a, b) => b.pri - a.pri || a.at - b.at); if (this.q.length > 2) this.q.length = 2;
    if (!this.q.includes(it)) return false;
    coolIt(); return true;
  },
  busy() { return this.speaking && this.now() < this.hardEnd; },
  start(it) {
    const t = this.now(), words = it.text.split(' ').length, dur = 0.5 + words * 0.34 / ([1, 1.12, 1.24][it.hype == null ? 1 : it.hype] || 1);
    this.cur = it; this.speaking = true; this.hardEnd = t + dur * 1.6 + 1.2; this.busyUntil = t + dur; this.curPri = it.pri; this.lastTalk = t + dur;
    const tok = (this._tok = (this._tok || 0) + 1), fin = () => { if (tok === this._tok) this.done(); };
    const spoke = AUDIO.speakNow ? AUDIO.speakNow(it.text, it.ref, it.hype == null ? 1 : it.hype, fin) : false;
    if (!spoke) { this.hardEnd = t + dur; this._fb = setTimeout(fin, dur * 1000); }   // speech off/unavailable: captions keep the same pacing, the queue never stalls
    if (!it.ref) this.caption(it.text, dur, it.pri);
  },
  done() { if (this._fb) { clearTimeout(this._fb); this._fb = null; } this.speaking = false; this.cur = null; this.gapUntil = this.now() + 0.28; this.pump(); },
  pump() {
    if (this.speaking && this.now() >= this.hardEnd) { this.speaking = false; this.cur = null; }   // the engine never told us it finished: move on
    if (this.speaking || !this.q.length) return;
    const t = this.now(); if (t < this.gapUntil) { clearTimeout(this._gapT); this._gapT = setTimeout(() => this.pump(), (this.gapUntil - t) * 1000 + 10); return; }
    while (this.q.length) { const it = this.q.shift(); if (it.play === this.playN && t - it.at < (it.pri >= 3 ? 6 : 3.5)) return this.start(it); }   // stale lines are dropped, never played late
  },
  // a new snap / play: anything still waiting belonged to the last one
  newPlay() { this.playN++; this.q.length = 0; },
  // a ruling changed what happened (flag on a score, review overturned): drop calls that no longer fit
  invalidate(tag) { this.q = this.q.filter((x) => tag ? x.tag !== tag : false); },
  // the explicit interruptions: the QB's cadence owns the field mic, or we're leaving the game
  hush(why) { this.q.length = 0; if (this.speaking) { this._tok = (this._tok || 0) + 1; this.speaking = false; this.cur = null; if (this._fb) { clearTimeout(this._fb); this._fb = null; } try { speechSynthesis.cancel(); } catch (e) { } } },
  line(cat, v, pri, hype) { const t = this.pick(cat, v || {}); return t ? this.say(t, pri, hype, cat, /^td|wowTD|contestedTD|pick6/.test(cat) ? { tag: 'score' } : null) : false; },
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
  // ---------- v46: live calls during a play ----------
  // Before the snap the quarterback's cadence comes through the field mics ("Blue 42! Set... Hut!"), timed to the real
  // snap (the AI's snap time, or the moment a human QB snaps it). During a breakaway the booth counts him down the
  // field ("the 20... the 10... the 5... he's going all the way!"). Both use the browser speech engine like the rest of
  // the booth, so they follow the PA/referee-mic setting and never talk over a bigger line.
  CAD: { colors: ['Blue', 'Green', 'Red', 'White', 'Black', 'Gold', 'Orange', 'Silver'], calls: [['Set', 'Hut!'], ['Ready', 'Set', 'Go!'], ['Down', 'Set', 'Hut!'], ['Set', 'Hut, hut!'], ['Go!']], kill: ['Kill! Kill!', 'Check! Check!', 'Alert! Alert!'] },
  cadSay(text, oppQB, snap) {
    if (typeof PREFS !== 'undefined' && PREFS.d.cadence === false) return;
    if (snap) this.hush('snap');            // the count itself: field mic over the booth (explicit interruption)
    else if (this.busy()) return;           // the opening call only goes out over silence
    AUDIO.cadence(text, oppQB);
  },
  live(S, M) {
    if (!S || !M || S.replaying) return;
    if (S !== this._lS) { this._lS = S; this._cad = null; this._cnt = null; this.newPlay(); }
    this.pump();
    if (S.phase === 'pre' && S.kind === 'scrimmage') {
      const C = this.CAD, usQB = S.user && S.userSlot === 'QB' && S.user.team === 'O', oppQB = S.setup.userSide === 'D';
      if (!this._cad) { const n = U.randi(10, 89), col = C.colors[U.randi(0, C.colors.length - 1)], seq = C.calls[U.randi(0, C.calls.length - 1)];
        this._cad = { i: -1, call: `${col} ${n}! ${col} ${n}!`, seq, oppQB, usQB, killAt: 6 + Math.random() * 3 }; }
      const c = this._cad, at = S.t;
      if (c.i === -1 && at > 0.35 && S.snapCall == null) { c.i = 0; this.cadSay(c.call, c.oppQB); }   // a quick snap skips straight to the count
      if (c.usQB) {   // a human QB: the call while he surveys; SPACE starts the count at once (the ball comes ~0.5 s later)
        if (S.snapCall != null && !c.hut) { c.hut = true; c.i = 9; this.cadSay(c.seq.length > 1 ? c.seq.slice(0, -1).join('... ') + '... ' + c.seq[c.seq.length - 1] : c.seq[0], c.oppQB, true); }
        else if (!c.hut && at > c.killAt && !c.killed) { c.killed = true; this.cadSay(C.kill[U.randi(0, C.kill.length - 1)], c.oppQB); }
      } else {        // the AI's snap time is known: build the words backwards from it
        const pre = c.seq.slice(0, -1);
        for (let k = 0; k < pre.length; k++) if (c.i === k && at > S.snapAt - 0.32 - (pre.length - k) * 0.42) { c.i = k + 1; this.cadSay(pre[k] + '...', c.oppQB); }
        if (!c.hut && at > S.snapAt - 0.28) { c.hut = true; this.cadSay(c.seq[c.seq.length - 1], c.oppQB); }
      }
      return;
    }
    if (this._cad && !this._cad.hut && !this._cad.usQB && S.phase === 'live' && S.snapT != null && S.t - S.snapT < 0.3) { this._cad.hut = true; this.cadSay('Hut!', this._cad.oppQB); }
    // ---- breakaway countdown ----
    const car = S.carrier; if (S.phase !== 'live' || !car || S.ball.holder !== car || car.down) return;
    const dir = car.team === 'O' ? 1 : -1, toGoal = dir > 0 ? 100 - car.x : car.x, sp = Math.hypot(car.vx, car.vy), vx = car.vx * dir;
    const K = this._cnt || (this._cnt = { start: toGoal, said: {}, n: 0 });
    if (K.done || toGoal > 32 || toGoal < 1) return;
    let near = 99; for (const o of S.P) if (o.team !== car.team && !o.down) { const ahead = (o.x - car.x) * dir; if (ahead > -2.5) near = Math.min(near, Math.hypot(o.x - car.x, o.y - car.y)); }
    const breakaway = K.start - toGoal >= 12 && sp > 5.5 && vx > 3.5 && near > 3.2;
    if (!breakaway && !K.n) return;
    for (const m of [30, 20, 10, 5]) if (toGoal <= m && toGoal > m - 4 && !K.said[m]) {
      K.said[m] = 1; if (!breakaway && m !== 5) continue;
      const last = m === 5;
      const txt = last ? (near > 4 ? `The ${m}... he's going all the way!` : `The ${m}...!`) : K.n ? `the ${m}...` : `He's at the ${m}... `;
      if (last) K.done = true;
      if (this.say(txt, 3, 2, null, { tag: 'count', supersede: true })) { K.n++; S._countdown = true; }
      break;
    }
  },
  play(f) {
    const R = f.R, v = { n: f.whoName, d: f.defWho || ('the ' + f.defName + ' defense'), y: R.yards, off: f.offName, def: f.defName }, usOff = f.usOff;
    if (R.td) {
      if (f.goAhead && f.late) return this.line('tdWin', v, 3, 2);
      if (!usOff && !f.isUser) return this.line('tdOpp', v, 3, 1);
      if (f.tipCatch) return this.line('wowTD', v, 3, 2);
      if (f.counted) return this.line('tdAfterCount', v, 3, 2);   // the countdown already built it up; the finish is short
      if (R.yards >= 75) return this.line('tdHuge', v, 3, 2);
      if (f.contested && U.chance(0.6)) return this.line('contestedTD', v, 3, 2);
      const ok = this.line(R.yards >= 40 ? 'tdLong' : 'td', v, 3, 2);
      if (ok && f.isUser && U.chance(0.35)) setTimeout(() => this.line('smackUs', v, 1, 1), 3200);
      return ok;
    }
    if (R.defTD) return this.line(f.counted || Math.abs(R.yards) >= 40 ? 'pick6Long' : 'pick6', v, 3, 2);
    if (f.tipCatch && R.yards > 0) return this.line('wow', v, 3, 2);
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
