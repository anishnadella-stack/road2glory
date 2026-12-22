// shared Realtime Database stand-in (tree in memory, synced across tabs via BroadcastChannel)
window.__mkRTDB = function () {
  const bc = new BroadcastChannel('rtdbstub'), tree = {}, subs = [];
  const parts = (p) => p.split('/').filter(Boolean);
  const get = (p) => { let n = tree; for (const k of parts(p)) { if (n == null || typeof n !== 'object') return null; n = n[k]; } return n === undefined ? null : JSON.parse(JSON.stringify(n)); };
  const put = (p, v, remote) => {
    const ks = parts(p); let n = tree; for (let i = 0; i < ks.length - 1; i++) { if (typeof n[ks[i]] !== 'object' || n[ks[i]] == null) n[ks[i]] = {}; n = n[ks[i]]; }
    const last = ks[ks.length - 1]; if (v === null) delete n[last]; else n[last] = JSON.parse(JSON.stringify(v));
    if (!remote) bc.postMessage({ p, v }); setTimeout(() => subs.slice().forEach((s) => s(p)), 0);
  };
  bc.onmessage = (e) => put(e.data.p, e.data.v, true);
  let ctr = 0;
  const ref = (p) => ({
    child: (c) => ref(p + '/' + c), key: parts(p).pop(),
    set: async (v) => put(p, v === undefined ? null : v), remove: async () => put(p, null),
    update: async (o) => { for (const k in o) put(p + '/' + k, o[k]); },
    push: async (v) => { const k = Date.now().toString(36) + (ctr++).toString(36).padStart(4, '0') + Math.random().toString(36).slice(2, 5); put(p + '/' + k, v); return ref(p + '/' + k); },
    once: async () => ({ val: () => get(p) }),
    onDisconnect: () => ({ remove() { } }),
    on(ev, fn) {
      if (ev === 'value') { let last; const f = (q) => { if (!(q === p || q.startsWith(p + '/') || p.startsWith(q + '/'))) return; const v = JSON.stringify(get(p)); if (v === last) return; last = v; fn({ val: () => get(p) }); }; f._fn = fn; subs.push(f); setTimeout(() => { last = undefined; f(p); }, 0); }
      else { const seen = new Set(); const f = (q) => { if (!(q === p || q.startsWith(p + '/') || p.startsWith(q + '/'))) return; const o = get(p) || {}; for (const k of Object.keys(o).sort()) if (!seen.has(k)) { seen.add(k); fn({ key: k, val: () => o[k], ref: ref(p + '/' + k) }); } }; f._fn = fn; subs.push(f); setTimeout(() => f(p), 0); }
    },
    off(ev, fn) { const i = subs.findIndex((s) => s._fn === fn); if (i >= 0) subs.splice(i, 1); },
  });
  return { ref };
};
