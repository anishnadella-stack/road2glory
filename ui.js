'use strict';
const UI = {
  app: () => document.getElementById('app'),
  show(which) {
    document.getElementById('app').classList.toggle('hidden', which === 'match');
    document.getElementById('match').classList.toggle('hidden', which !== 'match');

  },
  render(html) { this.show('app'); const a = this.app(); a.innerHTML = html; a.scrollTop = 0; window.scrollTo(0, 0); },
  modal(html, onClick) {
    const m = document.getElementById('modal'); m.innerHTML = `<div class="mbox">${html}</div>`; m.classList.remove('hidden');
    m.onclick = (e) => { const b = e.target.closest('[data-m]'); if (!b) return; if (b.dataset.m === 'close') this.closeModal(); if (onClick) onClick(b.dataset.m, b); };
  },
  closeModal() { document.getElementById('modal').classList.add('hidden'); },
  toast(t) { const el = document.getElementById('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(this._t); this._t = setTimeout(() => el.classList.remove('on'), 2200); },
  controlsHTML() {
    const row = (k, a) => `<tr><td><kbd>${k}</kbd></td><td>${a}</td></tr>`;
    return `<div class="ctrl-grid">
      <div><h4>Move</h4><table>${row('W A S D', 'Move')}${row('Shift', 'Sprint')}${row('Esc', 'Pause')}</table></div>
      <div><h4>QB</h4><table>${row('Space', 'Snap')}${row('1 – 5', 'Hold + release to throw')}${row('G', 'Throw away')}${row('H + 1–5', 'Hot route')}${row('In the grasp', 'Still throw (risky)')}</table></div>
      <div><h4>Ball carrier</h4><table>${row('← →  (Q)', 'Juke')}${row('↑', 'Truck')}${row('R', 'Spin')}${row('Space', 'Hurdle')}${row('F', 'Stiff arm')}${row('Z', 'Lateral')}${row('E', 'Dive (QB too: dive for the extra yard)')}${row('V', 'Slide (QB) · returner kneels in end zone · others give themselves up')}</table></div>
      <div><h4>Receiver</h4><table>${row('↓', 'Catch')}${row('B', 'Call for ball')}</table></div>
      <div><h4>Defense</h4><table>${row('↑', 'Hit stick')}${row('↓', 'Play the ball')}${row('J / L', 'Go for the pick / swat')}${row('← →', 'Rush moves')}${row('Space', 'Dive')}${row('R', 'Strip')}${row('Tab', 'Switch player (1v1)')}</table></div>
      <div><h4>Kicker / punter</h4><table>${row('A / D', 'Aim')}${row('W / S', 'Punt trajectory (high / low)')}${row('Space ×3', 'Meter: start · power · accuracy')}</table></div>
      <div><h4>Returner</h4><table>${row('auto', 'Fields the kick, then it\'s yours')}${row('F', 'Fair-catch signal (punts)')}${row('V', 'Knee in the end zone = touchback')}</table></div>
    </div>`;
  },
  // v38: presentation settings shared by the career Settings tab and the title-screen Settings (works with no career loaded)
  // v45: the same controls in named parts, so the career Settings section can lay them out by category
  prefsParts(pb) {
    return {
      game: `${CAMUI.panel()}
      <p>Instant replays after big plays</p><div class="row">${pb('autoReplay', true, 'On')}${pb('autoReplay', false, 'Off')}</div>
      <p>PA announcer / referee mic (browser speech)</p><div class="row">${pb('announcer', true, 'On')}${pb('announcer', false, 'Off')}</div>
      <p>QB cadence on the field mic ("Blue 42… Set… Hut!")</p><div class="row">${pb('cadence', true, 'On')}${pb('cadence', false, 'Off')}</div>
      <p>HUD</p><div class="row">${pb('hud', 'full', 'Full')}${pb('hud', 'minimal', 'Minimal')}</div>`,
      gfx: `<div class="gfx-host">${typeof GFX !== 'undefined' ? GFX.settingsHTML() : ''}</div>`,
      audio: AUDIO.settingsHTML(),
    };
  },
  prefsHTML(pb) { const p = this.prefsParts(pb); return p.game + p.gfx + p.audio; },
  settingsModal() {
    const draw = () => {
      const pb = (k, v, n) => `<button class="btn sm ${PREFS.d[k] === v ? '' : 'ghost'}" data-pref="${k}:${v}">${n}</button>`;
      this.modal(`<h2>SETTINGS</h2><div class="set-grid"><div class="card"><h4>GAMEPLAY PRESENTATION</h4>${this.prefsHTML(pb)}</div>
        <div class="card"><h4>TOUCH CONTROLS</h4>${TOUCH.settingsHTML(pb)}</div>
        <div class="card"><h4>ACCOUNT</h4>${typeof ACCOUNT !== 'undefined' ? ACCOUNT.accountHTML() : ''}</div></div>
        <div class="row end"><button class="btn ghost" data-m="controls">Controls</button><button class="btn" data-m="close">Done</button></div>`, (m) => { if (m === 'controls') this.controlsModal(); });
      document.getElementById('modal').querySelector('.mbox').classList.add('wide');
    };
    draw();
    document.getElementById('modal').querySelector('.mbox').addEventListener('click', async (e) => {
      const a = e.target.closest('[data-acct]');
      if (a) { e.stopPropagation(); const m = document.getElementById('acctMsg'); a.disabled = true; try { await ACCOUNT.linkGoogle(); this.settingsModal(); UI.toast('Google linked to your account'); } catch (er) { a.disabled = false; if (m) { m.textContent = ACCOUNT.friendly(er); m.className = 'auth-msg err'; } } return; }
      const b = e.target.closest('[data-pref]'); if (!b) return; e.stopPropagation();
      const [k, v] = b.dataset.pref.split(':'); if (AUDIO.pref(k, v)) { } else PREFS.set(k, v === 'true' ? true : v === 'false' ? false : v);
      const y = document.getElementById('modal').querySelector('.mbox').scrollTop; this.settingsModal(); document.getElementById('modal').querySelector('.mbox').scrollTop = y;
    });
  },
  controlsModal(kb) {
    const t = typeof TOUCH !== 'undefined' && TOUCH.active && !kb;   // v38: touchscreens see the on-screen buttons first
    this.modal(`<h2>CONTROLS${t ? ' · TOUCH' : ''}</h2>${t ? TOUCH.controlsHTML() : this.controlsHTML()}<div class="row end">${typeof TOUCH !== 'undefined' && TOUCH.active ? `<button class="btn ghost" data-m="${t ? 'kb' : 'tc'}">${t ? 'Keyboard &amp; controller' : 'Touch'}</button>` : ''}<button class="btn" data-m="close">Close</button></div>`,
      (m) => { if (m === 'kb') this.controlsModal(true); if (m === 'tc') this.controlsModal(false); });
  },
};
