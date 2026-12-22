'use strict';
// v34 developer performance overlay. Off unless asked for: add ?perf=1 to the URL or press ` (backquote).
// Shows frame rate and frame-time spread, where the JavaScript time goes (engine / 2D draw / 3D submit / replay), the 3D
// quality tier, detailed players, triangles and the GPU the browser reports, so a run on real hardware can be measured.
// "Shadows A/B" measures what the shadow pass costs on this machine (the shadow map is frozen for 3 s, no shader rebuild);
// "Record 30 s" collects a report; "Copy" puts the last report on the clipboard (also printed to the console).
const PERFHUD = {
  on: false, el: null, iv: [], last: 0, t: {}, n: 0, rep: null, rec: null, ab: null, wrapped: false,
  init() {
    let want = false;
    try { want = /[?&]perf=1/.test(location.search) || localStorage.getItem('rtg_perf') === '1'; } catch (e) { }
    addEventListener('keydown', (e) => { if (e.code === 'Backquote' && !e.ctrlKey && !e.metaKey && !/INPUT|TEXTAREA/.test((e.target && e.target.tagName) || '')) this.toggle(); });
    if (want) this.toggle(true);
  },
  toggle(v) {
    this.on = v != null ? v : !this.on;
    try { localStorage.setItem('rtg_perf', this.on ? '1' : '0'); } catch (e) { }
    if (this.on) { this.wrap(); this.build(); this.last = 0; requestAnimationFrame((t) => this.tick(t)); } else if (this.el) { this.el.remove(); this.el = null; }
  },
  // time the hot paths only while the overlay is open (one performance.now pair per call)
  wrap() {
    if (this.wrapped) return; this.wrapped = true;
    const W = (obj, name, key) => { if (!obj || typeof obj[name] !== 'function') return; const f = obj[name]; obj[name] = function () { if (!PERFHUD.on) return f.apply(this, arguments); const a = performance.now(); try { return f.apply(this, arguments); } finally { PERFHUD.t[key] = (PERFHUD.t[key] || 0) + performance.now() - a; } }; };
    if (typeof window.stepPlay === 'function') { const f = window.stepPlay; window.stepPlay = function () { if (!PERFHUD.on) return f.apply(this, arguments); const a = performance.now(); try { return f.apply(this, arguments); } finally { PERFHUD.t.engine = (PERFHUD.t.engine || 0) + performance.now() - a; } }; }
    if (typeof RN !== 'undefined') { W(RN, 'draw', 'draw'); W(RN, 'follow', 'camera'); }
    if (typeof P3D !== 'undefined') W(P3D, 'render', 'p3d');
    if (typeof A3 !== 'undefined') W(A3, 'pose', 'anim');
    if (typeof REPLAY !== 'undefined') W(REPLAY, 'record', 'replay');
  },
  build() {
    if (this.el) return;
    const d = document.createElement('div'); d.id = 'perfHud';
    d.innerHTML = '<pre></pre><div><button data-a="ab">Shadows A/B</button><button data-a="rec">Record 30 s</button><button data-a="copy">Copy</button><button data-a="x">×</button></div>';
    d.addEventListener('click', (e) => { const a = e.target.dataset && e.target.dataset.a; if (a === 'x') this.toggle(false); else if (a === 'ab') this.shadowAB(); else if (a === 'rec') this.record(30); else if (a === 'copy') this.copy(); });
    document.body.appendChild(d); this.el = d;
  },
  gpu() {
    if (this._gpu) return this._gpu;
    try { const h = P3D.hosts && [...P3D.hosts.values()][0], gl = h && h.R.getContext(), ext = gl && gl.getExtension('WEBGL_debug_renderer_info'); this._gpu = gl ? (ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) : null; } catch (e) { }
    return this._gpu || 'unknown';
  },
  tick(now) {
    if (!this.on) return;
    if (this.last) { const dt = now - this.last; this.iv.push(dt); if (this.iv.length > 600) this.iv.shift(); if (this.rec) this.rec.iv.push(dt); if (this.ab) this.ab.iv.push(dt); }
    this.last = now; this.n++;
    const st = (typeof P3D !== 'undefined' && P3D.stats) || {};
    if (this.rec) { const r = this.rec; r.frames++; for (const k in this.t) r.t[k] = (r.t[k] || 0) + this.t[k]; r.near += st.near || 0; r.chars += st.chars || 0; r.tri = Math.max(r.tri, st.tri || 0); if (now > r.end) this.finish(); }
    if (this.ab && now > this.ab.next) this.abStep(now);
    const T = this.t; this.t = {};
    if (this.n % 15 === 0 && this.el) {
      const iv = this.iv.slice(-300), s = [...iv].sort((a, b) => a - b), avg = iv.reduce((a, b) => a + b, 0) / (iv.length || 1), q = (p) => (s[Math.floor(s.length * p)] || 0).toFixed(1);
      const mem = performance.memory ? (performance.memory.usedJSHeapSize / 1048576).toFixed(0) + ' MB' : 'n/a';
      const rp = typeof REPLAY !== 'undefined' && REPLAY.count ? REPLAY.count() : '';
      const f = (k) => (T[k] || 0).toFixed(1);
      this.el.firstChild.textContent =
        `${(1000 / avg).toFixed(0)} fps  avg ${avg.toFixed(1)} ms  p95 ${q(0.95)}  max ${q(0.999)}  >50ms ${iv.filter((x) => x > 50).length}/${iv.length}\n` +
        `js/frame: engine ${f('engine')}  cam ${f('camera')}  draw ${f('draw')} (3D ${f('p3d')}, anim ${f('anim')})  replay ${f('replay')}\n` +
        `3D: ${st.mode || '-'} q${st.q != null ? st.q : '-'}  players ${st.chars || 0} (${st.near || 0} detailed)  tris ${((st.tri || 0) / 1000).toFixed(0)}k  calls ${st.calls || 0}\n` +
        `shadows ${st.shadows ? 'on ' + st.shadowMap : 'off'}  dpr ${devicePixelRatio}  heap ${mem}${rp !== '' ? '  replay ' + rp : ''}\n` +
        `gpu ${this.gpu()}` + (this.abRes ? `\nshadow pass ≈ ${this.abRes}` : '') + (this.rec ? `\nrecording… ${Math.ceil((this.rec.end - now) / 1000)} s` : '');
    }
    requestAnimationFrame((t) => this.tick(t));
  },
  stats(iv) {
    const s = [...iv].sort((a, b) => a - b), n = s.length || 1, avg = iv.reduce((a, b) => a + b, 0) / n, q = (p) => +(s[Math.min(s.length - 1, Math.floor(s.length * p))] || 0).toFixed(1);
    return { frames: iv.length, fps: +(1000 / avg).toFixed(1), avgMs: +avg.toFixed(1), p50: q(0.5), p95: q(0.95), p99: q(0.99), max: +(s[s.length - 1] || 0).toFixed(1), over50: iv.filter((x) => x > 50).length, over100: iv.filter((x) => x > 100).length };
  },
  record(sec) { this.rec = { iv: [], t: {}, frames: 0, near: 0, chars: 0, tri: 0, end: performance.now() + sec * 1000, ctx: this.where() }; },
  where() {
    try { if (typeof REPLAY !== 'undefined' && REPLAY.raf) return 'replay'; if (typeof MATCH !== 'undefined' && MATCH.S) return 'career game'; if (typeof MP !== 'undefined' && MP.G && MP.G.S) return '1v1'; } catch (e) { }
    return 'menu';
  },
  finish() {
    const r = this.rec; this.rec = null; const per = {}; for (const k in r.t) per[k] = +(r.t[k] / r.frames).toFixed(2);
    const st = (typeof P3D !== 'undefined' && P3D.stats) || {};
    this.rep = Object.assign(this.stats(r.iv), { where: r.ctx, jsMsPerFrame: per, avgPlayers: +(r.chars / r.frames).toFixed(1), avgDetailed: +(r.near / r.frames).toFixed(1), maxTris: r.tri, quality: st.mode + ' q' + st.q, shadows: st.shadows ? st.shadowMap : 'off', shadowPass: this.abRes || 'not measured', gpu: this.gpu(), dpr: devicePixelRatio, size: innerWidth + 'x' + innerHeight, heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null, governor: P3D.gov ? P3D.gov.log.slice(-6) : [], version: typeof GAME_VERSION !== 'undefined' ? GAME_VERSION : '', ua: navigator.userAgent });
    console.log('[RTG perf]', JSON.stringify(this.rep)); this.copy();
  },
  copy() { if (!this.rep) return; try { navigator.clipboard.writeText(JSON.stringify(this.rep, null, 1)); } catch (e) { } if (typeof UI !== 'undefined' && UI.toast) UI.toast('Performance report copied'); },
  // shadow cost on this machine: 3 s normal, 3 s with the shadow map frozen (the shadow pass is skipped, nothing recompiles), 3 s normal
  shadowAB() {
    const h = typeof P3D !== 'undefined' && P3D.hosts && [...P3D.hosts.values()].find((x) => x.R); if (!h) return;
    this.ab = { h, phase: 0, next: performance.now() + 3000, iv: [], res: [] }; this.abRes = 'measuring…';
  },
  abStep(now) {
    const A = this.ab, m = A.iv.reduce((a, b) => a + b, 0) / (A.iv.length || 1); A.res.push(m); A.iv = []; A.phase++;
    if (A.phase === 1) A.h.R.shadowMap.autoUpdate = false;
    else if (A.phase === 2) A.h.R.shadowMap.autoUpdate = true;
    else { const on = (A.res[0] + A.res[2]) / 2, off = A.res[1]; this.abRes = `${(on - off).toFixed(1)} ms/frame (${on.toFixed(1)} with, ${off.toFixed(1)} without)`; this.ab = null; return; }
    A.next = now + 3000;
  },
};
