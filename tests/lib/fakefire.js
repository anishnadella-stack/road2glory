// In-memory Firestore (compat API subset) + Realtime Database + localStorage for the save-integrity tests.
// Faults: fault.offline (every call rejects), fault.failSet = RegExp (matching writes reject), fault.delay = ms or
// fn(path, op) => ms (per-operation latency, so completions can arrive out of order), fault.calls (log).
// Transactions are optimistic like the real ones: reads record versions, commit re-checks them and re-runs on change.
function make() {
  const fault = { offline: false, failSet: null, delay: 0, calls: [] };
  const docs = new Map(), ver = new Map();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const err = (code) => { const e = new Error(code); e.code = code; return e; };
  async function gate(path, op) {
    fault.calls.push(op + ' ' + path);
    const d = typeof fault.delay === 'function' ? fault.delay(path, op) : fault.delay; if (d) await sleep(d); else await Promise.resolve();
    if (fault.offline) throw err('unavailable');
    if (op !== 'get' && fault.failSet && fault.failSet.test(path)) throw err('unavailable');
  }
  const clone = (v) => v == null ? v : JSON.parse(JSON.stringify(v));
  const put = (p, v) => { docs.set(p, clone(v)); ver.set(p, (ver.get(p) || 0) + 1); };
  const del = (p) => { docs.delete(p); ver.set(p, (ver.get(p) || 0) + 1); };
  const snap = (p) => ({ exists: docs.has(p), data: () => clone(docs.get(p)), id: p.split('/').pop() });
  function doc(path) {
    return { path, collection: (n) => col(path + '/' + n),
      async get() { await gate(path, 'get'); return snap(path); },
      async set(v) { await gate(path, 'set'); put(path, v); },
      async delete() { await gate(path, 'delete'); del(path); } };
  }
  function col(path) { return { doc: (id) => doc(path + '/' + id), async get() { await gate(path, 'list'); const out = []; for (const k of docs.keys()) if (k.startsWith(path + '/') && k.slice(path.length + 1).indexOf('/') < 0) out.push(snap(k)); return { forEach: (f) => out.forEach(f), docs: out }; } }; }
  const db = {
    collection: (n) => col(n),
    async runTransaction(fn) {
      for (let i = 0; i < 5; i++) {
        await gate('tx', 'tx'); const seen = new Map(), w = [];
        const tx = { get: async (r) => { await gate(r.path, 'get'); seen.set(r.path, ver.get(r.path) || 0); return snap(r.path); }, set: (r, v) => { w.push([r.path, v]); }, delete: (r) => { w.push([r.path, null]); } };
        const out = await fn(tx);
        if ([...seen].some(([p, v]) => (ver.get(p) || 0) !== v)) continue;   // someone wrote in between: run again
        await gate('tx', 'commit');
        for (const [p, v] of w) v === null ? del(p) : put(p, v);
        return out;
      }
      throw err('aborted');
    },
  };
  // ---------------- Realtime Database
  const rt = new Map();
  const rget = (p) => { if (rt.has(p)) return clone(rt.get(p)); const pre = p + '/', o = {}; let any = false; for (const [k, v] of rt) if (k.startsWith(pre)) { const rest = k.slice(pre.length).split('/'); let x = o; for (let i = 0; i < rest.length - 1; i++) x = x[rest[i]] = x[rest[i]] || {}; x[rest[rest.length - 1]] = clone(v); any = true; } return any ? o : null; };
  const rset = (p, v) => { for (const k of [...rt.keys()]) if (k === p || k.startsWith(p + '/')) rt.delete(k); if (v != null) rt.set(p, clone(v)); };
  const rtdb = { ref: (p) => ({ path: p,
    async once() { await gate('rt:' + p, 'get'); const v = rget(p); return { val: () => v, exists: () => v != null }; },
    async set(v) { await gate('rt:' + p, 'set'); rset(p, v); },
    async remove() { await gate('rt:' + p, 'delete'); rset(p, null); },
    async transaction(fn) {   // like the SDK: first call may see the locally cached value (null), then the server value
      await gate('rt:' + p, 'tx'); let first = fn(null); const cur = rget(p);
      if (first === undefined && cur == null) return { committed: false, snapshot: { val: () => cur } };
      const v = cur == null ? first : fn(clone(cur));
      if (v === undefined) return { committed: false, snapshot: { val: () => cur } };
      rset(p, v); return { committed: true, snapshot: { val: () => clone(v) } };
    } }) };
  return { db, rtdb, fault, docs, rt };
}
// a localStorage with key()/length, optional quota (characters)
function storage(quota) {
  const m = new Map(); const size = () => { let n = 0; for (const [k, v] of m) n += k.length + v.length; return n; };
  return { get length() { return m.size; }, key: (i) => [...m.keys()][i] || null, getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem(k, v) { v = String(v); if (quota && size() - (m.has(k) ? k.length + m.get(k).length : 0) + k.length + v.length > quota.n) { const e = new Error('QuotaExceededError'); e.name = 'QuotaExceededError'; throw e; } m.set(k, v); },
    removeItem: (k) => { m.delete(k); }, clear: () => m.clear(), _m: m };
}
module.exports = { make, storage };
