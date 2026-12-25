'use strict';
// =====================================================================
//  APPEARANCE — one deterministic look per player (face, skin, hair, beard, gear), used everywhere:
//  the on-field model, roster cards, recruiting, the draft, cutscenes and the career hub.
//  Everything derives from a single seed stored on the player, so a player never changes looks
//  when his ratings, team or league change — only his uniform does.
// =====================================================================
const APPEAR = {
  SKIN: ['#f3d2b3', '#e5b98f', '#c99068', '#a8704a', '#8a5636', '#6b3f26', '#4f2d1b'],
  HAIRC: ['#14100d', '#2b1d14', '#4a3020', '#6b4a2b', '#a77b45', '#d6b06a', '#7a2f1c'],
  rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; },
  hash(str) { let h = 2166136261; for (const c of String(str)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; },
  cache: new Map(),
  // ---- accurate looks: the default look is a stable placeholder seeded from the roster identity (never inferred from a
  // name, position or team). Anyone can set a player's real appearance here; it is stored on this device under its own
  // key (saves are never touched) and every surface — 3D model, portraits, depth charts, cards, replays — follows it.
  OVR_KEY: 'rtg_appear_ovr', _ovr: null, ver: 0, mcache: new Map(),
  ovr() { if (!this._ovr) { try { this._ovr = JSON.parse(localStorage.getItem(this.OVR_KEY) || '{}') || {}; } catch (e) { this._ovr = {}; } } return this._ovr; },
  look(seed) { return this.ovr()[(seed >>> 0) || 1] || null; },
  setLook(seed, o, name) {
    seed = (seed >>> 0) || 1; const all = this.ovr();
    if (o) all[seed] = Object.assign({}, o, name ? { name } : {}); else delete all[seed];
    try { localStorage.setItem(this.OVR_KEY, JSON.stringify(all)); } catch (e) { }
    this.bump();
  },
  // drop every cached look, portrait and on-field model so the next draw uses the new appearance
  bump() {
    this.ver++; this.mcache.clear();
    if (typeof P3D !== 'undefined') { P3D.ports && P3D.ports.clear(); for (const h of (P3D.hosts || new Map()).values()) { for (const ch of h.chars.values()) P3D.drop(ch, h, true); h.chars.clear(); } }
  },
  // ---- v43: the career player's own look lives in his save (C.player.look), so it follows the career to every device.
  // It wins over the device override for that one seed. A preview look (customization screen) wins over both.
  careerLook(seed) {
    if (this._preview && this._preview.seed === seed) return this._preview.look;
    const C = typeof CAREER !== 'undefined' ? CAREER.C : null, P = C && C.player;
    return P && P.look && P.ap != null && (P.ap >>> 0) === seed ? P.look : null;
  },
  lookKey(seed) { seed = (seed >>> 0) || 1; const o = this.careerLook(seed) || this.look(seed); return o ? 'v' + this.ver : ''; },
  // index fields are stored as indices; these map them to colours
  VISORC: ['rgba(30,30,30,.75)', 'rgba(255,170,40,.55)', 'rgba(120,200,255,.5)', 'rgba(220,220,230,.35)'],
  CLEATC: ['#111', '#f2f2f2', '#c9c9c9', 'team'],
  merge(B, o) {
    const m = Object.assign({}, B);
    for (const k of ['hair', 'beard', 'eyeBlack', 'visor', 'sleeve', 'gloves', 'towel', 'band', 'socksHigh', 'mask', 'fm', 'maskC', 'strapC', 'tat', 'tatSide', 'tatSeed', 'hand']) if (o[k] != null) m[k] = o[k];
    if (o.skinI != null) { m.skinI = o.skinI; m.skin = this.SKIN[o.skinI] || m.skin; }
    if (o.hairC != null) m.hairC = this.HAIRC[o.hairC] || m.hairC;
    if (o.visorC != null) m.visorC = this.VISORC[o.visorC] || m.visorC;
    if (o.cleat != null) m.cleat = this.CLEATC[o.cleat] === 'team' ? m.cleat : (this.CLEATC[o.cleat] || m.cleat);
    if (o.morph) m.morph = Object.assign({}, o.morph);
    m.custom = true; return m;
  },
  of(seed) {
    seed = (seed >>> 0) || 1;
    const cl = this.careerLook(seed), o = cl || (this._ovr === null ? this.look(seed) : this._ovr[seed]);
    if (o) { const k = seed + ':' + this.ver + (cl ? ':c' : ''); let m = this.mcache.get(k); if (!m) { m = this.merge(this.base(seed), o); this.mcache.set(k, m); } return m; }
    return this.base(seed);
  },
  base(seed) {
    seed = (seed >>> 0) || 1; const c = this.cache.get(seed); if (c) return c;
    const r = this.rng(seed), pick = (a) => a[Math.floor(r() * a.length)], wpick = (ws) => { let t = r() * ws.reduce((a, b) => a + b, 0); for (let i = 0; i < ws.length; i++) { t -= ws[i]; if (t <= 0) return i; } return ws.length - 1; };
    const skin = wpick([10, 12, 12, 14, 18, 20, 14]);
    const dark = skin >= 4;
    const A = {
      skin: this.SKIN[skin], skinI: skin,
      jaw: 0.86 + r() * 0.26, // face width
      chin: r() * 1, nose: Math.floor(r() * 3), eyes: Math.floor(r() * 3), brow: 0.6 + r() * 0.8,
      hair: dark ? pick([0, 1, 2, 3, 4, 5, 6, 2, 1]) : pick([0, 1, 2, 7, 6, 1, 2]), // 0 buzz 1 short 2 fade 3 twists 4 locs 5 afro 6 curly 7 flow
      hairC: dark ? this.HAIRC[wpick([60, 25, 10, 3, 1, 1, 0])] : this.HAIRC[wpick([10, 22, 22, 18, 12, 8, 6])],
      beard: wpick([40, 22, 18, 12, 8]), // 0 none 1 stubble 2 goatee 3 short beard 4 full
      eyeBlack: r() < 0.38, visor: r() < 0.22, visorC: pick(['rgba(30,30,30,.75)', 'rgba(255,170,40,.55)', 'rgba(120,200,255,.5)']),
      sleeve: wpick([45, 22, 18, 15]), // 0 none 1 black 2 white 3 team
      gloves: wpick([30, 40, 30]), // 0 white 1 black 2 team
      towel: r() < 0.35, band: r() < 0.4, socksHigh: r() < 0.5, cleat: pick(['#111', '#f2f2f2', '#111', '#c9c9c9']),
      mask: Math.floor(r() * 3), age: r(),
    };
    // v27 (drawn after every older field, so existing looks are unchanged): tattoo 0 none 1 forearm script 2 sleeve 3 band
    A.tat = wpick([62, 13, 13, 12]); A.tatSide = r() < 0.5 ? 1 : -1; A.tatSeed = r();
    this.cache.set(seed, A); return A;
  },
  // seed for a career (Road to Glory) player so his look stays fixed across HS → college → NFL
  seedFor(first, last, num) { return this.hash((first || '') + '|' + (last || '') + '|' + (num || 0)); },
  // a PLAYER's picture: the improved 3D model (P3D.portrait) everywhere it can render; the SVG bust is kept for coaches,
  // executives and the explicit 2D mode. o: { c1, c2, num, w, size, hin, pos, name }
  hinOf(h) { const m = /(\d+)\s*'\s*(\d+)/.exec(String(h || '')); return m ? +m[1] * 12 + +m[2] : +h > 50 ? +h : 73; },
  player(seed, o = {}) {
    const L = this.careerLook(seed >>> 0), h = typeof P3D !== 'undefined' && P3D.portrait ? P3D.portrait({ ap: seed, num: o.num, name: o.name, pos: o.pos, hin: o.hin, w: o.w, c1: o.c1, c2: o.c2, size: o.size, full: o.full, lefty: o.lefty != null ? o.lefty : !!(L && L.hand === 'L') }) : null;
    return h || this.portrait(seed, o);
  },
  // ---------------- SVG portrait (bust) ----------------
  // o: { c1, c2, num, helmet:bool, w (weight), size }
  portrait(seed, o = {}) {
    const A = this.of(seed), c1 = o.c1 || '#3b4a6b', c2 = o.c2 || '#ffffff', w = o.w || 210, sz = o.size || 120, id = 'p' + seed.toString(36) + (o.helmet ? 'h' : '');
    const bulk = Math.max(0, Math.min(1, (w - 170) / 160)), sh = 34 + bulk * 14, neck = 11 + bulk * 6;
    const jaw = A.jaw * (1 + bulk * 0.12), fx = 50, fy = 47, fw = 15.5 * jaw, fh = 19;
    const dk = (h, a) => RN && RN.shade ? RN.shade(h, a) : h;
    const light = RN && RN.isLight ? RN.isLight(c1) : false;
    const numC = light ? '#111' : (c2 === c1 ? '#fff' : c2);
    let hair = '';
    const hc = A.hairC, top = fy - fh * 0.92;
    switch (A.hair) {
      case 0: hair = `<path d="M${fx - fw} ${fy - 4} Q${fx - fw} ${top - 1} ${fx} ${top - 2} Q${fx + fw} ${top - 1} ${fx + fw} ${fy - 4} Q${fx + fw * 0.7} ${top + 3} ${fx} ${top + 2} Q${fx - fw * 0.7} ${top + 3} ${fx - fw} ${fy - 4}Z" fill="${hc}" opacity=".85"/>`; break;
      case 1: hair = `<path d="M${fx - fw - 1} ${fy - 3} Q${fx - fw - 2} ${top - 5} ${fx} ${top - 6} Q${fx + fw + 2} ${top - 5} ${fx + fw + 1} ${fy - 3} Q${fx + fw * 0.6} ${top + 1} ${fx} ${top + 1} Q${fx - fw * 0.6} ${top + 1} ${fx - fw - 1} ${fy - 3}Z" fill="${hc}"/>`; break;
      case 2: hair = `<path d="M${fx - fw + 1} ${fy - 8} Q${fx - fw} ${top - 7} ${fx} ${top - 9} Q${fx + fw} ${top - 7} ${fx + fw - 1} ${fy - 8} Q${fx + fw * 0.5} ${top} ${fx} ${top - 1} Q${fx - fw * 0.5} ${top} ${fx - fw + 1} ${fy - 8}Z" fill="${hc}"/><path d="M${fx - fw} ${fy - 6} L${fx - fw + 2} ${fy - 1}M${fx + fw} ${fy - 6} L${fx + fw - 2} ${fy - 1}" stroke="${hc}" stroke-width="1" opacity=".5"/>`; break;
      case 3: { let s = ''; for (let i = -4; i <= 4; i++) s += `<circle cx="${fx + i * fw / 4.4}" cy="${top - 4 + Math.abs(i) * 1.6}" r="3.3" fill="${hc}"/>`; hair = s; break; }
      case 4: { let s = ''; for (let i = -5; i <= 5; i++) { const x = fx + i * fw / 5; s += `<path d="M${x} ${top - 3} q${i * 0.6} 14 ${i * 1.4} ${22 + Math.abs(i)}" stroke="${hc}" stroke-width="3.4" stroke-linecap="round" fill="none"/>`; } hair = `<ellipse cx="${fx}" cy="${top}" rx="${fw + 1}" ry="8" fill="${hc}"/>` + s; break; }
      case 5: hair = `<ellipse cx="${fx}" cy="${top + 1}" rx="${fw + 7}" ry="15" fill="${hc}"/>`; break;
      case 6: { let s = ''; for (let i = -3; i <= 3; i++) s += `<circle cx="${fx + i * fw / 3.2}" cy="${top - 2 + Math.abs(i)}" r="5" fill="${hc}"/>`; hair = s; break; }
      default: hair = `<path d="M${fx - fw - 2} ${fy + 2} Q${fx - fw - 5} ${top - 8} ${fx} ${top - 8} Q${fx + fw + 6} ${top - 8} ${fx + fw + 3} ${fy + 4} Q${fx + fw} ${top + 3} ${fx - 3} ${top + 1} Q${fx - fw} ${top + 4} ${fx - fw - 2} ${fy + 2}Z" fill="${hc}"/>`;
    }
    const eyeY = fy - 2, ex = fw * 0.46, ew = [2.4, 2.0, 2.7][A.eyes];
    const brows = `<path d="M${fx - ex - 4} ${eyeY - 4.5} q4 -${A.brow * 2} 8 0M${fx + ex - 4} ${eyeY - 4.5} q4 -${A.brow * 2} 8 0" stroke="${dk(A.hairC, -10)}" stroke-width="${1.3 + A.brow * 0.6}" fill="none" stroke-linecap="round"/>`;
    const eye = (x) => `<path d="M${x - ew - 0.6} ${eyeY} q${ew + 0.6} -2 ${2 * ew + 1.2} 0 q-${ew + 0.6} 1.5 -${2 * ew + 1.2} 0Z" fill="#efe9e2"/><circle cx="${x}" cy="${eyeY + 0.1}" r="1.2" fill="#3b2516"/><circle cx="${x}" cy="${eyeY + 0.1}" r=".55" fill="#0b0705"/><circle cx="${x + 0.4}" cy="${eyeY - 0.3}" r=".3" fill="#fff" opacity=".8"/><path d="M${x - ew - 0.7} ${eyeY + 0.1} q${ew + 0.7} -2.4 ${2 * ew + 1.4} 0" stroke="${dk(A.skin, -60)}" stroke-width=".9" fill="none"/>`;
    const eyes = eye(fx - ex) + eye(fx + ex);
    const nose = [`<path d="M${fx} ${eyeY + 1} l-2.2 8 q2.2 1.6 4.4 0" stroke="${dk(A.skin, -40)}" stroke-width="1.1" fill="none"/>`, `<path d="M${fx - 1} ${eyeY + 1} l-3 9 q4 2 7 0 l-2.5 -2" stroke="${dk(A.skin, -40)}" stroke-width="1.2" fill="none"/>`, `<path d="M${fx} ${eyeY + 2} q-1 5 -3.4 7.5 q3.4 1.5 6.8 0" stroke="${dk(A.skin, -40)}" stroke-width="1.1" fill="none"/>`][A.nose];
    const mouthY = fy + fh * 0.55;
    const mouth = `<path d="M${fx - 5} ${mouthY} q5 ${o.smile ? 3 : 1.2} 10 0" stroke="${dk(A.skin, -55)}" stroke-width="1.4" fill="none" stroke-linecap="round"/>`;
    const beardC = dk(A.hairC, 0);
    const beard = [``, `<path d="M${fx - fw + 1} ${fy + 3} Q${fx} ${fy + fh + 4} ${fx + fw - 1} ${fy + 3}" stroke="${beardC}" stroke-width="3" opacity=".28" fill="none"/>`,
      `<path d="M${fx - 6} ${mouthY - 3} q6 -2 12 0 M${fx - 4} ${mouthY + 3} q4 6 8 0" stroke="${beardC}" stroke-width="2.4" fill="none" opacity=".9"/>`,
      `<path d="M${fx - fw} ${fy + 1} Q${fx - fw + 1} ${fy + fh + 3} ${fx} ${fy + fh + 4} Q${fx + fw - 1} ${fy + fh + 3} ${fx + fw} ${fy + 1} L${fx + fw - 3} ${fy + 4} Q${fx} ${fy + fh - 2} ${fx - fw + 3} ${fy + 4}Z" fill="${beardC}" opacity=".85"/>`,
      `<path d="M${fx - fw - 1} ${fy - 1} Q${fx - fw} ${fy + fh + 8} ${fx} ${fy + fh + 9} Q${fx + fw} ${fy + fh + 8} ${fx + fw + 1} ${fy - 1} L${fx + fw - 4} ${fy + 5} Q${fx} ${mouthY - 1} ${fx - fw + 4} ${fy + 5}Z" fill="${beardC}"/><path d="M${fx - 5} ${mouthY} q5 1.2 10 0" stroke="${dk(A.skin, -55)}" stroke-width="1.4" fill="none"/>`][A.beard];
    const eb = A.eyeBlack ? `<rect x="${fx - ex - 3.5}" y="${eyeY + 3}" width="7" height="2.4" rx="1" fill="#111"/><rect x="${fx + ex - 3.5}" y="${eyeY + 3}" width="7" height="2.4" rx="1" fill="#111"/>` : '';
    const shoulders = `<path d="M${50 - sh} 120 L${50 - sh} ${96 - bulk * 3} Q${50 - sh} ${82 - bulk * 3} ${50 - sh * 0.62} ${80 - bulk * 2} L${50 - neck} 77 Q50 86 ${50 + neck} 77 L${50 + sh * 0.62} ${80 - bulk * 2} Q${50 + sh} ${82 - bulk * 3} ${50 + sh} ${96 - bulk * 3} L${50 + sh} 120Z" fill="url(#j${id})"/>
      <path d="M${50 - neck - 3} 77 Q50 90 ${50 + neck + 3} 77" stroke="${c2}" stroke-width="2.6" fill="none"/>
      <path d="M${50 - sh} ${100} L${50 - sh * 0.7} ${96}M${50 + sh} ${100} L${50 + sh * 0.7} ${96}" stroke="${c2}" stroke-width="3" opacity=".9"/>
      ${o.num != null ? `<text x="50" y="${113 - bulk * 2}" text-anchor="middle" font-family="Oswald,Impact,sans-serif" font-weight="900" font-size="${22 + bulk * 3}" fill="${numC}" stroke="${light ? 'none' : 'rgba(0,0,0,.35)'}" stroke-width=".8">${o.num}</text>` : ''}`;
    const neckEl = `<path d="M${50 - neck} 62 L${50 - neck} 80 Q50 88 ${50 + neck} 80 L${50 + neck} 62Z" fill="${dk(A.skin, -18)}"/>`;
    const ear = `<ellipse cx="${fx - fw}" cy="${fy}" rx="2.6" ry="4.4" fill="${dk(A.skin, -12)}"/><ellipse cx="${fx + fw}" cy="${fy}" rx="2.6" ry="4.4" fill="${dk(A.skin, -12)}"/>`;
    const head = `<path d="M${fx - fw} ${fy - 6} Q${fx - fw} ${top - 1} ${fx} ${top - 1} Q${fx + fw} ${top - 1} ${fx + fw} ${fy - 6} L${fx + fw * 0.92} ${fy + 8} Q${fx + fw * (0.5 + A.chin * 0.2)} ${fy + fh + 1} ${fx} ${fy + fh + 1} Q${fx - fw * (0.5 + A.chin * 0.2)} ${fy + fh + 1} ${fx - fw * 0.92} ${fy + 8}Z" fill="url(#s${id})"/>`;
    let helmet = '';
    if (o.helmet) {
      const hcol = o.hc || c1, mask = A.mask, mk = o.maskC || '#d8d8d8';
      helmet = `<path d="M${fx - fw - 7} ${fy + 8} Q${fx - fw - 10} ${top - 12} ${fx + 2} ${top - 13} Q${fx + fw + 12} ${top - 11} ${fx + fw + 9} ${fy + 4} L${fx + fw + 6} ${fy + 12} L${fx + fw - 2} ${fy + 2} L${fx - fw + 2} ${fy + 2} L${fx - fw - 3} ${fy + 14}Z" fill="${hcol}"/>
        <path d="M${fx - 2} ${top - 13} L${fx - 2} ${fy - 10}M${fx + 2} ${top - 13} L${fx + 2} ${fy - 10}" stroke="${c2}" stroke-width="2.4"/>
        <ellipse cx="${fx - fw * 0.5}" cy="${top - 4}" rx="7" ry="3" fill="rgba(255,255,255,.35)" transform="rotate(-20 ${fx - fw * 0.5} ${top - 4})"/>
        ${A.visor ? `<rect x="${fx - fw + 1}" y="${eyeY - 5}" width="${fw * 2 - 2}" height="9" rx="3" fill="${A.visorC}"/>` : ''}
        <g stroke="${mk}" stroke-width="2" fill="none" stroke-linecap="round"><path d="M${fx - fw - 2} ${eyeY + 6} L${fx + fw + 2} ${eyeY + 6}"/>${mask > 0 ? `<path d="M${fx - fw} ${eyeY + 12} L${fx + fw} ${eyeY + 12}"/>` : ''}${mask > 1 ? `<path d="M${fx - fw + 2} ${eyeY + 17} L${fx + fw - 2} ${eyeY + 17}M${fx} ${eyeY + 6} L${fx} ${eyeY + 18}"/>` : ''}<path d="M${fx - fw - 3} ${eyeY - 2} L${fx - fw - 2} ${eyeY + 14} M${fx + fw + 3} ${eyeY - 2} L${fx + fw + 2} ${eyeY + 14}"/></g>
        <path d="M${fx - fw + 2} ${fy + fh - 2} Q${fx} ${fy + fh + 6} ${fx + fw - 2} ${fy + fh - 2}" stroke="#222" stroke-width="2.2" fill="none"/>`;
    }
    return `<svg class="portrait" viewBox="0 0 100 120" width="${sz}" height="${sz * 1.2}" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="j${id}" x1="0" x2="1"><stop offset="0" stop-color="${dk(c1, 25)}"/><stop offset=".55" stop-color="${c1}"/><stop offset="1" stop-color="${dk(c1, -35)}"/></linearGradient>
      <radialGradient id="s${id}" cx=".42" cy=".38" r=".75"><stop offset="0" stop-color="${dk(A.skin, 14)}"/><stop offset=".7" stop-color="${A.skin}"/><stop offset="1" stop-color="${dk(A.skin, -26)}"/></radialGradient></defs>
      ${neckEl}${shoulders}${o.helmet ? '' : ear}${head}${o.helmet ? '' : hair}${brows}${eyes}${nose}${beard}${mouth}${eb}${helmet}
    </svg>`;
  },
};

// the look editor: any element with data-look="<seed>" opens it (depth charts, player cards)
APPEAR.editor = (seed, name, onDone) => {
  seed = (seed >>> 0) || 1; const cur = APPEAR.of(seed), o = Object.assign({}, APPEAR.look(seed) || {});
  const val = (k, d) => o[k] != null ? o[k] : d;
  const draw = () => {
    const sw = APPEAR.SKIN.map((c, i) => `<button class="lk-sw ${val('skinI', cur.skinI) === i ? 'on' : ''}" data-k="skinI" data-v="${i}" style="background:${c}" title="Tone ${i + 1}"></button>`).join('');
    const hc = APPEAR.HAIRC.map((c, i) => `<button class="lk-sw ${APPEAR.HAIRC[val('hairC', APPEAR.HAIRC.indexOf(cur.hairC))] === c ? 'on' : ''}" data-k="hairC" data-v="${i}" style="background:${c}"></button>`).join('');
    const hs = ['Buzz', 'Short', 'Fade', 'Twists', 'Locs', 'Afro', 'Curly', 'Flow'].map((n, i) => `<button class="lk-b ${val('hair', cur.hair) === i ? 'on' : ''}" data-k="hair" data-v="${i}">${n}</button>`).join('');
    const bd = ['None', 'Stubble', 'Goatee', 'Short', 'Full'].map((n, i) => `<button class="lk-b ${val('beard', cur.beard) === i ? 'on' : ''}" data-k="beard" data-v="${i}">${n}</button>`).join('');
    const prev = APPEAR.portrait(seed, { size: 120, name, num: '' });   // the live preview is the SVG bust (instant); the 3D portrait re-renders on save
    UI.modal(`<h2>PLAYER LOOK${name ? ' · ' + U.esc(name) : ''}</h2>
      <p class="lk-note">Default looks are placeholders kept stable for each roster player — the game never guesses skin tone from a name, position or team. If you know how this player really looks, set it here; it applies everywhere on this device.</p>
      <div class="lk-grid"><div class="lk-prev">${prev}</div><div><h4>SKIN TONE</h4><div class="lk-row">${sw}</div><h4>HAIR</h4><div class="lk-row">${hs}</div><div class="lk-row">${hc}</div><h4>FACIAL HAIR</h4><div class="lk-row">${bd}</div></div></div>
      <div class="row end"><button class="btn ghost" data-m="reset">Back to default</button><button class="btn" data-m="cancel">Cancel</button><button class="btn gold" data-m="save">Save look</button></div>`, (m) => {
        if (m === 'save') { APPEAR.setLook(seed, Object.keys(o).length ? o : null, name); UI.closeModal(); onDone && onDone(); }
        else if (m === 'reset') { APPEAR.setLook(seed, null); UI.closeModal(); onDone && onDone(); }
        else UI.closeModal();
      });
    const box = document.getElementById('modal') || document.body;
    box.querySelectorAll('[data-k]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); o[b.dataset.k] = +b.dataset.v; const keep = APPEAR._ovr[seed]; APPEAR._ovr[seed] = o; APPEAR.mcache.clear(); APPEAR.ver++; draw(); if (keep) APPEAR._ovr[seed] = keep; else delete APPEAR._ovr[seed]; APPEAR.mcache.clear(); APPEAR.ver++; });
  };
  APPEAR.ovr(); draw();
};
if (typeof document !== 'undefined') document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-look]'); if (!b) return; e.preventDefault(); e.stopPropagation(); APPEAR.editor(+b.dataset.look, b.dataset.lookname || '', () => { UI.toast('Look saved — it shows everywhere on this device'); const f = b.closest('[data-lookwrap]'); if (f && f.dataset.lookwrap) { const n = f.querySelector('.lk-face'); if (n) n.innerHTML = APPEAR.player(+b.dataset.look, JSON.parse(f.dataset.lookwrap)); } }); }, true);
