'use strict';
// =====================================================================
//  CUTSCENES & PRESS RELEASES
//  Illustrated scenes (office, podium, practice field, locker room, home, campus) with typed dialogue,
//  weekly coach meetings driven by your actual game grade, and press-release style news.
// =====================================================================
const COACH_FIRST = ['Mike', 'Dan', 'Ray', 'Tom', 'Greg', 'Steve', 'Jim', 'Kevin', 'Brian', 'Scott'];
const COACH_LAST = ['Hollis', 'Kessler', 'Morrow', 'Delgado', 'Brandt', 'Whitfield', 'Okafor', 'Sutter', 'Langley', 'Pruitt'];

const CUTSCENE = {
  team(C) {
    if (C.level === 'nfl' && C.pro && C.pro.team) { const t = NFL_BY[C.pro.team]; return { c1: t.c1, c2: t.c2, name: t.city, mascot: t.name, abbr: t.abbr }; }
    if (C.level === 'college' && C.col) { const t = COLLEGE_BY[C.col.abbr]; return { c1: t.c1, c2: t.c2, name: t.name, mascot: t.mascot, abbr: t.abbr }; }
    return { c1: CBC.c1, c2: CBC.c2, name: 'CBC', mascot: 'Cadets', abbr: 'CBC' };
  },
  coachName(C) {
    if (C.level === 'nfl') { if (!C.pro.coach || C.pro.coach.team !== C.pro.team) C.pro.coach = { team: C.pro.team, pos: 'Coach ' + U.pick(COACH_LAST), hc: 'Coach ' + U.pick(COACH_FIRST) + ' ' + U.pick(COACH_LAST) }; return C.pro.coach.pos; }
    if (C.level !== 'college') return 'Coach Hollis';
    if (!C.col.coach || C.col.coach.school !== C.col.abbr) C.col.coach = { school: C.col.abbr, pos: 'Coach ' + U.pick(COACH_LAST), hc: 'Coach ' + U.pick(COACH_FIRST) + ' ' + U.pick(COACH_LAST) };
    return C.col.coach.pos;
  },
  // ---------------- scene art (SVG) ----------------
  person(x, y, s, shirt, trim, o = {}) {
    const skin = o.skin || '#8d5a3b';
    return `<g transform="translate(${x},${y}) scale(${s})">
      <ellipse cx="0" cy="118" rx="26" ry="5" fill="rgba(0,0,0,.35)"/>
      <rect x="-15" y="60" width="12" height="56" rx="5" fill="${o.pants || '#2b2f3a'}"/><rect x="3" y="60" width="12" height="56" rx="5" fill="${o.pants || '#2b2f3a'}"/>
      <path d="M-26 22 Q-28 8 -14 4 L14 4 Q28 8 26 22 L22 66 L-22 66 Z" fill="${shirt}"/>
      ${o.num != null ? `<text x="0" y="46" text-anchor="middle" font-family="Oswald,Impact,sans-serif" font-weight="800" font-size="24" fill="${trim}">${o.num}</text>` : `<rect x="-3" y="6" width="6" height="18" fill="${trim}"/>`}
      <rect x="-34" y="10" width="10" height="44" rx="5" fill="${shirt}" transform="rotate(${o.armL || 8} -29 12)"/><rect x="24" y="10" width="10" height="44" rx="5" fill="${shirt}" transform="rotate(${o.armR || -8} 29 12)"/>
      <circle cx="0" cy="-10" r="15" fill="${skin}"/>
      ${o.cap ? `<path d="M-16 -14 Q0 -32 16 -14 Z" fill="${o.cap}"/><rect x="2" y="-16" width="20" height="4" rx="2" fill="${o.cap}"/>` : `<path d="M-15 -14 Q0 -30 15 -14 Q8 -20 -15 -14Z" fill="#1d1612"/>`}
      ${o.headset ? `<path d="M-16 -10 Q-18 -30 0 -28 Q18 -30 16 -10" stroke="#111" stroke-width="3" fill="none"/><rect x="-19" y="-14" width="6" height="10" rx="2" fill="#111"/>` : ''}
    </g>`;
  },
  scene(kind, T, numCol) {
    const c1 = T.c1, c2 = T.c2, me = this._me || 0, ply = (x, s) => this.person(x, 70, s, c1, c2 === '#ffffff' || RN.isLight(c2) ? c2 : '#fff', { num: me, pants: '#d8d8d8', armL: 4, armR: -4 });
    const coach = (x) => this.person(x, 66, 1.05, c1, c2, { cap: c2 === '#ffffff' ? '#222' : c2, pants: '#c9b48a', headset: kind === 'field' });
    const bg = {
      office: `<rect width="640" height="220" fill="#3a3f4a"/><rect y="170" width="640" height="50" fill="#5a4636"/><rect x="40" y="30" width="190" height="110" fill="#f4f4f4" stroke="#999" stroke-width="4"/>
        <text x="70" y="70" font-family="Comic Sans MS,cursive" font-size="22" fill="#1a3fbf">X   X    O</text><text x="80" y="110" font-family="Comic Sans MS,cursive" font-size="22" fill="#c21">O  →  X</text>
        <rect x="430" y="30" width="160" height="90" fill="#8fb6d9"/><rect x="430" y="30" width="160" height="90" fill="none" stroke="#2a2a2a" stroke-width="6"/><rect x="300" y="150" width="260" height="22" fill="#6d4b31"/>
        <rect x="260" y="40" width="110" height="40" fill="${c1}"/><text x="315" y="66" text-anchor="middle" font-family="Oswald,Impact" font-size="18" fill="${c2}">${T.abbr}</text>`,
      presser: `<rect width="640" height="220" fill="${c1}"/>${Array.from({ length: 24 }, (_, i) => `<text x="${(i % 8) * 84 + 20}" y="${Math.floor(i / 8) * 60 + 40}" font-family="Oswald,Impact" font-size="20" fill="${c2}" opacity=".35">${T.abbr}</text>`).join('')}
        <rect x="250" y="120" width="140" height="100" fill="#20242c"/><rect x="300" y="100" width="6" height="30" fill="#111"/><circle cx="303" cy="98" r="6" fill="#222"/>`,
      field: `<rect width="640" height="220" fill="#7fb2e5"/><rect y="120" width="640" height="100" fill="#2f7a37"/>${[0, 1, 2, 3, 4, 5, 6].map((i) => `<rect x="${i * 100}" y="120" width="4" height="100" fill="#e9f2e9" opacity=".6"/>`).join('')}
        <rect x="520" y="40" width="6" height="90" fill="#f5d000"/><rect x="490" y="80" width="66" height="5" fill="#f5d000"/><rect x="490" y="30" width="5" height="54" fill="#f5d000"/><rect x="551" y="30" width="5" height="54" fill="#f5d000"/>`,
      locker: `<rect width="640" height="220" fill="#2a2e36"/>${Array.from({ length: 9 }, (_, i) => `<rect x="${i * 72 + 6}" y="20" width="64" height="150" fill="${i % 2 ? c1 : RN.shade(c1, -25)}" stroke="#111" stroke-width="3"/><text x="${i * 72 + 38}" y="60" text-anchor="middle" font-family="Oswald,Impact" font-size="16" fill="${c2}">${10 + i * 7}</text>`).join('')}<rect y="175" width="640" height="45" fill="#4b3a2a"/>`,
      home: `<rect width="640" height="220" fill="#d9c7a7"/><rect y="170" width="640" height="50" fill="#7a5a3e"/><rect x="60" y="120" width="240" height="60" rx="12" fill="#5b6b80"/><rect x="420" y="40" width="130" height="90" fill="#9cc6e8" stroke="#fff" stroke-width="6"/><rect x="330" y="50" width="60" height="80" fill="${c1}"/>`,
      draft: `<rect width="640" height="220" fill="#0a0f1e"/>${Array.from({ length: 14 }, (_, i) => `<rect x="${i * 48}" y="0" width="40" height="150" fill="${i % 2 ? c1 : '#13203d'}" opacity=".55"/>`).join('')}<rect y="150" width="640" height="70" fill="#1a2238"/><text x="320" y="60" text-anchor="middle" font-family="Oswald,Impact" font-size="40" fill="#fff" opacity=".9">DRAFT</text>
        <rect x="270" y="118" width="100" height="102" fill="#2b2f3a"/><rect x="270" y="118" width="100" height="16" fill="${c1}"/>`,
      combine: `<rect width="640" height="220" fill="#1c2534"/><rect y="140" width="640" height="80" fill="#2f6b3a"/>${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${60 + i * 100}" y="140" width="3" height="80" fill="#e9f2e9" opacity=".6"/>`).join('')}<rect x="40" y="20" width="560" height="40" fill="#0b1220"/><text x="320" y="48" text-anchor="middle" font-family="Oswald,Impact" font-size="22" fill="#ffd23f">SCOUTING COMBINE · 40 · BENCH · VERTICAL · BROAD · 3-CONE</text>`,
      campus: `<rect width="640" height="220" fill="#9fc5ea"/><rect y="150" width="640" height="70" fill="#3d8a46"/><rect x="40" y="60" width="220" height="100" fill="#b5653d"/><rect x="120" y="20" width="60" height="60" fill="#b5653d"/>${[0, 1, 2, 3].map((i) => `<rect x="${60 + i * 50}" y="90" width="20" height="30" fill="#e9e1d2"/>`).join('')}<circle cx="520" cy="110" r="45" fill="#2f6b34"/><rect x="514" y="130" width="12" height="40" fill="#5a3a20"/>`,
    }[kind] || '';
    const suit = (x) => this.person(x, 66, 1.0, '#1b2233', '#c9ccd4', { pants: '#1b2233' });
    const people = kind === 'draft' ? suit(320) + ply(480, 1) : kind === 'combine' ? ply(320, 1) + this.person(150, 70, 0.95, '#2b3b62', '#fff', { cap: '#111', pants: '#333' }) : kind === 'office' ? coach(200) + ply(470, 1) : kind === 'presser' ? ply(320, 1.05) : kind === 'field' ? coach(170) + ply(330, 1) : kind === 'locker' ? ply(320, 1) : kind === 'home' ? this.person(150, 70, 0.95, '#6b7f99', '#fff', { pants: '#333' }) + this.person(230, 74, 0.9, '#a35d6a', '#fff', { pants: '#333' }) + ply(420, 1) : ply(330, 1);
    this._parts = { bg };
    return `<svg class="cs-art" viewBox="0 0 640 220" preserveAspectRatio="xMidYMid slice">${bg}${people}</svg>`;
  },
  // v43 cinematic stage: the set (out of focus, graded), the other people as soft silhouettes, and YOU as the real 3D
  // model in the foreground, with letterbox bars, a light sweep and film grain. The illustrated SVG stays as the fallback.
  heroSide(kind) { return { presser: 'c', draft: 'r', combine: 'r', office: 'r', field: 'r', locker: 'r', home: 'l', campus: 'l' }[kind] || 'r'; },
  cine(kind, T) {
    const C = CAREER.C, P = C && C.player; this.scene(kind, T); const parts = this._parts;
    const others = '';   // the other speakers are voices in the dialogue box; the frame belongs to the player
    const hero = P && typeof APPEAR !== 'undefined' ? APPEAR.player(RTGUI.ap(P), { c1: T.c1, c2: T.c2, num: P.num, w: P.weight, hin: APPEAR.hinOf(P.height), pos: P.pos, name: P.last, size: 250, full: true }) : '';
    if (!hero || !/p3d-port/.test(hero)) return null;   // no WebGL: the illustrated scene
    const side = this.heroSide(kind);
    return `<div class="cs-cine k-${kind} s-${side}" style="overflow:hidden;--tc:${T.c1};--tc2:${T.c2}"><svg class="cs-bg" viewBox="0 0 640 220" preserveAspectRatio="xMidYMid slice">${parts.bg}</svg>
      ${others ? `<svg class="cs-sil" viewBox="0 0 640 220" preserveAspectRatio="xMidYMid slice">${others}</svg>` : ''}<div class="cs-light"></div><div class="cs-hero">${hero}</div><div class="cs-grain"></div><i class="cs-lb t"></i><i class="cs-lb b"></i></div>`;
  },
  kindFor(id) {
    id = String(id || '');
    if (/presser|media|paper|analyst|viral|heisman|scam|nil|agent|money/.test(id)) return 'presser';
    if (/camp|7v7|squat|lift|extra|battle|kcamp|k_wind|de_coach|jugs|vision|hands|youth|switch|bye|scouts|weather/.test(id)) return 'field';
    if (/family|dining|sleep|roommate|party|homecoming|tutor|homework|act|exam|econ/.test(id)) return /econ|exam|act|tutor|homework/.test(id) ? 'campus' : 'home';
    if (/locker|trench|mentor|captain|rival|portal|hotseat|tutor_mate/.test(id)) return 'locker';
    if (/film|ocfilm|latefilm|qb_keys|lunch|coach|intro|col_camp|col_newyear|arrive|transfer/.test(id)) return 'office';
    return 'campus';
  },
  // ---------------- modal player ----------------
  show(o, done) {
    const C = CAREER.C, T = o.team || this.team(C); this._me = C.player.num;
    const lines = o.lines || [], el = document.getElementById('modal');
    const cine = this.cine(o.kind || 'office', T);
    el.innerHTML = `<div class="mbox cs${cine ? ' cine' : ''}"><div class="cs-stage">${cine || this.scene(o.kind || 'office', T)}<div class="cs-title"><span>${U.esc(o.kicker || 'STORY')}</span><b>${o.title}</b></div></div>
      <div class="cs-dialog"><div class="cs-who" id="csWho"></div><div class="cs-text" id="csText"></div><div class="cs-next" id="csNext">${(typeof TOUCH !== 'undefined' && TOUCH.active) ? '▶ tap' : '▶ click / Space'}</div></div><div class="choices" id="csCh"></div></div>`;
    el.classList.remove('hidden');
    let li = 0, typing = 0;
    const who = el.querySelector('#csWho'), txt = el.querySelector('#csText'), ch = el.querySelector('#csCh'), nx = el.querySelector('#csNext');
    // v41: choices are decision cards — a choice is selected first (with its stated tradeoff split out), then confirmed;
    // a single choice ("Continue") resolves straight away. The outcome line is shown before the scene closes.
    const CH = o.choices || [{ t: 'Continue', fx: () => { } }], multi = CH.length > 1; let sel = -1, key2 = null;
    const parts = (t) => { const m = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(String(t)); return m && m[1] ? [m[1], m[2]] : [String(t), '']; };
    const showChoices = () => {
      nx.style.display = 'none';
      ch.innerHTML = (multi ? `<div class="cs-ask">MAKE YOUR CHOICE</div>` : '') + `<div class="cs-opts">${CH.map((c, i) => { const [a, h] = parts(c.t); return `<button class="btn cs-opt ${multi ? '' : 'solo'} ${i === sel ? 'sel' : ''}" data-c="${i}"><b>${U.esc(a)}</b>${h ? `<small>${U.esc(h)}</small>` : ''}${c.arcade ? '<small>Play the drill</small>' : ''}${multi ? `<i class="cs-k">${i + 1}</i>` : ''}</button>`; }).join('')}</div>`
        + (multi ? `<div class="cs-conf ${sel < 0 ? 'off' : ''}">${sel < 0 ? '<span>Select an option</span>' : `<span>Selected: <b>${U.esc(parts(CH[sel].t)[0])}</b></span><button class="btn gold" data-cconf="1">CONFIRM ▸</button>`}</div>` : '');
    };
    const next = () => {
      if (typing) { clearInterval(typing); typing = 0; txt.innerHTML = lines[li - 1].text; return; }
      if (li >= lines.length) return showChoices();
      const L = lines[li++]; who.textContent = L.who || ''; txt.innerHTML = '';
      if (/</.test(L.text)) { txt.innerHTML = L.text; if (li >= lines.length) showChoices(); return; }
      let i = 0; typing = setInterval(() => { i += 2; txt.textContent = L.text.slice(0, i); if (i >= L.text.length) { clearInterval(typing); typing = 0; if (li >= lines.length) showChoices(); } }, 16);
    };
    el.onclick = (e) => {
      if (e.target.closest('[data-cdone]')) { el.classList.add('hidden'); document.removeEventListener('keydown', key); if (key2) document.removeEventListener('keydown', key2); done && done(); return; }
      let b = e.target.closest('[data-c]');
      if (e.target.closest('[data-cconf]') && sel >= 0) b = { dataset: { c: sel } };
      else if (b && multi && +b.dataset.c !== sel) { sel = +b.dataset.c; showChoices(); return; }   // first tap selects; tapping it again (or CONFIRM) decides
      if (b) {
        const c = CH[+b.dataset.c];
        const finish = (r) => {
          if (r) CAREER.news(o.title + ': ' + r);
          if (typeof WEEK !== 'undefined') WEEK.logDecision(C, o.title, parts(c.t)[0], r);
          document.removeEventListener('keydown', key); CAREER.clampLife(); SAVE.autosave(C);
          if (r && multi && !el.classList.contains('hidden')) {   // show what it did, then close
            ch.innerHTML = `<div class="cs-out"><small>OUTCOME</small><b>${U.esc(parts(c.t)[0])}</b><span>${String(r)}</span></div><div class="cs-conf"><span></span><button class="btn gold" data-cdone="1">CONTINUE ▸</button></div>`;
            document.addEventListener('keydown', key2); return;
          }
          el.classList.add('hidden'); done && done();
        };
        key2 = (ev) => { if (ev.code === 'Space' || ev.code === 'Enter') { ev.preventDefault(); document.removeEventListener('keydown', key2); el.classList.add('hidden'); done && done(); } };
        if (c.arcade) { document.removeEventListener('keydown', key); el.classList.add('hidden'); ARCADE.practice(C, (score) => finish(c.fx && c.fx(score)), typeof c.arcade === 'string' ? c.arcade : 'EXTRA REPS'); return; }
        finish(c.fx && c.fx()); return;
      }
      if (e.target.closest('.cs-dialog') || e.target.closest('.cs-stage')) next();
    };
    const key = (e) => {
      if (ch.innerHTML && multi && /^Digit[1-9]$/.test(e.code)) { const i = +e.code.slice(5) - 1; if (i < CH.length) { sel = i; showChoices(); } return; }
      if (ch.innerHTML && multi && (e.code === 'ArrowDown' || e.code === 'ArrowUp')) { e.preventDefault(); sel = (Math.max(0, sel) + (e.code === 'ArrowDown' ? 1 : CH.length - 1)) % CH.length; showChoices(); return; }
      if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); if (ch.innerHTML) { if (multi && sel >= 0) { const bb = ch.querySelector('[data-cconf]'); if (bb) bb.click(); } return; } next(); } };
    document.addEventListener('keydown', key);
    next();
  },
  // weekly position-coach meeting, driven by your real game
  coachMeeting(C, info, done) {
    const name = this.coachName(C), P = C.player, keys = POSITIONS[P.pos].key;
    const weak = keys.slice().sort((a, b) => P.ratings[a] - P.ratings[b])[0];
    const g = info.grade, L = [];
    if (g == null) L.push({ who: name, text: `You didn't get on the field Saturday, ${P.first}. That's on both of us. Practice is your audition — win the scout-team reps.` });
    else if (g >= 87) L.push({ who: name, text: `That's the best tape you've put out. ${info.line ? 'The film backs it up: ' + info.line + '.' : ''} Everybody in this building noticed.` });
    else if (g >= 73) L.push({ who: name, text: `Solid day. Grade came back ${CAREER.letter(g)}. ${info.line ? info.line + '.' : ''} We left some plays on the field, though.` });
    else L.push({ who: name, text: `Rough one. ${CAREER.letter(g)} on the grade sheet. ${info.mistake || 'Too many mental errors'} — that can't happen if you want to be on the field late in games.` });
    L.push({ who: name, text: `This week I want ${ATTR_NAMES[weak].toLowerCase()} work. That's the gap between you and where you want to be.` });
    if (C.level === 'nfl') L.push({ who: name, text: C.pro.depth === 'Starter' ? `You're our starter. In this league, the guy behind you is always a phone call away — stay sharp.` : `You're ${C.pro.depth.toLowerCase()} right now. Reps in practice decide who plays Sunday.` });
    else if (C.level === 'college') L.push({ who: name, text: C.col.depth === 'Starter' ? `You're the starter. Keep stacking days — there's a kid behind you who wants it.` : `Depth chart says ${C.col.depth.toLowerCase()} right now, ${Math.abs(C.col.gap).toFixed(1)} behind. Trust gets earned in here and on the practice field.` });
    if (info.next) L.push({ who: name, text: `Next up: ${info.next}. Film's on your iPad tonight.` });
    this.show({ kind: 'office', kicker: 'POSITION MEETING', title: 'COACH MEETING · ' + name.toUpperCase(), lines: L, choices: [
      { t: '"Yes, Coach. I\'m on it."', fx: () => { C.life.coachTrust += 2; C.player.ratings[weak] = Math.min(99, C.player.ratings[weak] + (U.chance(0.35) ? 1 : 0)); return 'Coach Trust +2'; } },
      { t: '"Give me more reps."', fx: () => { if ((g || 0) >= 75) { C.life.coachTrust += 4; return 'He liked the hunger. Trust +4'; } C.life.coachTrust -= 2; return '"Earn them first." Trust −2'; } },
      { t: '"Can we watch film together tonight?"', fx: () => { C.week.filmBoost = (C.week.filmBoost || 0) + 3; C.life.energy -= 3; C.life.coachTrust += 1; return '+3 AWR next game'; } },
    ] }, done);
  },
  // ---------------- press releases ----------------
  quote(g, who) {
    if (g == null) return `"We'll get better this week," ${who} said.`;
    if (g >= 87) return `"That's what we recruited — a guy who shows up when it matters," ${who} said.`;
    if (g >= 73) return `"Good effort. We've got things to clean up on film," ${who} said.`;
    return `"Not our best. We'll own it and respond," ${who} said.`;
  },
};

// press-release news (kept alongside short notes)
CAREER.release = function (head, body, quote, kind) {
  const C = this.C; const dl = C.level === 'nfl' && C.pro && C.pro.team ? NFL_BY[C.pro.team].city.toUpperCase() : C.level === 'nfl' ? 'NFL' : C.level === 'college' ? (COLLEGE_BY[C.col.abbr].name.toUpperCase()) : 'ST. LOUIS';
  const when = C.level === 'nfl' ? (C.calYear || '') + ' · ' + (C.season && C.season.kind === 'nfl' ? ((C.season.schedule[C.season.gi - 1] || C.season.schedule[C.season.gi]) || {}).label || '' : 'Offseason') : C.level === 'college' ? C.calYear + ' · ' + (C.season.schedule[C.season.gi - 1] || C.season.schedule[C.season.gi] || {}).label : 'Fall 2026 · ' + ((C.season.schedule[Math.max(0, C.season.gi - 1)] || {}).label || '');
  C.news.unshift({ kind: kind || 'release', head, body, quote, dl, when, w: C.season.gi });
  if (C.news.length > 40) C.news.pop();
};
CAREER.newsHTML = function (n, max) {
  return (this.C.news || []).slice(0, n).map((x) => x.kind ? `<div class="prel ${x.kind}"><div class="pr-top"><span>${x.kind === 'release' ? 'PRESS RELEASE' : x.kind === 'offer' ? 'RECRUITING WIRE' : 'TEAM NEWS'}</span><i>${U.esc(x.when || '')}</i></div><b>${x.head}</b><p><span class="dl">${U.esc(x.dl)} —</span> ${x.body}</p>${x.quote ? `<span class="qt">${x.quote}</span>` : ''}</div>` : `<div class="note">${x.t}</div>`).join('') || '<div class="dim">No news yet.</div>';
};
