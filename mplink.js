'use strict';
// =====================================================================
//  MPLINK (v34) — 1v1 connection reliability: version handshake, heartbeat / connection states, pause + resync,
//  duplicate / stale message protection. mp.js uses it; the logic here is pure so it is tested headlessly.
//
//  Versions: PROTO is the message format, SIM identifies the simulation (engine + rules). Both must match exactly or two
//  clients could compute different outcomes from the same inputs, so the match is refused before it starts.
//  States (from the time since the peer was last heard and the measured round trip):
//    ok · lag (slow, keep playing) · interrupted (≥ 4 s silent: the host freezes the match) · lost (≥ 45 s: give up)
//  The host is authoritative and the only simulator, so nothing runs on its own while the guest is away; on recovery the
//  host sends one full snapshot (game record + any live play) and both screens resume together after a short countdown.
//  There is no host migration: if the host disappears, the guest is told plainly and the game ends unrecorded.
// =====================================================================
const MPLINK = {
  PROTO: 4,
  SIM: 'v38',
  INTERRUPT_MS: 4000, LOST_MS: 45000, LAG_RTT: 450, PING_MS: 1000,
  ver() { return { v: typeof GAME_VERSION !== 'undefined' ? GAME_VERSION : '?', proto: this.PROTO, sim: this.SIM }; },
  // is the other side's build safe to play against? { ok, why }
  compat(mine, theirs) {
    if (!theirs || theirs.proto == null || theirs.sim == null) return { ok: false, why: 'old', theirs: (theirs && theirs.v) || 'an older version' };
    if (theirs.proto !== mine.proto || theirs.sim !== mine.sim) return { ok: false, why: 'mismatch', theirs: theirs.v || theirs.sim };
    return { ok: true };
  },
  refuseText(r, role) {
    const them = role === 'host' ? 'Your opponent' : 'The host';
    return `${them} is on ${r.theirs} and you are on ${GAME_VERSION}. Different versions can play the same snap differently, so the game can't start. ` +
      `Both players should reload the page (Ctrl+Shift+R / Cmd+Shift+R) to get the latest version, then create a new code.`;
  },
  // ---------------------------------------------------------------- connection monitor
  monitor(now) { return { heard: now, sent: 0, rtt: 0, rtts: [], state: 'ok', since: now, pingN: 0, pending: {} }; },
  heard(M, now) { M.heard = now; },
  ping(M, now) { const n = ++M.pingN; M.pending[n] = now; if (Object.keys(M.pending).length > 20) delete M.pending[Object.keys(M.pending)[0]]; return { t: 'ping', n }; },
  pong(M, n, now) { const t = M.pending[n]; if (t == null) return; delete M.pending[n]; const r = now - t; M.rtts.push(r); if (M.rtts.length > 8) M.rtts.shift(); M.rtt = M.rtts.reduce((a, b) => a + b, 0) / M.rtts.length; },
  // the state now; returns { state, changed, prev }
  tick(M, now) {
    const quiet = now - M.heard, prev = M.state;
    const st = quiet >= this.LOST_MS ? 'lost' : quiet >= this.INTERRUPT_MS ? 'interrupted' : (M.rtt > this.LAG_RTT || quiet >= 2200) ? 'lag' : 'ok';
    if (st !== prev) { M.state = st; M.since = now; }
    return { state: st, changed: st !== prev, prev, quiet };
  },
  label(st, role, quiet) {
    if (st === 'lag') return 'Slow connection…';
    if (st === 'interrupted') return (role === 'host' ? 'Opponent connection lost' : 'Connection to the host lost') + ' — paused, reconnecting… ' + Math.round(quiet / 1000) + 's';
    if (st === 'lost') return role === 'host' ? 'Opponent disconnected' : 'The host disconnected — the game cannot continue';
    return '';
  },
  // ---------------------------------------------------------------- ordering and duplicates
  // the host numbers every state-changing message; the guest applies each number once and ignores anything older
  stamp(L, m) { L.sq = (L.sq || 0) + 1; m.sq = L.sq; return m; },
  fresh(L, m) {
    if (m.sq == null) return true;
    if (m.resync) { L.lastSq = m.sq; return true; }   // a full snapshot resets the stream
    if (m.sq <= (L.lastSq || 0)) return false;
    L.lastSq = m.sq; return true;
  },
  // the guest numbers its decisions; the host applies each once (a resent choice can't be applied twice)
  cid(L) { L.cid = (L.cid || 0) + 1; return L.cid; },
  newChoice(L, id) { if (id == null) return true; L.seen = L.seen || []; if (L.seen.includes(id)) return false; L.seen.push(id); if (L.seen.length > 40) L.seen.shift(); return true; },
  STAMPED: ['state', 'start', 'result', 'review', 'chq', 'pen', 'celebMenu', 'resync'],
};
