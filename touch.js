'use strict';
// =====================================================================================================================
//  v38 TOUCH — on-screen controls for phones and tablets.
//  The controls drive the same key codes the keyboard and the controller use (IN.tPress / IN.tRelease), so every mode —
//  career, franchise, 1v1, practice, the tutorial — gets them with no per-mode code, and the engine never changes.
//  · left thumb: a floating stick (lands wherever the thumb touches in the lower-left), 8-way like WASD; optional
//    sprint by pushing the stick to its rim
//  · right thumb: a cluster that only shows what the moment allows (snap / hot route / audible before the snap, coloured
//    receiver buttons with their routes while you can throw, ball-carrier moves, catch buttons with the ball in the air,
//    defensive buttons, punch for blockers, the 3-tap kick meter, fair catch on punts)
//  · receivers can also be thrown to by touching their badge on the field (hold and let go in the green zone; v52 tap-to-throw lets go in the zone by itself)
//  · every finger is tracked by pointer id; lifting, cancelling, losing capture, rotating, hiding the tab or a context
//    change releases what that finger held, so a key can never stay stuck down
// =====================================================================================================================
const TOUCH = {
  coarse: false, active: false, el: null, key: '', spec: null, fingers: new Map(), hot: false, raf: 0, lastBtnAt: {},
  RCOL: ['#3ba9ff', '#ff4d6d', '#ffd23f', '#3ddc84', '#c084fc'],
  pref(k, d) { const v = typeof PREFS !== 'undefined' ? PREFS.d[k] : undefined; return v == null ? d : v; },
  mode() { return this.pref('touch', 'auto'); },   // auto | on | off
  want() { const m = this.mode(); return m === 'on' || (m === 'auto' && this.coarse); },
  init() {
    if (this._init || typeof document === 'undefined') return; this._init = true;
    try { this.coarse = (matchMedia('(pointer: coarse)').matches || matchMedia('(hover: none)').matches) && (navigator.maxTouchPoints || 0) > 0; } catch (e) { this.coarse = false; }
    addEventListener('touchstart', () => { if (!this.coarse) { this.coarse = true; this.apply(); } }, { passive: true, capture: true });
    const drop = () => this.releaseAll();
    addEventListener('blur', drop); addEventListener('pagehide', drop); addEventListener('orientationchange', () => { drop(); setTimeout(() => this.scale(), 250); });
    addEventListener('resize', () => this.scale());
    document.addEventListener('visibilitychange', () => { if (document.hidden) drop(); });
    // iOS: no double-tap zoom / long-press callout inside the game (menus keep normal scrolling)
    document.addEventListener('gesturestart', (e) => { if (this.inGame()) e.preventDefault(); });
    this.build(); this.buildGate(); this.apply();
    // phones play sideways: full screen + landscape lock where the browser allows it (Android Chrome, installed app), on the first tap
    addEventListener('touchend', () => this.goFull(), { passive: true });
    this.loop();
  },
  // v52: the overlay's frame loop runs only while touch controls are on — a mouse-and-keyboard machine no longer spends
  // a callback every display frame (menus included) on an overlay it never shows
  loop() {
    if (this.raf || !this.active) return;
    const tick = () => { if (!this.active) { this.raf = 0; try { this.frame(); } catch (e) { } return; } this.raf = requestAnimationFrame(tick); try { this.frame(); } catch (e) { /* never let the overlay break a game */ } };
    this.raf = requestAnimationFrame(tick);
  },
  apply() {
    this.active = this.want(); this.loop();
    const de = document.documentElement; de.classList.toggle('touchui', this.active);
    de.classList.toggle('tc-lefty', !!this.pref('tLefty', false));
    this.scale();
    if (!this.active) { this.releaseAll(); if (this.el) this.el.classList.add('off'); }
  },
  // control size: the player's choice, trimmed on short screens (a phone held sideways is ~360–430 px tall)
  scale() {
    const base = { s: 0.86, m: 1, l: 1.16 }[this.pref('tSize', 'm')] || 1, h = Math.min(innerHeight, innerWidth), k = h < 340 ? 0.78 : h < 400 ? 0.86 : h < 460 ? 0.93 : 1;
    document.documentElement.style.setProperty('--tcs', (base * k).toFixed(3));
    // safe-area insets (notch, rounded corners, home bar) for the canvas HUD, read from CSS env() through a probe
    try {
      let pr = this._probe; if (!pr) { pr = this._probe = document.createElement('div'); pr.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)'; document.body.appendChild(pr); }
      const cs = getComputedStyle(pr); if (typeof RN !== 'undefined') RN.safe = { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
    } catch (e) { }
  },
  // ---------------------------------------------------------------- v38: phones are landscape-only
  // A phone is a touchscreen whose short side is under 500 CSS px (tablets keep both orientations). Held upright, the whole
  // game is covered by a "turn your phone" card — and a live play pauses — until it is turned sideways again.
  phone() { return this.coarse && Math.min(screen.width || innerWidth, screen.height || innerHeight, Math.max(innerWidth, innerHeight)) < 500; },
  buildGate() {
    const g = document.createElement('div'); g.id = 'rotGate'; g.hidden = true;
    g.innerHTML = `<div class="rg-in"><div class="rg-ph"><i></i></div><b>TURN YOUR PHONE SIDEWAYS</b><span>Road to Glory plays in landscape.</span></div>`;
    document.body.appendChild(g); this.gate = g;
    const chk = () => this.checkGate(); addEventListener('resize', chk); addEventListener('orientationchange', () => setTimeout(chk, 120));
    if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', chk);
    chk();
  },
  checkGate() {
    if (!this.gate) return;
    const up = this.phone() && innerHeight > innerWidth && this.pref('tGate', true);
    if (up === !this.gate.hidden) return;
    this.gate.hidden = !up; document.documentElement.classList.toggle('rot-gate', up);
    if (up) { this.releaseAll(); const S = this.play(); if (S && S.phase === 'live' || (S && S.phase === 'pre')) this.sys('pause'); }
  },
  goFull() {
    if (this._fullTried || !this.phone() || !this.pref('tFull', true)) return; this._fullTried = true;
    const standalone = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone;
    const lock = () => { try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => { }); } catch (e) { } };
    if (standalone) return lock();
    const de = document.documentElement, rf = de.requestFullscreen || de.webkitRequestFullscreen;
    if (!rf || document.fullscreenElement) return lock();
    try { const p = rf.call(de, { navigationUI: 'hide' }); if (p && p.then) p.then(lock).catch(() => { }); else lock(); } catch (e) { }
  },
  // ---------------------------------------------------------------- v38: first time on a touchscreen → offer the tutorial
  // Stored per device (not per account): the controls are different here even for a player with years of saves.
  tut(v) { try { if (v !== undefined) localStorage.setItem('rtg_touch_tut', v); return localStorage.getItem('rtg_touch_tut'); } catch (e) { return v || null; } },
  wantTut() { return this.active && !this.tut() && !this._tutAsked; },
  // title screen: first launch on this device
  offerTut(onPlay) {
    if (!this.wantTut()) return false; this._tutAsked = true;
    UI.modal(`<div class="story"><div class="kicker">FIRST TIME ON THIS DEVICE</div><h2>LEARN THE TOUCH CONTROLS</h2>
      <p>On a touchscreen you play with a stick under your left thumb and buttons that change with the play. The interactive tutorial puts you on the field to try each one — snap, throw, run, tackle or kick — and moves on when you've done it.</p>
      <p class="dim">Takes about two minutes. It's in <b>Practice</b> on the title screen any time.</p>
      <div class="row mact"><button class="btn gold big" data-m="go">START THE TUTORIAL</button><button class="btn ghost" data-m="later">Later</button><button class="btn ghost" data-m="no">I know the controls</button></div></div>`,
      (m) => { if (m === 'go') { UI.closeModal(); onPlay(); } else if (m === 'later') UI.closeModal(); else if (m === 'no') { this.tut('skip'); UI.closeModal(); } });
    return true;
  },
  // first live game on this device (if the title offer was put off): learn as your own player, or play
  gameTut(C, play, learn) {
    if (!this.active || this.tut() || this._gameAsked) return false; this._gameAsked = true;
    UI.modal(`<div class="story"><div class="kicker">FIRST GAME ON THIS DEVICE</div><h2>TRY THE CONTROLS FIRST?</h2>
      <p>A short interactive tutorial as your ${U.esc((typeof POSITIONS !== 'undefined' && POSITIONS[C.player.pos] && POSITIONS[C.player.pos].name) || C.player.pos)}: every touch button you'll use, on the field, one at a time.</p>
      <div class="row mact"><button class="btn gold big" data-m="learn">TUTORIAL FIRST</button><button class="btn ghost" data-m="play">Play now</button><button class="btn ghost" data-m="no">Don't ask again</button></div></div>`,
      (m) => { UI.closeModal(); if (m === 'learn') learn(); else { if (m === 'no') this.tut('skip'); play(); } });
    return true;
  },
  inGame() { const m = document.getElementById('match'); return !!m && !m.classList.contains('hidden'); },
  // ---------------------------------------------------------------- DOM
  build() {
    const host = document.getElementById('match'); if (!host) return;
    const el = document.createElement('div'); el.id = 'tc'; el.className = 'tc off';
    el.innerHTML = `<div class="tc-zone" id="tcZone"><div class="tc-base"><i class="tc-knob"></i></div><span class="tc-ghost">MOVE</span></div>
      <div class="tc-top"><button class="tc-sys" data-sys="pause" aria-label="Pause">❚❚</button><button class="tc-sys" data-sys="cam" aria-label="Camera">🎥</button></div>
      <div class="tc-hint" id="tcHint"></div><div class="tc-row" id="tcRow"></div><div class="tc-btns" id="tcBtns"></div>
`;
    host.appendChild(el); this.el = el; this.zone = el.querySelector('#tcZone'); this.base = el.querySelector('.tc-base'); this.knob = el.querySelector('.tc-knob');
    this.btnBox = el.querySelector('#tcBtns'); this.rowBox = el.querySelector('#tcRow'); this.hintEl = el.querySelector('#tcHint');
    // one capture-phase handler owns every finger that lands on the overlay
    el.addEventListener('pointerdown', (e) => this.down(e), { passive: false });
    el.addEventListener('pointermove', (e) => this.move(e), { passive: false });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, (e) => this.up(e), { passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  },
  // ---------------------------------------------------------------- which play the human is controlling
  play() {
    if (!this.inGame()) return null;
    if (typeof LIVE !== 'undefined' && LIVE.S && Date.now() - LIVE.at < 400 && !LIVE.S.over) return LIVE.S;
    if (typeof MP !== 'undefined' && MP.role === 'guest' && MP.S && !MP.S.over) return MP.S;   // the 1v1 guest mirrors the host's play
    return null;
  },
  me(S) { try { return typeof RN !== 'undefined' ? RN.meOf(S) : S.user; } catch (e) { return S.user; } },
  // ---------------------------------------------------------------- the buttons that fit this moment
  // a button: { id, code, label, sub, cls, hold, slot (p0 = big corner button … p7), col }
  ctx() {
    const S = this.play();
    const pz = document.getElementById('pause'); if (pz && !pz.classList.contains('hidden')) return { key: 'paused', btns: [], stick: false, sys: true, nosys: true };
    const ps = document.getElementById('presnap'), modal = document.getElementById('modal');
    if (ps && !ps.classList.contains('hidden')) return { key: 'panel', btns: [], stick: false, sys: true, nosys: true };
    if (!S) return { key: 'none', btns: [], stick: false };
    if ((ps && !ps.classList.contains('hidden')) || (modal && !modal.classList.contains('hidden')) || S.replaying) return { key: 'panel', btns: [], stick: false, sys: true, nosys: true };
    const me = this.me(S); if (!me) return { key: 'watch', btns: [], stick: false, sys: true };
    const B = (id, code, label, slot, o) => Object.assign({ id, code, label, slot }, o || {});
    const sprint = B('sprint', 'ShiftLeft', 'SPRINT', 'p5', { hold: true, cls: 'spr' });
    const K = S.kick && typeof S_get === 'function' ? (S.kind === 'punt' ? S_get(S, 'P', 'O') : S_get(S, 'K', 'O')) : null;
    if (S.kick && K && K.isUser && K === me && S.kick.stage <= 2) {
      const st = S.kick.stage, punt = S.kind === 'punt';
      return { key: 'kick' + st, stick: st === 0, fieldTap: st > 0 ? 'Space' : null, hint: st === 0 ? (punt ? 'Stick: aim · up/down = high / low punt' : 'Stick: aim left / right') : st === 1 ? 'Tap at full power' : 'Tap in the green',
        btns: [B('kick', 'Space', st === 0 ? 'KICK' : st === 1 ? 'POWER' : 'AIM', 'p0', { cls: 'pri', sub: st === 0 ? 'start meter' : 'tap' })] };
    }
    if (S.phase === 'pre') {
      if (me.team === 'O' && S.user === me && S.userSlot === 'QB' && S.kind === 'scrimmage') {
        if (this.hot && this._hotS !== S) this.hot = false;   // a new play starts with the normal pre-snap buttons
        if (this.hot) return { key: 'hot', stick: false, hint: 'Tap a receiver to change his route', btns: this.recvBtns(S, me, true).concat([B('hotx', null, 'DONE', 'p7', { act: 'hot', cls: 'sm' })]) };
        const b = [B('snap', 'Space', 'SNAP', 'p0', { cls: 'pri' }), B('hot', null, 'HOT ROUTE', 'p1', { act: 'hot' })];
        if (!(S.setup && S.setup.mp)) b.push(B('aud', 'KeyV', 'AUDIBLE', 'p2', { tap: true }));
        return { key: 'qbpre' + b.length, stick: false, btns: b, fieldTap: 'Space', hint: 'Tap SNAP — or anywhere on the field' };
      }
      if (me.team === 'D') return { key: 'dpre', stick: true, hint: 'Shade before the snap', btns: [] };
      return { key: 'opre', stick: true, hint: S.kind === 'scrimmage' ? 'Ball snaps on its own' : '', btns: [] };
    }
    if (S.phase !== 'live') return { key: 'dead', btns: [], stick: false, sys: true };
    const car = S.carrier, onO = car ? car.team === me.team : me.team === 'O';
    // a QB (or trick-play passer) who can still throw
    const trP = S.tr && S.tr.passer === me;
    const canThrow = car === me && (me.slot === 'QB' || trP) && !S.thrown && me.x < S.los + 0.2 && S.kind === 'scrimmage' && S.play && (S.play.type === 'pass' || trP);
    if (canThrow) {
      const b = this.recvBtns(S, me, false); b.push(B('away', 'KeyG', 'THROW AWAY', 'p7', { cls: 'sm' })); b.push(Object.assign({}, sprint, { slot: 'p6' }));
      return { key: 'pass' + b.length, stick: true, pass: true, hint: this.pref('tPass', 'hold') === 'tap' ? 'Tap a receiver to throw' : 'Hold a receiver, let go in the green zone · or touch his badge', btns: b };
    }
    if (car === me) {
      const b = [Object.assign({}, sprint, { slot: 'p0', cls: 'pri spr' }), B('juke', 'juke', 'JUKE', 'p1'), B('spin', 'KeyR', 'SPIN', 'p2'), B('stiff', 'KeyF', 'STIFF ARM', 'p3'), B('truck', 'KeyT', 'TRUCK', 'p4'), B('hurdle', 'Space', 'HURDLE', 'p5')];
      if (S.kind === 'scrimmage' && S.play && S.play.option && me.slot === 'QB' && !S.optionDone) b[5] = B('give', 'Digit5', 'GIVE', 'p5', { sub: 'read option' });   // the mesh read: hand it off or keep
      const row = [B('protect', 'KeyX', 'PROTECT', 'r', { hold: true }), B('dive', 'KeyE', 'DIVE', 'r')];
      let trail = null; try { trail = typeof trailerFor === 'function' && S.kind !== 'fg' && S.kind !== 'pat' ? trailerFor(S, me) : null; } catch (e) { trail = null; }
      if (trail) row.push(B('pitch', 'KeyZ', 'PITCH', 'r'));
      if (S.kind === 'kickoff' || S.kind === 'punt' || me.slot === 'QB') row.push(B('down', 'KeyV', me.slot === 'QB' ? 'SLIDE' : 'KNEEL', 'r'));
      return { key: 'run' + b[5].id + row.map((x) => x.id).join(), stick: true, btns: b.concat(row) };
    }
    const air = S.ball && S.ball.st === 'air';
    if (onO) {
      if (S.kind === 'punt' || S.kind === 'kickoff') return { key: 'stO', stick: true, btns: [Object.assign({}, sprint, { slot: 'p0', cls: 'pri spr' })] };
      if (air && S.thrown && me.slot !== 'QB' && me.role !== 'OL') return { key: 'oair', stick: true, hint: 'Catch it!', btns: [B('catch', 'ArrowDown', 'CATCH', 'p0', { cls: 'pri' }), B('aggr', 'KeyJ', 'HIGH-POINT', 'p1'), B('poss', 'KeyK', 'SECURE', 'p2'), B('rac', 'KeyL', 'RUN AFTER', 'p3'), sprint] };
      const b = [Object.assign({}, sprint, { slot: 'p0', cls: 'pri spr' })];
      if (!S.thrown && S.play && S.play.type === 'pass' && !S.runPhase && me.route) b.push(B('call', 'KeyB', 'CALL FOR IT', 'p1'));
      else if (car && car.team === me.team) b.push(B('trail', 'KeyB', 'TRAILER', 'p1'));
      if (me.eng || me.role === 'OL') b.push(B('punch', 'Space', 'PUNCH', 'p2'));
      return { key: 'o' + b.map((x) => x.id).join(), stick: true, btns: b };
    }
    // defense (including the kicking team covering a return)
    if (S.kind === 'punt' && !car && S.ball && S.ball.st === 'kick' && me.team === 'D' && !me.fcSignal)
      return { key: 'fc', stick: true, btns: [B('fc', 'KeyF', 'FAIR CATCH', 'p0', { cls: 'pri' }), sprint] };
    if (air) return { key: 'dair', stick: true, hint: 'Play the ball', btns: [B('play', 'ArrowDown', 'PLAY BALL', 'p0', { cls: 'pri' }), B('pick', 'KeyJ', 'PICK', 'p1'), B('swat', 'KeyL', 'SWAT', 'p2'), sprint] };
    const b = [Object.assign({}, sprint, { slot: 'p0', cls: 'pri spr' }), B('hit', 'KeyF', 'TACKLE', 'p1', { sub: 'hit stick' }), B('dive', 'Space', 'DIVE', 'p2'), B('strip', 'KeyR', 'STRIP', 'p3')];
    if (me.eng) { b.push(B('fin', 'KeyQ', 'SWIM', 'p4', { sub: 'finesse' })); b.push(B('pow', 'KeyE', 'BULL', 'p5', { sub: 'power' })); }
    if (S.setup && S.setup.mp && me === S.user2) b.push(B('sw', 'Tab', 'SWITCH', 'r'));
    return { key: 'd' + b.map((x) => x.id).join(), stick: true, btns: b };
  },
  recvBtns(S, me, hot) {
    const trP = S.tr && S.tr.passer === me, keys = trP ? S.tr.read : (typeof QB_KEYS !== 'undefined' ? QB_KEYS : []), out = [];
    keys.forEach((slot, i) => {
      if (i > 4) return; const r = typeof S_get === 'function' ? S_get(S, slot, 'O') : null; if (!r || (!hot && !r.route && !trP)) return;
      const rt = r.route ? String(r.route.name || '').replace(/\d+$/, '').toUpperCase() : (hot ? 'BLOCK' : '');
      out.push({ id: 'r' + (i + 1), code: 'Digit' + (i + 1), label: String(i + 1), sub: (rt || slot) + (r.num != null ? ' · #' + r.num : ''), slot: 'q' + i, cls: 'rcv', col: this.RCOL[i], hold: !hot, recv: i, hotRoute: hot });
    });
    return out;
  },
  // ---------------------------------------------------------------- per-frame update
  frame() {
    if (!this.el) return;
    const on = this.active && this.inGame();
    this.el.classList.toggle('off', !on);
    if (!on) { if (this.key !== 'off') { this.releaseAll(); this.key = 'off'; } return; }
    const c = this.ctx();
    if (c.key !== this.key) this.render(c);
    // live labels (kick meter stage) and the portrait hint
    this.fitBug();
  },
  // the broadcast scorebug keeps all its segments; on a narrow screen it is scaled to fit beside the pause / camera buttons
  fitBug() {
    const sb = document.getElementById('scorebug'); if (!sb || !sb.firstChild) return;
    const w = sb.scrollWidth, room = innerWidth - 116 - (this._sl || 0); if (!w) return;
    const k = Math.min(1, room / w), key = w + ':' + innerWidth;
    if (this._bugK === key) return; this._bugK = key;
    sb.style.setProperty('--bugk', k.toFixed(3)); sb.classList.toggle('bug-left', k < 0.98 || innerWidth < 760);
  },
  portrait() { return innerHeight > innerWidth * 1.15; },
  render(c) {
    const was = this.spec; this.key = c.key; this.spec = c;
    if (c.key !== 'hot' && c.key !== 'qbpre2' && c.key !== 'qbpre3') this.hot = false;
    // a button that is gone lets go of whatever it held (the finger stays down, but the key is released)
    for (const [id, f] of this.fingers) if (f.kind === 'btn' && !(c.btns || []).some((b) => b.id === f.btn.id)) { this.releaseFinger(f); f.kind = 'dead'; }
    if (!c.stick) for (const [id, f] of this.fingers) if (f.kind === 'stick') { this.releaseFinger(f); f.kind = 'dead'; }
    const html = (b) => `<button class="tc-b ${b.slot} ${b.cls || ''}" data-b="${b.id}" ${b.col ? `style="--rc:${b.col}"` : ''}><b>${b.label}</b>${b.sub ? `<small>${b.sub}</small>` : ''}</button>`;
    const main = (c.btns || []).filter((b) => b.slot !== 'r'), row = (c.btns || []).filter((b) => b.slot === 'r');
    this.btnBox.innerHTML = main.map(html).join(''); this.rowBox.innerHTML = row.map(html).join('');
    // hints are a reminder, not a fixture: each one shows for a few seconds, and only the first few times it comes up
    this.hintEl.textContent = c.hint || ''; const hk = c.hint ? c.key.replace(/\d+$/, '') : '', n = (this._hintN = this._hintN || {})[hk] || 0;
    const showHint = !!c.hint && n < 4; if (showHint) this._hintN[hk] = n + 1;
    this.hintEl.classList.toggle('on', showHint); clearTimeout(this._hintT); if (showHint) this._hintT = setTimeout(() => this.hintEl.classList.remove('on'), 3800);
    this.el.classList.toggle('nostick', !c.stick); this.el.classList.toggle('pass', !!c.pass || !!c.fieldTap); this.el.classList.toggle('sysonly', !!c.sys || c.key === 'none'); this.el.classList.toggle('nosys', !!c.nosys);
    this.el.dataset.ctx = c.key.match(/^(qbpre|hot|kick|pass|run|oair|dair|dpre|opre|fc|stO|o|d|panel|paused|none|dead|watch)/i) ? RegExp.$1 : c.key;
  },
  // ---------------------------------------------------------------- fingers
  down(e) {
    if (!this.active) return;
    const t = e.target, sys = t.closest && t.closest('[data-sys]');
    if (sys) { e.preventDefault(); return this.sys(sys.dataset.sys); }
    const bEl = t.closest && t.closest('[data-b]');
    const f = { id: e.pointerId, t0: performance.now(), kind: null, x0: e.clientX, y0: e.clientY, src: 'f' + e.pointerId + ':' + (this._n = (this._n || 0) + 1), codes: new Set() };
    if (bEl) {
      const b = ((this.spec && this.spec.btns) || []).find((x) => x.id === bEl.dataset.b); if (!b) return;
      e.preventDefault(); f.kind = 'btn'; f.btn = b; f.el = bEl; bEl.classList.add('on');
      if (navigator.vibrate && this.pref('tBuzz', true)) try { navigator.vibrate(8); } catch (er) { }
      this.pressBtn(f, b);
    } else {
      const S = this.play(), r = this.spec && this.spec.pass && S ? this.hitRecv(S, e.clientX, e.clientY) : null;
      if (r) { e.preventDefault(); const b = this.spec.btns.find((x) => x.recv === r.i); if (!b) return; f.kind = 'btn'; f.btn = b; this._badgeAt = Date.now(); this.pressBtn(f, b); }
      else if (this.spec && this.spec.stick && this.inZone(e.clientX, e.clientY)) { e.preventDefault(); f.kind = 'stick'; this.stickStart(f, e.clientX, e.clientY); }
      else if (this.spec && this.spec.fieldTap) { e.preventDefault(); IN.tTap(this.spec.fieldTap); if (this.spec.key.startsWith('qbpre')) this._fieldSnapAt = Date.now(); if (navigator.vibrate && this.pref('tBuzz', true)) try { navigator.vibrate(8); } catch (er) { } return; }   // snap / kick meter: a tap anywhere
      else return;   // let the tap reach the game underneath (play cards, replay bar...)
    }
    try { this.el.setPointerCapture(e.pointerId); } catch (er) { }
    this.fingers.set(e.pointerId, f);
  },
  move(e) {
    const f = this.fingers.get(e.pointerId); if (!f) return; e.preventDefault();
    if (f.kind === 'stick') this.stickMove(f, e.clientX, e.clientY);
  },
  up(e) {
    const f = this.fingers.get(e.pointerId); if (!f) return;
    if (e.type !== 'lostpointercapture') e.preventDefault();
    this.fingers.delete(e.pointerId);
    if (f.kind === 'btn' && f.btn && f.btn.tapThrow && !f.done) return;   // a tap-mode throw finishes on its own timer
    this.releaseFinger(f);
    if (f.kind === 'stick') this.stickEnd();
  },
  releaseFinger(f) {
    // a very quick tap still holds its keys for ~2 frames, so held-key actions (hot route = H + number, protect, sprint)
    // register even when the finger is up before the next game step
    const age = performance.now() - (f.t0 || 0);
    if (age < 70 && f.codes.size && !f.late) { f.late = true; const src = f.src; setTimeout(() => IN.tReleaseSrc(src), 70 - age); if (f.el) f.el.classList.remove('on'); f.codes.clear(); return; }
    IN.tReleaseSrc(f.src); f.codes.clear();
    if (f.el) f.el.classList.remove('on'); if (f.timer) { clearTimeout(f.timer); f.timer = 0; }
  },
  releaseAll() {
    for (const f of this.fingers.values()) this.releaseFinger(f);
    this.fingers.clear(); if (typeof IN !== 'undefined' && IN.tReleaseAll) IN.tReleaseAll(); this.stickEnd();
    if (this.el) for (const b of this.el.querySelectorAll('.tc-b.on')) b.classList.remove('on');
  },
  press(f, code) { if (!code) return; IN.tPress(code, f.src); f.codes.add(code); },
  pressBtn(f, b) {
    if (b.act === 'hot') { this.hot = !this.hot; this._hotS = this.play(); this.key = ''; return; }
    if (b.hotRoute) { IN.tPress('KeyH', f.src); this.press(f, b.code); return; }
    if (b.tap) { IN.tTap(b.code); return; }
    if (b.code === 'juke') return this.press(f, this.jukeKey());
    // de-bounce: the same action can't fire twice inside 90 ms (a palm brushing a button, a double report)
    const now = performance.now(); if (!b.hold && now - (this.lastBtnAt[b.id] || 0) < 90) return; this.lastBtnAt[b.id] = now;
    this.press(f, b.code);
    if (b.recv != null && this.pref('tPass', 'hold') === 'tap') {   // tap-to-throw: the ball goes on its own, whatever the finger does
      // v52: the meter is accuracy (v51) — the old fixed 380 ms release was always EARLY and sprayed every tap throw. The
      // tap now lets go once the marker is inside the green zone (its lower half: on target, never the perfect notch, so
      // holding still pays), wherever pressure or weather has put the zone; a 1.2 s cap if the charge never starts
      b.tapThrow = true; const t0 = performance.now();
      f.timer = setInterval(() => { const S = this.play(), q = S && S.qbCharge, Z = (q && q.z) || (typeof QB_METER !== 'undefined' ? QB_METER : null);
        if ((q && Z && q.t / Z.T >= (Z.lo + Z.mid) / 2) || performance.now() - t0 > 1200 || (S && S.thrown)) { clearInterval(f.timer); f.timer = 0; f.done = true; this.releaseFinger(f); } }, 15);
    }
  },
  // juke toward the stick's side; with the stick centred, away from the nearest defender
  jukeKey() {
    const s = this.stickV; if (s && Math.abs(s.x) > 0.3) return s.x < 0 ? 'ArrowLeft' : 'ArrowRight';
    const S = this.play(), me = S && this.me(S); if (!me) return 'ArrowRight';
    let best = null, bd = 9; for (const o of S.P) if (o.team !== me.team && !o.down) { const d = Math.hypot(o.x - me.x, o.y - me.y); if (d < bd) { bd = d; best = o; } }
    if (!best) return 'ArrowRight'; const cd = me.camDir || S.camDir || 1; return Math.sign(me.y - best.y || 1) * cd > 0 ? 'ArrowRight' : 'ArrowLeft';
  },
  sys(k) {
    // pause / camera go through real key events: every mode (match, 1v1, practice, tutorial, franchise) listens for these keys
    const key = (code) => { for (const t of ['keydown', 'keyup']) try { document.dispatchEvent(new KeyboardEvent(t, { code, key: code === 'Escape' ? 'Escape' : 'o', bubbles: true })); } catch (e) { } };
    if (k === 'pause') key('Escape');
    else if (k === 'cam') key('KeyO');
  },
  // ---------------------------------------------------------------- receivers on the field
  hitRecv(S, x, y) {
    if (typeof RN === 'undefined' || !RN.cv) return null;
    const r0 = RN.cv.getBoundingClientRect(), lx = x - r0.left, ly = y - r0.top, trP = S.tr && S.tr.passer === this.me(S), keys = trP ? S.tr.read : QB_KEYS;
    let best = null, bd = 42;
    keys.forEach((slot, i) => { const r = S_get(S, slot, 'O'); if (!r || (!r.route && !trP)) return; const p = RN.proj(r.x, r.y, 2.6); if (!p) return; const d = Math.hypot(p.x - lx, p.y - ly); if (d < bd) { bd = d; best = { i, r }; } });
    return best;
  },
  // ---------------------------------------------------------------- the stick
  inZone(x, y) { const lefty = document.documentElement.classList.contains('tc-lefty'), W = innerWidth, H = innerHeight; return (lefty ? x > W * 0.55 : x < W * 0.5) && y > H * 0.3; },
  stickR() { return 58 * (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tcs')) || 1); },
  stickStart(f, x, y) { f.cx = x; f.cy = y; this.stickV = { x: 0, y: 0 }; this.base.style.left = x + 'px'; this.base.style.top = y + 'px'; this.el.classList.add('stick-on'); this.knob.style.transform = 'translate(-50%,-50%)'; this.stickKeys(f, 0, 0); },
  stickMove(f, x, y) {
    const R = this.stickR(); let dx = x - f.cx, dy = y - f.cy; const m = Math.hypot(dx, dy);
    if (m > R * 1.6) { const k = (m - R * 1.6) / m; f.cx += dx * k; f.cy += dy * k; dx = x - f.cx; dy = y - f.cy; this.base.style.left = f.cx + 'px'; this.base.style.top = f.cy + 'px'; }   // the base follows a thumb that drifts far
    const mm = Math.min(R, Math.hypot(dx, dy)), a = Math.atan2(dy, dx), kx = Math.cos(a) * mm, ky = Math.sin(a) * mm;
    this.knob.style.transform = `translate(calc(-50% + ${kx}px), calc(-50% + ${ky}px))`;
    this.stickV = { x: kx / R, y: ky / R }; this.stickKeys(f, kx / R, ky / R);
  },
  stickEnd() { this.stickV = null; if (this.el) { this.el.classList.remove('stick-on'); } },
  // 8 sectors like WASD (sin 22.5° ≈ 0.38), a small dead zone, sprint at the rim when that option is on
  stickKeys(f, x, y) {
    const m = Math.hypot(x, y), want = new Set();
    if (m > 0.24) { const ux = x / m, uy = y / m; if (ux > 0.38) want.add('KeyD'); if (ux < -0.38) want.add('KeyA'); if (uy < -0.38) want.add('KeyW'); if (uy > 0.38) want.add('KeyS'); }
    if (m > 0.96 && this.pref('tStickSprint', true)) want.add('ShiftLeft');
    for (const c of [...f.codes]) if (!want.has(c)) { IN.tRelease(c, f.src); f.codes.delete(c); }
    for (const c of want) if (!f.codes.has(c)) this.press(f, c);
  },
  // ---------------------------------------------------------------- settings panel (career Settings + title screen)
  settingsHTML(pb) {
    return `<p>Touch controls${this.coarse ? '' : ' · <span class="dim">no touchscreen detected</span>'}</p><div class="row">${pb('touch', 'auto', 'Auto')}${pb('touch', 'on', 'On')}${pb('touch', 'off', 'Off')}</div>
      <p>Passing</p><div class="row">${pb('tPass', 'hold', 'Hold (accuracy meter)')}${pb('tPass', 'tap', 'Tap to throw')}</div>
      <p>Sprint by pushing the stick to its edge</p><div class="row">${pb('tStickSprint', true, 'On')}${pb('tStickSprint', false, 'Off')}</div>
      <p>Button size</p><div class="row">${pb('tSize', 's', 'Small')}${pb('tSize', 'm', 'Medium')}${pb('tSize', 'l', 'Large')}</div>
      <p>Layout</p><div class="row">${pb('tLefty', false, 'Stick left')}${pb('tLefty', true, 'Stick right')}</div>
      <p>Full screen on phones (hides the browser bar, locks landscape where supported)</p><div class="row">${pb('tFull', true, 'On')}${pb('tFull', false, 'Off')}</div>
      <p>Vibration on press</p><div class="row">${pb('tBuzz', true, 'On')}${pb('tBuzz', false, 'Off')}</div>`;
  },
  controlsHTML() {
    const row = (k, a) => `<tr><td><kbd>${k}</kbd></td><td>${a}</td></tr>`;
    return `<div class="ctrl-grid touchc">
      <div><h4>Move</h4><table>${row('Left thumb', 'Stick (lands where you touch)')}${row('Stick to edge', 'Sprint (or hold SPRINT)')}${row('❚❚ / 🎥', 'Pause / camera')}</table></div>
      <div><h4>Quarterback</h4><table>${row('SNAP', 'Snap the ball')}${row('HOT ROUTE', 'Then tap a receiver to change his route')}${row('1 – 5', 'Hold, let go in the green zone to throw')}${row('Badge on field', 'Touch a receiver to throw to him')}${row('Stick while throwing', 'Lead the pass')}${row('THROW AWAY', 'Out of bounds')}${row('In the grasp', 'You can still throw — risky: fumbles, ducks')}</table></div>
      <div><h4>Ball carrier</h4><table>${row('JUKE', 'Toward the stick (or away from the nearest tackler)')}${row('SPIN · STIFF ARM · TRUCK · HURDLE', 'Moves')}${row('DIVE / SLIDE · PROTECT · PITCH', 'Small row')}</table></div>
      <div><h4>Receiver</h4><table>${row('CALL FOR IT', 'Ask for the ball')}${row('CATCH', 'Smart catch with the ball in the air')}${row('HIGH-POINT · SECURE · RUN AFTER', 'Catch types')}</table></div>
      <div><h4>Defense</h4><table>${row('TACKLE', 'Hit stick')}${row('DIVE', 'Dive tackle')}${row('STRIP', 'Go for the ball')}${row('SWIM / BULL', 'Rush moves when engaged')}${row('PLAY BALL · PICK · SWAT', 'Ball in the air')}${row('SWITCH', 'Change defender (1v1)')}</table></div>
      <div><h4>Kicking &amp; returns</h4><table>${row('Stick', 'Aim (punts: up/down = high/low)')}${row('KICK → POWER → AIM', 'Three taps')}${row('FAIR CATCH', 'Punt in the air')}${row('KNEEL', 'Touchback in the end zone')}</table></div>
    </div>`;
  },
};
