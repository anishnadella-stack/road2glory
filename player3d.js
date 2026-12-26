'use strict';
// =====================================================================================
//  P3D — WebGL player renderer. Draws EVERY player on the field (both teams, all positions,
//  special teams) as skinned 3D characters from the shared Blender-built template (PM,
//  js/playermodel.js), on a WebGL layer between the 2D field pass and the 2D overlay/HUD pass.
//  The camera is the exact pinhole camera of RN.proj. Geometry is shared by every player; each
//  player has his own skeleton, body/face morphs, skin colours and uniform textures.
// =====================================================================================
const P3D = {
  on: true, ok: false, hosts: new Map(), queue: [], stats: { tris: 0, calls: 0, ms: 0, chars: 0 },
  // ---- scene ownership ----
  // Every 2D canvas RN draws into (title-screen live play #attract, the match #field, replays) gets its OWN host: its own
  // WebGL + overlay layer, scene, character registry and ball. Layers are positioned in the same containing block and
  // stacking level as their canvas, so they can never paint outside it. A watchdog hides a host's layers the moment its
  // canvas is hidden or detached and releases every GPU/JS resource after it has stayed off screen (release()).
  get chars() { const h = this.cur || this.hosts.values().next().value; return h ? h.chars : new Map(); },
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
  mode() { return (typeof PREFS !== 'undefined' && PREFS.d && PREFS.d.models) || 'auto'; }, // auto | high | balanced | performance (= Low) | 2d
  // v38: phones and tablets (touch-first, high pixel density) start Auto one step down and never render above 1.5x
  mobile() { return typeof TOUCH !== 'undefined' && TOUCH.coarse; },
  active() {
    const m = this.mode(); if (!this.on || m === '2d' || !this.supported()) return false;
    if (m === 'auto' && this.soft) { this.notice('Your browser is drawing graphics in software (hardware acceleration is off), so the 3D players are paused. Turn on hardware acceleration in your browser settings, or choose Graphics quality → High in Settings to force them.', true); return false; }
    return !PM.failed;
  },
  // ---------------- visible state: the game never swaps the 3D players for the old 2D figures without saying so ----------------
  _note: null,
  notice(msg, soft) {
    if (typeof document === 'undefined') return; let el = document.getElementById('p3dNote');
    if (!msg) { if (el) el.remove(); this._note = null; return; }
    if (this._note === msg) return; this._note = msg;
    if (!el) { el = document.createElement('div'); el.id = 'p3dNote'; el.className = 'p3d-note'; document.body.appendChild(el); }
    el.innerHTML = `<b>3D PLAYERS ${soft ? 'PAUSED' : 'UNAVAILABLE'}</b><span>${U.esc(msg)}</span><button id="p3dRetry">RETRY</button><button id="p3dHide">✕</button>`;
    el.querySelector('#p3dRetry').onclick = () => this.retry(); el.querySelector('#p3dHide').onclick = () => { el.style.display = 'none'; };
  },
  faults: 0,
  // a frame that threw: keep 3D on and try again next frame; only a renderer that keeps failing is paused, visibly
  fault(err) {
    console.error('3D players: frame failed', err); this.faults++; this.lastErr = String(err && err.message || err);
    if (this.faults >= 30) { this.on = false; this.notice('The 3D renderer kept failing (' + this.lastErr + ').'); }
  },
  frameOK() { this.faults = 0; },
  retry() { this.on = true; this.faults = 0; this.gov.q = 1; this.gov.ema = 16; this._sup = undefined; this.notice(null); if (PM.failed) PM.retry(); },
  // which players the 2D renderer must still draw: only men whose 3D character failed (each one is logged and counted)
  fallback(p, S) { const h = this.hosts.get(RN.cv), ch = h && h.chars.get(this.key(p, S)); return !!(ch && ch.err); },
  // quality governor (auto mode): q 0 = 12 near-detail players, 1 = 8, 2 = 4, 3 = far meshes only + 1x pixels.
  // Steps down after ~1.5 s of slow frames, back up after ~6 s of headroom. It never drops the 3D players: in v20 it
  // switched to the old 2D figures after its last step, which is what looked like the improved models "reverting".
  gov: { q: 1, ema: 16, slow: 0, fast: 0, last: 0, log: [] },
  govern(now) {
    const G = this.gov, dt = G.last ? now - G.last : 16; G.last = now; if (dt > 250) return; // tab was hidden / paused
    G.ema += (dt - G.ema) * 0.08;
    if (this.mode() !== 'auto') return;
    if (G.ema > 30) { G.slow += dt; G.fast = 0; } else if (G.ema < 19) { G.fast += dt; G.slow = 0; } else { G.slow = Math.max(0, G.slow - dt); G.fast = 0; }
    if (G.slow > 1500) { G.slow = 0; G.ema = 22; if (G.q < 3) { G.q++; G.log.push(Math.round(now) + ' slow → q' + G.q); } }
    if (G.fast > 6000 && G.q > 0) { G.fast = 0; G.q--; G.log.push(Math.round(now) + ' fast → q' + G.q); }
  },
  // shadow quality follows the model quality: on for High and the first two Auto steps, off for Performance / slow machines
  shadows(h, c) {
    const m = this.mode(), so = typeof GFX !== 'undefined' ? GFX.shadowOverride() : null, on = so ? so !== 'off' : (m === 'high' || m === 'balanced' || (m === 'auto' && this.gov.q <= 1)), sun = h.sun;
    if (sun.castShadow !== on) { sun.castShadow = on; h.catcher.visible = on; }
    if (!h.proxyLayer) { h.proxyLayer = 1; sun.shadow.camera.layers.enable(PM.SHADOW_LAYER); }   // v34: shadow proxies of the full-detail men
    if (!on) return;
    const ms = so === 'hi' || (typeof GFX !== 'undefined' && GFX.ultra() && !so) ? 4096 : m === 'high' || (m === 'auto' && this.gov.q === 0 && !this.mobile()) ? 2048 : 1024;   // v33: adaptive shadow-map resolution
    if (sun.shadow.mapSize.x !== ms) { sun.shadow.mapSize.set(ms, ms); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
    const fx = c.x + c.fx * 16, fz = c.y + c.fy * 16;   // three (x, z) = game (x, y)
    sun.target.position.set(fx, 0, fz); sun.position.set(fx - 30, 60, fz + 25); sun.target.updateMatrixWorld();
  },
  // v33: the lighting follows the game: night games are lit by stadium banks (cooler key from high over the sideline,
  // darker sky fill, stronger rim), overcast / rain / snow / fog flatten it (more fill, softer and lighter shadows),
  // domes are warm and even. Changed only when the conditions change.
  light(h, M) {
    const W = (M && M.weather) || {}, V = (M && M.venue) || {}, roofed = V.indoor || (RN._sty && RN._sty(M).closed), key = (roofed ? 'dome' : W.night ? 'night' : (W.type === 'clear' || !W.type) ? 'day' : 'flat') + (W.type || '');
    if (h.lightKey === key) return; h.lightKey = key;
    const sun = h.sun, hemi = h.hemi || (h.hemi = h.scene.children.find((o) => o.isHemisphereLight)), rim = h.rim || (h.rim = h.scene.children.find((o) => o.isDirectionalLight && o !== sun));
    const L = { day: [0xfff3e0, 1.8, 0xdfeaff, 0x3e5a30, 0.45, 0.7, 0.34, 0.9], night: [0xf2f5ff, 1.55, 0x8fa3c8, 0x2a3d24, 0.32, 1.05, 0.4, 0.86], flat: [0xeef1f5, 1.05, 0xd6dde6, 0x47603a, 0.72, 0.45, 0.17, 0.92], dome: [0xfff0dc, 1.35, 0xf0e6d8, 0x4a5a38, 0.62, 0.6, 0.26, 0.9] }[key.startsWith('dome') ? 'dome' : key.startsWith('night') ? 'night' : key.startsWith('flat') ? 'flat' : 'day'];
    sun.color.setHex(L[0]); sun.intensity = L[1]; if (hemi) { hemi.color.setHex(L[2]); hemi.groundColor.setHex(L[3]); hemi.intensity = L[4]; } if (rim) rim.intensity = L[5];
    if (h.catcher && h.catcher.material) h.catcher.material.opacity = L[6]; if (this.R) this.R.toneMappingExposure = L[7];
    // v40: aerial perspective that matches the stadium haze on the 2D layer (distant players soften into the air the same way)
    const F = { day: 0xc4d6ec, night: 0x96a5c3, flat: 0xb6bcc4, dome: 0xbeb6a8 }[key.startsWith('dome') ? 'dome' : key.startsWith('night') ? 'night' : key.startsWith('day') ? 'day' : 'flat'];
    if (!h.scene.fog) h.scene.fog = new THREE.Fog(F, 55, 600); else h.scene.fog.color.setHex(F);
    h.scene.fog.far = W.type === 'fog' && !roofed ? 220 : key.startsWith('dome') ? 900 : 600;
  },
  nearCount() { const o = typeof GFX !== 'undefined' ? GFX.nearOverride() : null; if (o != null) return o; const m = this.mode(); if (m === 'high') return 12; if (m === 'balanced') return 8; if (m === 'performance') return 0; return [12, 8, 4, 0][this.gov.q]; },
  dprCap() { return Math.max(0.5, this.dprBase() * (typeof GFX !== 'undefined' ? GFX.scale() : 1)); },
  dprBase() { const m = this.mode(); if (typeof GFX !== 'undefined' && GFX.ultra()) return Math.min(2.5, Math.max(2, window.devicePixelRatio || 1)); return m === 'performance' || (m === 'auto' && this.gov.q >= 3) ? 1 : m === 'balanced' || (m === 'auto' && (this.mobile() || this.gov.q >= 2)) ? 1.5 : 2; },
  // ONE WebGL renderer (one GL context) for the whole app. Its canvas is attached to whichever host is drawing; every
  // host has its own scene, camera, characters and 2D overlay. (A renderer per screen leaked: three.js keeps each
  // renderer's dispose listeners on the shared team materials and template geometry, so dead renderers stayed reachable.)
  renderer() {
    if (this.R) return this.R;
    const R = new THREE.WebGLRenderer({ alpha: true, antialias: typeof GFX === 'undefined' || GFX.get('aa') !== false, powerPreference: 'high-performance' });
    R.outputEncoding = THREE.sRGBEncoding; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 0.9;   // v27: 1.05 washed saturated uniforms (crimson read as pink) under ACES R.setClearColor(0x000000, 0);
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.shadowMap.autoUpdate = true;   // real player shadows (sun only)
    // v31: three.js checks every shader program synchronously (getProgramInfoLog) which stalls the first frame of each new
    // material by hundreds of ms; the shaders are fixed and tested, so the check only runs with ?debug in the URL
    R.debug.checkShaderErrors = typeof location !== 'undefined' && /[?&]debug\b/.test(location.search);
    R.domElement.className = 'p3d-layer'; R.domElement.style.pointerEvents = 'none';
    // image-based lighting: a small stadium environment (sky/turf gradient + light banks), prefiltered once, gives
    // helmets, facemasks, skin and fabric real reflections instead of flat plastic shading
    try {
      const es = new THREE.Scene(), sg = new THREE.SphereGeometry(60, 32, 16), col = [], top = new THREE.Color('#9fbfe0'), mid = new THREE.Color('#d9dccf'), bot = new THREE.Color('#2f5a2a');
      for (let i = 0; i < sg.attributes.position.count; i++) { const y = sg.attributes.position.getY(i) / 60, c = y > 0 ? mid.clone().lerp(top, y) : mid.clone().lerp(bot, Math.min(1, -y * 2.5)); col.push(c.r, c.g, c.b); }
      sg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); es.add(new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
      for (const [x, z] of [[40, 30], [-40, 30], [40, -30], [-40, -30]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(14, 4, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 6, 5.5) })); b.position.set(x, 26, z); b.lookAt(0, 0, 0); es.add(b); }
      const pm = new THREE.PMREMGenerator(R); this.env = pm.fromScene(es, 0.03).texture; pm.dispose();
      es.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    } catch (e) { this.env = null; /* lights only */ }
    this.R = R; return R;
  },
  host(cv) {
    let h = this.hosts.get(cv); if (h) return h;
    // layers share the canvas's positioning scheme: a fixed canvas (title screen) gets fixed layers at the same z-index,
    // painted right after it in DOM order; an in-flow canvas gets absolutely positioned layers in the same parent
    const cs = getComputedStyle(cv), fixed = cs.position === 'fixed', z0 = parseInt(cs.zIndex, 10), filt = cs.filter && cs.filter !== 'none' ? cs.filter : '';
    const style = (z) => `position:${fixed ? 'fixed' : 'absolute'};pointer-events:none;z-index:${z}` + (filt ? `;filter:${filt}` : '');
    const ov = document.createElement('canvas'); ov.className = 'p3d-layer'; ov.style.cssText = style(fixed && !isNaN(z0) ? z0 : 'auto'); cv.parentNode.insertBefore(ov, cv.nextSibling);
    // in-flow canvas (match field): layers sit at the field's own stacking level (no z-index), so every later UI panel (play call, banner, pause, HUD) covers them
    const R = this.renderer(), scene = new THREE.Scene(), world = new THREE.Group();
    world.matrixAutoUpdate = false; world.matrix.set(1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1); // game (x, y, z-up) -> three (x, z, y); three flips the winding for the mirrored world
    scene.add(world); scene.environment = this.env;
    scene.add(new THREE.HemisphereLight(0xdfeaff, 0x3e5a30, 0.45));
    const sun = new THREE.DirectionalLight(0xfff3e0, 1.8); sun.position.set(-30, 60, 25); scene.add(sun); scene.add(sun.target);
    // the sun casts soft shadows onto a transparent catcher laid on the turf (the field itself is the 2D layer below);
    // the shadow frustum follows the camera's focus so 24 m of field around the play gets crisp shadows
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.025; sun.shadow.radius = 3;
    Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 5, far: 160 }); sun.shadow.camera.updateProjectionMatrix();
    const catcher = new THREE.Mesh(new THREE.PlaneGeometry(260, 160), new THREE.ShadowMaterial({ opacity: 0.34, depthWrite: false }));
    catcher.rotation.x = -Math.PI / 2; catcher.position.set(50, 0.004, 0); catcher.receiveShadow = true; catcher.renderOrder = -1; scene.add(catcher);
    const rim = new THREE.DirectionalLight(0xbfd8ff, 0.7); rim.position.set(40, 25, -30); scene.add(rim);
    const cam = new THREE.PerspectiveCamera(40, 1, 0.3, 400);
    h = { cv, gl: R.domElement, glStyle: style(fixed && !isNaN(z0) ? z0 : 'auto'), ov, og: ov.getContext('2d'), R, scene, world, cam, sun, catcher, w: 0, h: 0, fixed, chars: new Map(), ball: null, shown: false, off: 0 };
    this.hosts.set(cv, h); this.ok = true; this.watch(); if (!this.owner) this.attach(h); return h;
  },
  // hand the shared WebGL canvas to host h: placed right under h's overlay, in the same parent and stacking level
  attach(h) {
    const gl = h.gl; if (this.owner === h && gl.parentNode === h.ov.parentNode && gl.nextSibling === h.ov) return;
    gl.style.cssText = h.glStyle; h.ov.parentNode.insertBefore(gl, h.ov); this.owner = h; this.Rsz = null; h.shown = null;
  },
  fit(h) {
    const cv = h.cv, W = cv.clientWidth, H = cv.clientHeight, dpr = Math.min(RN.dpr || 1, this.dprCap());
    const r = h.fixed ? cv.getBoundingClientRect() : null, L = r ? r.left : cv.offsetLeft, T = r ? r.top : cv.offsetTop;
    const pk = L + ',' + T + ',' + W + ',' + H + (this.owner === h ? '' : '*');   // v31: layer styles are written only when they change (was every frame: a style recalc per frame)
    if (h.pk !== pk) { h.pk = pk; for (const c of [h.gl, h.ov]) { c.style.left = L + 'px'; c.style.top = T + 'px'; c.style.width = W + 'px'; c.style.height = H + 'px'; } }
    const key = W + 'x' + H + '@' + dpr; if (this.Rsz !== key) { this.Rsz = key; h.R.setPixelRatio(dpr); h.R.setSize(W, H, false); }
    if (h.w !== W || h.h !== H || h.dpr !== dpr) { h.w = W; h.h = H; h.dpr = dpr; h.ov.width = W * dpr; h.ov.height = H * dpr; }
    h.og.setTransform(dpr, 0, 0, dpr, 0, 0); h.og.clearRect(0, 0, W, H);
  },
  // match RN.proj: screen = (W/2 + (y-cy)*dir*F/d, hz + (h-z)*F/d)
  camera(h) {
    const c = RN.cam, W = RN.W, H = RN.H, cam = h.cam;
    cam.fov = 2 * Math.atan(H / 2 / c.F) * 180 / Math.PI; cam.aspect = W / H; cam.near = 0.5; cam.far = 220;
    cam.position.set(c.x, c.h, c.y); cam.up.set(0, 1, 0); cam.lookAt(c.x + c.fx * 10, c.h, c.y + c.fy * 10);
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
  // ---------------- roster portraits: the improved model on cards, depth charts, position battles, customization ----------------
  // Rendered off-screen into a render target with the shared renderer (nothing is ever drawn on the page's 3D layer, so
  // a portrait can't leak outside its card), then cached as an image. spec: { ap, num, name, pos, hin, w, c1, c2, size }
  ports: new Map(), _pq: new Map(),
  portraitKey(s) { return [s.ap >>> 0, s.num, s.c1, s.c2, s.pos, s.hin || 73, s.w || 210, s.full ? 'F' : '', this.hq(s) ? 'H' : '', s.lefty ? 'L' : '', APPEAR.lookKey ? APPEAR.lookKey(s.ap) : ''].join('|'); },
  hq(s) { return (s.size || 120) > 110; },   // v43: big pictures (profile, hub, decision scenes, customization) render at 2x
  portrait(s) {
    if (!this.supported() || PM.failed) return null;   // v43: portraits are 3D in every graphics mode (Classic 2D only changes the field); the SVG bust is the no-WebGL fallback
    const k = this.portraitKey(s), url = this.ports.get(k), sz = s.size || 120;
    if (url) return `<img class="p3d-port${s.full ? ' full' : ''}" style="width:${sz}px;height:${Math.round(sz * 1.2)}px" src="${url}" alt="">`;
    this._pq.set(k, s); this.pump();
    return `<img class="p3d-port pending${s.full ? ' full' : ''}" data-pk="${U.esc(k)}" style="width:${sz}px;height:${Math.round(sz * 1.2)}px" src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" alt="">`;
  },
  pump() {
    if (this._pumping) return; this._pumping = true;
    const go = async () => {
      try { if (!PM.ready) await PM.load(); if (!PM.ready) return; } catch (e) { return; } finally { if (!PM.ready) this._pumping = false; }
      const step = () => {
        const t0 = performance.now();
        for (const [k, s] of this._pq) { this._pq.delete(k); try { this.ports.set(k, this.renderPortrait(s)); if (this.ports.size > 400) this.ports.delete(this.ports.keys().next().value); } catch (e) { console.error('portrait failed', e); continue; } for (const img of document.querySelectorAll('img.p3d-port[data-pk]')) if (img.dataset.pk === k) { img.src = this.ports.get(k); img.classList.remove('pending'); } if (performance.now() - t0 > 24) break; }
        if (this._pq.size) requestAnimationFrame(step); else this._pumping = false;
      };
      requestAnimationFrame(step);
    };
    go();
  },
  renderPortrait(s) {
    const R = this.renderer(), hq = this.hq(s), W = hq ? 480 : 240, H = hq ? 576 : 288;
    this._psAll = this._psAll || {}; this._ps = this._psAll[W];
    if (!this._ps) {
      const scene = new THREE.Scene(), world = new THREE.Group(); world.matrixAutoUpdate = false; world.matrix.set(1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1); scene.add(world); scene.environment = this.env;
      scene.add(new THREE.HemisphereLight(0xdfeaff, 0x3e5a30, 0.5)); const key = new THREE.DirectionalLight(0xfff3e0, 1.9); key.position.set(30, 40, 25); scene.add(key); const rim = new THREE.DirectionalLight(0xbfd8ff, 0.9); rim.position.set(-20, 25, -30); scene.add(rim);
      const rt = new THREE.WebGLRenderTarget(W, H, { samples: R.capabilities.isWebGL2 ? 4 : 0 }); rt.texture.encoding = THREE.sRGBEncoding;
      this._ps = this._psAll[W] = { scene, world, rt, cam: new THREE.PerspectiveCamera(24, W / H, 0.1, 50), buf: new Uint8Array(W * H * 4), cv: document.createElement('canvas') }; this._ps.cv.width = W; this._ps.cv.height = H;
      if (hq) { const fill = new THREE.DirectionalLight(0xffe2b8, 0.55); fill.position.set(25, -30, 8); scene.add(fill); }   // warm bounce from below-front for the big renders
    }
    const P = this._ps, light = RN.isLight ? RN.isLight(s.c1 || '#333') : false;
    const p = { team: 'O', slot: 'PORT', role: s.pos || 'WR', pos: s.pos, num: s.num, name: s.name, hin: s.hin || 73, w: s.w || 210, ap: s.ap >>> 0, lefty: !!s.lefty, x: 0, y: 0, z: 0, vx: 0, vy: 0, face: [1, 0], anim: 0,
      uni: { jersey: s.c1 || '#3b4a6b', num: light ? '#111111' : (s.c2 && s.c2 !== s.c1 ? s.c2 : '#ffffff'), pants: s.c2 || '#dddddd', helmet: s.c1 || '#3b4a6b', stripe: s.c2 || '#ffffff', socks: s.c1 || '#3b4a6b' } };
    const S = { setup: { level: 'college' }, P: [p], t: 0, phase: 'post', kind: 'portrait', ball: { st: 'dead' }, engs: [], ev: { assists: [] } };
    const ch = this.build(p, S), rig = PM.instance(ch, 0); PM.setDetail(rig, true); P.world.add(rig.root);
    const hin = p.hin, sc = (hin / 36) / PM.height(), X = { px: 0, py: 0, pz: 0, c: 1, s: 0, sc, sole: PM.meta.sole, yaw: 0, dt: 1 / 60 };
    for (let i = 0; i < 3; i++) A3.pose(ch, rig, S, X);
    rig.root.matrix.compose(new THREE.Vector3(0, 0, 0), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -0.32), new THREE.Vector3(sc, sc, sc)); rig.root.matrixWorldNeedsUpdate = true;
    const top = hin / 36, cy = top * 0.86;                                 // head and shoulders, three-quarter view
    if (s.full) { const d = top * 2.75; P.cam.position.set(d * 0.95, top * 0.56, d * 0.3); P.cam.lookAt(0, top * 0.5, 0); }   // v35: the whole player, for the career dashboard / profile
    else { P.cam.position.set(1.55, cy + 0.08, 0.42); P.cam.lookAt(0, cy + 0.04, 0.02); }
    P.cam.updateMatrixWorld();
    const prevRT = R.getRenderTarget(); R.setRenderTarget(P.rt); R.setClearColor(0x000000, 0); R.clear(); R.render(P.scene, P.cam); R.readRenderTargetPixels(P.rt, 0, 0, W, H, P.buf); R.setRenderTarget(prevRT);
    P.world.remove(rig.root); PM.release(rig);
    const g = P.cv.getContext('2d'), img = g.createImageData(W, H);
    for (let y = 0; y < H; y++) img.data.set(P.buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);   // GL rows are bottom-up
    g.putImageData(img, 0, 0); return P.cv.toDataURL('image/png');
  },
  // ---------------- v43 live model (customization screen): one persistent rig, re-rendered on change / drag ----------------
  // s: portrait spec + { yaw (rad), zoom 0 = full body .. 1 = head }. Draws into a 2D canvas, so nothing touches the page's 3D layer.
  liveDraw(cv, s) {
    if (!this.supported() || PM.failed || !PM.ready) return false;
    const R = this.renderer(), W = cv.width, H = cv.height; let L = this._lv;
    if (!L || L.W !== W || L.H !== H) {
      this.liveRelease(); const scene = new THREE.Scene(), world = new THREE.Group(); world.matrixAutoUpdate = false; world.matrix.set(1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1); scene.add(world); scene.environment = this.env;
      scene.add(new THREE.HemisphereLight(0xdfeaff, 0x2a2440, 0.55)); const key = new THREE.DirectionalLight(0xfff3e0, 2.0); key.position.set(30, 40, 25); scene.add(key);
      const rim = new THREE.DirectionalLight(0xc9b8ff, 1.1); rim.position.set(-25, 20, -30); scene.add(rim); const fill = new THREE.DirectionalLight(0xffe2b8, 0.5); fill.position.set(25, -30, 8); scene.add(fill);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.7, 48), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false })); disc.position.set(0, 0.002, 0); disc.rotation.x = -Math.PI / 2; scene.add(disc);
      const rt = new THREE.WebGLRenderTarget(W, H, { samples: R.capabilities.isWebGL2 ? 4 : 0 }); rt.texture.encoding = THREE.sRGBEncoding;
      L = this._lv = { W, H, scene, world, rt, cam: new THREE.PerspectiveCamera(26, W / H, 0.05, 60), buf: new Uint8Array(W * H * 4), img: null, key: '', rig: null };
    }
    const key = this.portraitKey(Object.assign({}, s, { size: 999 })) + '|' + APPEAR.ver + '|' + (s.away ? 'A' : '');
    if (L.key !== key) {
      if (L.rig) { L.world.remove(L.rig.root); PM.release(L.rig); L.rig = null; }
      const light = RN.isLight ? RN.isLight(s.c1 || '#333') : false, c1 = s.away ? '#f4f4f4' : (s.c1 || '#3b4a6b'), c2 = s.c2 || '#ffffff', numC = s.away ? (s.c1 || '#222') : light ? '#111111' : (c2 !== c1 ? c2 : '#ffffff');
      const p = { team: 'O', slot: 'PORT', role: s.pos || 'WR', pos: s.pos, num: s.num, name: s.name, hin: s.hin || 73, w: s.w || 210, ap: s.ap >>> 0, lefty: !!s.lefty, x: 0, y: 0, z: 0, vx: 0, vy: 0, face: [1, 0], anim: 0, isUser: true,
        uni: { jersey: c1, num: numC, pants: s.away ? (s.c1 || '#ddd') : (c2 || '#dddddd'), helmet: s.c1 || '#3b4a6b', stripe: c2, socks: s.away ? '#f4f4f4' : c1 } };
      const S = { setup: { level: 'college' }, P: [p], t: 0, phase: 'post', kind: 'portrait', ball: { st: 'dead' }, engs: [], ev: { assists: [] } };
      const ch = this.build(p, S), rig = PM.instance(ch, 0); PM.setDetail(rig, true); L.world.add(rig.root);
      const sc = (p.hin / 36) / PM.height(), X = { px: 0, py: 0, pz: 0, c: 1, s: 0, sc, sole: PM.meta.sole, yaw: 0, dt: 1 / 60 };
      for (let i = 0; i < 4; i++) A3.pose(ch, rig, S, X);
      L.rig = rig; L.sc = sc; L.top = p.hin / 36; L.key = key;
    }
    const yaw = (s.yaw || 0) - 0.32, z = U.clamp(s.zoom || 0, 0, 1), top = L.top;
    L.rig.root.matrix.compose(new THREE.Vector3(0, 0, 0), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), yaw), new THREE.Vector3(L.sc, L.sc, L.sc)); L.rig.root.matrixWorldNeedsUpdate = true;
    const ez = z * z * (3 - 2 * z), dist = U.lerp(top * 3.3, 1.75, ez), ly = U.lerp(top * 0.44, top * 0.885, ez), cy = U.lerp(top * 0.55, top * 0.9, ez);
    L.cam.position.set(dist * 0.96, cy, dist * 0.28); L.cam.lookAt(0, ly, 0); L.cam.updateMatrixWorld();
    const prevRT = R.getRenderTarget(); R.setRenderTarget(L.rt); R.setClearColor(0x000000, 0); R.clear(); R.render(L.scene, L.cam); R.readRenderTargetPixels(L.rt, 0, 0, W, H, L.buf); R.setRenderTarget(prevRT);
    const g = cv.getContext('2d'); if (!L.img || L.img.width !== W) L.img = g.createImageData(W, H);
    for (let y = 0; y < H; y++) L.img.data.set(L.buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
    g.putImageData(L.img, 0, 0); return true;
  },
  liveRelease() { const L = this._lv; if (!L) return; if (L.rig) { L.world.remove(L.rig.root); PM.release(L.rig); } if (L.rt) L.rt.dispose(); this._lv = null; },
  // ---------------- posing: js/anim3d.js (A3) builds the skeleton pose from the game state ----------------
  sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; },
  // ---------------- per-frame ----------------
  show(h, on) { if (h.shown === on) return; h.shown = on; h.ov.style.display = on ? '' : 'none'; if (this.owner === h) h.gl.style.display = on ? '' : 'none'; },
  hide(cv) { const h = this.hosts.get(cv); if (h) this.show(h, false); },
  visible(cv) { if (!cv.isConnected || cv.classList.contains('hidden')) return false; if (cv.checkVisibility) return cv.checkVisibility({ visibilityProperty: true, opacityProperty: false }); return cv.getClientRects().length > 0; },
  // watchdog: a host's layers are only on screen while its canvas is; a host whose canvas is gone, or has been
  // hidden for 3 s (title screen left, match closed to the career hub), is released and rebuilt on demand
  watch() {
    if (this._watch) return; const tick = () => {
      const now = performance.now();
      for (const [cv, h] of this.hosts) {
        if (this.visible(cv)) { h.off = 0; continue; }
        this.show(h, false); h.off = h.off || now;
        if (!cv.isConnected || now - h.off > 3000) this.release(cv);
      }
      this._watch = this.hosts.size ? setTimeout(tick, 250) : 0;
    };
    this._watch = setTimeout(tick, 250);   // v52: four checks a second (was every display frame — a style query per frame during play and in menus)
  },
  release(cv) {
    const h = this.hosts.get(cv); if (!h) return; this.hosts.delete(cv); if (this.cur === h) this.cur = null;
    for (const ch of h.chars.values()) this.drop(ch, h, true); h.chars.clear();
    h.ball = null; h.scene.clear(); h.R.renderLists.dispose();   // drop the renderer's references to this scene's objects
    if (this.owner === h) { h.gl.remove(); this.owner = null; }
    h.ov.remove();
  },
  render(S, M) {
    if (!RN.cv || !RN.cv.isConnected || !RN.cv.parentNode) return null;   // a canvas that has left the page (title play's last tick) has nothing to draw into
    const t0 = performance.now(), h = this.host(RN.cv); this.cur = h; this.attach(h); h.dt = h.lastT ? U.clamp((t0 - h.lastT) / 1000, 0.001, 0.1) : 0.016; h.lastT = t0; this.show(h, true); h.off = 0; this.fit(h); this.camera(h);
    const c = RN.cam, seen = new Set(); let tris = 0, n = 0, nd = 0;
    // triangle budget: full detail only for the NEAR closest players (inside 34 yd); everyone else uses the lighter mesh
    this.govern(t0); const NEAR = this.nearCount(), dist = new Map();
    for (const p of S.P) dist.set(p, RN.dep(p.x, p.y));
    const order = S.P.filter((p) => dist.get(p) >= 0.8 && dist.get(p) <= 110).sort((a, b) => dist.get(a) - dist.get(b)), rank = new Map(order.map((p, i) => [p, i]));
    // view-frustum test per character (skinned meshes have no usable static bounds): off-screen players are neither posed nor drawn
    const F = this._fr || (this._fr = { f: new THREE.Frustum(), m: new THREE.Matrix4(), s: new THREE.Sphere(), v: new THREE.Vector3() });
    F.m.multiplyMatrices(h.cam.projectionMatrix, h.cam.matrixWorldInverse); F.f.setFromProjectionMatrix(F.m);
    for (const p of order) {
      const d = dist.get(p);
      const k = this.key(p, S); seen.add(k);
      // a new play hands us new player objects; the rig is kept as long as the man is the same (identity, uniform, build)
      let ch = h.chars.get(k); const id = this._idc.get(p) || this._idc.set(p, this.ident(p, S)).get(p);
      if (!ch || ch.id !== id) { if (ch) this.drop(ch, h, true); ch = this.build(p, S); ch.id = id; h.chars.set(k, ch); }
      if (ch.p !== p) { ch.p = p; ch.prev = null; if (ch.err) { ch.err = null; if (ch.rig) { h.world.remove(ch.rig.root); ch.rig = null; } } }   // a failed man gets a fresh attempt every play
      // level of detail: the nearest players get the full template, the rest the decimated set (same skeleton and morphs)
      // v31: and only when the man is big enough on screen for the extra triangles to show (projected height in device
      // pixels); a far-detail man under LOD_PX (110 device px) tall looks the same (measured: <0.35% of pixels differ, PSNR ~38 dB at 720p, no change at 1080p+) and costs a quarter of the geometry and shadow work
      const want = d < 34 && rank.get(p) < NEAR && this.pxTall(p, d, h) >= this.LOD_PX ? 0 : 1;
      // every man gets his far-detail rig at once (cheap, and nobody is ever drawn as a placeholder); full-detail
      // upgrades for the nearest players are spread over frames
      if (this.ready(ch) && !ch.err) {
        try { if (!ch.built[1]) ch.built[1] = this.assemble(ch, 1); if (!want && !ch.built[0] && this.budget(t0)) ch.built[0] = this.assemble(ch, 0); }
        catch (e) { ch.err = e; console.error('3D player could not be built', p.name, p.num, e); }
      }
      const use = ch.err ? null : ch.built[want] || ch.built[1 - want];
      if (!use) { if (ch.rig) { h.world.remove(ch.rig.root); ch.rig = null; } continue; }
      if (use.lod === 0) PM.setDetail(use, d < 22);
      if (ch.rig !== use) { if (ch.rig) h.world.remove(ch.rig.root); ch.rig = use; h.world.add(use.root); }
      F.s.center.set(p.x, Math.max(0, p.z || 0) + 1.0, p.y); F.s.radius = 1.7;   // game (x, y, z) -> three (x, z, y)
      const vis = F.f.intersectsSphere(F.s); use.root.visible = vis; if (!vis) { ch.sm = null; continue; }
      if (use.lod === 0) nd++;
      try { this.place(ch, p, S, h); n++; } catch (e) { ch.err = e; use.root.visible = false; console.error('3D player pose failed', p.name, p.num, e); }
    }
    for (const [k, ch] of h.chars) if (!seen.has(k)) { if (ch.rig) { h.world.remove(ch.rig.root); ch.rig = null; } if (!S.P.includes(ch.p)) { this.drop(ch, h, true); h.chars.delete(k); } }
    this.ball(S, h);
    this.flags(S, h);
    this.light(h, M); this.shadows(h, c);
    const tR = performance.now(); h.R.render(h.scene, h.cam); this.frameOK();
    this.stats = { chars: n, near: nd, tris, calls: h.R.info.render.calls, ms: performance.now() - t0, renderMs: performance.now() - tR, tri: h.R.info.render.triangles, shadows: h.sun.castShadow, shadowMap: h.sun.shadow.mapSize.x, q: this.gov.q, mode: this.mode() };
    return h;
  },
  LOD_PX: 110,
  pxTall(p, d, h) { const c = RN.cam; return c && c.F ? ((p.hin || 73) / 36) * c.F * (h.dpr || 1) / Math.max(0.8, d) : 1e9; },   // same projection as RN.proj
  // building geometry is spread over frames: at most ~12 ms of new meshes per frame
  budget(t0) { return performance.now() - t0 < 10; },
  ready(ch) { if (!PM.ready) PM.load(); return PM.ready; },
  _X: { px: 0, py: 0, pz: 0, c: 1, s: 0, sc: 1, sole: 0, yaw: 0, dt: 0.016 }, _pos: null, _rot: null, _scl: null, _zAx: null,
  place(ch, p, S, h) {
    const r = ch.rig; if (!r) return;
    // height by scale (listed height); build and weight come from the template morphs, not from stretching
    const hin = p.hin || 73, sc = (hin / 36) / PM.height(), yaw = Math.atan2(p.face[1], p.face[0]), X = this._X;
    X.px = p.x; X.py = p.y; X.pz = Math.max(0, p.z || 0); X.c = Math.cos(yaw); X.s = Math.sin(yaw); X.sc = sc; X.sole = PM.meta.sole; X.yaw = yaw; X.dt = h.dt;
    A3.pose(ch, r, S, X);
    if (!this._pos) { this._pos = new THREE.Vector3(); this._rot = new THREE.Quaternion(); this._scl = new THREE.Vector3(); this._zAx = new THREE.Vector3(0, 0, 1); }
    r.root.matrix.compose(this._pos.set(p.x, p.y, X.pz), this._rot.setFromAxisAngle(this._zAx, yaw + (ch.yawOff || 0)), this._scl.set(sc, sc, sc));
    r.root.matrixWorldNeedsUpdate = true;
    if (!r.root.parent) h.world.add(r.root);
    if (r.drv) PM.drive(r, p, S, ch.sm, h.dt, S.t);   // correctives, hand poses, cloth response
  },
  _idc: new WeakMap(),
  ident(p, S) { return [JSON.stringify(this.uniOf(p)), p.num, p.ap, p.name, p.role, p.pos, p.slot, p.team, p.w, p.hin, (S.setup && S.setup.level) || ''].join('|'); },
  // remove a character's rigs from the scene and free what is his alone (skeleton bone texture, colour buffer, per-player materials)
  drop(ch, h, dispose) { for (const k in ch.built) { const r = ch.built[k]; if (!r) continue; if (r.root.parent) r.root.parent.remove(r.root); if (dispose) PM.release(r); } if (dispose) ch.built = {}; ch.rig = null; },
  // the football: held balls ride in the carrier's hand, passes and kicks fly on their arc with a spiral
  // the football: regulation prolate shape (about 28 cm tip to tip, 18 cm across), pebbled leather in four panels with
  // seams, a lace with 8 cross-stitches, and the white stripes college / high-school balls carry (NFL balls have none)
  footballTex(stripes) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const g = cv.getContext('2d');
    // u runs tip to tip, v around the ball (lathe UVs)
    g.fillStyle = '#5a2a14'; g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 9000; i++) { const x = Math.random() * 512, y = Math.random() * 256, s = Math.random(); g.fillStyle = s < 0.5 ? 'rgba(0,0,0,0.13)' : 'rgba(255,200,150,0.07)'; g.fillRect(x, y, 1.6, 1.6); }   // pebble grain
    g.strokeStyle = 'rgba(25,10,4,0.85)'; g.lineWidth = 2.2;
    for (const v of [0, 64, 128, 192]) { g.beginPath(); g.moveTo(0, v + 0.5); g.lineTo(512, v + 0.5); g.stroke(); }   // four panel seams
    if (stripes) { g.fillStyle = '#f3efe6'; for (const u of [0.235, 0.765]) g.fillRect(u * 512 - 9, 0, 18, 256); }
    // the lace sits over one seam, along the middle half of the ball
    g.fillStyle = '#f4f2ec'; g.fillRect(150, 58, 212, 12);
    for (let k = 0; k < 8; k++) { const x = 168 + k * 25; g.fillRect(x, 46, 7, 36); }
    g.fillStyle = 'rgba(0,0,0,0.25)'; for (let k = 0; k < 8; k++) g.fillRect(168 + k * 25 + 7, 46, 1.5, 36);
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
  },
  ball(S, h) {
    if (!this._ball) {
      const L = 0.14, R = 0.086, pts = [];   // half-length, max radius
      for (let i = 0; i <= 24; i++) { const x = -L + (2 * L * i) / 24, t = Math.abs(x) / L; pts.push(new THREE.Vector2(Math.max(0.002, R * Math.pow(1 - t * t, 0.78)), x)); }
      const g = new THREE.LatheGeometry(pts, 32); g.rotateZ(-Math.PI / 2);   // long axis -> x
      this._ballMats = { nfl: new THREE.MeshStandardMaterial({ map: this.footballTex(false), roughness: 0.62, metalness: 0 }), ncaa: new THREE.MeshStandardMaterial({ map: this.footballTex(true), roughness: 0.62, metalness: 0 }) };
      const ball = new THREE.Mesh(g, this._ballMats.ncaa); ball.castShadow = true;
      ball.frustumCulled = false; ball.matrixAutoUpdate = false; this._ball = ball;
    }
    const b = S.ball, ball = h.ball || (h.ball = this._ball.clone()); if (ball.parent !== h.world) h.world.add(ball);
    ball.material = (S.setup && S.setup.level) === 'nfl' ? this._ballMats.nfl : this._ballMats.ncaa;   // never loses its material between scenes
    let pos = new THREE.Vector3(b.x, b.y, Math.max(0.1, b.z || 0.1)), q = new THREE.Quaternion();
    const H = b.holder && (b.st === 'held' || b.st === 'dead') ? h.chars.get(this.key(b.holder, S)) : null;
    if (H && H.rig && H.rig.root.visible) { const hand = H.rig.bones[H.p && H.p.lefty ? 'handR' : 'handL'] || H.rig.bones.handL; /* v52: the anatomical right hand is the +y ('L') rig in the mirrored 3D view (see anim3d bh) */ hand.updateMatrixWorld(true); const v = new THREE.Vector3(0.03, 0, -0.06).applyMatrix4(hand.matrixWorld); pos = v.applyMatrix4(h._wInv || (h._wInv = h.world.matrix.clone().invert()));   /* v52: the world matrix is constant — inverted once per host */ q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.atan2(b.holder.face[1], b.holder.face[0])); }
    else if (b.st === 'air' && (b.vx || b.vy)) { const v = new THREE.Vector3(b.vx || 0, b.vy || 0, b.vz || 0).normalize(); q.setFromUnitVectors(new THREE.Vector3(1, 0, 0), v); q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (S.t || 0) * 30)); }
    if (H && b.holder.bob != null) { const k = ((S.t || 0) - b.holder.bob) * 11; pos.z += 0.11 * Math.abs(Math.sin(k)); q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(k) * 0.9)); }   // juggled
    else if ((b.st === 'lat' || b.st === 'loose') && (b.vx || b.vy || b.vz)) { const sp = Math.hypot(b.vx || 0, b.vy || 0, b.vz || 0); if (sp > 0.4) { q.setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(b.vx || 0, b.vy || 0, b.vz || 0).normalize()); q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (S.t || 0) * (b.st === 'loose' ? 14 : 8))); } }
    // a change of hands (handoff, catch, pickup) never teleports the ball: blend from where it was drawn over ~0.16 s
    const bt = S.t || 0, hk = b.holder || null;
    if (h._bHold !== hk) { if (h._bPos && h._bT != null && bt >= h._bT && bt - h._bT < 0.2 && h._bPos.distanceTo(pos) < 3.5) { h._bFrom = h._bPos.clone(); h._bQ = h._bQc.clone(); h._bBl = bt; } h._bHold = hk; }
    if (h._bFrom && h._bBl != null) { const k = (bt - h._bBl) / 0.16; if (k >= 0 && k < 1) { const e = k * k * (3 - 2 * k); pos.lerpVectors(h._bFrom, pos, e); q.slerpQuaternions(h._bQ, q, e); } else h._bFrom = null; }
    (h._bPos || (h._bPos = new THREE.Vector3())).copy(pos); (h._bQc || (h._bQc = new THREE.Quaternion())).copy(q); h._bT = bt;
    ball.matrix.compose(pos, q, new THREE.Vector3(1, 1, 1)); ball.matrixWorldNeedsUpdate = true;
    ball.visible = !S.noBall && b.st !== 'gone';
  },
  // penalty flags: a weighted yellow cloth thrown by the official, fluttering on its arc, then lying bunched on the turf
  flagPos(f, t) {   // game coords of a thrown flag at time t (null before it's thrown)
    const k = (t - f.t0) / f.T; if (k < 0) return null; const e = Math.min(1, k);
    return { x: U.lerp(f.fx, f.tx, e), y: U.lerp(f.fy, f.ty, e), z: Math.max(0.03, U.lerp(f.fz, 0.03, e) + 4 * 1.4 * e * (1 - e)), k: e, fly: k < 1 };
  },
  flags(S, h) {
    const L = S.flagObjs || [], pool = h.flagM || (h.flagM = []);
    if (!this._flagGeo) {
      const g = new THREE.PlaneGeometry(0.55, 0.55, 4, 4); this._flagGeo = g; this._flagBase = Float32Array.from(g.attributes.position.array);
      this._flagMat = new THREE.MeshStandardMaterial({ color: 0xffcc00, roughness: 0.7, side: THREE.DoubleSide, emissive: 0x554000 });
      this._flagW = new THREE.SphereGeometry(0.045, 8, 6);
    }
    while (pool.length < L.length) { const m = new THREE.Group(), cl = new THREE.Mesh(this._flagGeo.clone(), this._flagMat), w = new THREE.Mesh(this._flagW, this._flagMat); w.position.set(0, -0.18, 0); cl.castShadow = true; m.add(cl, w); m.userData.cl = cl; pool.push(m); }
    const t = S.t || 0;
    pool.forEach((m, i) => {
      const f = L[i], P = f && this.flagPos(f, t);
      if (!P) { if (m.parent) m.parent.remove(m); return; }
      if (m.parent !== h.world) h.world.add(m);
      m.position.set(P.x, P.y, P.z);
      const pos = m.userData.cl.geometry.attributes.position, a = pos.array, base = this._flagBase;
      if (P.fly) {   // tumbling, cloth streaming behind the weight
        m.rotation.set(t * f.spin, t * f.spin * 0.6, t * 3);
        for (let j = 0; j < a.length; j += 3) { const u = base[j], v = base[j + 1]; a[j] = u; a[j + 1] = v; a[j + 2] = Math.sin(t * 22 + u * 9 + v * 5) * 0.05 * (v + 0.2); }
      } else {   // landed: flat and a little bunched, weight on top
        m.rotation.set(0, 0, f.spin);
        for (let j = 0; j < a.length; j += 3) { const u = base[j], v = base[j + 1]; a[j] = u * 0.85; a[j + 1] = v * 0.7; a[j + 2] = 0.02 * Math.abs(Math.sin(u * 13 + v * 7)); }
      }
      pos.needsUpdate = true;
    });
  },
  drawn(p, S) { const h = this.hosts.get(RN.cv), ch = h && h.chars.get(this.key(p, S)); return !!(ch && ch.rig && ch.p === p && ch.rig.root.visible); },
  // nameplates (back of the jersey is on the model) and the user's marker stay on the 2D overlay
  labels(S, h) {
    const g = h.og, me = RN.meOf(S); if (!me) return; const s = RN.proj(me.x, me.y, (me.hin || 73) / 36 + 0.45); if (!s || RN._rp) return;
    g.fillStyle = 'rgba(61,220,132,0.95)'; g.beginPath(); g.moveTo(s.x, s.y + 6); g.lineTo(s.x - 7, s.y - 5); g.lineTo(s.x + 7, s.y - 5); g.closePath(); g.fill();
  },
};
