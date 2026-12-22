'use strict';
// =====================================================================================================================
//  SAVEUI (v36) — the save-management screens: the Saves page, the "All save slots are occupied" prompt, delete
//  confirmation (identity re-checked before anything is removed), save details, recovery of a damaged save, set-aside
//  progress and recently deleted saves. Career slots use SAVE; franchise slots use FRSAVE (same screens, its own slots).
//  Slot cards are drawn from lightweight header metadata — full saves are never loaded just to list them.
// =====================================================================================================================
const SAVEUI = {
  esc(s) { return U.esc(s == null ? '' : String(s)); },
  LV: { hs: 'High school', college: 'College', nfl: 'NFL' },
  // "Jalen Carter · Texas QB career" — what the player sees in every prompt about a save
  label(e) {
    const m = e && e.meta; if (!m) return 'Slot ' + (e ? e.slot : '?');
    if (e.kind === 'franchise' || m.mode === 'franchise') return (m.name || 'Franchise') + (m.coach ? ' (' + m.coach + ')' : '');
    return (m.name || 'Career') + ' · ' + (m.team ? m.team + ' ' : '') + (m.pos || '') + ' career';
  },
  when(t) { if (!t) return '—'; const d = new Date(t); return isNaN(d) ? '—' : d.toLocaleString(); },
  stage(m) { if (!m) return ''; return [this.LV[m.level] || (m.level ? m.level : ''), m.phase ? String(m.phase).replace(/-/g, ' ') : ''].filter(Boolean).join(' · '); },
  card(e, o = {}) {
    const m = e.meta || {}, fr = e.kind === 'franchise', slotName = fr ? (FRSAVE.legacy(e.slot) ? 'Slot ' + e.slot + ' · older franchise' : 'Franchise ' + String(e.slot).slice(1)) : e.slot === 'auto' ? 'Slot A · older autosave' : 'Slot ' + e.slot;
    if (!e.occ) return `<div class="svc empty"><div class="svc-n">${slotName}</div><div class="svc-e">Empty</div>${o.freeAct || ''}</div>`;
    const badges = [e.active ? ['ACTIVE', 'gold'] : null, e.sync === 'pending' ? ['SYNC PENDING', 'hot'] : null, e.sync === 'local-only' ? ['THIS BROWSER ONLY', 'hot'] : null, e.corrupt ? ['DAMAGED', 'hot'] : null, e.sync === 'unknown' ? ['CLOUD UNREACHABLE', ''] : null, !fr && e.kind === 'franchise' ? ['FRANCHISE', ''] : null].filter(Boolean);
    const rows = fr ? [['Mode', m.phase ? 'Franchise · ' + this.esc(m.phase) : 'Franchise'], ['Team', this.esc(m.school || '—')], ['Record', this.esc(m.record || '—')], ['Season', this.esc(m.year || '—')]]
      : [['Position', this.esc(m.pos || '—') + (m.num != null ? ' · #' + m.num : '')], ['Team', this.esc(m.team || m.school || '—')], ['Stage', this.esc(this.stage(m) || '—')], ['Season', this.esc((m.year || '—') + (m.week != null ? ' · week ' + (m.week + 1) : ''))], ['Overall', m.ovr != null ? m.ovr : '—'], ['Record', this.esc(m.record || '—')]];
    const acts = o.acts ? o.acts(e) : '';
    return `<div class="svc ${e.active ? 'on' : ''}" data-slotcard="${this.esc(e.slot)}"><div class="svc-n">${slotName}${badges.map(([t, k]) => `<span class="rtag ${k}">${t}</span>`).join('')}</div>
      <div class="svc-name">${this.esc(fr ? m.name || 'Franchise' : m.name || 'Career')}</div><div class="svc-mode">${fr ? 'Franchise' + (m.coach ? ' · coach ' + this.esc(m.coach) : '') : 'Road to Glory career'}</div>
      <div class="svc-rows">${rows.map(([k, v]) => `<span>${k}</span><b>${v}</b>`).join('')}<span>Last saved</span><b>${this.esc(this.when(e.savedAt || e.at))}</b></div>
      <div class="row">${acts}</div></div>`;
  },
  // ---------------------------------------------------------------- the Saves page (career slots)
  async manager(opts = {}) {
    UI.app().onclick = null; UI.render('<div class="page"><div class="loading-big">LOADING SAVES…</div></div>');
    const L = await SAVE.list(), legacy = (await SAVE.listLegacy()).filter((s) => s.data && s.data.player), orph = SAVE.orphans(), del = L[0] && L[0].cloudOk ? await SAVE.deleted() : [];
    const acts = (e) => e.kind === 'franchise' ? `<button class="btn sm ghost" data-frgo="${e.slot}">Open in Franchise</button>`
      : `<button class="btn sm" data-load="${e.slot}">Load</button><button class="btn sm ghost" data-info="${e.slot}">Details</button><button class="btn sm ghost" data-del="${e.slot}">Delete</button>`;
    const off = L[0] && !L[0].cloudOk;
    UI.render(`<div class="page rsaves"><div class="page-head"><div><div class="kicker">ROAD TO GLORY</div><h2>SAVES</h2></div><button class="btn ghost" id="back">Back to menu</button></div>
      ${off ? '<p class="rwarn">Your account can\'t be reached right now. Showing what this browser has; deleting and new careers are paused until the connection is back.</p>' : ''}
      <div class="svgrid">${L.filter((e) => e.slot !== 'auto' || e.occ).map((e) => this.card(e, { acts })).join('')}</div>
      <div class="row"><button class="btn ghost" id="imp">Import save file (.json)</button></div>
      <p class="hint">Each career keeps its own slot. Autosave only ever writes to the slot that career lives in. Saves are stored in your account (<b>${this.esc((ACCOUNT.user && ACCOUNT.user.email) || '')}</b>) and cached in this browser.</p>
      ${orph.length ? `<h3>PROGRESS SET ASIDE</h3><p class="dim">Saves that couldn't be written to their slot (another save was there, or newer progress came from another window). Nothing was overwritten.</p><div class="svgrid">${orph.map((o) => `<div class="svc"><div class="svc-n">SET ASIDE <span class="rtag hot">${this.esc((o.data._orphan || {}).why || '')}</span></div><div class="svc-name">${this.esc(o.data.player.first + ' ' + o.data.player.last)}</div><div class="svc-rows"><span>Position</span><b>${this.esc(o.data.player.pos)}</b><span>From slot</span><b>${this.esc((o.data._orphan || {}).slot || '—')}</b><span>Saved</span><b>${this.esc(this.when(o.data._savedAt))}</b></div><div class="row"><button class="btn sm" data-place="${this.esc(o.id)}">Put in an empty slot</button><button class="btn sm ghost" data-oexp="${this.esc(o.id)}">Export</button><button class="btn sm ghost" data-odrop="${this.esc(o.id)}">Discard</button></div></div>`).join('')}</div>` : ''}
      ${del.length ? `<h3>RECENTLY DELETED</h3><p class="dim">The last ${del.length} deleted save${del.length === 1 ? '' : 's'} can be put back into an empty slot.</p><div class="svgrid">${del.map((d) => `<div class="svc"><div class="svc-n">DELETED ${this.esc(this.when(d.deletedAt))}</div><div class="svc-name">${this.esc(d.meta ? d.meta.name : d.id)}</div><div class="row"><button class="btn sm ghost" data-undel="${this.esc(d.id)}">Restore to an empty slot</button></div></div>`).join('')}</div>` : ''}
      ${legacy.length ? `<h3>SAVES ON THIS COMPUTER (NOT IN YOUR ACCOUNT)</h3><p class="dim">From before accounts existed. They stay on this computer untouched; copying puts a copy into an empty account slot.</p><div class="svgrid">${legacy.map((s) => `<div class="svc"><div class="svc-n">DEVICE · ${s.slot === 'auto' ? 'AUTOSAVE' : 'SLOT ' + s.slot}</div><div class="svc-name">${this.esc(s.data._meta ? s.data._meta.name : s.data.player.first + ' ' + s.data.player.last)}</div><div class="svc-rows"><span>Position</span><b>${this.esc(s.data.player.pos)}</b><span>Saved</span><b>${this.esc(this.when(s.data._savedAt))}</b></div><div class="row"><button class="btn sm" data-copy="${s.slot}">Copy into account</button></div></div>`).join('')}</div>` : ''}
    </div>`);
    document.getElementById('back').onclick = () => opts.back ? opts.back() : CAREER.title();
    document.getElementById('imp').onclick = () => CAREER.importFlow();
    UI.app().onclick = async (ev) => {
      const b = ev.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset, e = L.find((x) => x.slot === (d.load || d.info || d.del));
      if (d.load) return CAREER.loadSlot(d.load);
      if (d.frgo) return CAREER.loadFranchise(d.frgo);
      if (d.info && e) return this.details(e);
      if (d.del && e) return this.confirmDelete(e, () => this.manager(opts));
      if (d.copy) { const s = legacy.find((x) => x.slot === d.copy); const r = s ? await SAVE.importLegacy([s]) : { n: 0 }; if (r.n) UI.toast('Copied into your account'); else this.full('career', { onFreed: () => this.manager(opts), onCancel: () => this.manager(opts), why: 'to copy this save into your account' }); if (r.n) this.manager(opts); return; }
      if (d.place || d.undel) {
        const a = await SAVE.allocate(); if (a.error) return UI.toast('Your account can\'t be reached — try again when you\'re online');
        if (a.full) return this.full('career', { onFreed: () => this.manager(opts), onCancel: () => this.manager(opts), why: 'to restore this save' });
        let src = null; if (d.place) src = (SAVE.orphans().find((o) => o.id === d.place) || {}).data; else { const x = del.find((q) => q.id === d.undel); src = x && SAVE.parse(x.data); }
        if (!src || SAVE.validate(src)) return UI.toast('That save can\'t be restored (damaged)');
        const C = SAVE.migrate(JSON.parse(JSON.stringify(src))); delete C._orphan; delete C._stale; const r = await SAVE.createIn(C, a.slot, { keepId: !d.place, fork: !!d.place });
        if (r.ok) { if (d.place) SAVE.lsDel(SAVE.orphanKey(ACCOUNT.uid(), d.place)); SAVE.active = null; UI.toast('Restored to slot ' + a.slot); } else UI.toast('Could not restore — nothing was changed');
        return this.manager(opts);
      }
      if (d.oexp) { const o = SAVE.orphans().find((x) => x.id === d.oexp); if (o) SAVE.exportFile(o.data); return; }
      if (d.odrop) return UI.modal(`<div class="rconfirm"><h3>DISCARD SET-ASIDE PROGRESS?</h3><p>This removes the set-aside copy of ${this.esc(SAVEUI.orphName(d.odrop))} from this browser. Your saves in slots are not affected.</p><div class="row"><button class="btn" data-m="ok">Discard</button><button class="btn ghost" data-m="close">Cancel</button></div></div>`, (m) => { if (m === 'ok') { UI.closeModal(); SAVE.lsDel(SAVE.orphanKey(ACCOUNT.uid(), d.odrop)); this.manager(opts); } });
    };
  },
  orphName(id) { const o = SAVE.orphans().find((x) => x.id === id); return o ? o.data.player.first + ' ' + o.data.player.last : 'this save'; },
  details(e) {
    const m = e.meta || {};
    UI.modal(`<div class="rconfirm"><h3>${this.esc(this.label(e)).toUpperCase()}</h3><div class="svc-rows wide">
      <span>Slot</span><b>${this.esc(e.slot)}</b><span>Mode</span><b>${e.kind === 'franchise' ? 'Franchise' : 'Road to Glory career'}</b><span>Player</span><b>${this.esc(m.name || '—')}</b><span>Position</span><b>${this.esc(m.pos || '—')}</b>
      <span>Team</span><b>${this.esc(m.team || m.school || '—')}</b><span>Stage</span><b>${this.esc(this.stage(m) || '—')}</b><span>Season</span><b>${this.esc(m.year || '—')}</b><span>Overall</span><b>${m.ovr != null ? m.ovr : '—'}</b>
      <span>Record</span><b>${this.esc(m.record || '—')}</b><span>Last saved</span><b>${this.esc(this.when(e.savedAt))}</b><span>Revision</span><b>${e.rev || 0}</b><span>Sync</span><b>${{ ok: 'In your account', pending: 'This browser is ahead — syncs on next save', 'local-only': 'Only in this browser', unknown: 'Account unreachable' }[e.sync] || '—'}</b>
      <span>Save ID</span><b class="mono">${this.esc(e.id || '—')}</b></div><div class="row"><button class="btn ghost" data-m="close">Close</button></div></div>`);
  },
  // ---------------------------------------------------------------- delete: explicit confirmation, identity re-checked
  confirmDelete(e, after) {
    const fr = e.kind === 'franchise', id = e.id, slot = e.slot, name = this.label(e);
    UI.modal(`<div class="rconfirm"><div class="kicker">DELETE SAVE · ${fr ? 'FRANCHISE ' + this.esc(String(slot).replace(/^F/, '')) : 'SLOT ' + this.esc(slot)}</div><h3>DELETE ${this.esc(name).toUpperCase()}?</h3>
      <div class="svc-rows wide"><span>Last saved</span><b>${this.esc(this.when(e.savedAt || e.at))}</b><span>Save ID</span><b class="mono">${this.esc(id || '—')}</b></div>
      <p>The save leaves this slot. A copy is kept under Recently deleted${fr ? ' in this browser' : ''} (the last 3 deletions).</p>
      <label class="rcheck"><input type="checkbox" id="delOk"> I want to delete ${this.esc(name)}</label>
      <div class="row"><button class="btn" data-m="ok" id="delGo" disabled>Delete</button><button class="btn ghost" data-m="close">Cancel</button></div></div>`, async (m) => {
      if (m !== 'ok') return; const cb = document.getElementById('delOk'); if (!cb || !cb.checked) return;
      document.getElementById('delGo').disabled = true; document.getElementById('delGo').textContent = 'Deleting…';
      const r = fr ? await FRSAVE.remove(slot, id) : await SAVE.remove(slot, id);
      UI.closeModal();
      const why = { changed: 'The slot changed since you opened this — nothing was deleted. Review the slot again.', offline: 'Your account can\'t be reached — nothing was deleted.', active: 'That save is in use right now.', 'backup-failed': 'Could not make the safety copy — nothing was deleted.', cloud: 'The account didn\'t confirm the deletion. Check the slot again.', 'not-verified': 'Deleted, but the slot could not be confirmed empty yet. Check again before reusing it.' };
      UI.toast(r.ok ? name + ' deleted' : why[r.why] || 'Nothing was deleted'); after(r);
    });
    const cb = document.getElementById('delOk'); if (cb) cb.onchange = () => { document.getElementById('delGo').disabled = !cb.checked; };
  },
  // ---------------------------------------------------------------- every slot full: the player decides
  // kind: 'career' | 'franchise'. o: { onFreed(slot), onCancel(), why }
  async full(kind, o) {
    const fr = kind === 'franchise', L = fr ? await FRSAVE.list() : await SAVE.list(), rows = fr ? L : L.filter((e) => SAVE.NEW_SLOTS.includes(e.slot));
    const free = rows.find((e) => !e.occ);
    const acts = (e) => (fr ? '' : `<button class="btn sm ghost" data-info="${e.slot}">Details</button>`) + `<button class="btn sm ghost" data-del="${e.slot}">Delete…</button>`;
    UI.app().onclick = null;
    UI.render(`<div class="page rsaves"><div class="page-head"><div><div class="kicker">${fr ? 'FRANCHISE' : 'NEW CAREER'}</div><h2>${free ? 'A SLOT IS FREE' : 'ALL SAVE SLOTS ARE OCCUPIED.'}</h2></div></div>
      ${free ? `<p class="rlead">Slot ${this.esc(String(free.slot).replace(/^F/, ''))} is empty now.</p>` : `<p class="rlead">Every ${fr ? 'franchise' : 'career'} slot holds a save. Free one ${this.esc(o.why || 'before starting another')} — nothing is ever overwritten automatically.</p>`}
      <div class="svgrid">${rows.map((e) => this.card(e, { acts, freeAct: '' })).join('')}</div>
      <div class="row">${free ? `<button class="btn gold big" id="useFree">${fr ? 'START THE FRANCHISE' : 'CREATE THE CAREER'} IN ${fr ? 'FRANCHISE ' + this.esc(String(free.slot).slice(1)) : 'SLOT ' + this.esc(free.slot)}</button>` : ''}<button class="btn ghost" id="review">Review saves</button><button class="btn ghost" id="cancel">Cancel</button><button class="btn ghost" id="menu">Return to menu</button></div></div>`);
    const $ = (id) => document.getElementById(id);
    $('cancel').onclick = () => (o.onCancel || (() => CAREER.title()))();
    $('menu').onclick = () => CAREER.title();
    $('review').onclick = () => fr ? FRUI.loadScreen() : this.manager({ back: () => this.full(kind, o) });
    if (free) $('useFree').onclick = () => o.onFreed(free.slot);
    UI.app().onclick = (ev) => { const b = ev.target.closest('button'); if (!b) return; const e = rows.find((x) => x.slot === (b.dataset.info || b.dataset.del)); if (!e) return; if (b.dataset.info) this.details(e); if (b.dataset.del) this.confirmDelete(e, () => this.full(kind, o)); };
  },
  // ---------------------------------------------------------------- a damaged save: never replaced, recovery offered
  recover(slot, info, back) {
    const bk = info.backups || [];
    UI.render(`<div class="page rsaves"><div class="page-head"><div><div class="kicker">SLOT ${this.esc(slot)}</div><h2>THIS SAVE CAN'T BE OPENED</h2></div><button class="btn ghost" id="back">Back</button></div>
      <p class="rlead">The stored data is damaged (${this.esc(info.why || 'unreadable')}). It has not been changed or replaced.</p>
      ${bk.length ? `<h3>EARLIER VERSIONS OF THIS SAVE</h3><div class="svgrid">${bk.map((x, i) => `<div class="svc"><div class="svc-n">${this.esc(x.src.toUpperCase())} COPY</div><div class="svc-name">${this.esc(x.data.player.first + ' ' + x.data.player.last)}</div><div class="svc-rows"><span>Saved</span><b>${this.esc(this.when(x.at))}</b><span>Revision</span><b>${x.rev || 0}</b><span>Record</span><b>${x.data.season ? x.data.season.w + '-' + x.data.season.l : '—'}</b></div><div class="row"><button class="btn sm gold" data-rest="${i}">Restore this version</button></div></div>`).join('')}</div>`
      : '<p class="rwarn">No earlier version is available. You can keep the damaged save in its slot (it won\'t be overwritten), import an exported .json backup, or delete it from Saves to free the slot.</p>'}
      <div class="row"><button class="btn ghost" id="imp">Import a .json backup</button><button class="btn ghost" id="mgr">Open Saves</button></div></div>`);
    document.getElementById('back').onclick = back || (() => CAREER.title());
    document.getElementById('mgr').onclick = () => this.manager();
    document.getElementById('imp').onclick = () => CAREER.importFlow();
    UI.app().onclick = async (ev) => { const b = ev.target.closest('[data-rest]'); if (!b) return; const r = await SAVE.restore(slot, bk[+b.dataset.rest]); if (r.ok && r.data) { UI.toast('Restored'); CAREER.load(r.data, slot); } else UI.toast(r.why === 'identity' ? 'The slot holds a different save now — nothing restored' : 'Could not restore right now — nothing was changed'); };
  },
};
