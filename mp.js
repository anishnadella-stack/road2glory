'use strict';
// =====================================================================
//  1v1 HEAD-TO-HEAD (Madden-style online versus)
//  - Each player picks a college or NFL team (ranked by a weighted team rating).
//  - Offense: you call the play and control the QB; whoever gets the ball (catch, handoff) becomes you.
//  - Defense: you call the coverage, pick the defender you control, and can switch (Tab).
//  - You kick your own kickoffs, field goals, PATs and punts; 4th-down, 2-pt, onside and timeout calls are yours.
//  - Injuries, penalties, clock rules, halftime, overtime.
//  Networking: the host runs the simulation; the guest sends inputs and receives frames.
//    Online = WebRTC data channels (signalled through Firestore). Same computer = two tabs (BroadcastChannel).
// =====================================================================

// 1v1 team ratings (game ratings, not official). OVR = 45% offense + 45% defense + 10% special teams.
const MP_NFL = { // [overall, offense lean]
  PHI: [90, 0], SEA: [89, -2], BUF: [89, 3], BAL: [89, 3], KC: [88, 0], DET: [88, 3], LAR: [88, 2], DEN: [87, -3], NE: [86, 2], GB: [86, 0],
  HOU: [85, -4], LAC: [85, -1], SF: [85, 1], TB: [84, 3], MIN: [84, -2], CHI: [84, 1], JAX: [84, 1], WAS: [83, 2], PIT: [82, -3], CIN: [82, 6],
  IND: [82, 1], DAL: [81, 4], ATL: [80, 2], CAR: [80, 0], NYG: [79, -2], ARI: [78, 1], MIA: [78, 2], CLE: [76, -6], LV: [76, 1], NYJ: [75, -3],
  NO: [75, -1], TEN: [75, 0],
};
const MPT = {
  hash(s) { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 1000; return h; },
  list(level) {
    if (level === 'mixed') { // college and NFL teams in one list; keys carry the league so HOU/MIA/CIN stay distinct
      const L = [...this.list('nfl').map((t) => Object.assign({}, t, { lg: 'nfl', key: 'N:' + t.abbr })), ...this.list('college').map((t) => Object.assign({}, t, { lg: 'college', key: 'C:' + t.abbr }))];
      L.sort((a, b) => b.ovr - a.ovr || b.off - a.off); L.forEach((t, i) => { t.rank = i + 1; }); return L;
    }
    let L;
    if (level === 'nfl') L = NFL_TEAMS.map((t) => { if (typeof NFLDB !== 'undefined' && NFLDB.ok()) { const R = NFLDB.team(t.abbr); return { abbr: t.abbr, name: t.city, mascot: t.name, c1: t.c1, c2: t.c2, off: R.off, def: R.def, st: R.st }; } const [o, lean] = MP_NFL[t.abbr] || [80, 0]; return { abbr: t.abbr, name: t.city, mascot: t.name, c1: t.c1, c2: t.c2, off: o + lean, def: o - lean, st: o - 2 + (this.hash(t.abbr) % 5) }; });
    else L = COLLEGES.filter((c) => c.conf !== 'FCS').map((c) => { const o = Math.round(63 + c.p * 4.3), lean = (this.hash(c.abbr) % 7) - 3; return { abbr: c.abbr, name: c.name, mascot: c.mascot, c1: c.c1, c2: c.c2, off: o + lean, def: o - lean, st: o - 3 + (this.hash(c.abbr + 'k') % 6) }; });
    L.forEach((t) => { t.ovr = Math.round(0.45 * t.off + 0.45 * t.def + 0.1 * t.st); t.lg = level; t.key = t.abbr; });
    L.sort((a, b) => b.ovr - a.ovr || b.off - a.off); L.forEach((t, i) => { t.rank = i + 1; });
    return L;
  },
  get(level, key) { return this.list(level).find((t) => t.key === key) || this.list(level).find((t) => t.abbr === key); },
  // mixed games: how college teams stack up against pros
  balance(T, bal, hcap) {
    const t = Object.assign({}, T); if (bal === 'standard' && t.lg === 'college') { t.off -= 7; t.def -= 7; t.st -= 5; }
    if (bal === 'custom' && hcap) { t.off += hcap; t.def += hcap; t.st += Math.round(hcap / 2); }
    t.ovr = Math.round(0.45 * t.off + 0.45 * t.def + 0.1 * t.st); return t;
  },
};

// ---------------- transports ----------------
const MPNET = {
  ICE: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun2.l.google.com:19302'] }],
  code() { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += A[U.randi(0, A.length - 1)]; return s; },
  // same computer, two browser tabs
  local(code, role, h) {
    const bc = new BroadcastChannel('rtg1v1-' + code), T = { kind: 'local', role };
    T.send = (o) => bc.postMessage({ f: role, o });
    T.bin = (a) => bc.postMessage({ f: role, b: a });
    T.close = () => { try { T.send({ t: 'bye' }); bc.close(); } catch (e) { } };
    bc.onmessage = (e) => { const m = e.data; if (!m || m.f === role) return; if (m.b) h.onBin(m.b); else h.onMsg(m.o); };
    setTimeout(() => h.onOpen && h.onOpen(), 0);
    return T;
  },
  // Online play. Signalling + fallback relay run on Firebase Realtime Database (mp/{code}), which works on
  // any network that can load the site (school/office Wi-Fi included). We first try a direct WebRTC link for
  // the lowest lag; if it isn't up in ~6s (blocked UDP, strict NAT), both sides switch to the relay automatically.
  async online(code, role, h) {
    if (!ACCOUNT.uid()) throw new Error('Sign in first — both players need a (free) account to play online.');
    if (!ACCOUNT.rtdb) return this.onlineFS(code, role, h);
    const root = ACCOUNT.rtdb.ref('mp/' + code), say = (t) => h.onStatus && h.onStatus(t), me = role === 'host' ? 'h' : 'g', them = role === 'host' ? 'g' : 'h';
    const T = { kind: 'online', role, unsub: [], opened: false, relay: false, q: [], seq: 0 };
    const off = (ref, ev, fn) => { ref.on(ev, fn, (e) => say('⚠ ' + (e && e.message || e))); T.unsub.push(() => ref.off(ev, fn)); };
    const opened = () => { if (T.opened) return; T.opened = true; clearTimeout(T.timer); say(T.relay ? 'Connected (relay)' : 'Connected (direct)'); h.onOpen && h.onOpen(); };
    // ---------- relay transport ----------
    let lastF = 0, meta = null;
    const useRelay = () => {
      if (T.relay) return; T.relay = true; try { T.pc && T.pc.close(); } catch (e) { }
      root.child('relay').set(true).catch(() => { });
      T.send = (o) => { if (o.t === 'meta') { meta = o; return; } root.child(me + 'm').push(JSON.stringify(o)).catch(() => { }); };
      T.bin = (a) => { const now = performance.now(); if (now - lastF < 55) return; lastF = now; root.child('f').set({ n: T.seq++, b: Array.from(a, (v) => Math.round(v * 100) / 100), m: meta ? JSON.stringify(meta) : null }).catch(() => { }); meta = null; };
      const inbox = root.child(them + 'm');
      off(inbox, 'child_added', (snap) => { try { h.onMsg(JSON.parse(snap.val())); } catch (e) { } snap.ref.remove().catch(() => { }); });
      if (role === 'guest') { let lastN = -1; off(root.child('f'), 'value', (snap) => { const v = snap.val(); if (!v || v.n <= lastN) return; lastN = v.n; if (v.m) h.onMsg(JSON.parse(v.m)); h.onBin(Float32Array.from(v.b)); }); }
      setTimeout(opened, 200);
    };
    T.close = () => { try { T.send({ t: 'bye' }); } catch (e) { } clearTimeout(T.timer); T.unsub.forEach((f) => f()); try { T.pc && T.pc.close(); } catch (e) { } if (role === 'host') setTimeout(() => root.remove().catch(() => { }), 400); };
    T.send = () => { }; T.bin = () => { };
    // ---------- try direct WebRTC ----------
    let pc = null;
    if (typeof RTCPeerConnection !== 'undefined') {
      pc = T.pc = new RTCPeerConnection({ iceServers: this.ICE.concat(window.MP_TURN || []) });
      const ready = () => T.rel && T.rel.readyState === 'open' && T.fast && T.fast.readyState === 'open';
      const wire = (ch) => {
        ch.binaryType = 'arraybuffer';
        ch.onmessage = (e) => { if (T.relay) return; if (typeof e.data === 'string') h.onMsg(JSON.parse(e.data)); else h.onBin(new Float32Array(e.data)); };
        ch.onopen = () => { if (ready() && !T.relay) { T.send = (o) => { if (T.rel.readyState === 'open') T.rel.send(JSON.stringify(o)); }; T.bin = (a) => { if (T.fast.readyState === 'open' && T.fast.bufferedAmount < 96000) T.fast.send(a); }; opened(); } };
        ch.onclose = () => { if (!T.relay && T.opened) { useRelay(); h.onClose && h.onClose('switching'); } };   // v34: keep the game alive over the relay
        if (ch.readyState === 'open') ch.onopen();
      };
      pc.onicecandidate = (e) => { if (e.candidate) root.child(me + 'c').push(JSON.stringify(e.candidate.toJSON())).catch(() => { }); };
      const addC = (c) => pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => { });
      off(root.child(them + 'c'), 'child_added', (snap) => { const c = JSON.parse(snap.val()); if (pc.remoteDescription) addC(c); else T.q.push(c); });
      T.flush = () => { T.q.forEach(addC); T.q = []; };
      pc.onconnectionstatechange = () => { if (!T.relay && ['failed'].includes(pc.connectionState) && !T.opened) useRelay(); };
      if (role === 'host') { T.rel = pc.createDataChannel('rel', { ordered: true }); T.fast = pc.createDataChannel('fast', { ordered: false, maxRetransmits: 0 }); wire(T.rel); wire(T.fast); }
      else pc.ondatachannel = (e) => { if (e.channel.label === 'rel') T.rel = e.channel; else T.fast = e.channel; wire(e.channel); };
    }
    // either side flips the room to relay → both follow
    off(root.child('relay'), 'value', (snap) => { if (snap.val() === true && !T.relay) useRelay(); });
    T.toRelay = useRelay;
    const armTimer = () => { clearTimeout(T.timer); T.timer = setTimeout(() => { if (!T.opened) { say('Direct link blocked on this network — using relay…'); useRelay(); } }, pc ? 6000 : 10); };
    if (role === 'host') {
      const offer = pc ? await pc.createOffer() : null; if (pc) await pc.setLocalDescription(offer);
      await root.set({ host: ACCOUNT.uid(), created: firebase.database.ServerValue.TIMESTAMP, offer: offer ? { type: offer.type, sdp: offer.sdp } : null });
      root.onDisconnect().remove();
      off(root.child('guest'), 'value', (snap) => { if (!snap.val() || T.seen) return; T.seen = true; say('Opponent found — connecting…'); armTimer(); });
      off(root.child('answer'), 'value', (snap) => { const a = snap.val(); if (!a || !pc || pc.currentRemoteDescription) return; pc.setRemoteDescription(new RTCSessionDescription(a)).then(T.flush).catch(() => { }); });
    } else {
      const v = (await root.once('value')).val();
      if (!v || !v.host) throw new Error('No game with code ' + code + '. Check the code — the host must stay on the waiting screen.');
      if (v.guest && v.guest !== ACCOUNT.uid()) throw new Error('That game already has two players. Ask the host for a new code.');
      let ans = null;
      if (pc && v.offer) { await pc.setRemoteDescription(new RTCSessionDescription(v.offer)); T.flush(); ans = await pc.createAnswer(); await pc.setLocalDescription(ans); }
      await root.update({ guest: ACCOUNT.uid(), answer: ans ? { type: ans.type, sdp: ans.sdp } : null, joined: firebase.database.ServerValue.TIMESTAMP });
      say('Joined — connecting…'); armTimer();
    }
    return T;
  },
  // legacy path (only if the Realtime Database script didn't load): Firestore signalling
  async onlineFS(code, role, h) {
    const db = ACCOUNT.db, ref = db.collection('rooms').doc(code), say = (t) => h.onStatus && h.onStatus(t);
    const pc = new RTCPeerConnection({ iceServers: this.ICE }), T = { kind: 'online', role, pc, unsub: [], q: [], opened: false };
    const wire = (ch) => { ch.binaryType = 'arraybuffer'; ch.onmessage = (e) => { if (typeof e.data === 'string') h.onMsg(JSON.parse(e.data)); else h.onBin(new Float32Array(e.data)); }; ch.onopen = () => { if (!T.opened && T.rel && T.rel.readyState === 'open' && T.fast && T.fast.readyState === 'open') { T.opened = true; say('Connected'); h.onOpen && h.onOpen(); } }; if (ch.readyState === 'open') ch.onopen(); };
    T.send = (o) => { if (T.rel && T.rel.readyState === 'open') T.rel.send(JSON.stringify(o)); };
    T.bin = (a) => { if (T.fast && T.fast.readyState === 'open') T.fast.send(a); };
    T.close = () => { T.unsub.forEach((f) => f()); try { pc.close(); } catch (e) { } if (role === 'host') ref.delete().catch(() => { }); };
    const mine = ref.collection(role === 'host' ? 'hc' : 'gc'), theirs = ref.collection(role === 'host' ? 'gc' : 'hc'), addC = (c) => pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => { });
    pc.onicecandidate = (e) => { if (e.candidate) mine.add(e.candidate.toJSON()).catch(() => { }); };
    T.unsub.push(theirs.onSnapshot((sn) => sn.docChanges().forEach((c) => { if (c.type === 'added') { const d = c.doc.data(); if (pc.remoteDescription) addC(d); else T.q.push(d); } })));
    if (role === 'host') {
      T.rel = pc.createDataChannel('rel', { ordered: true }); T.fast = pc.createDataChannel('fast', { ordered: false, maxRetransmits: 0 }); wire(T.rel); wire(T.fast);
      const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
      await ref.set({ host: ACCOUNT.uid(), created: Date.now(), offer: { type: offer.type, sdp: offer.sdp } });
      T.unsub.push(ref.onSnapshot((d) => { const v = d.data(); if (v && v.answer && !pc.currentRemoteDescription) pc.setRemoteDescription(new RTCSessionDescription(v.answer)).then(() => { T.q.forEach(addC); T.q = []; }); }));
    } else {
      pc.ondatachannel = (e) => { if (e.channel.label === 'rel') T.rel = e.channel; else T.fast = e.channel; wire(e.channel); };
      const d = await ref.get(); if (!d.exists) throw new Error('No game with code ' + code + '.');
      await pc.setRemoteDescription(new RTCSessionDescription(d.data().offer)); T.q.forEach(addC); T.q = [];
      const ans = await pc.createAnswer(); await pc.setLocalDescription(ans);
      await ref.update({ answer: { type: ans.type, sdp: ans.sdp }, guest: ACCOUNT.uid() });
    }
    return T;
  },
};

// guest keyboard state, replayed on the host
class VInput {
  constructor() { this.down = {}; this.pr = {}; this.rl = {}; }
  d(c) { return !!this.down[c]; } p(c) { return !!this.pr[c]; } r(c) { return !!this.rl[c]; }
  feed(m) { if (m.d) { this.down = {}; for (const c of m.d) this.down[c] = true; } for (const c of m.p || []) this.pr[c] = true; for (const c of m.r || []) this.rl[c] = true; }
  flush() { this.pr = {}; this.rl = {}; }
}

const MP = {
  T: null, role: null, side: null, G: null, S: null, vin: null, raf: 0, picks: {}, level: 'college', qlen: 300,
  // ------------------------------------------------------------------ lobby
  menu(o) {
    const quick = !!(o && o.quick);   // v38: Quick Play opens the same lobby with "play the CPU" first
    const cpuBtn = `<button class="t-btn ${quick ? 'hot' : ''}" id="mpCpu"><i>🤖</i><span>PLAY VS CPU<small>1 v CPU · same rules, no opponent needed</small></span></button>`;
    UI.render(`<div class="title-screen live mp-lobby">
      <div class="t-logo"><div class="t-kicker">${quick ? 'ONE GAME · PICK YOUR TEAM' : 'HEAD TO HEAD'}</div><h1>${quick ? 'QUICK<br>PLAY' : '1V1'}</h1></div>
      <div class="t-menu">
        <div class="mp-seg" id="mpLevel"><button data-l="college" class="on">COLLEGE</button><button data-l="nfl">NFL</button><button data-l="mixed">COLLEGE + NFL</button></div>
        <div class="mp-seg" id="mpBal" style="display:none"><button data-b="standard" class="on" title="Pros keep their edge">STANDARD RATINGS</button><button data-b="balanced" title="Same rating scale for both leagues">COMPETITIVE BALANCE</button><button data-b="custom" title="Set a handicap for each side in the lobby">CUSTOM</button></div>
        <div class="mp-seg" id="mpLen"><button data-q="180">3 MIN</button><button data-q="300" class="on">5 MIN</button><button data-q="480">8 MIN</button></div>
        ${quick ? cpuBtn : ''}
        <button class="t-btn ${quick ? '' : 'hot'}" id="mpHost"><i>▶</i><span>HOST ONLINE<small>Get a code for your friend</small></span></button>
        <div class="mp-join"><input id="mpCode" maxlength="5" placeholder="CODE" autocomplete="off"><button class="t-btn" id="mpJoin"><i>⇢</i><span>JOIN</span></button></div>
        ${quick ? '' : cpuBtn}
        <button class="t-btn" id="mpBack"><i>←</i><span>BACK</span></button>
        <div class="mp-msg" id="mpMsg"></div>
      </div></div>`);
    if (typeof ATTRACT !== 'undefined') ATTRACT.start();
    const $ = (id) => document.getElementById(id), msg = (t) => { $('mpMsg').innerHTML = t; };
    $('mpLevel').onclick = (e) => { const b = e.target.closest('[data-l]'); if (!b) return; this.level = b.dataset.l; $('mpLevel').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); $('mpBal').style.display = this.level === 'mixed' ? '' : 'none'; };
    this.bal = this.bal || 'standard'; this.hcap = { A: 0, B: 0 };
    $('mpBal').onclick = (e) => { const b = e.target.closest('[data-b]'); if (!b) return; this.bal = b.dataset.b; $('mpBal').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); };
    $('mpLen').onclick = (e) => { const b = e.target.closest('[data-q]'); if (!b) return; this.qlen = +b.dataset.q; $('mpLen').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); };
    $('mpBack').onclick = () => CAREER.title();
    $('mpCpu').onclick = () => this.startCpu();
    $('mpHost').onclick = async () => {
      const code = MPNET.code(); msg(`Starting… `);
      try { await this.connect(code, 'host', true); msg(`CODE <b class="mp-code">${code}</b><br><small>Waiting for your opponent…</small>`); }
      catch (e) { msg('⚠ ' + U.esc(e.message || String(e))); }
    };
    $('mpJoin').onclick = async () => {
      const code = ($('mpCode').value || '').trim().toUpperCase(); if (code.length !== 5) return msg('Enter the 5-letter code.');
      msg('Connecting…'); try { await this.connect(code, 'guest', true); } catch (e) { msg('⚠ ' + U.esc(e.message || String(e))); }
    };
    if ($('mpLocal')) $('mpLocal').onclick = () => {
      const code = new URLSearchParams(location.search).get('mp') || MPNET.code();
      const url = location.origin + location.pathname + '?mp=' + code;
      msg(`Open this in a second tab:<br><a href="${url}" target="_blank">${U.esc(url)}</a><br><small>Waiting…</small>`);
      this.connect(code, 'host', false);
    };
  },
  // second tab opened with ?mp=CODE joins the local game automatically
  autoJoin() { const code = new URLSearchParams(location.search).get('mp'); if (!code) return false; this.connect(code.toUpperCase(), 'guest', false); return true; },
  // 1 v CPU: the host plays against a computer coach. No network: a null transport, and side B's calls, kicks,
  // returns and penalty decisions are made by CPUC (below); B's men on the field are all AI.
  startCpu() {
    this.cpu = 'B'; this.role = 'host'; this.code = 'CPU'; this.vin = new VInput(); this.picks = {}; this.ended = false; this.welcomed = true;
    this.T = { kind: 'cpu', send() { }, bin() { }, close() { } };
    this.teamPick();
  },
  async connect(code, role, online) {
    this.cpu = null; this.role = role; this.code = code; this.vin = new VInput(); this.picks = {}; this.link = {}; this.netPaused = false;
    const h = {
      onMsg: (m) => this.onMsg(m), onBin: (b) => this.onBin(b),
      onOpen: () => { if (role === 'guest') this.helloLoop(); },
      onClose: (why) => { if (this.T && !this.ended) this.netNote(why); },   // v34: the monitor decides (pause, recover or give up)
      onStatus: (t) => { const el = document.getElementById('mpStatus') || document.getElementById('mpMsg'); if (el) { let st = document.getElementById('mpStatus'); if (!st) { st = document.createElement('div'); st.id = 'mpStatus'; st.className = 'mp-status'; el.appendChild(st); } st.textContent = t; } if (/relay/i.test(t)) UI.toast(t); },
    };
    this.T = online ? await MPNET.online(code, role, h) : MPNET.local(code, role, h);
    this.startBeat();
  },
  // ------------------------------------------------------------------ v34 connection reliability (MPLINK)
  startBeat() {
    clearInterval(this._beat); this.mon = MPLINK.monitor(performance.now());
    this._beat = setInterval(() => this.beat(), MPLINK.PING_MS);
  },
  beat(now) {
    if (!this.T || this.ended || this.cpu) return; now = now || performance.now();
    this.T.send(MPLINK.ping(this.mon, now));
    if (!this.welcomed && this.role === 'guest') return;   // not paired yet: nothing to monitor
    if (this.role === 'host' && !this.paired) return;
    const r = MPLINK.tick(this.mon, now); this.netShow(r);
    if (r.changed) this.netChange(r);
  },
  netNote(why) { if (this.mon) this.mon.heard = Math.min(this.mon.heard, performance.now() - MPLINK.INTERRUPT_MS + 1500); },   // a closed link: expect silence
  netChange(r) {
    const st = r.state, was = r.prev;
    if (st === 'interrupted') { if (this.role === 'host') this.netPaused = true; this.log && this.G && this.log('⚠ connection interrupted · paused'); }
    if (st === 'lost') { this.netLost(); return; }
    if ((st === 'ok' || st === 'lag') && (was === 'interrupted')) {
      if (this.role === 'host' && this.inGame) { this.resync(); clearTimeout(this._resume); this._resume = setTimeout(() => { this.netPaused = false; this.netShow({ state: 'ok' }); }, 1500); }
      if (this.role === 'guest' && this.inGame && this.T) this.T.send({ t: 'resyncReq' });   // in case only our side went quiet
    }
  },
  netShow(r) {
    if (typeof document === 'undefined') return; let el = document.getElementById('netBox');
    const txt = r.state === 'ok' ? '' : MPLINK.label(r.state, this.role, r.quiet || 0);
    if (!txt) { if (el && el.classList) el.classList.add('hidden'); return; }
    if (!el || !el.classList) { el = document.createElement('div'); el.id = 'netBox'; el.className = 'net-box'; (document.getElementById('match') || document.body).appendChild(el); }
    el.textContent = txt; el.classList.remove('hidden'); el.classList.toggle('bad', r.state !== 'lag');
  },
  netLost() {
    if (this.ended) return; const host = this.role === 'host';
    UI.toast(host ? 'Opponent disconnected — game ended (not recorded)' : 'The host disconnected — the game cannot continue (the host runs the game)');
    this.leave(true);
  },
  // the host sends one full snapshot: the game record plus the live play (setup and current frame), stamped so it resets
  // the guest's message order. Used after an interruption and when a guest rejoins mid-game.
  resync() {
    if (this.role !== 'host' || !this.G) return;
    const live = this.live && this.S ? { setup: this.S.setup, frame: Array.from(this.encode(this.S)) } : null;
    this.send({ t: 'resync', resync: 1, G: this.G, live, paused: !!this.netPaused });
  },
  helloLoop() {
    clearInterval(this._hello); let n = 0;
    const say = () => { if (this.welcomed || n++ > 60) return clearInterval(this._hello); this.T.send({ t: 'hello', ver: MPLINK.ver() }); };
    say(); this._hello = setInterval(say, 500);
  },
  send(o) { if (!this.T) return; if (this.role === 'host' && MPLINK.STAMPED.includes(o.t)) MPLINK.stamp(this.link || (this.link = {}), o); this.T.send(o); },
  leave(silent) {
    this.ended = true; cancelAnimationFrame(this.raf); clearInterval(this._hello); clearInterval(this._inTimer); clearInterval(this._beat); clearTimeout(this._resume); this.netPaused = false; this.paired = false; this.netShow({ state: 'ok' });
    if (this.T) { this.T.close(); this.T = null; }
    IN.active = false; this.S = null; this.G = null; stopIdle(this); this.inGame = false; this.live = false; this.pickShown = false; this.welcomed = false;
    if (this._kh) document.getElementById('keyhint').textContent = this._kh;
    document.getElementById('presnap').classList.add('hidden'); document.getElementById('banner').classList.add('hidden');
    UI.show('app'); CAREER.title();
  },

  // ------------------------------------------------------------------ messages
  onMsg(m) {
    if (!m || !m.t) return;
    if (this.mon) MPLINK.heard(this.mon, performance.now());
    if (m.t === 'ping') { if (this.T) this.T.send({ t: 'pong', n: m.n }); return; }
    if (m.t === 'pong') { if (this.mon) MPLINK.pong(this.mon, m.n, performance.now()); return; }
    if (m.t === 'bye') { if (!this.ended) { UI.toast('Opponent left the game'); this.leave(true); } return; }
    if (this.role === 'host') {
      if (m.t === 'hello') {   // v34: version handshake; a guest that rejoins mid-game gets a full snapshot
        const c = MPLINK.compat(MPLINK.ver(), m.ver);
        if (!c.ok) { this.T.send({ t: 'refuse', ver: MPLINK.ver(), why: c.why }); if (!this._refused) { this._refused = true; UI.toast('Opponent is on ' + c.theirs + ' — versions must match'); } return; }
        this.paired = true; this.send({ t: 'welcome', level: this.level, qlen: this.qlen, bal: this.bal, ver: MPLINK.ver(), inGame: !!this.inGame });
        if (this.inGame) { this.resync(); return; }
        if (!this.pickShown) this.teamPick(); return;
      }
      if (m.t === 'choice' && !MPLINK.newChoice(this.link || (this.link = {}), m.id)) return;   // a resent decision is applied once
      if (m.t === 'resyncReq') { if (this.inGame) this.resync(); return; }
      if (m.t === 'pick') { this.picks.B = m.abbr; this.sendLobby(); this.maybeStart(); return; }
      if (m.t === 'in') { this.vin.feed(m); return; }
      if (m.t === 'choice') { this.choice('B', m.c); return; }
      if (m.t === 'penPick') { if (this._penWait) this._penWait(m.k); return; }
      if (m.t === 'chal') { if (this._chWait) this._chWait(!!m.y); return; }
      if (m.t === 'celebPick') { if (this._celWait) this._celWait(m.id); return; }
      if (m.t === 'rematch') { this.rematch(); return; }
    } else {
      if (m.t === 'refuse') { this.welcomed = true; clearInterval(this._hello); return this.versionBlock(MPLINK.compat(MPLINK.ver(), m.ver)); }
      if (!MPLINK.fresh(this.link || (this.link = {}), m)) return;   // v34: duplicate or out-of-date message from the host
      if (m.t === 'resync') { this.G = m.G; if (!this.inGame) this.enterGame(); if (m.live) { this.guestStart(m.live.setup, m.G); this.frame = Float32Array.from(m.live.frame); } else { this.S = null; this.onState(); } this.netShow({ state: 'ok' }); return; }
      if (m.t === 'welcome') { const c = MPLINK.compat(MPLINK.ver(), m.ver); if (!c.ok) { this.welcomed = true; clearInterval(this._hello); return this.versionBlock(c); } if (m.inGame) { this.welcomed = true; return; } }
      if (m.t === 'welcome') { this.welcomed = true; this.level = m.level; this.qlen = m.qlen; this.bal = m.bal || 'standard'; if (!this.pickShown) this.teamPick(); return; }
      if (m.t === 'lobby') { this.picks = m.picks; this.paintPicks(); return; }
      if (m.t === 'state') { this.G = m.G; if (!this.inGame) this.enterGame(); this.onState(); return; }
      if (m.t === 'start') { this.G = m.G; if (!this.inGame) this.enterGame(); this.guestStart(m.setup, m.G); return; }
      if (m.t === 'meta') { this.meta = m; return; }
      if (m.t === 'result') { this.G = m.G; if (REPLAY.rec) this.lastRec = REPLAY.finish(); this.showResult(m.R, () => this.maybeReplay(m.R, () => { if (this.G && this.G.phase !== 'live') this.callPanel(); })); return; }
      if (m.t === 'celebMenu') { this.celebMenu(m.level, (id) => this.send({ t: 'celebPick', id })); return; }
      if (m.t === 'toast') { UI.toast(m.s); return; }
      if (m.t === 'chq') { OFFICIALS.prompt(m.rv, m.left, (y) => this.send({ t: 'chal', y }), 8); return; }
      if (m.t === 'review') { if (REPLAY.rec) this.lastRec = REPLAY.finish(); OFFICIALS.runWith(this, this.lastRec, m.rv, m.who, m.v, () => {}); return; }
      if (m.t === 'pen') { const mine = m.chooser === 'B'; PEN.show({ pen: m.pen }, mine, (k) => { if (mine) this.send({ t: 'penPick', k }); }, Object.assign({ auto: 2600 }, m.o || {})); return; }
    }
  },
  onBin(b) { if (this.mon) MPLINK.heard(this.mon, performance.now()); if (this.role === 'guest') this.frame = b; },
  versionBlock(c) {
    const txt = MPLINK.refuseText(c, this.role);
    UI.modal(`<h2>VERSIONS DON'T MATCH</h2><p>${U.esc(txt)}</p><div class="choices"><button class="btn gold" data-m="reload">Reload now</button><button class="btn ghost" data-m="leave">Back to the menu</button></div>`, (k) => { UI.closeModal(); if (k === 'reload') location.reload(); else this.leave(true); });
  },

  // ------------------------------------------------------------------ team select
  teamPick() {
    this.pickShown = true; const L = MPT.list(this.level), me = this.role === 'host' ? 'A' : 'B';
    UI.render(`<div class="page mp-pick"><div class="mp-head"><div class="kicker">${this.level === 'nfl' ? 'NFL' : this.level === 'mixed' ? 'COLLEGE + NFL · ' + { standard: 'STANDARD RATINGS', balanced: 'COMPETITIVE BALANCE', custom: 'CUSTOM HANDICAP' }[this.bal || 'standard'] : 'COLLEGE'} · ${this.qlen / 60}-MIN QUARTERS</div><h1>PICK YOUR TEAM</h1>
      ${this.level === 'mixed' ? `<div class="mp-seg" id="mpLg"><button data-f="all" class="on">ALL</button><button data-f="nfl">NFL</button><button data-f="college">COLLEGE</button></div>${this.bal === 'custom' && this.role === 'host' ? `<div class="mp-hcap">Handicap · Team A <input type="number" id="hcA" min="-12" max="12" value="0"> · Team B <input type="number" id="hcB" min="-12" max="12" value="0"></div>` : ''}` : ''}
      <div class="mp-vs" id="mpVs"></div></div>
      <div class="mp-teams">${L.map((t) => `<button class="mp-team" data-t="${t.key}" data-lg="${t.lg}" style="--c1:${t.c1};--c2:${t.c2}"><i>#${t.rank}${this.level === 'mixed' ? ' · ' + (t.lg === 'nfl' ? 'NFL' : 'CFB') : ''}</i>${BRANDING.logo(t, 42, { k: 'p' })}<b>${U.esc(t.abbr)}</b><span>${U.esc(t.name)}</span><div class="mp-r"><em>${t.ovr}</em><small>OFF ${t.off} · DEF ${t.def}</small></div></button>`).join('')}</div>
      <div class="mp-go"><button class="btn gold big" id="mpReady" disabled>READY</button><button class="btn ghost" id="mpQuit">Leave</button></div></div>`);
    UI.show('app');
    document.querySelector('.mp-teams').onclick = (e) => {
      const b = e.target.closest('[data-t]'); if (!b) return; const other = this.picks[me === 'A' ? 'B' : 'A'];
      if (b.dataset.t === other) return UI.toast('Your opponent already took them');
      this.myPick = b.dataset.t; document.querySelectorAll('.mp-team').forEach((x) => x.classList.toggle('on', x === b)); document.getElementById('mpReady').disabled = false;
    };
    document.getElementById('mpReady').onclick = () => {
      if (!this.myPick) return; document.getElementById('mpReady').disabled = true; document.getElementById('mpReady').textContent = 'WAITING…';
      if (this.cpu) return this.cpuPick();
      if (this.role === 'host') { this.picks.A = this.myPick; this.sendLobby(); this.maybeStart(); } else this.send({ t: 'pick', abbr: this.myPick });
    };
    document.getElementById('mpQuit').onclick = () => this.leave();
    const lg = document.getElementById('mpLg'); if (lg) lg.onclick = (e) => { const b = e.target.closest('[data-f]'); if (!b) return; lg.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); document.querySelectorAll('.mp-team').forEach((x) => { x.style.display = b.dataset.f === 'all' || x.dataset.lg === b.dataset.f ? '' : 'none'; }); };
    this.paintPicks();
  },
  // 1 v CPU lobby: first READY locks your team, the second locks the CPU's (or RANDOM picks a fair opponent)
  cpuPick(random) {
    const L = MPT.list(this.level), btn = document.getElementById('mpReady');
    if (!this.picks.A) {
      this.picks.A = this.myPick; this.myPick = null; this.paintPicks();
      const k = document.querySelector('.mp-head .kicker'); if (k) k.textContent = 'NOW PICK THE CPU\'S TEAM';
      document.querySelectorAll('.mp-team').forEach((x) => x.classList.remove('on'));
      btn.disabled = true; btn.textContent = 'READY';
      if (!document.getElementById('mpRand')) { const r = document.createElement('button'); r.className = 'btn ghost'; r.id = 'mpRand'; r.textContent = 'RANDOM OPPONENT'; btn.after(r); r.onclick = () => this.cpuPick(true); }
      return;
    }
    let b = this.myPick;
    if (random || !b) { const me = MPT.get(this.level, this.picks.A), pool = L.filter((t) => t.key !== this.picks.A && Math.abs(t.ovr - me.ovr) <= 5); b = U.pick(pool.length ? pool : L.filter((t) => t.key !== this.picks.A)).key; }
    this.picks.B = b; this.paintPicks(); this.maybeStart();
  },
  sendLobby() { this.send({ t: 'lobby', picks: this.picks }); this.paintPicks(); },
  paintPicks() {
    const el = document.getElementById('mpVs'); if (!el) return;
    const t = (k) => { const a = this.picks[k], T = a && MPT.get(this.level, a); return T ? `<div class="mp-side" style="--c1:${T.c1}">${BRANDING.logo(T, 54, { k: 'v' + k })}<b>${T.abbr}</b><small>${T.ovr} OVR</small></div>` : `<div class="mp-side empty"><b>?</b><small>${k === (this.role === 'host' ? 'A' : 'B') ? 'YOU' : 'OPPONENT'}</small></div>`; };
    el.innerHTML = `${t('A')}<span>VS</span>${t('B')}`;
    document.querySelectorAll('.mp-team').forEach((x) => { const taken = Object.values(this.picks).includes(x.dataset.t) && x.dataset.t !== this.myPick; x.classList.toggle('taken', taken); });
  },
  maybeStart() { if (this.role === 'host' && this.picks.A && this.picks.B) setTimeout(() => this.hostStart(), 400); },

  // ------------------------------------------------------------------ host: game state
  other(s) { return s === 'A' ? 'B' : 'A'; },
  hostStart() {
    const mixed = this.level === 'mixed', hc = (id) => { const el = document.getElementById(id); return el ? U.clamp(+el.value || 0, -12, 12) : 0; };
    const TA = MPT.balance(MPT.get(this.level, this.picks.A), mixed ? this.bal : null, hc('hcA')), TB = MPT.balance(MPT.get(this.level, this.picks.B), mixed ? this.bal : null, hc('hcB'));
    // rules: mixed games use NFL rules unless both teams are college
    const lv = mixed ? (TA.lg === 'college' && TB.lg === 'college' ? 'college' : 'nfl') : this.level;
    const recv = 'A';   // provisional: the coin toss decides (phase 'coin')
    this.tend = null;   // v34: the CPU's read of the human offence starts fresh each game
    this.G = {
      level: lv, qlen: this.qlen, teams: { A: TA, B: TB }, score: { A: 0, B: 0 }, q: 1, clock: this.qlen, poss: recv, ballOn: 25, down: 1, toGo: 10, mark: 35, hashY: 0,
      to: { A: 3, B: 3 }, phase: 'kickoff', kicking: this.other(recv), openRecv: recv, clockRunning: false, kickFrom: lv === 'nfl' ? 35 : 35, tb: lv === 'nfl' ? 35 : 25,
      stats: { A: {}, B: {}, inj: [] }, inj: [], log: [U.esc(TA.abbr) + ' vs ' + U.esc(TB.abbr) + ' · coin toss'], use: { A: {}, B: {} }, playN: 0, ot: 0, warned: {}, chew: true, burnPending: false, flow: GAMEFLOW.create(lv),
    };
    for (const s of ['A', 'B']) { const T = this.G.teams[s], r = this.rost(T); T.qb = r && r.QB ? r.QB : { name: U.pick(LAST), num: U.pick([2, 5, 7, 9, 10, 11, 12, 15, 16, 18]) }; }
    // coin toss: the visitor (B, the guest / CPU side) calls it in the air, the winner receives or defers
    this.G.phase = 'coin'; this.G.coin = { caller: 'B', call: null, res: null, win: null, pick: null, id: Date.now() % 1e6 };
    this.choices = {}; this.ended = false;
    this.enterGame(); this.push(); this.nextPhase();
  },
  coinResolve(C) {
    const G = this.G, K = G.coin, T = G.teams;
    if (!K.res) {
      const c = C[K.caller]; if (!c || c.k !== 'coin') return;
      K.call = c.call === 'tails' ? 'tails' : 'heads'; K.res = U.chance(0.5) ? 'heads' : 'tails'; K.win = K.res === K.call ? K.caller : this.other(K.caller); K.at = Date.now();
      this.log('🪙 ' + T[K.caller].abbr + ' calls ' + K.call.toUpperCase() + ' · it\'s ' + K.res.toUpperCase() + ' · ' + T[K.win].abbr + ' wins the toss');
      this.choices = {}; return this.push();
    }
    const c = C[K.win]; if (!c || c.k !== 'coinPick') return;
    K.pick = c.pick === 'defer' ? 'defer' : 'recv';
    const recv = K.pick === 'recv' ? K.win : this.other(K.win);
    G.poss = recv; G.kicking = this.other(recv); G.openRecv = recv; G.phase = 'kickoff';
    this.log(T[K.win].abbr + (K.pick === 'defer' ? ' defers to the 2nd half · ' + T[recv].abbr + ' receives' : ' will receive'));
    this.toastAll(T[recv].abbr + ' RECEIVES'); this.choices = {}; this.nextPhase();
  },
  push() { this.send({ t: 'state', G: this.G }); this.onState(); if (this.cpu) CPUC.poke(this); },
  log(s) { const G = this.G; G.log.push(s); if (G.log.length > 30) G.log.shift(); },
  give(team, ballOn) { const G = this.G; G.poss = team; G.ballOn = U.clamp(Math.round(ballOn), 1, 99); G.down = 1; G.toGo = Math.min(10, 100 - G.ballOn); G.mark = G.ballOn + G.toGo; G.hashY = 0; G.clockRunning = false;
    if (G.ot && !this._otGive) {   // v34: a change of possession in OT ends the side's possession (GAMEFLOW decides what follows)
      const was = G.otSide; if (!was) { G.otSide = team; return; }
      if (team !== was) { this.otPossEnd(was); if (G.phase !== 'over' && GAMEFLOW.rules(G.level).otType === 'nfl') G.otSide = team; }
    }
  },
  // what each side has to decide right now
  needs(side) {
    const G = this.G; if (!G) return null;
    if (G.phase === 'coin') { const C = G.coin; if (!C.res) return side === C.caller ? 'coinCall' : 'wait'; return side === C.win && !C.pick ? 'coinPick' : 'wait'; }
    if (G.phase === 'kickoff') return side === G.kicking ? 'ko' : 'ret';
    if (G.phase === 'pat') return side === G.poss ? 'pat' : (G.patTwo ? 'def' : 'wait');
    if (G.phase === 'two') return side === G.poss ? 'off2' : 'def';
    if (G.phase === 'call') return side === G.poss ? 'off' : 'def';
    return 'wait';
  },
  nextPhase() {
    const G = this.G; this.choices = {};
    this.flowGuard();
    if (G.phase === 'over') return this.push();
    this.push();
  },
  // v34 shared game flow on the host: sudden death, the try (kick / two / forced two / no try), invariants
  flowGuard() {
    const G = this.G; if (!G || this.role === 'guest') return; const F = G.flow || (G.flow = GAMEFLOW.create(G.level)), RL = GAMEFLOW.rules(G.level);
    if (F.state === 'final' && G.phase !== 'over') G.phase = 'over';   // an OT possession ending decided it (later code may have set the next phase)
    if (G.phase === 'over') { GAMEFLOW.go(F, 'final', 'game over'); return; }
    if (G.ot && RL.otType === 'nfl' && F.sudden && G.score.A !== G.score.B) { G.phase = 'over'; GAMEFLOW.go(F, 'final', 'sudden death'); this.log('FINAL / OT'); return; }
    if (G.phase === 'pat' && !G.tryChecked) {
      G.tryChecked = true; const off = G.poss, opt = GAMEFLOW.tryOptions(F, G.score, off, this.other(off), !G.ot && G.q >= 4 && G.clock <= 0);
      if (!opt) { this.log('No try · the result is decided'); this.afterTry(off); return this.flowGuard(); }
      if (!opt.kick) { G.phase = 'two'; this.toastAll('2-POINT TRY REQUIRED'); }
    }
  },
  // a side locked in its decision
  choice(side, c) {
    const G = this.G; if (!G || this.live) return;
    const need = this.needs(side);
    if (c.k === 'to') { if (G.clockRunning && G.to[side] > 0) { G.to[side]--; G.clockRunning = false; G.burnPending = false; this.log(G.teams[side].abbr + ' timeout'); this.toastAll('⏱ ' + G.teams[side].abbr + ' TIMEOUT'); this.push(); } return; }
    if (need === 'wait') return;
    if (c.k === 'spike') { if (side === G.poss && G.phase === 'call') this.spike(side, c); return; }
    if (need === 'pat' && c.k === 'two') { G.phase = 'two'; this.choices = {}; this.push(); return; }
    this.choices[side] = c;
    const o = this.other(side), needO = this.needs(o);
    if (needO !== 'wait' && !this.choices[o]) { this.push(); return; }
    this.resolveChoices();
  },
  resolveChoices() {
    const G = this.G, C = this.choices, off = G.poss, def = this.other(off);
    if (G.phase === 'coin') return this.coinResolve(C);
    if (G.phase === 'kickoff') {
      const k = C[G.kicking], rc = C[this.other(G.kicking)]; this._ret = rc && rc.ret || 'RM';
      this._onside = k.onside ? { dir: k.dir != null ? +k.dir : 1 } : null;   // v30: onside kicks are live plays (kicker meter, bouncing ball, recovery rules)
      if (k.onside) this.toastAll('ONSIDE KICK' + (k.dir == 0 ? ' · POP' : k.dir < 0 ? ' · LEFT' : ' · RIGHT'));
      return this.launch('kickoff', null, null, k.onside ? 'FL' : 'KR');
    }
    if (G.phase === 'pat') return this.launch('pat', null, null, null);
    const oc = C[off], dc = C[def] || { id: 'C3', slot: 'LB2' }; this._dsel = dc;
    if (G.phase === 'call' && !this.burn(oc)) return;
    if (oc.k === 'punt') { this._ret = dc.pr || 'PRM'; return this.launch('punt', null, null, 'PR'); }
    if (oc.k === 'fg') return this.launch('fg', null, null, dc.slot);
    const play = mpPlayById(oc.id) || PLAYS[0];
    if (G.phase === 'call' && PLAYLOCK.reason(this.lockG(off), play)) { this.choices[off] = null; this.push(); return; }
    if (G.phase === 'call') PLAYLOCK.mark(this.lockG(off), play);
    this.launch('scrimmage', oc.flip ? PLAYLOCK.flipped(play) : play, dc.id, dc.slot);
  },
  // ---------------------------------------------------------------- clock management
  // Chew Clock is always on in 1v1 (Madden style): with the clock running, the offense walks up and the play clock is run
  // down to :12 before it gets the ball (28 s of game clock). NO-HUDDLE skips that (7 s). A stopped clock burns nothing.
  burnAmt(hurry) { const G = this.G; return hurry ? 7 : G.chew ? 28 : 18; },
  burn(oc) {
    const G = this.G; if (!G.burnPending) { this._pc = 25; return true; }
    G.burnPending = false; let b = this.burnAmt(oc && oc.hurry);
    if (G.level === 'nfl' && (G.q === 2 || G.q === 4) && !G.warned[G.q] && G.clock > 120 && G.clock - b <= 120) { b = G.clock - 120; G.warned[G.q] = true; G.clockRunning = false; this.toastAll('⏱ TWO-MINUTE WARNING'); }
    G.clock = Math.max(0, G.clock - b);
    if (G.clock <= 0) { this.choices = {}; this.log('Clock runs out'); this.toastAll('⏱ TIME EXPIRES'); this.endQuarter(); this.push(); if (!this.ended) this.nextPhase(); return false; }
    this._pc = oc && oc.hurry ? 30 : G.chew && G.clockRunning ? 12 : 25; return true;
  },
  // QB spike: hurry to the line and kill the clock (~2 s if it was running), costs a down; on 4th down it's a turnover
  spike(side) {
    const G = this.G; if (G.burnPending) { G.clock = Math.max(0, G.clock - 2); G.burnPending = false; }
    if (G.clock <= 0) { this.choices = {}; this.endQuarter(); this.push(); if (!this.ended) this.nextPhase(); return; }
    G.clockRunning = false; G.stats[side].spikes = (G.stats[side].spikes || 0) + 1; this.choices = {};
    const desc = 'QB SPIKES IT · CLOCK STOPPED AT ' + U.clock(Math.ceil(G.clock));
    this.log(G.teams[side].abbr + ' ' + desc); this.toastAll('⏱ SPIKE');
    if (G.down >= 4) { this.log('Turnover on downs'); this.give(this.other(side), 100 - G.ballOn); }
    else { G.down++; }
    G.phase = 'call'; this.afterSim(desc);
  },
  // ---------------------------------------------------------------- replays and celebrations (career style, both screens)
  maybeReplay(R, done) {
    const big = R && (R.td || R.defTD || R.retTD || R.turnover || R.safety || (R.yards >= 20 && R.kind === 'scrimmage'));
    if (!this.lastRec || !big || (typeof PREFS !== 'undefined' && PREFS.d.autoReplay === false)) return done();
    REPLAY.play(this, this.lastRec, done);
  },
  replayLast() { if (!this.lastRec) return; const el = document.getElementById('presnap'); el.classList.add('hidden'); REPLAY.play(this, this.lastRec, () => { if (this.G && this.G.phase !== 'live') this.callPanel(); }); },
  celebMenu(level, pick) {
    const el = document.getElementById('presnap'), LIBC = CELEB.libFor(level).map((c, i) => Object.assign({ key: String(i + 1) }, c));
    el.innerHTML = `<div class="celeb"><b>CELEBRATE</b>${LIBC.map((c) => `<button class="pcard" data-cel="${c.id}"><i>${c.key}</i><b>${c.n}</b><span>${c.cat} · ${c.d}</span></button>`).join('')}</div>`;
    el.classList.remove('hidden'); IN.flush(); let done = false;
    const go = (id) => { if (done) return; done = true; el.classList.add('hidden'); el.onclick = null; clearInterval(kt); clearTimeout(tt); pick(id); };
    el.onclick = (e) => { const b = e.target.closest('[data-cel]'); if (b) go(b.dataset.cel); };
    const kt = setInterval(() => { for (const c of LIBC) if (IN.p('Digit' + c.key)) go(c.id); }, 50), tt = setTimeout(() => go('ref'), 6000);
  },
  celebrateMP(S, R, done) {
    const G = this.G, scorer = S.carrier || S.user, lvl = G.level === 'nfl' ? 'nfl' : 'college';
    if (!scorer || typeof CELEB === 'undefined') return done();
    const off = S.kind === 'kickoff' || S.kind === 'punt' ? G.kicking || G.poss : G.poss, side = scorer.team === 'O' ? off : this.other(off);
    let ctl = null, last = performance.now(), fT = 0, started = false; this._celOn = true;
    const start = (id) => { if (started) return; started = true; this._celWait = null; const lib = CELEB.libFor(lvl); const c = lib.find((x) => x.id === id) || lib[0]; ctl = CELEB.start(S, scorer, c.id, lvl);
      const pen = (c.pen || 0) * (lvl === 'nfl' ? 0.5 : 1); if (pen && U.chance(pen)) { G.koAdj = { team: side, yds: -15 }; this.log('🚩 Unsportsmanlike conduct (celebration) · 15 yards on the kickoff'); this.toastAll('🚩 FLAG: excessive celebration — 15 yards on the kickoff'); } };
    if (side === 'B' && this.cpu) { this.flash(G.teams.B.abbr + ' CELEBRATING'); const lib = CELEB.libFor(lvl); start(U.pick(lib).id); }
    else if (side === 'B') { this.send({ t: 'celebMenu', level: lvl }); this._celWait = start; this.flash(G.teams.B.abbr + ' CELEBRATING'); } else this.celebMenu(lvl, start);
    const t0 = performance.now();
    const loop = (now) => {
      if (this.ended) return; const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!started && now - t0 > 8000) start('ref');   // the guest never picked: the ref takes the ball
      const fin = ctl && (CELEB.step(ctl, dt) || ctl.t > 12);
      RN.follow(S, dt); RN.draw(S, this.fieldInfo());
      if ((fT += dt) >= 1 / 30) { fT = 0; this.T.bin(this.encode(S)); this.sendMeta(S); }
      if (fin) { if (ctl.t > 12) CELEB.reset(ctl); this._celOn = false; this.sendMeta(S, true); return done(); }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  },
  lockG(side) { const G = this.G, u = G.use[side]; return { down: G.down, toGo: G.toGo, ballOn: G.ballOn, two: G.phase === 'two', q: G.q, clock: G.clock, get playUse() { return u.all; }, set playUse(v) { u.all = v; }, get playUseH() { return u.h; }, set playUseH(v) { u.h = v; } }; },
  toastAll(s) { UI.toast(s); this.send({ t: 'toast', s }); },

  // ------------------------------------------------------------------ setup for the engine
  ctlOf(side) { return side === 'A' ? 'A' : 'B'; },
  qbRatings(T, side) {
    const R = aiRatings(T.off + 4, 'QB'); const inj = this.G.inj.filter((x) => x.side === side && x.pos === 'QB' && x.out > 0).length;
    if (inj) for (const k in R) R[k] = Math.max(30, R[k] - 9);
    return R;
  },
  kRatings(T) { const R = aiRatings(T.st, 'K'); R.KPW = U.clamp(T.st + 6, 50, 99); R.KAC = U.clamp(T.st + 4, 50, 99); return R; },
  uni(T, home) { return MATCH.uniFor([T.c1, T.c2], home, T.abbr); },
  rost(T) { if (typeof ROSTERS === 'undefined') return null; const lg = T.lg || this.G.level; return lg === 'nfl' ? ROSTERS.slots('nfl', T.abbr, false) : ROSTERS.slots('college', T.abbr, false); },
  injMod(side, unit) { return this.G.inj.filter((x) => x.side === side && x.out > 0 && x.unit === unit).length * 1.5; },
  mkSetup(kind, play, defCall, defSlot, two) {
    const G = this.G, off = kind === 'kickoff' ? G.kicking : G.poss, def = this.other(off), TO = G.teams[off], TD = G.teams[def];
    const pos = kind === 'scrimmage' ? 'QB' : kind === 'punt' ? 'P' : 'K', ro = this.rost(TO), rd = this.rost(TD);
    let R = pos === 'QB' ? this.qbRatings(TO, off) : this.kRatings(TO);
    let rk = ro && ro[pos], nm = pos === 'QB' ? (TO.qb || rk) : rk;   // the controlled man is the roster's QB / kicker (his real name, number and look)
    const F = play && FORMATIONS[play.form];
    if (kind === 'scrimmage' && F && F.ident && F.ident.QB) {   // fake punt / FG: you're the punter or the holder (his real arm, not your QB's)
      rk = nm = ro && ro[F.ident.QB]; if (F.ident.QB === 'P') { R = Object.assign(aiRatings(TO.st - 14, 'QB'), { SPD: 62, THP: 70, SAC: 62, MAC: 55, DAC: 45 }); } else R = this.qbRatings(TO, off);
    }
    const s = {
      kind, down: G.down, los: kind === 'pat' ? GAMEFLOW.rules(G.level).kickFrom : kind === 'kickoff' ? G.kickFrom + (G.koAdj && G.koAdj.team === G.kicking ? G.koAdj.yds : 0) : G.ballOn, hashY: kind === 'scrimmage' ? G.hashY : 0, play, defCall: defCall || 'C3',
      user: { pos, R, abil: '', num: nm ? nm.num : '', w: (rk && rk.w) || 220, hin: rk && rk.hin, ap: rk ? rk.ap : undefined, stamina: 1, last: nm ? nm.name : TO.abbr + ' ' + pos },
      offR: Math.round((kind === 'scrimmage' ? TO.off : TO.st) - this.injMod(off, 'O')), defR: Math.round((kind === 'scrimmage' ? TD.def : TD.st) - this.injMod(def, 'D')),
      offCol: [TO.c1, TO.c2], defCol: [TD.c1, TD.c2], offAbbr: TO.abbr, defAbbr: TD.abbr, offUni: this.uni(TO, off === 'A'), defUni: this.uni(TD, def === 'A'),
      mom: kind === 'scrimmage' ? MOMENTUM.forOffense(G.gmom, off === 'A') : 0,
      clockOut: kind === 'scrimmage' && ((G.q === 2 && G.clock <= 120) || (G.q >= 4 && G.clock <= 180 && G.score[off] <= G.score[def])),
      userSide: 'O', firstDownX: G.mark, wind: { x: 0, y: 0 }, diff: { ai: 0, user: 0, pd: 1 }, level: G.level, targetBias: 0,
      weather: null, pulse: { v: 0.35, vsUser: false }, rosters: { O: ro, D: rd }, disc: typeof PEN !== 'undefined' && PEN.teamDisc ? { O: PEN.teamDisc(TO.abbr), D: PEN.teamDisc(TD.abbr) } : null, keyed: kind === 'scrimmage' && play ? PLAYLOCK.keyed(this.lockG(off), play) * 0.6 : 0,
      mp: { cpu: this.cpu || null, off: this.ctlOf(off), def: this.ctlOf(def), defSlot: defSlot || (kind === 'fg' || kind === 'pat' ? 'R0' : kind === 'kickoff' ? 'KR' : kind === 'punt' ? 'PR' : 'LB2') },
    };
    if (kind === 'kickoff' || kind === 'punt') s.ret = this._ret || (kind === 'punt' ? 'PRM' : 'RM');
    if (kind === 'kickoff' && this._onside) { s.onside = this._onside; this._onside = null; }
    if (kind === 'scrimmage' && this._dsel) { s.defForm = DEF_FORMS[this._dsel.form] ? this._dsel.form : undefined; s.adj = this._dsel.adj || {}; if (this._dsel.bracket) s.bracket = this._dsel.bracket; }
    if (two && kind === 'scrimmage') { s.los = GAMEFLOW.rules(G.level).twoFrom; s.firstDownX = 100; s.isTry = true; s.clockOut = false; }   // v35: the engine scores it as a conversion
    if (kind === 'scrimmage' && GAMEFLOW.rules(G.level).deadOnChangeTry && (two || G.ot)) s.deadOnChange = true;   // HS: the ball is dead when the defence gets it
    // how ready the defense is for a fake: short yardage and a team that has already faked one tonight are on alert
    if (kind === 'scrimmage' && play && play.fake) s.fakeAlert = U.clamp((G.toGo <= 3 ? 0.38 : 0.2) + 0.2 * ((G.fakes && G.fakes[off]) || 0), 0.1, 0.85);
    return s;
  },
  enterGame() {
    this.inGame = true; if (typeof ATTRACT !== 'undefined') ATTRACT.stop();
    UI.show('match'); IN.active = true;
    if (!RN.cv) RN.init(document.getElementById('field')); else RN.resize();
    RN.view = this.role === 'host' ? 'A' : 'B';
    RN.crowdKey = null; RN.initAgents(this.fieldInfo());
    const kh = document.getElementById('keyhint'); this._kh = this._kh || kh.textContent; kh.textContent = 'Esc: leave · O: camera · Tab: switch defender · V: give yourself up (slide / knee)';
    this.startIdle();
  },
  fieldInfo() {
    const G = this.G, H = G.teams.A, V = G.teams.B, mas = (H.mascot || H.abbr).toUpperCase();
    return { weather: { type: 'clear', temp: 62, night: true }, venue: BRANDING.venue({ rows: 16, upper: 12, board: 2, press: true, fill: 0.96, light: true }, H.abbr, H.lg || G.level),
      board: { l: V.abbr + ' ' + G.score.B, r: H.abbr + ' ' + G.score.A, c: 'Q' + Math.min(4, G.q) + ' ' + U.clock(Math.ceil(G.clock)) },
      homeCol: H.c1, homeCol2: H.c2, awayCol: V.c1, homeAbbr: H.abbr, ezCol: [H.c1, H.c1], ezTxt: [mas, mas], level: G.level };
  },

  // ------------------------------------------------------------------ host: running a live play
  launch(kind, play, defCall, defSlot) {
    const G = this.G; this.two = G.phase === 'two';
    const setup = this.mkSetup(kind, play, defCall, defSlot, this.two);
    this.live = true; G.phase = 'live'; G.playN++;
    this.S = createPlay(setup); this.S.inp2 = this.vin; this.playClock = this._pc || 30; this._pc = null;
    this.send({ t: 'start', setup, G }); this.onState();
    this.flash(kind === 'scrimmage' ? play.name.toUpperCase() : kind === 'kickoff' ? 'KICKOFF' : kind === 'punt' ? 'PUNT' : kind === 'pat' ? 'PAT' : 'FIELD GOAL');
    this.runHost();
  },
  runHost() {
    cancelAnimationFrame(this.raf); stopIdle(this); REPLAY.stop(); let last = performance.now(), acc = 0, fT = 0; const S = this.S;
    RN.follow(S, 0, true); IN.flush(); this.vin.flush(); REPLAY.begin(S);
    const loop = (now) => {
      if (this.S !== S || this.ended) return;
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (IN.p('Escape')) { IN.flush(); return this.confirmLeave(); }
      if (IN.p('KeyO')) CAMUI.cycle((RN.meOf(this.S || S) || { team: 'O' }).team);
      if (this.netPaused) { IN.flush(); RN.draw(S, this.fieldInfo()); return; }   // v34: guest connection lost — the play waits
      acc += dt; let first = true;
      while (acc >= PHY.DT) { stepPlay(S, PHY.DT, IN); if (first) { IN.flush(); this.vin.flush(); first = false; } acc -= PHY.DT; if (S.over) break; }
      this.clock(dt);
      RN.follow(S, dt); RN.draw(S, this.fieldInfo());
      if (S.sfx && S.sfx.length) { for (const e of S.sfx) AUDIO.play(e); }
      if ((fT += dt) >= 1 / 30) { fT = 0; this.T.bin(this.encode(S)); this.sendMeta(S); }
      if (S.sfx) S.sfx.length = 0;
      this.msgs(S);
      if (!S.over) REPLAY.record(S, dt);
      if (S.over) { cancelAnimationFrame(this.raf); this.T.bin(this.encode(S)); this.sendMeta(S, true); this.lastRec = REPLAY.finish();
        if (!this.two) OFFICIALS.call(S, this.G.level);
        this.reviewMP(S, () => { const R = S.result;
          if (SCOREEV.celebrates(R) && !this.two) this.celebrateMP(S, R, () => this.afterPlay(R)); else this.afterPlay(R); }); }
    };
    this.raf = requestAnimationFrame(loop);
  },
  clock(dt) {
    const G = this.G, S = this.S;
    const runs = S.kind !== 'pat' && !this.two && (S.phase === 'live' || (S.phase === 'pre' && S.kind === 'scrimmage' && G.clockRunning));
    if (runs && G.clock > 0) G.clock = Math.max(0, G.clock - dt);
    if (S.kind === 'scrimmage' && S.phase === 'pre') {
      this.playClock -= dt;
      if (this.playClock <= 0) { S.preFoul = flag(S, 'dog', S_get(S, 'QB', 'O') || S.user); S.falseStart = !S.preFoul; S.phase = 'live'; endPlay(S, 'penalty', S.los); if (!S.preFoul) S.result.desc = 'DELAY OF GAME · 5 YARDS'; }
    }
    if ((this._bt = (this._bt || 0) + dt) > 0.25) { this._bt = 0; this.renderBug(); }
  },
  encode(S) {
    const P = S.P, f = new Float32Array(P.length * 10 + 9);   // v31: + play time (was in every meta)
    for (let i = 0; i < P.length; i++) { const p = P[i], o = i * 10; f[o] = p.x; f[o + 1] = p.y; f[o + 2] = p.z; f[o + 3] = p.vx; f[o + 4] = p.vy; f[o + 5] = p.anim; f[o + 6] = p.down ? 1 + Math.max(0, ['back', 'stomach', 'side', 'sit', 'knee', 'partial'].indexOf(p.pose)) : 0; f[o + 7] = p.face[0]; f[o + 8] = p.face[1]; f[o + 9] = p.eng ? 1 : 0; }
    const b = S.ball, o = P.length * 10; f[o] = b.x; f[o + 1] = b.y; f[o + 2] = b.z; f[o + 3] = b.spin; f[o + 4] = { held: 1, air: 2, kick: 2, lat: 6, loose: 3, snap: 4, tee: 5 }[b.st] || 0;
    f[o + 5] = S.carrier ? S.P.indexOf(S.carrier) : -1; f[o + 6] = this.G.clock; f[o + 7] = this.playClock || 0; f[o + 8] = S.t;
    return f;
  },
  // v31: meta (phase, users, flags, actions …) went out with every 30 Hz frame even when nothing in it had changed;
  // it is now sent when it changes, when it carries messages or sounds, at the end of a play, and as a 1 s keepalive
  sendMeta(S, force) {
    const m = this.metaOf(S), now = performance.now();
    if (!force && !(m.msg && m.msg.length) && !(m.sfx && m.sfx.length)) { const j = JSON.stringify(m); if (j === this._metaJ && now - (this._metaT || 0) < 1000) return; this._metaJ = j; }
    else this._metaJ = null;
    this._metaT = now; this.send(m);
  },
  metaOf(S) {
    const m = { t: 'meta', ph: S.phase, u: S.P.map((p, i) => (p.isUser ? [i, p.ctl] : null)).filter(Boolean), th: S.thrown ? 1 : 0, msg: (S.msgs || []).slice(this._mSent || 0), sfx: (S.sfx || []).slice() };
    this._mSent = (S.msgs || []).length;
    if (S.pass && S.pass.land) m.land = [S.pass.land.x, S.pass.land.y, S.pass.t0, S.pass.T];
    const cel = []; S.P.forEach((p, i) => { if (p.celeb || p.ast === 'celebrate') cel.push([i, p.celeb || '', +(p.celebK || 0).toFixed(2), p.ast || '']); }); if (cel.length || this._celOn) m.cel = cel;
    if (S.kick) m.k = { stage: S.kick.stage, aim: S.kick.aim, power: S.kick.power, acc: S.kick.acc, t: S.kick.t };
    if (S.result) m.R = { desc: S.result.desc };
    // v29: what the animation layer needs on the other screen — thrown flags, foul acts, tackle / strip / breakup / bobble tags
    if (S.flagObjs && S.flagObjs.length) m.fl = S.flagObjs.map((f) => [f.t0, f.fx, f.fy, f.fz, f.tx, f.ty, f.T, f.spin]);
    const act = []; S.P.forEach((p, i) => { const a = [i, p.move || '', p.foulAct || '', p.foulT ?? -1, p.pbu ? p.pbu.kind : '', p.pbu ? p.pbu.t : -1, p.bob ?? -1, p.punchT ?? -1, p.tkKind || '', p.pumpT ?? -1, p.statueT ?? -1, p.fakeT ?? -1, p.pushT ?? -1, p.tushT ?? -1, p.gaveT ?? -1]; if (a[1] || a[2] || a[4] || a[6] >= 0 || a[7] >= 0 || a[8] || a.slice(9).some((v) => v >= 0)) act.push(a); }); if (act.length || this._actOn) { m.act = act; this._actOn = act.length > 0; }
    if (S.tr) m.tr = [S.tr.i, S.tr.done ? 1 : 0, S.tr.passer ? S.P.indexOf(S.tr.passer) : -1];
    if (S.onside) m.os = [S.onside.far ? 1 : 0, S.onside.touchR ? 1 : 0, S.onside.kicked ? 1 : 0];
    if (S.lat) m.lat = [S.P.indexOf(S.lat.from), S.P.indexOf(S.lat.tgt), S.lat.px, S.lat.py, S.lat.t0, S.lat.T, S.lat.toss ? 1 : 0];
    if (S.cm) m.cm = { o: S.cm.owner ? S.P.indexOf(S.cm.owner) : -1, g: S.P.indexOf(S.cm.tg), a: S.cm.tArr, op: S.cm.open, q: S.cm.q, off: S.cm.off };
    return m;
  },
  msgs(S) {
    if (!S.msgs) return; this._mShown = this._mShown || 0;
    while (this._mShown < S.msgs.length) { const t = S.msgs[this._mShown++]; if (/INTERCEPT|TOUCHDOWN|SACK|SWITCH|BROKEN|CAUGHT|JUKE|SPIN|TRUCK|HURDLE/.test(t)) this.flash(t); }
  },

  // ------------------------------------------------------------------ host: after the whistle
  // the referee's card, career-style, on both screens; the offended team (whichever player that is) accepts or declines
  // ---------------------------------------------------------------- replay review / challenges (v33): the HOST decides everything
  reviewMP(S, next) {
    const G = this.G, rv = S.review; if (!rv || this.two || !OFFICIALS.rules(G.level).replay) return next();
    G.chal = G.chal || { A: OFFICIALS.newCounts(G.level), B: OFFICIALS.newCounts(G.level) };
    const off = G.poss, hs = OFFICIALS.hurt(rv) === 'O' ? off : this.other(off), ab = (k) => G.teams[k].abbr;
    const review = (who) => {
      const v = OFFICIALS.verdict(rv), name = who === 'booth' ? 'booth' : ab(who);
      this.send({ t: 'review', rv: { kind: rv.kind, field: rv.field, end: rv.end, int: rv.int, feet: rv.feet, spot: rv.spot, m: rv.m, truth: rv.truth }, who: name, v });
      OFFICIALS.runWith(this, this.lastRec, rv, name, v, () => {
        if (v === 'overturned') S.result = rv.truthR;
        if (who !== 'booth' && OFFICIALS.settle(G.chal[who], v, G.level)) { G.to[who] = Math.max(0, (G.to[who] || 0) - 1); this.log(ab(who) + ' charged a timeout (failed challenge)'); }
        this.log('🎥 REVIEW · ' + (v === 'overturned' ? 'call overturned' : 'call stands') + ' · ' + OFFICIALS.reason(rv, v)); next();
      });
    };
    if (OFFICIALS.booth(rv, G.q, G.clock, G.ot)) return Math.abs(rv.m) < 0.45 ? review('booth') : next();
    if (!OFFICIALS.canChallenge(G.chal[hs], G.to[hs], G.level)) return next();
    if (this.cpu === hs) { const fd = S.setup.firstDownX || 999; return OFFICIALS.cpuChallenge(rv, { late: G.q >= 4 && G.clock <= 420, left: G.chal[hs].left, timeouts: G.to[hs], firstDown: ((rv.truthR.endX || 0) >= fd) !== ((rv.fieldR.endX || 0) >= fd) }) ? review(hs) : next(); }
    if (hs === 'A') return OFFICIALS.prompt(rv, G.chal.A.left, (y) => y ? review('A') : next());
    let done = false; const fin = (y) => { if (done) return; done = true; clearTimeout(this._chT); this._chWait = null; y ? review('B') : next(); };
    this._chWait = fin; this._chT = setTimeout(() => fin(false), 9000);
    this.send({ t: 'chq', rv: { kind: rv.kind, field: rv.field, int: rv.int }, left: G.chal.B.left });
  },
  afterPlay(R) {
    const G = this.G, S = this.S;
    // v34: the CPU learns the human offence from plays it has SEEN (recorded after the snap, never the call in advance)
    if (this.cpu && S && S.kind === 'scrimmage' && !this.two && S.setup.play && G.poss !== this.cpu) { this.tend = this.tend || CPUAI.TEND.create(); const pl = S.setup.play; CPUAI.TEND.see(this.tend, { down: G.down, toGo: G.toGo, ballOn: G.ballOn, type: pl.type, dir: pl.type === 'run' ? Math.sign(pl.hole || 0) : null, form: pl.form, target: S.pass && S.pass.target ? S.pass.target.slot : null, deep: !!(S.pass && S.pass.T > 1.45) }); }
    if (!R.pen || S.kind !== 'scrimmage' || typeof PEN === 'undefined') return this.afterPlayApply(R);
    const off = G.poss, def = this.other(off), chooser = R.pen.chooser === 'O' ? off : R.pen.chooser === 'D' ? def : null;
    const can = !R.pen.forced && R.pen.options && R.pen.options.length > 1 && chooser;
    const o = { offAbbr: G.teams[off].abbr, defAbbr: G.teams[def].abbr };
    let settled = false; const go = (k) => { if (settled) return; settled = true; clearTimeout(this._penT); this._penWait = null; this.afterPlayApply(this.penFinal(R, k)); };
    this.send({ t: 'pen', pen: R.pen, chooser: can ? chooser : null, o });
    if (can && chooser === 'B') { PEN.show(R, false, () => {}, Object.assign({ auto: 2600 }, o)); this._penWait = go; this._penT = setTimeout(() => go(null), this.cpu ? 1800 : 25000); }   // the guest decides (coach's pick if he doesn't)
    else PEN.show(R, !!(can && chooser === 'A'), go, o);
  },
  penFinal(R, k) {
    if (k == null || k === R.pen.pick || !R.penRaw) return R;
    const N = PEN.finalize(JSON.parse(JSON.stringify(R.penRaw)), R.penCtx, R.penAdj, k); N.penRaw = R.penRaw; N.penAdj = R.penAdj; N.penCtx = R.penCtx; N.pen.user = true;
    Object.assign(N, { endY: R.endY, grade: R.type === 'penalty' && N.type !== 'penalty' ? R.penRaw.grade : N.grade, box: R.box });
    this.log('Decision: ' + N.pen.options[k].label); return N;
  },
  afterPlayApply(R) {
    const G = this.G, S = this.S, off = S.kind === 'kickoff' ? G.kicking : G.poss, def = this.other(off);
    this.live = false; this._mShown = 0; this._mSent = 0;
    this.teamStats(S, R, off, def);
    if (R.fake) { G.fakes = G.fakes || {}; G.fakes[off] = (G.fakes[off] || 0) + 1; const st = G.stats[off]; st.fakes = (st.fakes || 0) + 1; if (R.yards >= (G.toGo || 0) || R.td) st.fakesOK = (st.fakesOK || 0) + 1; }
    if (!this.two && (S.kind === 'scrimmage' || S.kind === 'fg')) G.gmom = MOMENTUM.update(G.gmom, R, { toGo: G.toGo, down: G.down, redZone: G.ballOn >= 80, late: G.q >= 4 && Math.abs(G.score.A - G.score.B) <= 8 }, off === 'A');   // hidden momentum, host only (v33)
    const wasTwo = !!this.two; this.two = false; G.phase = 'result';
    if (S.kind === 'kickoff' || S.kind === 'punt') {
      G.koAdj = null; const nm = S.kind === 'punt' ? 'PUNT' : 'KICK';
      if (R.retTD) { this.log(G.teams[def].abbr + ' ' + nm + ' RETURN TD'); this.score(def, 6); G.poss = def; G.phase = 'pat'; }
      else if (R.kickTeamBall != null) { this.give(off, R.kickTeamBall); G.phase = 'call'; this.log(G.teams[off].abbr + ' ' + R.desc); }   // muff / onside-style recovery: kicking team keeps it
      else { this.give(def, 100 - R.retSpot); G.phase = 'call'; G.clockRunning = !/TOUCHBACK|FAIR CATCH|OUT OF BOUNDS/.test(R.desc); this.log(G.teams[def].abbr + ' ' + R.desc); }   // the receiving team's return
    } else if (S.kind === 'pat') {
      if (R.good) this.score(off, 1); this.log(G.teams[off].abbr + ' PAT ' + (R.good ? 'good' : 'no good')); this.afterTry(off);
    } else if (S.kind === 'fg') {
      if (R.good) { this.score(off, 3); this.log(G.teams[off].abbr + ' ' + R.desc); G.kicking = off; G.phase = 'kickoff'; if (G.ot && GAMEFLOW.rules(G.level).otType !== 'nfl') { G.phase = 'call'; this.otPossEnd(off); } }
      else { this.log(G.teams[off].abbr + ' ' + R.desc); this.give(def, Math.max(20, 100 - (S.los - 7))); G.phase = 'call'; }
    } else if (wasTwo) {
      const tp = GAMEFLOW.tryPoints(G.flow || GAMEFLOW.create(G.level), 'two', R); if (tp.off) this.score(off, 2); if (tp.def) { this.score(def, tp.def); this.log(G.teams[def].abbr + ' returns the try for 2'); }
      this.log(G.teams[off].abbr + ' 2-PT ' + (tp.off ? 'GOOD' : 'FAILED')); this.afterTry(off);
    } else this.applyScrimmage(R, off, def);
    // clock
    const scrim = S.kind === 'scrimmage' && !wasTwo;
    if (scrim) {
      const stop = R.type === 'inc' || R.turnover || R.td || R.defTD || R.safety || R.type === 'penalty' || (R.type === 'oob' && (G.level === 'college' || this.late())) || G.phase !== 'call';
      G.clockRunning = !stop;
      G.burnPending = G.clockRunning;   // the huddle / walk-up burns clock when the next snap is set up (tempo decides how much)
    }
    // two-minute warning (NFL)
    if (G.level === 'nfl' && (G.q === 2 || G.q === 4) && G.clock <= 120 && !G.warned[G.q]) { G.warned[G.q] = true; if (G.clock > 0) { G.clock = Math.min(G.clock, 120); G.clockRunning = false; this.toastAll('⏱ TWO-MINUTE WARNING'); } }
    if (scrim) this.injuries(S, off, def);
    this.tickInjuries();
    if (G.clock <= 0 && !['pat', 'two', 'over'].includes(G.phase) && !(G.ot && GAMEFLOW.rules(G.level).otType !== 'nfl')) this.endQuarter();
    this.send({ t: 'result', R: this.slimR(R), G }); this.renderBug();
    this.showResult(this.slimR(R), () => this.maybeReplay(R, () => { if (!this.ended) { this.S = null; this.nextPhase(); } }));
  },
  slimR(R) { return { desc: R.desc, td: R.td, defTD: R.defTD, turnover: R.turnover, yards: R.yards, kind: R.kind, good: R.good, retTD: R.retTD, safety: R.safety, type: R.type, conv: R.conv || null }; },
  late() { const G = this.G; return (G.q === 2 && G.clock <= 120) || (G.q >= 4 && G.clock <= 300); },
  score(side, n) { this.G.score[side] += n; this.renderBug(); },
  afterTry(side) {
    const G = this.G; G.kicking = side; G.phase = 'kickoff'; G.patTwo = false; G.tryChecked = false;
    if (G.ot && GAMEFLOW.rules(G.level).otType !== 'nfl') { G.phase = 'call'; this.otPossEnd(side); }   // college / HS: the possession is over
  },
  applyScrimmage(R, off, def) {
    const G = this.G, T = G.teams, before = G.ballOn;
    if (R.type === 'penalty' && R.enf) {
      const e = R.enf, by = R.pen && R.pen.fouls.find((f) => f.name === R.penalty), side = by ? (by.by === 'O' ? off : def) : (R.penYds < 0 ? off : def);
      G.stats[side].pen = (G.stats[side].pen || 0) + 1; this.log(R.desc);
      if (e.possChange) { this.log('Turnover on downs'); this.give(def, 100 - Math.round(e.ballOn)); G.phase = 'call'; return; }
      G.ballOn = U.clamp(Math.round(e.ballOn), 1, 99);
      if (e.firstDown) { G.down = 1; G.toGo = Math.min(10, 100 - G.ballOn); G.mark = G.ballOn + G.toGo; } else { G.down = U.clamp(e.down, 1, 4); G.toGo = Math.max(1, G.mark - G.ballOn); }
      G.phase = 'call'; return;
    }
    if (R.type === 'penalty') {
      let py = R.penYds == null ? 5 : R.penYds;
      if (py > 0 && G.ballOn + py >= 100) py = Math.floor((100 - G.ballOn) / 2);
      if (py < 0 && G.ballOn + py <= 0) py = -Math.floor(G.ballOn / 2);
      G.ballOn = U.clamp(G.ballOn + py, 1, 99);
      if (R.autoFirst || G.ballOn >= G.mark) { G.down = 1; G.toGo = Math.min(10, 100 - G.ballOn); G.mark = G.ballOn + G.toGo; }
      else { G.toGo = G.mark - G.ballOn; if (R.lossOfDown) { G.down++; if (G.down > 4) { this.log('Turnover on downs'); this.give(def, 100 - G.ballOn); } } }
      G.stats[py >= 0 ? def : off].pen = (G.stats[py >= 0 ? def : off].pen || 0) + 1;
      this.log(R.desc); G.phase = 'call'; return;
    }
    if (R.td) { this.score(off, 6); this.log(T[off].abbr + ' TOUCHDOWN' + (R.pen ? ' · ' + R.desc : '')); if (R.kickPen) G.koAdj = { team: off, yds: R.kickPen.against === (R.kickPen.scorer || 'O') ? -15 : 15 }; G.phase = 'pat'; return; }
    if (R.defTD && G.ot && GAMEFLOW.otDefScore(G.flow, 'defTD')) { this.score(def, 6); this.log(T[def].abbr + ' ' + R.desc + ' · wins it in overtime'); G.phase = 'over'; return; }
    if (R.defTD) { this.score(def, 6); this.log(T[def].abbr + ' ' + R.desc); G.poss = def; G.phase = 'pat'; return; }
    if (R.safety && G.ot) {
      this.score(def, 2); const nfl = GAMEFLOW.rules(G.level).otType === 'nfl';
      const end = nfl ? GAMEFLOW.otScore(G.flow, G.score, ['A', 'B'], def, 'safety', !Object.keys(G.flow.otHad).length).over : GAMEFLOW.otDefScore(G.flow, 'safety');
      if (end) { this.log('SAFETY · ' + T[def].abbr + ' wins it in overtime'); G.phase = 'over'; return; }
      this.log('SAFETY · ' + T[def].abbr + ' +2'); G.kicking = off; G.phase = 'kickoff'; return;
    }
    if (R.safety) { this.score(def, 2); this.log('SAFETY · ' + T[def].abbr + ' +2'); G.kicking = off; G.phase = 'kickoff'; return; }
    if (R.turnover) { this.log(T[off].abbr + ' ' + R.desc); this.give(def, R.touchback ? 20 : 100 - Math.round(R.endX)); G.phase = 'call'; return; }
    G.ballOn = U.clamp(Math.round(R.endX), 1, 99);
    this.log(T[off].abbr + ' · ' + (R.desc || '').toLowerCase());
    if (G.ballOn >= G.mark) { G.down = 1; G.toGo = Math.min(10, 100 - G.ballOn); G.mark = G.ballOn + G.toGo; G.stats[off].fd = (G.stats[off].fd || 0) + 1; }
    else { G.down++; G.toGo = G.mark - G.ballOn; if (G.down > 4) { this.log('Turnover on downs'); this.give(def, 100 - G.ballOn); } }
    if (R.enf && R.enf.post) { const e = R.enf; if (e.possChange) { this.give(def, 100 - Math.round(e.ballOn)); } else { G.ballOn = U.clamp(Math.round(e.ballOn), 1, 99); if (e.firstDown) { G.down = 1; G.toGo = Math.min(10, 100 - G.ballOn); G.mark = G.ballOn + G.toGo; } else { G.down = U.clamp(e.down, 1, 4); G.toGo = Math.max(1, G.mark - G.ballOn); } } }
    if (R.endY != null) G.hashY = U.clamp(R.endY, -PHY.HASH, PHY.HASH);
    G.phase = 'call';
  },
  teamStats(S, R, off, def) {
    if (S.kind !== 'scrimmage' || R.type === 'penalty') return;
    const st = this.G.stats[off], ds = this.G.stats[def], y = R.yards || 0;
    if (S.thrown && !(S.pass && S.pass.away)) { st.att = (st.att || 0) + 1; if (S.caught && S.caught.team === 'O') { st.comp = (st.comp || 0) + 1; st.pass = (st.pass || 0) + y; if (R.td) st.ptd = (st.ptd || 0) + 1; } if (S.intBy) { st.int = (st.int || 0) + 1; ds.ints = (ds.ints || 0) + 1; } }
    else if (R.sack) { st.sk = (st.sk || 0) + 1; ds.sacks = (ds.sacks || 0) + 1; }
    else if (!S.thrown) { st.ra = (st.ra || 0) + 1; st.rush = (st.rush || 0) + y; if (R.td) st.rtd = (st.rtd || 0) + 1; }
    if (S.ev.fumbleBy && R.turnover && !S.intBy) st.fum = (st.fum || 0) + 1;
    st.yds = (st.yds || 0) + (R.turnover ? 0 : y); st.plays = (st.plays || 0) + 1;
  },
  // ------------------------------------------------------------------ injuries
  INJ: [['ankle', 0.4, 6], ['hamstring', 0.25, 14], ['shoulder', 0.15, 999], ['knee', 0.1, 999], ['concussion', 0.1, 999]],
  injuries(S, off, def) {
    const G = this.G;
    for (const [side, team] of [[off, 'O'], [def, 'D']]) {
      if (!U.chance(0.012)) continue;
      const cand = S.P.filter((p) => p.team === team && !p.isUser && p.role !== 'K' && (p.slot !== 'QB' || U.chance(0.15)));
      const p = U.pick(cand); if (!p) continue;
      let r = Math.random(), it = this.INJ[0]; for (const x of this.INJ) { if ((r -= x[1]) <= 0) { it = x; break; } }
      const out = it[2], pos = p.slot === 'QB' ? 'QB' : p.role;
      G.inj.push({ side, unit: team, pos, num: p.num, name: p.name || '', type: it[0], out });
      this.toastAll(`🚑 ${G.teams[side].abbr} #${p.num} ${p.name || pos} · ${it[0]} · ${out >= 999 ? 'out for the game' : out > 8 ? 'out a while' : 'back soon'}`);
      this.log(`Injury: ${G.teams[side].abbr} #${p.num} ${pos} (${it[0]})`);
    }
  },
  tickInjuries() { for (const x of this.G.inj) if (x.out > 0 && x.out < 999) x.out--; },
  // ------------------------------------------------------------------ punt / onside (simulated, your timing decides it)
  punt(c) {
    const G = this.G, off = G.poss, def = this.other(off), T = G.teams[off], D = G.teams[def];
    const pw = U.clamp(c.power || 0.7, 0, 1), ac = U.clamp(c.acc || 0.5, 0, 1);
    let dist = Math.round(28 + pw * 22 * (T.st / 85) + U.gauss() * 3 - Math.abs(ac - 0.5) * 30);
    if (Math.abs(ac - 0.5) > 0.42) { dist = U.randi(12, 25); this.toastAll('SHANKED!'); }
    let land = G.ballOn + dist, ret = 0, desc;
    if (land >= 100) { desc = 'PUNT · TOUCHBACK'; this.give(def, 20); }
    else {
      const fair = land >= 88 || U.chance(0.3 + (pw > 0.85 ? 0.2 : 0));
      if (!fair) { ret = Math.round(U.clamp(6 + (D.st - T.st) * 0.4 + U.gauss() * 6, -2, 40)); if (U.chance(0.012 * (D.st / T.st))) ret = 100; }
      if (ret >= 100 - (100 - land)) { this.log(D.abbr + ' PUNT RETURN TD'); this.score(def, 6); G.poss = def; G.phase = 'pat'; desc = 'PUNT RETURNED FOR A TOUCHDOWN!'; this.afterSim(desc); return; }
      desc = `PUNT ${dist} YDS · ${fair ? 'FAIR CATCH' : 'RETURN ' + ret}`; this.give(def, 100 - land + ret);
    }
    this.log(T.abbr + ' ' + desc); G.phase = 'call'; G.clock = Math.max(0, G.clock - 8); this.afterSim(desc);
  },
  onside() {
    const G = this.G, k = G.kicking, r = this.other(k), got = U.chance(0.12 + (G.teams[k].st - G.teams[r].st) * 0.005);
    const desc = got ? 'ONSIDE KICK RECOVERED BY ' + G.teams[k].abbr + '!' : 'ONSIDE KICK · ' + G.teams[r].abbr + ' RECOVERS';
    if (got) this.give(k, G.kickFrom + 11); else this.give(r, 100 - (G.kickFrom + 11));
    this.log(desc); G.phase = 'call'; this.afterSim(desc);
  },
  afterSim(desc) {
    const G = this.G; this.tickInjuries(); if (G.clock <= 0 && G.phase === 'call') this.endQuarter();
    const R = { desc, kind: 'sim' }; this.send({ t: 'result', R, G }); this.renderBug();
    this.showResult(R, () => this.nextPhase());
  },
  // ------------------------------------------------------------------ quarters, halftime, overtime
  endQuarter() {
    const G = this.G, F = G.flow || (G.flow = GAMEFLOW.create(G.level));
    if (G.ot) {   // only the NFL's OT has a clock
      if (GAMEFLOW.rules(G.level).otType !== 'nfl') return;
      const r = GAMEFLOW.otClockOut(F, G.score, ['A', 'B']); if (r.over) return this.otOver(r); return this.otPlan(r.plan);
    }
    G.q++;
    if (G.q === 3) { G.clock = G.qlen; G.kicking = G.openRecv; G.phase = 'kickoff'; G.to = { A: 3, B: 3 }; this.log('— HALFTIME —'); this.toastAll('HALFTIME'); return; }
    if (G.q === 5) {   // v34: overtime by the level's rules (GAMEFLOW)
      const plan = GAMEFLOW.endOfRegulation(F, G.score, ['A', 'B'], U.chance(0.5) ? 'A' : 'B');
      if (plan.final) { G.phase = 'over'; this.log('FINAL'); return; }
      return this.otPlan(plan);
    }
    G.clock = G.qlen; this.log('— END OF Q' + (G.q - 1) + ' —');
  },
  otPlan(plan) {
    const G = this.G, T = G.teams; G.ot = plan.ot; G.q = 4 + plan.ot; G.to = { A: plan.timeouts, B: plan.timeouts }; G.tryChecked = false; G.patTwo = false; this.toastAll(plan.ot > 1 ? 'OVERTIME ' + plan.ot : 'OVERTIME');
    if (plan.mode === 'kickoff') {
      const recv = plan.receive || 'A'; G.flow.otFirst = G.flow.otFirst || recv; G.clock = plan.clock; G.poss = recv; G.kicking = this.other(recv); G.otSide = recv; G.phase = 'kickoff';
      this.log('OVERTIME · ' + T[recv].abbr + ' receives · ' + Math.round(plan.clock / 60) + ':00 period'); return;
    }
    G.clock = 0; this._otGive = true; this.give(plan.first, plan.start); this._otGive = false; G.otSide = plan.first;
    G.phase = plan.mode === 'shootout' ? 'two' : 'call';
    this.log('OVERTIME' + (plan.ot > 1 ? ' ' + plan.ot : '') + ' · ' + T[plan.first].abbr + (plan.mode === 'shootout' ? ' · 2-point plays' : ' ball at the ' + (100 - plan.start)));
  },
  otOver(r) { const G = this.G; G.phase = 'over'; this.log(r.tie ? 'FINAL · TIE' : 'FINAL / OT'); },
  // a possession in OT ended (GAMEFLOW decides: game over, the other team's turn, or the next period)
  otPossEnd(side) {
    const G = this.G, F = G.flow; side = side || G.otSide || G.poss;
    const r = GAMEFLOW.otPossEnd(F, G.score, ['A', 'B'], side);
    if (r.over) return this.otOver(r);
    if (GAMEFLOW.rules(G.level).otType === 'nfl') return;   // NFL: play goes on (kickoff after a score, takeover after a turnover)
    if (r.plan) return this.otPlan(r.plan);
    this._otGive = true; this.give(r.next, r.start); this._otGive = false; G.otSide = r.next; G.phase = F.shootout ? 'two' : 'call';
  },

  // ------------------------------------------------------------------ guest: mirror the host's play
  guestStart(setup, G) {
    this.G = G; cancelAnimationFrame(this.raf); stopIdle(this); REPLAY.stop();
    this.S = createPlay(setup); this.S.mirror = true; this.frame = null; this.meta = null; this.onState(); REPLAY.begin(this.S);
    const S = this.S; let last = performance.now(); RN.follow(S, 0, true);
    this.flash(setup.kind === 'scrimmage' ? setup.play.name.toUpperCase() : setup.kind.toUpperCase());
    const loop = (now) => {
      if (this.S !== S || this.ended) return;
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (IN.p('Escape')) { IN.flush(); return this.confirmLeave(); }
      if (IN.p('KeyO')) CAMUI.cycle((RN.meOf(this.S || S) || { team: 'O' }).team);
      this.sendInput();
      this.applyFrame(S, dt); if (S.phase === 'live' || S.phase === 'pre') REPLAY.record(S, dt);
      RN.follow(S, dt); RN.draw(S, this.fieldInfo());
      if ((this._bt = (this._bt || 0) + dt) > 0.25) { this._bt = 0; this.renderBug(); }
    };
    this.raf = requestAnimationFrame(loop);
  },
  sendInput() {
    if (this.mon && this.mon.state === 'interrupted') { IN.flush(); return; }
    const d = IN.held(), p = Object.keys(IN.pr), r = Object.keys(IN.rl), key = d.join(',');
    if (p.length || r.length || key !== this._lastDown) { this.send({ t: 'in', d, p, r }); this._lastDown = key; }
    IN.flush();
  },
  applyFrame(S, dt) {
    const f = this.frame, m = this.meta; if (!f) return;
    // between frames (30/s direct, ~18/s relay, vs. a 60+ Hz display) glide everyone, the ball and the play clock along
    // so motion stays smooth; v31: in every transport (direct links used to hold each frame for two refreshes), capped
    // at 0.12 s past the last frame so a stalled link freezes instead of drifting
    if (f === this._lastF) {
      if (dt && (this._xT = (this._xT || 0) + dt) <= 0.12) {
        for (const p of S.P) if (!p.down && !p.eng) { p.x += p.vx * dt; p.y += p.vy * dt; }
        const b = S.ball, v = this._bv; if (v && b.st !== 'held' && b.st !== 'dead' && b.st !== 'tee' && b.st !== 'snap') { b.x += v[0] * dt; b.y += v[1] * dt; b.z = Math.max(0, b.z + v[2] * dt); }
        if (S.phase === 'live') S.t += dt;
      }
      return;
    }
    this._lastF = f; const ft = performance.now(), fdt = this._fT ? (ft - this._fT) / 1000 : 0; this._fT = ft; this._xT = 0;
    const P = S.P; if (f.length < P.length * 10 + 8) return;
    { const o = P.length * 10, pb = this._bp; this._bv = pb && fdt > 0.005 && fdt < 0.2 && pb[3] === f[o + 4] ? [(f[o] - pb[0]) / fdt, (f[o + 1] - pb[1]) / fdt, (f[o + 2] - pb[2]) / fdt] : null; this._bp = [f[o], f[o + 1], f[o + 2], f[o + 4]]; }
    for (let k = 0; k < P.length; k++) { const p = P[k], o = k * 10; p.x = f[o]; p.y = f[o + 1]; p.z = f[o + 2]; p.vx = f[o + 3]; p.vy = f[o + 4]; p.anim = f[o + 5]; p.down = f[o + 6] > 0; if (p.down) p.pose = ['back', 'stomach', 'side', 'sit', 'knee', 'partial'][Math.round(f[o + 6]) - 1] || 'side'; p.face = [f[o + 7], f[o + 8]]; p.eng = f[o + 9] > 0 ? p.eng || {} : null; }
    const o = P.length * 10, b = S.ball; b.x = f[o]; b.y = f[o + 1]; b.z = f[o + 2]; b.spin = f[o + 3];
    b.st = ['dead', 'held', 'air', 'loose', 'snap', 'tee', 'lat'][f[o + 4]] || 'dead';
    const ci = f[o + 5]; S.carrier = ci >= 0 ? P[ci] : null; if (b.st === 'held') b.holder = S.carrier;
    this.G.clock = f[o + 6]; this.playClock = f[o + 7]; if (f.length > P.length * 10 + 8) S.t = f[o + 8];
    if (m) {
      S.phase = m.ph; S.thrown = !!m.th;
      if (m.u) { for (const p of P) p.isUser = false; for (const [i, c] of m.u) { if (P[i]) { P[i].isUser = true; P[i].ctl = c; } } S.user = P.find((p) => p.isUser && p.ctl === 'B') || S.user; }
      if (m.cel) { for (const p of P) { p.celeb = null; } for (const [i, c, k, a] of m.cel) if (P[i]) { P[i].celeb = c || null; P[i].celebK = k; if (a) P[i].ast = a; } }
      if (m.land) S.pass = { land: { x: m.land[0], y: m.land[1] }, t0: m.land[2], T: m.land[3], target: null, tried: new Set(), prev: {} }; else if (!S.thrown) S.pass = null;
      if (m.k && S.kick) Object.assign(S.kick, m.k);
      S.flagObjs = m.fl ? m.fl.map((a) => ({ t0: a[0], fx: a[1], fy: a[2], fz: a[3], tx: a[4], ty: a[5], T: a[6], spin: a[7] })) : S.flagObjs && S.phase !== 'pre' ? S.flagObjs : [];
      if (m.act) { for (const p of P) { p.move = null; p.foulAct = null; p.pbu = null; p.bob = null; p.punchT = null; p.tkKind = null; } for (const a of m.act) { const q = P[a[0]]; if (!q) continue; q.move = a[1] || null; q.foulAct = a[2] || null; if (a[3] >= 0) q.foulT = a[3]; if (a[4]) q.pbu = { kind: a[4], t: a[5] }; q.bob = a[6] >= 0 ? a[6] : null; q.punchT = a[7] >= 0 ? a[7] : null; q.tkKind = a[8] || null; ['pumpT', 'statueT', 'fakeT', 'pushT', 'tushT', 'gaveT'].forEach((k, j) => { q[k] = a[9 + j] >= 0 ? a[9 + j] : null; }); } }
      if (m.tr) S.tr = { i: m.tr[0], done: !!m.tr[1], passer: P[m.tr[2]] || null };
      if (m.os && S.onside) { S.onside.far = !!m.os[0]; S.onside.touchR = !!m.os[1]; S.onside.kicked = !!m.os[2]; }
      S.lat = m.lat && P[m.lat[0]] && P[m.lat[1]] ? { from: P[m.lat[0]], tgt: P[m.lat[1]], px: m.lat[2], py: m.lat[3], t0: m.lat[4], T: m.lat[5], toss: !!m.lat[6], tried: new Set() } : null;
      if (m.st != null) S.t = m.st;
      S.cm = m.cm ? { owner: P[m.cm.o] || null, tg: P[m.cm.g], tArr: m.cm.a, open: m.cm.op, q: m.cm.q, off: m.cm.off } : null;
      for (const t of m.msg || []) if (/INTERCEPT|TOUCHDOWN|SACK|SWITCH|BROKEN|CAUGHT|JUKE|SPIN|TRUCK|HURDLE/.test(t)) this.flash(t);
      for (const e of m.sfx || []) AUDIO.play(e);
      m.msg = []; m.sfx = [];
    }
  },

  // ------------------------------------------------------------------ shared UI
  mySide() { return this.role === 'host' ? 'A' : 'B'; },
  onState() {
    const G = this.G; if (!G) return; this.renderBug();
    if (G.phase === 'over') return this.final();
    if (G.phase === 'live' || G.phase === 'result') { document.getElementById('presnap').classList.add('hidden'); return; }
    const key = [G.phase, G.playN, G.down, G.ballOn, G.poss, G.q].join('|');
    if (key !== this._key) { this._key = key; this._sent = null; this._tab = null; }
    if (this.S && !this.live) { if (this.role === 'guest') cancelAnimationFrame(this.raf); this.S = null; }
    if (!this.S && !this._idle) this.startIdle();
    if (G.phase === 'coin' && G.coin && G.coin.res && this._coinShown !== G.coin.id) { this._coinShown = G.coin.id; document.getElementById('presnap').classList.add('hidden'); return COINFX.play(G, () => this.G && this.onState()); }
    if (COINFX.busy) return;
    this.callPanel();
  },
  startIdle() {
    stopIdle(this); if (!this.G) return;
    // between plays: show the field at the current spot
    const G = this.G, fake = createPlay(Object.assign(this.mkSetupSafe(), {}));
    let last = performance.now(); RN.follow(fake, 0, true);
    const loop = (now) => { this._idle = requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1000); last = now; RN.follow(fake, dt); RN.draw(fake, this.fieldInfo()); if (this.role === 'guest') this.sendInput(); };
    this._idle = requestAnimationFrame(loop);
  },
  mkSetupSafe() {
    const G = this.G, off = G.phase === 'kickoff' ? G.kicking : G.poss, def = this.other(off), TO = G.teams[off], TD = G.teams[def];
    return { kind: 'scrimmage', los: G.phase === 'kickoff' ? G.kickFrom : G.ballOn, hashY: G.hashY, play: PLAYS[0], defCall: 'C3', user: { pos: 'QB', R: aiRatings(80, 'QB'), abil: '', num: 12, w: 220, stamina: 1, last: 'QB' },
      offR: TO.off, defR: TD.def, offCol: [TO.c1, TO.c2], defCol: [TD.c1, TD.c2], offUni: this.uni(TO, off === 'A'), defUni: this.uni(TD, def === 'A'), userSide: this.mySide() === off ? 'O' : 'D', firstDownX: G.mark, wind: { x: 0, y: 0 }, diff: { ai: 0, user: 0 }, level: G.level };
  },
  renderBug() {
    const G = this.G; if (!G) return; const T = G.teams, me = this.mySide();
    const team = (s) => `<div class="sb-team${G.poss === s ? ' has' : ''}" style="--tc:${T[s].c1}"><span class="sb-abbr">${T[s].abbr}${s === me ? '<small> YOU</small>' : ''}</span><span class="sb-score">${G.score[s]}</span>${G.poss === s ? '<i class="sb-poss"></i>' : ''}<i class="sb-to">${'<u></u>'.repeat(Math.max(0, (G.to || {})[s] == null ? 3 : G.to[s]))}${'<u class="x"></u>'.repeat(Math.max(0, 3 - ((G.to || {})[s] == null ? 3 : G.to[s])))}</i></div>`;
    const dd = G.phase === 'kickoff' ? 'KICKOFF' : G.phase === 'pat' || G.phase === 'two' ? 'TRY' : U.ord(G.down).toUpperCase() + ' & ' + (G.mark >= 100 ? 'GOAL' : G.toGo);
    const spot = G.ballOn === 50 ? '50' : G.ballOn < 50 ? T[G.poss].abbr + ' ' + G.ballOn : T[this.other(G.poss)].abbr + ' ' + (100 - G.ballOn);
    document.getElementById('scorebug').innerHTML = `${team('B')}${team('A')}<div class="sb-q">${G.ot ? 'OT' : U.ord(Math.min(G.q, 4)).toUpperCase()}<b id="sbClock">${U.clock(Math.ceil(G.clock))}</b></div><div class="sb-dd">${dd}<small>${spot}</small></div>`;
    const pc = document.getElementById('playclock');
    if (this.S && this.S.phase === 'pre' && this.S.kind === 'scrimmage') { pc.classList.remove('hidden'); pc.textContent = Math.max(0, Math.ceil(this.playClock || 0)); pc.classList.toggle('low', (this.playClock || 0) < 6); } else pc.classList.add('hidden');
  },
  flash(t) { const el = document.getElementById('flash'); el.textContent = t; el.classList.remove('hidden'); clearTimeout(this._fl); this._fl = setTimeout(() => el.classList.add('hidden'), 1400); },
  showResult(R, done) {
    const el = document.getElementById('banner'), ev = SCOREEV.classify(R), conv = !!R.conv, big = R.td || R.defTD || R.turnover || R.retTD || R.safety || (conv && ev !== 'two_fail');
    el.innerHTML = `<div class="bn ${big ? 'big' : ''}${conv ? ' conv ' + (ev === 'two_fail' ? 'fail' : 'good') : ''}"><b>${U.esc(R.desc || '')}</b></div>`; el.classList.remove('hidden');
    if (AUDIO.say) { const L = SCOREEV.call(ev); if (conv || SCOREEV.isTD(ev)) AUDIO.say(L[0] || 'Touchdown!', false, 2); }
    setTimeout(() => { el.classList.add('hidden'); done && done(); }, big ? 2200 : 1300);
  },
  // the play-call screen, from this player's side of the ball
  callPanel() {
    const G = this.G, me = this.mySide(), need = this.needs(me), el = document.getElementById('presnap'), T = G.teams;
    const mine = this.role === 'host' ? this.choices && this.choices[me] : this._sent;
    const top = `<div class="ps-top"><div><div class="ps-dd">${G.phase === 'coin' ? 'COIN TOSS' : G.phase === 'kickoff' ? 'KICKOFF' : G.phase === 'pat' || G.phase === 'two' ? 'TRY' : U.ord(G.down).toUpperCase() + ' & ' + (G.mark >= 100 ? 'GOAL' : G.toGo)}</div><div class="ps-spot">${T.B.abbr} ${G.score.B} · ${T.A.abbr} ${G.score.A} · ${G.ot ? 'OT' : 'Q' + Math.min(4, G.q)} ${U.clock(Math.ceil(G.clock))}</div></div>`;
    let body = '', title = '';
    const toBtn = G.clockRunning && G.to[me] > 0 ? `<button data-to="1">TIMEOUT (${G.to[me]})</button>` : '';
    if (need === 'wait' || mine) { title = mine ? 'LOCKED IN' : 'OPPONENT IS DECIDING'; body = `<div class="mp-wait"><i></i><i></i><i></i></div>`; }
    else if (need === 'coinCall') { title = 'COIN TOSS · CALL IT'; body = `<div class="ps-grid"><button class="pcard" data-c='{"k":"coin","call":"heads"}'><b>HEADS</b><span>Call it in the air</span></button><button class="pcard" data-c='{"k":"coin","call":"tails"}'><b>TAILS</b><span>Call it in the air</span></button></div>`; }
    else if (need === 'coinPick') { title = 'YOU WON THE TOSS'; body = `<div class="ps-grid"><button class="pcard" data-c='{"k":"coinPick","pick":"recv"}'><b>RECEIVE</b><span>Ball first</span></button><button class="pcard" data-c='{"k":"coinPick","pick":"defer"}'><b>DEFER</b><span>Kick now · ball to open the 2nd half</span></button></div>`; }
    else if (need === 'ko') { title = 'YOUR KICKOFF'; const ok = (d, n, s) => `<button class="pcard" data-c='{"k":"ko","onside":1,"dir":${d}}'><b>${n}</b><span>${s}</span></button>`;
      body = `<div class="ps-grid"><button class="pcard" data-c='{"k":"ko"}'><b>KICK DEEP</b><span>${(typeof TOUCH !== 'undefined' && TOUCH.active) ? 'Aim with the stick · KICK, POWER, AIM' : 'Aim A/D · Space ×3'}</span></button>${ok(-1, 'ONSIDE · LEFT', 'Bunched left · big hop to the sideline')}${ok(0, 'ONSIDE · POP', 'High pop-up over the front line')}${ok(1, 'ONSIDE · RIGHT', 'Bunched right · big hop to the sideline')}</div><div class="ps-note">Onside: you kick it live (aim, power, accuracy). Your team can only recover it after it goes 10 yards or they touch it.</div>`; }
    else if (need === 'ret') { title = 'KICK RETURN'; body = `<div class="ps-grid st">${RET_CALLS.map((c) => `<button class="pcard" data-c='{"k":"ret","ret":"${c.id}"}'><b>${c.name}</b><span>${c.tag}</span></button>`).join('')}</div><p class="ps-hint">You control the returner · V: take a knee in the end zone</p>`; }
    else if (need === 'pat') { title = 'TRY'; body = `<div class="ps-grid"><button class="pcard" data-c='{"k":"xp"}'><b>EXTRA POINT</b><span>Kick it</span></button><button class="pcard" data-c='{"k":"two"}'><b>GO FOR 2</b><span>Pick a play</span></button></div>`; }
    else if (need === 'off' || need === 'off2') { title = need === 'off2' ? '2-POINT TRY' : 'YOUR CALL'; body = this.offCards(need === 'off2'); }
    else if (need === 'def') { title = 'DEFENSE'; body = this.defCards(); }
    el.innerHTML = `${top}<div class="ps-title"><b>${title}</b></div></div>${body}<div class="ps-log">${G.log.slice(-3).map((l) => '<div>' + l + '</div>').join('')}</div><div class="ps-actions">${toBtn}${this.lastRec ? '<button data-rpl="1">REPLAY LAST PLAY</button>' : ''}<button data-leave="1">LEAVE</button></div>`;
    el.classList.remove('hidden');
    el.onclick = (e) => {
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      if (b.dataset.leave) return this.confirmLeave();
      if (b.dataset.rpl) return this.replayLast();
      if (b.dataset.to) return this.decide({ k: 'to' });
      if (b.dataset.tab) { this._tab = b.dataset.tab; return this.callPanel(); }
      if (b.dataset.flip) { this._flip = !this._flip; return this.callPanel(); }
      if (b.dataset.slot) { this._slot = b.dataset.slot; return this.callPanel(); }
      if (b.dataset.pr) { this._pr = b.dataset.pr; return this.callPanel(); }
      if (b.dataset.hurry != null) { this._hurry = b.dataset.hurry === '1'; return this.callPanel(); }
      if (DEFART.click(this._dst = this._dst || { form: 'NICKEL', cat: 'zone', adj: {} }, b)) return this.callPanel();
      if (b.dataset.c) return this.decide(JSON.parse(b.dataset.c));
      if (b.dataset.play) return this.decide({ k: 'play', id: b.dataset.play, flip: this._flip ? 1 : 0 });
      if (b.dataset.def) { const st = this._dst || {}; return this.decide({ k: 'def', id: b.dataset.def, slot: this._slot || 'LB2', pr: this._pr || 'PRM', form: st.form || 'NICKEL', adj: st.adj || {} }); }
    };
  },
  decide(c) {
    if (['play', 'fg', 'punt'].includes(c.k)) c.hurry = this._hurry ? 1 : 0;
    if (c.k !== 'to') this._sent = c;
    if (this.role === 'host') this.choice('A', c); else { this.send({ t: 'choice', c, id: MPLINK.cid(this.link || (this.link = {})) }); this.callPanel(); }
  },
  artSetup(p) { const s = this.mkSetupSafe(); s.play = p; s.los = 30; s.hashY = 0; return s; },
  offCards(two) {
    const G = this.G, me = this.mySide(), LG = this.lockG(me), tab = this._tab || 'pass';
    const fg4 = !two && (G.down === 4 || (this.late() && G.clock <= 30)) && 100 - G.ballOn + 17 <= 62;
    const tabs = `<div class="ps-tabs">${[['pass', 'PASS'], ['run', 'RUN'], ['pa', 'PLAY ACTION'], ['screen', 'SCREEN'], ['short', 'SHORT YDG'], ['trick', 'TRICK'], ['situ', this.kneelOK(me) ? 'SITUATION ★' : null], ['goal', two || G.ballOn >= 90 ? 'GOAL LINE' : null]].filter((t) => t[1]).map(([k, n]) => `<button class="${tab === k ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('')}<button class="flipb ${this._flip ? 'on' : ''}" data-flip="1">⇄ FLIP</button></div>`;
    const ST = !two && G.down === 4 ? `<div class="ps-grid st">${fg4 ? `<button class="pcard" data-c='{"k":"fg"}'><b>FIELD GOAL</b><span>${100 - G.ballOn + 17} yds</span></button>` : ''}<button class="pcard" data-c='{"k":"punt"}'><b>PUNT</b><span>Live · aim, power, accuracy</span></button></div>` : (fg4 ? `<div class="ps-grid st"><button class="pcard" data-c='{"k":"fg"}'><b>FIELD GOAL</b><span>${100 - G.ballOn + 17} yds</span></button></div>` : '');
    const list = PLAYS.filter((p) => (tab === 'pa' ? (p.cat === 'pa' || p.cat === 'rpo') : p.cat === tab) && (!p.hail || PLAYLOCK.hailOK(G)) && (!two || p.st !== 'punt'));
    const cards = list.map((p0) => { const p = this._flip ? PLAYLOCK.flipped(p0) : p0, lk = two ? null : PLAYLOCK.reason(LG, p0); return `<button class="pcard art ${lk ? 'locked' : ''}" ${lk ? 'disabled' : ''} data-play="${p0.id}"><svg class="rsvg" viewBox="0 0 120 64">${MATCH.routeArt(p, 0, false, (q) => this.artSetup(q))}</svg><b class="pname">${p.name}</b><span>${(FORMATIONS[p.form] || {}).name}</span>${lk ? `<em class="lockb">🔒 ${lk}</em>` : ''}</button>`; }).join('');
    const tempo = two ? '' : `<div class="ps-tabs tempo-row"><span>TEMPO</span><button class="${this._hurry ? '' : 'on'}" data-hurry="0">HUDDLE${G.chew ? ' · CHEW CLOCK' : ''}</button><button class="${this._hurry ? 'on' : ''}" data-hurry="1">NO-HUDDLE</button>${G.burnPending && G.down <= 4 ? `<button class="spikeb" data-c='{"k":"spike"}'>⏱ SPIKE${G.down >= 4 ? ' (4TH DOWN!)' : ''}</button>` : ''}<em class="clk-note">${G.burnPending ? (this._hurry ? 'Clock running · no-huddle snap ≈ 7 s' : G.chew ? 'Clock running · Chew Clock runs it down ≈ 28 s' : 'Clock running') : 'Clock stopped'}</em></div>`;
    if (tab === 'trick' || tab === 'short' || tab === 'situ') return `${ST}${tempo}${tabs}${this.specialCards(tab, two, LG)}`;
    return `${ST}${tempo}${tabs}<div class="ps-grid" id="psGrid">${cards}</div>`;
  },
  // v30: victory formation is offered only when kneeling actually ends it: ahead, the clock in your hands
  kneelOK(side) {
    const G = this.G; if (!G || G.phase === 'two' || G.poss !== side) return false;
    const lead = G.score[side] - G.score[this.other(side)], half = G.q === 2 || G.q >= 4;
    return half && G.clock <= 150 && (G.q === 2 ? lead >= 0 : lead > 0) && G.down <= 4;
  },
  // trick / short-yardage / situation playsheet: bigger cards with the diagram, the formation, the exchange count and risk,
  // what each man does, and the sequence — kept out of the standard tabs
  specialCards(tab, two, LG) {
    const G = this.G, flip = this._flip, lst = MP_PLAYS.filter((p) => p.cat === tab).concat(tab === 'trick' ? PLAYS.filter((p) => p.cat === 'trick') : tab === 'short' ? PLAYS.filter((p) => ['sneak', 'gl_qbsneak', 'dive'].includes(p.id)) : []);
    const cards = lst.map((p0) => {
      const p = flip ? PLAYLOCK.flipped(p0) : p0, lk = two ? (p0.kneel ? 'NOT ON A TRY' : null) : PLAYLOCK.reason(LG, p0) || (p0.kneel && !this.kneelOK(this.mySide()) ? 'LATE LEAD ONLY' : null);
      const risk = p0.risk ? `<em class="risk r-${p0.risk.toLowerCase()}">${p0.risk} RISK${p0.exch ? ' · ' + p0.exch + ' EXCHANGE' + (p0.exch > 1 ? 'S' : '') : ''}</em>` : '';
      const asg = p0.assign ? `<ul class="asg">${Object.entries(p0.assign).map(([s, t]) => `<li><b>${s}</b> ${U.esc(t)}</li>`).join('')}</ul>` : '';
      return `<button class="pcard art spc ${lk ? 'locked' : ''}" ${lk ? 'disabled' : ''} data-play="${p0.id}"><svg class="rsvg" viewBox="0 0 120 64">${MATCH.routeArt(p, 0, false, (q) => this.artSetup(q))}</svg><b class="pname">${p0.name}</b><span>${(FORMATIONS[p0.form] || {}).name || ''}</span>${risk}<p class="pdesc">${U.esc(p0.desc || '')}</p>${asg}${lk ? `<em class="lockb">🔒 ${lk}</em>` : ''}</button>`;
    }).join('');
    return `<div class="ps-grid spgrid" id="psGrid">${cards || '<div class="ps-note">Nothing here right now.</div>'}</div>`;
  },
  // Madden-style defensive playsheet: front, category tabs, real diagrams for every call, your player's job, adjustments
  defCards() {
    const st = this._dst = this._dst || { form: 'NICKEL', cat: 'zone', adj: {} }, slot = this._slot || 'LB2';
    const S0 = DEFART.build('C3', st.form, st.adj), slots = ['DE1', 'DT1', 'DT2', 'DE2', 'LB1', 'LB2', 'LB3', 'CB1', 'CB2', 'S1', 'S2'];
    const slotTabs = `<div class="ps-tabs dslot-row"><span>YOU</span>${slots.map((s) => { const p = S0 && S_get(S0, s, 'D'); return `<button class="${slot === s ? 'on' : ''}" data-slot="${s}">${p ? DEFART.label(S0, p) : s}</button>`; }).join('')}</div>`;
    const pr = this.G.down === 4 && this.G.phase === 'call' ? `<div class="ps-tabs pr-row"><span>IF THEY PUNT:</span>${PR_CALLS.map((c) => `<button class="${(this._pr || 'PRM') === c.id ? 'on' : ''}" data-pr="${c.id}" title="${c.tag}">${c.name.replace('Punt Return ', 'Return ')}</button>`).join('')}</div>` : '';
    const cards = DEF_CALLS.filter((d) => d.cat === st.cat).map((d) => DEFART.card(d, st.form, slot, st.adj)).join('');
    return `${pr}${DEFART.controls(st, slotTabs)}<div class="ps-grid dgrid">${cards}</div>`;
  },

  confirmLeave() { UI.modal(`<h2>LEAVE GAME?</h2><div class="choices"><button class="btn" data-m="stay">Keep playing</button><button class="btn ghost" data-m="leave">Leave</button></div>`, (m) => { UI.closeModal(); if (m === 'leave') this.leave(); }); },
  final() {
    stopIdle(this); cancelAnimationFrame(this.raf); const G = this.G, T = G.teams, me = this.mySide(), won = G.score[me] > G.score[this.other(me)];
    const row = (k, n) => `<tr><td>${G.stats.B[k] || 0}</td><th>${n}</th><td>${G.stats.A[k] || 0}</td></tr>`;
    document.getElementById('presnap').classList.add('hidden');
    UI.modal(`<div class="mp-final"><div class="kicker">${G.ot ? 'FINAL / OT' : 'FINAL'}</div><h2>${won ? 'YOU WIN' : 'YOU LOSE'}</h2>
      <div class="mp-fs"><div style="--c1:${T.B.c1}"><b>${T.B.abbr}</b><em>${G.score.B}</em></div><div style="--c1:${T.A.c1}"><b>${T.A.abbr}</b><em>${G.score.A}</em></div></div>
      <table class="mp-box">${row('yds', 'Total yards')}${row('pass', 'Passing')}${row('rush', 'Rushing')}${row('fd', 'First downs')}${row('int', 'INTs thrown')}${row('fum', 'Fumbles lost')}${row('sacks', 'Sacks')}${row('pen', 'Penalties')}${(G.stats.A.fakes || G.stats.B.fakes) ? row('fakes', 'Fakes called') + row('fakesOK', 'Fakes converted') : ''}</table>
      <div class="choices">${this.role === 'host' ? '<button class="btn gold" data-m="again">REMATCH</button>' : ''}<button class="btn ghost" data-m="leave">Leave</button></div></div>`, (m) => { UI.closeModal(); if (m === 'again') this.rematch(); else this.leave(); });
  },
  rematch() { if (this.role !== 'host') return; UI.closeModal(); this.inGame = false; stopIdle(this); UI.show('app'); this.pickShown = false; this.picks = {}; this.myPick = null; this.S = null; this.ended = false; if (!this.cpu) this.send({ t: 'welcome', level: this.level, qlen: this.qlen }); this.teamPick(); },
};
function stopIdle(M) { if (M._idle) cancelAnimationFrame(M._idle); M._idle = 0; }

// ---------------------------------------------------------------------- CPU coach (1 v CPU)
// Calls plays like a sensible coordinator: down & distance, field position, score and clock. It never peeks at
// your call. Its players run on the engine's normal AI.
const CPUC = {
  poke(MP) {
    clearTimeout(this._t); const G = MP.G; if (!G || MP.live || MP.ended || G.phase === 'over') return;
    const need = MP.needs(MP.cpu); if (need === 'wait' || MP.choices[MP.cpu]) return;
    this._t = setTimeout(() => { if (MP.G !== G || MP.live || MP.ended) return; const c = this.call(MP, need); if (c) MP.choice(MP.cpu, c); }, (need === 'coinPick' ? 3400 : 650) + Math.random() * 900);
  },
  call(MP, need) {
    const G = MP.G, me = MP.cpu, you = MP.other(me), diff = G.score[me] - G.score[you], late = G.q >= 4 && G.clock <= 240, endHalf = G.q === 2 && G.clock <= 60;
    if (need === 'coinCall') return { k: 'coin', call: U.chance(0.5) ? 'heads' : 'tails' };
    if (need === 'coinPick') return { k: 'coinPick', pick: U.chance(0.7) ? 'defer' : 'recv' };
    if (need === 'ko') { const os = late && diff < 0 && diff >= -16 && G.clock <= 150; return { k: 'ko', onside: os ? 1 : 0, dir: os ? U.pick([-1, 1, 1, 0]) : 0 }; }
    if (need === 'ret') return { k: 'ret', ret: U.pick(RET_CALLS).id };
    if (need === 'pat') return GAMEFLOW.cpuTry(G.flow || GAMEFLOW.create(G.level), { diff, q: G.q, clock: G.clock }) === 'two' ? { k: 'two' } : { k: 'xp' };   // v34 shared 2-point chart
    if (need === 'def') return this.def(MP);
    if (need === 'off' || need === 'off2') return this.off(MP, need === 'off2', diff, late, endHalf);
    return null;
  },
  off(MP, two, diff, late, endHalf) {
    const G = MP.G, toGoal = 100 - G.ballOn, fgYds = toGoal + 17, hurry = (late && diff < 0) || endHalf ? 1 : 0;
    if (!two && G.down === 4) {
      const must = late && diff < 0 && (diff < -3 || fgYds > 52);
      if (!must) {
        if (fgYds <= 52 && !(late && diff < -3)) return { k: 'fg', hurry };
        if (!(G.toGo <= 2 && G.ballOn >= 45) && !(G.toGo === 1 && G.ballOn >= 35)) return { k: 'punt', hurry };
      }
    }
    if (!two && endHalf && fgYds <= 50 && G.clock <= 8) return { k: 'fg', hurry: 1 };
    const LG = MP.lockG(MP.cpu), ok = (p) => !p.hail && p.st !== 'punt' && !p.fake && !(LG && PLAYLOCK.reason(LG, p));
    if (!two && MP.kneelOK(MP.cpu)) return { k: 'play', id: 'victory', flip: 0, hurry: 0 };   // up late: take a knee
    if (!two && G.toGo <= 1 && G.down >= 3 && Math.random() < 0.5) return { k: 'play', id: 'tush', flip: 0, hurry };
    if (!two && !late && Math.random() < 0.03) { const tl = MP_PLAYS.filter((p) => p.cat === 'trick' && !(LG && PLAYLOCK.reason(LG, p))); if (tl.length) return { k: 'play', id: U.pick(tl).id, flip: Math.random() < 0.5 ? 1 : 0, hurry }; }
    let cats;
    if (two || toGoal <= 5) cats = ['goal', 'run', 'pass', 'pa'];
    else if (hurry) cats = ['pass', 'pass', 'screen'];
    else if (G.toGo >= 8) cats = ['pass', 'pass', 'pass', 'pa', 'screen', 'run'];
    else if (G.toGo <= 3) cats = ['run', 'run', 'run', 'pa', 'pass', 'rpo'];
    else cats = ['run', 'pass', 'pass', 'pa', 'rpo', 'run'];
    if (late && diff < -8 && G.clock < 30 && toGoal > 45 && PLAYLOCK.hailOK && PLAYLOCK.hailOK(G)) { const h = PLAYS.find((p) => p.hail); if (h) return { k: 'play', id: h.id, flip: 0, hurry: 1 }; }
    if (Math.random() < 0.025 && !two) cats.push('trick');
    for (let i = 0; i < 6; i++) { const cat = U.pick(cats), list = PLAYS.filter((p) => (cat === 'pa' ? p.cat === 'pa' : p.cat === cat) && ok(p)); if (list.length) return { k: 'play', id: U.pick(list).id, flip: Math.random() < 0.5 ? 1 : 0, hurry }; }
    const any = PLAYS.filter(ok); return { k: 'play', id: (U.pick(any) || PLAYS[0]).id, flip: 0, hurry };
  },
  def(MP) {
    const G = MP.G, toGoal = 100 - G.ballOn, late = G.q >= 4 && G.clock <= 120 && G.score[MP.cpu] > G.score[MP.other(MP.cpu)];
    let form = 'NICKEL', cats = ['zone', 'zone', 'man', 'match', 'blitz'];
    if (toGoal <= 4 || G.toGo <= 1) { form = 'GL'; cats = ['goal', 'goal', 'blitz']; }
    else if (G.toGo <= 3) { form = U.pick(['43', '34']); cats = ['man', 'blitz', 'blitz', 'zone']; }
    else if (G.toGo >= 10) { form = U.pick(['NICKEL', 'DIME']); cats = ['zone', 'zone', 'match', 'man', 'blitz']; }
    if (late) { form = 'PREV'; cats = ['prevent', 'zone']; }
    for (let i = 0; i < 6; i++) { const cat = U.pick(cats), list = DEF_CALLS.filter((d) => d.cat === cat); if (list.length) {
      let id = U.pick(list).id, adj = {}, bracket = null;
      if (!late && form !== 'GL') { const learn = 0.7, rd = CPUAI.TEND.read(MP.tend, G.down, G.toGo, G.ballOn, learn), d = CPUAI.defense(id, rd, learn, { long: G.down >= 3 && G.toGo >= 7 }); id = d.call; adj = d.adj; bracket = d.bracket; }   // v34 tendencies
      return { k: 'def', id, slot: 'LB2', pr: 'PRM', form: DEF_FORMS[form] ? form : 'NICKEL', adj, bracket }; } }
    return { k: 'def', id: 'C3', slot: 'LB2', pr: 'PRM', form: 'NICKEL', adj: {} };
  },
};

// ------------------------------------------------------------------ coin toss animation (both screens)
// A gold coin with each team's mark on a face is flipped high, tumbling end over end with a shadow on the turf below,
// lands on the called result, and the caption reveals the call, the result and the winner.
const COINFX = {
  busy: false,
  css() {
    if (document.getElementById('coinCss')) return; const s = document.createElement('style'); s.id = 'coinCss';
    s.textContent = `#coinToss{position:fixed;inset:0;z-index:60;display:flex;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(ellipse at 50% 70%,rgba(30,70,30,.92),rgba(5,10,8,.96));font-family:Oswald,Impact,sans-serif;color:#fff;perspective:900px}
#coinToss .ct-title{letter-spacing:.2em;font-size:15px;opacity:.75;margin-bottom:6vh}
#coinToss .ct-stage{position:relative;width:180px;height:300px}
#coinToss .ct-coin{position:absolute;left:30px;bottom:40px;width:120px;height:120px;transform-style:preserve-3d}
#coinToss .ct-face{position:absolute;inset:0;border-radius:50%;backface-visibility:hidden;display:flex;align-items:center;justify-content:center;flex-direction:column;
 background:radial-gradient(circle at 35% 30%,#fff3b0,#e8b923 45%,#a87708 100%);box-shadow:inset 0 0 0 6px #c99412,inset 0 0 0 9px #fbe07a;color:#5a3d00;font-weight:900}
#coinToss .ct-face b{font-size:20px;letter-spacing:.08em}#coinToss .ct-face small{font-size:11px;letter-spacing:.15em}
#coinToss .ct-face svg,#coinToss .ct-face img{width:54px;height:54px}
#coinToss .ct-heads{transform:translateZ(2px)}
#coinToss .ct-tails{transform:rotateX(180deg) translateZ(2px)}
#coinToss .ct-edge{position:absolute;inset:2px;border-radius:50%;background:#8a6205;transform:translateZ(0)}
#coinToss .ct-shadow{position:absolute;left:50px;bottom:22px;width:80px;height:16px;border-radius:50%;background:rgba(0,0,0,.55);filter:blur(3px)}
#coinToss .ct-cap{margin-top:5vh;font-size:22px;letter-spacing:.06em;min-height:64px;text-align:center}
#coinToss .ct-cap span{display:block;font-size:14px;opacity:.75;letter-spacing:.14em}`;
    document.head.appendChild(s);
  },
  play(G, done) {
    const K = G.coin, T = G.teams; this.css(); this.busy = true;
    const logo = (s) => { try { return typeof BRANDING !== 'undefined' ? BRANDING.logo(T[s], 54, { k: 'coin' + s }) : ''; } catch (e) { return ''; } };
    const el = document.createElement('div'); el.id = 'coinToss';
    el.innerHTML = `<div class="ct-title">COIN TOSS · ${U.esc(T.B.abbr)} @ ${U.esc(T.A.abbr)}</div><div class="ct-stage"><div class="ct-shadow"></div><div class="ct-coin"><div class="ct-edge"></div><div class="ct-face ct-heads">${logo('A')}<b>HEADS</b></div><div class="ct-face ct-tails">${logo('B')}<b>TAILS</b></div></div></div><div class="ct-cap">${U.esc(T[K.caller].abbr)} CALLS <b>${K.call.toUpperCase()}</b><span>IN THE AIR…</span></div>`;
    document.body.appendChild(el);
    const coin = el.querySelector('.ct-coin'), sh = el.querySelector('.ct-shadow'), cap = el.querySelector('.ct-cap');
    const turns = 9, end = turns * 360 + (K.res === 'tails' ? 180 : 0), D = 2300, fr = [];
    for (let i = 0; i <= 24; i++) { const t = i / 24, up = 230 * 4 * t * (1 - t), ease = 1 - Math.pow(1 - t, 1.6); fr.push({ offset: t, transform: `translateY(${-up}px) rotateX(${end * ease}deg) rotateZ(${8 * Math.sin(t * 6)}deg)` }); }
    fr.push({ offset: 1, transform: `translateY(0) rotateX(${end}deg)` });
    const anim = coin.animate ? coin.animate(fr, { duration: D, easing: 'linear', fill: 'forwards' }) : null;
    if (sh.animate) sh.animate([{ transform: 'scale(1)', opacity: 0.55 }, { transform: 'scale(.45)', opacity: 0.2, offset: 0.5 }, { transform: 'scale(1)', opacity: 0.55 }], { duration: D, fill: 'forwards' });
    if (!anim) coin.style.transform = `rotateX(${end}deg)`;
    if (typeof AUDIO !== 'undefined' && AUDIO.sfx) try { AUDIO.sfx('whistle', { v: 0.4 }); } catch (e) { }
    setTimeout(() => { cap.innerHTML = `IT'S <b>${K.res.toUpperCase()}</b><span>${U.esc(T[K.win].abbr)} WINS THE TOSS</span>`; }, D + 80);
    setTimeout(() => { el.style.transition = 'opacity .35s'; el.style.opacity = '0'; }, D + 1700);
    setTimeout(() => { el.remove(); this.busy = false; done && done(); }, D + 2100);
  },
};
