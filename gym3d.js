'use strict';
// =====================================================================
//  GYM3D (v45) — the weight-room drills performed by YOUR 3D player inside a football strength facility:
//  rubber floor with a turf sprint lane, power racks, plates, dumbbells, mirrors, overhead light panels.
//  Each exercise has its own procedural animation built on the player's real skeleton (two-bone IK on arms and
//  legs, framed pelvis / spine / chest / head) and its own equipment that moves with the rep:
//    bench (lies on the bench, grips and presses the bar)        squat (bar on the back, hips back, knees out)
//    deadlift (hinge, pull, lockout, bar tilts with the balance) clean (pull, triple extension, front-rack catch)
//    tire flip (crouch, drive, push the tire over)               sled (45° lean, driving legs, sled slides 20 yd)
//    farmer's carry (walks the handles 30 yd, leans with drift)  box jumps (dip, jump, land, step down)
//    battle ropes (half squat, alternating arm waves, ropes ripple)
//  The drill's input, scoring and rewards are the unchanged ARCADE logic; this only reads its state (st).
//  One cached facility is reused between sessions; per-drill props and the player rig are freed on exit.
// =====================================================================
const GYM3D = {
  KINDS: { bench: 1, squat: 1, deadlift: 1, clean: 1, tire: 1, sled: 1, carry: 1, boxjump: 1, ropes: 1 },
  ok(def) { return !!(def && this.KINDS[def.anim] && typeof THREE !== 'undefined' && typeof P3D !== 'undefined' && P3D.supported() && !PM.failed && CAREER.C); },
  // ---------------- materials (cached) ----------------
  M: null,
  mats() {
    if (this.M) return this.M;
    const S = (c, r = 0.6, m = 0, x = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: new THREE.Color(c), roughness: r, metalness: m }, x));
    const tex = (w, h, draw, rx, ry) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx || 1, ry || 1); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t; };
    const rubber = tex(256, 256, (g, W, H) => { g.fillStyle = '#26282c'; g.fillRect(0, 0, W, H); for (let i = 0; i < 2600; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.08)'; g.fillRect(Math.random() * W, Math.random() * H, 1.5, 1.5); } g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 2; g.strokeRect(1, 1, W - 2, H - 2); }, 30, 12);
    const turf = tex(512, 128, (g, W, H) => { g.fillStyle = '#2f7d34'; g.fillRect(0, 0, W, H); for (let i = 0; i < 4000; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(120,200,110,.12)' : 'rgba(0,40,0,.14)'; g.fillRect(Math.random() * W, Math.random() * H, 1, 2); } g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, W, 5); g.fillRect(0, H - 5, W, 5); g.fillRect(W - 4, 0, 4, H); }, 8, 1);
    const wall = tex(256, 256, (g, W, H) => { g.fillStyle = '#aeb5be'; g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(0,0,0,.06)'; for (let y = 0; y < H; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } }, 12, 2);
    this.M = { S, tex, rubber: S('#ffffff', 0.92, 0, { map: rubber }), turf: S('#ffffff', 0.95, 0, { map: turf }), wall: S('#ffffff', 0.85, 0, { map: wall }),
      steel: S('#c7ccd3', 0.32, 0.85), dark: S('#1d1f23', 0.6, 0.3), frame: S('#e8eaee', 0.35, 0.6), black: S('#121316', 0.7, 0.1), pad: S('#17181b', 0.75, 0),
      blue: S('#1f63d6', 0.45, 0.05), green: S('#2bb34a', 0.45, 0.05), red: S('#d0342c', 0.45, 0.05), yellow: S('#f2c230', 0.45, 0.05), gray: S('#5b6068', 0.5, 0.2), wood: S('#b98a52', 0.7, 0),
      rope: S('#2a2c30', 0.9, 0), tire: S('#18191b', 0.95, 0), bumper: S('#141517', 0.6, 0.04), upright: S('#1e1f22', 0.58, 0.32), mirror: new THREE.MeshStandardMaterial({ color: new THREE.Color('#aab6c4'), roughness: 0.04, metalness: 1 }),
      light: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.6, 1.55) }), window: new THREE.MeshBasicMaterial({ color: new THREE.Color('#bfe0ff') }), ball: S('#2a2b2e', 0.7, 0) };
    return this.M;
  },
  // ---------------- small mesh helpers (world group: game yards, z up) ----------------
  box(g, mat, w, d, h, x, y, z, cast = true) { const m = new THREE.Mesh(this._bx || (this._bx = new THREE.BoxGeometry(1, 1, 1)), mat); m.scale.set(w, d, h); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; g.add(m); return m; },
  cyl(g, mat, r, len, x, y, z, axis = 'y', seg = 18) { const geo = this._cy || (this._cy = new THREE.CylinderGeometry(1, 1, 1, seg)); const m = new THREE.Mesh(geo, mat); m.scale.set(r, len, r); m.position.set(x, y, z); if (axis === 'x') m.rotation.z = Math.PI / 2; if (axis === 'z') m.rotation.x = Math.PI / 2; m.castShadow = true; m.receiveShadow = true; g.add(m); return m; },
  // a loaded barbell along local y: black bumper plates with a coloured hub ring (real competition / team bumpers)
  barbell(mat, plates) {
    const g = new THREE.Group(), M = this.mats();
    this.cyl(g, M.steel, 0.016, 2.25, 0, 0, 0, 'y'); for (const s of [1, -1]) { this.cyl(g, M.steel, 0.03, 0.04, 0, s * 0.73, 0, 'y'); this.cyl(g, M.steel, 0.026, 0.42, 0, s * 0.95, 0, 'y'); }
    (plates || [[M.bumper, 0.245, 0.06], [M.bumper, 0.245, 0.05]]).forEach((p, i, a) => { const off = 0.78 + a.slice(0, i).reduce((s2, q) => s2 + q[2] + 0.004, 0) + p[2] / 2;
      for (const s of [1, -1]) { this.cyl(g, p[0], p[1], p[2], 0, s * off, 0, 'y', 32); this.cyl(g, this.hubMat || M.steel, p[1] * 0.42, p[2] + 0.003, 0, s * off, 0, 'y', 24); this.cyl(g, M.steel, p[1] * 0.2, p[2] + 0.006, 0, s * off, 0, 'y', 16); } });
    return g;
  },
  // power rack in the facility's style: charcoal uprights with hole rows, team-colour crossmembers and feet, storage horns
  // with bumper plates, J-hooks, and (high school) a header sign with the mascot name
  rack(g, x, y, M, withBar, noPins, face = 1) {
    const w = 1.3, d = 1.15, h = this.lv === 'hs' ? 2.45 : 2.6, A = this.acc;
    for (const sx of [-d / 2, d / 2]) for (const sy of [-w / 2, w / 2]) this.box(g, M.upright, 0.08, 0.08, h, x + sx, y + sy, h / 2);
    for (const sy of [-w / 2, w / 2]) { this.box(g, A, d + 0.12, 0.09, 0.07, x, y + sy, 0.035); this.box(g, M.upright, d, 0.08, 0.08, x, y + sy, h - 0.04); }
    for (const sx of [-d / 2, d / 2]) this.box(g, A, 0.09, w + 0.08, 0.1, x + sx, y, h - 0.05);
    for (const sy of [-w / 2, w / 2]) this.box(g, M.steel, 0.12, 0.05, 0.05, x + face * (d / 2 + 0.06), y + sy, 1.45);   // J-hooks
    if (!noPins) for (const sy of [-w / 2 - 0.16, w / 2 + 0.16]) { this.cyl(g, M.steel, 0.025, 0.28, x - face * d / 2, y + sy, 0.55, 'y', 10); for (let i = 0; i < 3; i++) this.cyl(g, M.bumper, i ? 0.2 : 0.245, 0.06, x - face * d / 2, y + sy + Math.sign(sy) * (0.03 + i * 0.065), 0.55 + (i ? -0.045 : 0), 'y', 28); }
    if (this.lv === 'hs' && this.signMat) { const sgn = this.box(g, this.signMat, 0.04, w + 0.05, 0.42, x + face * (d / 2 + 0.01), y, h + 0.22, false); void sgn; }
    if (this.lv !== 'hs') { const m = new THREE.Mesh(this._sp || (this._sp = new THREE.SphereGeometry(1, 20, 14)), M.ball); m.scale.setScalar(0.3); m.position.set(x, y, h + 0.3); m.castShadow = true; g.add(m); }
    // lifting platform in front of the rack (inlaid logo)
    const pl = new THREE.Mesh(this._pg || (this._pg = new THREE.PlaneGeometry(1, 1)), this.platMat); pl.scale.set(2.3, 2.3, 1); pl.position.set(x + face * 1.7, y, 0.006); pl.rotation.z = face > 0 ? Math.PI / 2 : -Math.PI / 2; pl.receiveShadow = true; g.add(pl);
    if (withBar) { const b = this.barbell(M); b.position.set(x + face * (d / 2 + 0.06), y, 1.5); g.add(b); }
  },
  bench(g, x, y, rot, M) { const k = new THREE.Group(); this.box(k, M.pad, 1.15, 0.3, 0.08, 0, 0, 0.47); this.box(k, M.upright, 1.0, 0.08, 0.06, 0, 0, 0.3); for (const sx of [-0.45, 0.45]) this.box(k, M.upright, 0.06, 0.5, 0.06, sx, 0, 0.03); this.box(k, M.upright, 0.06, 0.06, 0.42, 0.45, 0, 0.24); this.box(k, M.upright, 0.06, 0.06, 0.42, -0.45, 0, 0.24); k.position.set(x, y, 0); k.rotation.z = rot || 0; g.add(k); },
  dumbbells(g, x, y, len, M) {   // two-tier dumbbell rack with hex dumbbells
    this.box(g, M.upright, len, 0.7, 0.06, x, y, 0.5); this.box(g, M.upright, len, 0.5, 0.06, x, y - 0.05, 0.8);
    for (const sx of [-len / 2 + 0.05, len / 2 - 0.05]) this.box(g, M.upright, 0.06, 0.7, 0.85, x + sx, y, 0.42);
    for (let i = 0; i < Math.floor(len / 0.32); i++) for (const [zz, yy] of [[0.6, 0.15], [0.9, 0.1]]) { const db = new THREE.Group(), r = 0.06 + (i % 5) * 0.01; this.cyl(db, M.steel, 0.018, 0.22, 0, 0, 0, 'x', 8); for (const e of [-0.13, 0.13]) this.cyl(db, M.bumper, r, 0.08, e, 0, 0, 'x', 6); db.position.set(x - len / 2 + 0.2 + i * 0.32, y + yy - 0.1, zz); g.add(db); }
  },
  // the 3D world is mirrored (game y -> three z), so lettering is drawn flipped to read correctly on screen
  canvasMat(w, h, draw, opts = {}) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c0 = cv.getContext('2d'); if (opts.mirror !== false) { c0.translate(w, 0); c0.scale(-1, 1); } draw(c0, w, h); const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; if (opts.rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(opts.rep[0], opts.rep[1]); } return new THREE.MeshStandardMaterial(Object.assign({ map: t, roughness: opts.r == null ? 0.85 : opts.r, metalness: 0 }, opts.extra || {})); },
  // ---------------- the facility (built once per team + level, cached) ----------------
  // HS: drop ceiling with fluorescent panels, painted block walls, dark speckled rubber, racks with mascot header signs.
  // College: long hall, arched trusses lit in the team colour, black turf runway with the school name, glass offices above.
  // NFL: bright performance center, green turf strip with yard lines, logo platforms, mezzanine cardio deck behind a rail.
  facility(T, lv) {
    lv = lv || 'college'; const key = T.c1 + T.c2 + (T.abbr || '') + lv; this.lv = lv;
    if (this.F && this.F.key === key) return this.F.g;
    if (this.F) this.disposeGroup(this.F.g);
    const M = this.mats(), g = new THREE.Group(), P = Math, name = String(T.short || T.name || 'TEAM').replace(/ (High School|HS|University)$/i, ''), abbr = String(T.abbr || name.slice(0, 3)).toUpperCase().replace(/_N$/, '');
    const mascot = String(T.name || '').split(' ').pop().toUpperCase() || abbr; g.name = 'gym';
    const L = lv === 'hs' ? { x0: -12, x1: 32, w: 8.5, H: 3.3 } : lv === 'nfl' ? { x0: -16, x1: 44, w: 12, H: 8 } : { x0: -18, x1: 46, w: 11, H: 9.5 };
    const cx = (L.x0 + L.x1) / 2, len = L.x1 - L.x0;
    this.acc = new THREE.MeshStandardMaterial({ color: new THREE.Color(lv === 'hs' ? T.c2 : T.c1), roughness: 0.45, metalness: 0.35 });
    this.hubMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(lv === 'nfl' ? T.c1 : lv === 'college' ? T.c1 : '#2a2a2a'), roughness: 0.5, metalness: 0.2 });
    const flecks = (base, lite, dark, n) => (g2, W, H) => { g2.fillStyle = base; g2.fillRect(0, 0, W, H); for (let i = 0; i < n; i++) { g2.fillStyle = Math.random() < 0.55 ? lite : dark; const r = Math.random() * 1.6 + 0.4; g2.fillRect(Math.random() * W, Math.random() * H, r, r); } g2.strokeStyle = 'rgba(0,0,0,.25)'; g2.lineWidth = 2; g2.strokeRect(0, 0, W, H); };
    const floorM = this.canvasMat(256, 256, flecks(lv === 'hs' ? '#55585d' : lv === 'nfl' ? '#7e8186' : '#74777c', 'rgba(230,230,230,.5)', 'rgba(20,20,20,.5)', 5000), { rep: [len / 1.1, L.w * 2 / 1.1], r: 0.95 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(len, L.w * 2), floorM); floor.position.set(cx, 0, 0); floor.receiveShadow = true; g.add(floor);
    // platforms: logo inlay in the team colours
    this.platMat = this.canvasMat(512, 512, (c, W, H) => { c.fillStyle = lv === 'hs' ? '#2b2b2d' : '#1c1d20'; c.fillRect(0, 0, W, H); c.fillStyle = lv === 'hs' ? T.c2 : T.c1; c.globalAlpha = 0.9; c.fillRect(0, H * 0.22, W * 0.2, H * 0.56); c.fillRect(W * 0.8, H * 0.22, W * 0.2, H * 0.56); c.globalAlpha = 1;
      c.font = '900 120px Oswald, Impact, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 10; c.strokeStyle = lv === 'hs' ? T.c1 : '#fff'; c.strokeText(abbr.slice(0, 4), W / 2, H / 2); c.fillStyle = lv === 'hs' ? T.c2 : T.c1; c.fillText(abbr.slice(0, 4), W / 2, H / 2); }, { r: 0.8 });
    this.signMat = lv === 'hs' ? this.canvasMat(512, 128, (c, W, H) => { c.fillStyle = T.c2; c.fillRect(0, 0, W, H); c.strokeStyle = '#1b1b1b'; c.lineWidth = 10; c.strokeRect(5, 5, W - 10, H - 10); c.font = '900 92px Oswald, Impact, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#1b1b1b'; c.fillText(mascot.slice(0, 10), W / 2, H / 2 + 4); }, { r: 0.6 }) : null;
    // the central runway (lane drills): black turf + school name (college), green turf + yard lines (NFL), taped rubber lane (HS)
    const runM = this.canvasMat(1024, 128, (c, W, H) => {
      c.fillStyle = lv === 'nfl' ? '#2f7a36' : lv === 'hs' ? '#3e4044' : '#1f2023'; c.fillRect(0, 0, W, H);
      for (let i = 0; i < 9000; i++) { c.fillStyle = lv === 'nfl' ? (Math.random() < 0.5 ? 'rgba(130,210,120,.15)' : 'rgba(0,40,0,.18)') : (Math.random() < 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.18)'); c.fillRect(Math.random() * W, Math.random() * H, 1, 2); }
      c.fillStyle = lv === 'hs' ? T.c2 : '#f2f2f2'; c.fillRect(0, 0, W, 5); c.fillRect(0, H - 5, W, 5); for (let k = 1; k < 10; k++) c.fillRect(k * W / 10, lv === 'nfl' ? 0 : H * 0.42, 4, lv === 'nfl' ? H : H * 0.16);
      if (lv !== 'hs') { c.save(); c.translate(W * 0.5, H / 2); c.font = '900 84px Oswald, Impact, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 8; c.strokeStyle = lv === 'nfl' ? '#fff' : T.c2 === '#ffffff' ? '#000' : '#fff'; const word = (lv === 'nfl' ? mascot : name.toUpperCase()).slice(0, 14); c.strokeText(word, 0, 4); c.fillStyle = T.c1; c.fillText(word, 0, 4); c.restore(); }
    }, { r: 0.95 });
    const runW = lv === 'hs' ? 2.6 : 3.4, run = new THREE.Mesh(new THREE.PlaneGeometry(len - 6, runW), runM); run.position.set(cx, 0, 0.005); run.receiveShadow = true; g.add(run);
    // walls
    const wallM = lv === 'hs' ? this.canvasMat(256, 256, (c, W, H) => { c.fillStyle = '#e4dccb'; c.fillRect(0, 0, W, H); c.strokeStyle = 'rgba(120,110,90,.35)'; c.lineWidth = 2; for (let y = 0; y < H; y += 32) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); for (let x = (y / 32) % 2 ? 0 : 32; x < W; x += 64) { c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 32); c.stroke(); } } }, { rep: [len / 2, 2] })
      : new THREE.MeshStandardMaterial({ color: new THREE.Color(lv === 'nfl' ? '#d9dbde' : '#3b3e44'), roughness: 0.8 });
    this.box(g, wallM, len, 0.2, L.H, cx, L.w + 0.1, L.H / 2, false); this.box(g, wallM, len, 0.2, L.H, cx, -L.w - 0.1, L.H / 2, false);
    this.box(g, wallM, 0.2, L.w * 2, L.H, L.x0, 0, L.H / 2, false); this.box(g, wallM, 0.2, L.w * 2, L.H, L.x1, 0, L.H / 2, false);
    const stripe = new THREE.MeshStandardMaterial({ color: new THREE.Color(T.c1), roughness: 0.6 }), stripe2 = new THREE.MeshStandardMaterial({ color: new THREE.Color(T.c2), roughness: 0.6 });
    const glass = new THREE.MeshStandardMaterial({ color: new THREE.Color('#9fc4d8'), roughness: 0.05, metalness: 0.9, envMapIntensity: 1.2 }), outside = new THREE.MeshBasicMaterial({ color: new THREE.Color(lv === 'college' ? '#b9d9ee' : '#cfe6f5') });
    if (lv === 'hs') {
      this.box(g, stripe, len, 0.02, 0.45, cx, L.w - 0.02, 1.0, false); this.box(g, stripe2, len, 0.02, 0.08, cx, L.w - 0.03, 1.27, false);
      for (let x = L.x0 + 3; x < L.x1 - 2; x += 5) this.box(g, outside, 2.6, 0.02, 1.2, x, -L.w + 0.02, 1.7, false);   // windows to the outside
      this.box(g, new THREE.MeshStandardMaterial({ color: new THREE.Color('#6b4a2e'), roughness: 0.6 }), 0.05, 2.0, 2.2, L.x1 - 0.12, 4, 1.1, false);   // double doors
      // drop ceiling: tile grid + fluorescent panels
      const ceil = this.canvasMat(128, 128, (c, W, H) => { c.fillStyle = '#ecebe6'; c.fillRect(0, 0, W, H); for (let i = 0; i < 900; i++) { c.fillStyle = 'rgba(0,0,0,.06)'; c.fillRect(Math.random() * W, Math.random() * H, 1, 1); } c.strokeStyle = '#bdbab2'; c.lineWidth = 4; c.strokeRect(0, 0, W, H); }, { rep: [len / 0.66, L.w * 2 / 0.66] });
      const cm = new THREE.Mesh(new THREE.PlaneGeometry(len, L.w * 2), ceil); cm.position.set(cx, 0, L.H); cm.rotation.x = Math.PI; g.add(cm);
      for (let x = L.x0 + 2; x < L.x1 - 1; x += 3.3) for (let y = -L.w + 2; y < L.w - 1; y += 3.2) this.box(g, M.light, 1.25, 0.6, 0.03, x, y, L.H - 0.02, false);
    } else if (lv === 'college') {
      for (let x = L.x0 + 4; x < L.x1 - 2; x += 6) { this.box(g, glass, 4.6, 0.04, 2.2, x, L.w - 0.05, 4.4, false); this.box(g, glass, 4.6, 0.04, 2.6, x, -L.w + 0.05, 4.6, false); this.box(g, outside, 4.6, 0.02, 1.8, x, -L.w + 0.04, 1.6, false); this.box(g, outside, 4.6, 0.02, 1.8, x, L.w - 0.04, 1.6, false); }
      this.box(g, stripe, len, 0.04, 0.12, cx, L.w - 0.06, 3.2, false); this.box(g, stripe, len, 0.04, 0.12, cx, -L.w + 0.06, 3.2, false);
      const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(T.c1).multiplyScalar(1.4) });
      for (let x = L.x0 + 1; x < L.x1; x += 5) { for (let a = 0; a <= 12; a++) { const t1 = a / 12, t2 = (a + 1) / 12, y1 = -L.w + 2 * L.w * t1, y2 = -L.w + 2 * L.w * t2, z1 = L.H - 2.2 + Math.sin(t1 * P.PI) * 2.2, z2 = L.H - 2.2 + Math.sin(t2 * P.PI) * 2.2; const seg = this.box(g, M.frame, 0.25, Math.hypot(y2 - y1, z2 - z1), 0.35, x, (y1 + y2) / 2, (z1 + z2) / 2, false); seg.rotation.x = Math.atan2(z2 - z1, y2 - y1); const gl = this.box(g, glow, 0.08, Math.hypot(y2 - y1, z2 - z1), 0.05, x, (y1 + y2) / 2, (z1 + z2) / 2 - 0.2, false); gl.rotation.x = seg.rotation.x; }
        for (const y of [-6, -2, 2, 6]) this.box(g, M.light, 0.5, 0.5, 0.06, x + 2.5, y, L.H - 2.2 + Math.sin((y + L.w) / (2 * L.w) * P.PI) * 2.2 - 0.3, false); }
      const roof = new THREE.MeshStandardMaterial({ color: new THREE.Color('#2a2c31'), roughness: 0.9, side: THREE.DoubleSide }); this.box(g, roof, len, L.w * 2, 0.2, cx, 0, L.H + 0.2, false);
      const banner = this.canvasMat(256, 512, (c, W, H) => { c.fillStyle = T.c1; c.fillRect(0, 0, W, H); c.fillStyle = T.c2; c.font = '900 110px Oswald, Impact'; c.textAlign = 'center'; c.fillText(abbr.slice(0, 4), W / 2, H / 2 + 40); }, { r: 0.7 });
      this.box(g, banner, 0.05, 1.6, 3.0, L.x1 - 0.2, 0, 4.2, false);
    } else {   // NFL performance center
      for (let x = L.x0 + 3; x < L.x1 - 2; x += 5) this.box(g, M.light, 2.4, 0.9, 0.05, x, 0, L.H - 0.05, false);
      for (let x = L.x0 + 3; x < L.x1 - 2; x += 5) for (const y of [-7, 7]) this.box(g, M.light, 2.4, 0.9, 0.05, x, y, L.H - 0.05, false);
      const deck = 4.0; this.box(g, M.upright, len, 3.2, 0.25, cx, L.w - 1.6, deck, false); this.box(g, stripe, len, 0.05, 0.22, cx, L.w - 3.2, deck - 0.05, false);
      for (let x = L.x0 + 1; x < L.x1; x += 2.4) { this.box(g, M.upright, 0.12, 0.12, deck, x, L.w - 3.15, deck / 2); this.box(g, glass, 2.3, 0.03, 1.0, x + 1.2, L.w - 3.2, deck + 0.6, false); }
      this.box(g, M.steel, len, 0.06, 0.06, cx, L.w - 3.2, deck + 1.1, false);
      for (let x = L.x0 + 1.5; x < L.x1 - 1; x += 1.6) { const tm = new THREE.Group(); this.box(tm, M.black, 1.5, 0.75, 0.25, 0, 0, 0.12); this.box(tm, M.upright, 0.06, 0.06, 1.2, 0.6, 0.3, 0.7); this.box(tm, M.upright, 0.06, 0.06, 1.2, 0.6, -0.3, 0.7); this.box(tm, M.black, 0.2, 0.7, 0.35, 0.65, 0, 1.3); tm.position.set(x, L.w - 1.6, deck + 0.12); g.add(tm); }
      const wm = this.canvasMat(1024, 256, (c, W, H) => { c.fillStyle = '#d9dbde'; c.fillRect(0, 0, W, H); c.font = '900 150px Oswald, Impact'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = T.c1; c.fillText(mascot, W / 2, H / 2); }, { r: 0.8 });
      this.box(g, wm, 0.05, 8, 2, L.x1 - 0.15, 0, 5.5, false);
    }
    // racks in two rows facing the runway; a gap at the strength station (x -3..3 on the +y row)
    const rowY = runW / 2 + 1.9, step = lv === 'hs' ? 3.6 : 3.2;
    for (let x = L.x0 + 3; x <= L.x1 - 3; x += step) { this.rack(g, x, -rowY - 0.6, M, ((x / step) | 0) % 2 === 0, false, 1); if (Math.abs(x) > 3.6) this.rack(g, x, rowY + 0.6, M, ((x / step) | 0) % 2 === 1, false, -1); }
    // benches, dumbbells, med balls, plyo boxes along the walls
    this.dumbbells(g, L.x0 + 5, -L.w + 0.9, 5, M); this.dumbbells(g, L.x1 - 6, L.w - (lv === 'nfl' ? 3.9 : 0.9), 5, M);
    for (let i = 0; i < 4; i++) this.bench(g, L.x0 + 12 + i * 1.6, -L.w + 1.3, P.PI / 2, M);
    for (let i = 0; i < 3; i++) this.box(g, M.wood, 0.8, 0.8, 0.5 + i * 0.15, L.x1 - 4 - i * 1.1, -L.w + 1.2, (0.5 + i * 0.15) / 2);
    g.traverse((o) => { if (o.isMesh) o.matrixAutoUpdate = true; });
    this.F = { g, key, lv, L, rowY }; return g;
  },
  disposeGroup(g) { g.traverse((o) => { if (o.isMesh && o.geometry !== this._bx && o.geometry !== this._cy && o.geometry !== this._sp) o.geometry.dispose(); }); if (g.parent) g.parent.remove(g); },
  // ---------------- per-drill props ----------------
  props(k) {
    const M = this.mats(), g = new THREE.Group(); g.name = 'props'; const P = {};
    if (k === 'bench') {
      const sc = this.sc;   // bench in yards: pad 1.25 long, top at 0.47 yd (≈ 43 cm)
      this.box(g, M.pad, 1.25, 0.32, 0.09, -0.3, 0, 0.43); this.box(g, M.upright, 1.1, 0.12, 0.38, -0.3, 0, 0.2); this.box(g, M.upright, 0.12, 0.7, 0.05, 0.2, 0, 0.03); this.box(g, M.upright, 0.12, 0.7, 0.05, -0.85, 0, 0.03);
      for (const s of [1, -1]) { this.box(g, M.upright, 0.07, 0.07, 1.25, -1.0, s * 0.62, 0.62); this.box(g, M.steel, 0.1, 0.05, 0.05, -0.93, s * 0.62, 1.12); }
      P.bar = this.barbell(M, [[M.bumper, 0.245, 0.06], [M.bumper, 0.245, 0.05]]); g.add(P.bar); void sc;
    } else if (k === 'squat') { this.rack(g, -0.55, 0, M, false, true); P.bar = this.barbell(M); g.add(P.bar); this.box(g, M.wood, 2.4, 2.4, 0.03, 0, 0, 0.015, false); }
    else if (k === 'deadlift' || k === 'clean') { this.box(g, M.wood, 2.6, 2.6, 0.04, 0, 0, 0.02, false); this.box(g, M.black, 2.6, 0.7, 0.045, 0, 0.95, 0.022, false); this.box(g, M.black, 2.6, 0.7, 0.045, 0, -0.95, 0.022, false); P.bar = this.barbell(M, k === 'clean' ? [[M.bumper, 0.245, 0.06]] : [[M.bumper, 0.245, 0.06], [M.bumper, 0.245, 0.06], [M.bumper, 0.245, 0.05]]); g.add(P.bar); }
    else if (k === 'tire') { P.tire = new THREE.Group(); const t = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.25, 16, 40), M.tire); t.scale.set(1, 1, 0.62); t.castShadow = true; t.receiveShadow = true; t.position.set(0.72, 0, 0); P.tire.add(t); g.add(P.tire); }
    else if (k === 'sled') { P.sled = new THREE.Group(); const s = P.sled; this.box(s, M.upright, 1.1, 0.7, 0.06, 0.55, 0, 0.06); for (const y of [-0.28, 0.28]) { this.box(s, M.steel, 1.2, 0.06, 0.05, 0.55, y, 0.025); this.cyl(s, M.steel, 0.03, 1.15, 0.12, y * 0.9, 0.62, 'z'); }
      this.box(s, M.steel, 0.05, 0.6, 0.05, 0.12, 0, 1.18); this.cyl(s, M.steel, 0.04, 0.45, 0.7, 0, 0.3, 'z'); for (let i = 0; i < 3; i++) this.cyl(s, M.bumper, 0.245, 0.05, 0.7, 0, 0.12 + i * 0.055, 'z', 26); g.add(s); }
    else if (k === 'carry') { P.hL = new THREE.Group(); P.hR = new THREE.Group(); for (const h of [P.hL, P.hR]) { this.box(h, M.steel, 0.9, 0.05, 0.05, 0, 0, 0); this.cyl(h, M.steel, 0.02, 0.22, 0, 0, 0.0, 'y'); for (const x of [-0.5, 0.5]) this.cyl(h, M.gray, 0.17, 0.06, x, 0, 0, 'x', 20); g.add(h); } }
    else if (k === 'boxjump') { P.box = this.box(g, M.wood, 0.8, 0.9, 1, 0.95, 0, 0.3); }
    else if (k === 'ropes') { this.box(g, M.steel, 0.25, 0.4, 0.6, 9.2, 0, 0.3); P.ropes = []; }
    return { g, P };
  },
  // ---------------- player ----------------
  makePlayer() {
    const C = CAREER.C, P = C.player, t = this.team = DRILL3D.team(C), MB = MATCH; MB.C = C;
    const user = MB.userBlock.call({ C, M: null }), col = [t.c1, t.c2];
    const abbr = (C.level === 'nfl' && C.pro && C.pro.team) || (C.col && C.col.abbr) || null;
    const uni = Object.assign({}, MATCH.uniFor(col, true, abbr)); uni.helmet = uni.helmet || t.c1;
    // weight-room apparel: team training tee, black shorts, ankle socks, trainers — no helmet, pads or game jersey
    const p = { kit: 'gym', kitCol: { tee: t.c1, shorts: '#16181c', trim: t.c2 }, team: 'O', slot: 'GYM', role: P.pos, pos: P.pos, num: P.num, name: P.last, hin: user.hin || 73, w: user.w || 210, ap: user.ap >>> 0, lefty: !!user.lefty, x: 0, y: 0, z: 0, vx: 0, vy: 0, face: [1, 0], anim: 0, isUser: true, uni };
    const S = { setup: { level: C.level === 'nfl' ? 'nfl' : C.level === 'college' ? 'college' : 'hs' }, P: [p], t: 0, phase: 'post', kind: 'portrait', ball: { st: 'dead' }, engs: [], ev: { assists: [] } };
    const ch = P3D.build(p, S), rig = PM.instance(ch, 0); PM.setDetail(rig, true);
    this.sc = (p.hin / 36) / PM.height(); this.p = p; this.rig = rig; this.ch = ch;
    const fist = []; for (const n in rig.parts) { const d = PM.parts[n] && PM.parts[n].dict, m = rig.parts[n]; if (d && m.morphTargetInfluences) for (const s of ['L', 'R']) if (d['fist' + s] != null) fist.push([m, d['fist' + s], s]); }
    this.fist = fist; return rig;
  },
  grip(L, R) { for (const [m, i, s] of this.fist) m.morphTargetInfluences[i] = s === 'L' ? L : R; },
  // ---------------- pose solver (character frame of the rig: x forward, y left, z up, model units) ----------------
  _t: null,
  tmp() { if (!this._t) { const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(); this._t = { a: V(), b: V(), c: V(), d: V(), e: V(), f: V(), ua: V(), fa: V(), qP: Q(), qS: Q(), qC: Q(), qN: Q(), qH: Q(), qT: Q(), qU: Q(), qF: Q(), q: Q() }; } return this._t; },
  // spec: pel [x,y,z], pF/pU, sF/sU, cF/cU (forward/up vectors of pelvis, spine, chest), look/hU (head), legs {L/R: {ank, pole, foot}}, arms(CH, qC, SH) -> {L/R: {hand, pole, dir}}
  pose(rig, sp) {
    const A = A3; A.vi = 0; A.qi = 0;
    const B = rig.bones, J = rig.J, C = A.rigC(rig), T = this.tmp(), v = (a) => A.v(a[0], a[1], a[2]), off = (a, b) => A.v(J[a][0] - J[b][0], J[a][1] - J[b][1], J[a][2] - J[b][2]);
    const P0 = v(sp.pel); B.pelvis.position.copy(P0);
    A.frameQ(T.qP, v(sp.pF), v(sp.pU)); B.pelvis.quaternion.copy(T.qP);
    A.frameQ(T.qS, v(sp.sF || sp.pF), v(sp.sU || sp.pU)); B.spine.quaternion.copy(T.qP).invert().multiply(T.qS);
    A.frameQ(T.qC, v(sp.cF || sp.sF || sp.pF), v(sp.cU || sp.sU || sp.pU)); B.chest.quaternion.copy(T.qS).invert().multiply(T.qC);
    const cF = v(sp.cF || sp.pF).normalize(), cU = v(sp.cU || sp.pU).normalize(), look = v(sp.look || [1, 0, 0]).normalize(), hU = v(sp.hU || sp.cU || [0, 0, 1]).normalize();
    A.frameQ(T.qN, A.v().copy(cF).lerp(look, 0.45), A.v().copy(cU).lerp(hU, 0.45)); B.neck.quaternion.copy(T.qC).invert().multiply(T.qN);
    A.frameQ(T.qH, look, hU); B.head.quaternion.copy(T.qN).invert().multiply(T.qH);
    B.clavL.quaternion.identity(); B.clavR.quaternion.identity();
    const SP = off('spine', 'pelvis').applyQuaternion(T.qP).add(P0), CH = off('chest', 'spine').applyQuaternion(T.qS).add(SP);
    for (const s of ['L', 'R']) {
      const L = sp.legs[s], H = off('thigh' + s, 'pelvis').applyQuaternion(T.qP).add(P0), th = A.v(), sh = A.v();
      A.ik(H, v(L.ank), v(L.pole || [1, 0, 0]), C.lT, C.lS, th, sh);
      const qT = A.aim(B['thigh' + s], off('shin' + s, 'thigh' + s), th, T.qP), qS = A.aim(B['shin' + s], off('foot' + s, 'shin' + s), sh, qT);
      A.aim(B['foot' + s], off('toe' + s, 'foot' + s), v(L.foot || [1, 0, -0.3]), qS);
    }
    const SH = { L: off('uarmL', 'chest').applyQuaternion(T.qC).add(CH), R: off('uarmR', 'chest').applyQuaternion(T.qC).add(CH) };
    const arms = sp.arms(CH, T.qC, SH);
    for (const s of ['L', 'R']) {
      const a = arms[s], ua = A.v(), fa = A.v();
      A.ik(SH[s], v(a.hand), v(a.pole || [-0.3, s === 'L' ? 1 : -1, -0.6]), C.lU, C.lF, ua, fa);
      const qU = A.aim(B['uarm' + s], off('farm' + s, 'uarm' + s), ua, T.qC), qF = A.aim(B['farm' + s], off('hand' + s, 'farm' + s), fa, qU);
      A.aim(B['hand' + s], off('handEnd' + s, 'hand' + s), a.dir ? v(a.dir) : fa, qF);
    }
    return { CH, SH, qC: T.qC };
  },
  // world (game yards) position of a character-frame point
  toWorld(p, out) { const r = this.root, c = Math.cos(r.yaw), s = Math.sin(r.yaw), sc = this.sc, z0 = PM.meta.sole; out = out || [0, 0, 0]; out[0] = r.x + (p[0] * c - p[1] * s) * sc; out[1] = r.y + (p[0] * s + p[1] * c) * sc; out[2] = r.z + (p[2] + z0) * sc; return out; },
  place() { const r = this.root, m = this.rig.root.matrix; m.compose(new THREE.Vector3(r.x, r.y, r.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), r.yaw), new THREE.Vector3(this.sc, this.sc, this.sc)); this.rig.root.matrixWorldNeedsUpdate = true; },
  // ---------------- exercises ----------------
  E: {},
  ease(t) { t = U.clamp(t, 0, 1); return t * t * (3 - 2 * t); },
  lerp3(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; },
  // a standing frame from squat depth d (0..1), torso lean (rad), side lean (roll)
  stand(d, lean, roll = 0, hipX = 0) {
    const J = this.rig.J, hz = J.pelvis[2], pl = lean * 0.75, r = roll;
    return { pel: [hipX - d * 0.2, 0, hz - d * 0.46], pF: [Math.cos(pl), 0, -Math.sin(pl)], pU: [Math.sin(pl), -r, Math.cos(pl)], sF: [Math.cos(lean * 0.9), 0, -Math.sin(lean * 0.9)], sU: [Math.sin(lean * 0.9), -r, Math.cos(lean * 0.9)], cF: [Math.cos(lean), 0, -Math.sin(lean)], cU: [Math.sin(lean), -r * 1.2, Math.cos(lean)] };
  },
  feet(spread = 0.2, toe = 0.25, ax = 0.02, lift = [0, 0]) { const J = this.rig.J, z = J.footL[2]; return { L: { ank: [ax, spread, z + lift[0]], pole: [1, 0.3, 0.05], foot: [1, toe, -0.28] }, R: { ank: [ax, -spread, z + lift[1]], pole: [1, -0.3, 0.05], foot: [1, -toe, -0.28] } }; },
  // run / walk cycle feet: ph phase (rad), stride, lift, base x
  gait(ph, stride, lift, bx = 0, spread = 0.13) { const J = this.rig.J, z = J.footL[2], f = (o) => { const a = ph + o, sw = Math.sin(a); return [bx + stride * sw, Math.max(0, Math.cos(a)) * lift]; }, l = f(0), r = f(Math.PI);
    return { L: { ank: [l[0], spread, z + l[1]], pole: [1, 0.1, 0.2], foot: [1, 0.05, -0.25 + l[1] * 0.8] }, R: { ank: [r[0], -spread, z + r[1]], pole: [1, -0.1, 0.2], foot: [1, -0.05, -0.25 + r[1] * 0.8] } }; },
  // since = time since the last scored rep (st.hitT); repU returns 0..1 through a rep of length dur
  since(st) { return st.t - (st.hitT == null ? -99 : st.hitT); },
  frame(st, dt) {
    const k = this.k, def = this.def, sinc = this.since(st), good = st.hitOK !== false, q = st.hitQ == null ? 0.7 : st.hitQ, P = this.P, J = this.rig.J, hz = J.pelvis[2];
    const nowT = performance.now() / 1000, breathe = Math.sin(nowT * 2.2) * 0.006;
    let sp, bar = null, barRoll = 0, gL = 1, gR = 1;
    if (k === 'bench') {
      // lying on the pad (head toward -x), feet planted; bar travels from lockout to the chest and back
      let u = 1; const dn = 0.45, upT = 0.48 + (1 - q) * 0.45;
      if (sinc >= 0 && sinc < dn) u = 1 - this.ease(sinc / dn); else if (sinc >= dn && sinc < dn + upT) { const f = (sinc - dn) / upT; u = good ? this.ease(f) : (f < 0.6 ? 0.45 * Math.sin(f / 0.6 * Math.PI / 2) : 0.45 + 0.55 * this.ease((f - 0.6) / 0.4)); }
      const top = 0.44 / this.sc * 0.92;
      sp = { pel: [0, 0, top + 0.1], pF: [0.06, 0, 1], pU: [-1, 0, 0.06], sF: [0.12, 0, 1], sU: [-1, 0, 0.12], cF: [0.18, 0, 1], cU: [-1, 0, 0.16 + breathe * 4], look: [-0.25, 0, 1], hU: [-1, 0, -0.05],
        legs: { L: { ank: [0.58, 0.36, J.footL[2]], pole: [0.4, 0.3, 1], foot: [1, 0.25, -0.35] }, R: { ank: [0.58, -0.36, J.footL[2]], pole: [0.4, -0.3, 1], foot: [1, -0.25, -0.35] } } };
      sp.arms = (CH, qC, SH) => { const z = (s) => SH[s].z + 0.1 + u * 0.4, x = SH.L.x + 0.08; const o = { L: { hand: [x, 0.4, z('L')], pole: [0.25, 1, -0.6], dir: [0.1, 0.05, 1] }, R: { hand: [x, -0.4, z('R')], pole: [0.25, -1, -0.6], dir: [0.1, -0.05, 1] } }; bar = [x + 0.01, 0, (z('L') + z('R')) / 2 + 0.055]; return o; };
    } else if (k === 'squat') {
      let d = 0.03 + breathe; const dn = 0.55, upT = 0.5 + (1 - q) * 0.5;
      if (sinc >= 0 && sinc < dn) d = this.ease(sinc / dn) * (good ? 0.95 : 0.8); else if (sinc >= dn && sinc < dn + upT) { const f = (sinc - dn) / upT; d = (good ? 0.95 : 0.8) * (1 - (good ? this.ease(f) : Math.pow(f, 2.2))); }
      sp = this.stand(d, 0.08 + d * 0.62); sp.legs = this.feet(0.23, 0.35, 0.03); sp.legs.L.pole = [1, 0.45, 0]; sp.legs.R.pole = [1, -0.45, 0]; sp.look = [1, 0, -0.12 - d * 0.2]; sp.hU = [0, 0, 1];
      sp.arms = (CH, qC) => { const b = A3.v(-0.12, 0, 0.31).applyQuaternion(qC).add(CH), hand = (s) => { const h = A3.v(0.03, s * 0.42, 0).applyQuaternion(qC).add(b); return [h.x, h.y, h.z]; }; bar = [b.x, b.y, b.z + 0.03]; const pl = (s) => { const v = A3.v(-0.5, s * 0.25, -1).applyQuaternion(qC); return [v.x, v.y, v.z]; }, dr = (s) => { const v = A3.v(-0.25, 0, 1).applyQuaternion(qC); return [v.x, v.y, v.z]; }; return { L: { hand: hand(1), pole: pl(1), dir: dr(1) }, R: { hand: hand(-1), pole: pl(-1), dir: dr(-1) } }; };
    } else if (k === 'deadlift') {
      // set up, pull to lockout in the first second, hold; the bar tips with the balance meter; a drop resets from the knees
      let u = U.clamp((st.tt || 0) / 1.0, 0, 1); if (!good && sinc >= 0 && sinc < 0.9) u = Math.min(u, 0.35 + 0.65 * Math.abs(Math.cos(sinc / 0.9 * Math.PI)));
      u = this.ease(u); const tilt = U.clamp(st.tilt || 0, -1, 1);
      const lean = 1.05 * (1 - u) + 0.02, d = 0.42 * (1 - u);
      sp = this.stand(d, lean, -tilt * 0.06 * u, -0.08 * (1 - u)); sp.legs = this.feet(0.17, 0.15, 0.0); sp.look = [1, 0, -0.35 * (1 - u)]; barRoll = tilt * 0.18 * u;
      sp.arms = (CH, qC, SH) => { const bz = U.lerp(0.25, 0.8, u), bx = U.lerp(0.1, 0.12, u); bar = [bx, 0, bz]; return { L: { hand: [bx, 0.27, bz + 0.04 + barRoll * 0.27], pole: [-1, 0.3, 0], dir: [0, 0, -1] }, R: { hand: [bx, -0.27, bz + 0.04 - barRoll * 0.27], pole: [-1, -0.3, 0], dir: [0, 0, -1] } }; };
    } else if (k === 'clean') {
      // hold = first pull (bar to the knees with the charge); on release: extension, front-rack catch, stand, then drop the bar
      const ch = U.clamp(st.charge || 0, 0, 1), f = sinc >= 0 && sinc < 2.2 ? sinc : 9; let ph;
      if (f < 2.2) ph = f < 0.18 ? 0.35 + f / 0.18 * 0.25 : f < 0.32 ? 0.6 + (f - 0.18) / 0.14 * 0.15 : f < 0.9 ? 0.75 + (f - 0.32) / 0.58 * 0.25 : f < 1.5 ? 1 : 1 + (f - 1.5) / 0.7; else ph = ch * 0.35;
      if (!good && f < 2.2 && f > 0.25) ph = f < 1.0 ? 0.6 - (f - 0.25) * 0.5 : Math.max(0, 0.25 - (f - 1.0));   // missed: the bar never racks, it's dropped
      const rack = ph >= 0.75 && ph <= 1.95, pull = Math.min(ph, 0.75) / 0.75, dropT = ph > 1 ? Math.min(1, ph - 1) : 0;
      let d, lean, toes = 0;
      if (ph < 0.6) { d = 0.42 * (1 - pull * 1.2); lean = 1.05 - pull * 1.3; } else if (ph < 0.75) { d = 0; lean = -0.08; toes = 0.07; } else if (ph <= 1) { const c = (ph - 0.75) / 0.25; d = 0.38 * Math.sin(Math.min(1, c * 1.6) * Math.PI / 2) * (1 - Math.max(0, c - 0.6) / 0.4); lean = 0.12; } else { d = 0.42 * dropT; lean = 1.05 * dropT; }
      d = Math.max(0, d); sp = this.stand(d, lean); sp.legs = this.feet(0.19, 0.25, 0.02, [toes, toes]); sp.look = [1, 0, -0.2];
      sp.arms = (CH, qC) => {
        if (rack && ph > 0.8 && ph < 1.6) { const b = A3.v(0.17, 0, 0.29).applyQuaternion(qC).add(CH); bar = [b.x, b.y, b.z]; const hand = (s) => { const h = A3.v(-0.02, s * 0.24, -0.03).applyQuaternion(qC).add(b); return [h.x, h.y, h.z]; }, pl = (s) => { const v = A3.v(1, s * 0.5, 0.4).applyQuaternion(qC); return [v.x, v.y, v.z]; }, dr = (s) => { const v = A3.v(-0.6, 0, 1).applyQuaternion(qC); return [v.x, v.y, v.z]; }; return { L: { hand: hand(1), pole: pl(1), dir: dr(1) }, R: { hand: hand(-1), pole: pl(-1), dir: dr(-1) } }; }
        const bz = ph < 0.6 ? U.lerp(0.25, 0.62, pull) : ph < 0.8 ? U.lerp(0.62, 1.2, (ph - 0.6) / 0.2) : U.lerp(1.2, 0.25, this.ease(dropT)); bar = [0.12, 0, bz];
        return { L: { hand: [0.12, 0.26, bz + 0.04], pole: [-1, 0.6, 0.2], dir: [0, 0, -1] }, R: { hand: [0.12, -0.26, bz + 0.04], pole: [-1, -0.6, 0.2], dir: [0, 0, -1] } };
      };
    } else if (k === 'tire') {
      const ch = U.clamp(st.charge || 0, 0, 1), f = sinc >= 0 && sinc < 1.6 ? sinc : 9; let ang, up;
      if (f < 1.6) { ang = good ? (f < 0.5 ? 0.5 + f / 0.5 * 1.1 : f < 1.0 ? 1.6 + (f - 0.5) / 0.5 * 1.54 : Math.PI) : (f < 0.5 ? 0.5 + f * 0.4 : Math.max(0, 0.7 - (f - 0.5) * 1.2)); up = good ? Math.min(1, f / 0.35) : Math.min(0.5, f); } else { ang = ch * 0.5; up = ch * 0.3; }
      if (f >= 1.0 && f < 1.6 && good) { if (!this._flipDone) { this._flipDone = true; this.tireX += 1.44; } } else if (f >= 1.6) this._flipDone = false;
      this.tireAng = ang;
      // the hands stay on the tire: the rim edge the player lifts, as the tire turns about its far edge
      const piv = this.tireX + (this._flipDone ? -1.44 : 0) + 1.89, ex = piv - 1.44 * Math.cos(Math.min(ang, 1.75)), ez = 0.2 + 1.44 * Math.sin(Math.min(ang, 1.75)) * (ang > 1.75 ? Math.max(0, 1 - (ang - 1.75) / 1.4) : 1);
      const want = Math.max(this.tireX, ex - (0.42 + 0.25 * up) * this.sc); this.root.x = U.lerp(this.root.x, want, 1 - Math.exp(-6 * dt));
      this._tireHand = [(ex - this.root.x) / this.sc, Math.max(0.25, ez / this.sc - PM.meta.sole)];
      const d = 0.75 * (1 - up), lean = 0.85 * (1 - up) + 0.1;
      sp = this.stand(d, lean); sp.legs = this.feet(0.22, 0.25, 0.0); sp.look = [1, 0, -0.2];
      sp.arms = (CH, qC) => { const th = this._tireHand || [0.42, 0.32], hz2 = th[1], hx = th[0]; const pl = (s) => [-0.4, s * 0.7, -0.6]; return { L: { hand: [hx, 0.26, hz2], pole: pl(1), dir: up > 0.5 ? [1, 0, 0.3] : [0.6, 0, -0.8] }, R: { hand: [hx, -0.26, hz2], pole: pl(-1), dir: up > 0.5 ? [1, 0, 0.3] : [0.6, 0, -0.8] } }; };
    } else if (k === 'sled') {
      const prog = U.clamp(st.prog || 0, 0, 1), rate = st.rate || 0, slip = !good && sinc >= 0 && sinc < 0.45;
      this.root.x = prog * 20; this.ph += dt * (slip ? 0 : Math.min(14, 2 + rate * 1.15));
      sp = this.stand(0.12, 0.78); sp.pel = [0, 0, hz - 0.12]; sp.legs = this.gait(this.ph, 0.34, 0.16, -0.22); sp.look = [1, 0, 0.15];
      sp.arms = (CH, qC) => { const hx = CH.x + 0.48, hz2 = CH.z + 0.02; return { L: { hand: [hx, 0.25, hz2], pole: [-0.3, 1, -0.6], dir: [1, 0, 0] }, R: { hand: [hx, -0.25, hz2], pole: [-0.3, -1, -0.6], dir: [1, 0, 0] } }; };
    } else if (k === 'carry') {
      const prog = U.clamp(st.prog || 0, 0, 1), tilt = U.clamp(st.tilt || 0, -1, 1), x = prog * 30, v = (x - (this._lx == null ? x : this._lx)) / Math.max(dt, 1e-3); this._lx = x;
      this.root.x = x; this.ph += dt * Math.min(9, 1 + v * 2.4);
      const bob = Math.abs(Math.sin(this.ph)) * 0.015;
      sp = this.stand(0.02, 0.04, tilt * 0.12); sp.pel[2] = hz - 0.02 - bob; sp.legs = this.gait(this.ph, 0.2, 0.08, 0.02, 0.14); sp.look = [1, 0, -0.05];
      sp.arms = (CH, qC, SH) => ({ L: { hand: [0.03, 0.3, 0.74 - tilt * 0.04], pole: [-1, 0.2, 0], dir: [0, 0.05, -1] }, R: { hand: [0.03, -0.3, 0.74 + tilt * 0.04], pole: [-1, -0.2, 0], dir: [0, -0.05, -1] } });
      this.handles = true;
    } else if (k === 'boxjump') {
      const bh = 0.5 + Math.min(0.3, (st.reps || 0) * 0.02), f = sinc >= 0 && sinc < 1.5 ? sinc : 9, boxX = 0.95 / this.sc;
      let d = 0.05, lean = 0.08, z = 0, x = 0, arm = 0;
      if (f < 1.5) {
        const ok2 = good;
        if (f < 0.22) { d = 0.5 * f / 0.22; lean = 0.5 * f / 0.22; arm = -1 * f / 0.22; }
        else if (f < 0.55) { const u = (f - 0.22) / 0.33; x = (ok2 ? boxX - 0.15 : boxX * 0.35) * u; z = Math.sin(u * Math.PI) * 0.35 + (ok2 ? bh / this.sc * u : 0); d = 0.25; lean = 0.25; arm = -1 + 2.6 * u; }
        else if (f < 0.75) { x = ok2 ? boxX - 0.15 : boxX * 0.35; z = ok2 ? bh / this.sc : 0; d = 0.45 * (1 - (f - 0.55) / 0.2); lean = 0.3; arm = 1.2; }
        else if (f < 1.1) { x = ok2 ? boxX - 0.15 : boxX * 0.35; z = ok2 ? bh / this.sc : 0; d = 0.03; arm = 0.2; }
        else { const u = (f - 1.1) / 0.4; x = (ok2 ? boxX - 0.15 : boxX * 0.35) * (1 - u); z = (ok2 ? bh / this.sc : 0) * (1 - this.ease(u)); d = 0.1; }
      }
      this.boxH = bh;
      sp = this.stand(d, lean); sp.pel[0] += x; sp.pel[2] += z; const fe = this.feet(0.18, 0.2, x + 0.02); fe.L.ank[2] += z; fe.R.ank[2] += z;
      if (f >= 0.22 && f < 0.55) { const t2 = Math.sin((f - 0.22) / 0.33 * Math.PI) * 0.25; fe.L.ank[2] += t2; fe.R.ank[2] += t2; fe.L.ank[0] -= 0.05; fe.R.ank[0] -= 0.05; }
      sp.legs = fe; sp.look = [1, 0, -0.2];
      sp.arms = (CH, qC, SH) => { const a = U.clamp(arm, -1, 1.4), r = 0.5; const h = (s) => [SH[s].x + Math.sin(a) * r, SH[s].y + s * 0.05, SH[s].z - Math.cos(a) * r]; return { L: { hand: h('L'), pole: [-1, 0.3, 0] }, R: { hand: h('R'), pole: [-1, -0.3, 0] } }; };
    } else if (k === 'ropes') {
      // each beat whips one arm (alternating); waves travel down the ropes to the anchor
      const n = st.reps || 0; this.ropeAmp = this.ropeAmp || [0, 0];
      if (n !== this._lastRep) { this._lastRep = n; this.ropeAmp[n % 2] = good ? 1 : 0.35; this.ropeKick = performance.now() / 1000; this.ropeSide = n % 2; }
      for (let i = 0; i < 2; i++) this.ropeAmp[i] *= Math.exp(-2.4 * dt);
      const tt = performance.now() / 1000;
      sp = this.stand(0.36, 0.32); sp.legs = this.feet(0.27, 0.3, 0.03); sp.look = [1, 0, -0.05];
      sp.arms = (CH, qC) => { const hz2 = (s) => CH.z - 0.25 + 0.22 * this.ropeAmp[s === 'L' ? 0 : 1] * Math.sin(tt * 9 + (s === 'L' ? 0 : Math.PI)); return { L: { hand: [CH.x + 0.42, 0.2, hz2('L')], pole: [-0.2, 1, -0.8], dir: [1, 0, -0.2] }, R: { hand: [CH.x + 0.42, -0.2, hz2('R')], pole: [-0.2, -1, -0.8], dir: [1, 0, -0.2] } }; };
    }
    const out = this.pose(this.rig, sp); this.place(); this.grip(gL, gR);
    this.last = { bar, barRoll, out };
  },
  // move the equipment with the body (after pose: hand world positions)
  sync(st) {
    const P = this.P, L = this.last, W = (p) => this.toWorld(p), k = this.k;
    if (P.bar && L.bar) {   // the bar sits in the hands: grip points from the posed hand bones (never floats away from the palms)
      const g = (s) => { const b = this.rig.bones['hand' + s], J = this.rig.J, o = new THREE.Vector3(J['handEnd' + s][0] - J['hand' + s][0], J['handEnd' + s][1] - J['hand' + s][1], J['handEnd' + s][2] - J['hand' + s][2]).multiplyScalar(0.45); b.localToWorld(o); this.wg.worldToLocal(o); return o; };
      const a = g('L'), c = g('R'), m = a.clone().add(c).multiplyScalar(0.5), d = a.clone().sub(c);
      P.bar.position.copy(m); P.bar.rotation.set(Math.atan2(d.z, Math.hypot(d.x, d.y)), 0, Math.atan2(-d.x, d.y), 'ZXY');
    }
    if (k === 'sled' && P.sled) { P.sled.position.set(this.root.x + 0.72, 0, 0); }
    if (k === 'tire' && P.tire) { const piv = this.tireX + 1.89; P.tire.position.set(piv, 0, 0.2); P.tire.rotation.set(0, this.tireAng || 0, 0); P.tire.children[0].position.set(-0.72, 0, 0); }
    if (k === 'carry' && P.hL) { const b = this.rig.bones; for (const [h, s] of [[P.hL, 'L'], [P.hR, 'R']]) { const v = new THREE.Vector3(); b['hand' + s].getWorldPosition(v); this.wg.worldToLocal(v); h.position.set(v.x, v.y, v.z - 0.06); h.rotation.set(0, 0, this.root.yaw); } }
    if (k === 'boxjump' && P.box) { const h = this.boxH || 0.5; P.box.scale.set(0.8, 0.9, h); P.box.position.set(this.root.x + 0.95, 0, h / 2); }
    if (k === 'ropes') this.ropes();
  },
  ropes() {
    const M = this.mats(), P = this.P, b = this.rig.bones, t = performance.now() / 1000;
    for (const m of P.ropes) { this.pg.remove(m); m.geometry.dispose(); } P.ropes.length = 0;
    for (const [s, i] of [['L', 0], ['R', 1]]) {
      const v = new THREE.Vector3(); b['hand' + s].getWorldPosition(v); this.wg.worldToLocal(v); const end = [9.1, (i ? -1 : 1) * 0.12, 0.35], pts = [];
      for (let j = 0; j <= 24; j++) { const u = j / 24, a = (this.ropeAmp ? this.ropeAmp[i] : 0) * (1 - u) * 0.28; pts.push(new THREE.Vector3(U.lerp(v.x, end[0], u), U.lerp(v.y, end[1], u), U.lerp(v.z, end[2], u) - Math.sin(u * Math.PI) * 0.12 + a * Math.sin(u * 14 - t * 11 + i * Math.PI))); }
      const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.036, 6), M.rope); m.castShadow = true; this.pg.add(m); P.ropes.push(m);
    }
  },
  // ---------------- camera per exercise ----------------
  CAM: { bench: [[1.35, 2.1, 1.75], [-0.35, 0, 0.6]], squat: [[3.1, 1.5, 1.45], [0, 0, 1.0]], deadlift: [[3.0, 1.4, 1.25], [0.1, 0, 0.8]], clean: [[3.2, 1.5, 1.4], [0.1, 0, 1.0]],
    tire: [[-0.4, 3.6, 1.9], [1.2, 0, 0.6]], sled: [[-1.4, 4.4, 1.9], [1.0, 0, 0.8]], carry: [[2.6, 3.8, 1.8], [0.8, 0, 0.95]], boxjump: [[0.0, 4.6, 2.3], [0.6, 0, 1.25]], ropes: [[-1.8, 3.2, 1.9], [2.5, 0, 0.7]] },
  camera(dt) {
    const h = this.h, c = this.CAM[this.k] || this.CAM.squat, mob = this.cv.clientWidth < this.cv.clientHeight * 1.1, r = this.root, cam = h.cam;
    const z = mob ? 1.25 : 1, pos = [r.x + c[0][0] * z, r.y + c[0][1] * z, c[0][2] * z], at = [r.x + c[1][0], r.y + c[1][1], c[1][2]];
    const tgt = new THREE.Vector3(pos[0], pos[2], pos[1]), look = new THREE.Vector3(at[0], at[2], at[1]);   // game (x,y,z) -> three (x,z,y)
    if (!this._cp) { this._cp = tgt.clone(); this._cl = look.clone(); } const f = 1 - Math.exp(-5 * dt); this._cp.lerp(tgt, f); this._cl.lerp(look, f);
    cam.fov = 42; cam.aspect = this.cv.clientWidth / Math.max(1, this.cv.clientHeight); cam.near = 0.05; cam.far = 160; cam.clearViewOffset(); cam.position.copy(this._cp); cam.up.set(0, 1, 0); cam.lookAt(this._cl); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    // overhead key light follows the station; soft shadows on the floor
    const s = h.sun; s.position.set(r.x + 2, 9, r.y + 2); s.target.position.set(r.x + 1, 0, r.y); s.target.updateMatrixWorld(); s.intensity = (this.keyLight && this.keyLight[1]) || 1.3; if (this.keyLight) s.color.setHex(this.keyLight[0]);
    Object.assign(s.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 30 }); s.shadow.camera.updateProjectionMatrix();
  },
  // ---------------- lighting rig per facility ----------------
  // HS: cool fluorescent wash from the drop ceiling, soft and even. College: dimmer hall, warm key over the station,
  // team-coloured accent light washing down from the trusses. NFL: bright daylight-balanced performance lighting.
  LIGHT: {
    hs: { bg: '#bfc3c4', fog: ['#c9ccc9', 22, 60], hemi: [0xeef6ff, 0x4d4b46, 0.62], key: [0xf4f8ff, 1.05], fill: [0xfff4e2, 0.35], pts: 'white', exp: 1.0 },
    college: { bg: '#2b2d33', fog: ['#33363d', 26, 75], hemi: [0xdfe6f2, 0x2a2b2f, 0.32], key: [0xfff0dc, 1.45], fill: [0xc9d6ff, 0.25], pts: 'team', exp: 1.08 },
    nfl: { bg: '#d4d7db', fog: ['#dadde0', 30, 90], hemi: [0xffffff, 0x5b5d60, 0.6], key: [0xffffff, 1.3], fill: [0xe8f0ff, 0.4], pts: 'white', exp: 1.05 },
  },
  lights(h, lv, T) {
    const C = this.LIGHT[lv], L = this.F.L;
    if (h.gymLights) for (const l of h.gymLights) h.scene.remove(l);
    h.scene.background = new THREE.Color(C.bg); h.scene.fog = new THREE.Fog(C.fog[0], C.fog[1], C.fog[2]);
    h.scene.traverse((o) => { if ((o.isHemisphereLight || (o.isDirectionalLight && o !== h.sun)) && !(h.gymLights || []).includes(o)) o.intensity = 0; });   // the stadium rig is switched off indoors
    const hemi = new THREE.HemisphereLight(C.hemi[0], C.hemi[1], C.hemi[2]), fill = new THREE.DirectionalLight(C.fill[0], C.fill[1]); fill.position.set(-12, 9, -8);
    const out = [hemi, fill]; h.scene.add(hemi); h.scene.add(fill);
    // overhead fixtures down the runway (point lights, no shadows): white, or the team colour in a college hall
    const col = C.pts === 'team' ? new THREE.Color(T.c1).lerp(new THREE.Color('#ffffff'), 0.15) : new THREE.Color(lv === 'hs' ? '#eef6ff' : '#ffffff');
    const n = 5, zH = (lv === 'hs' ? L.H - 0.3 : L.H - 2.6);
    for (let i = 0; i < n; i++) { const x = L.x0 + (i + 0.5) * (L.x1 - L.x0) / n, p = new THREE.PointLight(col, C.pts === 'team' ? 0.9 : 0.55, 18, 1.6); p.position.set(x, zH, 0); out.push(p); h.scene.add(p); }   // three coords: (x, height, game y)
    if (C.pts === 'team') for (const y of [-L.w + 1, L.w - 1]) { const p = new THREE.PointLight(col, 0.6, 22, 1.8); p.position.set((L.x0 + L.x1) / 2, 4, y); out.push(p); h.scene.add(p); }
    h.gymLights = out; this.keyLight = C.key;
    this._exp0 = this._exp0 == null ? h.R.toneMappingExposure : this._exp0; h.R.toneMappingExposure = C.exp;
  },
  // ---------------- lifecycle (called by DRILL3D) ----------------
  start(def) {
    if (!PM.ready) return false;
    const k = def.anim, host = document.getElementById('match'); this.def = def; this.k = k;
    if (typeof ATTRACT !== 'undefined') ATTRACT.stop();
    UI.show('match'); host.classList.add('practice', 'gym');
    let cv = document.getElementById('gymCv'); if (!cv) { cv = document.createElement('canvas'); cv.id = 'gymCv'; host.appendChild(cv); } this.cv = cv;
    const h = this.h = P3D.host(cv); P3D.attach(h); h.catcher.visible = false; h.scene.environment = null;
    h.scene.traverse((o) => { if (o.isHemisphereLight && !(h.gymLights || []).includes(o)) { o.groundColor = new THREE.Color('#4a4a4c'); o.color = new THREE.Color('#f4f6fa'); } });   // indoor bounce, not turf green
    this.makePlayer(); const T = this.team;
    this.grip(0, 0);
    const lv = CAREER.C.level === 'nfl' ? 'nfl' : CAREER.C.level === 'college' ? 'college' : 'hs';
    this.wg = h.world; this.wg.add(this.facility(T, lv)); this.lights(h, lv, T); this.wg.add(this.rig.root);
    const pr = this.props(k); this.pg = pr.g; this.P = pr.P; this.wg.add(pr.g); if (this.P.bar) { pr.g.remove(this.P.bar); this.wg.add(this.P.bar); }
    const strength = k === 'bench' || k === 'squat' || k === 'deadlift' || k === 'clean';
    this.root = { x: 0, y: strength ? 3.4 : 0, z: 0, yaw: 0 }; this.ph = 0; this.tireX = 0; this._flipDone = false; this._lx = null; this._cp = null; this._lastRep = -1; this.ropeAmp = [0, 0];
    if (strength) this.pg.position.set(0, 3.4, 0);
    this.tok = (this.tok || 0) + 1; this.on = true;
    return true;
  },
  step(st, dt) {
    if (!this.on) return; const t0 = performance.now();
    try { this.frame(st, dt); this.sync(st); } catch (e) { console.warn('gym3d', e); }
    P3D.attach(this.h); P3D.fit(this.h); P3D.show(this.h, true); this.camera(dt);
    this.h.R.shadowMap.needsUpdate = true; this.h.R.render(this.h.scene, this.h.cam);
    this.ms = performance.now() - t0;
  },
  end() {
    if (!this.on) return; this.on = false;
    const host = document.getElementById('match'); host.classList.remove('practice', 'gym');
    if (this.pg) { this.disposeGroup(this.pg); this.pg = null; } if (this.P && this.P.bar) { this.disposeGroup(this.P.bar); this.P.bar = null; }
    if (this.rig) { this.wg.remove(this.rig.root); PM.release(this.rig); this.rig = null; }
    if (this.F && this.F.g.parent) this.F.g.parent.remove(this.F.g);
    if (this.h && this._exp0 != null) { this.h.R.toneMappingExposure = this._exp0; this._exp0 = null; }
    const cv = this.cv; P3D.release(cv); if (cv) cv.remove(); this.cv = null; this.h = null;
    UI.show('app');
  },
};
