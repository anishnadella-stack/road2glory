'use strict';
// =====================================================================
//  ATTRACT MODE — live AI-vs-AI football running behind the title screen
//  Uses the real engine + renderer on its own canvas, swapping the renderer's
//  target in and out each frame so the match canvas is never touched.
// =====================================================================
const ATTRACT = {
  on: false, S: null, wait: 0, los: 25, raf: 0,
  TEAMS: [
    { c: ['#ffcb05', '#00274c'], ez: 'WOLVERINES', ab: 'MICH' }, { c: ['#bb0000', '#666666'], ez: 'BUCKEYES', ab: 'OSU' }, { c: ['#9e1b32', '#ffffff'], ez: 'CRIMSON TIDE', ab: 'BAMA' },
    { c: ['#ba0c2f', '#000000'], ez: 'BULLDOGS', ab: 'UGA' }, { c: ['#0c2340', '#c99700'], ez: 'FIGHTING IRISH', ab: 'ND' }, { c: ['#4f2683', '#c5a253'], ez: 'CADETS', ab: 'CBC' },
  ],
  start() {
    if (this.on) return; if (typeof RN === 'undefined' || typeof createPlay === 'undefined') return;
    let cv = document.getElementById('attract');
    if (!cv) { cv = document.createElement('canvas'); cv.id = 'attract'; document.body.insertBefore(cv, document.body.firstChild); }
    cv.classList.remove('hidden'); this.cv = cv; this.g = cv.getContext('2d'); this.size();
    if (!this._rs) { this._rs = true; window.addEventListener('resize', () => this.on && this.size()); }
    const pick = () => this.TEAMS[U.randi(0, this.TEAMS.length - 1)];
    this.home = pick(); do { this.away = pick(); } while (this.away === this.home);
    this.M = { weather: null, venue: BRANDING.venue({ rows: 16, upper: 12, board: 2, press: true, fill: 0.96, light: true }, this.home.ab, 'college'), board: null,
      homeCol: this.home.c[0], homeCol2: this.home.c[1], awayCol: this.away.c[0], homeAbbr: this.home.ab, ezCol: [this.home.c[0], this.home.c[0]], ezTxt: [this.home.ez, this.home.ez], level: 'college' };
    this.M.board = { l: this.away.ab + ' 17', r: this.home.ab + ' 21', c: 'Q4 2:00' };
    this.swap(() => { RN.crowdKey = null; if (RN.initAgents) RN.initAgents(this.M); RN.hype = 0.5; });
    this.on = true; this.los = U.randi(20, 45); this.next(); this.last = performance.now();
    const loop = (t) => {
      if (!this.on) return;
      if (!document.querySelector('.title-screen,.auth-screen')) return this.stop();
      const dt = Math.min(0.05, (t - this.last) / 1000); this.last = t;
      this.tick(dt); this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  },
  stop() { this.on = false; cancelAnimationFrame(this.raf); if (this.cv) { this.cv.classList.add('hidden'); if (typeof P3D !== 'undefined') P3D.release(this.cv); } },
  size() {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1), W = window.innerWidth, H = window.innerHeight;
    this.cv.width = W * dpr; this.cv.height = H * dpr; this.dims = { W, H, dpr };
  },
  // run fn with the renderer pointed at the attract canvas, then put everything back
  swap(fn) {
    const keep = { cv: RN.cv, g: RN.g, W: RN.W, H: RN.H, dpr: RN.dpr, last: RN.last }, P = typeof PREFS !== 'undefined' ? PREFS.d : null, cam = P && P.camera;
    if (P) P.camera = 'elevated';
    RN.cv = this.cv; RN.g = this.g; RN.W = this.dims.W; RN.H = this.dims.H; RN.dpr = this.dims.dpr;
    this.g.setTransform(RN.dpr, 0, 0, RN.dpr, 0, 0);
    try { fn(); } catch (e) { console.warn('attract', e); this.stop(); }
    Object.assign(RN, keep); if (P) P.camera = cam;
  },
  next() {
    const passes = PLAYS.filter((p) => p.type === 'pass'), runs = PLAYS.filter((p) => p.type === 'run');
    const play = U.chance(0.68) ? U.pick(passes) : U.pick(runs), R = {};
    for (const k of ATTRS) R[k] = 78; for (const k of POSITIONS.WR.key) R[k] = 88;
    if (this.los > 92) this.los = U.randi(20, 40);
    PHY.HASH = 6.67; PHY.POST_HALF = 3.08;
    const uni = (c, h) => ({ jersey: h ? c[0] : '#f4f4f4', num: h ? '#ffffff' : c[0], pants: h ? c[1] : c[0], helmet: c[0], stripe: c[1], socks: h ? c[0] : '#f4f4f4' });
    this.S = createPlay({ kind: 'scrimmage', los: this.los, hashY: U.pick([-6.67, 0, 6.67]), play, defCall: U.pick(['C2', 'C3', 'C1', 'M1']),
      user: { pos: 'WR', R, abil: '', num: U.randi(1, 19), w: 195, stamina: 1, last: 'STAR' }, offR: 84, defR: 82,
      offCol: this.home.c, defCol: this.away.c, offUni: uni(this.home.c, true), defUni: uni(this.away.c, false),
      userSide: 'O', firstDownX: this.los + 10, wind: { x: 0, y: 0 }, diff: { ai: 0, user: 0 }, targetBias: 0.25, level: 'college', attract: true });
    this.wait = 0; this.snapIn = 1.1;
    this.swap(() => RN.follow(this.S, 0, true));
  },
  tick(dt) {
    const S = this.S, NO = { d: () => false, p: () => false, r: () => false };
    if (this.snapIn > 0) { this.snapIn -= dt; if (this.snapIn <= 0 && S.phase === 'pre' && typeof doSnap === 'function') doSnap(S); }
    if (!S.over) { let t = dt; while (t > 0) { const h = Math.min(t, 1 / 120); stepPlay(S, h, NO); t -= h; } }
    else { this.wait += dt; if (this.wait > 1.4) { const R = S.result || {}; this.los = U.clamp(Math.round(this.los + (R.yards || 0)), 5, 99); if (R.td || R.turnover) this.los = U.randi(20, 40); return this.next(); } }
    RN.hype = S.ball.st === 'air' ? 0.8 : 0.45;
    this.swap(() => { RN.follow(S, dt); RN.draw(S, this.M); });
  },
};
