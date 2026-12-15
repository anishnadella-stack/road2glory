'use strict';
// =====================================================================
//  DEFART — defensive playsheet diagrams and assignment text.
//  Diagrams are drawn from the engine's real alignment and assignments (createPlay with the call, front and
//  adjustments), so what the card shows is what the players will do: zone landmarks, man lines, blitz paths.
// =====================================================================
const DEFART = {
  _c: {},
  sample: null,   // offense used for previews: (call, form, adj) -> setup; defaults to a 3x1 gun look
  setupFor(call, form, adj, mk) {
    if (mk) return mk(call, form, adj);
    const play = PLAYS.find((p) => p.id === 'curl') || PLAYS[0];
    return { kind: 'scrimmage', los: 40, hashY: 0, play, defCall: call, defForm: form, adj, user: { pos: 'QB', R: aiRatings(75, 'QB'), num: 1, w: 210, stamina: 1, last: 'Q' }, userSlot: 'NONE',
      offR: 75, defR: 75, offCol: ['#888', '#fff'], defCol: ['#00a', '#fff'], userSide: 'O', firstDownX: 50, wind: { x: 0, y: 0 }, diff: { ai: 0, user: 0, pd: 1 }, level: 'college', noPen: true, practice: false };
  },
  build(call, form, adj, mk) {
    const key = call + '|' + form + '|' + JSON.stringify(adj || {}) + (mk ? '|mk' : '');
    if (this._c[key]) return this._c[key];
    let S; try { const sv = Math.random; let s = 7; Math.random = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; try { S = createPlay(this.setupFor(call, form, adj, mk)); } finally { Math.random = sv; } } catch (e) { return null; }
    return (this._c[key] = S);
  },
  // label for a defender in this front ("NB", "DIME", "OLB" ...)
  label(S, p) {
    const id = S.dform && S.dform.ident && S.dform.ident[p.slot];
    if (id === 'NB') return 'NICKEL'; if (id === 'DIME') return 'DIME'; if (id === 'DOLLAR') return 'DOLLAR'; if (id === 'LB4') return p.role === 'LB' && S.dformId === '34' ? 'OLB' : 'LB'; if (id === 'DL5') return 'DL';
    return { DE1: 'DE', DE2: 'DE', DT1: S.dformId === '34' || S.dformId === 'PREV' ? 'NT' : 'DT', DT2: 'DT', LB1: S.dformId === '34' ? 'OLB' : 'WLB', LB2: 'MLB', LB3: 'SLB', CB1: 'CB', CB2: 'CB', S1: 'SS', S2: 'FS' }[p.slot] || p.role;
  },
  // what the player has to do, in words
  assignText(S, p) {
    const A = p.assign || {}, O = (s) => S_get(S, s, 'O');
    if (A.type === 'rush') {
      const gap = Math.abs(p.y - S.by) < 1.6 ? 'A GAP' : Math.abs(p.y - S.by) < 3.2 ? 'B GAP' : Math.abs(p.y - S.by) < 5.5 ? 'C GAP' : 'EDGE';
      return (A.delay ? 'DELAYED RUSH · read, then ' : 'RUSH · ') + gap + (['LB', 'S', 'CB'].includes(p.role) ? ' (blitz)' : '');
    }
    if (A.type === 'man') { const r = O(A.tgt); return 'MAN · ' + (r ? '#' + (r.num != null && r.num !== '' ? r.num : '?') + ' ' + ({ X: 'X receiver', Z: 'Z receiver', SL: 'slot', TE: 'tight end', RB: 'running back' }[A.tgt] || A.tgt) : A.tgt) + (S.adjApplied && S.adjApplied.lev === 'out' ? ' · outside leverage' : ' · inside leverage'); }
    if (A.type === 'spy') return 'SPY · mirror the QB, take him if he runs';
    if (A.type === 'zone') {
      const y = A.y - S.by * 0.4, side = y < -4 ? 'LEFT' : y > 4 ? 'RIGHT' : 'MIDDLE', d = A.x - S.los;
      const nm = A.deep ? (d >= 26 ? 'DEEP PREVENT' : 'DEEP ' + (Math.abs(y) > 13 ? 'OUTSIDE ' : '') + side) : Math.abs(y) > 13 ? 'FLAT ' + side : Math.abs(y) > 5 ? 'CURL ' + side : 'HOOK / MIDDLE';
      return 'ZONE · ' + nm + ' (' + Math.round(d) + ' yds)' + (A.match ? ' · match: carry a vertical' : '');
    }
    return '';
  },
  svg(call, form, slot, adj, mk) {
    const S = this.build(call, form, adj, mk); if (!S) return '';
    const L = S.los, by = S.by, X = (y) => U.clamp(60 + (y - by) * 2.05, 3, 117), Y = (x) => U.clamp(48 - (x - L) * (x >= L ? 1.55 : 1.0), 3, 61);
    let o = `<defs><marker id="dah" markerWidth="4" markerHeight="4" refX="2" refY="2" orient="auto"><path d="M0 0 L4 2 L0 4z" fill="#ff4d6d"/></marker></defs><line x1="2" y1="48" x2="118" y2="48" stroke="#3c82ff" stroke-width="0.8"/>`;
    const qb = S_get(S, 'QB', 'O');
    // zones first (under everything)
    for (const p of S.P) { if (p.team !== 'D' || !p.assign || p.assign.type !== 'zone') continue; const A = p.assign;
      const cx = X(A.y), cyy = Y(A.x), deep = A.deep, col = deep ? '#3b82f6' : '#facc15';
      o += `<ellipse cx="${cx.toFixed(1)}" cy="${cyy.toFixed(1)}" rx="${deep ? 13 : 9}" ry="${deep ? 5.5 : 4}" fill="${col}" fill-opacity="${p.slot === slot ? 0.45 : 0.22}" stroke="${A.match ? '#c084fc' : col}" stroke-opacity=".8" stroke-width="${A.match ? 1 : 0.6}" ${A.match ? 'stroke-dasharray="2 1.5"' : ''}/>`;
      o += `<line x1="${X(p.y).toFixed(1)}" y1="${Y(p.x).toFixed(1)}" x2="${cx.toFixed(1)}" y2="${cyy.toFixed(1)}" stroke="${col}" stroke-width="0.7" stroke-opacity=".8"/>`; }
    // offense (grey) — the look the preview is drawn against
    for (const q of S.P) if (q.team === 'O') o += q.role === 'OL' ? `<rect x="${(X(q.y) - 1.6).toFixed(1)}" y="${(Y(q.x) - 1.6).toFixed(1)}" width="3.2" height="3.2" fill="#6b7385"/>` : `<circle cx="${X(q.y).toFixed(1)}" cy="${Y(q.x).toFixed(1)}" r="1.8" fill="#8a93a6"/>`;
    // man lines, blitz paths, spy
    for (const p of S.P) { if (p.team !== 'D' || !p.assign) continue; const A = p.assign, px = X(p.y), py = Y(p.x);
      if (A.type === 'man') { const r = S_get(S, A.tgt, 'O'); if (r) o += `<line x1="${px.toFixed(1)}" y1="${py.toFixed(1)}" x2="${X(r.y).toFixed(1)}" y2="${Y(r.x).toFixed(1)}" stroke="#f87171" stroke-width="${p.slot === slot ? 1.4 : 0.9}" stroke-dasharray="2.2 1.6"/>`; }
      else if (A.type === 'rush' && qb) { const tx = X(U.lerp(p.y, qb.y, 0.45)), ty = Y(L - 2.2); o += `<path d="M${px.toFixed(1)} ${py.toFixed(1)} L${tx.toFixed(1)} ${ty.toFixed(1)}" stroke="#ff4d6d" stroke-opacity=".85" stroke-width="${p.slot === slot ? 1.4 : 0.8}" ${A.delay ? 'stroke-dasharray="1.2 1.4"' : ''} fill="none" marker-end="url(#dah)"/>`; }
      else if (A.type === 'spy' && qb) o += `<line x1="${px.toFixed(1)}" y1="${py.toFixed(1)}" x2="${X(qb.y).toFixed(1)}" y2="${Y(qb.x).toFixed(1)}" stroke="#fb923c" stroke-width="1" stroke-dasharray="1 1.5"/><circle cx="${X(qb.y).toFixed(1)}" cy="${Y(qb.x).toFixed(1)}" r="3.4" fill="none" stroke="#fb923c" stroke-width=".8"/>`; }
    // defenders on top; your player gets the gold ring
    for (const p of S.P) { if (p.team !== 'D') continue; const px = X(p.y), py = Y(p.x), me = p.slot === slot, c = me ? '#ffd23f' : '#e8ecf4';
      o += `<path d="M${(px - 1.8).toFixed(1)} ${(py - 1.8).toFixed(1)} L${(px + 1.8).toFixed(1)} ${(py + 1.8).toFixed(1)} M${(px + 1.8).toFixed(1)} ${(py - 1.8).toFixed(1)} L${(px - 1.8).toFixed(1)} ${(py + 1.8).toFixed(1)}" stroke="${c}" stroke-width="${me ? 1.6 : 1.1}"/>`;
      if (me) o += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="3.8" fill="none" stroke="#ffd23f" stroke-width="1"/>`; }
    return o;
  },
  // one playsheet card
  card(d, form, slot, adj, mk, extra) {
    const S = this.build(d.id, form, adj, mk), me = S && S_get(S, slot, 'D');
    return `<button class="pcard art dcard" data-def="${d.id}"><svg class="rsvg dsvg" viewBox="0 0 120 64">${this.svg(d.id, form, slot, adj, mk)}</svg><b class="pname">${d.name}</b><span>${d.rush} RUSH · ${U.esc(d.d)}</span>${me ? `<em class="dassign">${U.esc(this.label(S, me))}: ${U.esc(this.assignText(S, me))}</em>` : ''}${extra || ''}</button>`;
  },
  // formation strip, category tabs and the adjustment chips (state lives in the caller: {form, cat, adj})
  controls(st, slotTabs) {
    const f = Object.entries(DEF_FORMS).map(([k, v]) => `<button class="${st.form === k ? 'on' : ''}" data-dform="${k}" title="${v.pers}">${v.short}</button>`).join('');
    const c = DEF_CATS.map(([k, n]) => `<button class="${st.cat === k ? 'on' : ''}" data-dcat="${k}">${n}</button>`).join('');
    const a = Object.entries(DEF_ADJ).map(([k, opts]) => `<div class="adj-g">${opts.map(([v, n]) => `<button class="${((st.adj || {})[k] || opts[0][0]) === v ? 'on' : ''}" data-adj="${k}:${v}">${n}</button>`).join('')}</div>`).join('');
    return `<div class="ps-tabs dform-row"><span>FRONT</span>${f}</div>${slotTabs || ''}<div class="ps-tabs dcat-row">${c}</div><div class="adj-row">${a}</div>`;
  },
  // apply a click on the controls; returns true when the state changed
  click(st, b) {
    if (b.dataset.dform) { st.form = b.dataset.dform; return true; }
    if (b.dataset.dcat) { st.cat = b.dataset.dcat; return true; }
    if (b.dataset.adj) { const [k, v] = b.dataset.adj.split(':'); st.adj = Object.assign({}, st.adj || {}, { [k]: v }); return true; }
    return false;
  },
};
