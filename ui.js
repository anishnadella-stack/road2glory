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
      <div><h4>Everyone</h4><table>${row('W A S D / Arrows', 'Move (relative to camera)')}${row('Shift', 'Sprint (drains stamina)')}${row('Esc', 'Pause menu')}</table></div>
      <div><h4>Quarterback</h4><table>${row('Space', 'Snap the ball')}${row('1 – 5', 'Hold to charge, release to throw (tap = touch, hold = bullet)')}${row('Hold WASD on release', 'Lead / place the pass')}${row('G', 'Throw it away')}${row('C', 'QB slide')}${row('V (pre-snap)', 'Audible')}${row('Hold H + 1–5', 'Hot route')}${row('Z', 'Pitch / lateral')}</table></div>
      <div><h4>Ball Carrier (HB / after catch)</h4><table>${row('Q / E', 'Juke left / right')}${row('R', 'Spin')}${row('F', 'Stiff arm')}${row('T', 'Truck')}${row('Space', 'Hurdle')}${row('C', 'Dive')}${row('Hold X', 'Protect ball')}${row('Z', 'Lateral / pitch to the trailing teammate (green Z marker)')}</table></div>
      <div><h4>Receiver — ball in air</h4><table>${row('B', 'Call for the ball (before the throw) / call for a lateral as the trailer')}${row('J', 'Aggressive catch (high point)')}${row('K', 'Possession catch (secure)')}${row('L', 'RAC catch (run after catch)')}</table></div>
      <div><h4>Defense (DE / LB / CB)</h4><table>${row('A / D pre-snap', 'Shade alignment')}${row('Q', 'Finesse pass-rush move (when blocked)')}${row('E', 'Power / bull rush (when blocked)')}${row('Space', 'Dive tackle')}${row('F', 'Hit stick')}${row('R', 'Strip ball')}${row('J / K', 'Ball hawk (go for the INT)')}${row('L', 'Swat the ball')}</table></div>
      <div><h4>Kicker</h4><table>${row('A / D', 'Aim')}${row('Space ×3', 'Start meter → set power → set accuracy')}${row('After kickoff', 'Move with WASD to make the tackle')}</table></div>
    </div><p class="hint">Mapped from the College Football 26 controller layout: Y/Triangle → J, A/X → K, X/Square → L, B/Circle → R (spin), A/X → F (stiff arm), RS up → T (truck), RS left/right → Q/E (juke).</p>`;
  },
  controlsModal() { this.modal(`<h2>CONTROLS</h2>${this.controlsHTML()}<div class="row end"><button class="btn" data-m="close">Close</button></div>`); },
};
