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
      <div><h4>QB</h4><table>${row('Space', 'Snap')}${row('1 – 5', 'Hold + release to throw')}${row('G', 'Throw away')}${row('H + 1–5', 'Hot route')}</table></div>
      <div><h4>Ball carrier</h4><table>${row('← →', 'Juke')}${row('↑', 'Truck')}${row('R', 'Spin')}${row('Space', 'Hurdle')}${row('F', 'Stiff arm')}${row('Z', 'Lateral')}${row('V', 'Give up: QB slides · returner kneels in end zone · others go down')}${row('C', 'Dive (QB: slide)')}</table></div>
      <div><h4>Receiver</h4><table>${row('↓', 'Catch')}${row('B', 'Call for ball')}</table></div>
      <div><h4>Defense</h4><table>${row('↑', 'Hit stick')}${row('↓', 'Play the ball')}${row('J / L', 'Go for the pick / swat')}${row('← →', 'Rush moves')}${row('Space', 'Dive')}${row('R', 'Strip')}${row('Tab', 'Switch player (1v1)')}</table></div>
      <div><h4>Kicker / punter</h4><table>${row('A / D', 'Aim')}${row('W / S', 'Punt trajectory (high / low)')}${row('Space ×3', 'Meter: start · power · accuracy')}</table></div>
      <div><h4>Returner</h4><table>${row('auto', 'Fields the kick, then it\'s yours')}${row('F', 'Fair-catch signal (punts)')}${row('V', 'Knee in the end zone = touchback')}</table></div>
    </div>`;
  },
  controlsModal() { this.modal(`<h2>CONTROLS</h2>${this.controlsHTML()}<div class="row end"><button class="btn" data-m="close">Close</button></div>`); },
};
