'use strict';
// =====================================================================
//  ARCADE DRILLS — quick skill minigames used for "more reps", weekly drills and the NFL Combine.
//  Types: timing (stop the needle in the window), mash (alternate keys), sequence (hit the prompt),
//  catch (time the catch button as balls arrive).  Every drill returns a 0-100 score + raw result.
// =====================================================================
const ARCADE = {
  KEYNAME: { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', KeyQ: 'Q', KeyE: 'E', KeyR: 'R', KeyF: 'F', KeyJ: 'J', KeyK: 'K', KeyL: 'L', KeyA: 'A', KeyD: 'D', Space: 'SPACE', KeyT: 'T' },
  // position drills for extra reps
  REPS: {
    QB: { title: 'ACCURACY TARGETS', sub: 'Stop the needle in the target window. The window shrinks every throw.', type: 'timing', rounds: 7, label: 'THROW' },
    HB: { title: 'CONE & MOVES DRILL', sub: 'Hit the move the coach calls: Q/E juke, R spin, F stiff arm, T truck.', type: 'sequence', keys: ['KeyQ', 'KeyE', 'KeyR', 'KeyF', 'KeyT'], n: 14, win: 1.0 },
    WR: { title: 'THE GAUNTLET', sub: 'Balls come from both sides. Press the catch button shown (J/K/L) as each ball hits the circle.', type: 'catch', n: 12, keys: ['KeyJ', 'KeyK', 'KeyL'] },
    DE: { title: 'BAG DRILL', sub: 'Get off the ball and work your hands: Q finesse, E power, arrows to shed.', type: 'sequence', keys: ['KeyQ', 'KeyE', 'ArrowLeft', 'ArrowRight'], n: 16, win: 0.85 },
    LB: { title: 'READ & REACT', sub: 'Key the guard and fill the gap the coach points to (arrows).', type: 'sequence', keys: ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'], n: 16, win: 0.9 },
    CB: { title: 'MIRROR DRILL', sub: 'Mirror the receiver\'s break (arrows) as fast as you can.', type: 'sequence', keys: ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'], n: 18, win: 0.8 },
    K: { title: 'FIELD GOAL LADDER', sub: 'Stop the needle in the window. Every make moves you back 5 yards.', type: 'timing', rounds: 7, label: 'KICK' },
  },
  // ---------------- runner ----------------
  run(def, color, done) {
    const el = document.getElementById('modal');
    el.innerHTML = `<div class="mbox arcade"><div class="arc-head"><div><div class="kicker">${U.esc(def.kicker || 'DRILL')}</div><h2>${U.esc(def.title)}</h2></div><div class="arc-score" id="arcScore"></div></div>
      <p class="dim">${U.esc(def.sub)}</p><canvas id="arcCv" width="720" height="300"></canvas><div class="arc-foot" id="arcFoot">Get ready…</div></div>`;
    el.classList.remove('hidden'); el.onclick = null;
    const cv = el.querySelector('#arcCv'), g = cv.getContext('2d'), foot = el.querySelector('#arcFoot'), sc = el.querySelector('#arcScore');
    const st = { t: -2.2, keys: [], over: false, pts: 0, max: 0, log: [] };
    const onKey = (e) => { if (st.over) return; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); if (!e.repeat) st.keys.push(e.code); };
    addEventListener('keydown', onKey);
    const T = this['t_' + def.type](def, st);
    let last = performance.now(), raf = 0;
    const loop = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; st.t += dt;
      if (!document.body.contains(cv)) { removeEventListener('keydown', onKey); done({ score: Math.round(U.clamp(st.t > 0 ? T.score() : 50, 0, 100)), raw: null }); return; } // drill was interrupted
      g.fillStyle = '#0b1220'; g.fillRect(0, 0, 720, 300);
      g.fillStyle = color || '#4f2683'; g.globalAlpha = 0.18; g.fillRect(0, 250, 720, 50); g.globalAlpha = 1;
      if (st.t < 0) { st.keys.length = 0; g.fillStyle = '#ffd23f'; g.font = '800 70px Oswald, Impact'; g.textAlign = 'center'; g.fillText(Math.ceil(-st.t), 360, 170); foot.textContent = 'Get ready…'; }
      else T.step(dt, g, foot);
      sc.textContent = T.hud ? T.hud() : '';
      st.keys.length = 0;
      if (st.over) {
        removeEventListener('keydown', onKey); cancelAnimationFrame(raf);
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
  // stop the needle in the window
  t_timing(def, st) {
    const rounds = def.rounds || 6; let r = 0, x = 0, dir = 1, spd = 1.1, zone = null, flashT = 0, flashTxt = '', hits = [];
    let shrink = 0; // the window only tightens after a non-perfect rep
    const newZone = (keep) => { if (!keep && r > 0) shrink++; const w = U.clamp(0.22 - shrink * 0.022, 0.07, 0.3); zone = { a: U.rand(0.1, 0.9 - w), w }; spd = 1.0 + r * 0.17; };
    newZone();
    return {
      hud: () => `${Math.min(r + 1, rounds)}/${rounds}`,
      step(dt, g, foot) {
        x += dir * spd * dt; if (x > 1) { x = 1; dir = -1; } if (x < 0) { x = 0; dir = 1; }
        foot.textContent = 'SPACE to ' + (def.label || 'set') + (def.ladder ? ' · ' + (25 + hits.filter((h) => h > 0.4).length * 5) + ' yards' : '');
        const X0 = 60, W = 600, Y = 130;
        g.fillStyle = '#1c2740'; g.fillRect(X0, Y, W, 34);
        g.fillStyle = '#3ddc84'; g.fillRect(X0 + zone.a * W, Y, zone.w * W, 34);
        g.fillStyle = '#ffd23f'; g.fillRect(X0 + (zone.a + zone.w * 0.4) * W, Y, zone.w * 0.2 * W, 34);
        g.fillStyle = '#fff'; g.fillRect(X0 + x * W - 3, Y - 14, 6, 62);
        if (flashT > 0) { flashT -= dt; g.fillStyle = '#fff'; g.font = '800 34px Oswald, Impact'; g.textAlign = 'center'; g.fillText(flashTxt, 360, 90); }
        for (let i = 0; i < rounds; i++) { g.fillStyle = i < hits.length ? (hits[i] > 0.75 ? '#ffd23f' : hits[i] > 0.3 ? '#3ddc84' : '#ff4d6d') : '#2b3b62'; g.beginPath(); g.arc(360 - (rounds - 1) * 14 + i * 28, 230, 9, 0, 6.283); g.fill(); }
        if (st.keys.includes('Space')) {
          const c = zone.a + zone.w / 2, d = Math.abs(x - c) / (zone.w / 2); const q = d <= 1 ? 1 - d * 0.65 : Math.max(0, 0.25 - (d - 1) * 0.3);
          hits.push(q); flashT = 0.7; flashTxt = q > 0.85 ? 'PERFECT' : q > 0.5 ? 'GOOD' : q > 0.3 ? 'OK' : 'MISS';
          r++; if (r >= rounds) st.over = true; else newZone(q > 0.85);
        }
      },
      score: () => hits.reduce((a, b) => a + b, 0) / rounds * 100,
      raw: () => hits.filter((h) => h > 0.3).length,
    };
  },
  // alternate two keys as fast as possible
  t_mash(def, st) {
    const dur = def.dur || 4, keys = def.keys || ['KeyA', 'KeyD']; let lastK = null, taps = 0, t = 0, px = 0;
    return {
      hud: () => Math.max(0, dur - t).toFixed(1) + 's',
      step(dt, g, foot) {
        t += dt; foot.textContent = 'Alternate ' + keys.map((k) => ARCADE.KEYNAME[k]).join(' / ') + ' as fast as you can!';
        for (const k of st.keys) if (keys.includes(k) && k !== lastK) { taps++; lastK = k; }
        const rate = taps / Math.max(0.3, t); px = Math.min(1, px + dt * rate * 0.03);
        g.strokeStyle = '#e9f2e9'; g.lineWidth = 2; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(60 + i * 75, 60); g.lineTo(60 + i * 75, 250); g.stroke(); }
        const xx = 60 + U.clamp(t / dur, 0, 1) * 600 * (0.4 + Math.min(1, rate / 10) * 0.6);
        g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(xx, 200, 16, 0, 6.283); g.fill();
        g.fillStyle = '#fff'; g.font = '700 22px Oswald, Impact'; g.textAlign = 'left'; g.fillText('Taps/sec ' + rate.toFixed(1), 60, 40);
        if (t >= dur) st.over = true;
      },
      score: () => U.clamp((taps / dur - 3.5) / 6 * 100, 0, 100),
      raw: () => taps / dur,
    };
  },
  // hit the prompted key before the window closes
  t_sequence(def, st) {
    const keys = def.keys, n = def.n || 12; let i = 0, cur = null, left = 0, hits = 0, sumT = 0, flash = 0, ok = true;
    const next = () => { cur = U.pick(keys); left = Math.max(0.42, (def.win || 1) - i * 0.025); };
    next();
    return {
      hud: () => `${Math.min(i + 1, n)}/${n}`,
      step(dt, g, foot) {
        left -= dt; foot.textContent = 'Press the key shown';
        g.fillStyle = flash > 0 ? (ok ? '#3ddc84' : '#ff4d6d') : '#1c2740'; flash -= dt;
        g.beginPath(); g.roundRect ? g.roundRect(300, 70, 120, 120, 16) : g.rect(300, 70, 120, 120); g.fill();
        g.fillStyle = '#fff'; g.font = '800 64px Oswald, Impact'; g.textAlign = 'center'; g.fillText(ARCADE.KEYNAME[cur] || cur, 360, 152);
        g.fillStyle = '#ffd23f'; g.fillRect(300, 205, 120 * U.clamp(left / (def.win || 1), 0, 1), 8);
        const pressed = st.keys.find((k) => keys.includes(k));
        if (pressed || left <= 0) {
          ok = pressed === cur; if (ok) { hits++; sumT += left; } flash = 0.2; i++;
          if (i >= n) st.over = true; else next();
        }
      },
      score: () => hits / n * 80 + U.clamp(sumT / n / (def.win || 1), 0, 1) * 20,
      raw: () => hits,
    };
  },
  // balls fly in; press the shown catch key as each reaches the circle
  t_catch(def, st) {
    const n = def.n || 10, balls = []; let spawned = 0, nextT = 0.3, done = 0, hits = 0, perfect = 0;
    return {
      hud: () => `${Math.min(done + 1, n)}/${n}`,
      step(dt, g, foot) {
        nextT -= dt; if (nextT <= 0 && spawned < n) { const side = U.chance(0.5) ? -1 : 1; balls.push({ x: side < 0 ? -20 : 740, side, k: U.pick(def.keys), v: U.rand(260, 380) + spawned * 8, res: null }); spawned++; nextT = U.rand(0.55, 1.05); }
        foot.textContent = 'Press J / K / L as the ball reaches the circle';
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

  // ---------------- extra reps: weekly drill with real rewards ----------------
  practice(C, done, why) {
    const P = C.player, def = Object.assign({ kicker: (why || 'EXTRA REPS') + ' · ' + POSITIONS[P.pos].name.toUpperCase() }, this.REPS[P.pos]);
    const col = C.level === 'nfl' && C.pro ? NFL_BY[C.pro.team].c1 : C.level === 'college' ? COLLEGE_BY[C.col.abbr].c1 : CBC.c1;
    this.run(def, col, ({ score }) => {
      const keys = POSITIONS[P.pos].key, k = keys[U.randi(0, Math.min(4, keys.length - 1))];
      const sp = Math.round(score / 25), trust = score >= 75 ? 3 : score >= 50 ? 1 : -1;
      P.sp += sp; C.life.coachTrust = U.clamp(C.life.coachTrust + trust, 0, 100); C.life.energy = U.clamp(C.life.energy - 4, 15, 100);
      let line = `Drill score ${score}: +${sp} SP, Coach Trust ${trust >= 0 ? '+' : ''}${trust}`;
      if (score >= 85) { P.ratings[k] = Math.min(99, P.ratings[k] + 1); line += `, ${ATTR_NAMES[k]} +1`; }
      CAREER.news('<b>EXTRA REPS:</b> ' + line); SAVE.autosave(C);
      done && done(score, line);
    });
  },
};
