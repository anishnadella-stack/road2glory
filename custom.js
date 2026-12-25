'use strict';
// =====================================================================
//  CUSTOM (v43) — full player customization: PLAYER INFO · APPEARANCE · EQUIPMENT · UNIFORM.
//  Left: editable fields. Centre: the real in-game 3D model (drag to rotate, wheel / pinch / buttons to zoom),
//  re-rendered on every change. Right: the profile card. Purely cosmetic: ratings, physics and progression are
//  never touched. In an existing career height and weight stay locked (they feed the physics engine); they are
//  chosen once, at creation. The look is saved in the career (C.player.look) so it follows the save everywhere.
// =====================================================================
const CUSTOM = {
  STATES: ['AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'DC', 'FL', 'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD', 'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ', 'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC', 'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY'],
  HEIGHTS: ["5'7\"", "5'8\"", "5'9\"", "5'10\"", "5'11\"", "6'0\"", "6'1\"", "6'2\"", "6'3\"", "6'4\"", "6'5\"", "6'6\"", "6'7\""],
  FACE: [['jaw', 'Jaw width'], ['chin2', 'Chin'], ['cheek', 'Cheekbones'], ['brow', 'Brow ridge'], ['nose', 'Nose'], ['lips', 'Lips'], ['eyeset', 'Eye set'], ['long', 'Face length'], ['headw', 'Head width']],
  BUILD: [['power', 'Muscle'], ['lean', 'Lean / cut'], ['lineman', 'Frame (mass)']],
  PRESETS: [
    ['Classic', { jaw: 0.2, chin2: 0.1, cheek: 0.1, brow: 0.1, nose: 0.1, lips: 0.1, eyeset: 0.1, long: 0.1, headw: 0.1 }],
    ['Chiseled', { jaw: 0.85, chin2: 0.6, cheek: 0.7, brow: 0.5, nose: 0.2, lips: 0, eyeset: 0.3, long: 0.35, headw: 0 }],
    ['Round', { jaw: 0.4, chin2: -0.3, cheek: -0.3, brow: -0.2, nose: 0.3, lips: 0.4, eyeset: -0.1, long: -0.4, headw: 0.7 }],
    ['Long', { jaw: -0.2, chin2: 0.4, cheek: 0.3, brow: 0.2, nose: 0.5, lips: -0.1, eyeset: 0.2, long: 0.9, headw: -0.3 }],
    ['Broad', { jaw: 0.9, chin2: 0.2, cheek: 0.2, brow: 0.8, nose: 0.6, lips: 0.3, eyeset: 0, long: 0, headw: 0.85 }],
    ['Young', { jaw: -0.35, chin2: -0.2, cheek: -0.1, brow: -0.4, nose: -0.3, lips: 0.2, eyeset: -0.3, long: -0.2, headw: 0.1 }],
    ['Veteran', { jaw: 0.6, chin2: 0.3, cheek: 0.8, brow: 0.9, nose: 0.7, lips: -0.2, eyeset: 0.6, long: 0.3, headw: 0.3 }],
    ['Sharp', { jaw: 0.1, chin2: 0.8, cheek: 0.9, brow: 0.3, nose: -0.2, lips: -0.3, eyeset: 0.4, long: 0.5, headw: -0.4 }],
  ],
  // ---------- draft from a player ----------
  defaults(P, seed) {
    const B = APPEAR.base(seed), L = { v: 1, hand: 'R', skinI: B.skinI, hairC: Math.max(0, APPEAR.HAIRC.indexOf(B.hairC)), hair: B.hair, beard: B.beard, visor: !!B.visor, visorC: Math.max(0, APPEAR.VISORC.indexOf(B.visorC)),
      sleeve: B.sleeve, gloves: B.gloves, cleat: Math.max(0, APPEAR.CLEATC.indexOf(B.cleat)), tat: B.tat, tatSide: B.tatSide, tatSeed: B.tatSeed, towel: !!B.towel, band: !!B.band, socksHigh: !!B.socksHigh, eyeBlack: !!B.eyeBlack };
    try { if (PM.ready) { const w = PM.weights({ pos: P.pos, role: P.pos, w: P.weight }, B, seed); L.morph = {}; for (const [k] of this.FACE.concat(this.BUILD)) L.morph[k] = Math.round((w[k] || 0) * 100) / 100; } } catch (e) { }
    return L;
  },
  // ---------- open ----------
  // o: { C (edit mode) | draft (create mode: { first,last,num,pos,arch,height,weight,hometown,state,hsName,mascot,stars }), team: {name,abbr,c1,c2}, onSave(draft), onCancel() }
  async open(o) {
    const edit = !!o.C, C = o.C, P = edit ? C.player : o.draft;
    const seed = edit ? RTGUI.ap(P) : APPEAR.seedFor(P.first, P.last);
    if (typeof PM !== 'undefined' && !PM.ready && !PM.failed) { try { await PM.load(); } catch (e) { } }
    const T = o.team || (edit ? RTGUI.L(C).team : { name: 'CBC Cadets', abbr: 'CBC', c1: '#5b2a86', c2: '#f3c64b' });
    const D = { first: P.first || '', last: P.last || '', num: P.num != null ? P.num : 0, pos: P.pos, arch: P.arch, height: P.height || "6'0\"", weight: P.weight || 200,
      hometown: (P.hometown || '').replace(/,\s*[A-Z]{2}$/, '') || 'St. Louis', state: P.homeState || (/,\s*([A-Z]{2})$/.exec(P.hometown || '') || [])[1] || 'MO', hsName: P.hsName || (edit && C.level !== 'hs' ? '' : 'Christian Brothers College HS'), mascot: P.hsMascot || 'Cadets',
      look: Object.assign(this.defaults(P, seed), P.look ? JSON.parse(JSON.stringify(P.look)) : {}) };
    if (!D.look.morph) D.look.morph = this.defaults(P, seed).morph || {};
    const st = { D, init: JSON.stringify(D), tab: 'info', yaw: 0.25, zoom: 0, away: false, edit, seed, T, P, C, o };
    this.st = st; this.mount(); this.draw(); this.preview();
  },
  dirty() { return this.st && JSON.stringify(this.st.D) !== this.st.init; },
  // ---------- DOM ----------
  mount() {
    let el = document.getElementById('custom'); if (el) el.remove();
    el = document.createElement('div'); el.id = 'custom'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Customize player'); document.body.appendChild(el);
    el.innerHTML = `<div class="cu-top"><div class="cu-kick">ROAD TO GLORY · ${this.st.edit ? 'CUSTOMIZE PLAYER' : 'CREATE YOUR PLAYER'}</div><div class="cu-tabs" role="tablist">${[['info', 'PLAYER INFO'], ['look', 'APPEARANCE'], ['gear', 'EQUIPMENT'], ['uni', 'UNIFORM']].map(([k, n]) => `<button role="tab" data-cutab="${k}">${n}</button>`).join('')}</div><button class="cu-x" data-cu="cancel" aria-label="Close">✕</button></div>
      <div class="cu-body"><div class="cu-left" id="cuLeft"></div>
        <div class="cu-mid"><div class="cu-stage" id="cuStage"><canvas id="cuCv" width="560" height="760"></canvas><div class="cu-noimg hidden" id="cuNo"></div>
          <div class="cu-ctl"><button data-cu="rotl" aria-label="Rotate left">⟲</button><button data-cu="zin" aria-label="Zoom in">＋</button><button data-cu="zout" aria-label="Zoom out">－</button><button data-cu="rotr" aria-label="Rotate right">⟳</button><button data-cu="face">FACE</button><button data-cu="body">BODY</button></div>
          <div class="cu-hint">Drag to rotate · scroll / pinch to zoom</div></div></div>
        <div class="cu-right" id="cuCard"></div></div>
      <div class="cu-foot"><button class="btn ghost" data-cu="reset">Restore defaults</button><span class="cu-dirty" id="cuDirty"></span><button class="btn ghost" data-cu="cancel">Cancel</button><button class="btn gold" data-cu="save">${this.st.edit ? 'SAVE PLAYER' : 'USE THIS LOOK'}</button></div>`;
    el.addEventListener('click', (e) => this.click(e));
    el.addEventListener('input', (e) => this.input(e)); el.addEventListener('change', (e) => this.input(e, true));
    // rotate / zoom
    const cv = el.querySelector('#cuCv'), pts = new Map(); let pinch0 = 0, z0 = 0;
    cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); z0 = this.st.zoom; } });
    cv.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return; const prev = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); this.st.zoom = U.clamp(z0 + (d - pinch0) / 260, 0, 1); }
      else this.st.yaw += (e.clientX - prev[0]) * 0.012;
      this.preview();
    });
    const up = (e) => pts.delete(e.pointerId); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => { e.preventDefault(); this.st.zoom = U.clamp(this.st.zoom - e.deltaY * 0.0012, 0, 1); this.preview(); }, { passive: false });
    this._key = (e) => { if (!document.getElementById('custom')) return; if (e.key === 'Escape') { e.stopPropagation(); this.close(false); } };
    addEventListener('keydown', this._key, true);
  },
  sel(k, cur, opts) { return `<select data-f="${k}">${opts.map(([v, n]) => `<option value="${U.esc(String(v))}" ${String(v) === String(cur) ? 'selected' : ''}>${U.esc(n)}</option>`).join('')}</select>`; },
  chips(k, cur, names, cls) { return `<div class="cu-chips">${names.map((n, i) => `<button class="cu-chip ${cls || ''} ${cur === i ? 'on' : ''}" data-set="${k}:${i}">${n}</button>`).join('')}</div>`; },
  tog(k, cur, label) { return `<button class="cu-tog ${cur ? 'on' : ''}" data-tog="${k}" aria-pressed="${!!cur}"><i></i>${label}</button>`; },
  slider(k, v, n, lo, hi) { return `<label class="cu-sl"><span>${n}</span><input type="range" min="${lo}" max="${hi}" step="1" value="${Math.round(v * 100)}" data-m="${k}"><b>${Math.round(v * 100)}</b></label>`; },
  row(n, h, note) { return `<div class="cu-row"><span class="cu-lab">${n}</span><div class="cu-in">${h}${note ? `<small>${note}</small>` : ''}</div></div>`; },
  left() {
    const st = this.st, D = st.D, L = D.look, P = st.P, locked = st.edit;
    const posName = POSITIONS[D.pos] ? POSITIONS[D.pos].name : D.pos, arch = (ARCHETYPES[D.pos] || []).find((a) => a.id === D.arch);
    if (st.tab === 'info') return `<h3>PLAYER INFO</h3>
      ${this.row('First name', `<input data-f="first" value="${U.esc(D.first)}" maxlength="16">`)}
      ${this.row('Last name', `<input data-f="last" value="${U.esc(D.last)}" maxlength="18">`)}
      ${this.row('Jersey #', `<input data-f="num" type="number" min="0" max="99" inputmode="numeric" value="${D.num}">`)}
      ${this.row('Position', `<div class="cu-ro">${U.esc(posName)}${arch ? ' · ' + U.esc(arch.name) : ''}</div>`, locked ? 'Set when the career began — it shapes your ratings.' : 'Chosen in the previous steps.')}
      ${this.row('Handedness', this.chips('hand', L.hand === 'L' ? 1 : 0, ['Right', 'Left']), 'Which hand carries and throws the ball on the 3D model.')}
      ${this.row('Height', locked ? `<div class="cu-ro">${U.esc(D.height)}</div>` : this.sel('height', D.height, this.HEIGHTS.map((h) => [h, h])), locked ? 'Locked after creation (it feeds the game physics).' : '')}
      ${this.row('Weight', locked ? `<div class="cu-ro">${D.weight} lb</div>` : `<input data-f="weight" type="number" min="150" max="320" inputmode="numeric" value="${D.weight}">`, locked ? 'Your body changes through training, not here.' : '150–320 lb')}
      ${this.row('Home state', this.sel('state', D.state, this.STATES.map((s) => [s, s])))}
      ${this.row('Hometown', `<input data-f="hometown" value="${U.esc(D.hometown)}" maxlength="24">`)}
      ${this.row('High school', `<input data-f="hsName" value="${U.esc(D.hsName)}" maxlength="36">`, st.edit && st.C.level === 'hs' ? 'Shown on your profile; your schedule and roster stay CBC\u2019s.' : '')}
      ${this.row('HS mascot', `<input data-f="mascot" value="${U.esc(D.mascot)}" maxlength="20">`)}
      ${this.row('Class', `<div class="cu-ro">${U.esc(this.classYear())}</div>`)}`;
    if (st.tab === 'look') {
      const sw = APPEAR.SKIN.map((c, i) => `<button class="cu-sw ${L.skinI === i ? 'on' : ''}" data-set="skinI:${i}" style="background:${c}" aria-label="Skin tone ${i + 1}"></button>`).join('');
      const hc = APPEAR.HAIRC.map((c, i) => `<button class="cu-sw ${L.hairC === i ? 'on' : ''}" data-set="hairC:${i}" style="background:${c}" aria-label="Hair colour ${i + 1}"></button>`).join('');
      const m = L.morph || {};
      return `<h3>APPEARANCE</h3>
        ${this.row('Skin tone', `<div class="cu-sws">${sw}</div>`)}
        ${this.row('Face preset', this.chips('preset', -1, this.PRESETS.map((x) => x[0]), 'sm'))}
        <div class="cu-sub">FACE SCULPT</div>${this.FACE.map(([k, n]) => this.slider(k, m[k] || 0, n, -45, 90)).join('')}
        ${this.row('Hair', this.chips('hair', L.hair, ['Buzz', 'Short', 'Fade', 'Twists', 'Locs', 'Afro', 'Curly', 'Flow'], 'sm'), 'Twists, locs and flow hang out of the helmet in 3D; every style shows in Classic 2D.')}
        ${this.row('Hair colour', `<div class="cu-sws">${hc}</div>`, 'Also colours brows and facial hair.')}
        ${this.row('Facial hair', this.chips('beard', L.beard, ['None', 'Stubble', 'Goatee', 'Short beard', 'Full beard'], 'sm'))}
        <div class="cu-sub">BUILD <small>visual only — ratings come from training</small></div>${this.BUILD.map(([k, n]) => this.slider(k, m[k] || 0, n, 0, 125)).join('')}`;
    }
    if (st.tab === 'gear') return `<h3>EQUIPMENT</h3>
      ${this.row('Facemask', this.chips('fm', L.fm == null ? -1 : L.fm, ['Open (skill)', 'Hybrid', 'Cage (lineman)'], 'sm'), L.fm == null ? 'Using your position\u2019s default.' : '')}
      ${this.row('Facemask colour', this.chips('maskC', L.maskC || 0, ['Team default', 'White', 'Black', 'Team accent', 'Shell colour'], 'sm'))}
      ${this.row('Chin strap', this.chips('strapC', L.strapC || 0, ['White', 'Black', 'Team accent'], 'sm'))}
      ${this.row('Visor', this.tog('visor', L.visor, L.visor ? 'On' : 'Off') + (L.visor ? this.chips('visorC', L.visorC, ['Smoke', 'Gold iridium', 'Blue iridium', 'Clear'], 'sm') : ''))}
      ${this.row('Arm sleeves', this.chips('sleeve', L.sleeve, ['None', 'Black', 'White', 'Team'], 'sm'))}
      ${this.row('Gloves', this.chips('gloves', L.gloves, ['White', 'Black', 'Team'], 'sm'))}
      ${this.row('Cleats', this.chips('cleat', L.cleat, ['Black', 'White', 'Silver'], 'sm'))}
      ${this.row('Tattoo', this.chips('tat', L.tat, ['None', 'Forearm script', 'Full sleeve', 'Arm band'], 'sm') + (L.tat ? this.chips('tatSide', L.tatSide === 1 ? 1 : 0, ['Right arm', 'Left arm'], 'sm') : ''))}
      <div class="cu-sub">CLASSIC 2D FIELD <small>these show on the 2D field view</small></div>
      <div class="cu-togs">${this.tog('towel', L.towel, 'Towel')}${this.tog('band', L.band, 'Wristbands')}${this.tog('socksHigh', L.socksHigh, 'High socks')}${this.tog('eyeBlack', L.eyeBlack, 'Eye black')}</div>`;
    return `<h3>UNIFORM</h3>
      ${this.row('Team', `<div class="cu-ro"><i class="cu-dot" style="background:${st.T.c1}"></i><i class="cu-dot" style="background:${st.T.c2}"></i>${U.esc(st.T.name || '')}</div>`, 'Your uniform comes from your team; it changes when you change teams.')}
      ${this.row('Preview', this.chips('away', st.away ? 1 : 0, ['Home', 'Away (white)']), 'Preview only — game uniforms follow the schedule.')}
      ${this.row('Jersey number', `<div class="cu-ro">#${D.num}</div>`, 'Edit it on Player Info.')}`;
  },
  classYear() {
    const st = this.st; if (!st.edit) return 'Senior (high school)';
    const C = st.C; if (C.level === 'college' && typeof COLLEGE !== 'undefined') return COLLEGE.yearName(C);
    if (C.level === 'nfl') return C.pro && C.pro.exp ? `Year ${C.pro.exp + 1} pro` : 'Rookie';
    return 'Senior (high school)';
  },
  card() {
    const st = this.st, D = st.D, T = st.T, C = st.C;
    const ovr = st.edit ? CAREER.ovr(C) : null, stars = st.edit ? C.player.stars : D.stars, arch = (ARCHETYPES[D.pos] || []).find((a) => a.id === D.arch);
    const r = (k, v) => `<div class="cu-cr"><span>${k}</span><b>${v}</b></div>`;
    return `<div class="cu-card" style="--tc:${T.c1};--tc2:${T.c2}"><div class="cu-ch"><span>${U.esc(T.abbr || '')}</span><b>${U.esc(T.name || '')}</b></div>
      <div class="cu-cn"><div class="cu-num">${D.num}</div><div><div class="cu-f">${U.esc(D.first)}</div><div class="cu-l">${U.esc(D.last)}</div></div></div>
      <div class="cu-cp">${U.esc(D.pos)}${arch ? ' · ' + U.esc(arch.name) : ''}</div>
      ${ovr != null ? `<div class="cu-ovr"><b>${ovr}</b><span>OVR</span></div>` : ''}
      ${r('Height', U.esc(D.height))}${r('Weight', D.weight + ' lb')}${r('Hand', D.look.hand === 'L' ? 'Left' : 'Right')}${r('Hometown', U.esc(D.hometown + ', ' + D.state))}${r('High school', U.esc(D.hsName || '—'))}${r('Class', U.esc(this.classYear()))}
      ${stars ? `<div class="cu-stars">${U.stars(stars)}</div>` : ''}</div>`;
  },
  draw() {
    const el = document.getElementById('custom'); if (!el) return; const st = this.st;
    el.querySelectorAll('[data-cutab]').forEach((b) => { b.classList.toggle('on', b.dataset.cutab === st.tab); b.setAttribute('aria-selected', b.dataset.cutab === st.tab); });
    const lf = el.querySelector('#cuLeft'), y = lf.scrollTop; lf.innerHTML = this.left(); lf.scrollTop = y;
    el.querySelector('#cuCard').innerHTML = this.card(); this.dirtyMark();
  },
  dirtyMark() { const d = document.getElementById('cuDirty'); if (d) d.textContent = this.dirty() ? 'Unsaved changes' : ''; },
  // ---------- live preview ----------
  preview() {
    if (this._raf) return; this._raf = requestAnimationFrame(() => {
      this._raf = 0; const st = this.st, cv = document.getElementById('cuCv'); if (!st || !cv) return;
      APPEAR._preview = { seed: st.seed >>> 0, look: st.D.look }; APPEAR.ver++; APPEAR.mcache.clear();
      const hin = APPEAR.hinOf(st.D.height), ok = typeof P3D !== 'undefined' && P3D.liveDraw && P3D.liveDraw(cv, { ap: st.seed, num: st.D.num, pos: st.D.pos, name: st.D.last, hin, w: +st.D.weight || 200, c1: st.T.c1, c2: st.T.c2, lefty: st.D.look.hand === 'L', yaw: st.yaw, zoom: st.zoom, away: st.away });
      const no = document.getElementById('cuNo');
      if (!ok) { cv.classList.add('hidden'); no.classList.remove('hidden'); no.innerHTML = APPEAR.portrait(st.seed, { c1: st.T.c1, c2: st.T.c2, num: st.D.num, w: st.D.weight, size: 260 }) + '<small>3D preview needs WebGL on this device.</small>'; }
      else { cv.classList.remove('hidden'); no.classList.add('hidden'); }
    });
  },
  // ---------- events ----------
  set(k, v) {
    const st = this.st, L = st.D.look;
    if (k === 'hand') L.hand = v ? 'L' : 'R';
    else if (k === 'preset') L.morph = Object.assign({}, L.morph, this.PRESETS[v][1]);
    else if (k === 'away') st.away = !!v;
    else if (k === 'tatSide') L.tatSide = v ? 1 : -1;
    else L[k] = v;
    this.draw(); this.preview();
  },
  click(e) {
    const st = this.st, t = e.target;
    const tab = t.closest('[data-cutab]'); if (tab) { st.tab = tab.dataset.cutab; this.draw(); return; }
    const s = t.closest('[data-set]'); if (s) { const [k, v] = s.dataset.set.split(':'); this.set(k, +v); return; }
    const g = t.closest('[data-tog]'); if (g) { const k = g.dataset.tog; st.D.look[k] = !st.D.look[k]; this.draw(); this.preview(); return; }
    const b = t.closest('[data-cu]'); if (!b) return; const a = b.dataset.cu;
    if (a === 'rotl') st.yaw -= 0.5; if (a === 'rotr') st.yaw += 0.5;
    if (a === 'zin') st.zoom = U.clamp(st.zoom + 0.2, 0, 1); if (a === 'zout') st.zoom = U.clamp(st.zoom - 0.2, 0, 1);
    if (a === 'face') { st.zoom = 1; st.yaw = 0.15; } if (a === 'body') { st.zoom = 0; st.yaw = 0.25; }
    if (/rot|z|face|body/.test(a)) return this.preview();
    if (a === 'reset') return this.confirm('Restore the default look and equipment? Your name and profile stay.', () => { const keep = st.D.look.hand; st.D.look = this.defaults(st.P, st.seed); st.D.look.hand = keep; this.draw(); this.preview(); });
    if (a === 'cancel') return this.close(false);
    if (a === 'save') return this.save();
  },
  input(e, commit) {
    const st = this.st, t = e.target;
    if (t.dataset.f) {
      const k = t.dataset.f; let v = t.value;
      if (k === 'num') v = U.clamp(Math.round(+v || 0), 0, 99); if (k === 'weight') { if (!commit) { st.D.weight = +v || st.D.weight; this.dirtyMark(); return; } v = U.clamp(Math.round(+v || 200), 150, 320); }
      st.D[k] = v; if (commit || k !== 'weight') { const c = document.getElementById('cuCard'); if (c) c.innerHTML = this.card(); this.dirtyMark(); }
      if (commit && (k === 'num' || k === 'height' || k === 'weight')) { if (k !== 'height') t.value = v; this.preview(); }
      return;
    }
    if (t.dataset.m) { const k = t.dataset.m; st.D.look.morph[k] = +t.value / 100; const lab = t.parentNode.querySelector('b'); if (lab) lab.textContent = t.value; this.dirtyMark(); this.preview(); }
  },
  confirm(msg, yes) {
    const el = document.getElementById('custom'); if (!el) return; const old = el.querySelector('.cu-conf'); if (old) old.remove();
    el.insertAdjacentHTML('beforeend', `<div class="cu-conf" role="alertdialog"><div><p>${U.esc(msg)}</p><div class="row end"><button class="btn ghost" data-cc="no">Keep editing</button><button class="btn gold" data-cc="yes">Yes</button></div></div></div>`);
    const box = el.querySelector('.cu-conf'); box.onclick = (e) => { const b = e.target.closest('[data-cc]'); if (!b) return; e.stopPropagation(); box.remove(); if (b.dataset.cc === 'yes') yes(); };
  },
  close(saved) {
    if (!saved && this.dirty()) return this.confirm('Discard your unsaved changes?', () => { this.st.init = JSON.stringify(this.st.D); this.close(false); });
    const st = this.st; removeEventListener('keydown', this._key, true);
    const el = document.getElementById('custom'); if (el) el.remove();
    APPEAR._preview = null; if (typeof P3D !== 'undefined' && P3D.liveRelease) P3D.liveRelease(); APPEAR.bump();
    this.st = null; if (!saved && st && st.o.onCancel) st.o.onCancel();
  },
  // the saved look: only what differs from nothing — the whole look object (small, ~300 bytes)
  pack(D) { const L = JSON.parse(JSON.stringify(D.look)); L.v = 1; if (L.morph) for (const k in L.morph) L.morph[k] = Math.round(L.morph[k] * 100) / 100; return L; },
  save() {
    const st = this.st, D = st.D;
    if (!String(D.first).trim() || !String(D.last).trim()) { UI.toast('Enter a first and last name'); st.tab = 'info'; this.draw(); return; }
    D.first = String(D.first).trim().slice(0, 16); D.last = String(D.last).trim().slice(0, 18);
    if (st.edit) {
      const C = st.C, P = C.player;
      Object.assign(P, { first: D.first, last: D.last, num: D.num, hometown: `${String(D.hometown).trim() || 'St. Louis'}, ${D.state}`, homeState: D.state, hsName: String(D.hsName).trim(), hsMascot: String(D.mascot).trim(), look: this.pack(D) });
      if (typeof SAVE !== 'undefined') SAVE.autosave(C);
      const done = st.o.onSave; this.close(true); UI.toast('Player saved'); done && done(D);
    } else { const done = st.o.onSave, out = Object.assign({}, D, { look: this.pack(D) }); this.close(true); done && done(out); }
  },
};
