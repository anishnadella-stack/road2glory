'use strict';
// =====================================================================
//  CINEMATIC SCENES — reusable 2D presentation: illustrated set, character portraits
//  (same faces as on the field and on roster cards), camera push-in, dialogue box and choices.
// =====================================================================
const FRSCENE = {
  set(kind, c1, c2) {
    const wall = { office: '#2d3340', film: '#12151c', gym: '#3a2a1c', agent: '#2a2f3a', war: '#141a24', suite: '#1f2a36', press: '#0f1420', confetti: '#0b0f18', locker: '#1c222c', podium: '#0b1020', phone: '#20252f', field: '#1a2f1f' }[kind] || '#222';
    const L = [];
    L.push(`<rect width="1280" height="720" fill="${wall}"/>`);
    if (kind === 'office' || kind === 'agent' || kind === 'phone') {
      L.push(`<rect x="0" y="520" width="1280" height="200" fill="#3b2c22"/><rect x="760" y="90" width="420" height="250" rx="6" fill="#0d1a2b" stroke="#566" stroke-width="6"/><g opacity=".85"><rect x="780" y="110" width="380" height="210" fill="${c1}"/><text x="970" y="240" text-anchor="middle" font-family="Oswald,Impact" font-weight="900" font-size="110" fill="${c2}" opacity=".9">${this.abbr}</text></g>`);
      L.push(`<rect x="80" y="110" width="220" height="300" fill="#4a3a2c"/><rect x="95" y="125" width="190" height="80" fill="#2a1f17"/><rect x="95" y="215" width="190" height="80" fill="#2a1f17"/><rect x="95" y="305" width="190" height="90" fill="#2a1f17"/>`);
      for (let i = 0; i < 9; i++) L.push(`<rect x="${100 + (i % 3) * 62}" y="${135 + Math.floor(i / 3) * 90}" width="${44}" height="${60}" fill="${['#c9a227', '#9aa', '#b33', '#2a6', '#ddd'][i % 5]}" opacity=".7"/>`);
      L.push(`<rect x="300" y="470" width="680" height="70" rx="8" fill="#5b4332"/><rect x="300" y="470" width="680" height="12" fill="#6f523e"/>`);
    }
    if (kind === 'film') L.push(`<rect x="160" y="60" width="960" height="420" fill="#0b2a14"/><g stroke="#e8f3e8" stroke-width="3" opacity=".5">${Array.from({ length: 11 }, (_, i) => `<line x1="${160 + i * 96}" y1="60" x2="${160 + i * 96}" y2="480"/>`).join('')}</g>${Array.from({ length: 11 }, (_, i) => `<circle cx="${400 + (i % 6) * 60}" cy="${200 + Math.floor(i / 6) * 120}" r="12" fill="${i < 6 ? c1 : '#ddd'}"/>`).join('')}<rect x="0" y="560" width="1280" height="160" fill="#0a0c10"/>`);
    if (kind === 'gym') L.push(`<rect y="430" width="1280" height="290" fill="#b98546"/><g stroke="#8a5f2e" stroke-width="3">${Array.from({ length: 16 }, (_, i) => `<line x1="${i * 90}" y1="430" x2="${i * 90 - 120}" y2="720"/>`).join('')}</g><rect x="140" y="90" width="1000" height="120" fill="${c1}"/><text x="640" y="175" text-anchor="middle" font-family="Oswald,Impact" font-weight="900" font-size="80" fill="${c2}">SIGNING DAY</text><rect x="280" y="420" width="720" height="60" fill="#e9e3d4"/>${[0, 1, 2].map((i) => `<path d="M${420 + i * 220} 420 q50 -70 100 0 z" fill="${i === 1 ? c1 : ['#666', '#888'][i ? 1 : 0]}"/>`).join('')}`);
    if (kind === 'war') L.push(`<rect x="60" y="80" width="1160" height="300" fill="#0b111a" stroke="#2c3a4f" stroke-width="4"/>${Array.from({ length: 28 }, (_, i) => `<rect x="${80 + (i % 7) * 162}" y="${100 + Math.floor(i / 7) * 68}" width="148" height="56" rx="4" fill="${i % 5 === 0 ? c1 : '#1d2a3d'}" opacity=".9"/>`).join('')}<rect y="470" width="1280" height="250" fill="#2b2f36"/><rect x="260" y="440" width="760" height="70" rx="10" fill="#3d434c"/>`);
    if (kind === 'suite') L.push(`<rect x="80" y="70" width="1120" height="380" fill="#0d3b1d"/><g stroke="#fff" opacity=".4" stroke-width="3">${Array.from({ length: 9 }, (_, i) => `<line x1="${120 + i * 130}" y1="70" x2="${80 + i * 140}" y2="450"/>`).join('')}</g><rect x="80" y="70" width="1120" height="70" fill="#223"/>${Array.from({ length: 40 }, (_, i) => `<circle cx="${100 + i * 28}" cy="${105 + (i % 2) * 10}" r="7" fill="${i % 3 ? c1 : '#ccc'}"/>`).join('')}<rect y="450" width="1280" height="270" fill="#352b26"/>`);
    if (kind === 'press' || kind === 'podium') { const tiles = []; for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) tiles.push(`<text x="${110 + c * 150}" y="${120 + r * 100}" text-anchor="middle" font-family="Oswald,Impact" font-weight="900" font-size="38" fill="${(r + c) % 2 ? c1 : c2}" opacity=".85">${this.abbr}</text>`); L.push(`<rect x="40" y="50" width="1200" height="420" fill="#eef0f3"/>${tiles.join('')}<rect y="470" width="1280" height="250" fill="#1b1f28"/><rect x="520" y="400" width="240" height="320" fill="#20242c"/><rect x="520" y="400" width="240" height="40" fill="${c1}"/>`); }
    if (kind === 'confetti') L.push(`<rect y="480" width="1280" height="240" fill="#1d5a2b"/><rect x="420" y="380" width="440" height="100" fill="#222"/><path d="M620 380 L600 230 Q640 200 680 230 L660 380Z" fill="#c9c9c9"/><ellipse cx="640" cy="230" rx="44" ry="14" fill="#e6e6e6"/>${Array.from({ length: 140 }, () => `<rect x="${Math.random() * 1280}" y="${Math.random() * 720}" width="10" height="5" fill="${U.pick([c1, c2, '#ffd23f', '#fff'])}" transform="rotate(${Math.random() * 180} 0 0)"><animate attributeName="y" from="${-20 - Math.random() * 400}" to="760" dur="${3 + Math.random() * 3}s" repeatCount="indefinite"/></rect>`).join('')}`);
    if (kind === 'locker') L.push(`${Array.from({ length: 10 }, (_, i) => `<rect x="${40 + i * 124}" y="80" width="110" height="420" fill="#2b323d" stroke="#3a4352" stroke-width="4"/><rect x="${55 + i * 124}" y="120" width="80" height="60" fill="${c1}" opacity=".7"/>`).join('')}<rect y="500" width="1280" height="220" fill="#3a3f47"/>`);
    if (kind === 'field') L.push(`<rect y="300" width="1280" height="420" fill="#2f6b3a"/><g stroke="#fff" stroke-width="4" opacity=".6">${Array.from({ length: 9 }, (_, i) => `<line x1="${-200 + i * 220}" y1="720" x2="${300 + i * 90}" y2="300"/>`).join('')}</g><rect y="120" width="1280" height="180" fill="#20252e"/>${Array.from({ length: 60 }, (_, i) => `<circle cx="${20 + i * 22}" cy="${170 + (i % 3) * 30}" r="8" fill="${i % 4 ? c1 : '#ddd'}" opacity=".8"/>`).join('')}`);
    return `<svg class="sc-set" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice">${L.join('')}<rect width="1280" height="720" fill="url(#vig)"/><defs><radialGradient id="vig" cx=".5" cy=".45" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".65"/></radialGradient></defs></svg>`;
  },
  // sc: {bg,title,lines,choices,left:{seed,c1,c2,num,w,name,sub,helmet},right:{...}} → Promise(choice index)
  show(sc, o = {}) {
    return new Promise((res) => {
      const t = o.team || (FR.U && FR.userTeam()) || { c1: '#333', c2: '#fff', abbr: '' }; this.abbr = U.esc(t.abbr || '');
      const el = document.createElement('div'); el.className = 'scene-ov';
      const who = (x, side) => x ? `<div class="sc-who ${side}">${APPEAR.portrait(x.seed, { c1: x.c1 || t.c1, c2: x.c2 || t.c2, num: x.num, w: x.w, helmet: x.helmet, size: 300, smile: x.smile })}<div class="sc-name"><b>${U.esc(x.name || '')}</b><span>${U.esc(x.sub || '')}</span></div></div>` : '';
      el.innerHTML = `<div class="sc-stage">${this.set(sc.bg, t.c1, t.c2)}${who(sc.left, 'l')}${who(sc.right, 'r')}<div class="sc-bar top"></div><div class="sc-bar bot"></div>
        <div class="sc-title"><i></i><span>${U.esc(sc.title || '')}</span></div>
        <div class="sc-box"><div class="sc-lines"></div><div class="sc-choices"></div><div class="sc-notes"></div></div></div>`;
      document.body.appendChild(el);
      const lines = el.querySelector('.sc-lines'), ch = el.querySelector('.sc-choices');
      let i = 0; const nextLine = () => { if (i >= sc.lines.length) return showChoices(); const d = document.createElement('p'); d.textContent = sc.lines[i++]; lines.appendChild(d); setTimeout(nextLine, Math.min(1400, 350 + d.textContent.length * 14)); };
      const showChoices = () => { ch.innerHTML = (sc.choices || [{ t: 'Continue' }]).map((c, k) => `<button class="sc-ch" data-k="${k}"><kbd>${'ABCDE'[k]}</kbd>${U.esc(c.t)}</button>`).join(''); };
      el.addEventListener('click', (e) => {
        const b = e.target.closest('.sc-ch'); if (!b) { if (i < sc.lines.length) { while (i < sc.lines.length) { const d = document.createElement('p'); d.textContent = sc.lines[i++]; lines.appendChild(d); } showChoices(); } return; }
        if (b.dataset.done) { el.classList.add('out'); setTimeout(() => el.remove(), 300); return res(el._k); }
        const k = +b.dataset.k; el._k = k; const notes = o.onChoice ? o.onChoice(k) : null;
        if (notes && notes.length && !(notes.length === 1 && notes[0] === 'negotiate')) { ch.innerHTML = `<button class="sc-ch done" data-done="1">Continue</button>`; el.querySelector('.sc-notes').innerHTML = notes.map((n) => `<span class="${n[0] === '▼' ? 'dn' : n[0] === '▲' ? 'up' : ''}">${U.esc(n)}</span>`).join(''); }
        else { el.classList.add('out'); setTimeout(() => el.remove(), 300); res(k); }
      });
      setTimeout(nextLine, 500);
    });
  },
  // play an inbox event as a scene, applying its consequences
  async event(ev) {
    const sc = FRPEOPLE.scene(ev); if (!sc) { ev.done = true; return; }
    const t = FR.userTeam(), p = ev.pid ? FR.P(ev.pid) : (sc.pid ? FR.P(sc.pid) : null), me = FR.Co(FR.U.user.coach);
    const coach = { seed: me.ap, c1: '#1c1f26', c2: t.c1, name: me.fn + ' ' + me.ln, sub: 'Head Coach', w: 210 };
    const player = p ? { seed: p.ap, num: p.num, w: p.wt, name: FR.name(p), sub: `${p.pos} · ${p.ovr} OVR · ${p.pers.join(', ')}`, c1: p.team === 'HS' ? '#3a3f4a' : undefined, smile: ['commit', 'signed', 'promo', 'title'].includes(ev.k) } : null;
    if (ev.k === 'press') { sc.left = coach; sc.right = null; }
    else if (['boss', 'gm'].includes(ev.k)) { const b = ev.k === 'gm' ? t.gm : FRPEOPLE.boss(); sc.left = { seed: APPEAR.hash(b.n || 'boss'), c1: '#22262e', c2: '#ddd', name: b.n, sub: ev.k === 'gm' ? 'General Manager' : (t.id[0] === 'N' ? 'Owner' : 'Athletic Director'), w: 200 }; sc.right = coach; }
    else { sc.left = player; sc.right = coach; }
    let negotiate = false;
    await this.show(sc, { onChoice: (k) => { const notes = FRPEOPLE.resolve(ev, sc.choices[k]); if (notes.includes('negotiate')) negotiate = true; return notes; } });
    if (negotiate && p) await FRUI.negotiate(p, 'extend');
    SAVE && FRSAVE.autosave();
  },
};
