'use strict';
// =====================================================================
//  GFX (v44) — Graphics & Performance settings. Presets (Ultra / High / Medium / Low / Classic 2D / Auto) sit on top
//  of the existing quality switch (PREFS.d.models), so every renderer keeps one source of truth; advanced options
//  override single knobs. Stored per device class (rtg_gfx_pc / rtg_gfx_mobile). Nothing here changes gameplay:
//  the match loop's fixed physics step is untouched (an FPS cap only skips drawing frames).
//  Auto picks a starting preset from the device; it never changes settings during a match.
// =====================================================================
const GFX = {
  PRESETS: { ultra: 'high', high: 'high', medium: 'balanced', low: 'performance', '2d': '2d', auto: 'auto' },
  NAMES: [['auto', 'Auto'], ['ultra', 'Ultra'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low'], ['2d', 'Classic 2D']],
  DEF: { preset: null, shadows: null, scale: 1, near: null, stadium: null, crowd: null, fx: null, aa: true, fps: 0, showFps: false },
  o: null,
  dev() { const m = (typeof matchMedia !== 'undefined' && matchMedia('(pointer:coarse)').matches) || (typeof TOUCH !== 'undefined' && TOUCH.coarse); return m ? 'mobile' : 'pc'; },
  key() { return 'rtg_gfx_' + this.dev(); },
  load() {
    let s = null; try { s = JSON.parse(localStorage.getItem(this.key()) || 'null'); } catch (e) { }
    this.o = Object.assign({}, this.DEF, s || {});
    if (!this.o.preset) {   // first run on this device: adopt whatever the old single setting was (existing players keep their choice)
      const m = typeof PREFS !== 'undefined' ? PREFS.d.models : 'auto'; this.o.preset = ({ high: 'high', balanced: 'medium', performance: 'low', '2d': '2d' })[m] || 'auto';
    }
  },
  save() { try { localStorage.setItem(this.key(), JSON.stringify(this.o)); } catch (e) { } },
  get(k) { if (!this.o) this.load(); return this.o[k]; },
  ultra() { return this.get('preset') === 'ultra'; },
  set(k, v) {
    if (!this.o) this.load(); this.o[k] = v;
    if (k === 'preset' && typeof PREFS !== 'undefined') PREFS.set('models', this.PRESETS[v] || 'auto');
    this.save(); this.apply();
  },
  reset() { this.o = Object.assign({}, this.DEF, { preset: this.recommend() }); this.save(); if (typeof PREFS !== 'undefined') PREFS.set('models', this.PRESETS[this.o.preset]); this.apply(); },
  // a starting point from what the device reports — phones get Medium (never forced to the lowest), software GL gets Low
  recommend() {
    const P = typeof P3D !== 'undefined' ? P3D : null;
    if (!P || !P.supported()) return '2d';
    if (P.soft) return 'low';
    const mem = navigator.deviceMemory || 8, cores = navigator.hardwareConcurrency || 4;
    if (this.dev() === 'mobile') return mem >= 6 && cores >= 8 ? 'high' : 'medium';
    return mem >= 8 && cores >= 8 ? 'ultra' : 'high';
  },
  // ---- knobs read by the renderers (null = follow the preset) ----
  scale() { return U.clamp(+this.get('scale') || 1, 0.5, 1); },
  shadowOverride() { const s = this.get('shadows'); return s == null ? null : s; },        // 'off' | 'on' | 'hi'
  nearOverride() { const n = this.get('near'); return n == null ? null : +n; },
  stadiumOverride() { const s = this.get('stadium'); return s == null ? null : +s; },
  crowdOn() { const c = this.get('crowd'); return c == null ? true : !!c; },
  fxOn() { const f = this.get('fx'); return f == null ? true : !!f; },
  apply() {
    if (typeof RN !== 'undefined' && RN.cv) RN.resize();
    if (typeof P3D !== 'undefined') P3D.Rsz = null;
    this.meter(this.get('showFps'));
  },
  // ---- FPS cap (drawing only) and meter ----
  _lastDraw: 0, _fr: [],
  skip(now) {   // true → skip drawing this animation frame (physics still advances with the real dt next frame)
    const cap = +this.get('fps') || 0; if (!cap) return false;
    const min = 1000 / cap - 1.5; if (now - this._lastDraw < min) return true; this._lastDraw = now; return false;
  },
  tick(now) {
    if (!this.get('showFps')) return; const f = this._fr; f.push(now); while (f.length && now - f[0] > 1000) f.shift();
    if (!this._mEl || (now - (this._mT || 0)) < 250) return; this._mT = now;
    const P = typeof P3D !== 'undefined' && P3D.stats ? P3D.stats : null;
    this._mEl.textContent = `${f.length} FPS${P && P.ms != null ? ' · 3D ' + P.ms.toFixed(1) + ' ms' : ''}`;
  },
  meter(on) {
    let el = document.getElementById('fpsMeter');
    if (!on) { if (el) el.remove(); this._mEl = null; return; }
    if (!el) { el = document.createElement('div'); el.id = 'fpsMeter'; el.textContent = '— FPS'; document.body.appendChild(el); }
    this._mEl = el;
  },
  // ---- settings UI (title-screen Settings and the career Settings tab) ----
  settingsHTML() {
    const o = this.o || (this.load(), this.o), rec = this.recommend(), b = (k, v, n, cur) => `<button class="btn xs ${String(cur) === String(v) ? '' : 'ghost'}" data-gfx="${k}:${v}">${n}</button>`;
    const P = typeof P3D !== 'undefined' ? P3D : null, gl = P && P.supported();
    const row = (n, h, note) => `<div class="gfx-row"><span>${n}</span><div>${h}</div>${note ? `<small>${note}</small>` : ''}</div>`;
    return `<p>Graphics &amp; performance <span class="dim">· recommended for this ${this.dev() === 'mobile' ? 'phone / tablet' : 'computer'}: <b>${(this.NAMES.find((x) => x[0] === rec) || [0, rec])[1]}</b></span></p>
      <div class="gfx-presets">${this.NAMES.map(([k, n]) => `<button class="btn sm ${o.preset === k ? '' : 'ghost'} ${k === rec ? 'rec' : ''}" data-gfx="preset:${k}" ${!gl && k !== '2d' && k !== 'auto' ? 'disabled' : ''}>${n}</button>`).join('')}</div>
      <details class="gfx-adv"><summary>Advanced</summary>
        ${row('Shadows', b('shadows', 'null', 'Preset', o.shadows) + b('shadows', 'off', 'Off', o.shadows) + b('shadows', 'on', 'On', o.shadows) + b('shadows', 'hi', 'High-res', o.shadows))}
        ${row('Detailed players', b('near', 'null', 'Preset', o.near) + b('near', 0, 'None', o.near) + b('near', 4, '4', o.near) + b('near', 8, '8', o.near) + b('near', 12, '12', o.near) + b('near', 22, 'All', o.near), 'Full-detail 3D players nearest the ball')}
        ${row('Stadium detail', b('stadium', 'null', 'Preset', o.stadium) + b('stadium', 0, 'Low', o.stadium) + b('stadium', 1, 'Medium', o.stadium) + b('stadium', 2, 'High', o.stadium))}
        ${row('Crowd animation', b('crowd', 'null', 'On', o.crowd) + b('crowd', 'false', 'Off', o.crowd))}
        ${row('Effects (glows, haze)', b('fx', 'null', 'On', o.fx) + b('fx', 'false', 'Off', o.fx))}
        ${row('Anti-aliasing', b('aa', 'true', 'On', o.aa) + b('aa', 'false', 'Off', o.aa), 'Applies after a reload')}
        ${row('Resolution', b('scale', 1, '100%', o.scale) + b('scale', 0.85, '85%', o.scale) + b('scale', 0.7, '70%', o.scale) + b('scale', 0.5, '50%', o.scale))}
        ${row('Frame rate', b('fps', 0, 'Unlimited', o.fps) + b('fps', 60, '60', o.fps) + b('fps', 30, '30', o.fps), 'Caps drawing only — the game simulation is unchanged')}
        ${row('FPS counter', b('showFps', 'false', 'Off', o.showFps) + b('showFps', 'true', 'On', o.showFps))}
        <div class="row end"><button class="btn xs ghost" data-gfx="reset:1">Restore defaults</button></div>
      </details>`;
  },
  pref(k, v) {   // returns true when handled
    if (k === 'reset') { this.reset(); return true; }
    if (!(k in this.DEF)) return false;
    const val = v === 'null' ? null : v === 'true' ? true : v === 'false' ? false : /^-?[\d.]+$/.test(v) ? +v : v;
    this.set(k, val); return true;
  },
};
if (typeof document !== 'undefined') document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-gfx]'); if (!b) return; e.preventDefault(); e.stopPropagation();
  const i = b.dataset.gfx.indexOf(':'); GFX.pref(b.dataset.gfx.slice(0, i), b.dataset.gfx.slice(i + 1));
  const box = b.closest('.mbox') || b.closest('.card'), html = GFX.settingsHTML(), host = b.closest('.gfx-host');
  if (host) { const open = host.querySelector('details') && host.querySelector('details').open; host.innerHTML = html; if (open) host.querySelector('details').open = true; }
  void box;
}, true);
