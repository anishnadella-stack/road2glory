// v36 save-integrity suite: identity, slot isolation, full slots, autosave targeting, ordering / races, backups and
// recovery, migration of pre-v36 saves, cross-mode isolation, local vs cloud, accounts. Runs the real save.js /
// fr_play.js / career.js code against an in-memory Firestore + Realtime Database (tests/lib/fakefire.js).
const ctx = require('../../lib/game').load({ seed: 3636, quiet: true });
const FF = require('../../lib/fakefire');
const { SAVE, FRSAVE, CAREER, PLAYERDB, ACCOUNT, SAVEUI, UI, FR } = ctx;
let pass = 0, fail = 0; const T = (ok, name) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); ok ? pass++ : fail++; };
ctx.setTimeout = (f, ms) => setTimeout(f, Math.min(ms || 0, 5)); ctx.clearTimeout = clearTimeout;
let html = '', modal = '', toast = ''; UI.render = (h) => { html = h; }; UI.modal = (h, cb) => { modal = h; UI._cb = cb; }; UI.closeModal = () => { modal = ''; }; UI.toast = (t) => { toast = t; };
const el = () => ({ onclick: null, onchange: null, disabled: false, textContent: '', checked: false, style: {}, classList: { add() {}, remove() {} } }); const els = {};
ctx.document.getElementById = (id) => (els[id] = els[id] || el());
let F = FF.make(); ctx.localStorage = FF.storage();
function account(uid, fresh) { if (fresh) { F = FF.make(); ctx.localStorage = FF.storage(); } ACCOUNT.user = { uid, email: uid + '@test' }; ACCOUNT.db = F.db; ACCOUNT.rtdb = F.rtdb; }
// "reload": the page's in-memory save state is gone; storage (cloud + browser) stays
function reload() { SAVE.Q = {}; SAVE.T = {}; SAVE._want = {}; SAVE._retry = null; SAVE.active = null; SAVE._bind = new WeakMap(); SAVE.layout = 'ab'; FRSAVE.Q = {}; FRSAVE.T = {}; FRSAVE.active = null; FRSAVE._bind = new WeakMap(); }
function career(name) { const o = PLAYERDB.all().find((x) => x.n === name); const C = PLAYERDB.start(o, { keep: true, arch: PLAYERDB.arch(o) }); C.story.queue = []; return C; }
function newCareer(n, first) { const pos = ['QB', 'HB', 'WR', 'CB', 'LB'][n % 5]; const C = CAREER.newCareer({ stars: 3, pos, arch: ctx.ARCHETYPES[pos][0].id, first: first || 'Player' + n, last: 'Test', num: 10 + n }); return C; }
const docsOf = (uid) => { const o = {}; for (const [k, v] of F.docs) if (k.startsWith('users/' + uid + '/')) o[k] = JSON.stringify(v); return o; };
const same = (a, b, skip) => Object.keys(a).filter((k) => !skip || !skip.test(k)).every((k) => a[k] === b[k]);
const stored = async (slot) => { reload(); return SAVE.read(slot); };
(async () => {
  CAREER.route = () => {}; CAREER.title = async () => { html = 'TITLE'; };   // screens after loading aren't under test here
  // ======================================================== A. slot isolation, identity, reload
  account('uA', true);
  const A = [], ids = new Set();
  for (let i = 0; i < 3; i++) { const a = await SAVE.allocate(); const C = newCareer(i); const r = await SAVE.createIn(C, a.slot); A.push(C); ids.add(C.saveId); T(r.ok && r.cloud && a.slot === String(i + 1), 'A: career ' + (i + 1) + ' created in the first empty slot (' + a.slot + ')'); }
  T(ids.size === 3, 'A: three careers, three different save ids');
  const before = docsOf('uA'); A[1].player.sp += 77; A[1].life.energy = 42; const r2 = await SAVE.save(A[1]);
  const after = docsOf('uA'); const changed = Object.keys(after).filter((k) => after[k] !== before[k]);
  T(r2.ok && changed.every((k) => /saves\/2(~[ab])?$/.test(k)) && changed.length >= 2, 'A: saving career 2 writes only slot 2 (' + changed.map((k) => k.split('/').pop()).join(',') + ')');
  reload(); const L = await SAVE.list();
  T(['1', '2', '3'].every((s) => L.find((e) => e.slot === s).occ) && !L.find((e) => e.slot === '4').occ, 'A: after a reload all three careers are listed, slot 4 empty');
  for (let i = 0; i < 3; i++) { const d = await SAVE.read(String(i + 1)); T(d && d.saveId === A[i].saveId && d.player.first === 'Player' + i && d.slot === String(i + 1), 'A: slot ' + (i + 1) + ' loads its own career (id kept)'); }
  T((await SAVE.read('2')).player.sp === A[1].player.sp && (await SAVE.read('1')).player.sp === A[0].player.sp, 'A: the modified career changed, the others did not');
  { reload(); const d = await SAVE.read('3'); CAREER.load(d, '3'); const id0 = d.saveId; d.player.sp += 5; const r = await SAVE.save(d); const back = await stored('3'); T(r.ok && back.saveId === id0 && back.player.sp === d.player.sp, 'A: a loaded career keeps its id and autosaves into its own slot after reload'); }
  { reload(); const d = await SAVE.read('1'); CAREER.load(d, '1'); d.level = 'college'; d.col = { abbr: 'MIZ', year: 1, seasons: 0, depth: 'Backup', history: [], awards: [], career: {}, cash: 500 }; const r = await SAVE.save(d); const back = await stored('1'); T(r.ok && back.level === 'college' && back.saveId === A[0].saveId, 'A: progressing to another stage keeps the same identity and slot'); }
  // ======================================================== B. full slots
  account('uB', true);
  const B = []; for (let i = 0; i < 5; i++) { const a = await SAVE.allocate(); const C = newCareer(i, 'Full' + i); await SAVE.createIn(C, a.slot); B.push(C); }
  let a = await SAVE.allocate(); T(a.full && !a.slot, 'B: with five careers, no slot is handed out');
  const snap0 = docsOf('uB'); html = '';
  await CAREER.newGate(() => { throw new Error('should not create'); });
  T(/ALL SAVE SLOTS ARE OCCUPIED\./.test(html) && /Review saves/.test(html) && /Cancel/.test(html) && /Return to menu/.test(html) && /Delete…/.test(html) && !/overwrite/i.test(html.replace(/nothing is ever overwritten automatically/, '')), 'B: new career → "All save slots are occupied." with review / delete / cancel / menu, no overwrite option');
  T(same(snap0, docsOf('uB')) && Object.keys(snap0).length === Object.keys(docsOf('uB')).length, 'B: the prompt changed nothing');
  // a stale delete (the slot changed since the confirmation opened) and the active save are refused
  let rm = await SAVE.remove('3', B[1].saveId); T(!rm.ok && rm.why === 'changed' && same(snap0, docsOf('uB')), 'B: delete with the wrong identity is refused, nothing removed');
  SAVE.active = B[2]; rm = await SAVE.remove('3', B[2].saveId); T(!rm.ok && rm.why === 'active', 'B: the save in use cannot be deleted'); SAVE.active = null;
  // delete via the confirmation dialog: needs the checkbox
  const L3 = (await SAVE.list()).find((e) => e.slot === '3'); SAVEUI.confirmDelete(L3, () => {}); await UI._cb('ok'); T((await SAVE.list()).find((e) => e.slot === '3').occ, 'B: confirming without ticking the box deletes nothing');
  SAVEUI.confirmDelete(L3, () => {}); els.delOk.checked = true; await UI._cb('ok');
  const L4 = await SAVE.list(); T(!L4.find((e) => e.slot === '3').occ && L4.filter((e) => e.occ).length === 4, 'B: explicit confirmation deletes only slot 3');
  const snap1 = docsOf('uB'); T(Object.keys(snap0).filter((k) => !/saves\/(3|3~[ab]|del~.*)$/.test(k)).every((k) => snap0[k] === snap1[k]), 'B: every other save is byte-for-byte unchanged');
  T(!!F.docs.get('users/uB/saves/del~' + B[2].saveId) && (await SAVE.deleted()).length === 1, 'B: the deleted save is kept under Recently deleted');
  a = await SAVE.allocate(); const N = newCareer(9, 'Newbie'); const rn = await SAVE.createIn(N, a.slot); T(a.slot === '3' && rn.ok && (await stored('3')).player.first === 'Newbie', 'B: the next new career goes into the freed slot 3');
  { const X = newCareer(8, 'Late'); const r = await SAVE.createIn(X, '2'); T(!r.ok && r.why === 'occupied' && (await stored('2')).player.first === 'Full1', 'B: creating into an occupied slot (another device took it) is refused, slot untouched'); }
  // retention: 3 deleted saves max
  for (const s of ['1', '2', '4', '5']) { const e = (await SAVE.list()).find((x) => x.slot === s); await SAVE.remove(s, e.id); }
  T((await SAVE.deleted()).length === 3, 'B: recently deleted keeps only the newest 3');
  // ======================================================== C. autosave
  account('uC', true);
  const c1 = newCareer(1, 'Auto1'), c2 = newCareer(2, 'Auto2'); await SAVE.createIn(c1, (await SAVE.allocate()).slot); await SAVE.createIn(c2, (await SAVE.allocate()).slot);
  const U0 = FR.newUniverse({ mode: 'college' }); FR.U = U0; await FRSAVE.createIn(U0, 'F1'); const rt0 = JSON.stringify([...F.rt]);
  const d0 = docsOf('uC'); SAVE.active = c1; c1.player.sp += 3; SAVE.autosave(c1); await new Promise((r) => setTimeout(r, 40)); await SAVE.flush();
  const d1 = docsOf('uC'), ch = Object.keys(d1).filter((k) => d1[k] !== d0[k]);
  T(ch.length >= 2 && ch.every((k) => /saves\/1(~[ab])?$/.test(k)), 'C: autosave updates only the active career\'s slot');
  T(JSON.stringify([...F.rt]) === rt0, 'C: autosave never touches the franchise save');
  T((await SAVE.list()).filter((e) => e.occ).length === 2, 'C: no duplicate copies created');
  { const x = await stored('1'); CAREER.load(x, '1'); x.player.sp += 1; SAVE.autosave(x); await new Promise((r) => setTimeout(r, 40)); await SAVE.flush(); const y = await stored('1'); T(y.player.sp === x.player.sp && y._rev === x._rev, 'C: autosave works after reloading the save (rev ' + y._rev + ')'); }
  // another window: two live copies of the same save → the older one can't overwrite the newer
  { reload(); const w1 = await SAVE.read('2'); SAVE.bind(w1, '2'); const w2 = await SAVE.read('2'); SAVE.bind(w2, '2');
    w1.player.sp = 500; const ra = await SAVE.save(w1); w2.player.sp = 1; const rb = await SAVE.save(w2); const y = await stored('2');
    T(ra.ok && !rb.ok && rb.why === 'stale' && y.player.sp === 500, 'C: an older window\'s save cannot overwrite newer progress (stale rejected)');
    T(SAVE.orphans().some((o) => o.data.player.sp === 1), 'C: the rejected progress is set aside, not dropped'); }
  // unbound / mismatched identity: refuse, never fall back
  { const s0 = docsOf('uC'); const stray = newCareer(5, 'Stray'); stray.saveId = 'cX'; stray.slot = '1'; const r = await SAVE.save(stray); T(!r.ok && r.why === 'identity' && same(s0, docsOf('uC')), 'C: a career whose identity can\'t be verified is not written anywhere');
    const x = await stored('1'); SAVE.bind(x, '1'); x.slot = '2'; const r2 = await SAVE.save(x); T(!r2.ok && r2.why === 'identity' && same(s0, docsOf('uC')), 'C: a career pointed at another slot is refused'); }
  // ======================================================== D. ordering and races
  account('uD', true);
  const R = newCareer(3, 'Race'); await SAVE.createIn(R, (await SAVE.allocate()).slot);
  F.fault.delay = (p, op) => op === 'set' ? 15 + Math.floor(Math.random() * 25) : 2;
  R.player.sp = 10; const p1 = SAVE.save(R); R.player.sp = 20; const p2 = SAVE.save(R); R.player.sp = 30; const p3 = SAVE.save(R); await Promise.all([p1, p2, p3]);
  F.fault.delay = 0; let y = await stored('1'); T(y.player.sp === 30, 'D: three saves fired together → the newest state wins (sp ' + y.player.sp + ', rev ' + y._rev + ')');
  { const Q = await stored('1'); CAREER.load(Q, '1'); F.fault.delay = 20; Q.season.gi = 4; const pa = SAVE.save(Q); Q.season.gi = 5; const pf = SAVE.flush(); await Promise.all([pa, pf]); F.fault.delay = 0; const z = await stored('1'); T(z.season.gi === 5, 'D: save while changing weeks + save on exit → the later week is stored'); }
  { const o1 = newCareer(6, 'Other'); await SAVE.createIn(o1, (await SAVE.allocate()).slot); const Q = await stored('1'); SAVE.bind(Q, '1');
    F.fault.delay = (p) => /saves\/1/.test(p) ? 30 : 1; Q.player.sp = 444; const pq = SAVE.save(Q); const O = await SAVE.read('2'); SAVE.bind(O, '2'); O.player.sp = 555; const po = SAVE.save(O); await Promise.all([pq, po]); F.fault.delay = 0;
    T((await stored('1')).player.sp === 444 && (await stored('2')).player.sp === 555, 'D: saving one career while loading another never mixes them'); }
  { const Q = await stored('1'); SAVE.bind(Q, '1'); const good = Q.player.sp; F.fault.failSet = /saves\/1~/; Q.player.sp = good + 9; const r = await SAVE.save(Q); F.fault.failSet = null;
    const z = await stored('1'); T(r.ok && r.cloud === false && z.player.sp === good + 9 && z._needsSync, 'D: failed cloud write → kept in this browser, marked for sync (status: ' + SAVE.st.state + ')');
    const cloudOnly = JSON.parse(F.docs.get('users/uD/saves/1~' + F.docs.get('users/uD/saves/1').cur).data); T(cloudOnly.player.sp === good, 'D: the account still holds the last good version (not a partial one)');
    SAVE.bind(z, '1'); const r2 = await SAVE.save(z); T(r2.ok && r2.cloud && JSON.parse(F.docs.get('users/uD/saves/1~' + F.docs.get('users/uD/saves/1').cur).data).player.sp === good + 9, 'D: the next save syncs it to the account'); }
  { const Q = await stored('1'); SAVE.bind(Q, '1'); F.fault.offline = true; Q.player.sp = 1234; const r = await SAVE.save(Q); F.fault.offline = false; T(r.ok && !r.cloud && SAVE.st.state === 'local', 'D: offline → "saved on this device · cloud sync pending", never "Saved"'); await SAVE.save(Q); }
  { // out-of-order completion between two windows on different careers
    const X = await stored('1'), Y = await stored('2'); SAVE.bind(X, '1'); SAVE.bind(Y, '2'); F.fault.delay = () => Math.floor(Math.random() * 20);
    const ps = []; for (let i = 0; i < 6; i++) { X.player.sp = 1000 + i; Y.player.sp = 2000 + i; ps.push(SAVE.save(X), SAVE.save(Y)); } await Promise.all(ps); F.fault.delay = 0;
    T((await stored('1')).player.sp === 1005 && (await stored('2')).player.sp === 2005, 'D: random completion order across 12 saves → both careers end on their newest state'); }
  // ======================================================== E. recovery
  account('uE', true);
  const E1 = newCareer(1, 'Rec'); await SAVE.createIn(E1, '1'); E1.player.sp = 11; await SAVE.save(E1); E1.player.sp = 12; await SAVE.save(E1);
  { const h = F.docs.get('users/uE/saves/1'); F.docs.set('users/uE/saves/1~' + h.cur, { data: '{"player":{"first":', id: E1.saveId, rev: h.rev }); ctx.localStorage.removeItem('rtg_acct_uE_1'); ctx.localStorage.removeItem('rtg_acct_uE_1~prev');
    reload(); const d = await SAVE.read('1'); T(d && d._corrupt && d.backups.length >= 1 && d.backups[0].data.player.sp === 11, 'E: a corrupted save is reported with its earlier version, not replaced');
    T(F.docs.get('users/uE/saves/1~' + h.cur).data === '{"player":{"first":', 'E: the damaged data is left as it was');
    const r = await SAVE.restore('1', d.backups[0]); const z = await stored('1'); T(r.ok && z.player.sp === 11 && z.saveId === E1.saveId, 'E: restoring the backup brings back the earlier version under the same identity'); }
  { const h = F.docs.get('users/uE/saves/1'); for (const s of ['a', 'b']) F.docs.set('users/uE/saves/1~' + s, { data: 'garbage', id: E1.saveId, rev: 1 }); ctx.localStorage.clear(); reload();
    const d = await SAVE.read('1'); T(d && d._corrupt && !d.backups.length, 'E: when no backup is usable the save is reported damaged (no blank career)');
    const L = await SAVE.list(); T(L.find((e) => e.slot === '1').occ && (await SAVE.allocate()).slot !== '1', 'E: a damaged save still occupies its slot (never handed to a new career)'); }
  { // interrupted save: the data side was written but the header flip never happened
    account('uE2', true); const C = newCareer(2, 'Half'); await SAVE.createIn(C, '1'); C.player.sp = 70; await SAVE.save(C); F.fault.failSet = /^tx$/; C.player.sp = 71; F.fault.delay = 0;
    const dbtx = F.db.runTransaction; F.db.runTransaction = async () => { throw Object.assign(new Error('network'), { code: 'unavailable' }); }; ctx.localStorage.setItem('x', 'y');
    await SAVE.save(C); F.db.runTransaction = dbtx; F.fault.failSet = null; ctx.localStorage.clear(); reload(); const z = await SAVE.read('1');
    T(z && z.player.sp === 70, 'E: interrupted write (header not flipped) → the previous version is what loads'); }
  { // pre-v36 (v2 era) save files: missing optional fields, no id → migrated, valid, stable id
    const fx = require('fs').readFileSync(require('path').join(__dirname, '../../fixtures/career_v2_college.json'), 'utf8'), old = JSON.parse(fx);
    account('uE3', true); F.docs.set('users/uE3/saves/2', { data: fx, savedAt: old._savedAt || '2026-01-01', meta: { name: 'x' }, v: 2 });
    reload(); const d1 = await SAVE.read('2'), d2 = await SAVE.read('2');
    T(d1 && !d1._corrupt && !SAVE.validate(d1) && d1.saveId && d1.saveId === d2.saveId && /^L2-/.test(d1.saveId), 'E: an older save loads, validates and gets a stable derived id (' + (d1 && d1.saveId) + ')');
    T(d1.player.first === old.player.first && JSON.stringify(d1.player.ratings) === JSON.stringify(old.player.ratings) && JSON.stringify(d1.stats) === JSON.stringify(old.stats), 'E: player identity, ratings and stats preserved by migration');
    CAREER.load(d1, '2'); d1.player.sp += 1; const r = await SAVE.save(d1); const h = F.docs.get('users/uE3/saves/2');
    T(r.ok && h.layout === 'ab' && h.id === d1.saveId && F.docs.get('users/uE3/saves/2~b').data === fx, 'E: first save converts it to the new layout and keeps the original as the backup');
    const L = await SAVE.list(); T(L.find((e) => e.slot === '2').id === d1.saveId && !L.find((e) => e.slot === '1').occ, 'E: migration created no new career');
    // two older saves with the same player in two slots get different ids
    F.docs.set('users/uE3/saves/4', { data: fx, savedAt: 'x', meta: {}, v: 2 }); reload(); const d4 = await SAVE.read('4'); T(d4.saveId !== d1.saveId, 'E: the same older save copied into two slots gets two identities'); }
  { const bad = { player: { first: 'A' } }; T(!!SAVE.validate(bad) && !SAVE.validate(newCareer(1)), 'E: validation catches a save missing required fields'); account('uE4', true); F.docs.set('users/uE4/saves/3', { id: 'cZ', rev: 2, layout: 'ab', cur: 'a', meta: 'garbage', kind: 'career' }); reload(); let ok = true; try { await SAVE.list(); await SAVEUI.manager(); } catch (e) { ok = false; } T(ok && (await SAVE.list()).find((e) => e.slot === '3').occ, 'E: invalid metadata doesn\'t break the slot screen and the slot stays occupied'); }
  // ======================================================== F. cross-mode, local vs cloud, accounts
  account('uF', true);
  { const C = newCareer(1, 'Mode'); await SAVE.createIn(C, '1'); const Uc = FR.newUniverse({ mode: 'college' }); FR.U = Uc; const r1 = await FRSAVE.createIn(Uc, (await FRSAVE.allocate()).slot); const Un = FR.newUniverse({ mode: 'nfl' }); FR.U = Un; const r2 = await FRSAVE.createIn(Un, (await FRSAVE.allocate()).slot);
    T(r1.ok && r2.ok && Uc.saveId && Un.saveId && Uc.saveId !== Un.saveId, 'F: a College Dynasty (F1) and an NFL Franchise (F2) get separate identities');
    const fr0 = JSON.stringify(F.rt.get('fr/uF/F1')); Un.year += 1; await FRSAVE.save(Un); T(JSON.stringify(F.rt.get('fr/uF/F1')) === fr0, 'F: saving the NFL franchise leaves the dynasty untouched');
    const c0 = docsOf('uF'); FR.U = Uc; Uc.week = 9; await FRSAVE.save(Uc); T(same(c0, docsOf('uF')), 'F: a franchise save never touches career slots');
    const rt1 = JSON.stringify([...F.rt]); C.player.sp += 2; await SAVE.save(C); T(JSON.stringify([...F.rt]) === rt1, 'F: a career save never touches franchise saves');
    const fl = await FRSAVE.list(); T(fl.filter((e) => e.occ).length === 2 && (await SAVE.list()).filter((e) => e.occ).length === 1, 'F: career and franchise slot lists stay separate');
    reload(); const back = await FRSAVE.read('F1'); T(back && back.saveId === Uc.saveId && back.week === 9, 'F: a franchise reloads with its own identity and progress');
    { reload(); const w1 = await FRSAVE.read('F1'); FRSAVE.bind(w1, 'F1'); const w2 = await FRSAVE.read('F1'); FRSAVE.bind(w2, 'F1'); w1.week = 12; const a1 = await FRSAVE.save(w1); w2.week = 1; const a2 = await FRSAVE.save(w2); reload(); T(a1.ok && !a2.ok && (await FRSAVE.read('F1')).week === 12, 'F: an older franchise window can\'t overwrite newer progress'); }
    { const fl = (await FRSAVE.list()).find((e) => e.slot === 'F2'); let rm = await FRSAVE.remove('F2', 'fWrong'); T(!rm.ok && rm.why === 'changed' && (await FRSAVE.read('F2')), 'F: franchise delete with the wrong identity is refused'); }
    // a franchise's leftover autosave can't land in another franchise after switching
    FR.U = Un; FRSAVE.bind(Un, 'F2'); FRSAVE.autosave(); const Unew = FR.newUniverse({ mode: 'college' }); FR.U = Unew; await new Promise((r) => setTimeout(r, 30)); await FRSAVE.flush();
    const f1 = await FRSAVE.read('F1'); reload(); T(f1.saveId === Uc.saveId && (await FRSAVE.read('F2')).saveId === Un.saveId, 'F: a pending franchise autosave writes its own universe to its own slot, even after a new one starts'); }
  { // franchise slots full → the player decides; deleting one frees exactly that one
    account('uFF', true); const Us = []; for (let i = 0; i < 5; i++) { const U_ = FR.newUniverse({ mode: i % 2 ? 'nfl' : 'college' }); FR.U = U_; const a5 = await FRSAVE.allocate(); await FRSAVE.createIn(U_, a5.slot); Us.push(U_); }
    FRSAVE.active = null; const af = await FRSAVE.allocate(); T(af.full, 'F: five franchises → no franchise slot handed out');
    html = ''; await SAVEUI.full('franchise', { onFreed: () => {} }); T(/ALL SAVE SLOTS ARE OCCUPIED\./.test(html), 'F: franchise full-slot prompt shown');
    const rt0 = new Map(F.rt); const e3 = (await FRSAVE.list()).find((x) => x.slot === 'F3'); SAVEUI.confirmDelete(e3, () => {}); els.delOk.checked = true; await UI._cb('ok');
    const L = await FRSAVE.list(); T(!L.find((x) => x.slot === 'F3').occ && L.filter((x) => x.occ).length === 4 && ['F1', 'F2', 'F4', 'F5'].every((sl) => JSON.stringify(F.rt.get('fr/uFF/' + sl)) === JSON.stringify(rt0.get('fr/uFF/' + sl))), 'F: deleting franchise 3 removes only franchise 3');
    T((await FRSAVE.allocate()).slot === 'F3', 'F: the next franchise goes into the freed slot'); }
  { // pre-v15 franchise stub in a career slot: occupied for careers, protected from career writes
    account('uF2', true); F.docs.set('users/uF2/saves/3', { data: JSON.stringify({ kind: 'franchise', slot: '3', _meta: { name: 'Old Dynasty' } }), savedAt: 'x', meta: { name: 'Old Dynasty' }, v: 3 });
    for (let i = 0; i < 2; i++) await SAVE.createIn(newCareer(i), (await SAVE.allocate()).slot);
    const a2 = await SAVE.allocate(); T(a2.slot === '4', 'F: an older franchise in career slot 3 is skipped when a new career looks for a slot');
    const c = newCareer(7); c.saveId = 'cHijack'; SAVE.bind(c, '3'); const r = await SAVE.save(c); T(!r.ok && JSON.parse(F.docs.get('users/uF2/saves/3').data).kind === 'franchise', 'F: a career can\'t be written over the franchise in slot 3'); }
  { // local vs cloud
    account('uF3', true); const C = newCareer(1, 'Sync'); await SAVE.createIn(C, '1'); C.player.sp = 50; await SAVE.save(C);
    F.fault.offline = true; C.player.sp = 60; await SAVE.save(C); F.fault.offline = false; reload(); let d = await SAVE.read('1'); T(d.player.sp === 60 && d._needsSync, 'F: browser ahead of the account (offline play) → the newer browser copy loads, marked for sync');
    CAREER.load(d, '1'); await SAVE.flush(); await new Promise((r) => setTimeout(r, 30)); await SAVE.flush(); const h = F.docs.get('users/uF3/saves/1'); T(JSON.parse(F.docs.get('users/uF3/saves/1~' + h.cur).data).player.sp === 60, 'F: …and is pushed to the account after loading');
    // account newer than this browser (played on another computer)
    const other = await stored('1'); SAVE.bind(other, '1'); other.player.sp = 99; ctx.localStorage.setItem('keep', '1'); const cache = ctx.localStorage.getItem('rtg_acct_uF3_1'); await SAVE.save(other); ctx.localStorage.setItem('rtg_acct_uF3_1', cache);
    reload(); d = await SAVE.read('1'); T(d.player.sp === 99, 'F: account newer than this browser → the account copy loads (stale browser copy not used)');
    // diverged: this browser has unsynced progress AND the account moved on elsewhere → account copy loads, browser copy set aside
    { const x = await stored('1'); SAVE.bind(x, '1'); F.fault.offline = true; x.player.sp = 123; await SAVE.save(x); F.fault.offline = false;
      const y2 = JSON.parse(ctx.localStorage.getItem('rtg_acct_uF3_1')); const elsewhere = await stored('1'); ctx.localStorage.setItem('rtg_acct_uF3_1', JSON.stringify(y2));
      const acc = JSON.parse(F.docs.get('users/uF3/saves/1~' + F.docs.get('users/uF3/saves/1').cur).data); acc.player.sp = 321; acc._rev = (acc._rev || 0) + 1; acc._synced = undefined;
      const h0 = F.docs.get('users/uF3/saves/1'); const side = h0.cur === 'a' ? 'b' : 'a'; F.docs.set('users/uF3/saves/1~' + side, { data: JSON.stringify(acc), id: h0.id, rev: acc._rev }); F.docs.set('users/uF3/saves/1', Object.assign({}, h0, { cur: side, rev: acc._rev }));
      ctx.localStorage.setItem('rtg_acct_uF3_1', JSON.stringify(Object.assign(y2, { _rev: acc._rev + 1 })));
      reload(); const d2 = await SAVE.read('1'); T(d2.player.sp === 321 && SAVE.orphans().some((o) => o.data.player.sp === 123), 'F: both the browser and the account moved on → the account copy loads, this browser\'s progress is set aside for the player'); }
    // browser cache holding a different save than the account's slot → set aside, not lost, not loaded
    const foreign = newCareer(4, 'Foreign'); foreign.saveId = 'cForeign'; foreign._rev = 3; ctx.localStorage.setItem('rtg_acct_uF3_1', JSON.stringify(foreign)); reload(); d = await SAVE.read('1');
    T(d.saveId === C.saveId && SAVE.orphans().some((o) => o.id === 'cForeign'), 'F: a different save cached in this browser for the same slot is set aside, the account\'s save loads'); }
  { // accounts: a pending write for account A is never written into account B
    account('uG1', true); const C = newCareer(1, 'AcctA'); await SAVE.createIn(C, '1'); C.player.sp = 7; SAVE.autosave(C);
    ACCOUNT.user = { uid: 'uG2' }; await new Promise((r) => setTimeout(r, 30)); await SAVE.flush();
    T(![...F.docs.keys()].some((k) => k.startsWith('users/uG2/')) && ![...ctx.localStorage._m.keys()].some((k) => k.includes('uG2')), 'F: after switching accounts, account A\'s pending autosave is not written into account B');
    ACCOUNT.user = { uid: 'uG1' }; const L = await SAVE.list(); ACCOUNT.user = { uid: 'uG2' }; const L2 = await SAVE.list(); T(L.filter((e) => e.occ).length === 1 && L2.filter((e) => e.occ).length === 0, 'F: each account sees only its own saves'); }
  { // legacy device saves: copied only into empty slots, each its own identity, never as "slot 1"
    account('uH', true); for (let i = 0; i < 4; i++) await SAVE.createIn(newCareer(i), (await SAVE.allocate()).slot);
    const dev = [{ slot: 'auto', data: newCareer(5, 'DevAuto') }, { slot: '1', data: newCareer(6, 'Dev1') }]; const s0 = docsOf('uH'); const r = await SAVE.importLegacy(dev);
    const s1 = docsOf('uH'); T(r.n === 1 && r.left.length === 1 && Object.keys(s0).every((k) => s0[k] === s1[k]) && (await stored('5')).player.first === 'DevAuto', 'F: copying device saves fills only the empty slot 5, leaves the rest for later, overwrites nothing'); }
  { // single-document layout fallback (rules that only allow the slot doc)
    account('uI', true); const set0 = F.db.collection; const C = newCareer(1, 'Single'); SAVE.layout = 'ab';
    const orig = F.db.collection; F.db.collection = (n) => { const c = orig(n); const wrap = (cc) => ({ doc: (id) => { const d = cc.doc(id); const dd = Object.assign({}, d); dd.collection = (m) => wrap(d.collection(m)); if (/~/.test(id)) dd.set = async () => { throw Object.assign(new Error('pd'), { code: 'permission-denied' }); }; return dd; }, get: cc.get }); return wrap(c); };
    const r = await SAVE.createIn(C, '1'); C.player.sp = 31; const r2 = await SAVE.save(C); F.db.collection = orig; reload(); const d = await SAVE.read('1');
    T(r.ok && r2.ok && d.player.sp === 31 && F.docs.get('users/uI/saves/1').data, 'F: when rules allow only the slot document, saves still work (data kept in it)'); SAVE.layout = 'ab'; }
  console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('FAIL crashed: ' + (e && e.stack)); process.exit(1); });
