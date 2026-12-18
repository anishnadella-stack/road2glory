'use strict';
// =====================================================================
//  AWARDS CEREMONY — spotlight, trophy rise, confetti, one award at a time
// =====================================================================
const AWARDS = {
  icon(a) {
    return /HEISMAN/i.test(a) ? '🏆' : /MVP|Most Valuable/i.test(a) ? '🏆' : /Player of the Year/i.test(a) ? '🏅' : /Rookie/i.test(a) ? '⭐' : /All-Pro|All-American/i.test(a) ? '🎖' : /Pro Bowl/i.test(a) ? '🏈' : /Champion|winner/i.test(a) ? '💍' : '🏅';
  },
  rank(a) { return /HEISMAN|Most Valuable/i.test(a) ? 5 : /Player of the Year|Award|Biletnikoff|Thorpe|Bednarik|Butkus|Outland|O'Brien|Doak|Mackey|Groza|Nagurski/i.test(a) ? 4 : /Rookie/i.test(a) ? 3 : /First-Team|Champion/i.test(a) ? 3 : 2; },
  // list: award strings · who: player name · col: team color
  show(list, who, col, done) {
    const L = (list || []).filter(Boolean).slice().sort((a, b) => this.rank(a) - this.rank(b)); // build up to the biggest one
    if (!L.length) return done();
    const ov = document.createElement('div'); ov.className = 'aw-ov'; ov.style.setProperty('--c1', col || '#ffd23f');
    ov.innerHTML = `<canvas class="aw-cf"></canvas><div class="aw-spot"></div><div class="aw-stage"></div><div class="aw-skip">CLICK TO CONTINUE</div>`;
    document.body.appendChild(ov);
    const cv = ov.querySelector('canvas'), g = cv.getContext('2d'), stage = ov.querySelector('.aw-stage');
    let i = -1, bits = [], raf = 0, alive = true, timer = 0;
    const fit = () => { cv.width = innerWidth; cv.height = innerHeight; }; fit();
    const burst = (big) => { for (let k = 0; k < (big ? 220 : 110); k++) bits.push({ x: innerWidth / 2 + U.rand(-80, 80), y: innerHeight * 0.42, vx: U.rand(-7, 7), vy: U.rand(-13, -4), r: U.rand(0, 6.28), vr: U.rand(-0.3, 0.3), c: U.pick(['#ffd23f', '#fff', col || '#1fb6ff', '#ff4d6d', '#3ddc84']), w: U.rand(5, 10) }); };
    const loop = () => {
      if (!alive) return; g.clearRect(0, 0, cv.width, cv.height);
      for (const b of bits) { b.vy += 0.28; b.vx *= 0.99; b.x += b.vx; b.y += b.vy; b.r += b.vr; g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.fillStyle = b.c; g.fillRect(-b.w / 2, -b.w / 4, b.w, b.w / 2); g.restore(); }
      bits = bits.filter((b) => b.y < cv.height + 20); raf = requestAnimationFrame(loop);
    };
    const next = () => {
      clearTimeout(timer); i++;
      if (i >= L.length) { alive = false; cancelAnimationFrame(raf); removeEventListener('resize', fit); ov.classList.add('out'); setTimeout(() => { ov.remove(); done(); }, 350); return; }
      const a = L[i], yr = (a.match(/^\d{4}/) || [''])[0], name = a.replace(/^\d{4} /, ''), big = this.rank(a) >= 4;
      stage.innerHTML = `<div class="aw-card${big ? ' big' : ''}"><div class="aw-yr">${yr}</div><div class="aw-tro">${this.icon(a)}</div><div class="aw-name">${U.esc(name)}</div><div class="aw-who">${U.esc(who)}</div><div class="aw-n">${i + 1} / ${L.length}</div></div>`;
      try { if (AUDIO.ctx) { AUDIO.roar(big ? 1 : 0.6); AUDIO.clap && AUDIO.clap(); } } catch (e) { }
      setTimeout(() => burst(big), 450); timer = setTimeout(next, big ? 4200 : 3000);
    };
    ov.addEventListener('click', next); addEventListener('resize', fit);
    loop(); next();
  },
};
