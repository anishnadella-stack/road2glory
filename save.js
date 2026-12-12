'use strict';
// =====================================================================
//  SAVE SYSTEM
//  Careers save to your account (Cloud Firestore), cached in this browser per account.
//  Older device saves (browser storage / ./saves files from server.py) are read-only here:
//  they can be copied into an account but are never changed or deleted.
//  Export / import a .json save file for backups.
// =====================================================================
const SAVE = {
  mode: 'local', SLOTS: ['auto', '1', '2', '3', '4', '5'], VERSION: 3, _t: 0, _pending: null,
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
  // ---- legacy (pre-account) saves on this device: READ-ONLY. Never written or deleted. ----
  key(slot) { return 'rtg_gridiron_' + slot; },
  async readLegacy(slot) {
    let disk = null, local = null;
    if (this.mode === 'disk') { try { const r = await fetch('api/save/' + slot, { cache: 'no-store' }); if (r.ok) disk = await r.json(); } catch (e) { } }
    try { const s = localStorage.getItem(this.key(slot)); if (s) local = JSON.parse(s); } catch (e) { }
    if (disk && local) return (disk._savedAt || '') >= (local._savedAt || '') ? disk : local;
    return disk || local;
  },
  async listLegacy() { const out = []; for (const s of this.SLOTS) out.push({ slot: s, data: await this.readLegacy(s) }); return out; },
  // copy device saves into the account (first matching empty slot); originals stay put
  async importLegacy(list) {
    const have = new Set((await this.list()).filter((s) => s.data).map((s) => s.slot)); let n = 0;
    for (const s of list) {
      const target = !have.has(s.slot) ? s.slot : ['1', '2', '3', '4', '5', 'auto'].find((x) => !have.has(x));
      if (!target) break;
      const d = JSON.parse(JSON.stringify(s.data)); d.slot = target === 'auto' ? '1' : target; d._importedFrom = 'device:' + s.slot;
      if (await this.write(target, this.migrate(d))) { have.add(target); n++; }
    }
    return n;
  },
  meta(C) {
    const P = C.player;
    return { name: P.first + ' ' + P.last, pos: P.pos, stars: P.stars, phase: C.phase, week: C.season ? C.season.gi : 0,
      record: C.season ? C.season.w + '-' + C.season.l : '', school: C.signed ? C.signed.name : 'CBC' };
  },
  // ---- account saves (Firestore users/{uid}/saves/{slot}) with a per-account browser cache ----
  ckey(slot) { return 'rtg_acct_' + ACCOUNT.uid() + '_' + slot; },
  async write(slot, C) {
    if (!ACCOUNT.uid()) { console.warn('not signed in; save skipped'); return false; }
    if (C && C.kind !== 'franchise') { try { const o = JSON.parse(localStorage.getItem(this.ckey(slot)) || 'null'); if (o && o.kind === 'franchise') { UI.toast('Slot ' + slot + ' holds a Franchise save — pick another slot'); return false; } } catch (e) { } }
    const data = Object.assign({}, C, { _v: this.VERSION, _savedAt: new Date().toISOString(), _meta: this.meta(C) });
    const json = JSON.stringify(data);
    try { localStorage.setItem(this.ckey(slot), json); } catch (e) { /* cache full: cloud copy still written */ }
    if (json.length > 990000) { UI.toast('Save is too large for the cloud — export a backup from Save / Settings'); return false; }
    try { await ACCOUNT.saves().doc(slot).set({ data: json, savedAt: data._savedAt, meta: data._meta, v: this.VERSION }); this.lastErr = null; return true; }
    catch (e) { console.warn('cloud save failed', e); this.lastErr = e; if (!this._warned) { this._warned = true; UI.toast('Cloud save failed — will retry. Check your connection.'); } this._retry = C; return false; }
  },
  // throttled autosave: at most one cloud write every 10s (trailing), always to the career's own slot
  autosave(C) {
    this._pending = C; if (this._t) return;
    const wait = Math.max(0, 10000 - (Date.now() - (this._lastW || 0)));
    this._t = setTimeout(() => { this._t = 0; const c = this._pending; this._pending = null; if (!c) return; this._lastW = Date.now(); this.write(c.slot || '1', c); }, wait);
  },
  async flush() { clearTimeout(this._t); this._t = 0; const c = this._pending || this._retry; this._pending = null; this._retry = null; if (c) { this._lastW = Date.now(); await this.write(c.slot || '1', c); } },
  async read(slot) {
    if (!ACCOUNT.uid()) return null;
    let cloud = null, cache = null;
    try { const d = await ACCOUNT.saves().doc(slot).get(); if (d.exists) cloud = JSON.parse(d.data().data); } catch (e) { console.warn('cloud read failed', e); }
    try { const s = localStorage.getItem(this.ckey(slot)); if (s) cache = JSON.parse(s); } catch (e) { }
    if (cloud && cache) return (cloud._savedAt || '') >= (cache._savedAt || '') ? cloud : cache;
    return cloud || cache;
  },
  async list() {
    if (!ACCOUNT.uid()) return this.SLOTS.map((s) => ({ slot: s, data: null }));
    const got = {};
    try { const q = await ACCOUNT.saves().get(); q.forEach((d) => { try { got[d.id] = JSON.parse(d.data().data); } catch (e) { } }); }
    catch (e) { console.warn('cloud list failed', e); }
    return this.SLOTS.map((s) => { let c = null; try { const v = localStorage.getItem(this.ckey(s)); if (v) c = JSON.parse(v); } catch (e) { } const a = got[s]; return { slot: s, data: a && c ? ((a._savedAt || '') >= (c._savedAt || '') ? a : c) : a || c }; });
  },
  async remove(slot) {
    try { localStorage.removeItem(this.ckey(slot)); } catch (e) { }
    if (typeof FRSAVE !== 'undefined') FRSAVE.remove(slot);
    try { await ACCOUNT.saves().doc(slot).delete(); } catch (e) { UI.toast('Could not delete from the cloud'); }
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
