// minimal shared Firestore stand-in for rooms/{code} + subcollections, synced across tabs with BroadcastChannel
window.__mkDB = function () {
  const bc = new BroadcastChannel('fsstub'), store = {}, subs = [];
  const fire = (path) => subs.forEach((s) => s(path));
  bc.onmessage = (e) => { const { op, path, val } = e.data; if (op === 'set') store[path] = val; if (op === 'del') delete store[path]; fire(path); };
  const put = (path, val) => { store[path] = val; bc.postMessage({ op: 'set', path, val }); fire(path); };
  const doc = (path) => ({
    set: async (v) => put(path, JSON.parse(JSON.stringify(v))),
    update: async (v) => put(path, Object.assign({}, store[path], JSON.parse(JSON.stringify(v)))),
    get: async () => ({ exists: !!store[path], data: () => store[path] }),
    delete: async () => { delete store[path]; bc.postMessage({ op: 'del', path }); },
    onSnapshot: (cb) => { const f = (p) => { if (p === path) cb({ data: () => store[path] }); }; subs.push(f); return () => { subs.splice(subs.indexOf(f), 1); }; },
    collection: (name) => col(path + '/' + name),
  });
  const col = (path) => ({
    doc: (id) => doc(path + '/' + id),
    add: async (v) => { const id = Math.random().toString(36).slice(2); put(path + '/' + id, JSON.parse(JSON.stringify(v))); },
    onSnapshot: (cb) => { const seen = new Set(); const f = () => { const ch = []; for (const k in store) if (k.startsWith(path + '/') && !seen.has(k)) { seen.add(k); ch.push({ type: 'added', doc: { data: () => store[k] } }); } if (ch.length) cb({ docChanges: () => ch }); }; subs.push(f); setTimeout(f, 0); return () => subs.splice(subs.indexOf(f), 1); },
  });
  return { collection: (n) => col(n) };
};
