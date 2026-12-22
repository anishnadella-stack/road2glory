'use strict';
// =====================================================================================================================
//  SAVE SYSTEM (v36: identity-checked, ordered, backed-up saves)
//  Every save has a permanent identity (saveId) bound to one slot. Writes go only to the slot that holds that identity,
//  are serialized per save, carry a monotonic revision (an older snapshot can never replace a newer one), and keep the
//  previous version as a backup. A new career only ever goes into a slot verified empty; when none is, the player decides.
//
//  Career storage, per account (Firestore users/{uid}/saves):
//    {slot}        header  { id, rev, cur:'a'|'b', layout:'ab', kind, meta, savedAt, v }     (small; listed for the slot screen)
//    {slot}~a/~b   data    { data: json, id, rev, savedAt }  — the header points at the current side; the other side is the
//                          previous version. A write fills the idle side, then flips the header in a transaction that
//                          re-checks identity + revision: a failed or interrupted write never touches the current version.
//    del~{id}      a deleted save (kept for recovery; the newest 3 are kept, listed in del~index)
//    Pre-v36 headers hold the data inline ({ data, savedAt, meta, v }) and are read as-is; their identity is derived
//    deterministically from the slot + player (legacyId), so migration is idempotent and two slots never share an id.
//  Browser cache (per account): rtg_acct_{uid}_{slot} (+ ~prev). A write the cloud rejects (another save now owns the
//  slot, or a newer revision exists) is kept as rtg_acct_{uid}_orphan~{id} — progress is set aside, never dropped.
//  Older device saves (rtg_gridiron_*, ./saves via server.py) are read-only: copied into the account, never changed.
// =====================================================================================================================
const SAVE = {
  mode: 'local', SLOTS: ['auto', '1', '2', '3', '4', '5'], NEW_SLOTS: ['1', '2', '3', '4', '5'], VERSION: 4,
  _bind: new WeakMap(), Q: {}, T: {}, st: null, layout: 'ab',
  async init() {
    if (location.protocol.startsWith('http')) {
      try { const r = await fetch('api/saves', { cache: 'no-store' }); if (r.ok) this.mode = 'disk'; } catch (e) { /* no server */ }
    }
    return this.mode;
  },
  // ---------------------------------------------------------------- identity
  newId(p) { let r = ''; try { const a = new Uint32Array(2); crypto.getRandomValues(a); r = a[0].toString(36) + a[1].toString(36); } catch (e) { r = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2); } return (p || 'c') + Date.now().toString(36) + '-' + r.slice(0, 10); },
  hash(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); },
  // a pre-v36 save gets an id derived from where it is and who it is: the same record always gets the same id (idempotent),
  // two slots never share one (the slot is part of it), and it is written into the save on the next successful write
  legacyId(d, slot) {
    if (!d) return null; if (d.saveId) return d.saveId; if (d.kind === 'franchise') return 'F:' + slot;
    const P = d.player || {}; return 'L' + slot + '-' + this.hash([P.first, P.last, P.pos, P.num, d.created || d._createdAt || '', (d.news && d.news.length ? d.news[d.news.length - 1].t : '') || ''].join('|'));
  },
  headerId(h, slot) { if (!h) return null; if (h.id) return h.id; if (h.data) { try { return this.legacyId(JSON.parse(h.data), slot); } catch (e) { return 'X' + slot; } } return 'X' + slot; },
  // ---------------------------------------------------------------- migration & validation
  // forward-migrate older saves (never drops data; only fills new fields)
  migrate(d, slot) {
    if (!d) return d; const v = d._v || 1;
    d.settings = Object.assign({ difficulty: 'Varsity', style: 'moments', season: 'full' }, d.settings || {});
    d.news = (d.news || []).filter(Boolean); d.story = d.story || { queue: [], seen: {} }; d.story.queue = (d.story.queue || []).filter((q) => typeof q === 'string' || (q && q.pool));
    const M = d.currentMatch;
    if (M) { if (!M.weather) M.weather = { type: 'clear', temp: 65, night: true }; if (!M.to) M.to = { us: 3, them: 3 }; if (!M.usAbbr) Object.assign(M, { usAbbr: 'CBC', usName: CBC.name, usMascot: 'Cadets', usCol: [CBC.c1, CBC.c2], level: 'hs', qlen: 720, kickFrom: 40, tb: 20, role: 'starter' }); }
    if (d.level === 'college' && d.col) { if (d.col.cash == null) d.col.cash = 500; d.boosts = d.boosts || []; d.perks = d.perks || {}; d.owned = d.owned || {}; }
    if (d.player && !Array.isArray(d.player.abilities)) d.player.abilities = [];
    if (slot && !d.saveId) d.saveId = this.legacyId(d, slot);   // v36: permanent identity for a pre-v36 save
    if (slot && d.slot !== slot) d.slot = slot;                   // a save belongs to the slot it was read from
    if (d._rev == null) d._rev = 0;
    if (v < 3) d._migratedFrom = v;
    d._v = this.VERSION; return d;
  },
  // the fields a career cannot be played without; optional fields are filled by migrate()
  validate(d) {
    if (!d || typeof d !== 'object') return 'not a save';
    if (d.kind === 'franchise') return null;
    const P = d.player; if (!P || typeof P !== 'object') return 'player missing';
    if (!P.first || !P.last || !P.pos) return 'player identity missing';
    if (!P.ratings || typeof P.ratings !== 'object' || !Object.keys(P.ratings).length) return 'ratings missing';
    if (Object.values(P.ratings).some((x) => typeof x !== 'number' || isNaN(x))) return 'ratings damaged';
    if (!d.life || typeof d.life !== 'object') return 'progress missing';
    if (d.season && (!Array.isArray(d.season.schedule))) return 'season damaged';
    if (d.level && !['hs', 'college', 'nfl'].includes(d.level)) return 'unknown career stage';
    if (d.level === 'college' && !d.col) return 'college record missing';
    if (d.level === 'nfl' && !d.pro) return 'NFL record missing';
    return null;
  },
  // lightweight slot-screen info, written with every save (the slot screen never loads full saves)
  meta(C) {
    const P = C.player, lvl = C.level || 'hs';
    let team = 'CBC Cadets', year = C.hs ? C.hs.year : 2026;
    try { if (lvl === 'college' && C.col && typeof COLLEGE_BY !== 'undefined' && COLLEGE_BY[C.col.abbr]) { const t = COLLEGE_BY[C.col.abbr]; team = t.name + ' ' + t.mascot; year = C.calYear; } else if (lvl === 'nfl' && C.pro && typeof NFL_BY !== 'undefined' && NFL_BY[C.pro.team]) { const t = NFL_BY[C.pro.team]; team = t.city + ' ' + t.name; year = C.season ? C.season.year : C.calYear; } } catch (e) { }
    let ovr = null; try { ovr = CAREER.ovr(C); } catch (e) { }
    return { name: P.first + ' ' + P.last, pos: P.pos, stars: P.stars, phase: C.phase, week: C.season ? C.season.gi : 0, num: P.num,
      record: C.season ? C.season.w + '-' + C.season.l : '', school: C.signed ? C.signed.name : 'CBC', level: lvl, team, year, ovr, mode: 'career', id: C.saveId };
  },
  // ---------------------------------------------------------------- errors / status / indicator
  E(code, msg) { const e = new Error(msg || code); e.code = code; return e; },
  set(state, msg, o) {
    this.st = Object.assign({ state, msg: msg || '', at: Date.now() }, o || {});
    try {
      let el = document.getElementById('saveInd'); if (!el && document.body && document.body.appendChild) { el = document.createElement('div'); el.id = 'saveInd'; document.body.appendChild(el); el.onclick = () => { if (this.st && this.st.retry) this.st.retry(); else if (this.st && this.st.state === 'blocked' && typeof SAVEUI !== 'undefined') SAVEUI.manager(); }; }
      if (!el) return; const L = { saving: 'Saving…', saved: 'Saved', local: 'Saved on this device · cloud sync pending', failed: 'Save failed — tap to retry', blocked: 'Not saved — tap to review', idle: '' };
      el.className = 'si-' + state; el.textContent = msg || L[state] || ''; el.title = msg || '';
      clearTimeout(this._siT); if (state === 'saved') this._siT = setTimeout(() => { el.className = 'si-idle'; }, 2500);
    } catch (e) { }
  },
  // ---------------------------------------------------------------- browser cache (per account)
  ckey(slot, uid) { return 'rtg_acct_' + (uid || ACCOUNT.uid()) + '_' + slot; },
  lsGet(k) { try { const s = localStorage.getItem(k); return s ? JSON.parse(s) : null; } catch (e) { return { _corrupt: true, raw: (() => { try { return localStorage.getItem(k); } catch (x) { return null; } })() }; } },
  lsSet(k, v) { try { localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); return true; } catch (e) { return false; } },
  lsDel(k) { try { localStorage.removeItem(k); } catch (e) { } },
  // write the cache only where it holds this same save (or nothing); a different save there is never replaced
  cacheWrite(uid, slot, rec, json) {
    const k = this.ckey(slot, uid), cur = this.lsGet(k);
    if (cur && !cur._corrupt) {
      const cid = cur.saveId || this.legacyId(cur, slot);
      if (cid !== rec.saveId) return 'conflict';
      if ((cur._rev || 0) > rec._rev) return 'stale';
      try { localStorage.setItem(k + '~prev', localStorage.getItem(k)); } catch (e) { }
    }
    return this.lsSet(k, json) ? 'ok' : 'quota';
  },
  orphanKey(uid, id) { return 'rtg_acct_' + uid + '_orphan~' + id; },
  keepOrphan(uid, rec, json, why) { const o = JSON.parse(json); o._orphan = { why, at: new Date().toISOString(), slot: rec.slot }; this.lsSet(this.orphanKey(uid, rec.saveId), o); },
  orphans() {
    const uid = ACCOUNT.uid(), out = []; if (!uid) return out; const pre = 'rtg_acct_' + uid + '_orphan~';
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(pre)) { const d = this.lsGet(k); if (d && !d._corrupt) out.push({ key: k, id: k.slice(pre.length), data: d }); } } } catch (e) { }
    return out;
  },
  // ---------------------------------------------------------------- binding: the active career and the slot it owns
  // base: the account revision this copy was based on. A write is accepted only if the account still holds exactly that
  // revision — progress made elsewhere (another device or window) is never overwritten by this copy.
  bind(C, slot, uid, base) { C.slot = slot; if (base == null) base = C._cloudRev != null ? C._cloudRev : 0; delete C._cloudRev; this._bind.set(C, { uid: uid || ACCOUNT.uid(), slot, saveId: C.saveId, base }); this.active = C; return C; },
  bound(C) { return this._bind.get(C) || null; },
  // ---------------------------------------------------------------- ordered writes: one queue per save; newest state wins
  autosave(C) {
    if (!C || !C.saveId) return; const id = C.saveId; this._want = this._want || {}; this._want[id] = C;
    if (this.T[id]) return; const wait = Math.max(0, 10000 - (Date.now() - ((this._lastW || {})[id] || 0)));
    this.T[id] = setTimeout(() => { this.T[id] = 0; const c = this._want[id]; delete this._want[id]; if (c) this.save(c); }, wait);
  },
  // write now (after any write already running for this save); resolves with the outcome of a write that includes this state
  save(C) {
    if (!C || !C.saveId) { this.set('blocked', 'Not saved — this career has no save identity'); return Promise.resolve({ ok: false, why: 'identity' }); }
    const id = C.saveId; clearTimeout(this.T[id]); this.T[id] = 0; if (this._want) delete this._want[id];
    const q = this.Q[id] || (this.Q[id] = { busy: null, want: null }); q.want = C;
    if (!q.busy) q.busy = (async () => { let last = null; try { while (q.want) { const c = q.want; q.want = null; last = await this.writeOne(c); } } finally { q.busy = null; } return last; })();
    return q.busy;
  },
  pendingAny() { return Object.values(this.T).some(Boolean) || Object.values(this.Q).some((q) => q.busy) || !!this._retry; },
  // write everything pending, and the active career's current state (the latest legitimate state is always persisted)
  async flush() { if (this.active && this.active.saveId && this.bound(this.active)) { (this._want = this._want || {})[this.active.saveId] = this.active; } const ids = new Set([...Object.keys(this._want || {}), ...Object.keys(this.Q)]); const out = []; for (const id of ids) { const c = (this._want || {})[id] || (this.Q[id] && this.Q[id].want); if (c) out.push(this.save(c)); else if (this.Q[id] && this.Q[id].busy) out.push(this.Q[id].busy); } if (this._retry) { const c = this._retry; this._retry = null; out.push(this.save(c)); } await Promise.all(out); },
  async writeOne(C, opts) {
    opts = opts || {}; const b = this.bound(C), uid = ACCOUNT.uid();
    if (!uid) { this.set('failed', 'Not signed in — not saved'); return { ok: false, why: 'signed-out' }; }
    if (!b || b.uid !== uid || b.saveId !== C.saveId || b.slot !== C.slot) { this.set('blocked', 'Not saved — could not confirm which save this is'); console.warn('save blocked: identity', b, C.saveId, C.slot); return { ok: false, why: 'identity' }; }
    if (C._stale) { this.set('blocked', 'Not saved — newer progress for this career was saved from another window'); return { ok: false, why: 'stale' }; }
    const bad = this.validate(C); if (bad) { this.set('failed', 'Not saved — the career data looks damaged (' + bad + ')'); return { ok: false, why: 'invalid' }; }
    this.set('saving');
    C._rev = (C._rev || 0) + 1; if (!C._createdAt) C._createdAt = new Date().toISOString();
    const rec = Object.assign({}, C, { _v: this.VERSION, _savedAt: new Date().toISOString(), _meta: this.meta(C) }), slot = b.slot; delete rec._synced; let json = JSON.stringify(rec);
    (this._lastW = this._lastW || {})[C.saveId] = Date.now();
    let cloud = 'ok';
    if (json.length > 990000) cloud = 'toolarge';
    else { try { await this.cloudWrite(uid, slot, rec, json, Object.assign({ base: b.base }, opts)); b.base = rec._rev; } catch (e) { cloud = e.code === 'identity' || e.code === 'occupied' ? 'conflict' : e.code === 'stale' ? 'stale' : 'error'; this.lastErr = e; if (cloud === 'error') console.warn('cloud save failed', e); } }
    if (ACCOUNT.uid() !== uid) return { ok: false, why: 'account-changed' };
    if (cloud === 'conflict' && opts.expectEmpty) { C._rev--; this.set('idle'); return { ok: false, why: 'occupied' }; }
    if (cloud === 'conflict' || cloud === 'stale') {
      this.keepOrphan(uid, rec, json, cloud); if (cloud === 'stale') C._stale = true;
      this.set('blocked', cloud === 'stale' ? 'Not saved — this career was saved from another window. Your progress here was set aside in Saves.' : 'Not saved — slot ' + slot + ' now holds a different save. Your progress was set aside in Saves.');
      return { ok: false, why: cloud };
    }
    if (cloud !== 'ok' && opts.requireCloud) { C._rev--; this.set('failed', 'Could not reach your account — not saved'); return { ok: false, why: cloud }; }
    rec._synced = b.base; json = JSON.stringify(rec);   // the browser copy remembers which account revision it last matched
    let cache = this.cacheWrite(uid, slot, rec, json);
    if (cache === 'conflict' || cache === 'stale') {
      if (cloud === 'ok') {   // the account confirmed this slot is ours: the browser copy was something else — set it aside, then cache ours
        const old = this.lsGet(this.ckey(slot, uid)); if (old && !old._corrupt) this.lsSet(this.orphanKey(uid, old.saveId || this.legacyId(old, slot)), Object.assign(old, { _orphan: { why: 'cache-replaced', at: new Date().toISOString(), slot } }));
        cache = this.lsSet(this.ckey(slot, uid), json) ? 'ok' : 'quota';
      } else { this.keepOrphan(uid, rec, json, 'cache-' + cache); this.set('blocked', 'Not saved — this browser holds a different save in slot ' + slot + '. Progress set aside in Saves.'); return { ok: false, why: cache }; }
    }
    if (cloud === 'ok') { this._retry = null; this.set('saved'); return { ok: true, cloud: true }; }
    this._retry = C;
    if (cache !== 'ok') { this.set('failed', 'Save failed — tap to retry', { retry: () => this.save(C) }); return { ok: false, why: cloud }; }
    this.set('local', cloud === 'toolarge' ? 'Saved on this device only — too large for the cloud (export a backup)' : '', { retry: () => this.save(C) });
    return { ok: true, cloud: false, why: cloud };
  },
  // ---------------------------------------------------------------- cloud (Firestore) write: idle side, then checked flip
  async cloudWrite(uid, slot, rec, json, opts) {
    const col = ACCOUNT.saves(uid), hRef = col.doc(slot);
    for (let attempt = 0; attempt < 3; attempt++) {
      const hs = await hRef.get(), hd = hs.exists ? hs.data() : null, hid = hd ? this.headerId(hd, slot) : null, hrev = hd ? (hd.rev || 0) : 0;
      if (opts.expectEmpty && hd) throw this.E('occupied', 'slot ' + slot + ' is not empty');
      if (hd && hid !== rec.saveId) throw this.E('identity', 'slot ' + slot + ' holds ' + hid);
      if (hd && (hrev !== (opts.base || 0) || hrev >= rec._rev)) throw this.E('stale', 'account has revision ' + hrev + ', this copy was based on ' + opts.base);
      if (!hd && opts.base) throw this.E('identity', 'slot ' + slot + ' was emptied (deleted elsewhere)');
      const head = { id: rec.saveId, rev: rec._rev, kind: 'career', meta: rec._meta, savedAt: rec._savedAt, v: this.VERSION };
      const same = (x) => (!!x === !!hd) && (!x || (this.headerId(x, slot) === hid && (x.rev || 0) === hrev && (x.cur || null) === (hd.cur || null)));
      try {
        if (this.layout === 'ab') {
          const side = hd && hd.layout === 'ab' ? (hd.cur === 'a' ? 'b' : 'a') : 'a';
          if (hd && hd.data && !hd.layout) await col.doc(slot + '~b').set({ data: hd.data, id: hid, rev: hrev, savedAt: hd.savedAt || null });   // the pre-v36 copy becomes the backup
          await col.doc(slot + '~' + side).set({ data: json, id: rec.saveId, rev: rec._rev, savedAt: rec._savedAt });
          await ACCOUNT.db.runTransaction(async (tx) => { const s = await tx.get(hRef), x = s.exists ? s.data() : null; if (!same(x)) throw this.E('conflict'); tx.set(hRef, Object.assign(head, { cur: side, layout: 'ab' })); });
        } else {
          await ACCOUNT.db.runTransaction(async (tx) => { const s = await tx.get(hRef), x = s.exists ? s.data() : null; if (!same(x)) throw this.E('conflict'); tx.set(hRef, Object.assign(head, { data: json })); });
        }
        return true;
      } catch (e) {
        if (e.code === 'conflict') continue;   // the header moved between the check and the flip: check again
        if (e.code === 'permission-denied' && this.layout === 'ab') { this.layout = 'single'; continue; }   // rules that only allow the slot document: keep the data in the header
        throw e;
      }
    }
    throw this.E('busy', 'slot ' + slot + ' kept changing');
  },
  // ---------------------------------------------------------------- reading
  parse(json) { try { return JSON.parse(json); } catch (e) { return null; } },
  async cloudHeader(uid, slot) { const s = await ACCOUNT.saves(uid).doc(slot).get(); return s.exists ? s.data() : null; },
  async cloudData(uid, slot, h, side) {
    if (!h) return null;
    if (h.layout === 'ab') { const s = await ACCOUNT.saves(uid).doc(slot + '~' + (side || h.cur)).get(); if (!s.exists) return { missing: true }; const x = s.data(); return { json: x.data, id: x.id, rev: x.rev, savedAt: x.savedAt }; }
    return h.data ? { json: h.data, id: this.headerId(h, slot), rev: h.rev || 0, savedAt: h.savedAt } : null;
  },
  // read a slot for loading: newest valid copy of the save that owns the slot; corrupt → recovery info, never a blank career
  async read(slot) {
    const uid = ACCOUNT.uid(); if (!uid) return null;
    let h = null, cloud = null, cloudErr = null;
    try { h = await this.cloudHeader(uid, slot); if (h) { const c = await this.cloudData(uid, slot, h); cloud = c && c.json ? this.parse(c.json) : null; if (!cloud || (cloud.kind !== 'franchise' && this.validate(cloud))) cloud = { _corrupt: true, why: !c || c.missing ? 'cloud data missing' : !cloud ? 'cloud data unreadable' : this.validate(cloud) }; } }
    catch (e) { cloudErr = e; console.warn('cloud read failed', e); }
    const cache = this.lsGet(this.ckey(slot, uid)), cacheOk = cache && !cache._corrupt && (cache.kind === 'franchise' || !this.validate(cache));
    const hid = h ? this.headerId(h, slot) : null, cid = cacheOk ? (cache.saveId || this.legacyId(cache, slot)) : null;
    let pick = null;
    const hrev = h ? (h.rev || 0) : 0;
    if (cloud && !cloud._corrupt) {
      pick = cloud; pick._cloudRev = hrev;
      if (cacheOk && cid === hid && (cache._rev || 0) > hrev) {
        if ((cache._synced || 0) === hrev) { pick = cache; pick._needsSync = true; pick._cloudRev = hrev; }   // played offline: this browser is ahead of an unchanged account copy
        else { this.lsSet(this.orphanKey(uid, cid + '~' + (cache._rev || 0)), Object.assign(cache, { _orphan: { why: 'diverged', at: new Date().toISOString(), slot } })); }   // both moved on: keep the account's, set this browser's aside for the player
      }
      if (cacheOk && cid !== hid) { this.lsSet(this.orphanKey(uid, cid), Object.assign(cache, { _orphan: { why: 'cache-other-save', at: new Date().toISOString(), slot } })); this.lsDel(this.ckey(slot, uid)); }   // keep, don't drop
    } else if (cloud && cloud._corrupt) {
      if (cacheOk && cid === hid) { pick = cache; pick._cloudRev = hrev; }   // the browser copy of the same save is fine
      else return { _corrupt: true, slot, why: cloud.why, backups: await this.backups(slot) };
    } else if (!h && cacheOk && !cloudErr) { pick = cache; pick._needsSync = true; }   // only in this browser (cloud has nothing): keep it, sync on next save
    else if (cloudErr && cacheOk) { pick = cache; pick._offline = true; pick._cloudRev = cache._synced || 0; }
    else if (cache && !cacheOk) return { _corrupt: true, slot, why: 'browser copy damaged', backups: await this.backups(slot) };
    if (!pick) return null;
    return this.migrate(pick, slot);
  },
  // the recoverable older versions of a slot (idle cloud side, pre-v36 copy, browser ~prev), each validated
  async backups(slot) {
    const uid = ACCOUNT.uid(), out = []; if (!uid) return out;
    try { const h = await this.cloudHeader(uid, slot); for (const side of ['a', 'b']) { if (h && h.layout === 'ab' && side === h.cur) continue; const s = await ACCOUNT.saves(uid).doc(slot + '~' + side).get(); if (s.exists) { const x = s.data(), d = this.parse(x.data); if (d && !this.validate(d)) out.push({ src: 'cloud ' + side, at: x.savedAt, rev: x.rev, data: d }); } } } catch (e) { }
    const p = this.lsGet(this.ckey(slot, uid) + '~prev'); if (p && !p._corrupt && !this.validate(p)) out.push({ src: 'browser', at: p._savedAt, rev: p._rev, data: p });
    return out.sort((a, b) => (b.rev || 0) - (a.rev || 0));
  },
  // restore a backup into its slot: written as the newest revision of the same save (identity kept)
  async restore(slot, bk) {
    const d = this.migrate(JSON.parse(JSON.stringify(bk.data)), slot), uid = ACCOUNT.uid();
    let h = null; try { h = await this.cloudHeader(uid, slot); } catch (e) { return { ok: false, why: 'offline' }; }
    if (h) { const hid = this.headerId(h, slot); if (hid !== d.saveId) return { ok: false, why: 'identity' }; d._rev = Math.max(d._rev || 0, h.rev || 0); }
    this.bind(d, slot, uid, h ? h.rev || 0 : 0); const r = await this.save(d); return Object.assign({ data: d }, r);
  },
  // ---------------------------------------------------------------- the slot list (metadata only)
  async list() {
    const uid = ACCOUNT.uid(); if (!uid) return this.SLOTS.map((s) => ({ slot: s, occ: false, cloudOk: false }));
    let heads = null; try { heads = await Promise.all(this.SLOTS.map((s) => this.cloudHeader(uid, s))); } catch (e) { console.warn('cloud list failed', e); }
    return this.SLOTS.map((slot, i) => {
      const h = heads ? heads[i] : null, c = this.lsGet(this.ckey(slot, uid)), cOk = c && !c._corrupt;
      const hid = h ? this.headerId(h, slot) : null, cid = cOk ? (c.saveId || this.legacyId(c, slot)) : null;
      const kind = (h && (h.kind || (h.data && (this.parse(h.data) || {}).kind))) || (cOk && c.kind) || 'career';
      const e = { slot, cloudOk: !!heads, id: hid || cid, kind: kind === 'franchise' ? 'franchise' : 'career', meta: (h && h.meta) || (cOk && c._meta) || null, savedAt: (h && h.savedAt) || (cOk && c._savedAt) || null, rev: h ? (h.rev || 0) : cOk ? (c._rev || 0) : 0 };
      e.occ = !!(h || c);   // a damaged browser copy still counts as occupied: never handed out as empty
      e.sync = !heads ? 'unknown' : h && cOk && cid === hid && (c._rev || 0) > (h.rev || 0) ? 'pending' : !h && cOk ? 'local-only' : 'ok';
      if (c && c._corrupt) e.corrupt = 'browser copy damaged';
      if (e.meta && !e.meta.name && cOk && c.player) e.meta = this.meta(c);
      if (!e.meta && cOk && c.player) e.meta = this.meta(c);
      e.active = !!(this.active && this.active.saveId && this.active.saveId === e.id);
      return e;
    });
  },
  // a slot for a NEW save: only one that both the account and this browser show empty. Unknown (offline) = no slot.
  async allocate() {
    const L = await this.list(); if (!L.length || !L[0].cloudOk) return { error: 'offline', list: L };
    const free = L.find((e) => this.NEW_SLOTS.includes(e.slot) && !e.occ);
    return free ? { slot: free.slot, list: L } : { full: true, list: L };
  },
  // start a new career in a verified-empty slot: fresh identity, first write must reach the cloud
  async createIn(C, slot, o) {
    if (!(o && o.keepId && C.saveId)) { C.saveId = this.newId('c'); C._rev = 0; } else C._rev = C._rev || 0;
    if (o && o.fork && C.lgId && typeof LEAGUE !== 'undefined') { const old = C.lgId; C.lgId = this.newId('L'); LEAGUE.get(old).then((x) => x && LEAGUE.put(C.lgId, x)).catch(() => { }); }   // a copy gets its own league database
    if (!C._createdAt) C._createdAt = new Date().toISOString(); delete C._orphan; delete C._stale; delete C._synced; this.bind(C, slot, null, 0);
    const r = await this.writeOneQueued(C, { expectEmpty: true, requireCloud: true });
    if (!r.ok) { this._bind.delete(C); if (this.active === C) this.active = null; }
    return r;
  },
  writeOneQueued(C, opts) { const q = this.Q[C.saveId] || (this.Q[C.saveId] = { busy: null, want: null }); const run = async () => { try { return await this.writeOne(C, opts); } finally { q.busy = null; } }; q.busy = (q.busy || Promise.resolve()).then(run); return q.busy; },
  // ---------------------------------------------------------------- deletion: verified, backed up, confirmed empty
  async remove(slot, expectId) {
    const uid = ACCOUNT.uid(); if (!uid) return { ok: false, why: 'signed-out' };
    let h; try { h = await this.cloudHeader(uid, slot); } catch (e) { return { ok: false, why: 'offline' }; }
    const c = this.lsGet(this.ckey(slot, uid)), cid = c && !c._corrupt ? (c.saveId || this.legacyId(c, slot)) : null, hid = h ? this.headerId(h, slot) : null, now = hid || cid;
    if (!now || now !== expectId) return { ok: false, why: 'changed' };
    if (this.active && this.active.saveId === expectId) return { ok: false, why: 'active' };
    // backup first: the full current data (cloud or browser) as del~{id}; keep the newest 3
    let json = null; try { const d = await this.cloudData(uid, slot, h); json = d && d.json; } catch (e) { }
    if (!json && c) json = c._corrupt ? c.raw : JSON.stringify(c);
    const col = ACCOUNT.saves(uid);
    try {
      if (json && json.length < 990000) await col.doc('del~' + expectId).set({ data: json, id: expectId, slot, deletedAt: new Date().toISOString(), meta: (h && h.meta) || null });
      const ix = await col.doc('del~index').get(), ids = ((ix.exists && ix.data().ids) || []).filter((x) => x !== expectId).concat([expectId]);
      while (ids.length > 3) { const old = ids.shift(); try { await col.doc('del~' + old).delete(); } catch (e) { } }
      await col.doc('del~index').set({ ids });
    } catch (e) { return { ok: false, why: 'backup-failed' }; }
    if (json) this.lsSet('rtg_acct_' + uid + '_del~' + expectId, json);
    try {
      if (h) await ACCOUNT.db.runTransaction(async (tx) => { const s = await tx.get(col.doc(slot)); const x = s.exists ? s.data() : null; if (!x || this.headerId(x, slot) !== expectId) throw this.E('changed'); tx.delete(col.doc(slot)); });
      for (const side of ['a', 'b']) { try { await col.doc(slot + '~' + side).delete(); } catch (e) { } }
    } catch (e) { return { ok: false, why: e.code === 'changed' ? 'changed' : 'cloud' }; }
    this.lsDel(this.ckey(slot, uid)); this.lsDel(this.ckey(slot, uid) + '~prev');
    if (typeof FRSAVE !== 'undefined' && h && h.kind === 'franchise') { try { await FRSAVE.dropBlobs(slot); } catch (e) { } }
    // verify the slot is really empty before anyone may use it
    let gone = false; try { gone = !(await this.cloudHeader(uid, slot)) && !this.lsGet(this.ckey(slot, uid)); } catch (e) { }
    return gone ? { ok: true } : { ok: false, why: 'not-verified' };
  },
  async deleted() { const uid = ACCOUNT.uid(); try { const ix = await ACCOUNT.saves(uid).doc('del~index').get(); const ids = (ix.exists && ix.data().ids) || []; const out = []; for (const id of ids.slice().reverse()) { const s = await ACCOUNT.saves(uid).doc('del~' + id).get(); if (s.exists) out.push(s.data()); } return out; } catch (e) { return []; } },
  // ---------------------------------------------------------------- older device saves: READ-ONLY
  key(slot) { return 'rtg_gridiron_' + slot; },
  async readLegacy(slot) {
    let disk = null, local = null;
    if (this.mode === 'disk') { try { const r = await fetch('api/save/' + slot, { cache: 'no-store' }); if (r.ok) disk = await r.json(); } catch (e) { } }
    try { const s = localStorage.getItem(this.key(slot)); if (s) local = JSON.parse(s); } catch (e) { }
    if (disk && local) return (disk._savedAt || '') >= (local._savedAt || '') ? disk : local;
    return disk || local;
  },
  async listLegacy() { const out = []; for (const s of this.SLOTS) out.push({ slot: s, data: await this.readLegacy(s) }); return out; },
  // copy device saves into EMPTY account slots only, each as its own identity; originals stay put. Returns { n, left }.
  async importLegacy(list) {
    let n = 0; const left = [];
    for (const s of list) {
      const a = await this.allocate(); if (!a.slot) { left.push(s); continue; }
      const d = this.migrate(JSON.parse(JSON.stringify(s.data))); if (this.validate(d)) { left.push(s); continue; }
      d._importedFrom = 'device:' + s.slot; const r = await this.createIn(d, a.slot); if (r.ok) n++; else left.push(s);
    }
    if (this.active) this.active = null;
    return { n, left };
  },
  // ---------------------------------------------------------------- export / import files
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
  // sign-out / account switch: write what's pending for this account, then forget every binding
  async closeAccount() { await this.flush(); for (const id in this.T) clearTimeout(this.T[id]); this.T = {}; this._want = {}; this.Q = {}; this._retry = null; this.active = null; this._bind = new WeakMap(); this.set('idle'); },
};
