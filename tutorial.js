'use strict';
// =====================================================================
//  INTERACTIVE TUTORIAL — a practice field where the coach walks you through every control.
//  Each step waits until you actually do the thing (checked against the live physics sim),
//  then moves on. Defenders stand still for offensive players so you can learn without pressure.
// =====================================================================
const TUTORIAL = {
  K: (k) => `<kbd>${k}</kbd>`,
  // v38: on a touchscreen the same steps name the on-screen buttons instead of keys
  TK: { off: { Space: 'HURDLE', R: 'SPIN', F: 'STIFF ARM', '↑': 'TRUCK', X: 'PROTECT', Z: 'PITCH', B: 'CALL FOR IT', '↓': 'CATCH', C: 'DIVE', G: 'THROW AWAY', V: 'AUDIBLE', Shift: 'SPRINT', '←': 'JUKE', '→': 'JUKE' },
    QB: { Space: 'SNAP' }, OL: { Space: 'PUNCH' }, def: { Space: 'DIVE', '↑': 'TACKLE', R: 'STRIP', '↓': 'PLAY BALL', '←': 'SWIM', '→': 'BULL', Shift: 'SPRINT' }, K: { Space: 'KICK' } },
  touchText(t, pos) {
    const d = ['DE', 'LB', 'CB'].includes(pos), M = Object.assign({}, d ? this.TK.def : this.TK.off, pos === 'QB' ? this.TK.QB : {}, pos === 'K' ? this.TK.K : {}, pos === 'OL' ? this.TK.OL : {});
    return t.replace(/(<b>)?hold(<\/b>)? <kbd>H<\/kbd> and press <kbd>1<\/kbd>–<kbd>5<\/kbd>/, 'tap <kbd>HOT ROUTE</kbd>, then tap a receiver')
      .replace(/<b>Hold<\/b> <kbd>1<\/kbd>/, '<b>Hold</b> receiver <kbd>1</kbd> (or touch his badge)')
      .replace(/<kbd>W<\/kbd><kbd>A<\/kbd><kbd>S<\/kbd><kbd>D<\/kbd>/g, 'the <kbd>stick</kbd>').replace(/\(the <kbd>stick<\/kbd>\)/g, '(the <kbd>stick</kbd>)')
      .replace(/[Pp]ress <kbd>A<\/kbd> \/ <kbd>D<\/kbd>/g, 'push the <kbd>stick</kbd> left / right').replace(/<kbd>A<\/kbd> \/ <kbd>D<\/kbd>/g, 'the <kbd>stick</kbd> left / right').replace(/<kbd>W<\/kbd>/g, 'the <kbd>stick</kbd> forward')
      .replace(/<kbd>←<\/kbd> (or|\/) <kbd>→<\/kbd>/g, '<kbd>JUKE</kbd>')
      .replace(/<kbd>V<\/kbd> to <b>slide<\/b>/, '<kbd>SLIDE</kbd> to <b>slide</b>')   // v52: V slides once he has the ball (audible before the snap)
      .replace(/<kbd>([^<]+)<\/kbd>/g, (m, k) => M[k] ? `<kbd>${M[k]}</kbd>` : m)
      .replace(/press <kbd>CALL FOR IT<\/kbd> when you're the trailer/, 'tap <kbd>TRAILER</kbd> when you\'re the trailer').replace(/<kbd>SPRINT<\/kbd>/, '<kbd>SPRINT</kbd> (or push the stick to its edge)').replace(/a number until the meter/, 'a receiver button until the meter').replace(/hold a direction \(the <kbd>stick<\/kbd>\)/, 'hold the <kbd>stick</kbd> sideways').replace(/hold a direction/, 'hold the stick');
  },
  stepsFor(pos) {
    const K = this.K, moved = (S, d) => S.user && S.snapT != null && Math.hypot(S.user.x - S.user.startX, S.user.y - S.user.startY) > d;
    const carry = { play: 'run' };
    const common = {
      sprint: { play: 'run', text: `Hold ${K('Shift')} while you run to <b>turbo</b>. It's faster but burns stamina you don't get back this game.`, check: (S) => S.user.turbo && Math.hypot(S.user.vx, S.user.vy) > S.user.maxSpd * 0.85 },
      juke: { play: 'run', text: `Make a man miss: press ${K('←')} or ${K('→')} to juke.`, check: (S) => S.user.move === 'juke' },
      spin: { play: 'run', text: `Press ${K('R')} to <b>spin</b> out of a tackle.`, check: (S) => S.user.move === 'spin' },
      stiff: { play: 'run', text: `Press ${K('F')} to throw a <b>stiff arm</b>.`, check: (S) => S.user.move === 'stiff' },
      truck: { play: 'run', text: `Press ${K('↑')} to lower your shoulder and <b>truck</b> a defender.`, check: (S) => S.user.move === 'truck' },
      hurdle: { play: 'run', text: `Press ${K('Space')} to <b>hurdle</b> a diving tackler.`, check: (S) => S.user.move === 'hurdle' },
      protect: { play: 'run', text: `In traffic, hold ${K('X')} to <b>protect the ball</b> (fewer fumbles, less speed).`, check: (S) => S.user.protect && S.carrier === S.user },
      lateral: { play: 'run', text: `Teammates trailing you show a green <b>Z ⟲</b>. Press ${K('Z')} to <b>lateral</b> it back to them. NPC ball carriers can lateral to you too — press ${K('B')} when you're the trailer to call for it.`, check: (S) => (S.laterals || 0) > 0 },
    };
    if (pos === 'HB') return [
      Object.assign({ text: `The QB hands you the ball. Hold ${K('W')} to run upfield. ${K('W')}${K('A')}${K('S')}${K('D')} moves you relative to the camera, and behind the line you follow your blockers to the hole.` }, carry, { check: (S) => S.carrier === S.user && S.user.x > S.los + 3 }),
      common.sprint, common.juke, common.spin, common.stiff, common.truck, common.hurdle, common.protect, common.lateral,
      { play: 'rbpass', text: `Pass play: you run a route out of the backfield. When you're open, press ${K('B')} to <b>call for the ball</b> — the QB is more likely to come your way (and might force it).`, check: (S) => S.callBall != null },
      { play: 'rbpass', text: `As the ball arrives press ${K('↓')} to catch it.`, check: (S) => S.caught === S.user },
    ];
    if (pos === 'WR') return [
      { play: 'wrpass', text: `The QB snaps automatically. Your route runs itself if you don't steer, or take over with ${K('W')}${K('A')}${K('S')}${K('D')}. Press ${K('B')} to <b>call for the ball</b> when you're open.`, check: (S) => S.callBall != null },
      { play: 'wrpass', text: `As the ball arrives press ${K('↓')} to catch it.`, check: (S) => S.caught === S.user },
      { play: 'wrpass', text: `After the catch you're a ball carrier: press ${K('←')} / ${K('→')} to juke.`, check: (S) => S.carrier === S.user && S.user.move === 'juke' },
      { play: 'wrpass', text: `Hold ${K('Shift')} after the catch to turbo away.`, check: (S) => S.carrier === S.user && S.user.turbo },
      Object.assign({}, common.lateral, { play: 'wrpass', check: (S) => (S.laterals || 0) > 0 && (S.latFrom === S.user || (S.latTo === S.user && S.carrier === S.user)) }),
    ];
    if (pos === 'QB') return [
      { play: 'pass', text: `You're under center for a pass. Press ${K('Space')} to <b>snap</b> the ball.`, check: (S) => S.phase === 'live' },
      { play: 'pass', text: `You drop back automatically. Each receiver has a number over his head. <b>Hold</b> ${K('1')} to charge a throw to receiver ①, then <b>release</b> to throw.`, check: (S) => S.thrown && S.pass && S.pass.target },
      { play: 'pass', text: `The meter is your <b>accuracy</b>: hold a number and release it while the marker is in the <b>green zone</b> (the bright notch is perfect). Early or late sprays the ball.`, check: (S) => S.thrown && (S.lastGrade === 'good' || S.lastGrade === 'perfect') },
      { play: 'pass', text: `<b>Lead your receiver</b>: hold a direction (${K('W')}${K('A')}${K('S')}${K('D')}) while you release the throw.`, check: (S) => S.thrown && S.lastLead },
      { play: 'pass', text: `No one open? Press ${K('G')} to <b>throw it away</b> (stay outside the tackle box or it's grounding).`, check: (S) => S.pass && S.pass.away },
      { play: 'pass', pre: true, text: `Before the snap press ${K('V')} to <b>audible</b> to a different play from the same formation.`, check: (S, T) => T.audibled },
      { play: 'pass', pre: true, text: `Hot route: before the snap, <b>hold</b> ${K('H')} and press ${K('1')}–${K('5')} to change that receiver's route.`, check: (S) => (S.hot || 0) > 0 },
      { play: 'pass', text: `Scramble: after the snap, run past the line of scrimmage, then press ${K('V')} to <b>slide</b> and protect yourself.`, check: (S) => S.result && S.result.type === 'slide' },
      { play: 'option', text: `Speed option: take it to the edge with the back trailing you, then press ${K('Z')} to <b>pitch</b> to him (it has to go backward, or it's an illegal forward pass).`, check: (S) => (S.laterals || 0) > 0 },   // v52: a play with a trailer by design (a pass play rarely had one behind the scrambling QB)
    ];
    if (pos === 'DE') return [
      { play: 'run', pre: true, text: `Before the snap, press ${K('A')} / ${K('D')} to <b>shade</b> your alignment. Don't cross the line early — that's offside.`, check: (S, T) => S.user && Math.abs(S.user.y - T.y0) > 0.5 },
      { play: 'pass', text: `Explode off the ball: move forward (${K('W')}) the instant the ball is snapped for a <b>great get-off</b>.`, check: (S) => S.user.gotOff },
      { play: 'pass', text: `When a blocker engages you, press ${K('←')} for a <b>finesse</b> move or ${K('→')} for a <b>power</b> move.`, check: (S) => !!S.ev.rushMove },
      { play: 'run', text: `Make a tackle: run into the ball carrier. ${K('Space')} dives, ${K('↑')} is a hit stick.`, solo: true, check: (S) => S.ev.tackler === S.user || S.ev.assists.includes(S.user) },
      { play: 'run', solo: true, text: `Near the carrier, press ${K('R')} to go for a <b>strip</b>.`, check: (S) => S.user.move === 'strip' },
    ];
    if (pos === 'LB' || pos === 'CB') return [
      { play: 'pass', pre: true, text: `Before the snap, press ${K('A')} / ${K('D')} to <b>shade</b> your alignment. Your assignment (man or zone) is shown on the play call.`, check: (S, T) => S.user && Math.abs(S.user.y - T.y0) > 0.5 },
      { play: 'pass', text: `After the snap, play your assignment with ${K('W')}${K('A')}${K('S')}${K('D')} — stay between your man and the end zone.`, check: (S) => moved(S, 4) },
      { play: 'pass', text: `When the ball is in the air, press ${K('↓')} to play the ball.`, check: (S) => S.thrown && S.user.uCatch != null },
      { play: 'run', text: `Make a tackle: run into the ball carrier. ${K('Space')} dives, ${K('↑')} lands a hit stick.`, solo: true, check: (S) => S.ev.tackler === S.user || S.ev.assists.includes(S.user) },
    ];
    if (pos === 'OL') return [
      { play: 'run', text: `Run block: the ball snaps on its own. Steer into the defender with the red ring using ${K('W')}${K('A')}${K('S')}${K('D')} and stay on him.`, check: (S) => S.user && !!S.user.eng },
      { play: 'pass', text: `Pass protection: when the rusher engages you, press ${K('Space')} to <b>punch</b> — it stuns him and buys your QB time.`, check: (S) => S.user && S.user.punch > 0 && !!S.user.eng },
      { play: 'pass', text: `Stay square: slide with ${K('A')} / ${K('D')} to mirror him and keep him off the QB until the ball is out.`, check: (S) => S.thrown && S.user && !S.user.down },
    ];
    // kicker
    return [
      { play: 'fg', text: `Field goal. Press ${K('A')} / ${K('D')} to <b>aim</b> — watch the wind arrow.`, check: (S, T) => S.kick && Math.abs(S.kick.aim - T.aim0) > 0.02 },
      { play: 'fg', text: `Press ${K('Space')} to start the kick meter.`, check: (S) => S.kick && S.kick.stage >= 1 },
      { play: 'fg', text: `Press ${K('Space')} again to set <b>power</b> at the top of the meter.`, check: (S) => S.kick && S.kick.stage >= 2 },
      { play: 'fg', text: `Press ${K('Space')} a third time to set <b>accuracy</b> as the needle crosses the middle.`, check: (S) => S.kick && S.kick.stage >= 3 },
      { play: 'kickoff', text: `Kickoffs use the same three presses. Kick off now.`, check: (S) => S.kick && S.kick.stage >= 3 },
    ];
  },
  pickPlay(kind) {
    if (kind === 'run') return PLAYS.find((p) => p.type === 'run' && p.carrier === 'RB' && !p.toss && !p.option) || PLAYS[0];
    if (kind === 'option') return PLAYS.find((p) => p.id === 'speedopt') || PLAYS.find((p) => p.option) || PLAYS[0];
    if (kind === 'rbpass') return PLAYS.find((p) => p.type === 'pass' && p.routes && p.routes.RB && p.routes.RB !== 'block') || PLAYS.find((p) => p.type === 'pass');
    if (kind === 'wrpass') return PLAYS.find((p) => p.type === 'pass' && !p.pa && p.routes && p.routes.X && p.read && p.read[0] === 'X') || PLAYS.find((p) => p.type === 'pass');
    return PLAYS.find((p) => p.type === 'pass' && !p.pa && !p.screen) || PLAYS.find((p) => p.type === 'pass');
  },

  start(C, done) {
    this.C = C; this.done = done; this.prevM = MATCH.M; this.prevC = MATCH.C;
    Object.defineProperty(C, 'tutorial', { value: true, writable: true, configurable: true, enumerable: false });
    MATCH.C = C; const M = MATCH.newMatch(C, Math.min(C.season ? C.season.gi : 0, ((C.season && C.season.schedule) || [1]).length - 1));
    M.weather = { type: 'clear', temp: 70, night: false }; M.wind = { x: 0, y: 0 }; M.windMph = 0; M.rival = false; M.po = false; M.mom = -30;
    MATCH.M = M; this.M = M;
    this.steps = this.touchSteps(C.player.pos, this.stepsFor(C.player.pos)); this.i = 0; this.audibled = false;
    UI.show('match'); IN.active = true;
    if (!RN.cv) RN.init(document.getElementById('field')); else RN.resize();
    RN.crowdKey = null; RN.initAgents(MATCH.fieldInfo()); MATCH.renderBug(); MATCH.hidePanels();
    document.getElementById('tutor').classList.remove('hidden');
    this.newPlay();
    let last = performance.now(), acc = 0;
    const loop = (now) => {
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (IN.p('Escape')) { IN.flush(); return this.exit(); }
      if (IN.p('Enter')) { IN.flush(); this.advance(true); return; }
      const S = this.S, st = this.steps[this.i];
      if (S.phase === 'pre' && S.kind === 'scrimmage' && S.userSlot === 'QB' && S.user && IN.p('KeyV')) { IN.flush(); this.audible(); return; }   // v38: flush, or the same press re-audibles every frame and the step never checks
      acc += dt; let first = true;
      while (acc >= PHY.DT) { RN.ipSnap(this.S); stepPlay(this.S, PHY.DT, IN); if (first) { IN.flush(); first = false; } acc -= PHY.DT; if (this.S.over) break; }
      RN.ipRun(this.S, acc / PHY.DT, () => { RN.follow(this.S, dt); RN.draw(this.S, MATCH.fieldInfo()); });
      if (this.S.sfx && this.S.sfx.length) { for (const e of this.S.sfx) AUDIO.play(e); this.S.sfx.length = 0; }
      while (this.msgShown < this.S.msgs.length) { const m = this.S.msgs[this.msgShown++]; if (m) MATCH.flash(m); }
      if (st && !this.okT && this.S.user && st.check(this.S, this)) { this.okT = 1.1; AUDIO.pop && AUDIO.pop(0.35); this.render(true); }
      if (this.okT) { this.okT -= dt; if (this.okT <= 0) { this.okT = 0; this.advance(false); return; } }
      if (this.S.over || (this.S.phase === 'dead' && this.S.deadT > 1.2)) this.newPlay();
    };
    this.raf = requestAnimationFrame(loop);
  },
  newPlay() {
    const st = this.steps[this.i] || this.steps[this.steps.length - 1], M = this.M, C = this.C;
    const def = ['DE', 'LB', 'CB'].includes(C.player.pos);
    M.poss = def ? 'them' : 'us'; M.ballOn = 35; M.down = 1; M.toGo = 10; M.mark = 45; M.hashY = 0;
    let kind = 'scrimmage', play = null;
    if (st.play === 'fg') { kind = 'fg'; M.ballOn = 75; M.poss = 'us'; }
    else if (st.play === 'kickoff') { kind = 'kickoff'; M.poss = 'us'; }
    else play = this.pickPlay(st.play);
    const s = MATCH.setupFor(kind, play, def ? (st.play === 'pass' ? 'C1' : 'C3') : 'C3');
    s.practice = true; s.pulse = { v: 0, vsUser: false };
    if (st.solo) s.soloTackle = true;   // v38: tackling steps — the other defenders pursue but leave the tackle to you, so you can actually try it
    this.S = createPlay(s);
    if (/^(wrpass|rbpass)$/.test(st.play) && this.S.user) this.S.setup.forceTarget = this.S.user.slot;   // v38: catching steps — the ball comes to you, so there is something to catch
    this.msgShown = 0; this.y0 = this.S.user ? this.S.user.y : 0; this.aim0 = this.S.kick ? this.S.kick.aim : 0;
    if (!['QB'].includes(C.player.pos) && kind === 'scrimmage') this.S.snapAt = st.pre ? 3.2 : 1.1;
    RN.follow(this.S, 0, true); this.render(false);
  },
  audible() {
    const S = this.S, cur = S.setup.play, same = PLAYS.filter((p) => p.form === cur.form && p !== cur);
    if (!same.length) return; const s = MATCH.setupFor('scrimmage', U.pick(same), S.setup.defCall); s.practice = true; s.pulse = { v: 0, vsUser: false };
    this.S = createPlay(s); this.msgShown = 0; this.audibled = true; MATCH.flash('AUDIBLE · ' + s.play.name.toUpperCase());
  },
  // v38: touchscreens get the same steps plus the ones only a touchscreen has (throwing by touching a receiver on the field,
  // tapping the field to snap). Each one is checked by doing it, like every other step.
  touchSteps(pos, list) {
    if (typeof TOUCH === 'undefined' || !TOUCH.active) return list;
    const out = list.slice();
    if (pos === 'QB') {
      out.splice(1, 0, { play: 'pass', touch: true, text: 'Snap it a different way: <b>tap anywhere on the field</b> (SNAP works too — use whichever is easier).', check: (S) => S.phase === 'live' && TOUCH._fieldSnapAt && Date.now() - TOUCH._fieldSnapAt < 8000 });
      const i = out.findIndex((x) => /BULLET/.test(x.text)); out.splice(i < 0 ? 3 : i + 1, 0, { play: 'pass', touch: true, text: 'Throw without the buttons: <b>touch a receiver\'s coloured badge on the field</b> and let go. Hold longer for more zip.', check: (S) => S.thrown && TOUCH._badgeAt && Date.now() - TOUCH._badgeAt < 8000 });
    }
    return out;
  },
  advance(skip) {
    this.i++; this.audibled = false;
    if (this.i >= this.steps.length) return this.finish();
    const prev = this.steps[this.i - 1], cur = this.steps[this.i];
    if (skip || prev.play !== cur.play || cur.pre || this.S.phase !== 'live') this.newPlay(); else this.render(false);
  },
  render(ok) {
    const st = this.steps[this.i]; if (!st) return;
    document.getElementById('tutor').innerHTML = `<div class="tu-head"><span>INTERACTIVE TUTORIAL · ${POSITIONS[this.C.player.pos].name.toUpperCase()}</span><b>STEP ${this.i + 1} / ${this.steps.length}</b></div>
      <div class="tu-text ${ok ? 'ok' : ''}">${ok ? '✓ ' : ''}${typeof TOUCH !== 'undefined' && TOUCH.active ? this.touchText(st.text, this.C.player.pos) : st.text}</div>
      <div class="tu-dots">${this.steps.map((_, j) => `<i class="${j < this.i ? 'done' : j === this.i ? 'cur' : ''}"></i>`).join('')}</div>
      <div class="tu-foot">${typeof TOUCH !== 'undefined' && TOUCH.active ? '<button class="btn sm ghost" data-tu="skip">Skip step</button> <button class="btn sm ghost" data-tu="exit">Leave tutorial</button>' : `${this.K('Enter')} skip this step · ${this.K('Esc')} leave the tutorial`}</div>`;
    const tu = document.getElementById('tutor'); tu.onclick = (e) => { const b = e.target.closest('[data-tu]'); if (b) IN.tTap(b.dataset.tu === 'skip' ? 'Enter' : 'Escape'); };
  },
  finish() {
    cancelAnimationFrame(this.raf);
    const C = this.C, first = !C.tutorialDone; C.tutorialDone = true; if (first && !C.scratch) C.player.sp += 2;
    if (typeof TOUCH !== 'undefined' && TOUCH.active) TOUCH.tut('done');   // v38: this device has been through the touch tutorial
    document.getElementById('tutor').classList.add('hidden');
    UI.modal(`<div class="story"><div class="kicker">TUTORIAL COMPLETE</div><h2>YOU'RE READY</h2><p>You can replay the tutorial any time from <b>Save / Settings</b>, and every control is listed under <b>Controls</b>.${first ? ' <b>+2 skill points</b> for finishing.' : ''}</p><div class="choices"><button class="btn gold" data-m="ok">LET'S GO</button></div></div>`, () => { UI.closeModal(); this.exit(); });
  },
  exit() {
    cancelAnimationFrame(this.raf); IN.active = false; IN.flush(); AUDIO.silenceBeds && AUDIO.silenceBeds();
    document.getElementById('tutor').classList.add('hidden'); MATCH.hidePanels();
    document.getElementById('playclock').classList.add('hidden');
    const C = this.C; delete C.tutorial; MATCH.M = this.prevM; MATCH.C = this.prevC || C;
    SAVE.autosave(C); UI.show('app'); const d = this.done; this.done = null; d && d();
  },
};
