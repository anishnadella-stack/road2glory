'use strict';
// =====================================================================================
//  PM — shared player-model system. One Blender-built template (js/assets/player.glb, made by
//  tools/blender/*.py from the CC0 MakeHuman base mesh) is instanced for EVERY player on the field.
//  Per player: build morphs (lineman / power / lean) from position and listed weight, face morphs and
//  skin/brow/lip/beard colours from the player's appearance seed, a skeleton whose joints follow the
//  morphs, and uniform textures painted into the template's UV layout.
// =====================================================================================
const PM = {
  ready: false, loading: null, meta: null, parts: {}, parts1: {}, order: null, masks: null, failed: false,
  base: (() => { try { const s = document.currentScript && document.currentScript.src; return s ? s.slice(0, s.lastIndexOf('/') + 1) : ''; } catch (e) { return ''; } })(),
  // The improved (v20 Blender) model is the only player model. A model that fails these checks is refused with a visible
  // notice (P3D.notice) instead of being drawn wrong or silently replaced. Mirrors js/assets/asset-manifest.json.
  REQUIRE: { id: 'rtg-player-v20-blender', metaVersion: 1, sourceIncludes: 'Blender', bones: 21,
    parts: ['armsleeves', 'belt', 'body', 'chincup', 'cleats', 'eyes', 'gloves', 'helmet', 'jersey', 'mask0', 'mask1', 'mask2', 'pants', 'socks', 'straps', 'visor'],
    lod1Parts: ['armsleeves', 'body', 'cleats', 'gloves', 'helmet', 'jersey', 'mask', 'pants', 'socks'], morphs: ['african', 'asian', 'brow', 'jaw', 'lean', 'lineman', 'long', 'nose', 'power'] },
  validate(meta) {
    const Q = this.REQUIRE, bad = [];
    if (!meta || meta.version !== Q.metaVersion) bad.push('model metadata version ' + (meta && meta.version));
    if (meta && !String(meta.source || '').includes(Q.sourceIncludes)) bad.push('model is not the Blender-built template');
    if (!this.order || this.order.length !== Q.bones) bad.push('skeleton has ' + (this.order ? this.order.length : 0) + ' bones, expected ' + Q.bones);
    for (const n of Q.parts) if (!this.parts[n]) bad.push('missing part ' + n);
    for (const n of Q.lod1Parts) if (!this.parts1[n]) bad.push('missing far-detail part ' + n);
    const dict = this.parts.body && this.parts.body.dict; for (const k of Q.morphs) if (!dict || dict[k] == null) bad.push('missing body shape ' + k);
    return bad;
  },
  retry() { this.failed = false; this.failReason = ''; this.loading = null; this.ready = false; this.parts = {}; this.parts1 = {}; this.order = null; return this.load(); },
  load() {
    if (this.ready || this.loading || this.failed || typeof THREE === 'undefined' || !THREE.GLTFLoader) return this.loading;
    const tryDir = async (dir) => { const r = await fetch(dir + 'player.json'); if (!r.ok) throw new Error('no meta'); return [dir, await r.json()]; };
    this.loading = (async () => {
      let dir, meta;
      try { [dir, meta] = await tryDir(this.base + 'assets/'); } catch (e) { [dir, meta] = await tryDir(this.base); }   // folder build / flat GitHub build
      // a model file is fetched whole, or (GitHub Pages build) as numbered parts that are joined before parsing
      const bytes = async (f) => {
        const r = await fetch(dir + f); if (r.ok) return r.arrayBuffer();
        const parts = []; for (let i = 0; i < 8; i++) { const q = await fetch(dir + f + '.' + i); if (!q.ok) break; parts.push(new Uint8Array(await q.arrayBuffer())); }
        if (!parts.length) throw new Error('missing ' + f);
        const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out.buffer;
      };
      const get = async (f) => { const buf = await bytes(f); return new Promise((res, rej) => new THREE.GLTFLoader().parse(buf, dir, res, rej)); };
      const [gltf, g1] = await Promise.all([get('player.glb'), get('player_lod1.glb').catch(() => null)]);
      if (g1) g1.scene.traverse((o) => { if (o.isSkinnedMesh) this.parts1[o.name.replace('_lod1', '')] = { geo: o.geometry, dict: o.morphTargetDictionary || {}, order: o.skeleton.bones.map((b) => b.name) }; });
      this.eyeTex = new THREE.TextureLoader().load(dir + 'eye.png'); this.eyeTex.encoding = THREE.sRGBEncoding; this.eyeTex.flipY = false;
      gltf.scene.traverse((o) => {
        if (!o.isSkinnedMesh) return;
        if (!this.order) this.order = o.skeleton.bones.map((b) => b.name);
        this.parts[o.name] = { geo: o.geometry, dict: o.morphTargetDictionary || {} };
      });
      const bg = this.parts.body.geo; this.masks = bg.attributes.color ? bg.attributes.color : null; if (this.masks) bg.deleteAttribute('color');
      const bad = this.validate(meta); if (bad.length) throw new Error('player model failed validation: ' + bad.slice(0, 3).join('; '));
      this.meta = meta; this.ready = true; if (typeof P3D !== 'undefined') P3D.notice(null);
    })().catch((e) => { console.error('player model unavailable', e); this.failed = true; this.failReason = String(e && e.message || e); this.loading = null; if (typeof P3D !== 'undefined') P3D.notice('The 3D player models could not be loaded (' + this.failReason + ').'); });
    return this.loading;
  },
  // ---------------- per-player shape ----------------
  BUILD: { QB: { power: 0.15, lean: 0.12 }, RB: { power: 0.72 }, FB: { power: 0.6, lineman: 0.3 }, WR: { lean: 0.72 }, TE: { power: 0.5, lineman: 0.28 },
           OL: { lineman: 1 }, OT: { lineman: 0.95 }, OG: { lineman: 1 }, C: { lineman: 0.9 }, DL: { lineman: 1, power: 0.15 }, DT: { lineman: 1, power: 0.2 }, DE: { power: 0.7, lineman: 0.3 },
           LB: { power: 0.82, lineman: 0.08 }, CB: { lean: 0.82 }, S: { lean: 0.45, power: 0.25 }, DB: { lean: 0.7 }, K: { lean: 0.45 }, P: { lean: 0.35 } },
  WEIGHT: { QB: 222, RB: 215, FB: 245, WR: 200, TE: 252, OL: 312, OT: 315, OG: 315, C: 305, DL: 300, DT: 305, DE: 268, LB: 238, CB: 192, S: 206, DB: 198, K: 195, P: 210 },
  role(p) { const r = String(p.role || p.pos || p.slot || '').toUpperCase(); return this.BUILD[r] ? r : /^(LT|RT)/.test(p.slot || '') ? 'OT' : /^(LG|RG)/.test(p.slot || '') ? 'OG' : /^(RB|HB)/.test(r) ? 'RB' : /^(X|Z|SL|WR)/.test(r) ? 'WR' : 'QB'; },
  hash(n) { let x = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; },
  weights(p, A, seed) {
    const r = this.role(p), w = Object.assign({ lineman: 0, power: 0, lean: 0 }, this.BUILD[r]);
    const d = ((p.w || this.WEIGHT[r]) - this.WEIGHT[r]) / 40;           // heavier or lighter than the position norm
    if (d > 0) { w.lineman += d * 0.45; w.lean = Math.max(0, w.lean - d * 0.5); } else { w.lean += -d * 0.55; w.lineman = Math.max(0, w.lineman + d * 0.4); }
    const h = (k) => this.hash(seed * 31 + k);
    w.power += (h(1) - 0.5) * 0.25;
    const si = A.skinI != null ? A.skinI : 2;
    w.african = U.clamp((si - 2.2) / 3, 0, 0.95); w.asian = si <= 2 && h(2) < 0.1 ? 0.75 : 0;
    for (const [k, i] of [['jaw', 3], ['long', 4], ['nose', 5], ['brow', 6]]) w[k] = -0.45 + h(i) * 1.35;
    for (const k of ['lineman', 'power', 'lean']) w[k] = U.clamp(w[k], 0, 1.25);
    return w;
  },
  joints(w) {
    const M = this.meta, J = {};
    for (const b in M.joints) { const v = M.joints[b].slice(); for (const k in w) { const d = M.jointKeys[k] && M.jointKeys[k][b]; if (d && w[k]) { v[0] += d[0] * w[k]; v[1] += d[1] * w[k]; v[2] += d[2] * w[k]; } } J[b] = v; }
    J.toeL = J.toeL || J.footL; J.toeR = J.toeR || J.footR; J.handEndL = J.handEndL || J.handL; J.handEndR = J.handEndR || J.handR;
    return J;
  },
  // ---------------- materials / textures ----------------
  mats: new Map(),
  ENV: { skin: 0.35, fab: 0.45, jm: 0.45, helm: 0.55, pl: 0.6, eyes: 0.8, visor: 1 },
  mat(key, make) { let m = this.mats.get(key); if (!m) { m = make(); const k = key.split('|')[0]; if (m.isMeshStandardMaterial && this.ENV[k] != null) m.envMapIntensity = this.ENV[k]; m.userData.key = key; this.mats.set(key, m);
      if (this.OWN[k] && m.map && m.map.userData.key) this.use(m.map.userData.key); } if (this._track) this._track.push(key); return m; },
  // reference counts for per-player resources (skin material with his face colours, his jersey material and its 1024px
  // name/number texture). Team-level materials are few and stay cached; these are freed when the last rig using them goes.
  OWN: { skin: 1, skinF: 1, jm: 1, jt: 1, far: 1 }, rc: new Map(),
  use(key) { if (this.OWN[key.split('|')[0]]) this.rc.set(key, (this.rc.get(key) || 0) + 1); },
  unuse(key) {
    if (!this.rc.has(key)) return; const n = this.rc.get(key) - 1; if (n > 0) { this.rc.set(key, n); return; }
    this.rc.delete(key); const m = this.mats.get(key); this.mats.delete(key); if (!m) return;
    if (m.isTexture || key.startsWith('far|')) { m.dispose(); return; }   // a far copy shares its source's texture
    const mk = m.map && m.map.userData.key; m.dispose(); if (mk && this.OWN[mk.split('|')[0]]) this.unuse(mk);
  },
  // free one rig: its skeleton's bone texture, the body's own colour buffer, and its share of per-player materials
  release(rig) {
    if (!rig || rig.freed) return; rig.freed = true; rig.skel.dispose();
    const b = rig.parts.body; if (b && b.geometry.userData.own) { const g = b.geometry; g.attributes = { color: g.attributes.color }; g.index = null; g.morphAttributes = {}; g.dispose(); }
    for (const k of rig.keys || []) this.unuse(k);
  },
  col(c) { try { return new THREE.Color(c); } catch (e) { return new THREE.Color('#888'); } },
  aniso() { return this._an || (this._an = (P3D.hosts.values().next().value || { R: { capabilities: { getMaxAnisotropy: () => 4 } } }).R.capabilities.getMaxAnisotropy()); },
  canvasTex(w, h, paint) { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.userData.key = this._texKey; t.encoding = THREE.sRGBEncoding; t.flipY = false; t.anisotropy = Math.min(8, this.aniso()); return t; },   // glTF UVs: origin top-left
  // fabric micro-normal (knit for jerseys/pants), tiled
  knit() {
    if (this._knit) return this._knit; const N = 128, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), img = g.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4, a = Math.sin(x / N * Math.PI * 32 + (Math.floor(y / 4) % 2) * 1.6), b = Math.sin(y / N * Math.PI * 32); img.data[i] = 128 + a * 34; img.data[i + 1] = 128 + b * 26; img.data[i + 2] = 255; img.data[i + 3] = 255; }
    g.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(36, 36); this._knit = t; return t;
  },
  // jersey UV layout (tools/blender/equipment.py uv_jersey): torso island u 0..1 (front centre .25, back centre .75), v 0..0.68;
  // sleeve islands v .71..0.99 along the arm, u .02..48 (left) and .52..98 (right), shoulder top at the island centre.
  // The game world is mirrored when it is handed to three.js, so text is painted mirrored.
  jerseyTex(uni, num, name, lvl) {
    const key = ['jt', uni.jersey, uni.num, uni.stripe, uni.numOutline, num, name || '', lvl].join('|');
    this._texKey = key; return this.mat(key, () => this.canvasTex(1024, 1024, (g, W, H) => {
      g.fillStyle = uni.jersey; g.fillRect(0, 0, W, H);
      const Y = (v) => (1 - v) * H, X = (u) => u * W;
      const text = (u, v, s, txt, size, wfac) => { g.save(); g.translate(X(u), Y(v)); g.scale(-wfac * s, s); g.font = `700 ${size}px Oswald, 'Arial Narrow', Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
        g.lineWidth = size * 0.12; g.strokeStyle = uni.numOutline || uni.stripe || '#000'; g.strokeText(txt, 0, 0); g.fillStyle = uni.num; g.fillText(txt, 0, 0); g.restore(); };
      g.fillStyle = uni.trim || uni.stripe || uni.num; g.fillRect(0, Y(0.712), W, Y(0.684) - Y(0.712));   // collar/cuff trim band (hem faces map here)
      // regulation numerals (NCAA 1-4-5-c / NFHS 1-5-1): at least 8 in front, 10 in back. 1 px ~ 1.1 mm on this layout
      text(0.25, 0.345, 1, String(num), 258, 0.84);                        // front ~8.2 in
      text(0.75, 0.37, 1, String(num), 312, 0.84);                         // back ~9.9 in
      if (name && lvl !== 'hs') text(0.75, 0.535, 1, String(name).toUpperCase().slice(0, 12), 44, 0.9);
      for (const x0 of [0.02, 0.52]) {
        g.fillStyle = uni.stripe || uni.num;
        for (const [v0, v1] of [[0.905, 0.922], [0.934, 0.951]]) g.fillRect(X(x0), Y(v1), X(0.46), Y(v0) - Y(v1));   // straight sleeve stripes
        if (lvl !== 'hs') text(x0 + 0.25, 0.8, -1, String(num), 60, 0.9);   // sleeve island runs down the arm: the TV number is painted turned 180 degrees                                                // TV numbers on the shoulder
      }
    }));
  },
  pantsTex(uni) {
    const key = 'pt|' + uni.pants + '|' + (uni.pstripe || '');
    return this.mat(key, () => this.canvasTex(512, 256, (g, W, H) => { g.fillStyle = uni.pants; g.fillRect(0, 0, W, H);
      if (uni.pstripe) { g.fillStyle = uni.pstripe; for (const u of [0.375, 0.625]) g.fillRect(u * W - 7, 0, 14, H); } }));
  },
  helmetTex(uni) {
    const key = 'ht|' + uni.helmet + '|' + (uni.stripe || '');
    return this.mat(key, () => this.canvasTex(512, 256, (g, W, H) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
      const st = uni.stripes && uni.stripes.length ? uni.stripes : uni.stripe ? [uni.stripe] : [];
      st.forEach((s, i) => { g.fillStyle = s; g.fillRect(W / 2 - st.length * 9 + i * 18, 0, 16, H); }); }));
  },
  fabric(key, color, map) { return this.mat('fab|' + key + '|' + color + '|' + (map ? map.uuid : ''), () => new THREE.MeshPhysicalMaterial({ color: map ? 0xffffff : this.col(color), map: map || null, roughness: 0.74, sheen: 0.35, sheenRoughness: 0.65, sheenColor: this.col(color).lerp(new THREE.Color('#ffffff'), 0.25), normalMap: this.knit(), normalScale: new THREE.Vector2(0.25, 0.25) })); },
  plain(key, color, rough, metal, extra) { return this.mat('pl|' + key + '|' + color + '|' + rough + '|' + metal, () => Object.assign(new THREE.MeshPhysicalMaterial({ color: this.col(color), roughness: rough, metalness: metal || 0 }), extra || {})); },
  // per-vertex face colours from the template masks (R lips, G brows, B beard area, A scalp)
  bodyColors(A) {
    const m = this.masks, n = m.count, out = new Float32Array(n * 3);
    const sk = this.col(A.skin).convertSRGBToLinear(), hair = this.col(A.hairC).convertSRGBToLinear(), lip = sk.clone().multiply(new THREE.Color(0.78, 0.5, 0.48));
    const beard = [0, 0.32, 0.55, 0.82, 0.95][A.beard || 0], scalp = 0.55;
    for (let i = 0; i < n; i++) {
      const L = m.getX(i) * 0.75, B = Math.min(1, m.getY(i) * 1.1), Bd = m.getZ(i) * beard, Sc = m.getW(i) * scalp;
      let r = sk.r, gg = sk.g, b = sk.b;
      r += (lip.r - r) * L; gg += (lip.g - gg) * L; b += (lip.b - b) * L;
      const hk = Math.max(B * 0.9, Bd, Sc);
      r += (hair.r - r) * hk; gg += (hair.g - gg) * hk; b += (hair.b - b) * hk;
      out[i * 3] = r; out[i * 3 + 1] = gg; out[i * 3 + 2] = b;
    }
    return new THREE.BufferAttribute(out, 3);
  },
  // ---------------- instance ----------------
  MASK: { QB: 0, WR: 0, CB: 0, S: 0, DB: 0, K: 0, P: 0, RB: 1, FB: 1, TE: 1, LB: 1, DE: 1, OL: 2, OT: 2, OG: 2, C: 2, DL: 2, DT: 2 },
  instance(ch, lod) {
    if (lod && Object.keys(this.parts1).length) return this.instanceFar(ch);
    this._track = []; const rig = this.instanceNear(ch); rig.keys = this._track.filter((k) => this.OWN[k.split('|')[0]] && !k.startsWith('jt|')); this._track = null; rig.keys.forEach((k) => this.use(k)); return rig;
  },
  instanceNear(ch) {
    const M = this.meta, p = ch.p, A = ch.A, uni = ch.uni, seed = p.ap != null ? p.ap : (p.num || 0) * 7919 + 17;
    const w = this.weights(p, A, seed), J = this.joints(w);
    const root = new THREE.Group(); root.matrixAutoUpdate = false;
    const lift = new THREE.Group(); lift.position.z = M.sole; root.add(lift);
    const bones = {}, byName = {};
    for (const b of M.bones) { const bone = new THREE.Bone(); bone.name = b; const par = M.parents[b], pj = par ? J[par] : [0, 0, 0], j = J[b]; bone.position.set(j[0] - pj[0], j[1] - pj[1], j[2] - pj[2]); (par ? bones[par] : lift).add(bone); bones[b] = bone; }
    root.updateMatrixWorld(true);
    const skel = new THREE.Skeleton(this.order.map((n) => bones[n]));
    const role = this.role(p), lvl = ch.lvl || 'college', parts = {};
    const add = (name, mat) => {
      const P = this.parts[name]; if (!P) return null;
      let geo = P.geo;
      if (name === 'body' && this.masks) { geo = new THREE.BufferGeometry(); for (const k in P.geo.attributes) geo.setAttribute(k, P.geo.attributes[k]); geo.setIndex(P.geo.index); geo.morphAttributes = P.geo.morphAttributes; geo.morphTargetsRelative = P.geo.morphTargetsRelative; geo.setAttribute('color', this.bodyColors(A)); geo.boundingSphere = P.geo.boundingSphere; geo.userData.own = true; }
      const m = new THREE.SkinnedMesh(geo, mat); m.frustumCulled = false; m.name = name;
      if (geo.morphAttributes.position) { m.morphTargetInfluences = new Array(geo.morphAttributes.position.length).fill(0); for (const k in P.dict) m.morphTargetInfluences[P.dict[k]] = w[k] || 0; }
      lift.add(m); m.bind(skel); parts[name] = m; return m;
    };
    const skinM = this.mat('skin|' + A.skin + '|' + A.hairC + '|' + (A.beard || 0) + '|' + seed, () => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.52, sheen: 0.22, sheenRoughness: 0.5, sheenColor: this.col(A.skin).lerp(new THREE.Color('#ff7a5c'), 0.5), clearcoat: 0.06, clearcoatRoughness: 0.5 }));
    add('body', skinM);
    add('eyes', this.mat('eyes', () => new THREE.MeshPhysicalMaterial({ map: this.eyeTex, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 })));
    const jm = this.mat('jm|' + [uni.jersey, uni.num, uni.stripe, p.num, p.name || '', lvl].join('|'), () => new THREE.MeshPhysicalMaterial({ map: this.jerseyTex(uni, p.num, p.name, lvl), roughness: 0.7, sheen: 0.35, sheenRoughness: 0.6, sheenColor: this.col(uni.jersey).lerp(new THREE.Color('#ffffff'), 0.2), normalMap: this.knit(), normalScale: new THREE.Vector2(0.22, 0.22), side: THREE.DoubleSide }));
    add('jersey', jm);
    add('pants', this.fabric('pants', uni.pants, this.pantsTex(uni)));
    add('belt', this.plain('belt', '#151515', 0.5, 0));
    add('socks', this.fabric('socks', uni.socks || uni.jersey));
    add('cleats', this.plain('cleat', A.cleat || '#111', 0.4, 0.02, { clearcoat: 0.4 }));
    add('gloves', this.plain('glove', A.gloves === 0 ? '#f2f2f2' : A.gloves === 1 ? '#161616' : uni.jersey, 0.58, 0));
    if (A.sleeve) add('armsleeves', this.fabric('sleeve', A.sleeve === 1 ? '#141414' : A.sleeve === 2 ? '#f0f0f0' : uni.jersey));
    add('helmet', this.mat('helm|' + uni.helmet + '|' + (uni.stripe || ''), () => new THREE.MeshPhysicalMaterial({ color: this.col(uni.helmet), map: this.helmetTex(uni), roughness: 0.28, metalness: uni.metal ? 0.55 : 0.08, clearcoat: 1, clearcoatRoughness: 0.08 })));
    const ms = this.MASK[role] != null ? this.MASK[role] : 1;
    add('mask' + ms, this.plain('mask', uni.mask || '#a7adb3', 0.32, 0.55));
    add('chincup', this.plain('cup', '#f4f4f4', 0.3, 0));
    add('straps', this.plain('strap', '#e8e8e8', 0.6, 0));
    if (A.visor) add('visor', this.mat('visor|' + A.visorC, () => new THREE.MeshPhysicalMaterial({ color: this.col(/255,170/.test(A.visorC) ? '#ff9a28' : /120,200/.test(A.visorC) ? '#7cc4ff' : '#1a1a1a'), transparent: true, opacity: 0.55, roughness: 0.05, metalness: 0.4, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false })));
    return { root, bones, skel, J, parts, w, lod: 0, detail: ['eyes', 'straps', 'chincup', 'belt', 'visor'].map((k) => parts[k]).filter(Boolean) };
  },
  // far players: decimated set (same skeleton, same build/face morphs, plain skin)
  instanceFar(ch) {
    this._track = []; const rig = this.instanceFarRaw(ch); rig.keys = this._track.filter((k) => this.OWN[k.split('|')[0]] && !k.startsWith('jt|')); this._track = null; rig.keys.forEach((k) => this.use(k)); return rig;
  },
  // far players are a few dozen pixels tall: same colours, textures and roughness, but the cheaper standard BRDF
  // (no sheen / clearcoat lobes). Near players keep the physical materials.
  far(m) { const k = 'far|' + m.uuid; let f = this.mats.get(k); if (!f) { f = new THREE.MeshStandardMaterial({ color: m.color, map: m.map, roughness: m.roughness, metalness: m.metalness, vertexColors: m.vertexColors, side: m.side, transparent: m.transparent, opacity: m.opacity, depthWrite: m.depthWrite }); f.envMapIntensity = m.envMapIntensity; f.userData.key = k; f.userData.src = m.userData.key; this.mats.set(k, f); } if (this._track) this._track.push(k); return f; },
  instanceFarRaw(ch) {
    const M = this.meta, p = ch.p, A = ch.A, uni = ch.uni, seed = p.ap != null ? p.ap : (p.num || 0) * 7919 + 17;
    const w = this.weights(p, A, seed), J = this.joints(w), root = new THREE.Group(); root.matrixAutoUpdate = false;
    const lift = new THREE.Group(); lift.position.z = M.sole; root.add(lift); const bones = {};
    for (const b of M.bones) { const bone = new THREE.Bone(); bone.name = b; const par = M.parents[b], pj = par ? J[par] : [0, 0, 0], j = J[b]; bone.position.set(j[0] - pj[0], j[1] - pj[1], j[2] - pj[2]); (par ? bones[par] : lift).add(bone); bones[b] = bone; }
    root.updateMatrixWorld(true);
    const order = Object.values(this.parts1)[0].order, skel = new THREE.Skeleton(order.map((n) => bones[n])), lvl = ch.lvl || 'college', parts = {};
    const add = (name, mat) => { const P = this.parts1[name]; if (!P) return; const m = new THREE.SkinnedMesh(P.geo, this.far(mat)); m.frustumCulled = false;
      if (P.geo.morphAttributes.position) { m.morphTargetInfluences = new Array(P.geo.morphAttributes.position.length).fill(0); for (const k in P.dict) m.morphTargetInfluences[P.dict[k]] = w[k] || 0; }
      lift.add(m); m.bind(skel); parts[name] = m; };
    add('body', this.mat('skinF|' + A.skin, () => new THREE.MeshPhysicalMaterial({ color: this.col(A.skin).multiplyScalar(0.9), roughness: 0.55, sheen: 0.2, sheenColor: this.col(A.skin) })));
    add('jersey', this.mat('jm|' + [uni.jersey, uni.num, uni.stripe, p.num, p.name || '', lvl].join('|') + '|far', () => new THREE.MeshPhysicalMaterial({ map: this.jerseyTex(uni, p.num, p.name, lvl), roughness: 0.7, sheen: 0.3, sheenColor: this.col(uni.jersey), side: THREE.DoubleSide })));
    add('pants', this.fabric('pants', uni.pants, this.pantsTex(uni))); add('socks', this.fabric('socks', uni.socks || uni.jersey));
    add('cleats', this.plain('cleat', A.cleat || '#111', 0.4, 0.02, { clearcoat: 0.4 }));
    add('gloves', this.plain('glove', A.gloves === 0 ? '#f2f2f2' : A.gloves === 1 ? '#161616' : uni.jersey, 0.58, 0));
    if (A.sleeve) add('armsleeves', this.fabric('sleeve', A.sleeve === 1 ? '#141414' : A.sleeve === 2 ? '#f0f0f0' : uni.jersey));
    add('helmet', this.mat('helm|' + uni.helmet + '|' + (uni.stripe || ''), () => new THREE.MeshPhysicalMaterial({ color: this.col(uni.helmet), map: this.helmetTex(uni), roughness: 0.28, metalness: uni.metal ? 0.55 : 0.08, clearcoat: 1, clearcoatRoughness: 0.08 })));
    add('mask', this.plain('mask', uni.mask || '#a7adb3', 0.32, 0.55));
    return { root, bones, skel, J, parts, w, lod: 1, detail: [] };
  },
  setDetail(rig, on) { if (rig.detailOn === on) return; rig.detailOn = on; for (const m of rig.detail) m.visible = on; },
  height() { return this.meta ? this.meta.height + this.meta.sole : 1.9; },
};
