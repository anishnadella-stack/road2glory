'use strict';
// =====================================================================
//  SAVE SYSTEM
//  1) If launched with server.py -> saves are real JSON files in ./saves/
//  2) Always mirrored to browser localStorage (works when opening index.html directly)
//  3) Export / import a .json save file for backups or moving computers
// =====================================================================
const SAVE = {
  mode: 'local', SLOTS: ['auto', '1', '2', '3'], VERSION: 3, _t: 0, _pending: null,
  async init() {
    if (location.protocol.startsWith('http')) {
      try { const r = await fetch('api/saves', { cache: 'no-store' }); if (r.ok) this.mode = 'disk'; } catch (e) { /* no server */ }
    }
    return this.mode;
  },
  // forward-migrate older saves (never drops data; only fills new fields)
  migrate(d) {
    if (!d) return d; const v = d._v || 1;
    d.settings = Object.assign({ difficulty: 'Varsity', style: 'moments', season: 'full' }, d.settings || {});
    d.news = (d.news || []).filter(Boolean); d.story = d.story || { queue: [], seen: {} }; d.story.queue = (d.story.queue || []).filter((q) => typeof q === 'string' || (q && q.pool));
    const M = d.currentMatch;
    if (M) { if (!M.weather) M.weather = { type: 'clear', temp: 65, night: true }; if (!M.to) M.to = { us: 3, them: 3 }; if (!M.usAbbr) Object.assign(M, { usAbbr: 'CBC', usName: CBC.name, usMascot: 'Cadets', usCol: [CBC.c1, CBC.c2], level: 'hs', qlen: 720, kickFrom: 40, tb: 20, role: 'starter' }); }
    if (d.level === 'college' && d.col) { if (d.col.cash == null) d.col.cash = 500; d.boosts = d.boosts || []; d.perks = d.perks || {}; d.owned = d.owned || {}; }
    if (d.player && !Array.isArray(d.player.abilities)) d.player.abilities = [];
    if (v < 3) d._migratedFrom = v;
    d._v = this.VERSION; return d;
  },
  key(slot) { return 'rtg_gridiron_' + slot; },
  meta(C) {
    const P = C.player;
    return { name: P.first + ' ' + P.last, pos: P.pos, stars: P.stars, phase: C.phase, week: C.season ? C.season.gi : 0,
      record: C.season ? C.season.w + '-' + C.season.l : '', school: C.signed ? C.signed.name : 'CBC' };
  },
  async write(slot, C) {
    const data = Object.assign({}, C, { _v: this.VERSION, _savedAt: new Date().toISOString(), _meta: this.meta(C) });
    const json = JSON.stringify(data);
    try { localStorage.setItem(this.key(slot), json); } catch (e) { console.warn('local save failed', e); }
    if (this.mode === 'disk') {
      try { await fetch('api/save/' + slot, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: json }); }
      catch (e) { console.warn('disk save failed', e); }
    }
    return true;
  },
  // debounced autosave (also writes the career's own slot)
  autosave(C) {
    this._pending = C; clearTimeout(this._t);
    this._t = setTimeout(() => { const c = this._pending; this.write('auto', c); if (c.slot && c.slot !== 'auto') this.write(c.slot, c); }, 250);
  },
  async flush() { clearTimeout(this._t); if (this._pending) { await this.write('auto', this._pending); if (this._pending.slot) await this.write(this._pending.slot, this._pending); } },
  async read(slot) {
    let disk = null, local = null;
    if (this.mode === 'disk') { try { const r = await fetch('api/save/' + slot, { cache: 'no-store' }); if (r.ok) disk = await r.json(); } catch (e) { } }
    try { const s = localStorage.getItem(this.key(slot)); if (s) local = JSON.parse(s); } catch (e) { }
    if (disk && local) return (disk._savedAt || '') >= (local._savedAt || '') ? disk : local;
    return disk || local;
  },
  async list() {
    const out = [];
    for (const s of this.SLOTS) { const d = await this.read(s); out.push({ slot: s, data: d }); }
    return out;
  },
  async remove(slot) {
    localStorage.removeItem(this.key(slot));
    if (this.mode === 'disk') { try { await fetch('api/save/' + slot, { method: 'DELETE' }); } catch (e) { } }
  },
  exportFile(C) {
    const data = Object.assign({}, C, { _v: this.VERSION, _savedAt: new Date().toISOString(), _meta: this.meta(C) });
    const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = ('RTG_' + C.player.first + '_' + C.player.last + '_' + new Date().toISOString().slice(0, 10)).replace(/[^A-Za-z0-9_-]/g, '') + '.json';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  },
  importFile() {
    return new Promise((res, rej) => {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
      inp.onchange = () => { const f = inp.files[0]; if (!f) return rej(); const r = new FileReader(); r.onload = () => { try { const d = JSON.parse(r.result); if (!d.player) throw new Error('Not a save file'); res(d); } catch (e) { rej(e); } }; r.readAsText(f); };
      inp.click();
    });
  },
};
