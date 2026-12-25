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
  REQUIRE: { id: 'rtg-player-v27b-blender', metaVersion: 1, sourceIncludes: 'Blender', bones: 21,
    parts: ['armsleeves', 'belt', 'body', 'chincup', 'cleats', 'eyes', 'gloves', 'helmet', 'jersey', 'mask0', 'mask1', 'mask2', 'pants', 'socks', 'straps', 'visor'],
    lod1Parts: ['armsleeves', 'body', 'cleats', 'gloves', 'helmet', 'jersey', 'mask', 'pants', 'socks'], morphs: ['african', 'asian', 'brow', 'jaw', 'lean', 'lineman', 'long', 'nose', 'power', 'cheek', 'eyeset', 'lips', 'headw', 'chin2', 'openL', 'openR', 'fistL', 'fistR'] },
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
    // v31: the flat GitHub build declares its layout (window.RTG_BUILD, written by tools/package.py), so the loader no longer
    // probes for files that don't exist (3 failed requests per load) and fetches the model parts in parallel, gzip-compressed
    // where the browser can inflate them (DecompressionStream); anything unexpected falls back to the old probing path.
    const BLD = typeof window !== 'undefined' && window.RTG_BUILD && window.RTG_BUILD.flat ? window.RTG_BUILD : null;
    const join = (parts) => { const out = new Uint8Array(parts.reduce((a, p) => a + p.byteLength, 0)); let o = 0; for (const p of parts) { out.set(new Uint8Array(p), o); o += p.byteLength; } return out.buffer; };
    const fetchAll = (names) => Promise.all(names.map(async (n) => { const q = await fetch(n); if (!q.ok) throw new Error('missing ' + n); return q.arrayBuffer(); }));
    const inflate = async (buf) => new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    this.loading = (async () => {
      let dir, meta;
      if (BLD) [dir, meta] = await tryDir(this.base);
      else try { [dir, meta] = await tryDir(this.base + 'assets/'); } catch (e) { [dir, meta] = await tryDir(this.base); }   // folder build / flat GitHub build
      const bytes = async (f) => {
        if (BLD) {
          const gz = BLD.gz && BLD.gz[f], pn = BLD.parts && BLD.parts[f];
          if (gz && typeof DecompressionStream !== 'undefined') {
            try { const b = await inflate(join(await fetchAll(Array.from({ length: gz }, (_, i) => dir + f + '.gz.' + i)))); if (b.byteLength) return b; } catch (e) { console.warn('gz model path failed, using raw parts', f, e); }
          }
          if (pn) return join(await fetchAll(Array.from({ length: pn }, (_, i) => dir + f + '.' + i)));
          if (pn === 0) { const r = await fetch(dir + f); if (r.ok) return r.arrayBuffer(); }
        }
        // a model file is fetched whole, or (GitHub Pages build) as numbered parts that are joined before parsing
        const r = await fetch(dir + f); if (r.ok) return r.arrayBuffer();
        const parts = []; for (let i = 0; i < 8; i++) { const q = await fetch(dir + f + '.' + i); if (!q.ok) break; parts.push(await q.arrayBuffer()); }
        if (!parts.length) throw new Error('missing ' + f);
        return join(parts);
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
      for (const P of [this.parts.helmet, this.parts1.helmet]) if (P) this.shapeHelmet(P.geo);
      if (typeof HELMET !== 'undefined') { try { HELMET.install(this, meta); } catch (e) { console.warn('v45 helmet build failed, keeping the template helmet', e); } }   // v45: the procedural helmet replaces the template's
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
    for (const [k, i] of [['cheek', 7], ['eyeset', 8], ['lips', 9], ['headw', 10], ['chin2', 11]]) w[k] = -0.4 + h(i) * 1.3;   // v27: more face shapes
    if (A.morph) for (const k in A.morph) if (k in w || (this.meta.morphs || []).includes(k)) w[k] = U.clamp(+A.morph[k] || 0, -0.6, 1.25);   // v43: the career player's sculpted face / build (customization screen)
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
  // hex colours are sRGB; materials work in linear (r149 legacy colour mode does not convert) - so team colours on the
  // solid fabrics (socks, sleeves, gloves, mask) and the far-detail skin match the textured jersey and the near skin
  col(c) { let k; try { k = new THREE.Color(c); } catch (e) { k = new THREE.Color('#888'); } return k.convertSRGBToLinear(); },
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
    const key = ['jt', 'n2', uni.jersey, uni.num, uni.stripe, uni.numOutline, num, uni.noName ? '' : name || '', lvl].join('|');
    this._texKey = key; return this.mat(key, () => this.canvasTex(1024, 1024, (g, W, H) => {
      g.fillStyle = uni.jersey; g.fillRect(0, 0, W, H);
      const Y = (v) => (1 - v) * H, X = (u) => u * W;
      const text = (u, v, s, txt, size, wfac) => { g.save(); g.translate(X(u), Y(v)); g.scale(-wfac * s, s); g.font = `700 ${size}px Oswald, 'Arial Narrow', Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
        g.lineWidth = size * 0.12; g.strokeStyle = uni.numOutline || uni.stripe || '#000'; g.strokeText(txt, 0, 0); g.fillStyle = uni.num; g.fillText(txt, 0, 0); g.restore(); };
      g.fillStyle = uni.trim || uni.stripe || uni.num; g.fillRect(0, Y(0.712), W, Y(0.684) - Y(0.712));   // collar/cuff trim band (hem faces map here)
      // regulation numerals (NCAA 1-4-5-c / NFHS 1-5-1): at least 8 in front, 10 in back. 1 px ~ 1.1 mm on this layout
      text(0.25, 0.345, 1, String(num), 258, 0.84);                        // front ~8.2 in
      text(0.75, 0.37, 1, String(num), 312, 0.84);                         // back ~9.9 in
      // nameplate: the roster last name above the back number, every level (CBC included) unless the uniform has
      // no names (uni.noName, from the team's branding). ~2.75 in letters, condensed to fit between the shoulders
      if (name && !uni.noName) {
        const nm = String(name).toUpperCase().replace(/[^A-Z0-9 .'-]/g, '').slice(0, 14), size = 62;
        g.font = `700 ${size}px Oswald, 'Arial Narrow', Impact, sans-serif`;
        const wpx = g.measureText(nm).width * 0.86 + nm.length * size * 0.06, fit = Math.min(1, (W * 0.3) / Math.max(1, wpx));
        g.save(); g.translate(X(0.75), Y(0.54)); g.scale(-0.86 * fit, 1); g.font = `700 ${size}px Oswald, 'Arial Narrow', Impact, sans-serif`;
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
        if ('letterSpacing' in g) g.letterSpacing = Math.round(size * 0.06) + 'px';
        g.lineWidth = size * 0.1; g.strokeStyle = uni.numOutline || uni.stripe || '#000'; g.strokeText(nm, 0, 0); g.fillStyle = uni.num; g.fillText(nm, 0, 0); g.restore();
      }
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
  // the shell is painted in true colours (material colour stays white): base, centre stripes, a side mark on each
  // ear (team monogram badge, or numbers where the team wears them), rubber front/rear bumpers. UV layout of the
  // Blender shell: u runs ear to ear across the crown, v runs front (top of the map) to back.
  helmetKey(uni) { return [uni.helmet, uni.stripe || '', (uni.stripes || []).join(','), uni.abbr || '', uni.numHelmet ? 1 : 0, uni.hnum || ''].join('|'); },
  helmetTex(uni) {
    const key = 'ht|' + this.helmetKey(uni);
    return this.mat(key, () => this.canvasTex(1024, 1024, (g, W, H) => {
      g.fillStyle = uni.helmet || '#888'; g.fillRect(0, 0, W, H);
      const st = uni.stripes && uni.stripes.length ? uni.stripes : uni.stripe ? [uni.stripe] : [];
      st.forEach((s, i) => { g.fillStyle = s; g.fillRect(W / 2 - st.length * 15 + i * 30, 0, 28, H); });
      const c2 = uni.stripe && uni.stripe.toLowerCase() !== String(uni.helmet).toLowerCase() ? uni.stripe : uni.num || '#ffffff';
      const ink = (a) => { const c = String(a || '#000').replace('#', ''); const n = parseInt(c.length === 3 ? c.replace(/./g, '$&$&') : c, 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000; };
      const mark = (u, rot) => {
        g.save(); g.translate(u * W, 0.58 * H); g.rotate(rot);
        if (uni.numHelmet && uni.hnum != null) {   // number-side helmets (e.g. Alabama)
          g.font = '900 150px Oswald, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 12; g.strokeStyle = c2 === '#ffffff' ? '#111' : '#fff'; g.strokeText(String(uni.hnum), 0, 0); g.fillStyle = c2; g.fillText(String(uni.hnum), 0, 0);
        } else if (uni.abbr) {
          const sh = typeof BRANDING !== 'undefined' && BRANDING.SHAPES ? Object.values(BRANDING.SHAPES)[BRANDING.hash(uni.abbr) % 5] : null;
          if (sh && typeof Path2D !== 'undefined') { g.save(); g.scale(2.0, 2.0); g.translate(-50, -50); const P2 = new Path2D(sh); g.fillStyle = c2; g.fill(P2); g.lineWidth = 5; g.strokeStyle = ink(c2) > 140 ? 'rgba(0,0,0,.55)' : 'rgba(255,255,255,.85)'; g.stroke(P2); g.restore(); }
          const t = String(uni.abbr).replace(/_N$/, '').slice(0, 4), fs = t.length > 3 ? 64 : t.length > 2 ? 84 : 104;
          g.font = `900 ${fs}px Oswald, Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = ink(c2) > 140 ? (ink(uni.helmet) < 140 ? uni.helmet : '#111') : '#ffffff'; g.fillText(t, 0, 4);
        }
        g.restore();
      };
      void mark;   // side marks are projected onto the shell by helmetMat (UV-independent, sits over the ear like the real thing)
      g.fillStyle = '#1b1b1d'; const rr = (x, y, w, h) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, h / 2); else g.rect(x, y, w, h); g.fill(); };
      rr(W * 0.47, H * 0.205, W * 0.06, H * 0.018);   // front bumper (above the mask)
      rr(W * 0.475, H * 0.9, W * 0.05, H * 0.02);     // rear bumper
    }));
  },
  // modern speed-shell silhouette sculpted from the template shell (bind pose: +x front, z up): a longer oval,
  // a raised front flap over the brow, a centre rib down the crown, and the flared rear shelf. Done once at load.
  shapeHelmet(geo) {
    if (!geo || geo.userData.shaped) return; geo.userData.shaped = true;
    const a = geo.attributes.position, c = [0.035, 0, 1.80], sm = (e0, e1, v) => { const t = U.clamp((v - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }, gs = (v, m, w) => Math.exp(-(((v - m) / w) ** 2));
    for (let i = 0; i < a.count; i++) {
      let x = a.getX(i); const y = a.getY(i), z = a.getZ(i);
      x = c[0] + (x - c[0]) * 1.05;
      const dx = x - c[0], dz = z - c[2], r = Math.hypot(dx, y, dz) || 1;
      const flap = sm(0.10, 0.15, x) * gs(z, 1.865, 0.03) * gs(y, 0, 0.05);           // front flap / bumper
      const rib = gs(y, 0, 0.016) * sm(1.83, 1.88, z) * (1 - 0.6 * sm(0.12, 0.16, x)); // raised centre rib
      const shelf = sm(-0.04, -0.08, x) * gs(z, 1.755, 0.03);                          // rear shelf
      const panel = gs(Math.abs(y), 0.05, 0.012) * sm(1.84, 1.89, z) * 0.5;            // seams of the top vent panels
      x += 0.011 * flap - 0.009 * shelf; const k = (0.0038 * rib - 0.0016 * panel) / r;
      a.setXYZ(i, x + dx * k, y + y * k, z + dz * k + 0.004 * flap);
    }
    a.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere();
  },
  // shell side mark, transparent canvas: team monogram (or number) in the secondary colour with a white inline
  // and dark keyline: an original mark in the team's colours, never a copied logo
  decalTex(uni) {
    const key = 'hd|' + this.helmetKey(uni);
    return this.mat(key, () => this.canvasTex(512, 512, (g, W, H) => {
      g.clearRect(0, 0, W, H);
      const hel = uni.helmet || '#333';
      const lum = (a) => { const c = String(a || '#000').replace('#', ''); const n = parseInt(c.length === 3 ? c.replace(/./g, '$&$&') : c, 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000; };
      const ab = String(uni.abbr || '').replace(/_N$/, ''), h = typeof BRANDING !== 'undefined' ? BRANDING.hash(ab) : 0;
      const txt = uni.numHelmet && uni.hnum != null ? String(uni.hnum) : ab.length <= 2 ? ab : ab[0];
      if (!txt) return;
      const serif = !uni.numHelmet && h % 3 === 0, fs = txt.length > 1 ? 300 : 420;
      g.font = serif ? `bold ${fs}px Georgia, 'Times New Roman', serif` : `900 ${h % 2 ? 'italic ' : ''}${fs}px Oswald, Impact, sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      // the mark's colour: the team's accent (a coloured stripe or trim that isn't the shell, white or silver), white otherwise
      const neutral = (c) => { const s = String(c || '').toLowerCase(); if (!s || s === String(hel).toLowerCase()) return true; const n = parseInt(s.replace('#', '').replace(/^(.)(.)(.)$/, '$1$1$2$2$3$3'), 16), r = n >> 16, gg = (n >> 8) & 255, b = n & 255; return Math.max(r, gg, b) - Math.min(r, gg, b) < 28; };
      const cand = [...(uni.stripes || []), uni.stripe, uni.trim, uni.num, uni.jersey, uni.pants].filter((c) => c && !neutral(c) && Math.abs(lum(c) - lum(hel)) > 30);
      const fill = uni.numHelmet ? (lum(hel) > 160 ? '#111' : '#ffffff') : cand[0] || (lum(hel) > 160 ? '#111' : '#ffffff');
      const inl = lum(fill) > 200 ? (lum(hel) > 140 ? '#111' : hel) : lum(hel) > 200 ? '#111' : '#ffffff';
      const X = W / 2, Y = H / 2 + 10;
      g.lineWidth = 58; g.strokeStyle = 'rgba(0,0,0,.4)'; g.strokeText(txt, X, Y);   // keyline
      g.lineWidth = 36; g.strokeStyle = inl; g.strokeText(txt, X, Y);                // inline (white on dark shells)
      g.lineWidth = 12; g.strokeStyle = fill; g.strokeText(txt, X, Y); g.fillStyle = fill; g.fillText(txt, X, Y);   // fat letter
    }));
  },
  maskCol(A, uni) { return A.maskC === 1 ? '#f2f2f2' : A.maskC === 2 ? '#151515' : A.maskC === 3 ? (uni.stripe || uni.num || '#d9b54a') : A.maskC === 4 ? (uni.helmet || '#888') : (uni.mask || '#a7adb3'); },   // v45: facemask colour (customization)
  helmetPad() { return this.mat('hpad45', () => new THREE.MeshPhysicalMaterial({ color: this.col('#17181b'), roughness: 0.85, metalness: 0, side: THREE.DoubleSide })); },
  helmetMat(uH, lvl) {
    return this.mat('helm|' + this.helmetKey(uH) + '|' + lvl, () => {
      const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: this.helmetTex(uH), roughness: uH.metal ? 0.22 : lvl === 'nfl' ? 0.2 : 0.3, metalness: uH.metal ? 0.6 : 0.05, clearcoat: 1, clearcoatRoughness: lvl === 'nfl' ? 0.03 : 0.08, sheen: 0.15, sheenColor: new THREE.Color('#ffffff') });
      const dec = this.decalTex(uH);
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uDec = { value: dec };
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHB = position;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uDec; varying vec3 vHB;')
          .replace('#include <map_fragment>', `#include <map_fragment>
{ float sy = abs(vHB.y); if (sy > 0.072) { vec2 q = vec2((vHB.x - 0.048) * (vHB.y > 0.0 ? 1.0 : -1.0), vHB.z - 1.832) / 0.118 + 0.5;
  if (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) { vec4 d = texture2D(uDec, vec2(q.x, 1.0 - q.y)); diffuseColor.rgb = mix(diffuseColor.rgb, d.rgb, d.a * smoothstep(0.072, 0.085, sy)); } } }`);
      };
      m.customProgramCacheKey = () => 'helmdec1';
      return m;
    });
  },
  // cloth response on the jersey (folds are modelled; this is how the fabric reacts to the pose): diagonal pull folds
  // under a raised arm, vertical gathers across the chest when the arms reach forward, and a faint ripple at speed.
  // Driven per frame by PM.drive through m.userData.cloth = (liftL, liftR, reach, flutter); time in .w.
  clothify(m) {
    const u = { value: new THREE.Vector4(0, 0, 0, 0) }; m.userData.cloth = u;
    m.extensions = Object.assign(m.extensions || {}, { derivatives: true });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uCloth = u;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vJB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvJB = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform vec4 uCloth; varying vec3 vJB;
float cg(float x, float c, float w) { float d = (x - c) / w; return exp(-d * d); }
float ch3(vec3 q) { q = fract(q * 0.3183099 + 0.1); q *= 17.0; return fract(q.x * q.y * q.z * (q.x + q.y + q.z)); }
float cn3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(ch3(i), ch3(i + vec3(1, 0, 0)), f.x), mix(ch3(i + vec3(0, 1, 0)), ch3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(ch3(i + vec3(0, 0, 1)), ch3(i + vec3(1, 0, 1)), f.x), mix(ch3(i + vec3(0, 1, 1)), ch3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float clothH(vec3 q) {
  float ay = abs(q.y), side = q.y > 0.0 ? uCloth.x : uCloth.y;
  float pit = cg(ay, 0.17, 0.05) * cg(q.z, 1.36, 0.1) * side * sin(q.z * 62.0 + q.x * 38.0 + ay * 20.0);
  float gather = cg(q.y, 0.0, 0.11) * cg(q.z, 1.27, 0.09) * step(0.0, q.x) * uCloth.z * sin(q.y * 75.0 + 0.6 * sin(q.z * 30.0));
  return pit + gather;
}`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ float Hc = clothH(vJB) * 0.0028 + (cn3(vJB * 26.0 + vec3(0.0, 0.0, uCloth.w * 4.0)) - 0.5) * 0.0012 * uFlut;   // ripple at speed
  vec3 dSx = dFdx(-vViewPosition), dSy = dFdy(-vViewPosition); vec2 dH = vec2(dFdx(Hc), dFdy(Hc));
  vec3 R1 = cross(dSy, normal), R2 = cross(normal, dSx); float fD = dot(dSx, R1) * faceDirection; vec3 vG = sign(fD) * (dH.x * R1 + dH.y * R2);
  if (abs(fD) > 1e-12) normal = normalize(abs(fD) * normal - vG); }`);
      sh.uniforms.uFlut = m.userData.flut;
      sh.fragmentShader = 'uniform float uFlut;\n' + sh.fragmentShader;
    };
    m.userData.flut = { value: 0 };
    m.customProgramCacheKey = () => 'cloth1';
    return m;
  },
  // per frame, near players: corrective + hand shape keys and the jersey's cloth response, from the posed rig
  _v: null, _w: null, _m: null,
  drive(rig, p, S, sm, dt, t) {
    if (!rig || rig.lod !== 0 || !rig.drv) return;
    if (!this._v) { this._v = new THREE.Vector3(); this._w = new THREE.Vector3(); this._m = new THREE.Matrix4(); }
    const B = rig.bones, a = this._v, b = this._w, D = rig.drv;
    rig.root.updateMatrixWorld(true);
    const inv = this._m.copy(rig.root.matrixWorld).invert();
    const elev = (u, f) => { a.setFromMatrixPosition(B[u].matrixWorld).applyMatrix4(inv); b.setFromMatrixPosition(B[f].matrixWorld).applyMatrix4(inv); b.sub(a).normalize(); return b; };
    const L = elev('uarmL', 'farmL'), lz = L.z, lx = L.x, Rr = elev('uarmR', 'farmR'), rz = Rr.z, rx = Rr.x;
    const ss = (e0, e1, x) => { const q = U.clamp((x - e0) / (e1 - e0), 0, 1); return q * q * (3 - 2 * q); };
    const k = 1 - Math.exp(-14 * dt), tg = D.t;
    const liftL = ss(0.05, 0.85, lz), liftR = ss(0.05, 0.85, rz), reach = ss(0.35, 0.85, (lx + rx) / 2) * (1 - Math.max(liftL, liftR));
    const carry = sm ? sm.tuck : 0, catchW = sm ? sm.catchW : 0, block = sm ? sm.block : 0, cele = p && p.celeb ? 1 : 0;
    const want = { liftL, liftR, openL: Math.max(catchW, block * 0.7, cele), openR: Math.max(catchW, block * 0.7, cele) * (1 - carry), fistL: 0, fistR: Math.max(carry, p && p.punchT != null && S && S.t - p.punchT < 0.4 ? 1 : 0) };
    if (p && p.move === 'stiff') want.openL = 1;   // stiff arm: open palm into the facemask
    if (p && p.foulAct === 'grab' && S && S.t - p.foulT < 0.9) { want.fistL = want.fistR = 0.85; want.openL = want.openR = 0; }   // fistfuls of jersey
    for (const n in want) { tg[n] = (tg[n] || 0) + (want[n] - (tg[n] || 0)) * k; }
    for (const [mesh, key, i] of D.keys) mesh.morphTargetInfluences[i] = tg[key] || 0;
    if (D.cloth) { const sp = p ? Math.hypot(p.vx || 0, p.vy || 0) : 0; D.cloth.value.set(tg.liftL, tg.liftR, reach, (t || 0)); if (D.flut) D.flut.value = U.clamp((sp - 3) / 6, 0, 1); }
  },
  // the warm light-scattering response shared by near and far skin (so both detail levels read the same tone)
  SKIN_TINT: 'reflectedLight.directDiffuse *= vec3(1.05, 0.99, 0.95); reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.045, 0.012, 0.006);',
  skinTint(m) {
    m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + this.SKIN_TINT); };
    m.customProgramCacheKey = () => 'skinF1'; return m;
  },
  // muscle definition on the skin: a height field over the bind pose (deltoid cap, biceps/triceps with the groove
  // between them, forearm mass and a vein, traps), turned into shading with screen-space bump mapping, so it
  // follows the skinned arm in any pose. amt scales with the player's build.
  musclize(m, amt, tat) {
    m.extensions = Object.assign(m.extensions || {}, { derivatives: true });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uMus = { value: amt }; sh.uniforms.uTat = { value: new THREE.Vector4(tat ? tat[0] : 0, tat ? tat[1] : 1, tat ? tat[2] : 0, 0) };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = transformed;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float uMus; uniform vec4 uTat; varying vec3 vBind;
float segD(vec3 p, vec3 a, vec3 b, out float s, out vec3 rd) { vec3 ab = b - a; s = clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0); vec3 c = a + ab * s; rd = normalize(p - c + 1e-5); return length(p - c); }
float g1(float x, float c, float w) { float d = (x - c) / w; return exp(-d * d); }
float hsh3(vec3 q) { q = fract(q * 0.3183099 + 0.1); q *= 17.0; return fract(q.x * q.y * q.z * (q.x + q.y + q.z)); }
float vn3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hsh3(i), hsh3(i + vec3(1, 0, 0)), f.x), mix(hsh3(i + vec3(0, 1, 0)), hsh3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hsh3(i + vec3(0, 0, 1)), hsh3(i + vec3(1, 0, 1)), f.x), mix(hsh3(i + vec3(0, 1, 1)), hsh3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float musH(vec3 q) {
  vec3 p = vec3(q.x, abs(q.y), q.z); float h = 0.0, s; vec3 rd;
  vec3 S = vec3(0.008, 0.20, 1.434), E = vec3(0.06, 0.44, 1.30), Wr = vec3(0.237, 0.589, 1.154);
  float d = segD(p, S, E, s, rd); vec3 ax = normalize(E - S), fw = normalize(vec3(1.0, 0.0, 0.0) - ax * ax.x), ou = normalize(cross(ax, fw));
  float f = dot(rd, fw), o = dot(rd, ou), on = 1.0 - smoothstep(0.075, 0.105, d);
  h += on * (g1(s, 0.58, 0.2) * smoothstep(-0.3, 0.8, f) + 0.8 * g1(s, 0.42, 0.24) * smoothstep(-0.3, 0.8, -f) + 1.1 * g1(s, 0.06, 0.13) * (0.55 + 0.45 * abs(o)) - 0.55 * g1(f, 0.0, 0.16) * g1(s, 0.55, 0.22) - 0.4 * g1(s, 0.2, 0.05) * (0.5 + 0.5 * abs(o)));
  d = segD(p, E, Wr, s, rd); ax = normalize(Wr - E); fw = normalize(vec3(0.0, 0.0, 1.0) - ax * ax.z); ou = normalize(cross(ax, fw));
  f = dot(rd, fw); o = dot(rd, ou); on = 1.0 - smoothstep(0.06, 0.09, d);
  h += on * (0.9 * g1(s, 0.24, 0.2) * (0.6 + 0.4 * smoothstep(-0.5, 0.8, o)) - 0.25 * g1(s, 0.78, 0.18) + 0.2 * g1(o, 0.35 + 0.25 * s, 0.09) * smoothstep(0.15, 0.4, s) * (1.0 - smoothstep(0.75, 0.95, s)));
  vec3 t = (p - vec3(-0.035, 0.11, 1.475)) / vec3(0.05, 0.075, 0.035); h += 0.8 * exp(-dot(t, t));
  return h;
}
// tattoo ink (seeded per player): 1 forearm script, 2 sleeve, 3 upper-arm band, on one arm (uTat.y = side)
float tatInk(vec3 q) {
  if (uTat.x < 0.5 || q.y * uTat.y < 0.0) return 0.0;
  vec3 p = vec3(q.x, abs(q.y), q.z); float s, s2; vec3 rd, rd2;
  vec3 S = vec3(0.008, 0.20, 1.434), E = vec3(0.06, 0.44, 1.30), Wr = vec3(0.237, 0.589, 1.154);
  float d1 = segD(p, S, E, s, rd), d2 = segD(p, E, Wr, s2, rd2);
  vec3 ax = normalize(E - S), fw = normalize(vec3(1.0, 0.0, 0.0) - ax * ax.x), ou = cross(ax, fw); float a1 = atan(dot(rd, ou), dot(rd, fw));
  vec3 ax2 = normalize(Wr - E), fw2 = normalize(vec3(0.0, 0.0, 1.0) - ax2 * ax2.z), ou2 = cross(ax2, fw2); float a2 = atan(dot(rd2, ou2), dot(rd2, fw2));
  float on1 = 1.0 - smoothstep(0.075, 0.1, d1), on2 = 1.0 - smoothstep(0.06, 0.085, d2), sd = uTat.z * 37.0, ink = 0.0;
  if (uTat.x < 1.5) {          // script down the inside of the forearm
    float m = smoothstep(0.22, 0.28, s2) * (1.0 - smoothstep(0.66, 0.72, s2)) * (1.0 - smoothstep(0.45, 0.7, abs(a2 - 2.6)));
    ink = m * on2 * step(0.6, vn3(vec3(s2 * 90.0, a2 * 9.0, sd))) * step(0.3, fract(s2 * 26.0));
  } else if (uTat.x < 2.5) {   // full sleeve: bold tribal shapes + shading, shoulder to wrist
    float n = vn3(vec3(s * 6.0 + sd, a1 * 1.6, sd)) * 0.6 + vn3(vec3(s * 15.0, a1 * 4.0, sd + 3.0)) * 0.4, n2 = vn3(vec3(s2 * 7.0 + sd, a2 * 1.6, sd + 9.0)) * 0.6 + vn3(vec3(s2 * 16.0, a2 * 4.0, sd + 5.0)) * 0.4;
    ink = on1 * smoothstep(0.52, 0.56, n) * step(0.12, s) + on2 * smoothstep(0.52, 0.56, n2) * (1.0 - smoothstep(0.78, 0.84, s2));
  } else {                     // band around the upper arm with a zig-zag edge
    float z = abs(s - 0.55 + 0.035 * sin(a1 * 7.0 + sd)); ink = on1 * (1.0 - smoothstep(0.045, 0.055, z)) * (0.75 + 0.25 * step(0.5, fract(a1 * 3.0)));
  }
  return clamp(ink, 0.0, 1.0);
}`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n{ float ink = tatInk(vBind); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.05, 0.065), ink * 0.82); }');
      sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * (0.9 + 0.2 * vn3(vBind * 55.0)), 0.44, 0.74);')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + this.SKIN_TINT);   // light scattered in the skin comes back warm
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ float px = length(fwidth(vBind)), near = 1.0 - smoothstep(0.0015, 0.008, px);   // pores only where a pixel is < ~2 mm (no shimmer)
  float Hm = musH(vBind) * 0.004 * uMus + ((vn3(vBind * 160.0) - 0.5) * 0.00022 + (vn3(vBind * 950.0) - 0.5) * 0.00007) * near; vec3 dSx = dFdx(-vViewPosition), dSy = dFdy(-vViewPosition); vec2 dH = vec2(dFdx(Hm), dFdy(Hm));
  vec3 R1 = cross(dSy, normal), R2 = cross(normal, dSx); float fD = dot(dSx, R1) * faceDirection; vec3 vG = sign(fD) * (dH.x * R1 + dH.y * R2);
  if (abs(fD) > 1e-12) normal = normalize(abs(fD) * normal - vG); }`);
    };
    m.customProgramCacheKey = () => 'mus3';
    return m;
  },
  fabric(key, color, map) { return this.mat('fab|' + key + '|' + color + '|' + (map ? map.uuid : ''), () => new THREE.MeshPhysicalMaterial({ color: map ? 0xffffff : this.col(color), map: map || null, roughness: 0.74, sheen: 0.25, sheenRoughness: 0.6, sheenColor: this.col(color).lerp(new THREE.Color('#ffffff'), 0.1), normalMap: this.knit(), normalScale: new THREE.Vector2(0.25, 0.25) })); },
  plain(key, color, rough, metal, extra) { return this.mat('pl|' + key + '|' + color + '|' + rough + '|' + metal, () => Object.assign(new THREE.MeshPhysicalMaterial({ color: this.col(color), roughness: rough, metalness: metal || 0 }), extra || {})); },
  // per-vertex face colours from the template masks (R lips, G brows, B beard area, A scalp)
  bodyColors(A) {
    const m = this.masks, n = m.count, out = new Float32Array(n * 3);
    const sk = this.col(A.skin), hair = this.col(A.hairC), lip = sk.clone().multiply(new THREE.Color(0.78, 0.5, 0.48));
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
  // the lower half of the training tee: the body mesh stops under the jersey line, so a fitted shell closes the
  // abdomen down over the shorts' waistband (skinned pelvis -> spine -> chest, built once)
  teeHem() {
    const ord = this.order, iP = ord.indexOf('pelvis'), iS = ord.indexOf('spine'), iC = ord.indexOf('chest');
    const prof = [[1.04, -0.108, 0.152, 0.186], [1.10, -0.106, 0.156, 0.185], [1.16, -0.1, 0.16, 0.184], [1.22, -0.08, 0.15, 0.172], [1.28, -0.084, 0.146, 0.172], [1.33, -0.09, 0.146, 0.2]];
    const NA = 40, pos = [], si = [], sw = [], idx = [], ss = (e0, e1, v) => { const t = U.clamp((v - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
    for (let j = 0; j < prof.length; j++) { const [z, x0, x1, ym] = prof[j], cx = (x0 + x1) / 2, rx = (x1 - x0) / 2 + 0.016, ry = ym + 0.012;
      for (let i = 0; i < NA; i++) { const a = (i / NA) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = 2 / 2.6, px = Math.sign(c) * Math.pow(Math.abs(c), k), py = Math.sign(s) * Math.pow(Math.abs(s), k);
        pos.push(cx + rx * px, ry * py, z); const wS = ss(1.07, 1.19, z), wC = ss(1.24, 1.33, z); si.push(iP, iS, iC, 0); sw.push((1 - wS), wS * (1 - wC), wS * wC, 0); } }
    for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < NA; i++) { const a = j * NA + i, b = j * NA + (i + 1) % NA, c = a + NA, d = b + NA; idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(pos.length / 3 * 2).fill(0.5), 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
    return { geo: g, dict: {} };
  },
  // gym apparel painted onto the body: a fitted short-sleeve training tee, shorts above the knee, ankle socks
  gymColors(A, K) {
    const base = this.bodyColors(A), pos = this.parts.body.geo.attributes.position, n = pos.count, out = base.array;
    const tee = this.col(K.tee || '#3a3f4a'), sh = this.col(K.shorts || '#1b1d22'), sock = this.col('#f2f2f2'), trim = this.col(K.trim || '#d9b54a');
    const ss = (e0, e1, v) => { const t = U.clamp((v - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), y = Math.abs(pos.getY(i)), z = pos.getZ(i);
      // tee: torso + sleeves to mid upper arm, crew neckline
      const torso = ss(0.96, 0.99, z) * (1 - ss(1.585, 1.6, z)) * (1 - ss(0.3, 0.315, y));
      const sleeve = ss(1.36, 1.39, z) * ss(0.19, 0.2, y) * (1 - ss(0.31, 0.325, y));
      const neck = ss(1.535, 1.55, z) * ss(0.0, 0.03, x) * (1 - ss(0.06, 0.075, y));
      let wTee = Math.max(torso * (1 - neck), sleeve), wSh = 0, wSo = 1 - ss(0.17, 0.19, z);   // the shorts are the pants mesh; the body only has the torso, arms, head and feet
      const band = Math.max(sleeve * (ss(0.3, 0.305, y) - ss(0.31, 0.315, y)), wSh * (1 - ss(0.6, 0.625, z)));   // sleeve hem / shorts hem accent
      const mix = (c, w) => { out[i * 3] += (c.r - out[i * 3]) * w; out[i * 3 + 1] += (c.g - out[i * 3 + 1]) * w; out[i * 3 + 2] += (c.b - out[i * 3 + 2]) * w; };
      mix(tee, wTee); mix(sh, wSh); mix(sock, wSo); if (band > 0.05) mix(trim, band * 0.9);
    }
    return base;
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
    const gymKit = p.kit === 'gym', GYMP = { body: 1, eyes: 1, cleats: 1, pants: 1, socks: 1, belt: 1, teehem: 1 };
    if (gymKit && !this.parts.teehem) this.parts.teehem = this.teeHem();   // v45: weight-room apparel (t-shirt, shorts, socks, trainers; no helmet or pads)
    const add = (name, mat) => {
      const P = this.parts[name]; if (!P) return null; if (gymKit && !GYMP[name]) return null;
      if (gymKit && name === 'body') mat = this.mat('gymbody', () => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.66, sheen: 0.18, sheenRoughness: 0.6, sheenColor: new THREE.Color('#ffffff'), side: THREE.DoubleSide }));   // matte: the painted tee reads as cotton, not skin
      if (gymKit && name === 'teehem') mat = this.mat('teehem|' + ((p.kitCol && p.kitCol.tee) || ''), () => new THREE.MeshPhysicalMaterial({ color: this.col((p.kitCol && p.kitCol.tee) || '#3a3f4a'), roughness: 0.66, sheen: 0.18, sheenRoughness: 0.6, side: THREE.DoubleSide }));
      if (gymKit && name === 'belt') mat = this.fabric('tee', (p.kitCol && p.kitCol.tee) || '#3a3f4a');   // tee hem over the waistband
      if (gymKit && name === 'pants') mat = this.fabric('shorts', (p.kitCol && p.kitCol.shorts) || '#16181c');   // training shorts
      if (gymKit && name === 'socks') mat = this.plain('shin|' + A.skin, A.skin, 0.56, 0, { sheen: 0.22, sheenRoughness: 0.5 });   // bare shins
      let geo = P.geo;
      if (name === 'body' && this.masks) { geo = new THREE.BufferGeometry(); for (const k in P.geo.attributes) geo.setAttribute(k, P.geo.attributes[k]); geo.setIndex(P.geo.index); geo.morphAttributes = P.geo.morphAttributes; geo.morphTargetsRelative = P.geo.morphTargetsRelative; geo.setAttribute('color', gymKit ? this.gymColors(A, p.kitCol || {}) : this.bodyColors(A)); geo.boundingSphere = P.geo.boundingSphere; geo.userData.own = true; }
      const m = new THREE.SkinnedMesh(geo, mat); m.frustumCulled = false; m.name = name; m.castShadow = !/^(eyes|straps|visor)$/.test(name);
      if (geo.morphAttributes.position) { m.morphTargetInfluences = new Array(geo.morphAttributes.position.length).fill(0); for (const k in P.dict) m.morphTargetInfluences[P.dict[k]] = w[k] || 0; }
      lift.add(m); m.bind(skel); parts[name] = m; return m;
    };
    const musAmt = U.clamp(0.6 + (w.power || 0) * 0.55 + (w.lean || 0) * 0.35 - (w.lineman || 0) * 0.3 + (p.isUser ? 0.15 : 0), 0.3, 1.4);
    const skinM = this.mat('skin|' + A.skin + '|' + A.hairC + '|' + (A.beard || 0) + '|' + seed + (A.custom ? '|' + (A.tat || 0) + (A.tatSide || 1) + '|' + JSON.stringify(A.morph || 0) + '|' + (p.w || 0) : ''), () => this.musclize(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.56, sheen: 0.22, sheenRoughness: 0.5, sheenColor: this.col(A.skin).lerp(new THREE.Color('#ff7a5c'), 0.5) }), musAmt, A.tat ? [A.tat, A.tatSide || 1, A.tatSeed || 0] : null));
    add('body', skinM);
    add('eyes', this.mat('eyes', () => new THREE.MeshPhysicalMaterial({ map: this.eyeTex, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 })));
    const jm = this.mat('jm|' + [uni.jersey, uni.num, uni.stripe, p.num, p.name || '', lvl].join('|'), () => this.clothify(new THREE.MeshPhysicalMaterial({ map: this.jerseyTex(uni, p.num, p.name, lvl), roughness: 0.7, sheen: 0.25, sheenRoughness: 0.55, sheenColor: this.col(uni.jersey).lerp(new THREE.Color('#ffffff'), 0.08), normalMap: this.knit(), normalScale: new THREE.Vector2(0.22, 0.22), side: THREE.DoubleSide })));
    add('jersey', jm);
    add('pants', this.fabric('pants', uni.pants, this.pantsTex(uni)));
    add('belt', this.plain('belt', '#151515', 0.5, 0)); if (gymKit) add('teehem', null);
    add('socks', this.fabric('socks', uni.socks || uni.jersey));
    add('cleats', this.plain('cleat', A.cleat || '#111', 0.4, 0.02, { clearcoat: 0.4 }));
    add('gloves', this.plain('glove', A.gloves === 0 ? '#f2f2f2' : A.gloves === 1 ? '#161616' : uni.jersey, 0.58, 0));
    if (A.sleeve) add('armsleeves', this.fabric('sleeve', A.sleeve === 1 ? '#141414' : A.sleeve === 2 ? '#f0f0f0' : uni.jersey));
    const uH = uni.numHelmet ? Object.assign({}, uni, { hnum: p.num }) : uni;
    add('helmet', this.helmetMat(uH, lvl)); add('hpad', this.helmetPad());
    const ms = A.fm != null && this.parts['mask' + A.fm] ? A.fm : this.MASK[role] != null ? this.MASK[role] : 1;   // v43: a chosen facemask (customization) over the position default
    const mc = this.maskCol(A, uni);
    add('mask' + ms, this.plain('mask', mc, 0.38, 0.2, { clearcoat: 0.45, clearcoatRoughness: 0.25 }));   // powder-coated steel
    const sc = A.strapC === 1 ? '#141414' : A.strapC === 2 ? (uni.stripe || uni.num || '#e8e8e8') : '#f4f4f4';
    add('chincup', this.plain('cup', sc, 0.3, 0));
    add('straps', this.plain('strap', sc === '#f4f4f4' ? '#e8e8e8' : sc, 0.6, 0));
    // hair that shows outside the helmet: locs/twists, or long hair, hanging from the back rim
    if ((A.hair === 3 || A.hair === 4) && this.parts.locs) add('locs', this.plain('hair', A.hairC || '#1b1410', 0.8, 0, { sheen: 0.4, sheenRoughness: 0.6 }));
    else if (A.hair === 7 && this.parts.flow) add('flow', this.plain('hair', A.hairC || '#1b1410', 0.7, 0, { sheen: 0.5, sheenRoughness: 0.5 }));
    if (A.visor) add('visor', this.mat('visor|' + A.visorC, () => new THREE.MeshPhysicalMaterial({ color: this.col(/255,170/.test(A.visorC) ? '#ff9a28' : /120,200/.test(A.visorC) ? '#7cc4ff' : '#1a1a1a'), transparent: true, opacity: 0.55, roughness: 0.05, metalness: 0.4, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false })));
    const proxies = this.shadowProxies(parts, skel, w);
    const drv = { t: {}, keys: [], cloth: parts.jersey && parts.jersey.material.userData.cloth, flut: parts.jersey && parts.jersey.material.userData.flut };
    for (const n in parts) { const m = parts[n], d = this.parts[n] && this.parts[n].dict; if (!d || !m.morphTargetInfluences) continue; for (const key of ['liftL', 'liftR', 'openL', 'openR', 'fistL', 'fistR']) if (d[key] != null) drv.keys.push([m, key, d[key]]); }
    return { root, bones, skel, J, parts, w, lod: 0, drv, proxies, detail: ['eyes', 'straps', 'chincup', 'belt', 'visor', 'locs', 'flow'].map((k) => parts[k]).filter(Boolean) };
  },
  // v34 shadow proxies: a full-detail man casts his shadow from the decimated mesh (~15k instead of ~55k triangles in the
  // shadow pass; at the shadow map's resolution and PCF blur the silhouettes are the same). The proxies are bound to the
  // near rig's own skeleton (so they pose with it for free) and live on layer 1, which only the sun's shadow camera sees.
  SHADOW_LAYER: 1,
  proxyGeo(name) {
    const P = this.parts1[name]; if (!P) return null; this._pg = this._pg || {};
    if (this._pg[name] !== undefined) return this._pg[name];
    let g = P.geo;
    if (P.order.join() !== this.order.join()) {   // far export has its own bone order: remap the skin indices once
      const map = P.order.map((n) => this.order.indexOf(n)); if (map.some((i) => i < 0)) return (this._pg[name] = null);
      const si = P.geo.attributes.skinIndex, a = new si.array.constructor(si.array.length); for (let i = 0; i < a.length; i++) a[i] = map[si.array[i]];
      g = new THREE.BufferGeometry(); for (const k in P.geo.attributes) g.setAttribute(k, P.geo.attributes[k]); g.setAttribute('skinIndex', new THREE.BufferAttribute(a, si.itemSize));
      g.setIndex(P.geo.index); g.morphAttributes = P.geo.morphAttributes; g.morphTargetsRelative = P.geo.morphTargetsRelative;
    }
    return (this._pg[name] = g);
  },
  shadowProxies(parts, skel, w) {
    if (this.noProxy || !Object.keys(this.parts1).length) return null;
    const mat = this._shm || (this._shm = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })), out = [];
    for (const name in this.parts1) {
      const near = parts[name] || (name === 'mask' ? Object.keys(parts).filter((k) => /^mask/.test(k)).map((k) => parts[k])[0] : null); if (!near) continue;
      const g = this.proxyGeo(name); if (!g) continue;
      const m = new THREE.SkinnedMesh(g, mat); m.frustumCulled = false; m.castShadow = true; m.layers.set(this.SHADOW_LAYER); m.name = name + '_shadow';
      const P = this.parts1[name]; if (g.morphAttributes.position) { m.morphTargetInfluences = new Array(g.morphAttributes.position.length).fill(0); for (const k in P.dict) m.morphTargetInfluences[P.dict[k]] = w[k] || 0; }
      near.parent.add(m); m.bind(skel); near.castShadow = false; out.push(m);
    }
    return out;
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
    const add = (name, mat) => { const P = this.parts1[name]; if (!P) return; const m = new THREE.SkinnedMesh(P.geo, this.far(mat)); m.frustumCulled = false; m.castShadow = true;
      if (P.geo.morphAttributes.position) { m.morphTargetInfluences = new Array(P.geo.morphAttributes.position.length).fill(0); for (const k in P.dict) m.morphTargetInfluences[P.dict[k]] = w[k] || 0; }
      lift.add(m); m.bind(skel); parts[name] = m; };
    add('body', this.mat('skinF|' + A.skin, () => this.skinTint(new THREE.MeshPhysicalMaterial({ color: this.col(A.skin), roughness: 0.56, sheen: 0.22, sheenRoughness: 0.5, sheenColor: this.col(A.skin).lerp(new THREE.Color('#ff7a5c'), 0.5) }))));   // same tone + response as the near skin: no shift when a player changes detail level
    add('jersey', this.mat('jm|' + [uni.jersey, uni.num, uni.stripe, p.num, p.name || '', lvl].join('|') + '|far', () => new THREE.MeshPhysicalMaterial({ map: this.jerseyTex(uni, p.num, p.name, lvl), roughness: 0.7, sheen: 0.3, sheenColor: this.col(uni.jersey), side: THREE.DoubleSide })));
    add('pants', this.fabric('pants', uni.pants, this.pantsTex(uni))); add('socks', this.fabric('socks', uni.socks || uni.jersey));
    add('cleats', this.plain('cleat', A.cleat || '#111', 0.4, 0.02, { clearcoat: 0.4 }));
    add('gloves', this.plain('glove', A.gloves === 0 ? '#f2f2f2' : A.gloves === 1 ? '#161616' : uni.jersey, 0.58, 0));
    if (A.sleeve) add('armsleeves', this.fabric('sleeve', A.sleeve === 1 ? '#141414' : A.sleeve === 2 ? '#f0f0f0' : uni.jersey));
    const uH = uni.numHelmet ? Object.assign({}, uni, { hnum: p.num }) : uni;
    add('helmet', this.helmetMat(uH, lvl)); add('hpad', this.helmetPad());
    add('mask', this.plain('mask', this.maskCol(A, uni), 0.32, 0.55));
    return { root, bones, skel, J, parts, w, lod: 1, detail: [] };
  },
  setDetail(rig, on) { if (rig.detailOn === on) return; rig.detailOn = on; for (const m of rig.detail) m.visible = on; },
  height() { return this.meta ? this.meta.height + this.meta.sole : 1.9; },
};
