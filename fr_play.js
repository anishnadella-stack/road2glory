'use strict';
// =====================================================================
//  FRANCHISE SAVES — compressed universe in Realtime Database (fr/{uid}/{slot}), with a
//  small stub in the normal save slot so it appears in CONTINUE / SAVES, and a browser cache.
// =====================================================================
const FRSAVE = {
  // v36: franchises get the same protection as careers — a permanent identity (U.saveId), writes only to the slot that
  // identity owns, a revision check (an older snapshot never replaces a newer one), one ordered write queue per franchise,
  // and the previous version kept. Realtime Database layout, per account:
  //   fr/{uid}/_idx/{slot}   { meta, at, id, rev, cur:'a'|'b', v }   small index the slot screens read
  //   fr/{uid}/{slot}        blob side a { d, at, id, rev }  ·  fr/{uid}/{slot}~b  blob side b
  // A write fills the idle side, then flips the index in a transaction that re-checks identity + revision. Pre-v36
  // franchises (index without id / cur, blob at side a) read as before; their id is derived from the slot + name.
  // Franchise slots F1–F5 are separate from career slots; franchises made before v15 live in a career slot (a stub in
  // saves/{slot} points at the universe) and keep working there. Without the Realtime Database the browser copy is the store.
  slot: null, active: null, _bind: new WeakMap(), T: {}, Q: {},
  FSLOTS: ['F1', 'F2', 'F3', 'F4', 'F5'],
  legacy(slot) { return !/^F/.test(String(slot)); },
  idxKey(uid) { return 'rtg_fridx_' + (uid || ACCOUNT.uid()); },
  bkey(uid, slot) { return 'rtg_fr_' + uid + '_' + slot; },
  meta(U_) { const prev = FR.U; FR.U = U_; try { const t = FR.userTeam(), c = FR.Co(U_.user.coach); return { name: U_.franchiseName || (t ? t.name : 'Franchise'), pos: 'FRANCHISE', stars: 0, phase: FRFLOW.LABEL[U_.phase] || U_.phase, record: t ? t.rec.w + '-' + t.rec.l : '', school: t ? t.name : '', coach: c ? c.fn + ' ' + c.ln : '', year: U_.year, mode: 'franchise', fmode: U_.mode, id: U_.saveId }; } catch (e) { return { name: U_.franchiseName || 'Franchise', mode: 'franchise', year: U_.year, id: U_.saveId }; } finally { FR.U = prev; } },
  fid(slot, ix) { if (ix && ix.id) return ix.id; if (this.legacy(slot)) return 'F:' + slot; return 'LF' + slot + '-' + SAVE.hash(((ix && ix.meta && ix.meta.name) || '') + '|' + ((ix && ix.meta && ix.meta.coach) || '')); },
  rt(path) { return ACCOUNT.rtdb.ref('fr/' + ACCOUNT.uid() + '/' + path); },
  localIdx(uid) { try { return JSON.parse(localStorage.getItem(this.idxKey(uid)) || '{}') || {}; } catch (e) { return {}; } },
  // ---------------------------------------------------------------- slots
  async list() {
    const uid = ACCOUNT.uid(), loc = this.localIdx(uid); let cloud = null, cloudOk = !ACCOUNT.rtdb;
    if (ACCOUNT.rtdb && uid) { try { const s = await ACCOUNT.rtdb.ref('fr/' + uid + '/_idx').once('value'); cloud = s.val() || {}; cloudOk = true; } catch (e) { console.warn('franchise index read failed', e); } }
    const out = this.FSLOTS.map((slot) => {
      const c = cloud && cloud[slot], l = loc[slot], cid = c ? this.fid(slot, c) : null, lid = l ? this.fid(slot, l) : null, use = c || l;
      const e = { slot, kind: 'franchise', cloudOk, occ: !!(c || l), id: cid || lid, meta: use && use.meta, at: use && use.at, savedAt: use && use.at, rev: use ? (use.rev || 0) : 0 };
      e.sync = !cloud && ACCOUNT.rtdb ? 'unknown' : c && l && cid === lid && (l.rev || 0) > (c.rev || 0) ? 'pending' : !c && l && ACCOUNT.rtdb ? 'local-only' : 'ok';
      e.active = !!(this.active && this.active.saveId === e.id); return e;
    });
    for (const s of await SAVE.list()) if (s.occ && s.kind === 'franchise') out.push({ slot: s.slot, kind: 'franchise', legacy: true, cloudOk: s.cloudOk, occ: true, id: s.id, meta: s.meta, at: s.savedAt, savedAt: s.savedAt, rev: s.rev, sync: s.sync, active: !!(this.active && this.active.saveId === s.id) });
    return out;
  },
  async allocate() { const L = await this.list(); if (!L.length || !L[0].cloudOk) return { error: 'offline', list: L }; const f = L.find((e) => !e.legacy && !e.occ); return f ? { slot: f.slot, list: L } : { full: true, list: L }; },
  bind(U_, slot, base) { if (base == null) base = this._base.get(U_) || 0; this._bind.set(U_, { uid: ACCOUNT.uid(), slot, saveId: U_.saveId, base }); this.slot = slot; this.active = U_; return U_; },
  _base: new WeakMap(),
  async createIn(U_, slot) {
    U_.saveId = SAVE.newId('f'); U_._rev = 0; this.bind(U_, slot, 0);
    const r = await this.writeQueued(U_, { expectEmpty: true, requireCloud: true });
    if (!r.ok) { this._bind.delete(U_); if (this.active === U_) this.active = null; }
    return r;
  },
  // ---------------------------------------------------------------- ordered writes
  autosave() { const U_ = FR.U; if (!U_ || !U_.saveId) return; const id = U_.saveId; clearTimeout(this.T[id]); this.T[id] = setTimeout(() => { this.T[id] = 0; this.save(U_); }, 4000); },
  save(U_) {
    U_ = U_ || FR.U; if (!U_ || !U_.saveId) { SAVE.set('blocked', 'Not saved — this franchise has no save identity'); return Promise.resolve({ ok: false, why: 'identity' }); }
    clearTimeout(this.T[U_.saveId]); this.T[U_.saveId] = 0; return this.writeQueued(U_, {});
  },
  writeQueued(U_, o) { const q = this.Q[U_.saveId] || (this.Q[U_.saveId] = { p: Promise.resolve() }); const r = q.p.then(() => this.writeOne(U_, o)); q.p = r.catch(() => { }); return r; },
  async write() { const r = await this.save(FR.U); return !!(r && r.ok && r.cloud !== false); },   // older callers: true only when the account confirmed it
  async flush() { const out = []; for (const id in this.T) { if (this.T[id]) { clearTimeout(this.T[id]); this.T[id] = 0; if (this.active && this.active.saveId === id) out.push(this.save(this.active)); } } for (const id in this.Q) out.push(this.Q[id].p); await Promise.all(out); },
  pendingAny() { return Object.values(this.T).some(Boolean); },
  async writeOne(U_, o) {
    o = o || {}; const b = this._bind.get(U_), uid = ACCOUNT.uid();
    if (!uid) return { ok: false, why: 'signed-out' };
    if (!b || b.uid !== uid || b.saveId !== U_.saveId) { SAVE.set('blocked', 'Not saved — could not confirm which franchise this is'); return { ok: false, why: 'identity' }; }
    if (U_._stale) { SAVE.set('blocked', 'Not saved — this franchise was saved from another window'); return { ok: false, why: 'stale' }; }
    const slot = b.slot; SAVE.set('saving');
    U_._rev = (U_._rev || 0) + 1; const blob = await FR.pack(U_), at = new Date().toISOString(), meta = this.meta(U_), rev = U_._rev, id = U_.saveId;
    if (!blob || blob.length < 20) { U_._rev--; SAVE.set('failed', 'Not saved — the franchise data could not be packed'); return { ok: false, why: 'invalid' }; }
    let cloud = ACCOUNT.rtdb ? 'ok' : 'none';
    if (ACCOUNT.rtdb) { try { await this.cloudWrite(uid, slot, { blob, at, meta, rev, id, base: b.base }, o); b.base = rev; } catch (e) { cloud = e.code === 'identity' || e.code === 'occupied' ? 'conflict' : e.code === 'stale' ? 'stale' : 'error'; console.warn('franchise cloud save', e); } }
    if (ACCOUNT.uid() !== uid) return { ok: false, why: 'account-changed' };
    if (cloud === 'conflict' && o.expectEmpty) { U_._rev--; SAVE.set('idle'); return { ok: false, why: 'occupied' }; }
    if (cloud === 'conflict' || cloud === 'stale') { if (cloud === 'stale') U_._stale = true; try { localStorage.setItem('rtg_fr_' + uid + '_orphan~' + id, blob); } catch (e) { } SAVE.set('blocked', cloud === 'stale' ? 'Not saved — this franchise was saved from another window' : 'Not saved — that slot now holds a different franchise'); return { ok: false, why: cloud }; }
    if (cloud === 'error' && o.requireCloud) { U_._rev--; SAVE.set('failed', 'Could not reach your account — not saved'); return { ok: false, why: 'cloud' }; }
    // browser copy: only over this same franchise (or nothing)
    const loc = this.localIdx(uid), li = loc[slot], lid = li ? this.fid(slot, li) : null;
    if (li && lid !== id && cloud !== 'ok') { SAVE.set('blocked', 'Not saved — this browser holds a different franchise in that slot'); return { ok: false, why: 'cache-conflict' }; }
    if (li && lid === id && (li.rev || 0) > rev && cloud !== 'ok') { U_._stale = true; SAVE.set('blocked', 'Not saved — newer progress for this franchise exists in this browser'); return { ok: false, why: 'stale' }; }
    let cached = true;
    try { const k = this.bkey(uid, slot), old = localStorage.getItem(k); if (old && lid === id) localStorage.setItem(k + '~prev', old); localStorage.setItem(k, blob); loc[slot] = { meta, at, id, rev }; localStorage.setItem(this.idxKey(uid), JSON.stringify(loc)); } catch (e) { cached = false; }
    if (cloud === 'ok') { SAVE.set('saved'); return { ok: true, cloud: true }; }
    if (cloud === 'none') { if (!cached) { SAVE.set('failed', 'Save failed — this browser is out of space'); return { ok: false, why: 'quota' }; } SAVE.set('saved', 'Saved in this browser'); return { ok: true, cloud: null }; }
    if (!cached) { SAVE.set('failed', 'Save failed — tap to retry', { retry: () => this.save(U_) }); return { ok: false, why: 'cloud' }; }
    SAVE.set('local', '', { retry: () => this.save(U_) }); return { ok: true, cloud: false };
  },
  async cloudWrite(uid, slot, r, o) {
    const ixRef = ACCOUNT.rtdb.ref('fr/' + uid + '/_idx/' + slot);
    for (let attempt = 0; attempt < 3; attempt++) {
      const ix = (await ixRef.once('value')).val(), iid = ix ? this.fid(slot, ix) : null, irev = ix ? (ix.rev || 0) : 0;
      if (o.expectEmpty && ix) throw SAVE.E('occupied');
      if (this.legacy(slot) && !ix) { /* pre-v15 franchise in a career slot: identity from its career-slot stub */ const h = await SAVE.cloudHeader(uid, slot).catch(() => null); if (!h || SAVE.headerId(h, slot) !== r.id) throw SAVE.E('identity'); }
      if (ix && iid !== r.id) throw SAVE.E('identity');
      if (ix && (irev !== (r.base || 0) || irev >= r.rev)) throw SAVE.E('stale');   // the account moved on since this copy was read: never overwrite that
      if (!ix && r.base && !this.legacy(slot)) throw SAVE.E('identity');            // emptied elsewhere (deleted): don't bring it back silently
      const side = ix && ix.cur === 'a' ? 'b' : ix && ix.cur === 'b' ? 'a' : ix || this.legacy(slot) ? 'b' : 'a';   // an older index has no cur: its data is side a
      await ACCOUNT.rtdb.ref('fr/' + uid + '/' + slot + (side === 'b' ? '~b' : '')).set({ d: r.blob, at: r.at, id: r.id, rev: r.rev });
      const nx = { meta: r.meta, at: r.at, id: r.id, rev: r.rev, cur: side, v: SAVE.VERSION };
      const res = await ixRef.transaction((x) => { if (x == null) return ix ? nx /* server value unknown locally: re-run against the server */ : nx; if (this.fid(slot, x) !== r.id || (x.rev || 0) !== irev) return; return nx; });
      if (res && res.committed) { if (this.legacy(slot)) await this.stub(uid, slot, r).catch(() => { }); return true; }
    }
    throw SAVE.E('busy');
  },
  // the pre-v15 career-slot stub keeps showing the franchise in the career slot list (header checked: still this franchise)
  async stub(uid, slot, r) {
    const ref = ACCOUNT.saves(uid).doc(slot), stub = { kind: 'franchise', slot, saveId: r.id, _savedAt: r.at, _meta: r.meta, _v: SAVE.VERSION };
    await ACCOUNT.db.runTransaction(async (tx) => { const s = await tx.get(ref), x = s.exists ? s.data() : null; if (!x || SAVE.headerId(x, slot) !== r.id) throw SAVE.E('identity'); tx.set(ref, { kind: 'franchise', id: r.id, rev: r.rev, meta: r.meta, savedAt: r.at, v: SAVE.VERSION, data: JSON.stringify(stub) }); });
  },
  // ---------------------------------------------------------------- reading
  async read(slot) {
    const uid = ACCOUNT.uid(); if (!uid) return null;
    let ix = null, blob = null, cloudRev = -1, cloudId = null, err = null;
    if (ACCOUNT.rtdb) {
      try {
        ix = (await ACCOUNT.rtdb.ref('fr/' + uid + '/_idx/' + slot).once('value')).val();
        const side = ix && ix.cur === 'b' ? '~b' : '', v = (await ACCOUNT.rtdb.ref('fr/' + uid + '/' + slot + side).once('value')).val();
        if (v) { blob = v.d; cloudRev = v.rev || (ix && ix.rev) || 0; cloudId = v.id || this.fid(slot, ix); }
      } catch (e) { err = e; console.warn('franchise cloud read failed', e); }
    }
    const loc = this.localIdx(uid)[slot], lid = loc ? this.fid(slot, loc) : null; let lblob = null; try { lblob = localStorage.getItem(this.bkey(uid, slot)); } catch (e) { }
    let use = blob, id = cloudId || this.fid(slot, ix), rev = cloudRev;
    if (lblob && (!blob || (lid === cloudId && (loc.rev || 0) > cloudRev))) { use = lblob; id = lid || id || this.fid(slot, loc); rev = loc ? loc.rev || 0 : 0; }
    if (!use) return null;
    let U_ = null; try { U_ = await FR.unpack(use); } catch (e) { U_ = null; }
    if (!U_ || !U_.teams) { // damaged: try the other side / the browser's previous copy; never replace the damaged one
      for (const alt of [ix && ACCOUNT.rtdb ? async () => (await ACCOUNT.rtdb.ref('fr/' + uid + '/' + slot + (ix.cur === 'b' ? '' : '~b')).once('value')).val() : null, async () => ({ d: localStorage.getItem(this.bkey(uid, slot) + '~prev') })]) {
        if (!alt) continue; try { const v = await alt(); if (v && v.d) { const x = await FR.unpack(v.d); if (x && x.teams) { U_ = x; U_._recovered = true; break; } } } catch (e) { }
      }
      if (!U_ || !U_.teams) return { _corrupt: true, slot };
    }
    if (!U_.saveId) U_.saveId = id || this.fid(slot, ix || loc); U_._rev = Math.max(U_._rev || 0, rev > 0 ? rev : 0);
    this._base.set(U_, ix ? ix.rev || 0 : (use === lblob && loc ? (ACCOUNT.rtdb ? 0 : loc.rev || 0) : 0));
    return U_;
  },
  // ---------------------------------------------------------------- deletion: verified, backed up, confirmed empty
  async remove(slot, expectId) {
    const uid = ACCOUNT.uid(); if (!uid) return { ok: false, why: 'signed-out' };
    if (this.legacy(slot)) { const r = await SAVE.remove(slot, expectId); return r; }   // pre-v15: the career-slot stub owns it (SAVE.remove drops the blobs)
    let ix = null; if (ACCOUNT.rtdb) { try { ix = (await this.rt('_idx/' + slot).once('value')).val(); } catch (e) { return { ok: false, why: 'offline' }; } }
    const loc = this.localIdx(uid), li = loc[slot], now = ix ? this.fid(slot, ix) : li ? this.fid(slot, li) : null;
    if (!now || now !== expectId) return { ok: false, why: 'changed' };
    if (this.active && this.active.saveId === expectId) return { ok: false, why: 'active' };
    // safety copy (browser; the newest 3 deletions)
    try { let blob = null; if (ACCOUNT.rtdb && ix) { const v = (await this.rt(slot + (ix.cur === 'b' ? '~b' : '')).once('value')).val(); blob = v && v.d; } if (!blob) blob = localStorage.getItem(this.bkey(uid, slot));
      if (blob) { const dk = 'rtg_fr_' + uid + '_del', L = JSON.parse(localStorage.getItem(dk) || '[]').filter((x) => x.id !== expectId); L.push({ id: expectId, slot, at: new Date().toISOString(), meta: (ix || li || {}).meta || null }); while (L.length > 3) { const o = L.shift(); localStorage.removeItem(dk + '~' + o.id); } try { localStorage.setItem(dk + '~' + expectId, blob); localStorage.setItem(dk, JSON.stringify(L)); } catch (e) { /* browser full: the delete still needs the explicit confirmation it already had */ } } } catch (e) { }
    if (ACCOUNT.rtdb && ix) {
      const res = await this.rt('_idx/' + slot).transaction((x) => { if (x == null) return null; if (this.fid(slot, x) !== expectId) return; return null; }).catch(() => null);
      if (!res || !res.committed) return { ok: false, why: 'changed' };
      await this.dropBlobs(slot);
    }
    delete loc[slot]; try { localStorage.setItem(this.idxKey(uid), JSON.stringify(loc)); localStorage.removeItem(this.bkey(uid, slot)); localStorage.removeItem(this.bkey(uid, slot) + '~prev'); } catch (e) { }
    let gone = !this.localIdx(uid)[slot]; if (ACCOUNT.rtdb) { try { gone = gone && !(await this.rt('_idx/' + slot).once('value')).val(); } catch (e) { gone = false; } }
    return gone ? { ok: true } : { ok: false, why: 'not-verified' };
  },
  async dropBlobs(slot) { const uid = ACCOUNT.uid(); if (ACCOUNT.rtdb) { for (const p of [slot, slot + '~b']) { try { await ACCOUNT.rtdb.ref('fr/' + uid + '/' + p).remove(); } catch (e) { } } try { if (this.legacy(slot)) await ACCOUNT.rtdb.ref('fr/' + uid + '/_idx/' + slot).remove(); } catch (e) { } } try { localStorage.removeItem(this.bkey(uid, slot)); localStorage.removeItem(this.bkey(uid, slot) + '~prev'); } catch (e) { } },
  async closeAccount() { await this.flush(); for (const id in this.T) clearTimeout(this.T[id]); this.T = {}; this.Q = {}; this.active = null; this._bind = new WeakMap(); },
  async exportFile() { const blob = await FR.pack(); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ kind: 'franchise', d: blob })], { type: 'application/json' })); a.download = ('Franchise_' + (FR.U.franchiseName || 'save') + '_' + FR.U.year).replace(/[^A-Za-z0-9_-]/g, '') + '.json'; document.body.appendChild(a); a.click(); a.remove(); },
};

// =====================================================================
//  PLAYING A FRANCHISE GAME IN THE ENGINE
//  The game state (score, clock, downs) is the simulator's; you take the snaps you choose
//  (full game, offense only, defense only, or key moments) and the rest are simulated.
//  Every snap credits the same stat function, so played and simmed games count identically.
// =====================================================================
const FRPLAY = {
  G: null, g: null, mode: 'full', S: null, raf: 0,
  start(g, mode) {
    this.g = g; this.mode = mode; const H = FR.T(g.h), A = FR.T(g.a);
    this.G = FRSIM.newGame(H, A, { post: !!g.post, neutral: !!g.neutral });
    this.me = g.h === FR.U.user.team ? this.G.H : this.G.A; this.G.qlen = FR.U.settings.qlen || 300;
    UI.show('match'); IN.active = true; if (!RN.cv) RN.init(document.getElementById('field')); else RN.resize();
    RN.crowdKey = null; RN.initAgents(this.fieldInfo());
    this.bug(); this.loop();
  },
  fieldInfo() {
    const G = this.G, H = G.H.t, A = G.A.t, nfl = G.nfl;
    return { weather: { type: G.wx.type === 'dome' ? 'clear' : G.wx.type, temp: G.wx.temp || 60, night: this.g.w % 3 !== 1 }, venue: BRANDING.venue(nfl ? { rows: 22, upper: 16, board: 2, press: true, fill: 0.98, light: true, roof: G.wx.type === 'dome' } : { rows: 18 + (H.pr || 3) * 2, upper: (H.pr || 3) >= 4 ? 14 : 6, board: 2, press: true, fill: 0.9 + (H.pr || 3) * 0.015, light: true }, H.abbr, nfl ? 'nfl' : 'college'),
      board: { l: A.abbr + ' ' + G.A.sc, r: H.abbr + ' ' + G.H.sc, c: FRSIM.clockStr(G) }, homeCol: H.c1, homeCol2: H.c2, awayCol: A.c1, homeAbbr: H.abbr, ezCol: [H.c1, H.c1], ezTxt: [(H.mascot || H.abbr).toUpperCase(), (H.mascot || H.abbr).toUpperCase()], level: nfl ? 'nfl' : 'college' };
  },
  // does the user take this snap?
  userSnap() {
    const G = this.G, mine = G.poss === this.me, m = this.mode, late = G.q >= 4 && G.clock <= 480 && Math.abs(G.H.sc - G.A.sc) <= 8;
    if (G.down === 4 && mine) return false; // 4th-down decision handled by the call panel / sim
    if (m === 'full') return true; if (m === 'offense') return mine; if (m === 'defense') return !mine; if (m === 'moments') return late || (G.q === 2 && G.clock <= 120 && mine);
    return false;
  },
  loop() {
    const G = this.G; if (G.over) return this.finish();
    // fourth down on your possession: you decide
    if (this.askFourth()) return this.fourth();
    if (this.userSnap()) return G.poss === this.me ? this.callOffense() : this.callDefense();
    // simulate until the next snap you take
    let n = 0; const before = G.log.length;
    while (!G.over && !this.userSnap() && n++ < 400 && !this.askFourth()) FRSIM.step(G);
    this.ticker(G.log.slice(before)); this.bug();
    setTimeout(() => this.loop(), G.log.length > before ? 900 : 50);
  },
  askFourth() { const G = this.G, m = this.mode; return G.poss === this.me && G.down === 4 && !G.over && (m === 'full' || m === 'offense' || (m === 'moments' && this.userSnapLate())); },
  userSnapLate() { const G = this.G; return G.q >= 4 && G.clock <= 480 && Math.abs(G.H.sc - G.A.sc) <= 8; },
  ticker(lines) { const el = document.getElementById('frTick') || (() => { const d = document.createElement('div'); d.id = 'frTick'; d.className = 'fr-tick'; document.getElementById('match').appendChild(d); return d; })(); el.innerHTML = lines.slice(-4).map((l) => `<div class="${l.big ? 'big' : ''}"><i>${l.c}</i>${U.esc(l.t)}</div>`).join(''); el.classList.toggle('on', lines.length > 0); },
  bug() {
    const G = this.G, H = G.H.t, A = G.A.t, el = document.getElementById('frBug') || (() => { const d = document.createElement('div'); d.id = 'frBug'; d.className = 'fr-bug'; document.getElementById('match').appendChild(d); return d; })();
    const rk = (t) => t.id[0] === 'C' && t.rank <= 25 ? `<sup>${t.rank}</sup>` : '';
    const poss = (S) => G.poss === S && !G.over ? '<b class="ps">●</b>' : '';
    el.innerHTML = `<div class="t" style="--c:${A.c1}">${rk(A)}<span>${A.abbr}</span>${poss(G.A)}<em>${G.A.sc}</em></div><div class="t" style="--c:${H.c1}">${rk(H)}<span>${H.abbr}</span>${poss(G.H)}<em>${G.H.sc}</em></div><div class="c"><b>${FRSIM.clockStr(G).replace('Q', 'Q')}</b><span>${G.over ? 'FINAL' : ['1st', '2nd', '3rd', '4th'][G.down - 1] + ' & ' + (G.toGo >= 100 - G.ballOn ? 'Goal' : G.toGo) + ' · ' + (G.ballOn > 50 ? 'OPP ' + (100 - G.ballOn) : 'OWN ' + G.ballOn)}</span></div>`;
  },
  panel(html, onClick) { const el = document.getElementById('presnap'); el.innerHTML = html; el.classList.remove('hidden'); el.onclick = (e) => { const b = e.target.closest('[data-c]'); if (b) { el.classList.add('hidden'); onClick(JSON.parse(b.dataset.c)); } }; },
  fourth() {
    const G = this.G, fg = 100 - G.ballOn + 17;
    this.panel(`<div class="ps-title"><b>4TH & ${G.toGo} · ${G.ballOn > 50 ? 'OPP ' + (100 - G.ballOn) : 'OWN ' + G.ballOn}</b></div><div class="ps-grid">
      <button class="pcard" data-c='{"k":"go"}'><b>GO FOR IT</b><span>Call a play</span></button>
      <button class="pcard" data-c='{"k":"fg"}' ${fg > 62 ? 'disabled' : ''}><b>FIELD GOAL</b><span>${fg} yards</span></button>
      <button class="pcard" data-c='{"k":"punt"}'><b>PUNT</b><span>Flip the field</span></button>
      <button class="pcard" data-c='{"k":"sim"}'><b>LET THE COACH DECIDE</b><span>Simulate</span></button></div>`, (c) => {
      if (c.k === 'go') return this.callOffense(true);
      if (c.k === 'fg') FRSIM.fg(G, G.poss); else if (c.k === 'punt') FRSIM.punt(G, G.poss); else FRSIM.step(G);
      FRSIM.tick(G); this.ticker(G.log.slice(-2)); this.bug(); setTimeout(() => this.loop(), 700);
    });
  },
  callOffense() {
    const G = this.G, tabs = { pass: 'PASS', run: 'RUN', pa: 'PLAY ACTION', screen: 'SCREEN' }; let tab = G.toGo >= 7 ? 'pass' : 'run';
    const draw = () => {
      const list = PLAYS.filter((p) => !p.hail && (tab === 'pass' ? p.cat === 'pass' : tab === 'run' ? p.cat === 'run' || p.cat === 'rpo' : p.cat === tab)).slice(0, 16);
      this.panel(`<div class="ps-title"><b>${['1ST', '2ND', '3RD', '4TH'][G.down - 1]} & ${G.toGo} · YOUR BALL</b><button class="sim-btn" data-c='{"k":"simdrive"}'>Sim drive</button><button class="sim-btn" data-c='{"k":"simgame"}'>Sim to end</button></div>
        <div class="ps-tabs">${Object.entries(tabs).map(([k, n]) => `<button class="${k === tab ? 'on' : ''}" data-c='{"tab":"${k}"}'>${n}</button>`).join('')}</div>
        <div class="ps-grid">${list.map((p) => `<button class="pcard" data-c='{"id":"${p.id}"}'><b>${U.esc(p.name)}</b><span>${U.esc((FORMATIONS[p.form] || {}).name || p.form || '')}</span></button>`).join('')}</div>`, (c) => {
        if (c.tab) { tab = c.tab; return draw(); }
        if (c.k === 'simdrive') { FRSIM.simDrive(G); this.ticker(G.log.slice(-4)); this.bug(); return setTimeout(() => this.loop(), 600); }
        if (c.k === 'simgame') { this.mode = 'sim'; return this.loop(); }
        this.runSnap(PLAYS.find((p) => p.id === c.id), true);
      });
    };
    draw();
  },
  callDefense() {
    const G = this.G;
    this.panel(`<div class="ps-title"><b>DEFENSE · ${['1ST', '2ND', '3RD', '4TH'][G.down - 1]} & ${G.toGo}</b><button class="sim-btn" data-c='{"k":"simdrive"}'>Sim drive</button><button class="sim-btn" data-c='{"k":"simgame"}'>Sim to end</button></div>
      <div class="ps-tabs">${['LB2', 'CB1', 'S1', 'DE1'].map((s) => `<button data-c='{"slot":"${s}"}' class="${(this.defSlot || 'LB2') === s ? 'on' : ''}">${{ LB2: 'MIKE LB', CB1: 'CORNER', S1: 'SAFETY', DE1: 'EDGE' }[s]}</button>`).join('')}</div>
      <div class="ps-grid">${DEF_CALLS.map((d) => `<button class="pcard" data-c='{"def":"${d.id}"}'><b>${d.name}</b><span>${U.esc(d.d)}</span></button>`).join('')}</div>`, (c) => {
      if (c.slot) { this.defSlot = c.slot; return this.callDefense(); }
      if (c.k === 'simdrive') { FRSIM.simDrive(G); this.ticker(G.log.slice(-4)); this.bug(); return setTimeout(() => this.loop(), 600); }
      if (c.k === 'simgame') { this.mode = 'sim'; return this.loop(); }
      const kind = FRSIM.call(G), type = kind === 'run' ? 'run' : 'pass', pool = PLAYS.filter((p) => p.type === type && !p.hail && !p.st && p.cat !== 'trick');
      this.runSnap(U.pick(pool), false, c.def);
    });
  },
  // slot → player map and engine rosters from the depth chart
  rosters(S) {
    const D = S.D, O = {}, map = {};
    for (const [slot, [pos, i]] of Object.entries(FRD.SLOTMAP)) { const p = (D[pos] || [])[i] || (D[pos] || [])[0]; if (!p) continue; map[slot] = p.id; O[slot] = { name: p.ln, num: p.num, R: FR.engineR(p), ap: p.ap, w: p.wt, hin: p.ht, pid: p.id }; }
    map.LB3cb = (D.CB[2] || D.CB[0] || {}).id; if (D.CB[2]) O.LB3cb = O.NB;
    return { O, map };
  },
  runSnap(play, offense, defCall) {
    const G = this.G, off = G.poss, def = FRSIM.other(G, off), ro = this.rosters(off), rd = this.rosters(def);
    const meU = offense ? off : def, qb = (off.D.QB || [])[0];
    let user;
    if (offense) user = { pos: 'QB', R: FR.engineR(qb), num: qb.num, w: qb.wt, hin: qb.ht, last: qb.ln, ap: qb.ap, pid: qb.id, abil: '', stamina: 1 };
    else { const slot = this.defSlot || 'LB2', [pos, i] = FRD.SLOTMAP[slot], p = (def.D[pos] || [])[i] || (def.D[pos] || [])[0]; user = { pos: { LB2: 'LB', CB1: 'CB', S1: 'CB', DE1: 'DE' }[slot], R: FR.engineR(p), num: p.num, w: p.wt, hin: p.ht, last: p.ln, ap: p.ap, pid: p.id, abil: '', stamina: 1 }; }
    const H = G.H.t, diff = DIFFICULTY[FR.U.settings.diff] || DIFFICULTY['All-American'];
    const uniO = MATCH.uniFor([off.t.c1, off.t.c2], off === G.H, off.t.abbr), uniD = MATCH.uniFor([def.t.c1, def.t.c2], def === G.H, def.t.abbr);
    const setup = { kind: 'scrimmage', los: G.ballOn, hashY: U.rand(-3, 3), play, defCall: defCall || U.pick(['C1', 'C2', 'C3', 'C3', 'C2']), user, userSlot: offense ? 'QB' : (this.defSlot || 'LB2'),
      offR: Math.round(off.u.off), defR: Math.round(def.u.def), offCol: [off.t.c1, off.t.c2], defCol: [def.t.c1, def.t.c2], offAbbr: off.t.abbr, defAbbr: def.t.abbr, offUni: uniO, defUni: uniD, userSide: offense ? 'O' : 'D',
      firstDownX: G.ballOn + G.toGo, down: G.down, disc: { O: PEN.teamDisc(off.t.abbr), D: PEN.teamDisc(def.t.abbr) }, wind: { x: 0, y: 0 }, diff, level: G.nfl ? 'nfl' : 'college', targetBias: 0, weather: null, pulse: { v: 0.3, vsUser: false }, rosters: { O: ro.O, D: rd.O }, keyed: 0 };
    // v34: hidden momentum in franchise live games too (same model as career / 1v1; never a visible meter)
    setup.mom = MOMENTUM.forOffense(G.gmom || 0, off === G.H);
    if (offense && !defCall) {   // v34: the CPU defence adapts to what the user's offence has shown this game
      const learn = CPUAI.learnOf(FR.U.settings.diff), d = CPUAI.defense(setup.defCall, CPUAI.TEND.read(G.tend, G.down, G.toGo, G.ballOn, learn), learn, { long: G.down >= 3 && G.toGo >= 7 });
      setup.defCall = d.call; setup.adj = Object.assign({}, setup.adj || {}, d.adj); if (d.bracket) setup.bracket = d.bracket;
    }
    if (G.ot && GAMEFLOW.rules(setup.level).deadOnChangeOT) setup.deadOnChange = true;
    this.cur = { offense, off, def, ro, rd, play, down: G.down, toGo: G.toGo, ballOn: G.ballOn };
    const S = this.S = createPlay(setup); RN.follow(S, 0, true); IN.flush();
    let last = performance.now(), acc = 0; const t0 = G.clock;
    const loop = (now) => {
      if (this.S !== S) return; this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now; acc += dt;
      if (IN.p('KeyO')) CAMUI.cycle((RN.meOf(S) || { team: 'O' }).team);
      while (acc >= PHY.DT) { RN.ipSnap(S); stepPlay(S, PHY.DT, IN); IN.flush(); acc -= PHY.DT; if (S.over) break; }
      if (S.phase === 'live') G.clock = Math.max(0, G.clock - dt * (900 / (this.G.qlen || 300)) * 0.35);
      RN.ipRun(S, acc / PHY.DT, () => { RN.follow(S, dt); RN.draw(S, this.fieldInfo()); });
      if (S.sfx && S.sfx.length) { for (const e of S.sfx) AUDIO.play(e); S.sfx.length = 0; }
      if (S.over) { cancelAnimationFrame(this.raf); this.S = null; const R0 = S.result, mine = this.cur.offense ? 'O' : 'D';
        if (R0 && R0.pen && typeof PEN !== 'undefined') return PEN.show(R0, R0.pen.chooser === mine, (k) => { if (k != null && k !== R0.pen.pick && R0.penRaw) { const N = PEN.finalize(JSON.parse(JSON.stringify(R0.penRaw)), R0.penCtx, R0.penAdj, k); N.penRaw = R0.penRaw; N.penAdj = R0.penAdj; N.penCtx = R0.penCtx; S.result = N; } this.apply(S); }, { offAbbr: this.cur.off.t.abbr, defAbbr: this.cur.def.t.abbr });
        this.apply(S); }
    };
    this.raf = requestAnimationFrame(loop);
  },
  // engine result → shared stats + game state
  apply(S) {
    const G = this.G, C = this.cur, R = S.result, off = C.off, def = C.def;
    const pid = (side, slot) => { if (!slot) return null; const m = side === 'O' ? C.ro.map : C.rd.map; const p = slot.slot ? slot : null; const sl = p ? p.slot : slot; if (p && p.pid) return FR.P(p.pid); return FR.P(m[sl]) || null; };
    const P = (pl) => pl ? (pl.pid ? FR.P(pl.pid) : FR.P((pl.team === 'O' ? C.ro.map : C.rd.map)[pl.slot === 'LB3' && pl.role === 'CB' ? 'LB3cb' : pl.slot])) : null;
    for (const pl of S.P) { const p = P(pl); if (p) (pl.team === 'O' ? off : def).used.add(p.id); }
    if (G.driveStart) G.driveStart.plays++;
    const tk = P(S.ev.tackler), ast = S.ev.assists && S.ev.assists[0] ? P(S.ev.assists[0]) : null, qb = P(S.P.find((x) => x.slot === 'QB'));
    let ev;
    if (R.type === 'penalty' && R.enf) {
      const fo = R.pen && R.pen.fouls.find((f) => f.name === R.penalty), by = fo ? (fo.by === 'O' ? off : def) : (R.yards < 0 ? off : def); by.ts.pen++; by.ts.peny += Math.abs(R.penYds || 0);
      FRSIM.say(G, R.desc); G.clock -= 4; const e = R.enf;
      if (e.possChange) { FRSIM.endDrive(G, 'Downs'); FRSIM.turnover(G, U.clamp(e.ballOn, 1, 99)); return this.after(R); }
      G.ballOn = U.clamp(Math.round(e.ballOn), 1, 99); if (e.firstDown) { G.down = 1; G.toGo = Math.min(10, 100 - G.ballOn); } else { G.down = U.clamp(e.down, 1, 4); G.toGo = Math.max(1, (S.setup.firstDownX || G.ballOn + 10) - G.ballOn); }
      return this.after(R);
    }
    if (R.type === 'penalty') { const by = R.yards < 0 ? off : def; by.ts.pen++; by.ts.peny += Math.abs(R.yards); G.ballOn = U.clamp(G.ballOn + R.yards, 1, 99); G.toGo = Math.max(1, G.toGo - R.yards); FRSIM.say(G, '🚩 ' + R.desc); G.clock -= 4; return this.after(R); }
    if (R.type === 'safety' && R.pen) { FRSIM.say(G, R.desc, true); FRSIM.score(G, def, 2); FRSIM.endDrive(G, 'Safety'); FRSIM.setBall(G, 20); FRSIM.punt(G, off); return this.after(R); }
    if (R.sack) ev = { type: 'sack', qb, sackBy: tk || ast, yds: R.yards };
    else if (S.thrown) { const tgt = S.pass && S.pass.target ? P(S.pass.target) : null; ev = { type: 'pass', qb, tgt, cmp: !!(S.caught && S.caught.team === 'O'), yds: R.yards, td: R.td, int: !!S.intBy, intBy: P(S.intBy), intTD: R.defTD, pd: P(S.pd), tkl: R.td ? null : tk, ast }; if (ev.cmp && S.caught) ev.tgt = P(S.caught); }
    else { const car = P(S.ev.fumbleBy) || P(S.carrier) || P(S.P.find((x) => x.slot === 'RB')); ev = { type: 'run', rusher: car, yds: R.yards, td: R.td, tkl: tk, ast }; }
    if (S.ev.fumbleBy) { ev.fum = true; ev.fumBy = P(S.ev.fumbleBy); ev.ffBy = P(S.ev.forcedBy); ev.lost = !!(S.recovered && S.recovered.team === 'D'); ev.frBy = ev.lost ? P(S.recovered) : null; }
    FRSIM.credit(G, off, def, ev);
    if (C.offense && S.setup.play) { G.tend = G.tend || CPUAI.TEND.create(); const pl = S.setup.play; CPUAI.TEND.see(G.tend, { down: C.down, toGo: C.toGo, ballOn: C.ballOn, type: pl.type, dir: pl.type === 'run' ? Math.sign(pl.hole || 0) : null, form: pl.form, target: S.pass && S.pass.target ? S.pass.target.slot : null, deep: !!(S.pass && S.pass.T > 1.45) }); }
    G.gmom = MOMENTUM.update(G.gmom || 0, R, { toGo: C.toGo, down: C.down, redZone: C.ballOn >= 80, late: G.q >= 4 && Math.abs(G.H.sc - G.A.sc) <= 8 }, off === G.H);
    FRSIM.say(G, `${R.desc}${ev.qb && ev.type === 'pass' && ev.cmp ? ' · ' + FR.short(ev.qb) + ' to ' + FR.short(ev.tgt) : ev.type === 'run' && ev.rusher ? ' · ' + FR.short(ev.rusher) : ''}`, R.td || R.turnover);
    const runoff = R.type === 'inc' || R.type === 'oob' || R.td || R.turnover ? 0 : (G.nfl ? 22 : 16);
    G.clock = Math.max(0, G.clock - runoff - 4);
    if (R.turnover) { FRSIM.endDrive(G, S.intBy ? 'INT' : 'Fumble'); if (R.defTD) { FRSIM.score(G, def, 6); G.poss = def; FRSIM.pat(G, def); } else FRSIM.turnover(G, U.clamp(R.endX, 1, 99)); }
    else if (R.td) FRSIM.afterSnap(G, 100 - G.ballOn, true);
    else FRSIM.afterSnap(G, R.yards, false);
    if (R.enf && R.enf.post && !R.turnover && !R.td && G.poss === off) { const e = R.enf; if (!e.possChange) { G.ballOn = U.clamp(Math.round(e.ballOn), 1, 99); if (e.firstDown) { G.down = 1; G.toGo = Math.min(10, 100 - G.ballOn); } else { G.down = U.clamp(e.down, 1, 4); G.toGo = Math.max(1, (S.setup.firstDownX || G.ballOn + 10) - G.ballOn); } } }
    if (R.pen) for (const fo of R.pen.fouls) if (fo.post || (R.type === 'penalty' && fo.name === R.penalty)) { const t = fo.by === 'O' ? off : def; if (fo.post) { t.ts.pen++; t.ts.peny += 15; } }
    this.after(R);
  },
  after(R) { const G = this.G; FRSIM.tick(G); this.bug(); MATCH && document.getElementById('flash') && this.flash(R.desc); setTimeout(() => this.loop(), 1300); },
  flash(t) { const el = document.getElementById('flash'); el.textContent = t; el.classList.remove('hidden'); clearTimeout(this._ft); this._ft = setTimeout(() => el.classList.add('hidden'), 1200); },
  finish() {
    const G = this.G, g = this.g; cancelAnimationFrame(this.raf); IN.active = false;
    document.getElementById('presnap').classList.add('hidden'); const tk = document.getElementById('frTick'); if (tk) tk.remove(); const bg = document.getElementById('frBug'); if (bg) bg.remove();
    FRL.finish(g, G); g.played = this.mode;
    UI.show('app'); FRUI.boxScore(g, true);
  },
};
