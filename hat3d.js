'use strict';
// =====================================================================
//  HAT3D (v46) — the commitment ceremony, played out in 3D like a real signing-day / commitment announcement:
//  the recruit sits at a draped table in his high-school gym with the caps of his finalists lined up in front of him,
//  family and teammates behind the camera. He looks over the hats, his hand hovers (and teases one), then he picks up
//  the chosen cap and pulls it on, and the room goes up.
//  A FLIP plays differently: he sits down already wearing the cap of the school he was committed to, takes it off,
//  sets it down and pushes it aside, then reaches for the new one.
//  Reuses the weight-room character pipeline (GYM3D: same player, same pose solver), original procedural props only.
//  HAT3D.play({ hats: [{abbr, name, c1, c2}], pick: abbr, flipFrom: abbr|null, kicker }, done) — always calls done().
// =====================================================================
const HAT3D = Object.assign(Object.create(typeof GYM3D !== 'undefined' ? GYM3D : {}), {
  on: false,
  ok() { return typeof THREE !== 'undefined' && typeof P3D !== 'undefined' && typeof GYM3D !== 'undefined' && P3D.supported() && PM.ready && !PM.failed && !!CAREER.C; },
  // ---------------- props (character-frame model units: x toward the camera, y left, z up) ----------------
  capMesh(s) {
    const g = new THREE.Group(), c1 = new THREE.Color(s.c1).convertSRGBToLinear(), c2 = new THREE.Color(s.c2 || '#ffffff').convertSRGBToLinear();
    const M = (c, r = 0.75) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 0, side: THREE.DoubleSide });
    // crown: a six-panel dome (half sphere, a touch long front-to-back), button on top, seam lines in the second colour
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.104, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), M(c1));
    crown.rotation.x = Math.PI / 2; crown.scale.set(1.08, 0.92, 1); g.add(crown);   // sphere y-up -> z-up
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 6), M(c2)); btn.position.set(0, 0, 0.093); g.add(btn);
    // front logo: the school abbreviation on a patch that follows the crown
    const logo = this.canvasMat(256, 128, (x, W, H) => { x.clearRect(0, 0, W, H); x.fillStyle = s.c2 || '#fff'; x.font = '900 82px Oswald, Impact, Arial Black'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(s.abbr).slice(0, 4), W / 2, H / 2 + 4); });
    logo.transparent = true; logo.side = THREE.DoubleSide; logo.depthWrite = false;
    const patch = new THREE.Mesh(new THREE.SphereGeometry(0.1065, 20, 8, Math.PI - 0.62, 1.24, 0.42, 0.78), logo);   // centred on +x: the front, over the bill
    patch.rotation.set(Math.PI / 2, 0, 0); patch.scale.set(1.08, 0.92, 1); g.add(patch);
    // brim: a curved bill in front, under-brim darker
    const bs = new THREE.Shape(); bs.moveTo(0, -0.095); bs.quadraticCurveTo(0.17, -0.1, 0.165, 0); bs.quadraticCurveTo(0.17, 0.1, 0, 0.095); bs.lineTo(0, -0.095);
    const bg = new THREE.ExtrudeGeometry(bs, { depth: 0.008, bevelEnabled: false, curveSegments: 18 }); const pos = bg.attributes.position;
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i), x = pos.getX(i); pos.setZ(i, pos.getZ(i) - 0.22 * y * y - 0.05 * x); } bg.computeVertexNormals();
    const brim = new THREE.Mesh(bg, [M(c1), M(c1.clone().multiplyScalar(0.55))]); brim.position.set(0.07, 0, 0.004); g.add(brim);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.1125, 0.1125, 0.012, 28, 1, true), M(c2, 0.6)); band.rotation.x = Math.PI / 2; band.scale.set(0.99, 0.83, 1); band.position.z = 0.006; g.add(band);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.matrixAutoUpdate = false; return g;
  },
  stageProps(T, hats) {
    const g = new THREE.Group(), MS = (c, r = 0.7, m = 0) => new THREE.MeshStandardMaterial({ color: new THREE.Color(c).convertSRGBToLinear(), roughness: r, metalness: m });
    const BX = (mat, w, d, h, x, y, z) => this.box(g, mat, d, w, h, x, y, z);   // box(g, mat, sx, sy, sz, ...)
    // table with a skirt in the school colour; the school name across the front
    BX(MS('#f4f4f2', 0.8), 2.1, 0.8, 0.04, 0.55, 0, 0.74);
    const skirt = this.canvasMat(1024, 256, (x, W, H) => { x.fillStyle = T.c1; x.fillRect(0, 0, W, H); x.fillStyle = T.c2; x.fillRect(0, H * 0.08, W, 10); x.fillRect(0, H * 0.86, W, 10); x.font = '900 120px Oswald, Impact, Arial Black'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#ffffff'; x.fillText((T.short || T.name || 'CBC').toUpperCase() + ' · SIGNING DAY', W / 2, H / 2 + 6); });
    const sk = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.72), skirt); sk.matrixAutoUpdate = false; sk.matrix.makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)).setPosition(0.955, 0, 0.38); g.add(sk);
    for (const y of [-1.05, 1.05]) BX(MS(T.c1, 0.85), 0.01, 0.8, 0.72, 0.55, y, 0.38);
    // chair, microphone on a short stand, a name card
    BX(MS('#1b1c1f', 0.6, 0.2), 0.5, 0.48, 0.05, -0.1, 0, 0.46); BX(MS('#1b1c1f', 0.6, 0.2), 0.5, 0.05, 0.55, -0.34, 0, 0.75);
    this.cyl(g, MS('#222326', 0.4, 0.6), 0.012, 0.22, 0.62, -0.34, 0.87, 'z'); this.cyl(g, MS('#111214', 0.5, 0.3), 0.07, 0.015, 0.62, -0.34, 0.765, 'z');
    const mic = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), MS('#2b2c30', 0.5, 0.6)); mic.position.set(0.58, -0.34, 1.0); g.add(mic);
    // backdrop: gym wall in the school colours with a banner, bleachers suggested by soft stripes
    const back = this.canvasMat(1024, 512, (x, W, H) => { const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#1a1b20'); gr.addColorStop(1, '#2c2e35'); x.fillStyle = gr; x.fillRect(0, 0, W, H);
      x.fillStyle = T.c1; x.fillRect(W * 0.18, H * 0.12, W * 0.64, H * 0.36); x.fillStyle = T.c2; x.fillRect(W * 0.18, H * 0.44, W * 0.64, H * 0.04);
      x.fillStyle = '#fff'; x.font = '900 96px Oswald, Impact, Arial Black'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText((T.name || 'CBC').toUpperCase(), W / 2, H * 0.27);
      x.font = '700 40px Oswald, Impact, Arial'; x.fillText('CLASS OF 2027', W / 2, H * 0.4);
      for (let i = 0; i < 9; i++) { x.fillStyle = i % 2 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.18)'; x.fillRect(0, H * 0.6 + i * 22, W, 22); } });
    const bk = new THREE.Mesh(new THREE.PlaneGeometry(7, 3.5), back); bk.matrixAutoUpdate = false; bk.matrix.makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)).setPosition(-1.4, 0, 1.6); g.add(bk);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), MS('#b8874f', 0.55)); floor.position.set(0, 0, -0.002); floor.receiveShadow = true; g.add(floor);   // hardwood
    // the caps, evenly spaced on the table, bills toward the recruit's side so he can grab them
    const caps = {}, n = hats.length, span = Math.min(1.5, 0.42 * (n - 1));
    hats.forEach((s, i) => { const m = this.capMesh(s), y = n > 1 ? span / 2 - i * span / (n - 1) : 0; m.userData.rest = [0.5, y, 0.765]; caps[s.abbr] = m; g.add(m); });
    return { g, caps };
  },
  setCap(m, x, y, z, yaw = Math.PI, tilt = 0) { const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, tilt, yaw, 'ZYX')); m.matrix.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1)); m.matrixWorldNeedsUpdate = true; },
  // ---------------- timeline ----------------
  // returns the spec for GYM3D.pose plus where each cap is this frame
  plan(t) {
    const J = this.rig.J, S = this.S, hz = 0.56, flip = !!S.flipFrom, ease = (a, b) => this.ease((t - a) / (b - a)), L = (a, b, k) => a + (b - a) * k, L3 = (a, b, k) => [L(a[0], b[0], k), L(a[1], b[1], k), L(a[2], b[2], k)];
    const head = [J.head[0] + 0.02, 0, J.head[2] - (J.pelvis[2] - hz)], crown = [head[0] - 0.005, 0, head[2] + 0.16];
    const pick = S.caps[S.pick].userData.rest, tease = S.tease ? S.caps[S.tease].userData.rest : null, old = flip ? S.caps[S.flipFrom] : null;
    // phase times (seconds)
    const P = flip ? { off0: 1.0, off1: 1.9, down1: 2.7, push1: 3.2, hov0: 3.4, hov1: 4.4, grab: 5.0, lift: 5.9, on: 6.4, cheer: 6.6, end: 9.6 }
      : { hov0: 1.2, hov1: 2.6, grab: 3.2, lift: 4.1, on: 4.6, cheer: 4.8, end: 7.8 };
    this.P = P;
    let lean = 0.1, look = [1, 0, -0.05], rest = { L: [0.34, 0.22, 0.79], R: [0.34, -0.22, 0.79] }, hand = { L: rest.L.slice(), R: rest.R.slice() }, grip = 0;
    const capPos = {};
    // ---- flip: take the old hat off, set it down at the end of the table and slide it away
    if (flip) {
      const side = [0.62, -0.9, 0.79];
      if (t < P.off0) capPos[S.flipFrom] = 'head';
      else if (t < P.off1) { const k = ease(P.off0, P.off1); hand.R = L3(rest.R, [crown[0] + 0.05, -0.05, crown[2] + 0.02], Math.min(1, k * 1.6)); hand.L = L3(rest.L, [crown[0] + 0.04, 0.08, crown[2]], Math.min(1, k * 1.6)); grip = k > 0.55 ? 1 : 0; capPos[S.flipFrom] = k > 0.6 ? 'hand' : 'head'; look = [1, 0, 0.1]; }
      else if (t < P.down1) { const k = ease(P.off1, P.down1); hand.R = L3([crown[0] + 0.05, -0.05, crown[2] + 0.02], [side[0] - 0.05, side[1], side[2] + 0.1], k); hand.L = L3([crown[0] + 0.04, 0.08, crown[2]], rest.L, k); grip = 1; capPos[S.flipFrom] = 'hand'; look = [1, -0.5 * k, -0.15]; }
      else if (t < P.push1) { const k = ease(P.down1, P.push1); hand.R = L3([side[0] - 0.05, side[1], side[2] + 0.04], [side[0] + 0.1, side[1] - 0.1, side[2]], k); grip = 0; capPos[S.flipFrom] = [side[0] + 0.1 * k, side[1] - 0.12 * k, 0.765]; look = [1, -0.5, -0.2]; }
      else capPos[S.flipFrom] = [side[0] + 0.1, side[1] - 0.12, 0.765];
    }
    // ---- the choice: look over the hats, hover (tease one), then the pick
    const tH = (a) => [a[0] - 0.03, a[1], 0.95];
    if (t >= P.hov0 && t < P.grab) {
      const k1 = ease(P.hov0, P.hov1), k2 = ease(P.hov1, P.grab);
      const hv = tease ? L3(tH(tease), tH(pick), k2) : tH(pick), from = flip ? [0.66, -0.7, 0.85] : rest.R;
      hand.R = t < P.hov1 ? L3(from, tease ? tH(tease) : tH(pick), k1) : L3(tease ? tH(tease) : tH(pick), [pick[0] - 0.05, pick[1], 0.86], k2);
      if (t < P.hov1 && tease) hand.R[2] += 0.02 * Math.sin(t * 7);
      const tg = t < P.hov1 ? (tease || pick) : pick; look = [1, tg[1] * 1.4, -0.45]; lean = 0.22; grip = 0;
    }
    if (t >= P.grab) {
      const kL = ease(P.grab, P.lift), kO = ease(P.lift, P.on);
      const top = [crown[0] + 0.04, -0.03, crown[2] + 0.03];
      if (t < P.lift) { hand.R = L3([pick[0] - 0.05, pick[1], 0.86], [0.32, -0.08, 1.15], kL); grip = 1; capPos[S.pick] = 'hand'; look = [1, pick[1] * (1 - kL), -0.3 * (1 - kL)]; lean = 0.2 - 0.12 * kL; }
      else if (t < P.on) { hand.R = L3([0.32, -0.08, 1.15], top, kO); hand.L = L3(rest.L, [crown[0] + 0.05, 0.1, crown[2] - 0.02], kO); grip = 1; capPos[S.pick] = kO > 0.92 ? 'head' : 'hand'; look = [1, 0, 0.05]; lean = 0.06; }
      else if (t < P.cheer + 0.5) { const k = ease(P.on, P.cheer + 0.5); hand.R = L3(top, [crown[0] + 0.2, -0.02, crown[2] - 0.06], k); hand.L = L3([crown[0] + 0.05, 0.1, crown[2] - 0.02], rest.L, k); grip = 0; capPos[S.pick] = 'head'; look = [1, 0, 0.1]; }
      else { const k = ease(P.cheer + 0.5, P.cheer + 1.1), w = Math.sin((t - P.cheer) * 6) * 0.05;   // fists up, then point at the camera
        hand.R = L3([crown[0] + 0.2, -0.02, crown[2] - 0.06], [0.28, -0.32, 1.72 + w], k); hand.L = L3(rest.L, [0.24, 0.3, 1.62 - w], k); grip = 1; capPos[S.pick] = 'head'; look = [1, 0, 0.12]; lean = -0.04; }
    }
    if (t < P.hov0 && !flip) { const k = ease(0, P.hov0); look = [1, Math.sin(t * 1.6) * 0.5 * k, -0.25 * k]; }   // looks over the table, takes a breath
    const sp = Object.assign(this.stand(0, lean), { pel: [-0.08, 0, hz] });
    sp.look = look; sp.hU = [0, 0, 1];
    sp.legs = { L: { ank: [0.42, 0.15, J.footL[2]], pole: [1, 0.15, 0.6], foot: [1, 0.15, -0.2] }, R: { ank: [0.42, -0.15, J.footR[2]], pole: [1, -0.15, 0.6], foot: [1, -0.15, -0.2] } };
    sp.arms = () => ({ L: { hand: hand.L, pole: [-0.5, 1, -0.5] }, R: { hand: hand.R, pole: [-0.5, -1, -0.5] } });
    return { sp, grip, capPos, crown };
  },
  frame(t) {
    const pl = this.plan(t), S = this.S; this.grip(0, pl.grip);
    this.pose(this.rig, pl.sp); this.place();
    this.h.scene.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(this.stage.matrixWorld).invert(), B = this.rig.bones, J = this.rig.J;
    for (const ab in S.caps) {
      const m = S.caps[ab], where = pl.capPos[ab] || m.userData.at || m.userData.rest;
      if (where === 'head') { const o = new THREE.Matrix4().makeRotationY(-0.1).setPosition(0.012, 0, 0.088); m.matrix.multiplyMatrices(inv, B.head.matrixWorld).multiply(o); m.matrixWorldNeedsUpdate = true; m.userData.at = null; }
      else if (where === 'hand') { const hp = new THREE.Vector3(J.handEndR[0] - J.handR[0], J.handEndR[1] - J.handR[1], J.handEndR[2] - J.handR[2]).multiplyScalar(0.5).applyMatrix4(B.handR.matrixWorld).applyMatrix4(inv);
        this.setCap(m, hp.x - 0.12, hp.y, hp.z - 0.03, 0, -0.15); m.userData.at = null; }
      else { this.setCap(m, where[0], where[1], where[2], 0, 0); if (pl.capPos[ab]) m.userData.at = where; }
    }
    // reactions: an "ooh" when the old hat comes off, the room erupts when the new one goes on
    if (S.flipFrom && t > this.P.off1 && !this.fx.ooh) { this.fx.ooh = 1; try { AUDIO.ooh && AUDIO.ooh(1); } catch (e) { } }
    if (t > this.P.on && !this.fx.cheer) { this.fx.cheer = 1; try { CROWD.setAmb(0.6); AUDIO.pop(1.3); } catch (e) { } this.caption(); }
  },
  camera(t) {
    const c = this.h.cam, P = this.P, k = this.ease(t / P.grab), close = this.ease((t - P.on + 0.3) / 1.2);
    const pos = new THREE.Vector3().lerpVectors(new THREE.Vector3(3.4, 0.9, 1.35), new THREE.Vector3(2.2, 0.35, 1.2), k).lerp(new THREE.Vector3(1.55, 0.18, 1.32), close);
    const at = new THREE.Vector3().lerpVectors(new THREE.Vector3(0.1, 0, 1.0), new THREE.Vector3(0.3, 0, 0.95), k).lerp(new THREE.Vector3(0, 0, 1.3), close);
    if (this.cv.clientWidth < this.cv.clientHeight) pos.x += 1.6;   // portrait phone: step back so the whole table fits
    this.stage.localToWorld(pos); this.stage.localToWorld(at);
    c.fov = 38; c.aspect = this.cv.clientWidth / Math.max(1, this.cv.clientHeight); c.near = 0.05; c.far = 80; c.clearViewOffset(); c.position.copy(pos); c.up.set(0, 1, 0); c.lookAt(at); c.updateProjectionMatrix(); c.updateMatrixWorld();
    const s = this.h.sun, kp = new THREE.Vector3(3, 1.5, 3.2), kt = new THREE.Vector3(0, 0, 0.9); this.stage.localToWorld(kp); this.stage.localToWorld(kt);
    s.position.copy(kp); s.target.position.copy(kt); s.target.updateMatrixWorld(); s.intensity = 1.35; s.color.setHex(0xfff1de);
    Object.assign(s.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 20 }); s.shadow.camera.updateProjectionMatrix();
  },
  caption() {
    const S = this.S, s = S.hats.find((x) => x.abbr === S.pick) || { name: S.pick, c1: '#333', c2: '#fff' };
    const el = document.createElement('div'); el.id = 'hatCap'; el.style.cssText = `position:absolute;left:50%;bottom:9%;transform:translateX(-50%);text-align:center;pointer-events:none;z-index:6;font-family:Oswald,Impact,sans-serif;color:#fff;text-shadow:0 2px 10px rgba(0,0,0,.6);animation:hatIn .5s ease-out both`;
    el.innerHTML = `<div style="font-size:clamp(12px,2.2vw,18px);letter-spacing:.3em;opacity:.85">${S.flipFrom ? 'FLIPPED · ' + U.esc(S.flipName || S.flipFrom).toUpperCase() + ' → ' : ''}${U.esc(S.kicker || 'COMMITTED')}</div><div style="font-size:clamp(30px,6.5vw,64px);font-weight:900;line-height:1;background:${s.c1};padding:4px 18px;border-bottom:4px solid ${s.c2};display:inline-block">${U.esc(s.name).toUpperCase()}</div>`;
    document.getElementById('match').appendChild(el);
  },
  lightsOn(T) {
    const h = this.h, out = [];
    h.scene.traverse((o) => { if (o.isHemisphereLight || (o.isDirectionalLight && o !== h.sun)) o.intensity = 0; });
    h.scene.background = new THREE.Color('#15161a'); h.scene.fog = new THREE.Fog('#15161a', 6, 18);
    const hemi = new THREE.HemisphereLight(0xfff4e6, 0x3a2b1e, 0.55); out.push(hemi);
    const rim = new THREE.PointLight(new THREE.Color(T.c1).lerp(new THREE.Color('#ffffff'), 0.25), 1.4, 8, 1.6), rp = new THREE.Vector3(-1.1, 0.8, 2.1); this.stage.localToWorld(rp); rim.position.copy(rp); out.push(rim);
    const fill = new THREE.PointLight(0xdfe8ff, 0.5, 10, 1.6), fp = new THREE.Vector3(2.5, -1.8, 1.6); this.stage.localToWorld(fp); fill.position.copy(fp); out.push(fill);
    for (const l of out) h.scene.add(l); this.lt = out; this._exp0 = h.R.toneMappingExposure; h.R.toneMappingExposure = 1.05;
  },
  play(o, done) {
    const fin = () => { try { done && done(); } catch (e) { console.warn(e); } };
    if (!o || !o.pick || !this.ok() || this.on) return fin();
    try {
      const host = document.getElementById('match'); if (typeof ATTRACT !== 'undefined') ATTRACT.stop();
      UI.show('match'); host.classList.add('practice', 'gym');
      let cv = document.getElementById('gymCv'); if (!cv) { cv = document.createElement('canvas'); cv.id = 'gymCv'; host.appendChild(cv); } this.cv = cv;
      const h = this.h = P3D.host(cv); P3D.attach(h); h.catcher.visible = false; h.scene.environment = null;
      this.makePlayer(); const T = this.team; this.wg = h.world;
      // up to four caps; the pick and (for a flip) the old school are always on the table
      let hats = (o.hats || []).filter((s) => s && s.abbr); const need = [o.pick, o.flipFrom].filter(Boolean);
      for (const a of need) if (!hats.some((s) => s.abbr === a)) { const s = (typeof SCHOOLS !== 'undefined' && SCHOOLS.find((x) => x.abbr === a)) || { abbr: a, name: a, c1: '#444', c2: '#fff' }; hats.push(s); }
      { const keep = hats.filter((s) => need.includes(s.abbr)), rest = hats.filter((s) => !need.includes(s.abbr)); hats = rest.slice(0, Math.max(0, 4 - keep.length)).concat(keep); hats.sort(() => Math.random() - 0.5); }   // the pick always makes the table
      if (o.flipFrom) hats = hats.filter((s) => s.abbr !== o.flipFrom).concat(hats.filter((s) => s.abbr === o.flipFrom));   // the old cap starts on his head, not in the line
      this.root = { x: 0, y: 0, z: 0, yaw: 0 }; this.place();
      const st = this.stageProps(T, hats.filter((s) => s.abbr !== o.flipFrom));
      if (o.flipFrom) { const s0 = hats.find((s) => s.abbr === o.flipFrom), m = this.capMesh(s0); m.userData.rest = [0.62, -0.9, 0.765]; st.caps[o.flipFrom] = m; st.g.add(m); }
      this.stage = new THREE.Group(); this.stage.matrixAutoUpdate = false; this.stage.matrix.copy(this.rig.root.matrix); this.stage.add(st.g);
      this.wg.add(this.stage); this.wg.add(this.rig.root);
      const others = hats.filter((s) => s.abbr !== o.pick && s.abbr !== o.flipFrom);
      this.S = { hats, caps: st.caps, pick: o.pick, flipFrom: o.flipFrom || null, flipName: o.flipName, kicker: o.kicker, tease: others.length && Math.random() < 0.75 ? others[(Math.random() * others.length) | 0].abbr : null };
      this.lightsOn(T); this.fx = {}; this.on = true;
      try { CROWD.setAmb(0.3); } catch (e) { }
      const skip = document.createElement('button'); skip.className = 'btn sm ghost'; skip.id = 'hatSkip'; skip.textContent = 'Skip ▸'; skip.style.cssText = 'position:absolute;right:14px;top:14px;z-index:7';
      host.appendChild(skip);
      let t = 0, last = performance.now(), raf = 0, ended = false;
      const end = () => { if (ended) return; ended = true; cancelAnimationFrame(raf); document.removeEventListener('keydown', key, true); this.stop(); fin(); };
      const key = (e) => { if (['Space', 'Escape', 'Enter'].includes(e.code)) { e.preventDefault(); end(); } };
      skip.onclick = end; document.addEventListener('keydown', key, true);
      this.plan(0);
      const loop = (now) => {
        raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
        try { this.frame(t); P3D.attach(h); P3D.fit(h); P3D.show(h, true); this.camera(t); h.R.shadowMap.needsUpdate = true; h.R.render(h.scene, h.cam); } catch (e) { console.warn('hat3d', e); return end(); }
        if (t > this.P.end) end();
      };
      this._end = end; this._clock = () => t; this._seek = (tt) => { t = tt; };
      raf = requestAnimationFrame(loop);
    } catch (e) { console.warn('hat3d failed', e); this.stop(); fin(); }
  },
  stop() {
    if (!this.on && !this.h) return; this.on = false;
    const host = document.getElementById('match'); host.classList.remove('practice', 'gym');
    for (const id of ['hatSkip', 'hatCap']) { const el = document.getElementById(id); if (el) el.remove(); }
    try { CROWD.silence(); } catch (e) { }
    if (this.lt && this.h) for (const l of this.lt) this.h.scene.remove(l); this.lt = null;
    if (this.stage) { this.disposeGroup(this.stage); if (this.stage.parent) this.stage.parent.remove(this.stage); this.stage = null; }
    if (this.rig) { if (this.rig.root.parent) this.rig.root.parent.remove(this.rig.root); PM.release(this.rig); this.rig = null; }
    if (this.h && this._exp0 != null) { this.h.R.toneMappingExposure = this._exp0; this._exp0 = null; }
    const cv = this.cv; if (cv) { P3D.release(cv); cv.remove(); } this.cv = null; this.h = null;
    UI.show('app');
  },
});
