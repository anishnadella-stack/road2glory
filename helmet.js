'use strict';
// =====================================================================
//  HELMET (v45) — an original, procedurally built modern football helmet that replaces the template's helmet,
//  facemasks, chin cup, straps and visor at load time (PM.parts / PM.parts1), so every place that shows a player
//  (customization, profile renders, decision scenes, training, practice, games) gets the same helmet.
//  Bind pose, model units: +x forward, +y left, +z up. Measured head: nose tip x 0.18, back of skull x -0.054,
//  crown z 1.91, chin z 1.655, half-width 0.092, ears near z 1.78.
//  Parts are rigidly skinned to the head bone; morph targets carry the template's head-height morphs so the
//  helmet stays on the head for every body type.
//    shell   — speed-shell silhouette: oval crown, brow rim just above the eyes, jaw flaps that cover the ears
//              and cheeks down to the jaw line, a flared rear shelf; UVs keep the team stripe on the centre line.
//    hpad    — inner padding + rubber edge trim + ear holes (dark), visible through the face opening.
//    mask0-2 — steel-bar facemasks (open skill, hybrid, lineman cage) built from tubes that attach to the shell
//              with side rails and clips; bars stay below the eyes and clear of the nose.
//    chincup / straps / visor — chin cup on the chin, four-point strap, visor tucked behind the top bars.
// =====================================================================
const HELMET = {
  // proportions taken from a real NFL shell scan (3MF reference): length 1.285 x width, crown-to-jaw 1.095 x width,
  // width held almost to the jaw (0.91), rear edge ~0.08 x width above the jaw flaps, facemask lower bars ~0.14 x
  // width ahead of the brow. Scaled so the shell is ~1.63 x the head's width (real-size padding).
  C: [0.010, 0, 1.800], RXF: 0.190, RXB: 0.196, RY: 0.150, RZ: 0.168,
  BROW: 1.857, JAW: 1.647, REAR: 1.672,
  ease(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); },
  // bottom edge of the shell around the head (face opening in front, jaw flaps at the sides, rear shelf)
  bz(phi) {
    const a = Math.abs(phi);
    if (a < 0.44) return this.BROW;
    if (a < 0.74) return this.BROW + (this.JAW - this.BROW) * this.ease((a - 0.44) / 0.30);   // the jaw flaps reach forward to the mouth corners
    if (a < 2.25) return this.JAW - 0.004 * this.ease((a - 0.74) / 1.51);
    return this.JAW - 0.004 + (this.REAR - this.JAW + 0.004) * this.ease((a - 2.25) / (Math.PI - 2.25));
  },
  // horizontal radius factor at height z
  rh(z, phi) {
    const C = this.C;
    if (z >= C[2]) { const u = (z - C[2]) / this.RZ; return Math.sqrt(Math.max(0, 1 - u * u)); }
    const u = Math.min(1, (C[2] - z) / (C[2] - this.JAW)), front = Math.max(0, Math.cos(phi));
    return 1 - 0.075 * Math.pow(u, 1.5) - 0.035 * front * front * u;   // jaw flaps tuck toward the cheeks
  },
  pt(phi, z, out, grow = 0) {
    const C = this.C, rx = (Math.cos(phi) > 0 ? this.RXF : this.RXB) + grow, ry = this.RY + grow, r = this.rh(z, phi);
    out[0] = C[0] + rx * r * Math.cos(phi); out[1] = ry * r * Math.sin(phi); out[2] = z; return out;
  },
  // ---------- shell (outer surface + inner padding + rim) ----------
  shell(NP, NT) {
    const C = this.C, top = C[2] + this.RZ, P = [], uv = [], PI = [], idx = [], pidx = [];
    const grid = (i, j) => i * NT + j;
    for (let i = 0; i < NP; i++) {
      const phi = -Math.PI + (i / NP) * Math.PI * 2, bz = this.bz(phi);
      const thM = Math.acos(Math.max(-1, Math.min(1, (Math.max(bz, C[2]) - C[2]) / this.RZ))), up = thM * this.RZ, low = Math.max(0, C[2] - bz), tot = up + low;
      for (let j = 0; j < NT; j++) {
        const s = (j / (NT - 1)) * tot; let z;
        if (s <= up) z = C[2] + this.RZ * Math.cos(s / this.RZ); else z = C[2] - (s - up);
        if (j === 0) z = top;
        const p = this.pt(phi, z, [0, 0, 0]); P.push(p);
        const th = Math.atan2(p[0] - C[0], p[2] - C[2]); uv.push([0.5 + p[1] * 1.0, 0.454 - 0.2267 * th]);
        // inner padding surface, pulled toward the head centre
        const k = 0.905; PI.push([C[0] + (p[0] - C[0]) * k, p[1] * k, C[2] + (p[2] - C[2]) * (j === 0 ? 0.9 : k)]);
      }
    }
    for (let i = 0; i < NP; i++) { const i2 = (i + 1) % NP; for (let j = 0; j < NT - 1; j++) { const a = grid(i, j), b = grid(i2, j), c = grid(i2, j + 1), d = grid(i, j + 1); idx.push(a, d, b, b, d, c); pidx.push(a, b, d, b, c, d); } }
    return { P, uv, PI, idx, pidx, NP, NT };
  },
  // ---------- tube helper ----------
  tubes(list, rad, seg, rseg) {
    const pos = [], nor = [], ind = [];
    for (const pts of list) {
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'centripetal');
      const g = new THREE.TubeGeometry(curve, seg || Math.max(8, pts.length * 8), pts.r || rad, rseg || 8, false);
      const o = pos.length / 3, pa = g.attributes.position, na = g.attributes.normal;
      for (let i = 0; i < pa.count; i++) { pos.push(pa.getX(i), pa.getY(i), pa.getZ(i)); nor.push(na.getX(i), na.getY(i), na.getZ(i)); }
      const gi = g.index.array; for (let i = 0; i < gi.length; i++) ind.push(gi[i] + o);
      // end caps: small spheres so the bar ends read as welded / clipped, not open pipes
      for (const e of [pts[0], pts[pts.length - 1]]) this.blob(e, (pts.r || rad) * 1.25, pos, nor, ind);
      g.dispose();
    }
    return { pos, nor, ind };
  },
  blob(c, r, pos, nor, ind, sx = 1, sy = 1, sz = 1, seg = 8) {
    const o = pos.length / 3;
    for (let a = 0; a <= seg; a++) for (let b = 0; b <= seg; b++) {
      const th = (a / seg) * Math.PI, ph = (b / seg) * Math.PI * 2, nx = Math.sin(th) * Math.cos(ph), ny = Math.sin(th) * Math.sin(ph), nz = Math.cos(th);
      pos.push(c[0] + nx * r * sx, c[1] + ny * r * sy, c[2] + nz * r * sz); const l = Math.hypot(nx / sx, ny / sy, nz / sz) || 1; nor.push(nx / sx / l, ny / sy / l, nz / sz / l);
    }
    for (let a = 0; a < seg; a++) for (let b = 0; b < seg; b++) { const i0 = o + a * (seg + 1) + b, i1 = i0 + seg + 1; ind.push(i0, i1, i0 + 1, i0 + 1, i1, i1 + 1); }
  },
  // phi at which the opening edge reaches height z (front side, positive y)
  edgePhi(z) { let lo = 0.44, hi = 0.74; for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (this.bz(m) > z) lo = m; else hi = m; } return (lo + hi) / 2; },
  edgePt(z, side, out = 0.006, fwd = 0.004) { const ph = this.edgePhi(z) * side, p = this.pt(ph, z, [0, 0, 0], out); p[0] += fwd; return p; },
  // ---------- facemasks ----------
  maskBars(style, lo) {
    const L = [], E = (z, s, o, f) => this.edgePt(z, s, o, f);
    // each bar is an elliptical arc that wraps the face from one jaw flap to the other
    const bar = (z, cx, wing, zc) => {
      const e = E(z, 1, 0.006, 0.006), Rx = cx - this.C[0], ca = Math.max(-0.95, Math.min(0.99, (e[0] - this.C[0]) / Rx)), ae = Math.acos(ca), Ry = e[1] / Math.sin(ae) * wing, out = [], N = 10;
      for (let k = 0; k <= N; k++) { const a = ae - (2 * ae * k) / N, f = Math.cos(a * Math.PI / (2 * ae)); out.push([this.C[0] + Rx * Math.cos(a), Ry * Math.sin(a), z + (zc - z) * f]); }
      out[0] = e; out[N] = E(z, -1, 0.006, 0.006); return out;
    };
    const brow = (() => { const a = this.pt(0.5, this.BROW - 0.004, [0, 0, 0], 0.006), b = this.pt(-0.5, this.BROW - 0.004, [0, 0, 0], 0.006); return [a, [0.198, 0.05, this.BROW - 0.005], [0.204, 0, this.BROW - 0.006], [0.198, -0.05, this.BROW - 0.005], b]; })();
    const eye = bar(1.772, 0.222, 1, 1.770), mouth = bar(1.716, 0.232, 0.98, 1.712), chin = bar(1.668, 0.236, 0.94, 1.656);
    const rail = (side) => [this.pt(0.5 * side, this.BROW - 0.004, [0, 0, 0], 0.007), E(1.83, side, 0.009, 0.007), E(1.772, side, 0.009, 0.007), E(1.716, side, 0.009, 0.007), E(1.672, side, 0.009, 0.007)];
    const xAt = (B, y) => { let best = B[3]; for (let k = 0; k < B.length - 1; k++) { const p = B[k], q = B[k + 1]; if ((p[1] - y) * (q[1] - y) <= 0 && p[1] !== q[1]) { const t = (y - p[1]) / (q[1] - p[1]); best = [p[0] + (q[0] - p[0]) * t, y, p[2] + (q[2] - p[2]) * t]; break; } } return best; };
    L.push(brow, eye, chin, rail(1), rail(-1));
    if (style >= 1) L.push(mouth);
    // centre vertical: skill masks only below the eyes, hybrid from the eye bar, cage from the brow
    const mid = (B) => B.reduce((m, p) => (Math.abs(p[1]) < Math.abs(m[1]) ? p : m), B[0]);
    if (style === 0) L.push([mid(eye), [0.229, 0, 1.712], mid(chin)]);
    if (style === 1) L.push([mid(eye), mid(mouth), mid(chin)]);
    if (style === 2) { L.push([brow[2], [0.212, 0, 1.82], mid(eye), mid(mouth), mid(chin)]); for (const y of [0.056, -0.056]) L.push([xAt(brow, y), xAt(eye, y), xAt(mouth, y), xAt(chin, y)]); }
    const t = this.tubes(L, style === 2 ? 0.0066 : 0.0061, lo ? 10 : 0, lo ? 5 : 8);
    // mounting clips: two at the brow, two on each jaw flap
    for (const c of [this.pt(0.38, this.BROW - 0.004, [0, 0, 0], 0.004), this.pt(-0.38, this.BROW - 0.004, [0, 0, 0], 0.004), E(1.70, 1, 0.004, 0.002), E(1.70, -1, 0.004, 0.002)]) this.blob(c, 0.009, t.pos, t.nor, t.ind, 1.3, 1, 0.7, lo ? 4 : 6);
    return t;
  },
  chin() {
    const pos = [], nor = [], ind = [];
    this.blob([0.159, 0, 1.651], 0.03, pos, nor, ind, 0.55, 1.15, 0.82, 10);
    return { pos, nor, ind };
  },
  straps() {
    const s = []; for (const side of [1, -1]) {
      s.push([[0.155, 0.03 * side, 1.656], [0.135, 0.075 * side, 1.672], this.pt(1.15 * side, 1.69, [0, 0, 0], -0.004)]);
      s.push([[0.16, 0.032 * side, 1.665], [0.15, 0.08 * side, 1.715], this.pt(0.92 * side, 1.745, [0, 0, 0], -0.002)]);
    }
    return this.tubes(s, 0.0042, 12, 5);
  },
  visor(lo) {
    const pos = [], nor = [], ind = [], NP = lo ? 8 : 18, NZ = lo ? 4 : 8, C = this.C;
    for (let i = 0; i <= NP; i++) for (let j = 0; j <= NZ; j++) {
      const ph = -0.62 + (i / NP) * 1.24, z = 1.776 + (j / NZ) * (this.BROW - 0.008 - 1.776), r = 0.985 - 0.4 * ((z - 1.82) * (z - 1.82));
      const x = C[0] + 0.152 * Math.cos(ph) * r, y = 0.134 * Math.sin(ph) * r; pos.push(x, y, z);
      const n = [Math.cos(ph), Math.sin(ph) * 1.1, 0.15]; const l = Math.hypot(...n); nor.push(n[0] / l, n[1] / l, n[2] / l);
    }
    for (let i = 0; i < NP; i++) for (let j = 0; j < NZ; j++) { const a = i * (NZ + 1) + j, b = a + NZ + 1; ind.push(a, b, a + 1, a + 1, b, b + 1); }
    return { pos, nor, ind };
  },
  // ---------- BufferGeometry with head skinning + the template's head-height morphs ----------
  geo(pos, nor, ind, uv, headIdx, keys) {
    const g = new THREE.BufferGeometry(), n = pos.length / 3;
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv || new Array(n * 2).fill(0.5), 2));
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { si[i * 4] = headIdx; sw[i * 4] = 1; }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(ind, 1) : new THREE.Uint16BufferAttribute(ind, 1));
    if (!nor) g.computeVertexNormals();
    const dict = {}, morphs = [];
    for (const [k, d] of keys) { const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = d[0]; a[i * 3 + 1] = d[1]; a[i * 3 + 2] = d[2]; } dict[k] = morphs.length; morphs.push(new THREE.Float32BufferAttribute(a, 3)); }
    if (morphs.length) { g.morphAttributes.position = morphs; g.morphTargetsRelative = true; }
    g.computeBoundingSphere(); g.userData.helmet45 = true;
    return { geo: g, dict };
  },
  build(lo, headIdx, keys) {
    const S = this.shell(lo ? 40 : 84, lo ? 18 : 40), out = {};
    // outer shell
    const pos = [], uv = []; for (const p of S.P) pos.push(...p); for (const t of S.uv) uv.push(...t);
    const shell = this.geo(pos, null, S.idx, uv, headIdx, keys);
    // make sure the normals face out (flip once if the winding came out inward)
    const na = shell.geo.attributes.normal, pa = shell.geo.attributes.position, k = Math.floor(S.NT / 3);
    if ((pa.getX(k) - this.C[0]) * na.getX(k) + pa.getY(k) * na.getY(k) + (pa.getZ(k) - this.C[2]) * na.getZ(k) < 0) { const ia = shell.geo.index.array; for (let i = 0; i < ia.length; i += 3) { const t = ia[i + 1]; ia[i + 1] = ia[i + 2]; ia[i + 2] = t; } shell.geo.computeVertexNormals(); }
    out.helmet = shell;
    // padding: inner surface + rim band joining the two edges + ear holes
    const pp = [], pi = []; for (const p of S.PI) pp.push(...p); pi.push(...S.pidx);
    const o = S.P.length, NT = S.NT; for (const p of S.P) pp.push(...p);   // outer copy for the rim
    for (let i = 0; i < S.NP; i++) { const i2 = (i + 1) % S.NP, a = i * NT + NT - 1, b = i2 * NT + NT - 1; pi.push(a, b, o + a, b, o + b, o + a); }
    for (const side of [1, -1]) {   // ear hole: dark disc just outside the shell over the ear
      const c = this.pt(1.57 * side, 1.772, [0, 0, 0], 0.0012), base = pp.length / 3; pp.push(c[0], c[1], c[2]);
      for (let s = 0; s <= 14; s++) { const a = (s / 14) * Math.PI * 2; pp.push(c[0] + Math.cos(a) * 0.016, c[1], c[2] + Math.sin(a) * 0.013); }
      for (let s = 0; s < 14; s++) pi.push(base, base + 1 + s, base + 2 + s);
    }
    const pad = this.geo(pp, null, pi, null, headIdx, keys); pad.geo.computeVertexNormals(); out.hpad = pad;
    for (const s of [0, 1, 2]) { const t = this.maskBars(s, lo); out['mask' + s] = this.geo(t.pos, t.nor, t.ind, null, headIdx, keys); }
    if (!lo) {
      const c = this.chin(); out.chincup = this.geo(c.pos, c.nor, c.ind, null, headIdx, keys);
      const st = this.straps(); out.straps = this.geo(st.pos, st.nor, st.ind, null, headIdx, keys);
      const v = this.visor(false); out.visor = this.geo(v.pos, v.nor, v.ind, null, headIdx, keys);
    }
    return out;
  },
  install(PM, meta) {
    const keys = []; const JK = meta.jointKeys || {};
    for (const k in (PM.parts.helmet && PM.parts.helmet.dict) || {}) { const d = JK[k] && JK[k].head; if (d && (d[0] || d[1] || d[2])) keys.push([k, d]); }
    const near = this.build(false, PM.order.indexOf('head'), keys);
    for (const n in near) { const old = PM.parts[n]; if (old && old.geo && old.geo !== near[n].geo) { try { old.geo.dispose(); } catch (e) { } } PM.parts[n] = near[n]; }
    const P1 = PM.parts1 && Object.values(PM.parts1)[0];
    if (P1) {
      const far = this.build(true, P1.order.indexOf('head'), keys);
      PM.parts1.helmet = Object.assign(far.helmet, { order: P1.order }); PM.parts1.mask = Object.assign(far.mask1, { order: P1.order }); PM.parts1.hpad = Object.assign(far.hpad, { order: P1.order });
      if (PM._pg) { delete PM._pg.helmet; delete PM._pg.mask; }
    }
    PM.helmet45 = true;
  },
};
