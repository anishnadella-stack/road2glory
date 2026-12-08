'use strict';
// =====================================================================
//  WEATHER — per-game conditions that change both the look and the football
// =====================================================================
const WEATHER = {
  TYPES: {
    clear:    { label: 'Clear', spd: 1, grip: 1, catchPen: 0, fum: 1, err: 0, kick: 1 },
    overcast: { label: 'Overcast', spd: 1, grip: 1, catchPen: 0, fum: 1, err: 0, kick: 1 },
    rain:     { label: 'Rain', spd: 0.985, grip: 0.9, catchPen: 0.05, fum: 1.6, err: 0.5, kick: 0.97 },
    snow:     { label: 'Snow', spd: 0.965, grip: 0.86, catchPen: 0.04, fum: 1.4, err: 0.6, kick: 0.95 },
    fog:      { label: 'Fog', spd: 1, grip: 1, catchPen: 0.01, fum: 1, err: 0.25, kick: 1 },
  },
  NORTH: ['OSU', 'MICH', 'PSU', 'IU', 'IOWA', 'NEB', 'WIS', 'ILL', 'MINN', 'MSU', 'PUR', 'NU', 'RUTG', 'MD', 'ND', 'KU', 'KSU', 'ISU', 'COLO', 'UTAH', 'BYU', 'WVU', 'CIN', 'PITT', 'SYR', 'BC', 'BSU', 'TOL', 'OHIO', 'NDSU', 'SDST', 'MONT', 'UNI', 'MIZ', 'MOST', 'SEMO', 'ILST', 'LOU', 'UK', 'WASH', 'ORE'],
  pick(level, week, homeAbbr) {
    const north = level === 'hs' || (level === 'nfl' ? !!(NFL_BY[homeAbbr] && NFL_BY[homeAbbr].cold) : this.NORTH.includes(homeAbbr)); // St. Louis counts as north for snow odds
    const late = level === 'hs' ? week >= 10 : level === 'nfl' ? week >= 11 : week >= 9;
    let p = { clear: 0.52, overcast: 0.25, rain: 0.17, fog: 0.04, snow: 0 };
    if (late) p = north ? { clear: 0.36, overcast: 0.28, rain: 0.17, fog: 0.04, snow: 0.15 } : { clear: 0.45, overcast: 0.3, rain: 0.2, fog: 0.04, snow: 0.01 };
    let r = Math.random(), type = 'clear';
    for (const k in p) { r -= p[k]; if (r <= 0) { type = k; break; } }
    const base = level === 'hs' ? [84, 82, 78, 75, 72, 68, 64, 60, 56, 52, 48, 45, 42, 39, 36][Math.min(14, week)] : level === 'nfl' ? 80 - week * 2.6 : 82 - week * 3.2;
    let temp = Math.round(base + U.rand(-7, 7) - (north ? 3 : -4));
    if (type === 'snow') temp = Math.min(temp, U.randi(22, 33));
    if (type === 'rain') temp = Math.max(temp, 36);
    const night = level === 'hs' ? U.chance(0.92) : U.chance(0.5);
    return { type, temp, night };
  },
  mods(w) { const t = this.TYPES[(w && w.type) || 'clear']; return Object.assign({ type: (w && w.type) || 'clear', night: w && w.night }, t); },
  label(w) { return w ? (w.indoor ? 'Indoors (roof closed) · 72°F' : this.TYPES[w.type].label + ' · ' + w.temp + '°F') + (w.night ? ' · Night' : ' · Day') : ''; },

  // ---------------- visuals (called from the renderer) ----------------
  parts: [], lastType: null,
  sky(g, W, H, hz, w) {
    const night = w && w.night, t = w ? w.type : 'clear';
    const sky = g.createLinearGradient(0, 0, 0, hz + 40);
    if (night) { sky.addColorStop(0, t === 'clear' ? '#03050b' : '#0b0d12'); sky.addColorStop(1, t === 'clear' ? '#16203a' : '#24272e'); }
    else if (t === 'clear') { sky.addColorStop(0, '#3e78c7'); sky.addColorStop(1, '#a9c8ec'); }
    else { sky.addColorStop(0, '#6c737d'); sky.addColorStop(1, '#a7adb5'); }
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
  },
  // light grade over the whole frame (overcast/night dimming, fog fade toward the horizon)
  grade(g, W, H, hz, w) {
    if (!w) return; const t = w.type;
    if (t === 'fog') { const f = g.createLinearGradient(0, hz - 30, 0, H * 0.75); f.addColorStop(0, 'rgba(205,210,215,0.92)'); f.addColorStop(1, 'rgba(205,210,215,0)'); g.fillStyle = f; g.fillRect(0, 0, W, H); }
    if (t === 'overcast' || t === 'rain') { g.fillStyle = 'rgba(40,46,56,0.14)'; g.fillRect(0, 0, W, H); }
    if (t === 'snow') { g.fillStyle = 'rgba(220,228,236,0.08)'; g.fillRect(0, 0, W, H); }
  },
  // particles in screen space, drifting with the wind
  precip(g, W, H, w, dt, wind, camDir) {
    if (!w || (w.type !== 'rain' && w.type !== 'snow')) { this.parts.length = 0; return; }
    const n = w.type === 'rain' ? 420 : 260;
    if (this.lastType !== w.type) { this.parts = []; this.lastType = w.type; }
    while (this.parts.length < n) this.parts.push({ x: Math.random() * W, y: Math.random() * H, z: 0.4 + Math.random() * 0.6, ph: Math.random() * 6 });
    const drift = (wind ? wind.y * camDir : 0) * 6;
    g.strokeStyle = 'rgba(200,215,235,0.45)'; g.fillStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1;
    if (w.type === 'rain') g.beginPath();
    for (const p of this.parts) {
      if (w.type === 'rain') { p.y += 900 * p.z * dt; p.x += (drift * 8 + 60) * p.z * dt; g.moveTo(p.x, p.y); g.lineTo(p.x - 4 * p.z, p.y - 16 * p.z); }
      else { p.ph += dt * 1.5; p.y += 70 * p.z * dt; p.x += (Math.sin(p.ph) * 22 + drift * 4) * p.z * dt; g.beginPath(); g.arc(p.x, p.y, 1.2 + p.z * 1.6, 0, 6.283); g.fill(); }
      if (p.y > H + 10) { p.y = -10; p.x = Math.random() * W; } if (p.x > W + 10) p.x = -10; if (p.x < -10) p.x = W + 10;
    }
    if (w.type === 'rain') g.stroke();
  },
  // ground: snow cover with the green showing through, wet sheen in the rain
  ground(RN, w) {
    if (!w) return;
    if (w.type === 'snow') {
      for (let x = -10; x < 110; x += 5) RN.rect3(x, x + 5, -PHY.HALFW - 6, PHY.HALFW + 6, 'rgba(236,241,246,' + (0.62 + ((x / 5) % 2 ? 0.06 : 0)) + ')');
      if (!this.patches) { this.patches = []; for (let i = 0; i < 140; i++) this.patches.push({ x: U.rand(-8, 108), y: U.rand(-25, 25), r: U.rand(0.6, 2.4), a: U.rand(0, 3) }); }
      for (const p of this.patches) { const pts = []; for (let k = 0; k < 7; k++) { const a = p.a + k / 7 * 6.283; pts.push(RN.proj(RN.clipX(p.x + Math.cos(a) * p.r * 1.6), p.y + Math.sin(a) * p.r, 0.005)); } RN.quad(pts, 'rgba(58,128,62,0.55)'); }
    } else if (w.type === 'rain') {
      for (let x = 0; x < 100; x += 10) RN.rect3(x + 2, x + 6, -PHY.HALFW, PHY.HALFW, 'rgba(255,255,255,0.035)');
    }
  },
};
