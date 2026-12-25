'use strict';
// =====================================================================
//  STADIUM & FIELD VISUALS (v40) — visual only: nothing here is read by the engine, physics, AI, saves or 1v1 sync.
//  Extends the 2D projection renderer (RN) with:
//   · a stadium style system (open-air bowl / multi-tier / modern / partially covered / fixed dome / retractable
//     roof (closed) / translucent canopy / high-school), resolved from the venue data the game already has
//   · crowds drawn as perspective-mapped texture tiles (dense, varied team-colour crowd with a cheering frame) instead
//     of one rectangle per fan — more people for less work
//   · deck architecture: aisles, cross-aisle walkways, tunnels, LED ribbon fascias, suites, upper decks, end decks
//   · dome / retractable / canopy roofs: trusses, catwalk light banks, enclosed upper seating — no sky under a roof
//   · light towers with bloom at night, roof-rim lights, bigger video boards
//   · grass texture (mipmapped tiles), yard-number arrows, padded goalposts with a gooseneck and wind ribbons
//   · atmospheric depth (aerial haze by condition) and a soft vignette
//  Everything is procedural (canvas-generated textures); no external art. Quality follows the graphics setting:
//  RN.vq() 0 = low (Performance / slow devices), 1 = medium (Balanced, phones), 2 = high.
// =====================================================================
// Roof types from public stadium facts (name of the venue is in STADIUMS): fixed dome, retractable roof (games are
// drawn with it closed when the game marks them indoor), translucent fixed canopy, or an open bowl whose roof covers
// most of the seats. Anything not listed is drawn open-air.
const ROOFS = {
  nfl: { ATL: 'retract', ARI: 'retract', ARZ: 'retract', HOU: 'retract', IND: 'retract', DAL: 'retract', DET: 'fixed', MIN: 'fixed', NO: 'fixed', LV: 'fixed', LAR: 'canopy', LAC: 'canopy', SEA: 'partial' },
  college: { SYR: 'fixed', NDSU: 'fixed', UNI: 'fixed', UTSA: 'fixed' },
};
Object.assign(RN, {
  // ---- quality ----
  vq() {
    const so = typeof GFX !== 'undefined' ? GFX.stadiumOverride() : null; if (so != null) return so;
    const P = typeof P3D !== 'undefined' ? P3D : null, m = P ? P.mode() : 'balanced';
    if (m === 'performance' || m === '2d' || (m === 'auto' && P.gov.q >= 2)) return 0;
    if (m === 'high' || (m === 'auto' && P.gov.q === 0 && !P.mobile())) return 2;
    return 1;
  },
  // soft light sprite (cached), drawn additively: centre colour c0 at alpha a0, a mid ring a1
  _glowSpr(c, a0, a1) { if (typeof GFX !== 'undefined' && !GFX.fxOn()) return this._blankSpr || (this._blankSpr = document.createElement('canvas')); const k = c + a0 + a1, G = this._glows || (this._glows = {}); if (G[k]) return G[k]; const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, `rgba(${c},${a0})`); gr.addColorStop(0.3, `rgba(${c},${a1})`); gr.addColorStop(1, `rgba(${c},0)`); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return (G[k] = cv); },
  // ---- style ----
  stadiumStyle(M) {
    const V = (M && M.venue) || {}, lv = (M && M.level) || 'college', ab = (M && M.homeAbbr) || '', W = (M && M.weather) || {};
    if (V.indoor) return { key: 'facility', roof: 'facility' };
    if (V.shape === 'hs' || lv === 'hs') return { key: 'hs', roof: null };
    let roof = (ROOFS[lv === 'nfl' ? 'nfl' : 'college'] || {})[ab] || null;
    if (!roof && (V.roof || W.indoor)) roof = 'fixed';
    if (roof === 'retract' && !W.indoor) roof = null;   // a retractable roof left open plays as an open-air stadium
    if (roof === 'fixed' || roof === 'retract' || roof === 'canopy') return { key: roof === 'fixed' ? 'dome' : roof, roof, closed: true, tiers: 2 };
    if (roof === 'partial') return { key: 'partial', roof: 'partial', tiers: 2 };
    if (lv === 'nfl') return { key: 'modern', roof: null, tiers: 2 };
    if (V.shape === 'sides') return { key: 'open', roof: null, tiers: 1 };
    return { key: V.upper ? 'multitier' : 'bowl', roof: null, tiers: V.upper ? 2 : 1 };
  },
  _sty(M) { const k = M ? (M.homeAbbr || '') + (M.level || '') + ((M.weather && M.weather.indoor) ? 'i' : '') + ((M.venue && M.venue.indoor) ? 'f' : '') : ''; if (this._styK !== k || this._styM !== M) { this._styK = k; this._styM = M; this._styV = this.stadiumStyle(M); } return this._styV; },
  // ---- seeded noise ----
  _rnd(seed) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; },
  // blend two #rrggbb colours (t = share of b) and darken/lighten by k (multiplier)
  _mix(a, b, t, k) { const p = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); const n = m ? parseInt(m[1], 16) : 0x808080; return [n >> 16, (n >> 8) & 255, n & 255]; }, A = p(a), B = p(b);
    return 'rgb(' + A.map((v, i) => Math.round(U.clamp((v + (B[i] - v) * t) * (k == null ? 1 : k), 0, 255))).join(',') + ')'; },
  _mips(cv, n) { const out = [cv]; let c = cv; for (let i = 1; i < n; i++) { const d = document.createElement('canvas'); d.width = Math.max(1, c.width >> 1); d.height = Math.max(1, c.height >> 1); const x = d.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, d.width, d.height); out.push(d); c = d; } return out; },
  // ---- crowd texture: 12 yd x 12 rows of seats (20 seats a row), a calm frame and a cheering frame, mipmapped ----
  CROWD_U: 12, CROWD_V: 12,
  crowdTex(M, kind) {
    const V = (M && M.venue) || {}, home = (M && M.homeCol) || '#4f2683', home2 = (M && M.homeCol2) || '#c5a253', away = (M && M.awayCol) || '#1d3c8f';
    const key = [home, home2, away, V.fill, kind, V.bleacher].join('|'); this._crowd = this._crowd || {};
    if (this._crowd[key]) return this._crowd[key];
    const CW = 16, CH = 20, NS = 20, NR = 12, TW = CW * NS, TH = CH * NR, hs = kind === 'hs';
    const seatA = hs ? (V.bleacher || '#8e98a6') : this._mix('#262a32', home, 0.18, 1), seatB = hs ? this.shade(V.bleacher || '#8e98a6', -18) : '#1d2027';
    const pal = [[home, 30], [home2, 13], ['#e6e6e6', 7], ['#17171a', 16], ['#5d6068', 9], [away, 6], ['#2b3f66', 7], ['#7a2626', 3], ['#a89a78', 4], [this._mix(home, '#000000', 0.45), 8], ['#3a3d45', 6]];
    const tot = pal.reduce((a, b) => a + b[1], 0), pick = (r) => { let x = r * tot; for (const [c, w] of pal) { x -= w; if (x <= 0) return c; } return home; };
    const skins = ['#f1c9a5', '#e0ac85', '#c68863', '#9a6544', '#6e4630', '#4a2f22'], fill = V.fill == null ? 0.9 : V.fill;
    const frames = [0, 1].map((cheer) => {
      const cv = document.createElement('canvas'); cv.width = TW; cv.height = TH; const g = cv.getContext('2d'), R = this._rnd(9173);
      for (let r = 0; r < NR; r++) {
        const y0 = r * CH; g.fillStyle = r % 2 ? seatA : this.shade(seatA, -8); g.fillRect(0, y0, TW, CH);
        g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, y0 + CH - 3, TW, 3);   // riser shadow
        if (hs) { g.fillStyle = 'rgba(235,240,245,0.5)'; g.fillRect(0, y0 + CH - 5, TW, 2); }
        for (let s = 0; s < NS; s++) {
          const x0 = s * CW, rr = R(), col = pick(R()), sk = skins[(R() * skins.length) | 0], upr = R(), up = cheer && upr < 0.42, jit = (R() - 0.5) * 3, arm = R(), hat = R(), lum = R();
          if (rr > fill + 0.03) { if (!hs) { g.fillStyle = seatB; g.fillRect(x0 + 3, y0 + 7, CW - 6, CH - 10); } continue; }   // empty seat
          const bx = x0 + CW / 2 + jit, by = y0 + (up ? 2 : 4), c = /^#/.test(col) ? this._mix(col, '#6a6e78', 0.1, 0.86 + (lum - 0.5) * 0.3) : col;
          g.fillStyle = c; g.beginPath(); g.moveTo(bx - 6, by + CH - 4); g.lineTo(bx - 5, by + 9); g.quadraticCurveTo(bx, by + 6, bx + 5, by + 9); g.lineTo(bx + 6, by + CH - 4); g.closePath(); g.fill();
          if (up) { g.strokeStyle = c; g.lineWidth = 2; g.beginPath(); g.moveTo(bx - 4, by + 10); g.lineTo(bx - 7, by + 1); g.moveTo(bx + 4, by + 10); g.lineTo(bx + 7, by + (arm < 0.5 ? 1 : 4)); g.stroke(); }
          g.fillStyle = sk; g.beginPath(); g.arc(bx, by + 5, 3.1, 0, 6.283); g.fill();
          if (hat < 0.16) { g.fillStyle = hat < 0.08 ? home : '#1c1c1f'; g.fillRect(bx - 3.4, by + 1.2, 6.8, 2.4); }
          g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(bx - 5, by + 9, 10, 2);   // top light on the shoulders
        }
      }
      return this._mips(cv, 4);
    });
    const t = { f: frames, U: this.CROWD_U, V: this.CROWD_V }; this._crowd[key] = t; return t;
  },
  // ---- grass texture: 5 x 5 yd of blades and blotches (alpha), mipmapped ----
  grassTex() {
    if (this._grass) return this._grass;
    const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d'), R = this._rnd(4242);
    for (let i = 0; i < 26; i++) { const x = R() * N, y = R() * N, r = 20 + R() * 50, gr = g.createRadialGradient(x, y, 0, x, y, r), a = R() < 0.5;
      gr.addColorStop(0, a ? 'rgba(10,40,10,0.10)' : 'rgba(190,230,150,0.07)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { g.save(); g.translate(ox, oy); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); g.restore(); } }
    for (let i = 0; i < 9000; i++) { const x = R() * N, y = R() * N, l = 1.5 + R() * 3.5, a = R() * 6.283, d = R() < 0.55;
      g.strokeStyle = d ? `rgba(8,35,8,${0.10 + R() * 0.16})` : `rgba(200,245,170,${0.05 + R() * 0.09})`; g.lineWidth = 0.8;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l * 0.4, y + Math.sin(a) * l); g.stroke(); }
    this._grass = this._mips(cv, 5); return this._grass;
  },
  // ---- perspective-mapped texture surface: F(u, v) -> [x, y, z]. The surface is cut into strips along its
  // constant-depth direction (one affine pattern fill per strip, the pattern repeats so there are no seams), split
  // finer only where depth changes fast (near the lens); the mip level follows each strip's on-screen scale ----
  _pat(img) { const m = this._pats || (this._pats = new WeakMap()); let p = m.get(img); if (!p) { p = this.g.createPattern(img, 'repeat'); m.set(img, p); } return p; },
  texSurf(mips, F, u0, u1, v0, v1, tu, tv, opt) {
    const g = this.g, frame = opt && opt.frame, maxR = [1.32, 1.22, 1.15][this.vq()], P = (u, v) => { const w = F(u, v); return this.proj(w[0], w[1], w[2]); }, D = (u, v) => { const w = F(u, v); return this.dep(w[0], w[1]); };
    // which parameter carries the depth change?
    const du = Math.abs(D(u1, v0) - D(u0, v0)) + Math.abs(D(u1, v1) - D(u0, v1)), dv = Math.abs(D(u0, v1) - D(u0, v0)) + Math.abs(D(u1, v1) - D(u1, v0)), alongU = du >= dv;
    let n = 0;
    const strip = (a0, a1, lvl) => {
      const [p0, p1, q0, q1] = alongU ? [a0, a1, v0, v1] : [u0, u1, a0, a1];
      const d0 = alongU ? Math.min(D(a0, v0), D(a0, v1)) : Math.min(D(u0, a0), D(u1, a0)), d1 = alongU ? Math.min(D(a1, v0), D(a1, v1)) : Math.min(D(u0, a1), D(u1, a1));
      if (Math.max(d0, d1) < 0.8) return;   // behind the lens
      const lo = Math.min(d0, d1), hi = Math.max(d0, d1);
      if (lvl < 9 && (lo < 0.8 || hi / Math.max(lo, 0.8) > maxR) && (a1 - a0) > (alongU ? tu : tv) / 64) { const m = (a0 + a1) / 2; strip(a0, m, lvl + 1); strip(m, a1, lvl + 1); return; }
      if (lo < 0.8) return;
      const A = P(p0, q0), B = P(p1, q0), C = P(p0, q1); if (!A || !B || !C) return;
      // texture px per world unit at mip 0; pick the mip from the screen scale along the strip's long side
      const IW = mips[0].width, IH = mips[0].height, sx = (p1 - p0) / tu * IW, sy = (q1 - q0) / tv * IH;
      const ppx = Math.min(Math.hypot(B.x - A.x, B.y - A.y) / Math.max(1e-3, sx), Math.hypot(C.x - A.x, C.y - A.y) / Math.max(1e-3, sy));
      let m = 0; while (m < mips.length - 1 && ppx * (1 << m) < 0.62) m++;
      const k = 1 / (1 << m), su = p0 / tu * IW * k, sv = q0 / tv * IH * k, la = (B.x - A.x) / (sx * k), lb = (B.y - A.y) / (sx * k), lc = (C.x - A.x) / (sy * k), ld = (C.y - A.y) / (sy * k);
      const pat = this._pat((frame ? frame(Math.round(a0 * 8) + 7919 * lvl) : mips)[m]); n++;
      pat.setTransform(new DOMMatrix([la, lb, lc, ld, A.x - (la * su + lc * sv), A.y - (lb * su + ld * sv)]));
      this.poly3([F(p0, q0), F(p1, q0), F(p1, q1), F(p0, q1)], pat);
    };
    // start from ~8 coarse strips (12 on high) so far-away surfaces still get their own mip levels
    const A0 = alongU ? u0 : v0, A1 = alongU ? u1 : v1, N = [6, 8, 12][this.vq()];
    for (let i = 0; i < N; i++) strip(A0 + (A1 - A0) * i / N, A0 + (A1 - A0) * (i + 1) / N, 0);
    return n;
  },
  // crowd surface with the living-crowd flicker: tiles swap between calm and cheering frames (more of them as hype rises)
  crowdSurf(M, kind, F, u0, u1, v0, v1) {
    const T = this.crowdTex(M, kind), hype = Math.max(this.hype || 0, this.crowdBase || 0), t = this.t || 0;
    return this.texSurf(T.f[0], F, u0, u1, v0, v1, T.U, T.V, { frame: (ti) => { const h = (ti * 2654435761) >>> 0, ph = Math.floor(t * (1.4 + (h % 5) * 0.3) + (h % 97)); return typeof GFX !== 'undefined' && !GFX.crowdOn() ? T.f[0] : T.f[(h % 100) / 100 < hype * 0.9 + 0.08 && ph % 2 ? 1 : 0]; } });
  },
  // ---- sky / roof ----
  sky40(M, st) {
    const g = this.g, W = this.W, H = this.H, c = this.cam, w = (M && M.weather) || {};
    if (!st.closed) { WEATHER.sky(g, W, H, c.hz, w); this.horizon(M); return; }
    // under a roof: the underside fills everything above the stands; structure is projected from the stadium so it moves with the camera
    const day = !w.night, gr = g.createLinearGradient(0, 0, 0, c.hz + 60);
    if (st.roof === 'canopy') { gr.addColorStop(0, day ? '#aab7c4' : '#141a24'); gr.addColorStop(1, day ? '#dde4ea' : '#2b3442'); }
    else { gr.addColorStop(0, '#0d1016'); gr.addColorStop(0.55, '#1a1f28'); gr.addColorStop(1, '#2c323d'); }
    g.fillStyle = gr; g.fillRect(0, 0, W, Math.max(0, c.hz + 60));
  },
  _geo(M) {   // shared deck dimensions (same numbers the old stands used, so the field framing is unchanged)
    const V = (M && M.venue) || { rows: 12, upper: 0 }, HW = PHY.HALFW, y0 = HW + 11, rowW = 1.35, rise = 0.75, rows = V.rows || 12, depth = rows * rowW;
    const lowerTop = y0 + depth, lowerZ = 1.2 + rows * rise, up = V.upper || 0, y1 = lowerTop + 1, y2 = y1 + up * 1.3, z1 = lowerZ + 3.2, z2 = z1 + up * 0.95;
    return { V, HW, y0, rowW, rise, rows, depth, lowerTop, lowerZ, up, y1, y2, z1, z2, top: up ? z2 : lowerZ, outY: up ? y2 : lowerTop, eFront: 121 };
  },
  roof40(M, st) {
    const G = this._geo(M), c = this.cam, w = (M && M.weather) || {}, q = this.vq(), Y = G.outY + 4, zR = G.top + 10, arch = 12, g = this.g;
    const zAt = (y) => zR + arch * (1 - (y / Y) * (y / Y)), canopy = st.roof === 'canopy', day = !w.night;
    const beam = canopy ? (day ? 'rgba(70,80,92,0.55)' : 'rgba(120,130,145,0.35)') : 'rgba(150,160,176,0.85)', thin = canopy ? (day ? 'rgba(70,80,92,0.28)' : 'rgba(120,130,145,0.18)') : 'rgba(130,140,156,0.5)';
    const X0 = -20 - G.depth - 10, X1 = 120 + G.depth + 10, n = q ? 12 : 7; this._wcap = 2 + this.H / 180;
    if (canopy) for (let x = X0; x <= X1; x += 6) for (let i = 0; i < n; i++) { const ya = -Y + (2 * Y) * i / n, yb = -Y + (2 * Y) * (i + 1) / n; this.line3(x, ya, zAt(ya), x, yb, zAt(yb), thin, 0.12); }   // ETFE panel grid
    if (st.roof === 'retract') {   // the moving panels: a lighter centre band on two track girders, seams across
      const yb = Math.min(22, Y * 0.42), pts = [];
      for (let x = X0; x <= X1; x += 4) pts.push([x, -yb, zAt(yb) + 0.2]); for (let x = X1; x >= X0; x -= 4) pts.push([x, yb, zAt(yb) + 0.2]);
      this.poly3([[X0, -yb, zAt(yb)], [X1, -yb, zAt(yb)], [X1, 0, zR + arch], [X0, 0, zR + arch]], 'rgba(60,68,80,0.55)');
      this.poly3([[X0, 0, zR + arch], [X1, 0, zR + arch], [X1, yb, zAt(yb)], [X0, yb, zAt(yb)]], 'rgba(52,60,72,0.55)');
      for (const s of [-1, 1]) this.line3(X0, s * yb, zAt(yb) - 0.3, X1, s * yb, zAt(yb) - 0.3, 'rgba(150,160,172,0.8)', 0.9);
      for (let x = X0; x <= X1; x += 15) this.line3(x, -yb, zAt(yb), x, yb, zAt(yb), 'rgba(20,24,30,0.7)', 0.25);
    }
    // main trusses spanning sideline to sideline (two chords and a lattice), purlins running the length
    for (let x = X0; x <= X1; x += q ? 10 : 15) {
      const segs = q ? 10 : 6;
      for (let i = 0; i < segs; i++) {
        const ya = -Y + (2 * Y) * i / segs, yb = -Y + (2 * Y) * (i + 1) / segs, za = zAt(ya), zb = zAt(yb);
        this.line3(x, ya, za, x, yb, zb, beam, 0.35); if (q) { this.line3(x, ya, za - 2.2, x, yb, zb - 2.2, thin, 0.22); this.line3(x, ya, za, x, yb, zb - 2.2, thin, 0.15); }
      }
    }
    for (const y of [-Y * 0.8, -Y * 0.45, 0, Y * 0.45, Y * 0.8]) this.line3(X0, y, zAt(y), X1, y, zAt(y), thin, 0.3);
    this._wcap = 0;
    // catwalk light banks over each sideline and across both ends: the dome's sports lighting
    const L = []; for (let x = -10; x <= 110; x += q ? 7.5 : 15) for (const s of [-1, 1]) L.push([x, s * (G.HW + 8), zAt(G.HW + 8) - 3]);
    for (const xe of [-18, 118]) for (let y = -20; y <= 20; y += 10) L.push([xe, y, zAt(y) - 3]);
    g.save(); g.globalCompositeOperation = 'lighter';
    const spr = this._glowSpr('255,244,218', 0.55, 0.18);
    for (const [x, y, z] of L) { const p = this.proj(x, y, z); if (!p || p.y < -40 || p.y > this.H) continue; const r = Math.max(5, p.s * 4.5); g.drawImage(spr, p.x - r, p.y - r, 2 * r, 2 * r); }
    g.restore();
    for (const [x, y, z] of L) { const p = this.proj(x, y, z); if (!p || p.y < -10 || p.y > this.H) continue; g.fillStyle = '#fffaf0'; g.fillRect(p.x - p.s * 1.6, p.y - p.s * 0.25, p.s * 3.2, Math.max(1, p.s * 0.5)); }
  },
  // ---- stands (replaces the v39 per-fan stands): style-aware architecture + texture crowds ----
  stands(M) {
    const st = this._sty(M), G = this._geo(M), V = G.V, c = this.cam, g = this.g, hs = st.key === 'hs', q = this.vq();
    const homeC = (M && M.homeCol) || '#4f2683', PW = (x, y, z) => [x, y, z];
    this.venueExtras(M, Object.assign({}, V, { light: false, board: 0, upper: 0 }), 'back');   // hs press box + poles; upper decks are drawn below
    this.landmarks(M);
    if (hs) return this.bleachers(M, G);
    const enclosed = !!st.closed;
    // ---- far end: lower deck (+ upper deck for multi-tier, modern and enclosed bowls) and the video board ----
    const d = c.yaw ? (c.fx >= 0 ? 1 : -1) : (c.dir > 0 ? 1 : -1), xf = d > 0 ? G.eFront : 100 - G.eFront;
    const endOpen = !enclosed && (V.shape === 'sides' || (V.shape === 'horseshoe' && d < 0)), yOut = G.y0 + G.depth;
    if ((xf - c.x) * d > 2 && !endOpen) {
      const E = (u, v, z0, dx0, rw, rs) => [xf + d * (dx0 + v * rw), u, z0 + v * rs];
      if (G.up && (enclosed || st.tiers > 1)) {
        const dx0 = G.depth + 1, yo = G.outY;
        this.poly3([PW(xf + d * (dx0 - 0.3), -yo, G.lowerZ + 0.3), PW(xf + d * (dx0 - 0.3), yo, G.lowerZ + 0.3), PW(xf + d * (dx0 - 0.3), yo, G.z1), PW(xf + d * (dx0 - 0.3), -yo, G.z1)], '#14171e');
        this.ribbon(M, (u) => [xf + d * (dx0 - 0.35), u, 0], -yo, yo, G.lowerZ + 1.2, G.z1 - 0.4);
        this.crowdSurf(M, 'deck', (u, v) => E(u, v, G.z1, dx0, 1.3, 0.95), -yo, yo, 0, G.up);
      }
      this.poly3([PW(xf - d * 0.5, -yOut, 0), PW(xf - d * 0.5, yOut, 0), PW(xf - d * 0.5, yOut, 1.2), PW(xf - d * 0.5, -yOut, 1.2)], this.shade(homeC, -35));
      this.crowdSurf(M, 'deck', (u, v) => E(u, v, 1.2, 0, G.rowW, G.rise), -yOut, yOut, 0, G.rows);
      this.deckDetail((u, v) => E(u, v, 1.2, 0, G.rowW, G.rise), -yOut, yOut, G.rows, q, true);
      if (G.up && (enclosed || st.tiers > 1)) this.suites(M, (u, h) => [xf + d * (G.depth + 0.6), u, G.lowerZ + h], -yOut, yOut);
    }
    if (V.board) this.board(M, G, st, d);
    // ---- sideline decks ----
    for (const side of [-1, 1]) {
      if (c.yaw && side * c.y > G.y0 - 2) continue;   // a sideline camera sits over this stand
      const xs = [100 - G.eFront - G.depth, G.eFront + G.depth], S = (u, v, z0, y0, rw, rs) => [u, side * (y0 + v * rw), z0 + v * rs];
      if (G.up) {   // upper deck first (it is behind the lower deck)
        this.poly3([PW(xs[0], side * G.y1, G.lowerZ + 0.4), PW(xs[1], side * G.y1, G.lowerZ + 0.4), PW(xs[1], side * G.y1, G.z1), PW(xs[0], side * G.y1, G.z1)], '#14171e');
        this.ribbon(M, (u) => [u, side * (G.y1 - 0.05), 0], xs[0], xs[1], G.lowerZ + 1.3, G.z1 - 0.3);
        this.crowdSurf(M, 'deck', (u, v) => S(u, v, G.z1, G.y1, 1.3, 0.95), xs[0], xs[1], 0, G.up);
        this.deckDetail((u, v) => S(u, v, G.z1, G.y1, 1.3, 0.95), xs[0], xs[1], G.up, q, false);
        if (V.press && side === -1 && !enclosed) { const zp = G.z2 + 0.5, yp = -(G.y2 - 2); this.poly3([PW(15, yp, zp), PW(85, yp, zp), PW(85, yp, zp + 4), PW(15, yp, zp + 4)], '#1c2232'); for (let x = 18; x < 84; x += 4) this.poly3([PW(x, yp + 0.1, zp + 1), PW(x + 3, yp + 0.1, zp + 1), PW(x + 3, yp + 0.1, zp + 3), PW(x, yp + 0.1, zp + 3)], 'rgba(255,214,150,0.5)'); }
        if (st.key === 'partial' || st.key === 'modern') this.canopyEdge(M, G, side, xs, st);
      }
      this.poly3([PW(xs[0], side * (G.y0 - 0.5), 0), PW(xs[1], side * (G.y0 - 0.5), 0), PW(xs[1], side * (G.y0 - 0.5), 1.2), PW(xs[0], side * (G.y0 - 0.5), 1.2)], this.shade(homeC, -35));
      this.ribbon(M, (u) => [u, side * (G.y0 - 0.55), 0], xs[0], xs[1], 0.25, 1.05);   // field-level LED wall
      this.crowdSurf(M, 'deck', (u, v) => S(u, v, 1.2, G.y0, G.rowW, G.rise), xs[0], xs[1], 0, G.rows);
      if (V.hedge) this.hedge(M, G.y0, xs, side);
      this.deckDetail((u, v) => S(u, v, 1.2, G.y0, G.rowW, G.rise), xs[0], xs[1], G.rows, q, true);
      if (G.up) this.suites(M, (u, h) => [u, side * (G.lowerTop + 0.6), G.lowerZ + h], xs[0], xs[1]);
      if (!G.up && !enclosed) this.poly3([PW(xs[0], side * G.lowerTop, G.lowerZ), PW(xs[1], side * G.lowerTop, G.lowerZ), PW(xs[1], side * (G.lowerTop + 0.4), G.lowerZ + 2.2), PW(xs[0], side * (G.lowerTop + 0.4), G.lowerZ + 2.2)], '#1a1e27');   // back wall / concourse
    }
    if (!enclosed) this.lights40(M, G, st);
  },
  // aisles (stairs), a cross-aisle walkway, tunnel mouths and the front railing on a deck surface F(u, v)
  deckDetail(F, u0, u1, rows, q, tunnels) {
    // everything is a true world-space quad (poly3 clips at the near plane), so nothing balloons near the lens
    const Q = (a, b, c, d, col, dz) => this.poly3([a, b, c, d].map((p) => [p[0], p[1], p[2] + (dz || 0.05)]), col);
    for (let u = Math.ceil(u0 / 11) * 11; u <= u1; u += 11) Q(F(u - 0.35, 0), F(u + 0.35, 0), F(u + 0.35, rows), F(u - 0.35, rows), 'rgba(160,162,168,0.5)');   // stairs
    if (rows >= 10) { const v = Math.round(rows * 0.55); Q(F(u0, v), F(u1, v), F(u1, v + 0.7), F(u0, v + 0.7), 'rgba(112,116,124,0.9)'); }   // cross-aisle walkway
    if (tunnels && q) for (let u = Math.ceil(u0 / 22) * 22 + 5.5; u <= u1 - 2; u += 22) { const v = Math.max(1, Math.round(rows * 0.55) - 3); Q(F(u - 1.6, v), F(u + 1.6, v), F(u + 1.6, v + 3), F(u - 1.6, v + 3), '#07080c', 0.07); }
    const a = F(u0, 0), b = F(u1, 0); this.poly3([[a[0], a[1], a[2] + 0.85], [b[0], b[1], b[2] + 0.85], [b[0], b[1], b[2] + 0.95], [a[0], a[1], a[2] + 0.95]], 'rgba(215,220,228,0.6)');   // front rail
  },
  // LED ribbon fascia between z0 and z1 along a line P(u)
  ribbon(M, P, u0, u1, z0, z1) {
    const h = (M && M.homeCol) || '#4f2683', h2 = (M && M.homeCol2) || '#ffd23f', seg = 16;
    for (let u = u0, i = 0; u < u1; u += seg, i++) { const a = P(u), b = P(Math.min(u1, u + seg)); this.poly3([[a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]], i % 3 === 1 ? h2 : i % 3 === 2 ? '#0e1830' : h); }
  },
  // suite level at the back of the lower deck: a dark glass band with warm lights
  suites(M, P, u0, u1) {
    const a = P(u0, 0), b = P(u1, 0); this.poly3([[a[0], a[1], a[2]], [b[0], b[1], b[2]], [b[0], b[1], b[2] + 3], [a[0], a[1], a[2] + 3]], '#151922');
    for (let u = u0 + 1; u < u1 - 2; u += 4.5) { const p = P(u, 0.9), r = P(u + 3.6, 2.4); this.poly3([[p[0], p[1], p[2]], [r[0], r[1], p[2]], [r[0], r[1], r[2]], [p[0], p[1], r[2]]], (u | 0) % 3 ? 'rgba(255,212,150,0.42)' : 'rgba(150,190,230,0.3)'); }
  },
  // roof overhang above the upper deck (Lumen-style partial cover; a shallow rim canopy at modern stadiums) with rim lights
  canopyEdge(M, G, side, xs, st) {
    const big = st.key === 'partial', zc = G.z2 + 6, yIn = G.y2 - (big ? 26 : 9), w = (M && M.weather) || {};
    this.poly3([[xs[0], side * G.y2, zc + 1.5], [xs[1], side * G.y2, zc + 1.5], [xs[1], side * yIn, zc], [xs[0], side * yIn, zc]], big ? '#2a2f38' : '#232831');
    this.poly3([[xs[0], side * yIn, zc], [xs[1], side * yIn, zc], [xs[1], side * yIn, zc - 1], [xs[0], side * yIn, zc - 1]], '#3b414c');
    const g = this.g, night = w.night;
    for (let x = xs[0] + 4; x < xs[1]; x += this.vq() ? 6 : 12) { const p = this.proj(x, side * (yIn + 0.6), zc - 1.2); if (!p || p.y < -20 || p.y > this.H) continue;
      if (night) { g.save(); g.globalCompositeOperation = 'lighter'; const r = Math.max(4, p.s * 3); g.drawImage(this._glowSpr('255,250,230', 0.5, 0.15), p.x - r, p.y - r, 2 * r, 2 * r); g.restore(); }
      g.fillStyle = '#fffdf2'; g.fillRect(p.x - p.s * 1.1, p.y - p.s * 0.2, p.s * 2.2, Math.max(1, p.s * 0.4)); }
  },
  // high-school aluminium bleachers (home between the 10s, visitors between the 25s) with a texture crowd
  bleachers(M, G) {
    const V = G.V, HW = PHY.HALFW, y0 = HW + 11, rowW = 1.35, rise = 0.75, c = this.cam;
    for (const side of [-1, 1]) {
      if (c.yaw && side * c.y > y0 - 2) continue;
      const rows = side === 1 ? (V.awayRows || 4) : V.rows, xs = side === -1 ? [8, 92] : [25, 75], PW = (x, yy, z) => [x, side * yy, z];
      this.poly3([PW(xs[0], y0 - 0.5, 0), PW(xs[1], y0 - 0.5, 0), PW(xs[1], y0 - 0.5, 1.2), PW(xs[0], y0 - 0.5, 1.2)], '#6d7580');
      this.crowdSurf(M, 'hs', (u, v) => [u, side * (y0 + v * rowW), 1.2 + v * rise], xs[0], xs[1], 0, rows);
      for (const x of xs) this.line3(x, side * y0, 1.2, x, side * (y0 + rows * rowW), 1.2 + rows * rise + 0.9, 'rgba(200,206,214,0.9)', 0.12);   // end rails
      this.line3(xs[0], side * (y0 + rows * rowW), 1.2 + rows * rise + 0.9, xs[1], side * (y0 + rows * rowW), 1.2 + rows * rise + 0.9, 'rgba(200,206,214,0.9)', 0.08);
    }
    this.lights40(M, G, { key: 'hs' });
  },
  // video board behind the far end: framed, lit, with the score and a team-colour panel
  board(M, G, st, d) {
    const V = G.V, c = this.cam, g = this.g, bx = d > 0 ? 121 + G.depth + (G.up ? G.up * 1.3 + 3 : 1) : -21 - G.depth - (G.up ? G.up * 1.3 + 3 : 1);
    const big = V.board === 2 || st.tiers > 1, w = big ? (st.key === 'modern' || st.closed ? 24 : 17) : 9, z0 = G.top + (st.closed ? -4 : 1.5), z1 = z0 + w * 0.5, P = (x, y, z) => this.proj(x, y, z);
    if ((bx - c.x) * d < 4) return;
    this.poly3([[bx, -w - 0.8, z0 - 0.8], [bx, w + 0.8, z0 - 0.8], [bx, w + 0.8, z1 + 0.8], [bx, -w - 0.8, z1 + 0.8]], '#07090d');
    const q = [P(bx, -w, z0), P(bx, w, z0), P(bx, w, z1), P(bx, -w, z1)]; if (!q.every(Boolean)) return;
    const hc = (M && M.homeCol) || '#0b1a33', gr = g.createLinearGradient(0, q[3].y, 0, q[0].y); gr.addColorStop(0, '#0b1a33'); gr.addColorStop(1, this.shade(hc, -40)); this.quad(q, gr);
    const mid = P(bx, 0, (z0 + z1) / 2); if (!mid) return; const s = mid.s;
    if (M && M.board) { const fs = Math.min(3, w * 0.12) * s, up = mid.y - w * 0.1 * s; this.txt(g, M.board.l, mid.x - w * 0.5 * s, up, fs, 800, '#fff'); this.txt(g, M.board.r, mid.x + w * 0.5 * s, up, fs, 800, '#fff'); this.txt(g, M.board.c, mid.x, mid.y + w * 0.14 * s, fs * 0.75, 700, '#ffd23f'); }
    const w2 = (M && M.weather) || {}; if (w2.night || st.closed) { g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.12; const r = w * s * 1.3, gl = g.createRadialGradient(mid.x, mid.y, 0, mid.x, mid.y, r); gl.addColorStop(0, '#9fc4ff'); gl.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gl; g.fillRect(mid.x - r, mid.y - r, 2 * r, 2 * r); g.restore(); }
    if (!st.closed) { const sup = P(bx, 0, 0); if (sup) { g.fillStyle = '#1a1f28'; g.fillRect(mid.x - 0.7 * s, mid.y + w * 0.25 * s, 1.4 * s, Math.max(0, sup.y - mid.y - w * 0.25 * s)); } }
  },
  // light towers (open bowls, high schools) or nothing (modern/partial use rim lights); bloom and soft beams at night
  lights40(M, G, st) {
    const V = G.V, w = (M && M.weather) || {}, night = !!w.night, g = this.g, q = this.vq(), HW = PHY.HALFW;
    if (!V.light || st.key === 'modern' || st.key === 'partial') return;
    const T = [];
    if (st.key === 'hs') for (const [lx, ly] of [[-2, -1], [102, -1], [-2, 1], [102, 1]]) T.push([lx, ly * (HW + 13), 0, 22]);
    else for (const side of [-1, 1]) for (const lx of [5, 50, 95]) T.push([lx, side * (G.outY + 2), G.top - 2, G.top + 12]);
    for (const [x, y, zb, zt] of T) {
      const b = this.proj(x, y, zb), t = this.proj(x, y, zt); if (!b || !t || t.d < 3) continue; const s = t.s, hsP = st.key === 'hs';   // HS poles + heads come from venueExtras; add the glow
      const bw = 5.2 * s, bh = 2.4 * s;
      if (!hsP) { g.strokeStyle = '#7f8792'; g.lineWidth = Math.max(1, 0.35 * s); g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(t.x, t.y); g.stroke();
      g.fillStyle = '#2a2f38'; g.fillRect(t.x - bw / 2 - 0.3 * s, t.y - bh - 0.3 * s, bw + 0.6 * s, bh + 0.6 * s);
      g.fillStyle = night ? '#fffdf0' : '#e8ecef'; const nx = q ? 6 : 3, ny = q ? 3 : 2;
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) g.fillRect(t.x - bw / 2 + (i + 0.15) * bw / nx, t.y - bh + (j + 0.15) * bh / ny, bw / nx * 0.7, bh / ny * 0.7); }
      if (night) {
        g.save(); g.globalCompositeOperation = 'lighter';
        const r = Math.max(14, bw * 2.6); g.drawImage(this._glowSpr('255,246,224', 0.85, 0.3), t.x - r, t.y - bh / 2 - r, 2 * r, 2 * r);
        if (q) { const f = this.proj(x * 0.4 + 30, y * 0.2, 0); if (f) { g.globalAlpha = 0.05; g.fillStyle = '#fff6dc'; g.beginPath(); g.moveTo(t.x - bw / 2, t.y); g.lineTo(t.x + bw / 2, t.y); g.lineTo(f.x + 60, f.y); g.lineTo(f.x - 60, f.y); g.closePath(); g.fill(); } }
        g.restore();
      }
    }
  },
  // ---- field extras ----
  grass40(M) {
    const st = this._sty(M), vq = this.vq(); if (!vq) return;   // Performance: plain mowing stripes
    const T = this.grassTex(), HW = PHY.HALFW;
    this.texSurf(T, (u, v) => [u, v, 0], -10, 110, -HW - 4, HW + 4, 5, 5);
  },
  numArrows() {   // the small direction triangles beside the yard numbers (pointing to the nearer goal line)
    for (let x = 10; x <= 90; x += 10) { if (x === 50) continue; const dd = x < 50 ? -1 : 1;
      for (const sy of [-1, 1]) { const ny = sy * (PHY.HALFW - 8), ax = x - dd * 2.15, ay = ny + sy * -0.62, p = this.proj(ax, ay, 0); if (!p || p.d > 75) continue;
        this.poly3([[ax - dd * 0.42, ay, 0.005], [ax + dd * 0.18, ay - 0.32, 0.005], [ax + dd * 0.18, ay + 0.32, 0.005]], 'rgba(255,255,255,0.72)'); } }
  },
  posts40(M) {
    const ph = PHY.POST_HALF, B = PHY.BAR, pc = '#f2cc00', dk = '#b89a00', pad = this.shade((M && M.homeCol) || '#4f2683', -10);
    for (const gx of [-10, 110]) {
      const out = gx < 50 ? -1 : 1, bx = gx + out * 2;   // gooseneck base two yards behind the end line
      this.poly3([[bx - 0.45, -0.45, 0], [bx + 0.45, -0.45, 0], [bx + 0.45, -0.45, 2.1], [bx - 0.45, -0.45, 2.1]], pad);
      this.poly3([[bx - 0.45, 0.45, 0], [bx + 0.45, 0.45, 0], [bx + 0.45, 0.45, 2.1], [bx - 0.45, 0.45, 2.1]], this.shade(pad, -20));
      this.line3(bx, 0, 2.1, bx, 0, B + 0.6, pc, 0.24);
      this.line3(bx, 0, B + 0.6, gx + out * 0.6, 0, B + 0.15, pc, 0.22); this.line3(gx + out * 0.6, 0, B + 0.15, gx, 0, B, pc, 0.2);
      this.line3(gx, -ph, B - 0.03, gx, ph, B - 0.03, dk, 0.17); this.line3(gx, -ph, B, gx, ph, B, pc, 0.15);
      for (const s of [-1, 1]) { this.line3(gx, s * ph, B, gx, s * ph, B + 10, pc, 0.12); const t = this.proj(gx, s * ph, B + 10); if (t && t.d > 3) { this.g.fillStyle = '#e8492b'; this.g.fillRect(t.x, t.y, Math.max(2, 0.25 * t.s), Math.max(4, 1.1 * t.s)); } }
    }
  },
  // ---- atmosphere: aerial haze toward the horizon (stronger at night and in cloud/rain), and a soft vignette ----
  atmos(M) {
    if (typeof GFX !== 'undefined' && !GFX.fxOn()) return;
    const st = this._sty(M), w = (M && M.weather) || {}, g = this.g, W = this.W, H = this.H, hz = this.cam.hz;
    const col = st.closed ? (st.roof === 'canopy' && !w.night ? '214,220,226' : '190,182,168') : w.night ? '150,165,195' : w.type === 'clear' || !w.type ? '196,214,236' : '182,188,196';
    const a = st.closed ? 0.14 : w.night ? 0.26 : w.type === 'clear' || !w.type ? 0.2 : 0.3;
    const hq = Math.round(hz / 3) * 3, top = Math.max(0, hq - H * 0.45), bot = Math.min(H, Math.max(hq, 0) + (H - Math.max(hq, 0)) * 0.55); if (bot - top < 8) return;
    const key = col + a + '|' + hq + '|' + H; let gr = this._atmK === key && this._atmG;
    if (!gr) { gr = g.createLinearGradient(0, top, 0, bot); gr.addColorStop(0, `rgba(${col},0)`); gr.addColorStop(U.clamp((hq - top) / (bot - top) * 0.92, 0.02, 0.98), `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`); this._atmK = key; this._atmG = gr; }
    g.fillStyle = gr; g.fillRect(0, top, W, bot - top);
  },
  vignette() {
    if (!this.vq()) return; const g = this.g, W = this.W, H = this.H, k = this._vig;
    if (!k || k.W !== W || k.H !== H) { const gr = g.createRadialGradient(W / 2, H * 0.52, Math.min(W, H) * 0.45, W / 2, H * 0.52, Math.hypot(W, H) * 0.62); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.26)'); this._vig = { W, H, gr }; }
    g.fillStyle = this._vig.gr; g.fillRect(0, 0, W, H);
  },
});
