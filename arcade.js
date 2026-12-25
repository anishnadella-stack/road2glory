'use strict';
// =====================================================================
//  ARCADE DRILLS — quick skill minigames used for "more reps", weekly drills and the NFL Combine.
//  Types: timing (stop the needle in the window), mash (alternate keys), sequence (hit the prompt),
//  catch (time the catch button as balls arrive).  Every drill returns a 0-100 score + raw result.
// =====================================================================
const ARCADE = {
  tc: () => typeof TOUCH !== 'undefined' && TOUCH.active,
  KEYNAME: { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', KeyQ: 'Q', KeyE: 'E', KeyR: 'R', KeyF: 'F', KeyJ: 'J', KeyK: 'K', KeyL: 'L', KeyA: 'A', KeyD: 'D', Space: 'SPACE', KeyT: 'T' },
  // position drills for extra reps
  REPS: {
    QB: { title: 'ACCURACY TARGETS', sub: 'Stop the needle in the target window. The window shrinks every throw.', type: 'timing', anim: 'throw', rounds: 7, label: 'THROW' },
    HB: { title: 'CONE & MOVES DRILL', sub: 'Hit the move the coach calls: ← → juke, ↑ truck, R spin, F stiff arm.', type: 'sequence', anim: 'cone', keys: ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'KeyR', 'KeyF'], n: 14, win: 1.0 },
    WR: { title: 'THE GAUNTLET', sub: 'Balls come from both sides. Press the catch button shown (J/K/L) as each ball hits the circle.', type: 'catch', anim: 'catch', n: 12, keys: ['KeyJ', 'KeyK', 'KeyL'] },
    DE: { title: 'BAG DRILL', sub: 'Get off the ball and work your hands: Q finesse, E power, arrows to shed.', type: 'sequence', anim: 'bag', keys: ['KeyQ', 'KeyE', 'ArrowLeft', 'ArrowRight'], n: 16, win: 0.85 },
    LB: { title: 'READ & REACT', sub: 'Key the guard and fill the gap the coach points to (arrows).', type: 'sequence', anim: 'react', keys: ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'], n: 16, win: 0.9 },
    CB: { title: 'MIRROR DRILL', sub: 'Mirror the receiver\'s break (arrows) as fast as you can.', type: 'sequence', anim: 'mirror', keys: ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'], n: 18, win: 0.8 },
    K: { title: 'FIELD GOAL LADDER', sub: 'Stop the needle in the window. Every make moves you back 5 yards.', type: 'timing', anim: 'kick', rounds: 7, label: 'KICK' },
  },
  // ---------------- runner ----------------
  run(def, color, done) {
    const el = document.getElementById('modal');
    // your 3D player performs the drill on the field (indoor facility); the meter becomes a compact panel
    const d3 = typeof DRILL3D !== 'undefined' && DRILL3D.ok(def) && (() => { try { return DRILL3D.start(def); } catch (e) { console.warn('drill3d', e); return false; } })();
    if (d3) { def = Object.assign({}, def); def._3d = true; }
    const tok = d3 ? DRILL3D.tok : 0, done0 = done; done = (r) => { if (d3 && DRILL3D.tok === tok && DRILL3D.S) DRILL3D.end(); done0(r); };   // a stale run never tears down a newer stage
    el.innerHTML = `<div class="mbox arcade"><div class="arc-head"><div><div class="kicker">${U.esc(def.kicker || 'DRILL')}</div><h2>${U.esc(def.title)}</h2></div><div class="arc-score" id="arcScore"></div></div>
      <p class="dim">${U.esc(ARCADE.tc() ? String(def.sub || '').replace(/Hold SPACE/g, 'Hold the button').replace(/\bSPACE\b/g, 'the button').replace(/Space = /g, 'SPACE button = ') : def.sub)}</p>${def.anim && !d3 ? '<canvas id="arcAnim" width="720" height="230"></canvas>' : ''}<canvas id="arcCv" width="720" height="${def.anim ? 260 : 300}"></canvas><div class="arc-foot" id="arcFoot">Get ready…</div></div>`;
    el.classList.remove('hidden'); el.onclick = null;
    const cv = el.querySelector('#arcCv'), g = cv.getContext('2d'), foot = el.querySelector('#arcFoot'), sc = el.querySelector('#arcScore');
    const st = { t: -2.2, keys: [], over: false, pts: 0, max: 0, log: [], prog: 0, rate: 0, reps: 0, hitT: -9, hitQ: 0, hitOK: true, dir: null };
    const ac = def.anim && !d3 ? el.querySelector('#arcAnim').getContext('2d') : null;
    if (d3) el.querySelector('.mbox').classList.add('arc3d');
    if (typeof TOUCH !== 'undefined' && TOUCH.active) this.pad(def, el);   // v38: touch buttons for the drill's keys
    const onKey = (e) => { if (st.over) return; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); if (!e.repeat) st.keys.push(e.code); };
    addEventListener('keydown', onKey);
    const T = this['t_' + def.type](def, st);
    let last = performance.now(), raf = 0;
    const loop = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; st.t += dt;
      if (!document.body.contains(cv)) { removeEventListener('keydown', onKey); if (T.dispose) T.dispose(); done({ score: Math.round(U.clamp(st.t > 0 ? T.score() : 50, 0, 100)), raw: null }); return; } // drill was interrupted
      g.fillStyle = '#0b1220'; g.fillRect(0, 0, 720, 300);
      g.fillStyle = color || '#4f2683'; g.globalAlpha = 0.18; g.fillRect(0, 250, 720, 50); g.globalAlpha = 1;
      if (st.t < 0) { st.keys.length = 0; g.fillStyle = '#ffd23f'; g.font = '800 70px Oswald, Impact'; g.textAlign = 'center'; g.fillText(Math.ceil(-st.t), 360, 170); foot.textContent = 'Get ready…'; }
      else T.step(dt, g, foot);
      sc.textContent = T.hud ? T.hud() : '';
      if (ac) ARCADE.scene(def.anim, ac, st, color || '#4f2683', def);
      if (d3) { try { DRILL3D.step(st, dt); } catch (e) { console.warn('drill3d step', e); } }
      st.keys.length = 0;
      if (st.over) {
        removeEventListener('keydown', onKey); if (T.dispose) T.dispose(); cancelAnimationFrame(raf);
        const score = Math.round(U.clamp(T.score(), 0, 100)), raw = T.raw ? T.raw() : null;
        AUDIO.pop && AUDIO.pop(score >= 75 ? 0.6 : 0.25);
        foot.innerHTML = `<b>${score >= 90 ? 'ELITE' : score >= 75 ? 'GREAT REP' : score >= 55 ? 'SOLID' : score >= 35 ? 'ROUGH' : 'COACH ISN\'T HAPPY'}</b> · Drill score ${score}${def.rawLabel && raw != null ? ' · ' + def.rawLabel(raw) : ''} <button class="btn" id="arcOk">Continue</button>`;
        const ok = el.querySelector('#arcOk'); if (ok) ok.onclick = () => { el.classList.add('hidden'); done({ score, raw }); };
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  },
  // v38: on a touchscreen each drill gets big buttons for exactly its keys; they send the same key events the drill listens
  // for (press = keydown, lift / cancel = keyup), so hold, mash, rhythm and sequence drills play the same with a thumb
  padKeys(def) {
    if (def.type === 'timing' || def.type === 'hold') return ['Space'];
    if (def.type === 'mash' || def.type === 'balance') return def.keys || ['KeyA', 'KeyD'];
    return def.keys || ['Space'];
  },
  pad(def, el) {
    const keys = this.padKeys(def), name = (k) => k === 'Space' ? (def.type === 'hold' ? 'HOLD' : (def.label || 'TAP')) : (this.KEYNAME[k] || k);
    const box = document.createElement('div'); box.className = 'arc-pad n' + keys.length;
    box.innerHTML = keys.map((k) => `<button data-k="${k}"><b>${U.esc(name(k))}</b></button>`).join('');
    const foot = el.querySelector('#arcFoot'); foot.parentNode.insertBefore(box, foot.nextSibling);
    const send = (t, k) => { try { dispatchEvent(new KeyboardEvent(t, { code: k, key: k === 'Space' ? ' ' : k, bubbles: true })); } catch (e) { } };
    const held = new Map();
    box.addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-k]'); if (!b) return; e.preventDefault(); held.set(e.pointerId, b); b.classList.add('on'); try { box.setPointerCapture(e.pointerId); } catch (er) { } send('keydown', b.dataset.k); });
    const up = (e) => { const b = held.get(e.pointerId); if (!b) return; held.delete(e.pointerId); b.classList.remove('on'); send('keyup', b.dataset.k); };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) box.addEventListener(t, up);
  },
  // =============== animated combine scenes (drawn above the drill) ===============
  // A side-view athlete built from joints; each drill drives the pose from the drill's own state.
  fig(g, x, y, s, P, col) {
    // P: lean (torso angle from vertical), hipL/kneeL/hipR/kneeR, shL/elL/shR/elR (radians; 0 = straight down), head tilt
    const skin = '#8d5a3b', shorts = '#1b2233', L = (a, len, x0, y0) => [x0 + Math.sin(a) * len * s, y0 + Math.cos(a) * len * s];
    const hip = [x, y], sh = [x + Math.sin(P.lean) * 26 * s, y - Math.cos(P.lean) * 26 * s];
    const limb = (from, a1, l1, a2, l2, w, c) => { const j = L(a1, l1, from[0], from[1]), e = L(a1 + a2, l2, j[0], j[1]); g.strokeStyle = c; g.lineWidth = w * s; g.lineCap = 'round'; g.beginPath(); g.moveTo(from[0], from[1]); g.lineTo(j[0], j[1]); g.lineTo(e[0], e[1]); g.stroke(); return e; };
    // far limbs darker
    limb(hip, P.hipR, 18, P.kneeR, 18, 7, '#5c3a26'); limb(sh, P.shR, 13, P.elR, 13, 5.5, '#5c3a26');
    g.strokeStyle = col; g.lineWidth = 12 * s; g.lineCap = 'round'; g.beginPath(); g.moveTo(hip[0], hip[1]); g.lineTo(sh[0], sh[1]); g.stroke();
    g.fillStyle = shorts; g.beginPath(); g.arc(hip[0], hip[1], 7 * s, 0, 6.283); g.fill();
    limb(hip, P.hipL, 18, P.kneeL, 18, 7.5, skin); limb(sh, P.shL, 13, P.elL, 13, 6, skin);
    const hd = [sh[0] + Math.sin(P.lean + (P.head || 0)) * 9 * s, sh[1] - Math.cos(P.lean + (P.head || 0)) * 9 * s];
    g.fillStyle = skin; g.beginPath(); g.arc(hd[0], hd[1], 6.5 * s, 0, 6.283); g.fill();
    return { sh, hip, hd };
  },
  runPose(ph, lean) { const a = Math.sin(ph), b = Math.sin(ph + Math.PI); return { lean, hipL: -0.9 * a, kneeL: 0.25 + 1.3 * Math.max(0, Math.sin(ph - 1.2)), hipR: -0.9 * b, kneeR: 0.25 + 1.3 * Math.max(0, Math.sin(ph + Math.PI - 1.2)), shL: 1.0 * b, elL: -1.4, shR: 1.0 * a, elR: -1.4 }; },
  scene(kind, g, st, col, def) {
    const W = 720, H = 230, t = Math.max(0, st.t), since = st.t - st.hitT;
    g.clearRect(0, 0, W, H);
    const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#0e1730'); sky.addColorStop(1, '#16223e'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    // indoor stadium lights + banner
    for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(255,240,200,.07)'; g.beginPath(); g.moveTo(60 + i * 120, 0); g.lineTo(20 + i * 120, 170); g.lineTo(110 + i * 120, 170); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,.06)'; g.font = '800 26px Oswald, Impact'; g.textAlign = 'center'; g.fillText(def.kicker === 'NFL COMBINE' ? 'NFL SCOUTING COMBINE' : (def.kicker || 'TRAINING'), W / 2, 34);
    const turf = (y) => { g.fillStyle = '#2f6b3a'; g.fillRect(0, y, W, H - y); g.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 12; i++) g.fillRect(i * 60, y, 30, H - y); };
    if (kind === 'forty') {
      turf(175); const x = 40 + U.clamp(st.prog, 0, 1) * 600, ph = (st.tt || 0) * (6 + (st.rate || 0) * 1.1);
      g.strokeStyle = '#fff'; g.lineWidth = 3; for (const yd of [0, 10, 20, 40]) { const lx = 40 + yd / 40 * 600 * 0.98; g.beginPath(); g.moveTo(lx, 175); g.lineTo(lx - 14, 230); g.stroke(); g.fillStyle = '#fff'; g.font = '700 14px Oswald'; g.fillText(yd ? yd + '' : 'START', lx, 168); }
      g.fillStyle = '#ffd23f'; g.fillRect(628, 120, 6, 56);
      if (st.t < 0) this.fig(g, 46, 150, 1.5, { lean: 1.25, hipL: -1.5, kneeL: 2.2, hipR: -0.2, kneeR: 1.6, shL: 0.1, elL: 0, shR: 0.1, elR: 0 }, col); // three-point stance
      else { const p = this.runPose(ph, st.prog < 0.25 ? 0.65 - st.prog : 0.35); this.fig(g, x, 175 - 50 - Math.abs(Math.sin(ph)) * 5, 1.5, p, col); }
      g.fillStyle = '#fff'; g.font = '800 30px Oswald, Impact'; g.textAlign = 'right'; g.fillText(((st.tt || 0) * (4.4 / (st.dur || 3.2)) * (st.prog >= 0.98 ? 1 : 1)).toFixed(2), W - 20, 70);
    } else if (kind === 'bench') {
      g.fillStyle = '#20283a'; g.fillRect(0, 175, W, 55);
      const bx = 360, by = 150; g.fillStyle = '#3b3f4a'; g.fillRect(bx - 150, by, 260, 16); g.fillRect(bx - 120, by + 16, 10, 40); g.fillRect(bx + 80, by + 16, 10, 40); // bench
      g.fillStyle = '#555c6b'; g.fillRect(bx - 60, by - 92, 8, 108); // rack upright
      // bar height: 1 = locked out, 0 = chest
      const rep = since < 0.9 && st.hitOK ? Math.abs(Math.cos(since / 0.9 * Math.PI)) : since < 1.6 && !st.hitOK ? 0.25 + Math.sin(since * 30) * 0.03 : 1, h = st.t < 0 ? 1 : rep;
      const shX = bx - 40, shY = by - 6, barY = shY - 22 - 26 * h, handX = shX + 4;
      // lifter lying down (torso horizontal)
      g.fillStyle = '#8d5a3b'; g.beginPath(); g.arc(shX - 22, shY - 2, 9, 0, 6.283); g.fill();
      g.strokeStyle = col; g.lineWidth = 16; g.lineCap = 'round'; g.beginPath(); g.moveTo(shX - 8, shY); g.lineTo(shX + 62, shY); g.stroke();
      g.strokeStyle = '#8d5a3b'; g.lineWidth = 8; g.beginPath(); g.moveTo(shX + 62, shY + 4); g.lineTo(shX + 92, shY - 14); g.lineTo(shX + 104, shY + 40); g.stroke(); // legs
      const elX = shX + 16 - h * 10, elY = (shY + barY) / 2 + 4; g.lineWidth = 7; g.beginPath(); g.moveTo(shX, shY - 4); g.lineTo(elX, elY); g.lineTo(handX, barY + 2); g.stroke();
      g.fillStyle = '#c9ced8'; g.fillRect(handX - 150, barY - 2, 300, 5); g.fillStyle = '#d23b3b'; for (const sx of [-1, 1]) { g.fillRect(handX + sx * 120 - 6, barY - 26, 12, 52); g.fillRect(handX + sx * 136 - 5, barY - 20, 10, 40); }
      g.fillStyle = '#fff'; g.font = '800 34px Oswald, Impact'; g.textAlign = 'right'; g.fillText((st.reps || 0) + (st.reps === 1 ? ' REP' : ' REPS'), W - 24, 70);
      if (since < 0.6) { g.fillStyle = st.hitOK ? '#3ddc84' : '#ff4d6d'; g.font = '800 22px Oswald'; g.textAlign = 'center'; g.fillText(st.hitOK ? (st.hitQ > 0.85 ? 'EASY!' : 'UP!') : 'GRIND…', handX, barY - 36); }
    } else if (kind === 'squat') {
      g.fillStyle = '#20283a'; g.fillRect(0, 178, W, 52); g.fillStyle = '#555c6b'; g.fillRect(250, 40, 8, 140); g.fillRect(462, 40, 8, 140); // squat rack
      const rep = since < 1.0 && st.hitOK ? Math.sin(since / 1.0 * Math.PI) : since < 1.6 && !st.hitOK ? 0.85 + Math.sin(since * 30) * 0.04 : 0, d = st.t < 0 ? 0 : rep;
      const legs = 36 * 1.5, hy = 178 - legs * (1 - 0.42 * d);
      const f = this.fig(g, 360, hy, 1.5, { lean: 0.15 + 0.5 * d, hipL: 1.35 * d, kneeL: -2.1 * d, hipR: 1.3 * d, kneeR: -2.05 * d, shL: -2.5, elL: -1.2, shR: -2.4, elR: -1.2 }, col);
      g.fillStyle = '#c9ced8'; g.fillRect(f.sh[0] - 150, f.sh[1] - 4, 300, 5); g.fillStyle = '#d23b3b'; for (const sx of [-1, 1]) { g.fillRect(f.sh[0] + sx * 118 - 6, f.sh[1] - 28, 12, 54); g.fillRect(f.sh[0] + sx * 134 - 5, f.sh[1] - 22, 10, 42); }
      g.fillStyle = '#fff'; g.font = '800 34px Oswald, Impact'; g.textAlign = 'right'; g.fillText((st.reps || 0) + (st.reps === 1 ? ' REP' : ' REPS'), W - 24, 70);
      if (since < 0.6) { g.fillStyle = st.hitOK ? '#3ddc84' : '#ff4d6d'; g.font = '800 22px Oswald'; g.textAlign = 'center'; g.fillText(st.hitOK ? (st.hitQ > 0.85 ? 'EXPLODE!' : 'DRIVE!') : 'STUCK…', 360, 46); }
    } else if (kind === 'sled') {
      turf(178); const x = 60 + U.clamp(st.prog, 0, 1) * 520, ph = (st.tt || 0) * (5 + (st.rate || 0) * 0.9);
      g.strokeStyle = '#fff'; g.lineWidth = 3; for (const yd of [0, 10, 20]) { const lx = 60 + yd / 20 * 560; g.beginPath(); g.moveTo(lx, 178); g.lineTo(lx - 12, 230); g.stroke(); g.fillStyle = '#fff'; g.font = '700 14px Oswald'; g.textAlign = 'center'; g.fillText(yd ? yd + ' YD' : 'START', lx, 170); }
      g.fillStyle = '#3b3f4a'; g.fillRect(x + 34, 132, 16, 46); g.fillRect(x + 40, 168, 70, 10); g.fillStyle = '#d23b3b'; g.fillRect(x + 56, 140, 40, 28); g.fillRect(x + 62, 128, 28, 12); // sled + plates
      const p = this.runPose(ph, 1.05); p.shL = -1.3; p.shR = -1.2; p.elL = 0.2; p.elR = 0.2;
      this.fig(g, x, 178 - 46, 1.5, p, col);
    } else if (kind === 'vert' || kind === 'broad') {
      turf(178); const q = st.hitQ, air = since < 1.0 && st.reps > 0, f = U.clamp(since / 0.85, 0, 1);
      if (kind === 'vert') {
        const px = 360; g.fillStyle = '#9aa3b5'; g.fillRect(px + 40, 20, 6, 160); // Vertec pole
        const reach = air ? 4 * f * (1 - f) * (40 + q * 70) : 0;
        for (let i = 0; i < 14; i++) { const vy = 40 + i * 7, hitV = st.reps > 0 && vy > 150 - (40 + st.hitQ * 70) - 30; g.fillStyle = i % 5 === 0 ? '#ff4d6d' : i % 5 === 2 ? '#1fb6ff' : '#ffd23f'; g.save(); g.translate(px + 43, vy); if (hitV && since > 0.4) g.rotate(-1.2); g.fillRect(-46, -2, 46, 4); g.restore(); }
        const crouch = !air && since < 1.4 ? 0 : 0, pre = st.t > 0 && !air ? 0.3 + 0.3 * Math.sin(st.t * 3) : 0;
        const pose = air ? { lean: 0.05, hipL: 0.1, kneeL: 0.15, hipR: 0.15, kneeR: 0.3, shL: 3.0, elL: 0.1, shR: 2.6, elR: 0.3 } : { lean: 0.35 * pre, hipL: -0.6 * pre, kneeL: 1.1 * pre, hipR: -0.5 * pre, kneeR: 1.0 * pre, shL: 0.6 * pre, elL: -0.3, shR: 0.5 * pre, elR: -0.3 };
        this.fig(g, px - 40, 178 - 52 + pre * 14 - reach, 1.5, pose, col);
        if (st.reps) { g.fillStyle = '#fff'; g.font = '800 30px Oswald, Impact'; g.textAlign = 'right'; g.fillText((28 + st.hitQ * 15).toFixed(1) + '"', W - 24, 70); }
      } else {
        const x0 = 140, dist = 120 + q * 330, px = air ? x0 + dist * f : st.reps ? x0 + 120 + q * 330 : x0, py = air ? -4 * f * (1 - f) * 70 : 0;
        g.strokeStyle = '#fff'; g.setLineDash([6, 6]); g.beginPath(); g.moveTo(x0, 182); g.lineTo(W - 40, 182); g.stroke(); g.setLineDash([]);
        for (let i = 0; i <= 10; i++) { g.fillStyle = '#fff'; g.font = '600 11px Oswald'; g.textAlign = 'center'; g.fillText(i + 'ft', x0 + i * 52, 200); }
        const swing = st.t > 0 && !air && !st.reps ? Math.sin(st.t * 3) : 0;
        const pose = air ? { lean: 0.6 - f * 0.8, hipL: -1.2 * (1 - f) - 0.6, kneeL: 1.4 * (1 - f), hipR: -1.0 * (1 - f) - 0.6, kneeR: 1.2 * (1 - f), shL: -2.2 + f * 1.2, elL: 0, shR: -2.0 + f * 1.2, elR: 0 }
          : st.reps ? { lean: 0.5, hipL: -1.4, kneeL: 1.8, hipR: -1.3, kneeR: 1.7, shL: -0.6, elL: 0, shR: -0.5, elR: 0 } : { lean: 0.3 + 0.3 * Math.max(0, swing), hipL: -0.6 * Math.max(0, swing), kneeL: 1.0 * Math.max(0, swing), hipR: -0.6 * Math.max(0, swing), kneeR: 1.0 * Math.max(0, swing), shL: 1.6 * swing, elL: 0, shR: 1.6 * swing, elR: 0 };
        this.fig(g, px, 178 - 50 + (st.reps && !air ? 18 : 0) + py, 1.5, pose, col);
        if (st.reps && !air) { g.fillStyle = '#ffd23f'; g.fillRect(px - 2, 176, 4, 12); g.fillStyle = '#fff'; g.font = '800 30px Oswald, Impact'; g.textAlign = 'right'; const inch = Math.round(98 + q * 44); g.fillText(Math.floor(inch / 12) + "' " + (inch % 12) + '"', W - 24, 70); }
      }
    } else if (kind === 'clean' || kind === 'tire') {
      g.fillStyle = kind === 'tire' ? '#2f6b3a' : '#20283a'; g.fillRect(0, 178, W, 52);
      // h: 0 floor -> 1 caught at the shoulders (clean) / tire stood up and over (tire). Drives from the drill's own charge state.
      const ch = st.charge || 0, flip = since < 0.9 && st.reps ? (st.hitOK ? U.clamp(since / 0.6, 0, 1) : Math.max(0, 0.5 - since)) : 0, h = st.hitOK && since < 0.9 && st.reps ? flip : ch * 0.45;
      if (kind === 'clean') {
        const legs = 54, dip = h < 0.5 ? 0.55 - h * 0.6 : 0.25 + (h - 0.5) * 0.3, hy = 178 - legs * (1 - 0.42 * dip);
        const q = h < 0.6 ? 1 - h / 0.6 : 0, pose = h < 0.6 ? { lean: 0.95 * q + 0.1, hipL: 1.0 * q, kneeL: -1.25 * q, hipR: 0.95 * q, kneeR: -1.2 * q, shL: 0.12 * q, elL: 0, shR: 0.08 * q, elR: 0 }   // floor -> triple extension
          : { lean: 0.08, hipL: 1.5 * dip, kneeL: -2.3 * dip, hipR: 1.45 * dip, kneeR: -2.2 * dip, shL: 1.55, elL: 2.0, shR: 1.5, elR: 2.0 };           // front-rack catch
        const f = this.fig(g, 360, hy, 1.5, pose, col);
        const barY = h < 0.6 ? Math.min(170, f.hip[1] + 50 - h * 90) : f.sh[1] + 2, barX = h < 0.6 ? 360 + 22 : f.sh[0] + 6;
        g.fillStyle = '#c9ced8'; g.fillRect(barX - 150, barY - 2, 300, 5); g.fillStyle = '#d23b3b'; for (const sx of [-1, 1]) { g.fillRect(barX + sx * 118 - 6, barY - 26, 12, 52); }
      } else {
        const ang = U.clamp(h, 0, 1) * Math.PI * 0.92, tx = 400;   // tire pivots on its far edge
        g.save(); g.translate(tx + 90, 176); g.rotate(-ang); g.fillStyle = '#16181c'; g.beginPath(); g.ellipse(-90, -14, 92, 18, 0, 0, 6.283); g.fill(); g.strokeStyle = '#33373f'; g.lineWidth = 5; g.beginPath(); g.ellipse(-90, -14, 54, 9, 0, 0, 6.283); g.stroke(); g.restore();
        const q = h < 0.5 ? 1 - h * 2 : 0, p = h < 0.5 ? { lean: 1.2 * q + 0.45, hipL: 1.4 * q + 0.1, kneeL: -2.0 * q, hipR: 1.3 * q + 0.1, kneeR: -1.9 * q, shL: 0.5 + 0.9 * (1 - q), elL: -0.2, shR: 0.45 + 0.9 * (1 - q), elR: -0.2 } : { lean: 0.45, hipL: 0.6, kneeL: -0.5, hipR: -0.35, kneeR: -0.3, shL: 1.55, elL: 0, shR: 1.5, elR: 0 };
        this.fig(g, 300 + h * 40, 178 - 52 + (h < 0.5 ? (1 - h * 2) * 22 : 0), 1.5, p, col);
      }
      g.fillStyle = '#fff'; g.font = '800 34px Oswald, Impact'; g.textAlign = 'right'; g.fillText((st.reps || 0) + (st.reps === 1 ? ' REP' : ' REPS'), W - 24, 70);
      if (since < 0.6 && st.reps) { g.fillStyle = st.hitOK ? '#3ddc84' : '#ff4d6d'; g.font = '800 22px Oswald'; g.textAlign = 'center'; g.fillText(st.hitOK ? (st.hitQ > 0.85 ? 'EXPLOSIVE!' : 'CAUGHT IT!') : 'MISSED THE CATCH', 360, 46); }
    } else if (kind === 'deadlift' || kind === 'carry') {
      g.fillStyle = '#20283a'; g.fillRect(0, 178, W, 52);
      const tilt = st.tilt || 0, prog = U.clamp(st.prog || 0, 0, 1), wob = Math.sin(t * 9) * Math.abs(tilt) * 0.05;
      if (kind === 'deadlift') {
        const h = st.t < 0 ? 0 : prog, legs = 54, hy = 178 - legs * (1 - 0.3 * (1 - h));
        const f = this.fig(g, 360, hy, 1.5, { lean: 1.0 * (1 - h) + 0.05, hipL: 0.85 * (1 - h), kneeL: -1.0 * (1 - h), hipR: 0.8 * (1 - h), kneeR: -0.95 * (1 - h), shL: 0.05 - 0.1 * (1 - h), elL: 0, shR: 0, elR: 0 }, col);
        const barY = Math.min(170, f.sh[1] + 54), bx = f.sh[0] + 4;
        g.save(); g.translate(bx, barY); g.rotate(tilt * 0.18 + wob); g.fillStyle = '#c9ced8'; g.fillRect(-150, -2, 300, 5); g.fillStyle = '#d23b3b'; for (const sx of [-1, 1]) { g.fillRect(sx * 118 - 6, -26, 12, 52); g.fillRect(sx * 134 - 5, -20, 10, 40); } g.restore();
      } else {
        turf(178); const x = 80 + prog * 520, ph = (st.tt || 0) * 7, p = this.runPose(ph, 0.04); p.hipL *= 0.4; p.hipR *= 0.4; p.kneeL *= 0.5; p.kneeR *= 0.5; p.shL = 0.05 + tilt * 0.15; p.shR = 0.05 - tilt * 0.15; p.elL = p.elR = 0;
        const f = this.fig(g, x, 178 - 54, 1.5, Object.assign(p, { lean: 0.02 + tilt * 0.12 }), col);
        for (const sx of [-1, 1]) { g.fillStyle = '#3b3f4a'; g.fillRect(f.sh[0] + sx * 6 - 7, f.sh[1] + 36 + sx * tilt * 6, 14, 20); }
        g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(620, 178); g.lineTo(608, 230); g.stroke();
      }
      // balance gauge
      g.fillStyle = '#1c2740'; g.fillRect(260, 196, 200, 10); g.fillStyle = Math.abs(tilt) < 0.35 ? '#3ddc84' : Math.abs(tilt) < 0.7 ? '#ffd23f' : '#ff4d6d'; g.fillRect(360 + tilt * 100 - 4, 192, 8, 18);
    } else if (kind === 'boxjump') {
      g.fillStyle = '#20283a'; g.fillRect(0, 178, W, 52);
      const bx = 400, bh = 30 + (st.lvl || 0) * 6; g.fillStyle = '#7a5532'; g.fillRect(bx, 178 - bh, 110, bh); g.fillStyle = '#5c3f24'; g.fillRect(bx, 178 - bh, 110, 6);
      const air = since < 0.55 && st.reps, f = U.clamp(since / 0.55, 0, 1), up = air ? (st.hitOK ? f : f * 0.6) : 0;
      const x = air ? 320 + up * 130 : st.reps && st.hitOK && since < 0.9 ? 450 : 320, y = air ? 178 - 52 - Math.sin(Math.PI * Math.min(1, f * 1.1)) * (bh + 26) - (st.hitOK ? up * bh : 0) * (f > 0.7 ? 1 : 0) : st.reps && st.hitOK && since < 0.9 ? 178 - bh - 52 + 10 : 178 - 52 + 8 * (0.5 + 0.5 * Math.sin(t * 6));
      const tuck = air ? Math.sin(Math.PI * f) : 0.35;
      this.fig(g, x, y, 1.5, { lean: 0.25 + tuck * 0.35, hipL: 1.4 * tuck, kneeL: -2.1 * tuck, hipR: 1.35 * tuck, kneeR: -2.0 * tuck, shL: air ? 2.3 : -0.7, elL: air ? 0.2 : -0.2, shR: air ? 2.2 : -0.75, elR: air ? 0.2 : -0.2 }, col);
      if (since < 0.6 && st.reps && !st.hitOK) { g.fillStyle = '#ff4d6d'; g.font = '800 22px Oswald'; g.textAlign = 'center'; g.fillText('CLIPPED THE BOX', 450, 46); }
      g.fillStyle = '#fff'; g.font = '800 30px Oswald, Impact'; g.textAlign = 'right'; g.fillText(bh + '"', W - 24, 70);
    } else if (kind === 'ropes') {
      g.fillStyle = '#20283a'; g.fillRect(0, 178, W, 52); g.fillStyle = '#555c6b'; g.fillRect(640, 150, 20, 30);
      const amp = st.reps && since < 0.5 ? (st.hitOK ? 1 : 0.35) : 0.15, lastUp = st.dir === 'ArrowUp';
      const f = this.fig(g, 220, 178 - 46, 1.5, { lean: 0.35, hipL: 0.75, kneeL: -1.1, hipR: 0.7, kneeR: -1.05, shL: lastUp ? 0.9 + 0.8 * amp : 0.7, elL: -0.4, shR: lastUp ? 0.7 : 0.9 + 0.8 * amp, elR: -0.4 }, col);
      for (const [o, c] of [[0, '#c9a46a'], [8, '#a8874f']]) { g.strokeStyle = c; g.lineWidth = 5; g.beginPath(); for (let i = 0; i <= 40; i++) { const xx = f.sh[0] + 30 + i * 10.5, k = i / 40, yy = 150 + o + Math.sin(t * 14 - i * 0.5 + (o ? Math.PI : 0)) * 28 * amp * (1 - k * 0.7); i ? g.lineTo(xx, yy) : g.moveTo(xx, yy); } g.stroke(); }
    } else if (kind === 'cone') {
      // top-down: the L-shaped 3-cone path
      g.fillStyle = '#2f6b3a'; g.fillRect(0, 50, W, H - 50);
      const C1 = [180, 190], C2 = [400, 190], C3 = [400, 90], path = [C1, C2, C1, C2, [C3[0] + 30, C3[1] + 20], [C3[0] - 10, C3[1] - 25], [C3[0] - 40, C3[1] + 10], C2, C1];
      for (const c of [C1, C2, C3]) { g.fillStyle = '#ff7a1a'; g.beginPath(); g.moveTo(c[0], c[1] - 12); g.lineTo(c[0] - 9, c[1] + 8); g.lineTo(c[0] + 9, c[1] + 8); g.fill(); }
      const n = st.n || def.n || 10, prog = U.clamp(((st.reps || 0) + (since < 0.35 && st.hitOK ? since / 0.35 - 1 : 0)) / n, 0, 1) * (path.length - 1);
      const i = Math.min(path.length - 2, Math.floor(prog)), fr = prog - i, a = path[i], b = path[i + 1];
      const x = a[0] + (b[0] - a[0]) * fr, y = a[1] + (b[1] - a[1]) * fr, ang = Math.atan2(b[1] - a[1], b[0] - a[0]), ph = st.t * 14;
      g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 2; g.setLineDash([4, 6]); g.beginPath(); path.forEach((p, k) => (k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke(); g.setLineDash([]);
      g.save(); g.translate(x, y); g.rotate(ang + (since < 0.3 && !st.hitOK ? Math.sin(since * 40) * 0.5 : 0));
      g.fillStyle = '#8d5a3b'; g.fillRect(-4 + Math.sin(ph) * 6, -9, 8, 5); g.fillRect(-4 - Math.sin(ph) * 6, 4, 8, 5); // feet
      g.fillStyle = col; g.beginPath(); g.ellipse(0, 0, 8, 14, 0, 0, 6.283); g.fill();
      g.fillStyle = '#8d5a3b'; g.beginPath(); g.arc(2, 0, 6.5, 0, 6.283); g.fill(); g.restore();
      if (since < 0.5 && !st.hitOK) { g.fillStyle = '#ff4d6d'; g.font = '800 22px Oswald'; g.textAlign = 'center'; g.fillText('SLIPPED', x, y - 24); }
      g.fillStyle = '#fff'; g.font = '800 30px Oswald, Impact'; g.textAlign = 'right'; g.fillText((t * 0.75).toFixed(2) + 's', W - 24, 90);
    }
  },
  // stop the needle in the window
  t_timing(def, st) {
    const rounds = def.rounds || 6; let r = 0, x = 0, dir = 1, spd = 1.1, zone = null, flashT = 0, flashTxt = '', hits = [];
    let shrink = 0; // the window only tightens after a non-perfect rep
    const newZone = (keep) => { if (!keep && r > 0) shrink++; const w = U.clamp(0.17 - shrink * 0.02 - r * 0.006, 0.06, 0.3); zone = { a: U.rand(0.08, 0.92 - w), w }; spd = 1.2 + r * 0.2; };
    newZone();
    return {
      hud: () => `${Math.min(r + 1, rounds)}/${rounds}`,
      step(dt, g, foot) {
        x += dir * spd * dt; if (x > 1) { x = 1; dir = -1; } if (x < 0) { x = 0; dir = 1; }
        foot.textContent = (ARCADE.tc() ? 'TAP to ' : 'SPACE to ') + (def.label || 'set') + (def.ladder ? ' · ' + (25 + hits.filter((h) => h > 0.4).length * 5) + ' yards' : '');
        const X0 = 60, W = 600, Y = 130;
        g.fillStyle = '#1c2740'; g.fillRect(X0, Y, W, 34);
        g.fillStyle = '#3ddc84'; g.fillRect(X0 + zone.a * W, Y, zone.w * W, 34);
        g.fillStyle = '#ffd23f'; g.fillRect(X0 + (zone.a + zone.w * 0.4) * W, Y, zone.w * 0.2 * W, 34);
        g.fillStyle = '#fff'; g.fillRect(X0 + x * W - 3, Y - 14, 6, 62);
        if (flashT > 0) { flashT -= dt; g.fillStyle = '#fff'; g.font = '800 34px Oswald, Impact'; g.textAlign = 'center'; g.fillText(flashTxt, 360, 90); }
        for (let i = 0; i < rounds; i++) { g.fillStyle = i < hits.length ? (hits[i] > 0.75 ? '#ffd23f' : hits[i] > 0.3 ? '#3ddc84' : '#ff4d6d') : '#2b3b62'; g.beginPath(); g.arc(360 - (rounds - 1) * 14 + i * 28, 230, 9, 0, 6.283); g.fill(); }
        if (st.keys.includes('Space')) {
          const c = zone.a + zone.w / 2, d = Math.abs(x - c) / (zone.w / 2); const q = d <= 1 ? 1 - d * 0.75 : Math.max(0, 0.15 - (d - 1) * 0.4);
          hits.push(q); st.hitT = st.t; st.hitQ = q; st.reps = hits.length; st.hitOK = q > 0.3; flashT = 0.7; flashTxt = q > 0.85 ? 'PERFECT' : q > 0.5 ? 'GOOD' : q > 0.3 ? 'OK' : 'MISS';
          r++; if (r >= rounds) st.over = true; else newZone(q > 0.85);
        }
      },
      score: () => hits.reduce((a, b) => a + b, 0) / rounds * 100,
      raw: () => hits.filter((h) => h > (def.thr || 0.3)).length,
    };
  },
  // alternate two keys as fast as possible
  t_mash(def, st) {
    const dur = def.dur || 4, keys = def.keys || ['KeyA', 'KeyD']; let lastK = null, taps = 0, t = 0, px = 0, slip = 0, slips = 0;
    return {
      hud: () => Math.max(0, dur - t).toFixed(1) + 's',
      step(dt, g, foot) {
        t += dt; foot.textContent = 'Alternate ' + keys.map((k) => ARCADE.KEYNAME[k]).join(' / ') + ' as fast as you can!';
        // strict alternation: hitting the same key twice, or both at once, is a stumble (0.45s of nothing + lost reps)
        const hit = st.keys.filter((k) => keys.includes(k));
        if (slip > 0) slip -= dt;
        else if (hit.length > 1 || (hit.length === 1 && hit[0] === lastK)) { slip = 0.45; slips++; taps = Math.max(0, taps - 3); st.hitT = st.t; st.hitOK = false; lastK = null; }
        else if (hit.length === 1) { taps++; lastK = hit[0]; }
        const rate = slip > 0 ? 0 : taps / Math.max(0.3, t); px = Math.min(1, px + dt * rate * 0.03);
        g.strokeStyle = '#e9f2e9'; g.lineWidth = 2; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(60 + i * 75, 60); g.lineTo(60 + i * 75, 250); g.stroke(); }
        const xx = 60 + U.clamp(t / dur, 0, 1) * 600 * (0.4 + Math.min(1, rate / 10) * 0.6); st.prog = (xx - 60) / 600; st.rate = rate; st.dur = dur; st.tt = t;
        g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(xx, 200, 16, 0, 6.283); g.fill();
        g.fillStyle = '#fff'; g.font = '700 22px Oswald, Impact'; g.textAlign = 'left'; g.fillText('Taps/sec ' + (taps / Math.max(0.3, t)).toFixed(1), 60, 40);
        if (slip > 0) { g.fillStyle = '#ff4d6d'; g.font = '800 30px Oswald, Impact'; g.textAlign = 'center'; g.fillText('STUMBLE — ALTERNATE!', 360, 120); }
        if (t >= dur) st.over = true;
      },
      score: () => U.clamp((taps / dur - 5) / 7.5 * 100 - slips * 5, 0, 100),
      raw: () => taps / dur,
    };
  },
  // hit the prompted key before the window closes
  t_sequence(def, st) {
    const keys = def.keys, n = def.n || 12; let i = 0, cur = null, left = 0, hits = 0, sumT = 0, flash = 0, ok = true;
    const hard = def.anim !== 'cone', next = () => { cur = U.pick(keys); left = hard ? Math.max(0.34, (def.win || 1) * 0.82 - i * 0.03) : Math.max(0.42, (def.win || 1) - i * 0.025); };
    next();
    return {
      hud: () => `${Math.min(i + 1, n)}/${n}`,
      step(dt, g, foot) {
        left -= dt; foot.textContent = ARCADE.tc() ? 'Tap the button shown' : 'Press the key shown';
        g.fillStyle = flash > 0 ? (ok ? '#3ddc84' : '#ff4d6d') : '#1c2740'; flash -= dt;
        g.beginPath(); g.roundRect ? g.roundRect(300, 70, 120, 120, 16) : g.rect(300, 70, 120, 120); g.fill();
        g.fillStyle = '#fff'; g.font = '800 64px Oswald, Impact'; g.textAlign = 'center'; g.fillText(ARCADE.KEYNAME[cur] || cur, 360, 152);
        g.fillStyle = '#ffd23f'; g.fillRect(300, 205, 120 * U.clamp(left / (def.win || 1), 0, 1), 8);
        const all = st.keys.filter((k) => keys.includes(k)), pressed = hard && all.length > 1 ? '_mash' : all[0]; // mashing several keys = miss
        if (pressed || left <= 0) {
          ok = pressed === cur; if (ok) { hits++; sumT += left; } flash = 0.2; i++; st.hitT = st.t; st.hitOK = ok; st.reps = i; st.n = n; st.dir = cur;
          if (i >= n) st.over = true; else next();
        }
      },
      score: () => hits / n * 80 + U.clamp(sumT / n / (def.win || 1), 0, 1) * 20,
      raw: () => hits,
    };
  },
  // balls fly in; press the shown catch key as each reaches the circle
  t_catch(def, st) {
    const n = def.n || 10, balls = []; st.balls = balls; let spawned = 0, nextT = 0.3, done = 0, hits = 0, perfect = 0;
    return {
      hud: () => `${Math.min(done + 1, n)}/${n}`,
      step(dt, g, foot) {
        nextT -= dt; if (nextT <= 0 && spawned < n) { const side = U.chance(0.5) ? -1 : 1; balls.push({ x: side < 0 ? -20 : 740, side, k: U.pick(def.keys), v: (U.rand(260, 380) + spawned * 8) * (def.spd || 1), res: null }); spawned++; nextT = U.rand(0.55, 1.05); }
        foot.textContent = ARCADE.tc() ? 'Tap J / K / L as the ball reaches the circle' : 'Press J / K / L as the ball reaches the circle';
        g.strokeStyle = '#ffd23f'; g.lineWidth = 4; g.beginPath(); g.arc(360, 150, 34, 0, 6.283); g.stroke();
        for (const b of balls) {
          if (b.res) continue; b.x += -b.side * b.v * dt;
          g.fillStyle = '#7a3b12'; g.beginPath(); g.ellipse(b.x, 150, 18, 11, 0, 0, 6.283); g.fill();
          g.fillStyle = '#fff'; g.font = '800 18px Oswald, Impact'; g.textAlign = 'center'; g.fillText(ARCADE.KEYNAME[b.k], b.x, 120);
          const d = Math.abs(b.x - 360);
          if ((b.side < 0 && b.x > 420) || (b.side > 0 && b.x < 300)) { b.res = 'miss'; done++; }
        }
        const k = st.keys.find((x) => def.keys.includes(x));
        if (k) { const live = balls.filter((b) => !b.res).sort((a, b) => Math.abs(a.x - 360) - Math.abs(b.x - 360))[0]; if (live) { const d = Math.abs(live.x - 360); live.res = d < 40 && live.k === k ? 'hit' : 'miss'; if (live.res === 'hit') { hits++; if (d < 14) perfect++; } done++; } }
        if (done >= n) st.over = true;
      },
      score: () => hits / n * 85 + perfect / n * 15,
      raw: () => hits,
    };
  },

  // hold SPACE to build the pull, release inside the catch window (power clean, tire flip)
  t_hold(def, st) {
    const rounds = def.rounds || 5; let r = 0, held = false, c = 0, zone = null, hits = [], flashT = 0, flashTxt = '';
    const newZone = () => { const w = U.clamp(0.2 - r * 0.015, 0.11, 0.22); zone = { a: U.rand(0.5, 0.94 - w), w }; };
    newZone();
    let phys = false, armed = true;   // physical key state: holding SPACE through the countdown still starts the pull
    const down = (e) => { if (e.code === 'Space') phys = true; }, up = (e) => { if (e.code === 'Space') { phys = false; if (held && c > 0.02) st.rel = true; held = false; armed = true; } };
    addEventListener('keydown', down); addEventListener('keyup', up);
    return {
      dispose: () => { removeEventListener('keydown', down); removeEventListener('keyup', up); },   // v31: an interrupted drill left these listening forever
      hud: () => `${Math.min(r + 1, rounds)}/${rounds}`,
      step(dt, g, foot) {
        foot.textContent = (ARCADE.tc() ? 'HOLD the button' : 'HOLD SPACE') + ' to pull — RELEASE in the green to ' + (def.label || 'catch');
        const rate = (def.speed || 0.75) * (1 + r * 0.12); if (phys && armed && !st.rel && !st.over) { held = true; armed = false; }
        if (held) { c += dt * rate * (0.6 + c); if (c >= 1.02) { held = false; st.rel = 'over'; } } else if (!st.rel) c = Math.max(0, c - dt * 1.5);
        st.charge = c; if (typeof window !== 'undefined' && window.__arcTest) { window.__arcSt = st; window.__arcZ = zone.a + zone.w / 2; }
        const X0 = 60, W = 600, Y = 120; g.fillStyle = '#1c2740'; g.fillRect(X0, Y, W, 34);
        g.fillStyle = '#3ddc84'; g.fillRect(X0 + zone.a * W, Y, zone.w * W, 34); g.fillStyle = '#ffd23f'; g.fillRect(X0 + (zone.a + zone.w * 0.4) * W, Y, zone.w * 0.2 * W, 34);
        g.fillStyle = '#ff9a28'; g.fillRect(X0, Y + 8, Math.min(1, c) * W, 18);
        if (flashT > 0) { flashT -= dt; g.fillStyle = '#fff'; g.font = '800 34px Oswald, Impact'; g.textAlign = 'center'; g.fillText(flashTxt, 360, 90); }
        for (let i = 0; i < rounds; i++) { g.fillStyle = i < hits.length ? (hits[i] > 0.75 ? '#ffd23f' : hits[i] > 0.3 ? '#3ddc84' : '#ff4d6d') : '#2b3b62'; g.beginPath(); g.arc(360 - (rounds - 1) * 14 + i * 28, 230, 9, 0, 6.283); g.fill(); }
        if (st.rel) {
          const at = st.rel === 'over' ? 2 : c, mid = zone.a + zone.w / 2, d = Math.abs(at - mid) / (zone.w / 2), q = d <= 1 ? 1 - d * 0.75 : Math.max(0, 0.12 - (d - 1) * 0.3);
          hits.push(q); st.hitT = st.t; st.hitQ = q; st.hitOK = q > 0.3; st.reps = hits.length; flashT = 0.7; flashTxt = st.rel === 'over' ? 'TOO LONG' : q > 0.85 ? 'PERFECT' : q > 0.5 ? 'GOOD' : q > 0.3 ? 'OK' : at < zone.a ? 'TOO EARLY' : 'TOO LATE';
          st.rel = false; c = 0; r++; if (r >= rounds) { st.over = true; removeEventListener('keydown', down); removeEventListener('keyup', up); } else newZone();
        }
      },
      score: () => hits.reduce((a, b) => a + b, 0) / rounds * 100,
      raw: () => hits.filter((h) => h > 0.3).length,
    };
  },
  // keep the load balanced with A / D while it drifts (deadlift lockout, farmer's carry)
  t_balance(def, st) {
    const dur = def.dur || 8; let t = 0, tilt = 0, v = 0, good = 0, drops = 0, kick = 0, L = false, R = false;
    const down = (e) => { if (e.code === 'KeyA') L = true; if (e.code === 'KeyD') R = true; }, up = (e) => { if (e.code === 'KeyA') L = false; if (e.code === 'KeyD') R = false; };
    addEventListener('keydown', down); addEventListener('keyup', up);
    return {
      dispose: () => { removeEventListener('keydown', down); removeEventListener('keyup', up); },   // v31: an interrupted drill left these listening forever
      hud: () => Math.max(0, dur - t).toFixed(1) + 's',
      step(dt, g, foot) {
        t += dt; foot.textContent = 'Hold A / D to keep the load level — stay in the green';
        kick -= dt; if (kick <= 0) { kick = U.rand(0.5, 1.1); v += U.rand(-1, 1) * (0.9 + t / dur * 1.2); }
        v += tilt * 1.6 * dt + ((L ? -1 : 0) + (R ? 1 : 0)) * 3.2 * dt; v *= Math.pow(0.35, dt); tilt += v * dt;
        if (Math.abs(tilt) > 1) { drops++; tilt = 0; v = 0; st.hitT = st.t; st.hitOK = false; }
        if (Math.abs(tilt) < 0.35) good += dt; st.tilt = tilt; st.prog = t / dur; st.tt = t;
        const X0 = 160, W = 400, Y = 120; g.fillStyle = '#1c2740'; g.fillRect(X0, Y, W, 30); g.fillStyle = '#3ddc84'; g.fillRect(X0 + W * 0.325, Y, W * 0.35, 30);
        g.fillStyle = '#fff'; g.fillRect(X0 + W / 2 + tilt * W / 2 - 4, Y - 10, 8, 50);
        g.fillStyle = '#fff'; g.font = '700 20px Oswald, Impact'; g.textAlign = 'left'; g.fillText('In control ' + Math.round(good / Math.max(0.1, t) * 100) + '%', 60, 60);
        if (st.t - st.hitT < 0.6 && !st.hitOK) { g.fillStyle = '#ff4d6d'; g.font = '800 30px Oswald, Impact'; g.textAlign = 'center'; g.fillText('LOST IT — RESET', 360, 100); }
        if (t >= dur) { st.over = true; removeEventListener('keydown', down); removeEventListener('keyup', up); }
      },
      score: () => U.clamp(good / dur * 110 - drops * 12, 0, 100),
      raw: () => good / dur,
    };
  },
  // press on the beat as markers reach the line (box jumps: SPACE; battle ropes: alternate ↑ / ↓)
  t_rhythm(def, st) {
    const n = def.n || 16, keys = def.keys || ['Space'], gap = def.gap || 0.6, notes = []; let hits = 0, perfect = 0, done = 0, flashT = 0, flashTxt = '';
    for (let i = 0; i < n; i++) notes.push({ at: 0.8 + i * gap * (1 - i / n * 0.25), k: def.alt ? keys[i % keys.length] : keys[0], res: null });
    return {
      hud: () => `${Math.min(done + 1, n)}/${n}`,
      step(dt, g, foot) {
        foot.textContent = (ARCADE.tc() ? 'Tap ' : 'Press ') + keys.map((k) => ARCADE.tc() && k === 'Space' ? 'the button' : ARCADE.KEYNAME[k]).join(' / ') + ' as each marker hits the line';
        const LX = 160, sp = 260, now = st.t;
        g.fillStyle = '#ffd23f'; g.fillRect(LX - 3, 70, 6, 140);
        for (const nt of notes) {
          const x = LX + (nt.at - now) * sp; if (!nt.res && now - nt.at > 0.22) { nt.res = 'miss'; done++; st.hitT = st.t; st.hitOK = false; st.reps = done; flashT = 0.4; flashTxt = 'LATE'; }
          if (nt.res || x > 740) continue;
          g.fillStyle = nt.k === 'ArrowDown' ? '#1fb6ff' : '#ff9a28'; g.beginPath(); g.arc(x, 140, 20, 0, 6.283); g.fill();
          g.fillStyle = '#081020'; g.font = '800 18px Oswald, Impact'; g.textAlign = 'center'; g.fillText(ARCADE.KEYNAME[nt.k] === 'SPACE' ? '␣' : ARCADE.KEYNAME[nt.k], x, 147);
        }
        const k = st.keys.find((x) => keys.includes(x));
        if (k) {
          const nt = notes.filter((q) => !q.res).sort((a, b) => Math.abs(a.at - now) - Math.abs(b.at - now))[0];
          if (nt && Math.abs(nt.at - now) < 0.3) { const e = Math.abs(nt.at - now), ok = nt.k === k && e < 0.16; nt.res = ok ? 'hit' : 'miss'; done++; if (ok) { hits++; if (e < 0.06) perfect++; } st.hitT = st.t; st.hitOK = ok; st.hitQ = ok ? 1 - e / 0.16 : 0; st.reps = done; st.dir = k; st.lvl = hits; flashT = 0.4; flashTxt = !ok ? (nt.k !== k ? 'WRONG KEY' : 'OFF BEAT') : e < 0.06 ? 'PERFECT' : 'GOOD'; }
          else { st.hitT = st.t; st.hitOK = false; flashT = 0.3; flashTxt = 'EARLY'; }
        }
        if (flashT > 0) { flashT -= dt; g.fillStyle = '#fff'; g.font = '800 30px Oswald, Impact'; g.textAlign = 'center'; g.fillText(flashTxt, 460, 60); }
        if (done >= n) st.over = true;
      },
      score: () => hits / n * 82 + perfect / n * 18,
      raw: () => hits,
    };
  },

  // ---------------- extra reps: weekly drill with real rewards ----------------
  practice(C, done, why) {
    const P = C.player, def = Object.assign({ kicker: (why || 'EXTRA REPS') + ' · ' + POSITIONS[P.pos].name.toUpperCase() }, this.REPS[P.pos]);
    const col = C.level === 'nfl' && C.pro ? NFL_BY[C.pro.team].c1 : C.level === 'college' ? COLLEGE_BY[C.col.abbr].c1 : CBC.c1;
    // college and the NFL: real reps on the field (live practice period), scored like the drill
    const runner = typeof PRACTICE !== 'undefined' && PRACTICE.ok(C) ? (cb) => PRACTICE.run(C, (r) => { UI.show('app'); cb({ score: Math.round(100 * r.me / Math.max(1, r.n * 0.75)) }); }, { n: 4, kicker: (why || 'EXTRA REPS').toUpperCase() }) : (cb) => this.run(def, col, cb);
    runner(({ score }) => { score = Math.min(100, score);
      const keys = POSITIONS[P.pos].key, k = keys[U.randi(0, Math.min(4, keys.length - 1))];
      const sp = Math.floor(score / 34), trust = score >= 75 ? 3 : score >= 50 ? 1 : -1;
      P.sp += sp; C.life.coachTrust = U.clamp(C.life.coachTrust + trust, 0, 100); C.life.energy = U.clamp(C.life.energy - 4, 15, 100);
      let line = `Drill score ${score}: +${sp} SP, Coach Trust ${trust >= 0 ? '+' : ''}${trust}`;
      if (score >= 85) { P.ratings[k] = Math.min(99, P.ratings[k] + 1); line += `, ${ATTR_NAMES[k]} +1`; }
      CAREER.news('<b>EXTRA REPS:</b> ' + line); SAVE.autosave(C);
      done && done(score, line);
    });
  },
};
