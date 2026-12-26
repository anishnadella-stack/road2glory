'use strict';
// =====================================================================
//  FIELD3D (v49) — the playing surface and field equipment as real 3D, composited into the 2D field renderer.
//
//  Why the old field looked flat: it was solid-colour 2D polygons (one flat green per 5-yard stripe), a tiling 2D grass
//  pattern laid over the top, and canvas-stroked lines/text — no material, no light response, nothing view-dependent.
//
//  Now an offscreen WebGL renderer draws, with exactly the 2D camera (same mapping as P3D.camera):
//   GROUND pass (in place of the old stripes/lines/numbers, before the stands):
//     · a ground mesh with a grass shader: 5-yard mowing stripes whose light/dark flips with the view direction (real
//       stripes are blades bent two ways), multi-scale colour and density variation, blade-level detail that fades out
//       with screen-space footprint (no shimmer), a per-pixel blade normal lit by the stadium sun/lights + sky, worn turf
//       between the hashes and in the goal mouths, and a dynamic wear layer (divots where players plant, cut and tackle).
//     · markings painted into one mip-mapped, anisotropically filtered field texture (yard lines, hashes, inbound ticks,
//       6-ft white border, team-area lines, numbers facing their sideline with arrows, the midfield crest, end zones):
//       the shader mottles the paint with the grass under it and lights it like the turf, so it reads as paint, not a decal.
//     · artificial turf (indoor practice facilities, domes) gets tighter fibres, no mower sheen and rubber infill speckle.
//   PROPS pass (in place of the old 2D goalposts, after the stands, before the players):
//     · eight soft pylons at the end-zone corners (they lean and spring back when a player brushes them), padded
//       gooseneck goalposts with wind ribbons, the chain gang's rods + the chain + the down box (shows the real down),
//       team benches, coolers and equipment cases in the team areas — all casting shadows onto the turf.
//  The 2D layer keeps everything drawn on top (LOS / first-down lines, routes, sideline people, players, HUD), so layering
//  and gameplay are untouched. Field coordinates are exactly the engine's (x: −10..110, y: ±PHY.HALFW).
//  Quality follows the graphics preset (texture size, blade detail, prop shadows, render scale); Classic 2D (or no WebGL)
//  keeps the previous 2D field.
// =====================================================================
const FIELD3D = {
  failed: false, R: null, key: null,
  // ---------------- availability / quality ----------------
  tier() {
    const p = typeof GFX !== 'undefined' ? GFX.get('preset') : 'auto', m = typeof P3D !== 'undefined' ? P3D.mode() : 'auto';
    if (p === '2d' || m === '2d') return 0;
    if (p === 'low' || m === 'performance') return 1;
    if (p === 'medium' || m === 'balanced') return 2;
    return typeof TOUCH !== 'undefined' && TOUCH.coarse && p === 'auto' ? 2 : 3;
  },
  active(M) {
    if (this.failed || typeof THREE === 'undefined' || typeof P3D === 'undefined' || !P3D.supported()) return false;
    if (this.tier() === 0) return false;
    if (P3D.mode() === 'auto' && P3D.soft) return false;   // software GL (no GPU): same rule as the 3D players — the 2D field until the user forces a preset
    return true;
  },
  fault(e) { console.error('FIELD3D disabled — falling back to the 2D field', e); this.failed = true; },
  // ---------------- renderer / scene ----------------
  init() {
    if (this.R) return;
    const R = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance', premultipliedAlpha: true });
    R.outputEncoding = THREE.sRGBEncoding; R.toneMapping = THREE.NoToneMapping;   // exact team / paint colours (ACES pushes crimson to orange); lighting is normalised instead R.setClearColor(0x000000, 0);
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.debug.checkShaderErrors = typeof location !== 'undefined' && /[?&]debug\b/.test(location.search);
    this.R = R; this.aniso = R.capabilities.getMaxAnisotropy ? R.capabilities.getMaxAnisotropy() : 4;
    const sc = this.scene = new THREE.Scene(), w = this.world = new THREE.Group();
    w.matrixAutoUpdate = false; w.matrix.set(1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1);   // game (x, y, z-up) → three (x, z, y), as P3D
    sc.add(w); this.cam = new THREE.PerspectiveCamera(40, 1, 0.3, 400);
    this.hemi = new THREE.HemisphereLight(0xdfeaff, 0x3e5a30, 0.55); sc.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight(0xfff3e0, 1.7); sun.position.set(-30, 60, 25); sc.add(sun); sc.add(sun.target);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
    Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 45, bottom: -45, near: 5, far: 220 }); sun.shadow.camera.updateProjectionMatrix();
    this.gnd = new THREE.Group(); this.prp = new THREE.Group(); w.add(this.gnd); w.add(this.prp);
    this.catcher = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.32, depthWrite: false }));
    this.catcher.receiveShadow = true; this.catcher.matrixAutoUpdate = false; this.prp.add(this.catcher);
  },
  camera() {
    const c = RN.cam, W = RN.W, H = RN.H, cam = this.cam;
    cam.fov = 2 * Math.atan(H / 2 / c.F) * 180 / Math.PI; cam.aspect = W / H; cam.near = 0.3; cam.far = 320;
    cam.position.set(c.x, c.h, c.y); cam.up.set(0, 1, 0); cam.lookAt(c.x + c.fx * 10, c.h, c.y + c.fy * 10);
    cam.setViewOffset(W, H, 0, H / 2 - c.hz, W, H); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  },
  // v52: Auto only — when the frame governor (P3D.gov, shared with the players) steps down on a slow machine, the field's
  // render resolution steps down with it (2 → 1.5 → 1.25 → 1 device px per CSS px); chosen presets are never touched
  govCap() { if (typeof P3D === 'undefined' || !P3D.gov || P3D.mode() !== 'auto') return 9; return [9, 1.5, 1.25, 1][P3D.gov.q] || 1; },
  size() {
    const W = RN.W, H = RN.H, t = this.tier(), dpr = Math.min(RN.dpr || 1, t >= 3 ? 2 : t === 2 ? 1.5 : 1, this.govCap()) * (t === 1 ? 0.8 : 1) * (typeof GFX !== 'undefined' ? GFX.scale() : 1);
    const k = W + 'x' + H + '@' + dpr.toFixed(2); if (this.sz !== k) { this.sz = k; this.R.setPixelRatio(dpr); this.R.setSize(W, H, false); }
  },
  // ---------------- per-match build ----------------
  matchKey(M) { const V = (M && M.venue) || {}; return [M && M.homeAbbr, M && M.homeCol, M && M.homeCol2, M && M.ezCol && M.ezCol.join(), M && M.ezTxt && M.ezTxt.join(), V.ez, V.ezTxtCol, V.turf && V.turf.join(), V.indoor ? 'i' : 'o', V.track || '', M && M.level, this.tier(), RN.trackCol ? RN.trackCol(M) : ''].join('|'); },
  build(M) {
    const k = this.matchKey(M); if (this.key === k) return; this.key = k; this.builds = (this.builds || 0) + 1; this.shDirty = true; this.chainK = null; this.shOn = null;
    this.disposeGroup(this.gnd); this.disposeGroup(this.prp, [this.catcher]);
    const V = (M && M.venue) || {}, HW = PHY.HALFW, trk = RN.trackCol ? RN.trackCol(M) : null;
    this.art = !!(V.indoor || V.surface === 'turf' || V.art);
    // ground extent: the field, the white border, the team areas (inside a track if there is one)
    const ext = this.ext = trk && !V.indoor ? { x0: -18, x1: 118, y0: -(HW + 5.5), y1: HW + 5.5 } : { x0: -25, x1: 125, y0: -(HW + 10.5), y1: HW + 10.5 };
    this.wearReset(); this.markTex(M); this.groundMesh(M, V);
    this.buildProps(M, V);
    const cx = (ext.x0 + ext.x1) / 2, cy = (ext.y0 + ext.y1) / 2;
    this.catcher.matrix.compose(new THREE.Vector3(cx, cy, 0.006), new THREE.Quaternion(), new THREE.Vector3(ext.x1 - ext.x0 + 10, ext.y1 - ext.y0 + 30, 1));
  },
  disposeGroup(g, keep) {
    for (let i = g.children.length - 1; i >= 0; i--) { const o = g.children[i]; if (keep && keep.includes(o)) continue; g.remove(o);
      o.traverse((q) => { if (q.geometry) q.geometry.dispose(); const ms = q.material ? (Array.isArray(q.material) ? q.material : [q.material]) : []; for (const m of ms) { for (const kk in m) { const v = m[kk]; if (v && v.isTexture && v !== this.wearT && v !== this.markT) v.dispose(); } if (m.uniforms) for (const u in m.uniforms) { const v = m.uniforms[u].value; if (v && v.isTexture && v !== this.wearT && v !== this.markT) v.dispose(); } m.dispose(); } }); }
  },
  lin(hex) { return new THREE.Color(hex || '#2f7a37').convertSRGBToLinear(); },
  // ---------------- markings texture ----------------
  // one canvas over the whole ground extent; px = (x − x0)·k, py = (y − y0)·k (flipY off: canvas row 0 = y0)
  markTex(M) {
    const E = this.ext, t = this.tier(), k = t >= 3 ? 30 : 18, Wc = Math.round((E.x1 - E.x0) * k), Hc = Math.round((E.y1 - E.y0) * k);
    const cv = document.createElement('canvas'); cv.width = Wc; cv.height = Hc; const g = cv.getContext('2d');
    const X = (x) => (x - E.x0) * k, Y = (y) => (y - E.y0) * k, HW = PHY.HALFW, V = (M && M.venue) || {};
    const white = '#f4f6f2', line = 0.111, rect = (x0, y0, x1, y1, col) => { g.fillStyle = col; g.fillRect(X(Math.min(x0, x1)), Y(Math.min(y0, y1)), Math.abs(X(x1) - X(x0)), Math.abs(Y(y1) - Y(y0))); };
    g.clearRect(0, 0, Wc, Hc);
    // end zones: colour wash (or checkerboard), the nickname in outlined block letters, crests either side
    const ez = M ? M.ezCol : ['#4f2683', '#4f2683'], ezt = M ? M.ezTxt : ['CADETS', 'CADETS'];
    for (const [i, x0] of [[0, -10], [1, 100]]) {
      if (V.ez === 'checker') { for (let a = 0; a < 4; a++) for (let b = 0; b < 20; b++) if ((a + b) % 2) rect(x0 + a * 2.5, -HW + b * HW / 10, x0 + a * 2.5 + 2.5, -HW + (b + 1) * HW / 10, this.alpha(ez[i], 0.86)); }
      else rect(x0, -HW, x0 + 10, HW, this.alpha(ez[i], 0.95));
      // lettering runs across the end zone, the bottom of the letters toward the goal line (reads from the field)
      g.save(); g.translate(X(x0 + 5), Y(0)); g.rotate(i === 0 ? -Math.PI / 2 : Math.PI / 2);   // bottom of the letters toward the goal line: reads from the field
      const txt = String(ezt[i] || '').toUpperCase(), fs = Math.min(5.6 * k, (2 * HW - 12) * k / Math.max(3, txt.length) * 1.55);
      g.font = `900 ${fs}px Oswald, Impact, "Arial Black", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.lineWidth = fs * 0.12; g.strokeStyle = V.ezTxtCol ? '#ffffff' : (M ? M.homeCol2 : '#c5a253'); g.strokeText(txt, 0, 0); g.fillStyle = V.ezTxtCol || '#ffffff'; g.fillText(txt, 0, 0); g.restore();
      for (const sy of [-19, 19]) this.crest(g, X(x0 + 5), Y(sy), 2.4 * k, M, i === 0 ? -Math.PI / 2 : Math.PI / 2);
    }
    // midfield crest (reads from the home sideline)
    this.crest(g, X(50), Y(0), 6.0 * k, M, 0);
    // the 6-ft white border around the field (out of bounds), goal lines (8 in), yard lines (4 in) every 5 yards
    rect(-12, -HW - 2, 112, -HW, white); rect(-12, HW, 112, HW + 2, white); rect(-12, -HW - 2, -10, HW + 2, white); rect(110, -HW - 2, 112, HW + 2, white);
    for (const gx of [0, 100]) rect(gx - 0.111, -HW, gx + 0.111, HW, white);
    for (let x = 5; x <= 95; x += 5) rect(x - line / 2, -HW, x + line / 2, HW, white);
    // hash marks (2 ft) at the college hashes and the inbound ticks along both sidelines, every yard
    for (let x = 1; x < 100; x++) { if (x % 5 === 0) continue;
      for (const hy of [-PHY.HASH, PHY.HASH]) rect(x - line / 2, hy - 0.33, x + line / 2, hy + 0.33, white);
      for (const s of [-1, 1]) rect(x - line / 2, s * HW - s * 0.67, x + line / 2, s * HW, white); }
    // short hash of the 2-point try (3 yards out)
    for (const gx of [3, 97]) rect(gx - 0.33, -line / 2, gx + 0.33, line / 2, white);
    // numbers: 6 ft tall, tops 9 yd from the sideline, bottoms toward their sideline; arrows point to the nearer goal
    for (let x = 10; x <= 90; x += 10) for (const s of [-1, 1]) {
      const n = String(x <= 50 ? x : 100 - x), cy = s * (HW - 8);
      g.save(); g.translate(X(x), Y(cy)); g.rotate(s < 0 ? Math.PI : 0);   // +y sideline: upright in canvas = bottom toward +y
      g.font = `800 ${2.75 * k}px "Oswald", Impact, "Arial Narrow", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = white;
      const sp = 0.32 * k, w0 = g.measureText(n[0]).width, w1 = g.measureText(n[1]).width, tot = w0 + w1 + sp;
      g.fillText(n[0], -tot / 2 + w0 / 2, 0); g.fillText(n[1], tot / 2 - w1 / 2, 0);
      if (x !== 50) { const d = x < 50 ? -1 : 1, ax = (-tot / 2 - 0.55 * k) * (d < 0 ? 1 : -1) * (s < 0 ? -1 : 1), ay = -0.62 * k;
        g.beginPath(); const dir = d * (s < 0 ? -1 : 1); g.moveTo(ax - dir * 0.42 * k, ay); g.lineTo(ax + dir * 0.18 * k, ay - 0.32 * k); g.lineTo(ax + dir * 0.18 * k, ay + 0.32 * k); g.closePath(); g.fill(); }
      g.restore();
    }
    // team areas: the coaching-box line and the dashed limit line between the 25s on both sidelines
    for (const s of [-1, 1]) { rect(25, s * (HW + 4), 75, s * (HW + 4) + s * 0.11, 'rgba(244,246,242,0.85)');
      for (let x = 10; x < 90; x += 2) rect(x, s * (HW + 2.9), x + 1, s * (HW + 2.9) + s * 0.09, 'rgba(244,246,242,0.75)'); }
    if (this.markT) this.markT.dispose();   // GPU storage is fixed-size: a new venue gets a new texture, never a re-used one
    const T = this.markT = new THREE.CanvasTexture(cv); T.flipY = false; T.anisotropy = Math.min(16, this.aniso || 4); T.generateMipmaps = true; T.minFilter = THREE.LinearMipmapLinearFilter; T.magFilter = THREE.LinearFilter; T.needsUpdate = true;
  },
  alpha(hex, a) { const c = new THREE.Color(hex || '#444'); return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`; },
  crest(g, cx, cy, R, M, rot) {
    const c1 = M ? M.homeCol : '#4f2683', c2 = M ? M.homeCol2 : '#c5a253', oct = (r) => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i / 8 * Math.PI * 2; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); };
    g.save(); g.translate(cx, cy); g.rotate(rot);
    oct(R); g.fillStyle = this.alpha(c2, 0.94); g.fill(); oct(R * 0.86); g.fillStyle = this.alpha(c1, 0.94); g.fill();
    g.beginPath(); g.moveTo(-R * 0.62, 0); g.lineTo(0, -R * 0.62 * 0.5); g.lineTo(R * 0.62, 0); g.lineTo(0, R * 0.62 * 0.5); g.closePath(); g.fillStyle = this.alpha(c2, 0.3); g.fill();
    const txt = M ? String(M.homeAbbr || '').slice(0, 4) : 'CBC', fs = (txt.length > 3 ? 0.36 : 0.46) * R;
    g.font = `900 ${fs}px Oswald, Impact, "Arial Black", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = fs * 0.14; g.strokeStyle = 'rgba(0,0,0,0.45)'; g.strokeText(txt, 0, fs * 0.04); g.fillStyle = c2; g.fillText(txt, 0, fs * 0.04);
    g.restore();
  },
  // ---------------- wear layer (divots) ----------------
  wearReset() {
    const E = this.ext, k = 6, cv = this.wearCv || (this.wearCv = document.createElement('canvas')); cv.width = Math.round((E.x1 - E.x0) * k); cv.height = Math.round((E.y1 - E.y0) * k);
    const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); this.wearK = k; this.wearG = g; this.wearDirty = true; this.prevV = new WeakMap();
    if (this.wearT) this.wearT.dispose(); this.wearT = new THREE.CanvasTexture(cv); this.wearT.flipY = false; this.wearT.minFilter = THREE.LinearFilter; this.wearT.needsUpdate = true;
  },
  stamp(x, y, r, a, ang, len) {
    const E = this.ext, k = this.wearK, g = this.wearG; if (!g || x < E.x0 || x > E.x1 || y < E.y0 || y > E.y1) return;
    g.save(); g.translate((x - E.x0) * k, (y - E.y0) * k); g.rotate(ang || 0); g.globalAlpha = a; g.fillStyle = '#fff';
    g.beginPath(); g.ellipse(0, 0, r * k * (len || 1), r * k, 0, 0, Math.PI * 2); g.fill(); g.restore(); this.wearDirty = true;
  },
  wear(S, dt) {
    if (!dt || S.replaying || !this.prevV) return;
    for (const p of S.P) {
      const pv = this.prevV.get(p), vx = p.vx || 0, vy = p.vy || 0; this.prevV.set(p, [vx, vy, !!p.down]);
      if (!pv) continue;
      const ax = (vx - pv[0]) / dt, ay = (vy - pv[1]) / dt, acc = Math.hypot(ax, ay), sp = Math.hypot(pv[0], pv[1]);
      if (acc > 26 && sp > 3.5 && Math.random() < 0.35) this.stamp(p.x - pv[0] * 0.03, p.y - pv[1] * 0.03, 0.09, 0.22, Math.atan2(pv[1], pv[0]), 2.2);   // a plant / hard cut tears a small divot
      if (p.down && !pv[2]) this.stamp(p.x, p.y, 0.32, 0.12, Math.atan2(vy, vx), 1.9);                                                       // where a man goes to the ground
    }
    this.wearAcc = (this.wearAcc || 0) + dt; if (this.wearDirty && this.wearAcc > 0.3) { this.wearAcc = 0; this.wearDirty = false; this.wearT.needsUpdate = true; }
  },
  // ---------------- ground mesh + grass shader ----------------
  groundMesh(M, V) {
    const E = this.ext, HW = PHY.HALFW, turf = V.turf || ['#2f7a37', '#2a7032'];
    const geo = new THREE.PlaneGeometry(E.x1 - E.x0, E.y1 - E.y0, 1, 1); geo.translate((E.x0 + E.x1) / 2, (E.y0 + E.y1) / 2, 0);
    const U0 = {
      uT0: { value: this.lin(turf[0]) }, uT1: { value: this.lin(turf[1]) }, uSun: { value: new THREE.Vector3(-0.42, 0.34, 0.84).normalize() }, uSunC: { value: new THREE.Color(1, 0.96, 0.9) },
      uSky: { value: new THREE.Color(0.55, 0.62, 0.7) }, uGnd: { value: new THREE.Color(0.18, 0.22, 0.14) }, uCam: { value: new THREE.Vector3() }, uArt: { value: this.art ? 1 : 0 },
      uMark: { value: this.markT }, uWear: { value: this.wearT }, uRect: { value: new THREE.Vector4(E.x0, E.y0, E.x1 - E.x0, E.y1 - E.y0) }, uHW: { value: HW }, uHash: { value: PHY.HASH },
      uLos: { value: 50 }, uDet: { value: this.tier() >= 2 ? 1 : 0.55 }, uSpec: { value: 0.35 }, uExp: { value: 1 }, uPar: { value: this.tier() >= 2 ? 1 : 0 },
    };
    const mat = new THREE.ShaderMaterial({ uniforms: U0, vertexShader: this.VS, fragmentShader: this.FS, extensions: { derivatives: true } });
    const m = new THREE.Mesh(geo, mat); m.matrixAutoUpdate = false; m.updateMatrix(); this.gnd.add(m); this.gmat = mat;
  },
  VS: `varying vec3 vW; void main(){ vec4 w = vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * modelViewMatrix * w; }`,
  FS: `
  uniform vec3 uT0, uT1, uSun, uSunC, uSky, uGnd, uCam; uniform float uArt, uHW, uHash, uLos, uDet, uSpec, uExp, uPar;
  uniform sampler2D uMark, uWear; uniform vec4 uRect; varying vec3 vW;
  float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); float a = h21(i), b = h21(i+vec2(1,0)), c = h21(i+vec2(0,1)), d = h21(i+vec2(1,1)); return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }
  float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ s += a*vn(p); p = p*2.03 + 17.1; a *= 0.5; } return s; }
  vec3 s2l(vec3 c){ return pow(c, vec3(2.2)); }
  void main(){
    vec2 p = vW.xy;
    float inF = step(-10.0, p.x) * step(p.x, 110.0) * step(abs(p.y), uHW);
    // ---- macro variation: soil/nutrient patches, sun-bleached areas, slightly bluer healthy grass
    float n1 = fbm(p*0.07), n2 = fbm(p*0.33 + 31.7), n3 = vn(p*1.7 + 9.0);
    // ---- mowing stripes: the same grass bent two ways — which band reads light depends on where you look from
    float band = mod(floor(p.x/5.0), 2.0)*2.0 - 1.0;
    vec3 V = normalize(uCam - vW);
    float sheen = clamp(V.x*band*1.6, -1.0, 1.0) * (1.0 - uArt) * inF;
    vec3 base = mix(uT1, uT0, 0.5 + 0.5*band*inF*(1.0 - uArt*0.8));
    base = mix(base, (uT0+uT1)*0.5*vec3(0.92,0.95,0.86), (1.0-inF)*0.55);   // sideline turf: no stripes, a bit duller
    // ---- blades. Up close: a 3-layer parallax blade field (roots dark, tips lit, blades lean with the view so the turf
    //      has depth at low camera angles). Further out it hands over to fibre noise, then to clumps, then to colour.
    vec2 q = uArt > 0.5 ? p*vec2(30.0, 30.0) : p*vec2(19.0, 27.0) + vec2(0.0, band*0.35);
    float fw = max(length(dFdx(q)), length(dFdy(q)));
    float det = (1.0 - smoothstep(0.35, 1.35, fw)) * uDet;
    float b1 = vn(q), b2 = vn(q*2.31 + 4.7), b3 = vn(q*0.47 + 2.1);
    float blade = mix(0.5, b1*0.55 + b2*0.3 + b3*0.15, det);
    float mid = mix(0.5, b3, 1.0 - smoothstep(0.8, 3.5, fw*0.47));
    float near = (1.0 - smoothstep(0.08, 0.32, fw)) * uPar * uDet;
    float tip = 0.0, cov = 0.0;
    if (near > 0.001) {
      vec2 off = V.xy / max(V.z, 0.12);                     // blades lean away from the eye: parallax in the view direction
      float dens = uArt > 0.5 ? 140.0 : 95.0;
      for (int i = 0; i < 3; i++) {
        float hgt = float(i) / 2.0;                         // 0 root … 1 tip
        vec2 u = (p - off*hgt*0.018) * dens + vec2(band*hgt*1.3, hgt*0.7);
        vec2 c = floor(u), f = fract(u) - 0.5; float r = h21(c);
        vec2 o = vec2(h21(c + 3.1), h21(c + 7.7)) - 0.5;
        float d = length((f - o*0.6) * vec2(1.0, 2.2 - 1.6*uArt));
        float on = (1.0 - smoothstep(0.18, 0.32, d)) * step(0.22 + hgt*0.3, r);
        cov = max(cov, on); tip = max(tip, on*hgt);
      }
    }
    // ---- albedo
    vec3 alb = base * (0.86 + 0.2*n1) * (0.82 + 0.36*blade) * (0.9 + 0.2*mid);
    alb *= mix(1.0, mix(0.58, 1.0 + 0.32*tip, cov), near);                                        // blade roots in shadow, lit tips
    alb = mix(alb, alb*vec3(1.18, 1.08, 0.72), smoothstep(0.58, 0.82, n1)*0.35*(1.0-uArt));          // dry, sun-bleached patches
    alb = mix(alb, alb*vec3(0.9, 1.04, 1.06), smoothstep(0.5, 0.78, n2)*0.25);                         // lush, slightly bluer grass
    alb *= 1.0 + 0.22*sheen + 0.06*band*inF*(1.0 - uArt);                                           // stripe sheen (view-dependent) + a constant mowing contrast
    if (uArt > 0.5) alb = mix(alb, vec3(0.03, 0.03, 0.035), step(0.93, h21(floor(p*55.0)))*0.55*det); // rubber infill showing through the fibres
    alb = mix(alb, vec3(dot(alb, vec3(0.299, 0.587, 0.114))), 0.16) * 0.86;                          // real turf is a deeper, less saturated green than flat UI green
    // ---- wear: thinner, browner turf between the hashes, in the goal mouths and around the line of scrimmage
    float hashes = 1.0 - smoothstep(uHash - 1.5, uHash + 2.5, abs(p.y));
    float mouth = (1.0 - smoothstep(0.0, 6.0, min(abs(p.x - 2.0), abs(p.x - 98.0)))) * (1.0 - smoothstep(4.0, 9.0, abs(p.y)));
    float losW = (1.0 - smoothstep(1.0, 6.0, abs(p.x - uLos))) * hashes * 0.5;
    float wearA = clamp(hashes*0.35*smoothstep(0.35, 0.75, n2) + mouth*0.55*smoothstep(0.25, 0.7, n3) + losW*0.4, 0.0, 1.0) * inF * (1.0 - uArt*0.7);
    vec2 wuv = (p - uRect.xy) / uRect.zw; float dyn = texture2D(uWear, wuv).r;
    vec3 soil = vec3(0.16, 0.12, 0.07);
    alb = mix(alb, mix(alb*vec3(1.05, 0.92, 0.7), soil, 0.35*n3), wearA*0.55);
    alb = mix(alb, soil*(0.8+0.4*blade), clamp(dyn, 0.0, 1.0)*0.85);
    // ---- paint: mottled by the blades under it; lit like the grass
    vec4 mk = texture2D(uMark, wuv);
    vec3 paint = s2l(mk.rgb) * (0.8 + 0.28*blade) * (1.0 - 0.25*wearA);
    float pa = mk.a * (0.86 + 0.14*blade) * (1.0 - 0.3*dyn);
    alb = mix(alb, paint, pa);
    // ---- light: blade normal from the fibre noise, sun + sky + a soft view-dependent sheen
    vec3 N = normalize(vec3((b1 - b2)*0.9*det + band*0.12*(1.0-uArt)*inF, (b2 - b3)*0.9*det, 1.0));
    float nl = max(dot(N, uSun), 0.0);
    vec3 H = normalize(uSun + V); float sp = pow(max(dot(N, H), 0.0), 18.0) * uSpec * (0.4 + 0.6*blade) * (1.0 - pa*0.4);
    vec3 col = (alb * (uSunC*nl + mix(uGnd, uSky, 0.5 + 0.5*N.z)) + uSunC*sp*0.06) * uExp;
    gl_FragColor = vec4(col, 1.0);
    #include <encodings_fragment>
  }`,
  // ---------------- props ----------------
  std(c, r, m, e) { return new THREE.MeshStandardMaterial({ color: this.lin(c), roughness: r == null ? 0.6 : r, metalness: m || 0, emissive: e ? this.lin(e) : 0x000000, emissiveIntensity: e ? 0.25 : 0 }); },
  mesh(g, geo, mat, x, y, z, cast) { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = cast !== false; o.receiveShadow = true; g.add(o); return o; },
  // a z-up cylinder (game coords): CylinderGeometry is y-up → rotate to z
  zcyl(r0, r1, h, seg) { const g = new THREE.CylinderGeometry(r0, r1, h, seg || 16); g.rotateX(Math.PI / 2); g.translate(0, 0, h / 2); return g; },
  buildProps(M, V) {
    const P = this.prp, HW = PHY.HALFW, home = M ? M.homeCol : '#4f2683', home2 = M ? M.homeCol2 : '#c5a253', away = M ? (M.awayCol || '#1d3c8f') : '#1d3c8f';
    // ---- pylons: 4 in × 4 in × 18 in, soft foam, at the four corners of each end zone (inner edge on the lines)
    const pyG = new THREE.BoxGeometry(0.111, 0.111, 0.5, 1, 1, 3); pyG.translate(0, 0, 0.25);
    { const pos = pyG.attributes.position; for (let i = 0; i < pos.count; i++) { const z = pos.getZ(i); if (z > 0.49) { pos.setX(i, pos.getX(i) * 0.92); pos.setY(i, pos.getY(i) * 0.92); } } pyG.computeVertexNormals(); }
    const pyM = this.std('#ff5a14', 0.62, 0, '#ff3a00'), bandM = this.std('#ffffff', 0.5);
    this.pylons = [];
    for (const x of [-10, 0, 100, 110]) for (const s of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(x + (x < 50 ? -0.056 : 0.056), s * (HW + 0.056), 0);   // just outside the lines: inner edges on the goal line / end line and the sideline
      this.mesh(g, pyG, pyM, 0, 0, 0); const band = this.mesh(g, new THREE.BoxGeometry(0.114, 0.114, 0.035), bandM, 0, 0, 0.42, false);
      g.userData = { tilt: 0, tv: 0, ax: 0, ay: 0 }; P.add(g); this.pylons.push(g);
    }
    // ---- goalposts: padded gooseneck 2 yd behind the end line, crossbar at PHY.BAR, uprights PHY.POST_HALF out, 10 yd tall
    const yel = this.std('#f2cc00', 0.38, 0.35), pad = this.std(home, 0.85), B = PHY.BAR, ph = PHY.POST_HALF;
    this.ribbons = [];
    for (const gx of [-10, 110]) {
      const out = gx < 50 ? -1 : 1, bx = gx + out * 2, g = new THREE.Group(); P.add(g);
      this.mesh(g, this.zcyl(0.12, 0.12, B + 0.2, 20), yel, bx, 0, 0);
      this.mesh(g, this.zcyl(0.3, 0.3, 2.1, 24), pad, bx, 0, 0);
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(bx, 0, B + 0.15), new THREE.Vector3(bx, 0, B + 0.75), new THREE.Vector3(bx - out * 0.9, 0, B + 0.95), new THREE.Vector3(gx + out * 0.35, 0, B + 0.45), new THREE.Vector3(gx, 0, B)]);
      const tube = this.mesh(g, new THREE.TubeGeometry(curve, 28, 0.11, 12, false), yel, 0, 0, 0);
      const bar = new THREE.CylinderGeometry(0.075, 0.075, ph * 2, 16); this.mesh(g, bar, yel, gx, 0, B);   // CylinderGeometry is y-up = game y: the crossbar runs across the field
      for (const s of [-1, 1]) {
        this.mesh(g, this.zcyl(0.06, 0.055, 10, 14), yel, gx, s * ph, B);
        const rb = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 1.1, 1, 6), new THREE.MeshStandardMaterial({ color: this.lin('#e8492b'), side: THREE.DoubleSide, roughness: 0.8 }));
        rb.geometry.translate(0, -0.55, 0); rb.position.set(gx, s * ph, B + 9.95); rb.rotation.x = Math.PI / 2; g.add(rb); this.ribbons.push(rb);
      }
    }
    // ---- chain gang: two 8-ft rods with paddles, the 10-yard chain between them, and the down box
    if (!V.indoor) {
      const rodM = this.std('#1a1a1a', 0.45, 0.5), padM = this.std('#ff5a14', 0.55, 0, '#ff3a00');
      const mkRod = (box) => { const g = new THREE.Group(); this.mesh(g, this.zcyl(0.022, 0.022, 2.6, 8), rodM, 0, 0, 0);
        if (box) { const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128; const T = new THREE.CanvasTexture(cv); T.encoding = THREE.sRGBEncoding; g.userData.cv = cv; g.userData.T = T;
          const m = new THREE.MeshStandardMaterial({ map: T, roughness: 0.6, emissive: this.lin('#ff5a14'), emissiveIntensity: 0.12 }); this.mesh(g, new THREE.BoxGeometry(0.5, 0.06, 0.5), m, 0, 0, 2.75); }   // the card faces the field
        else this.mesh(g, new THREE.BoxGeometry(0.34, 0.05, 0.62), padM, 0.17, 0, 2.3);   // the paddle faces the field
        P.add(g); return g; };
      this.chain = { los: mkRod(false), fd: mkRod(false), box: mkRod(true), down: null };
      const cm = this.chainMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.std('#555b60', 0.4, 0.7)); cm.castShadow = true; P.add(cm);
    } else this.chain = null;
    // ---- team areas: benches (seat + back + legs) between the 30s, coolers on tables, equipment cases
    const benchM = (c) => this.std(c, 0.7, 0.05), legM = this.std('#8c9096', 0.35, 0.8);
    const sides = V.indoor ? [[-1, home]] : [[-1, home], [1, away]];
    for (const [s, c] of sides) {
      const y = s * (HW + 6.7), seat = benchM(c), back = benchM(this.shade(c, -25));
      for (let x = 32; x < 68; x += 4.6) {
        this.mesh(P, new THREE.BoxGeometry(4.2, 0.45, 0.06), seat, x, y, 0.5);
        this.mesh(P, new THREE.BoxGeometry(4.2, 0.06, 0.45), back, x, y + s * 0.24, 0.78);
        for (const lx of [-1.8, 0, 1.8]) this.mesh(P, new THREE.BoxGeometry(0.06, 0.38, 0.47), legM, x + lx, y, 0.235);
      }
      for (const x of V.indoor ? [40, 60] : [30.5, 69.5]) {   // a table with two coolers and a cup stack at each end
        this.mesh(P, new THREE.BoxGeometry(1.4, 0.6, 0.05), this.std('#d8d8d8', 0.5), x, y - s * 0.4, 0.8);
        for (const lx of [-0.62, 0.62]) for (const ly of [-0.25, 0.25]) this.mesh(P, new THREE.BoxGeometry(0.04, 0.04, 0.8), legM, x + lx, y - s * 0.4 + ly, 0.4);
        for (const cx of [-0.35, 0.35]) { this.mesh(P, this.zcyl(0.2, 0.2, 0.5, 20), this.std('#ff7a1a', 0.45), x + cx, y - s * 0.4, 0.825); this.mesh(P, this.zcyl(0.205, 0.205, 0.07, 20), this.std('#f4f4f4', 0.4), x + cx, y - s * 0.4, 1.32); }
      }
      for (const x of [27, 72.5, 74]) this.mesh(P, new THREE.BoxGeometry(1.0, 0.55, 0.45), this.std('#16171a', 0.5, 0.25), x, y + s * 0.2, 0.225);   // equipment trunks
    }
  },
  shade(hex, pct) { const c = new THREE.Color(hex || '#444'); const f = 1 + pct / 100; c.r = Math.min(1, c.r * f); c.g = Math.min(1, c.g * f); c.b = Math.min(1, c.b * f); return '#' + c.getHexString(); },
  downCard(n) {
    const C = this.chain; if (!C || C.down === n) return; C.down = n; const cv = C.box.userData.cv, g = cv.getContext('2d');
    g.fillStyle = '#ff5a14'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#111'; g.font = '900 104px Oswald, Impact, Arial Black, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.save(); g.translate(64, 68); g.scale(-1, 1); g.fillText(String(n || 1), 0, 0); g.restore(); C.box.userData.T.needsUpdate = true;
  },
  // ---------------- per frame ----------------
  light(M) {
    const W = (M && M.weather) || {}, V = (M && M.venue) || {}, roofed = V.indoor || (RN._sty && RN._sty(M).closed);
    const key = roofed ? 'dome' : W.night ? 'night' : (!W.type || W.type === 'clear') ? 'day' : 'flat'; if (this.lk === key) return; this.lk = key; this.shDirty = true;
    const L = {   // sun dir (game coords), sun colour/intensity, sky, ground bounce, exposure, prop-shadow opacity, grass spec
      day:   [[-0.42, 0.34, 0.84], [1.0, 0.95, 0.86], 0.78, [0.3, 0.36, 0.42], [0.1, 0.12, 0.08], 1.0, 0.32, 0.35],
      night: [[0.15, -0.2, 0.97], [0.95, 0.97, 1.0], 0.66, [0.2, 0.23, 0.3], [0.07, 0.08, 0.06], 1.0, 0.22, 0.55],
      flat:  [[-0.3, 0.2, 0.93], [0.9, 0.92, 0.95], 0.48, [0.44, 0.47, 0.5], [0.14, 0.16, 0.11], 1.0, 0.14, 0.18],
      dome:  [[0.05, 0.1, 0.99], [1.0, 0.95, 0.88], 0.55, [0.42, 0.41, 0.38], [0.14, 0.14, 0.1], 1.0, 0.18, 0.3],
    }[key];
    const u = this.gmat.uniforms; u.uSun.value.set(...L[0]).normalize(); u.uSunC.value.setRGB(L[1][0] * L[2], L[1][1] * L[2], L[1][2] * L[2]); u.uSky.value.setRGB(...L[3]); u.uGnd.value.setRGB(...L[4]); u.uSpec.value = L[7];
    this.catcher.material.opacity = L[6]; this.gmat.uniforms.uExp.value = L[5];
    const d = u.uSun.value; this.sun.position.set(50 + d.x * 90, d.z * 90, d.y * 90); this.sun.target.position.set(50, 0, 0); this.sun.target.updateMatrixWorld();   // three coords (x, z, y)
    this.sun.color.setRGB(...L[1]); this.sun.intensity = 1.25 * L[2] + 0.35; this.hemi.color.setRGB(...L[3]); this.hemi.groundColor.setRGB(...L[4]); this.hemi.intensity = 0.9;
  },
  ground(S, M) {
    try {
      this.init(); this.build(M); this.light(M); this.size(); this.camera();
      const u = this.gmat.uniforms, c = RN.cam; u.uCam.value.set(c.x, c.y, c.h); u.uLos.value = S && S.kind === 'scrimmage' ? S.los : 200;
      this.wear(S, RN.lastDt || 0.016);
      this.gnd.visible = true; this.prp.visible = false; this.R.shadowMap.enabled = false;
      this.R.render(this.scene, this.cam);
      RN.g.drawImage(this.R.domElement, 0, 0, RN.W, RN.H);
      this.frames = (this.frames || 0) + 1; return true;
    } catch (e) { this.fault(e); return false; }
  },
  props(S, M) {
    try {
      if (!this.R || !this.gmat) return false;
      const dt = RN.lastDt || 0.016, t = RN.t || 0;
      // pylons: a man running through leans them over; they spring back
      for (const g of this.pylons) { const ud = g.userData; let hit = null;
        for (const p of S.P) { const dx = p.x - g.position.x, dy = p.y - g.position.y; if (dx * dx + dy * dy < 0.5) { hit = p; break; } }
        if (hit && Math.abs(ud.tilt) < 0.3) { const v = Math.hypot(hit.vx || 0, hit.vy || 0); if (v > 1.5) { ud.tv += v * 0.9; ud.ax = (hit.vx || 0) / v; ud.ay = (hit.vy || 0) / v; } }
        ud.tv += (-ud.tilt * 60 - ud.tv * 7) * dt; ud.tilt = U.clamp(ud.tilt + ud.tv * dt, -0.9, 0.9);
        if (Math.abs(ud.tilt) > 1e-4 || Math.abs(ud.tv) > 1e-3) this.shDirty = true; else if (ud.tilt) { ud.tilt = 0; ud.tv = 0; this.shDirty = true; }
        g.rotation.set(-ud.ay * ud.tilt, ud.ax * ud.tilt, 0); }
      for (let i = 0; i < this.ribbons.length; i++) { const r = this.ribbons[i], w = (S.wind ? Math.hypot(S.wind.x || 0, S.wind.y || 0) : 0); r.rotation.y = Math.sin(t * (3 + w * 0.3) + i) * (0.25 + w * 0.05); r.rotation.z = (S.wind && S.wind.x ? Math.sign(S.wind.x) : 1) * (0.4 + Math.min(1, w * 0.08)); }
      // chain gang: follow the crew (2D agents), sag the chain between the rods, flip the down card
      if (this.chain && RN.agents) {
        const ag = {}; for (const a of RN.agents) if (a.kind === 'chain') ag[a.role] = a;
        const on = S.kind === 'scrimmage' && ag.los && ag.fd;
        for (const r of ['los', 'fd', 'box']) { const o = this.chain[r], a = ag[r], vis = !!(on && a); if (o.visible !== vis) { o.visible = vis; this.shDirty = true; } if (a && (Math.abs(o.position.x - a.x - 0.25) > 0.004 || Math.abs(o.position.y - a.y - 0.05) > 0.004)) { o.position.set(a.x + 0.25, a.y + 0.05, 0); this.shDirty = true; } }
        if (on) {
          // v52: the chain's tube is rebuilt only when the rods have moved (it was a new TubeGeometry + GPU upload every frame)
          const a0 = this.chain.los.position, a1 = this.chain.fd.position, ck = Math.round(a0.x * 100) + ',' + Math.round(a0.y * 100) + ',' + Math.round(a1.x * 100) + ',' + Math.round(a1.y * 100);
          if (this.chainK !== ck) {
            this.chainK = ck; this.chainBuilds = (this.chainBuilds || 0) + 1; const pts = [];
            for (let i = 0; i <= 24; i++) { const k = i / 24; pts.push(new THREE.Vector3(U.lerp(a0.x, a1.x, k), U.lerp(a0.y, a1.y, k) - 0.02, 0.35 - Math.sin(Math.PI * k) * 0.22)); }
            const cg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.014, 5, false); if (this.chainMesh.geometry) this.chainMesh.geometry.dispose(); this.chainMesh.geometry = cg; this.shDirty = true;
          }
          if (!this.chainMesh.visible) { this.chainMesh.visible = true; this.shDirty = true; }
          const dn = S.setup && S.setup.down || 1; if (this.chain.down !== dn) { this.downCard(dn); this.shDirty = true; }
        } else if (this.chainMesh.visible) { this.chainMesh.visible = false; this.shDirty = true; }
      }
      const sh = this.tier() >= 2 && (typeof GFX === 'undefined' || GFX.shadowOverride() !== 'off');
      if (this.shOn !== sh) { this.shOn = sh; this.shDirty = true; this.catcher.visible = sh; for (const o of this.prp.children) if (o !== this.catcher) o.traverse((q) => { if (q.isMesh) q.castShadow = sh; }); }
      // v52: the props' shadow map is static between changes (the sun and its shadow box never move): it is re-rendered
      // when a prop moves (chain gang, a pylon knocked over, the down box) and at ~20 Hz (never more than every 3rd
      // frame) for the fluttering goalpost ribbons — instead of a 2048² soft-shadow pass every frame
      const SM = this.R.shadowMap; SM.enabled = sh; SM.autoUpdate = false;
      const now = performance.now(); this.shF = (this.shF || 0) + 1; if (sh && (this.shDirty || (now - (this.shT || 0) > 50 && this.shF >= 3))) { SM.needsUpdate = true; this.shT = now; this.shF = 0; this.shDirty = false; this.shPasses = (this.shPasses || 0) + 1; }
      this.gnd.visible = false; this.prp.visible = true;
      this.R.render(this.scene, this.cam);
      RN.g.drawImage(this.R.domElement, 0, 0, RN.W, RN.H);
      return true;
    } catch (e) { this.fault(e); return false; }
  },
};
