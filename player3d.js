'use strict';
// =====================================================================================
//  P3D — WebGL player renderer. Draws EVERY player on the field (both teams, all positions,
//  special teams) as skinned 3D characters from the shared Blender-built template (PM,
//  js/playermodel.js), on a WebGL layer between the 2D field pass and the 2D overlay/HUD pass.
//  The camera is the exact pinhole camera of RN.proj. Geometry is shared by every player; each
//  player has his own skeleton, body/face morphs, skin colours and uniform textures.
// =====================================================================================
const P3D = {
  on: true, ok: false, hosts: new Map(), chars: new Map(), queue: [], stats: { tris: 0, calls: 0, ms: 0, chars: 0 },
  // capability: WebGL + three.js; software rasterisers (SwiftShader, llvmpipe, ...) can't push skinned crowds at frame rate
  supported() {
    if (this._sup != null) return this._sup;
    try {
      const c = document.createElement('canvas'), gl = typeof THREE !== 'undefined' && (c.getContext('webgl2') || c.getContext('webgl'));
      this._sup = !!gl; this.soft = false;
      if (gl) { const ext = gl.getExtension('WEBGL_debug_renderer_info'), r = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); this.gpu = r; this.soft = /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/i.test(r); }
    } catch (e) { this._sup = false; }
    return this._sup;
  },
  mode() { return (typeof PREFS !== 'undefined' && PREFS.d && PREFS.d.models) || 'auto'; }, // auto | high | performance | 2d
  active() {
    const m = this.mode(); if (!this.on || m === '2d' || !this.supported()) return false;
    if (m === 'auto') return !this.soft && !this.gov.off;
    return true;
  },
  // quality governor (auto mode): q 0 = 12 near-detail players, 1 = 8, 2 = 4, 3 = far meshes only + 1x pixels, then 2D figures.
  // Steps down after ~1.5 s of slow frames, back up after ~6 s of headroom.
  gov: { q: 1, ema: 16, slow: 0, fast: 0, last: 0, off: false, log: [] },
  govern(now) {
    const G = this.gov, dt = G.last ? now - G.last : 16; G.last = now; if (dt > 250) return; // tab was hidden / paused
    G.ema += (dt - G.ema) * 0.08;
    if (this.mode() !== 'auto' || G.off) return;
    if (G.ema > 30) { G.slow += dt; G.fast = 0; } else if (G.ema < 19) { G.fast += dt; G.slow = 0; } else { G.slow = Math.max(0, G.slow - dt); G.fast = 0; }
    if (G.slow > 1500) { G.slow = 0; G.ema = 22; if (G.q < 3) G.q++; else { G.off = true; } G.log.push(Math.round(now) + ' slow → ' + (G.off ? '2D' : 'q' + G.q)); }
    if (G.fast > 6000 && G.q > 0) { G.fast = 0; G.q--; G.log.push(Math.round(now) + ' fast → q' + G.q); }
  },
  nearCount() { const m = this.mode(); if (m === 'high') return 12; if (m === 'performance') return 0; return [12, 8, 4, 0][this.gov.q]; },
  dprCap() { const m = this.mode(); return m === 'performance' || (m === 'auto' && this.gov.q >= 3) ? 1 : 2; },
  // one WebGL canvas + overlay canvas stacked on top of whichever 2D canvas RN is drawing into
  host(cv) {
    let h = this.hosts.get(cv); if (h) return h;
    const par = cv.parentNode, mk = (z) => { const c = document.createElement('canvas'); c.style.cssText = `position:absolute;pointer-events:none;z-index:${z}`; par.insertBefore(c, cv.nextSibling); return c; };
    const ov = mk(2), gl = mk(1); par.insertBefore(gl, ov);
    const R = new THREE.WebGLRenderer({ canvas: gl, alpha: true, antialias: true, powerPreference: 'high-performance' });
    R.outputEncoding = THREE.sRGBEncoding; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; R.setClearColor(0x000000, 0);
    const scene = new THREE.Scene(), world = new THREE.Group();
    world.matrixAutoUpdate = false; world.matrix.set(1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1); // game (x, y, z-up) -> three (x, z, y); three flips the winding for the mirrored world
    scene.add(world);
    scene.add(new THREE.HemisphereLight(0xdfeaff, 0x3e5a30, 0.45));
    const sun = new THREE.DirectionalLight(0xfff3e0, 1.8); sun.position.set(-30, 60, 25); scene.add(sun);
    const rim = new THREE.DirectionalLight(0xbfd8ff, 0.7); rim.position.set(40, 25, -30); scene.add(rim);
    // image-based lighting: a small stadium environment (sky/turf gradient + light banks), prefiltered once, gives
    // helmets, facemasks, skin and fabric real reflections instead of flat plastic shading
    try {
      const es = new THREE.Scene(), sg = new THREE.SphereGeometry(60, 32, 16), col = [], top = new THREE.Color('#9fbfe0'), mid = new THREE.Color('#d9dccf'), bot = new THREE.Color('#2f5a2a');
      for (let i = 0; i < sg.attributes.position.count; i++) { const y = sg.attributes.position.getY(i) / 60, c = y > 0 ? mid.clone().lerp(top, y) : mid.clone().lerp(bot, Math.min(1, -y * 2.5)); col.push(c.r, c.g, c.b); }
      sg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); es.add(new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
      for (const [x, z] of [[40, 30], [-40, 30], [40, -30], [-40, -30]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(14, 4, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 6, 5.5) })); b.position.set(x, 26, z); b.lookAt(0, 0, 0); es.add(b); }
      const pm = new THREE.PMREMGenerator(R); scene.environment = pm.fromScene(es, 0.03).texture; pm.dispose();
    } catch (e) { /* lights only */ }
    const cam = new THREE.PerspectiveCamera(40, 1, 0.3, 400);
    h = { cv, gl, ov, og: ov.getContext('2d'), R, scene, world, cam, sun, w: 0, h: 0 };
    this.hosts.set(cv, h); this.ok = true; return h;
  },
  fit(h) {
    const cv = h.cv, W = cv.clientWidth, H = cv.clientHeight, dpr = Math.min(RN.dpr || 1, this.dprCap());
    for (const c of [h.gl, h.ov]) { c.style.left = cv.offsetLeft + 'px'; c.style.top = cv.offsetTop + 'px'; c.style.width = W + 'px'; c.style.height = H + 'px'; }
    if (h.w !== W || h.h !== H || h.dpr !== dpr) { h.w = W; h.h = H; h.dpr = dpr; h.R.setPixelRatio(dpr); h.R.setSize(W, H, false); h.ov.width = W * dpr; h.ov.height = H * dpr; }
    h.og.setTransform(dpr, 0, 0, dpr, 0, 0); h.og.clearRect(0, 0, W, H);
  },
  // match RN.proj: screen = (W/2 + (y-cy)*dir*F/d, hz + (h-z)*F/d)
  camera(h) {
    const c = RN.cam, W = RN.W, H = RN.H, cam = h.cam;
    cam.fov = 2 * Math.atan(H / 2 / c.F) * 180 / Math.PI; cam.aspect = W / H; cam.near = 0.5; cam.far = 220;
    cam.position.set(c.x, c.h, c.y); cam.up.set(0, 1, 0); cam.lookAt(c.x + c.dir * 10, c.h, c.y);
    cam.setViewOffset(W, H, 0, H / 2 - c.hz, W, H); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  },
  // ---------------- materials ----------------
  mats: new Map(),
  mat(key, make) { let m = this.mats.get(key); if (!m) { m = make(); this.mats.set(key, m); } return m; },
  col(c) { try { return new THREE.Color(c); } catch (e) { return new THREE.Color('#888'); } },
  // (player materials and uniform textures live in PM, js/playermodel.js)
  // ---------------- character instances ----------------
  key(p, S) { return (S.setup && S.setup.mp ? 'm' : '') + p.team + '|' + p.slot + '|' + p.num; },
  uniOf(p) { return p.uni || { jersey: p.col || '#888', num: p.col2 || '#fff', pants: p.col2 || '#ddd', helmet: p.col || '#888', stripe: p.col2 || '#fff', socks: p.col || '#888' }; },
  build(p, S) {
    const A = APPEAR.of(p.ap != null ? p.ap : (p.num * 7919 + p.slot.length * 104729 + (p.team === 'O' ? 1 : 2) * 13)), uni = this.uniOf(p);
    return { p, A, uni, lvl: (S.setup && S.setup.level) || 'college', lod: -1, built: {} };
  },
  // one shared template, instanced per player (skeleton, morphs, colours, textures)
  assemble(ch, lod) { return PM.instance(ch, lod); },
  // ---------------- posing: drive the skeleton from the same state the 2D figure used ----------------
  V: (x, y, z) => new THREE.Vector3(x, y, z),
  aim(bone, restDir, dir, parentQ) { // world rotation that turns the rest direction into dir; returns world quaternion
    const q = new THREE.Quaternion().setFromUnitVectors(restDir.clone().normalize(), dir.clone().normalize());
    bone.quaternion.copy(parentQ.clone().invert().multiply(q)); return q;
  },
  frameQ(fwd, up) { // quaternion that maps rest axes (x fwd, z up) onto fwd/up
    const z = up.clone().normalize(), x = fwd.clone().sub(z.clone().multiplyScalar(fwd.dot(z))).normalize(), y = z.clone().cross(x);
    const m = new THREE.Matrix4().makeBasis(x, y, z); return new THREE.Quaternion().setFromRotationMatrix(m);
  },
  pose(ch, rig, S) {
    const p = ch.p, B = rig.bones, J = rig.J, V = this.V, sp = Math.hypot(p.vx || 0, p.vy || 0) || 0, run = Math.min(1, sp / 5.5), ph = p.anim || 0;
    const pre = S.phase === 'pre' && S.kind === 'scrimmage', big = p.role === 'OL' || p.role === 'DL', st = (k) => U.clamp(k, 0, 1);
    // ---- state flags (same rules as the 2D renderer) ----
    let crouch = 0, armsFwd = 0, armsUp = 0, throwArm = 0, tuck = 0, threePt = false, lean = 0;
    const back = sp > 1.2 && ((p.vx || 0) * p.face[0] + (p.vy || 0) * p.face[1]) / sp < -0.4;
    if (pre) { crouch = big || p.role === 'DE' ? 0.42 : p.role === 'QB' ? 0.05 : p.role === 'K' ? 0 : 0.18; threePt = big || p.role === 'DE'; }
    if (back) crouch = Math.max(crouch, 0.22);
    if (!pre && big && !S.runPhase && S.kind === 'scrimmage' && S.phase === 'live' && p.team === 'O' && !p.eng) { crouch = Math.max(crouch, 0.2); armsFwd = 0.6; }
    if (p.eng) { crouch = Math.max(crouch, 0.25); armsFwd = 1; }
    if (p.move === 'hit') { crouch = 0.25; armsFwd = 0.8; }
    if (S.qbCharge && p.slot === 'QB') throwArm = -1;
    if (S.pass && S.pass.thrower === p && S.t - S.pass.t0 < 0.3) throwArm = 1;
    if (S.ball.st === 'air' && S.pass && !S.pass.away && p.slot !== 'QB') { const L = S.pass.land, tl = S.pass.t0 + S.pass.T - S.t; if (tl < 0.7 && Math.hypot(L.x - p.x, L.y - p.y) < 2.6) armsUp = 1; }
    if (S.ball.holder === p && S.ball.st !== 'air' && p.slot !== 'QB') tuck = 1;
    if (S.ball.holder === p && p.slot === 'QB' && !S.thrown && S.phase === 'live') tuck = 0.5;
    const cel = p.celeb, ck = U.clamp(p.celebK != null ? p.celebK : 1, 0, 1);
    if (cel === 'team' || cel === 'sign') armsUp = 1;
    lean = run * (0.16 + (p.R && p.R.SPD ? (p.R.SPD - 60) / 500 : 0)) + crouch * 0.85;
    // ---- body orientation (lying / getting up uses the ANIM keyframes) ----
    let lieQ = new THREE.Quaternion(), pelvisZ = J.pelvis[2] * (1 - crouch * 0.42), knee = 0, armSup = 0, downB = null;
    if (p.down) {
      const T = typeof ANIM !== 'undefined' ? ANIM.recT(p) : 0.7, gu = p.gu != null ? p.gu : (p.downT != null && p.downT < T && p !== S.carrier && S.phase !== 'dead' ? 1 - p.downT / T : 0);
      downB = ANIM.bodyAt(p.pose || 'side', gu);
      const a = downB.a, ax = downB.lie === 'back' ? -1 : downB.lie === 'stomach' || downB.lie === 'kneel' ? 1 : 0;
      lieQ = ax ? new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), a * ax) : new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), downB.lie === 'side' ? a : -a * 0.8);
      pelvisZ = 0.13 + (J.pelvis[2] - 0.13) * Math.max(0, downB.hip) * (downB.lie === 'kneel' ? 0.85 : 1);
      knee = downB.knee; armSup = downB.arm;
    } else if (p.move === 'dive') { lieQ.setFromAxisAngle(V(0, 1, 0), 1.25); pelvisZ = 0.55; }
    // ---- pelvis & torso ----
    const bob = Math.abs(Math.sin(ph)) * 0.05 * run;
    B.pelvis.position.set(0, 0, pelvisZ + bob + (p.z || 0) * 0);
    const qP = lieQ.clone(); B.pelvis.quaternion.copy(qP);
    const latLean = U.clamp(((p.vy * p.face[0] - p.vx * p.face[1]) || 0) * 0.03, -0.18, 0.18);
    let tLean = lean + (threePt ? 0.75 : 0) + (cel === 'bow' ? 0.95 * ck : 0) + (cel === 'heisman' ? 0.22 * ck : 0);
    const up = V(Math.sin(tLean), latLean, Math.cos(tLean)).applyQuaternion(lieQ), fwd = V(Math.cos(tLean), 0, -Math.sin(tLean)).applyQuaternion(lieQ);
    let twist = 0; if (throwArm === -1) twist = -0.55; else if (throwArm === 1) twist = 0.35; if (cel === 'dance') twist = Math.sin((S.t || 0) * 8) * 0.5;
    const fw2 = fwd.clone().applyAxisAngle(up, twist);
    const qSpine = this.frameQ(fwd.clone().applyAxisAngle(up, twist * 0.4), up); B.spine.quaternion.copy(qP.clone().invert().multiply(qSpine));
    const qChest = this.frameQ(fw2, up); B.chest.quaternion.copy(qSpine.clone().invert().multiply(qChest));
    const headUp = up.clone().lerp(V(0, 0, 1).applyQuaternion(lieQ), 0.55 + (threePt ? 0.35 : 0)).normalize();
    const qNeck = this.frameQ(fw2.clone().lerp(fwd, 0.5), headUp); B.neck.quaternion.copy(qChest.clone().invert().multiply(qNeck));
    const lookUp = armsUp ? 0.25 : threePt ? 0.2 : 0; const qHead = this.frameQ(fwd.clone().add(V(0, 0, lookUp)).normalize(), headUp); B.head.quaternion.copy(qNeck.clone().invert().multiply(qHead));
    for (const s of ['L', 'R']) B['clav' + s].quaternion.identity();
    // ---- legs ----
    const legDir = (s) => {
      const sg = s === 'L' ? 1 : -1, phs = ph + (s === 'R' ? Math.PI : 0), sw = Math.sin(phs);
      let hip = crouch * 1.05 + run * 0.62 * sw + (back ? -0.15 : 0), kn = crouch * 1.45 + run * (0.35 + 0.95 * Math.max(0, Math.sin(phs + 0.7))), spread = threePt ? 0.18 : pre ? 0.08 : 0.03;
      if (downB) { hip = downB.lie === 'kneel' ? (s === 'L' ? 1.3 : 0.2) : downB.lie === 'sit' ? 1.45 : knee * 0.8; kn = downB.lie === 'kneel' ? (s === 'L' ? 1.4 : 1.9) : knee * 1.6; }
      if (cel === 'heisman') { hip = U.lerp(hip, s === 'R' ? 1.35 : -0.12, ck); kn = U.lerp(kn, s === 'R' ? 1.65 : 0.1, ck); }
      if (p.z > 0.1 && !p.down) { hip = 0.7; kn = 1.2; }
      const th = V(Math.sin(hip), spread * sg, -Math.cos(hip)).normalize(), sh = V(Math.sin(hip - kn), spread * sg * 0.5, -Math.cos(hip - kn)).normalize();
      return { th, sh };
    };
    for (const s of ['L', 'R']) {
      const d = legDir(s), rT = V(...this.sub(J['shin' + s], J['thigh' + s])), rS = V(...this.sub(J['foot' + s], J['shin' + s])), rF = V(...this.sub(J['toe' + s], J['foot' + s]));
      const qT = this.aim(B['thigh' + s], rT, d.th.clone().applyQuaternion(lieQ), qP);
      const qS = this.aim(B['shin' + s], rS, d.sh.clone().applyQuaternion(lieQ), qT);
      const fd = V(1, 0, -0.25 + (run > 0.5 ? Math.sin(ph + (s === 'R' ? Math.PI : 0)) * 0.35 : 0)).applyQuaternion(lieQ); this.aim(B['foot' + s], rF, fd, qS);
    }
    // ---- arms ----
    for (const s of ['L', 'R']) {
      const sg = s === 'L' ? 1 : -1, phs = ph + (s === 'L' ? Math.PI : 0), right = s === 'R';
      let ua = V(Math.sin(run * 0.8 * Math.sin(phs)) * 1, 0.3 * sg, -1), fa = null;
      ua.normalize(); const el = 0.35 + run * 1.1; fa = ua.clone().applyAxisAngle(V(0, 1, 0), -el);
      if (armsFwd) { ua = V(0.85, 0.28 * sg, -0.25 + armsFwd * 0.25); fa = V(1, -0.05 * sg, 0.15); }
      if (threePt && right) { ua = V(0.35, -0.05, -0.94); fa = V(0.25, 0, -0.97); }
      else if (threePt) { ua = V(0.2, 0.35, -0.9); fa = V(0.5, 0.1, -0.85); }
      if (armsUp) { ua = V(0.25, 0.28 * sg, 0.93); fa = V(0.15, 0.08 * sg, 1); }
      if (tuck && right) { ua = V(0.15, -0.25, -0.95); fa = V(0.85, 0.35, 0.3); }
      if (tuck === 0.5) { ua = V(0.35, 0.3 * sg, -0.9); fa = V(0.9, -0.35 * sg, 0.35); }
      if (throwArm === -1 && right) { ua = V(-0.45, -0.65, 0.55); fa = V(-0.25, -0.05, 1); }
      if (throwArm === 1 && right) { ua = V(0.7, -0.25, 0.65); fa = V(0.95, 0.1, -0.2); }
      if (cel === 'heisman') { if (!right) { ua = ua.lerp(V(0.95, 0.25, 0.08), ck); fa = fa.lerp(V(1, 0.12, 0.05), ck); } else { ua = ua.lerp(V(0.1, -0.2, -0.97), ck); fa = fa.lerp(V(0.85, 0.4, 0.3), ck); } }
      if (cel === 'flex') { ua = ua.lerp(V(0.05, sg, 0.1), ck); fa = fa.lerp(V(0.1, 0.15 * sg, 1), ck); }
      if (cel === 'point' && right) { ua = ua.lerp(V(0.7, -0.15, 0.7), ck); fa = fa.lerp(V(0.72, -0.12, 0.68), ck); }
      if (cel === 'salute' && right) { ua = ua.lerp(V(0.35, -0.85, 0.2), ck); fa = fa.lerp(V(-0.1, 0.75, 0.62), ck); }
      if (cel === 'spike' && right) { const k2 = ck; ua = V(0.4, -0.3, 0.86).lerp(V(0.6, -0.25, -0.75), k2); fa = V(0.3, 0, 0.95).lerp(V(0.75, 0, -0.65), k2); }
      if (cel === 'sign') { fa = V(0.15, -0.45 * sg, 0.88); }
      if (cel === 'dance') { const w = Math.sin((S.t || 0) * 9 + (right ? Math.PI : 0)); ua = V(0.3 * w, 0.75 * sg, 0.35 + 0.4 * w); fa = V(0.2, 0.2 * sg, 1); }
      if (cel === 'bow') { ua = V(0.25, 0.12 * sg, -0.97); fa = V(0.1, 0.05 * sg, -1); }
      if (downB) { if (armSup > 0.75) { ua = V(0.4, 0.12 * sg, -0.9); fa = V(0.25, 0.05 * sg, -0.97); } else if (downB.lie === 'back' && downB.a > 1) { ua = V(-0.2, 0.9 * sg, 0.35); fa = V(-0.3, 0.7 * sg, 0.6); } }
      if (p.move === 'dive' && !p.down) { ua = V(0.95, 0.2 * sg, 0.25); fa = V(1, 0.1 * sg, 0.15); }
      if (p.move === 'stiff' && !right) { ua = V(0.95, 0.25, 0.1); fa = V(1, 0.15, 0.1); }
      const rU = V(...this.sub(J['farm' + s], J['uarm' + s])), rF = V(...this.sub(J['hand' + s], J['farm' + s])), rH = V(...this.sub(J['handEnd' + s], J['hand' + s]));
      const qBody = qChest;
      const qU = this.aim(B['uarm' + s], rU, ua.clone().applyQuaternion(qBody), qChest);
      const qF = this.aim(B['farm' + s], rF, fa.clone().applyQuaternion(qBody), qU);
      this.aim(B['hand' + s], rH, fa.clone().applyQuaternion(qBody), qF);
    }
  },
  sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; },
  // ---------------- per-frame ----------------
  hide(cv) { const h = this.hosts.get(cv); if (h && h.gl.style.display !== 'none') { h.gl.style.display = h.ov.style.display = 'none'; } },
  render(S, M) {
    const t0 = performance.now(), h = this.host(RN.cv); if (h.gl.style.display === 'none') h.gl.style.display = h.ov.style.display = ''; this.fit(h); this.camera(h);
    const c = RN.cam, seen = new Set(); let tris = 0, n = 0;
    // triangle budget: full detail only for the NEAR closest players (inside 34 yd); everyone else uses the lighter mesh
    this.govern(t0); const NEAR = this.nearCount(), dist = new Map();
    for (const p of S.P) dist.set(p, (p.x - c.x) * c.dir);
    const order = S.P.filter((p) => dist.get(p) >= 0.8 && dist.get(p) <= 110).sort((a, b) => dist.get(a) - dist.get(b)), rank = new Map(order.map((p, i) => [p, i]));
    for (const p of order) {
      const d = dist.get(p);
      const k = this.key(p, S); seen.add(k);
      let ch = this.chars.get(k);
      if (!ch || ch.p !== p || ch.uniKey !== JSON.stringify(this.uniOf(p)) + p.num + (p.ap || '')) { if (ch) this.drop(ch, h); ch = this.build(p, S); ch.uniKey = JSON.stringify(this.uniOf(p)) + p.num + (p.ap || ''); this.chars.set(k, ch); }
      // level of detail: the nearest players get the full template, the rest the decimated set (same skeleton and morphs)
      const want = d < 34 && rank.get(p) < NEAR ? 0 : 1;
      if (this.ready(ch)) for (const l of want ? [1] : [1, 0]) if (!ch.built[l] && this.budget(t0)) ch.built[l] = this.assemble(ch, l);
      const use = ch.built[want] || ch.built[1 - want];
      if (!use) { if (ch.rig) { h.world.remove(ch.rig.root); ch.rig = null; } continue; }
      if (use.lod === 0) PM.setDetail(use, d < 22);
      if (ch.rig !== use) { if (ch.rig) h.world.remove(ch.rig.root); ch.rig = use; h.world.add(use.root); }
      this.place(ch, p, S, h); n++;
    }
    for (const [k, ch] of this.chars) if (!seen.has(k) || !S.P.includes(ch.p)) { this.drop(ch, h); this.chars.delete(k); }
    this.ball(S, h);
    h.R.render(h.scene, h.cam);
    this.stats = { chars: n, tris, calls: h.R.info.render.calls, ms: performance.now() - t0, tri: h.R.info.render.triangles };
    return h;
  },
  // building geometry is spread over frames: at most ~12 ms of new meshes per frame
  budget(t0) { return performance.now() - t0 < 10; },
  ready(ch) { if (!PM.ready) PM.load(); return PM.ready; },
  place(ch, p, S, h) {
    const r = ch.rig; if (!r) return; this.pose(ch, r, S);
    // height by scale (listed height); build and weight come from the template morphs, not from stretching
    const hin = p.hin || 73, sc = (hin / 36) / PM.height(), yaw = Math.atan2(p.face[1], p.face[0]);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, Math.max(0, p.z || 0)), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), yaw), new THREE.Vector3(sc, sc, sc));
    r.root.matrix.copy(m); r.root.matrixWorldNeedsUpdate = true;
    if (!r.root.parent) h.world.add(r.root);
  },
  drop(ch, h) { for (const k in ch.built) { const r = ch.built[k]; if (r && r.root.parent) r.root.parent.remove(r.root); } },
  // the football: held balls ride in the carrier's hand, passes and kicks fly on their arc with a spiral
  ball(S, h) {
    if (!this._ball) {
      const g = new THREE.SphereGeometry(0.1, 20, 14); g.scale(1.62, 1, 1);
      const m = new THREE.MeshStandardMaterial({ color: new THREE.Color('#6b3414'), roughness: 0.55 }); const ball = new THREE.Mesh(g, m);
      const lace = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.012, 0.006), new THREE.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 0.6 })); lace.position.set(0, 0, 0.1); ball.add(lace);
      for (const sx of [-1, 1]) { const st = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.006, 4, 24), new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.6 })); st.rotation.y = Math.PI / 2; st.position.x = sx * 0.1; st.scale.set(1, 0.9, 0.9); ball.add(st); }
      ball.frustumCulled = false; ball.matrixAutoUpdate = false; this._ball = ball;
    }
    const b = S.ball, ball = this._ball; if (ball.parent !== h.world) h.world.add(ball);
    let pos = new THREE.Vector3(b.x, b.y, Math.max(0.1, b.z || 0.1)), q = new THREE.Quaternion();
    const H = b.holder && (b.st === 'held' || b.st === 'dead') ? this.chars.get(this.key(b.holder, S)) : null;
    if (H && H.rig) { const hand = H.rig.bones.handR; hand.updateMatrixWorld(true); const v = new THREE.Vector3(0.03, 0, -0.06).applyMatrix4(hand.matrixWorld); pos = v.applyMatrix4(h.world.matrix.clone().invert()); q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.atan2(b.holder.face[1], b.holder.face[0])); }
    else if (b.st === 'air' && (b.vx || b.vy)) { const v = new THREE.Vector3(b.vx || 0, b.vy || 0, b.vz || 0).normalize(); q.setFromUnitVectors(new THREE.Vector3(1, 0, 0), v); q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (S.t || 0) * 30)); }
    ball.matrix.compose(pos, q, new THREE.Vector3(1, 1, 1)); ball.matrixWorldNeedsUpdate = true;
    ball.visible = b.st !== 'gone';
  },
  drawn(p, S) { const ch = this.chars.get(this.key(p, S)); return !!(ch && ch.rig && ch.p === p); },
  // nameplates (back of the jersey is on the model) and the user's marker stay on the 2D overlay
  labels(S, h) {
    const g = h.og, me = RN.meOf(S); if (!me) return; const s = RN.proj(me.x, me.y, (me.hin || 73) / 36 + 0.45); if (!s || RN._rp) return;
    g.fillStyle = 'rgba(61,220,132,0.95)'; g.beginPath(); g.moveTo(s.x, s.y + 6); g.lineTo(s.x - 7, s.y - 5); g.lineTo(s.x + 7, s.y - 5); g.closePath(); g.fill();
  },
};
