'use strict';
// =====================================================================
//  BRANDING DATABASE — one place for every team's identity: stadium, colors, helmet,
//  facemask, stripes, pants and number style. Official logos and wordmarks are trademarks,
//  so the game draws faithful original stand-ins (team-colored crests, monograms and stripe
//  patterns) instead of copying licensed artwork. Update this file between seasons.
// =====================================================================
const STADIUMS = {
  // college
  BAMA: 'Bryant-Denny Stadium', UGA: 'Sanford Stadium', TEX: 'Darrell K Royal-Texas Memorial Stadium', LSU: 'Tiger Stadium', OU: 'Gaylord Family Oklahoma Memorial Stadium', TENN: 'Neyland Stadium', TAMU: 'Kyle Field', MISS: 'Vaught-Hemingway Stadium',
  FLA: 'Ben Hill Griffin Stadium', AUB: 'Jordan-Hare Stadium', MIZ: 'Memorial Stadium (Faurot Field)', SCAR: 'Williams-Brice Stadium', ARK: 'Donald W. Reynolds Razorback Stadium', UK: 'Kroger Field', MSST: 'Davis Wade Stadium', VAN: 'FirstBank Stadium',
  OSU: 'Ohio Stadium', MICH: 'Michigan Stadium', ORE: 'Autzen Stadium', PSU: 'Beaver Stadium', USC: 'Los Angeles Memorial Coliseum', IU: 'Memorial Stadium', IOWA: 'Kinnick Stadium', NEB: 'Memorial Stadium', WASH: 'Husky Stadium', WIS: 'Camp Randall Stadium',
  ILL: 'Memorial Stadium', UCLA: 'Rose Bowl', MINN: 'Huntington Bank Stadium', MSU: 'Spartan Stadium', MD: 'SECU Stadium', PUR: 'Ross-Ade Stadium', NU: 'Ryan Field', RUTG: 'SHI Stadium',
  UTAH: 'Rice-Eccles Stadium', KSU: 'Bill Snyder Family Stadium', BYU: 'LaVell Edwards Stadium', ISU: 'Jack Trice Stadium', OKST: 'Boone Pickens Stadium', TTU: 'Jones AT&T Stadium', ASU: 'Mountain America Stadium', COLO: 'Folsom Field', TCU: 'Amon G. Carter Stadium',
  BAY: 'McLane Stadium', KU: 'David Booth Kansas Memorial Stadium', ARIZ: 'Arizona Stadium', CIN: 'Nippert Stadium', HOU: 'TDECU Stadium', UCF: 'FBC Mortgage Stadium', WVU: 'Milan Puskar Stadium',
  CLEM: 'Memorial Stadium', MIA: 'Hard Rock Stadium', FSU: 'Doak Campbell Stadium', LOU: 'L&N Federal Credit Union Stadium', SMU: 'Gerald J. Ford Stadium', UNC: 'Kenan Stadium', NCST: 'Carter-Finley Stadium', GT: 'Bobby Dodd Stadium', VT: 'Lane Stadium',
  DUKE: 'Wallace Wade Stadium', PITT: 'Acrisure Stadium', SYR: 'JMA Wireless Dome', STAN: 'Stanford Stadium', UVA: 'Scott Stadium', BC: 'Alumni Stadium', CAL: 'California Memorial Stadium', WAKE: 'Allegacy Federal Credit Union Stadium', ND: 'Notre Dame Stadium',
  BSU: 'Albertsons Stadium', MEM: 'Simmons Bank Liberty Stadium', TUL: 'Yulman Stadium', JMU: 'Bridgeforth Stadium', APP: 'Kidd Brewer Stadium', UTSA: 'Alamodome', LIB: 'Williams Stadium', TOL: 'Glass Bowl', OHIO: 'Peden Stadium', MOST: 'Plaster Stadium',
  NDSU: 'Fargodome', SDST: 'Dana J. Dykhouse Stadium', MONT: 'Washington-Grizzly Stadium', SEMO: 'Houck Field', ILST: 'Hancock Stadium', UNI: 'UNI-Dome',
  // NFL
  BUF: 'Highmark Stadium', MIA_N: 'Hard Rock Stadium', NE: 'Gillette Stadium', NYJ: 'MetLife Stadium', BAL: 'M&T Bank Stadium', CIN_N: 'Paycor Stadium', CLE: 'Huntington Bank Field', PIT: 'Acrisure Stadium', HOU_N: 'NRG Stadium', IND: 'Lucas Oil Stadium', JAX: 'EverBank Stadium', TEN: 'Nissan Stadium',
  DEN: 'Empower Field at Mile High', KC: 'GEHA Field at Arrowhead Stadium', LV: 'Allegiant Stadium', LAC: 'SoFi Stadium', DAL: 'AT&T Stadium', NYG: 'MetLife Stadium', PHI: 'Lincoln Financial Field', WAS: 'Northwest Stadium', CHI: 'Soldier Field', DET: 'Ford Field', GB: 'Lambeau Field', MIN: 'U.S. Bank Stadium',
  ATL: 'Mercedes-Benz Stadium', CAR: 'Bank of America Stadium', NO: 'Caesars Superdome', TB: 'Raymond James Stadium', ARI: 'State Farm Stadium', ARZ: 'State Farm Stadium', LAR: 'SoFi Stadium', SF: "Levi's Stadium", SEA: 'Lumen Field',
};
// helmet: shell color · mask: facemask color · stripes: center stripe colors (outside → in) · pants: home pants · numHelmet: numbers on the helmet side
const BRAND = {
  BAMA: { helmet: '#9e1b32', mask: '#9aa0a6', stripes: [], pants: '#ffffff', numHelmet: true, font: 'block' },
  UGA: { helmet: '#ba0c2f', mask: '#9aa0a6', stripes: ['#ffffff', '#000000', '#ffffff'], pants: '#c0c0c0', font: 'block' },
  OSU: { helmet: '#a8adb4', mask: '#9aa0a6', stripes: ['#bb0000', '#ffffff', '#bb0000'], pants: '#a8adb4', font: 'block' },
  MICH: { helmet: '#00274c', mask: '#00274c', stripes: ['#ffcb05', '#ffcb05', '#ffcb05'], pants: '#ffcb05', font: 'block' },
  TEX: { helmet: '#ffffff', mask: '#9aa0a6', stripes: [], pants: '#ffffff', font: 'block' },
  LSU: { helmet: '#fdd023', mask: '#ffffff', stripes: ['#461d7c', '#ffffff', '#461d7c'], pants: '#fdd023', font: 'block' },
  ORE: { helmet: '#154733', mask: '#154733', stripes: [], pants: '#154733', font: 'modern' },
  MIZ: { helmet: '#000000', mask: '#f1b82d', stripes: [], pants: '#f1b82d', font: 'block' },
  ND: { helmet: '#c99700', mask: '#0c2340', stripes: [], pants: '#c99700', font: 'block' },
  PSU: { helmet: '#ffffff', mask: '#9aa0a6', stripes: ['#041e42'], pants: '#ffffff', font: 'block' },
  USC: { helmet: '#990000', mask: '#9aa0a6', stripes: ['#ffc72c'], pants: '#ffc72c', font: 'block' },
  CLEM: { helmet: '#ffffff', mask: '#f56600', stripes: [], pants: '#ffffff', font: 'block' },
  FSU: { helmet: '#ceb888', mask: '#782f40', stripes: ['#782f40', '#ffffff', '#782f40'], pants: '#ceb888', font: 'block' },
  KC: { helmet: '#e31837', mask: '#9aa0a6', stripes: ['#ffffff'], pants: '#ffffff', font: 'block' },
  PIT: { helmet: '#101820', mask: '#9aa0a6', stripes: ['#ffb612'], pants: '#ffb612', font: 'block' },
  DAL: { helmet: '#869397', mask: '#002244', stripes: ['#003594', '#ffffff', '#003594'], pants: '#869397', font: 'block' },
  GB: { helmet: '#ffb612', mask: '#203731', stripes: ['#203731', '#ffffff', '#203731'], pants: '#ffb612', font: 'block' },
  CHI: { helmet: '#0b162a', mask: '#9aa0a6', stripes: ['#c83803', '#ffffff', '#c83803'], pants: '#ffffff', font: 'block' },
};
const BRANDING = {
  stadium(abbr, lvl) { const k = lvl === 'nfl' && STADIUMS[abbr + '_N'] ? abbr + '_N' : abbr; const real = lvl !== 'nfl' && typeof REAL_CFB !== 'undefined' && REAL_CFB[abbr]; return (real && real.stadium) || STADIUMS[k] || (abbr + ' Stadium'); },
  of(abbr) { return BRAND[abbr] || null; },
  // apply a team's real-world uniform identity to an engine uniform object
  dress(uni, abbr, home) {
    const B = BRAND[abbr]; if (!B || !uni) return uni;
    const u = Object.assign({}, uni); u.helmet = B.helmet; u.mask = B.mask; u.stripes = B.stripes; if (B.stripes.length) u.stripe = B.stripes[Math.floor(B.stripes.length / 2)]; u.numHelmet = !!B.numHelmet; u.abbr = abbr; u.noName = !!B.noName;   // B.noName: teams whose jerseys carry no names
    if (home && B.pants) u.pants = B.pants; return u;
  },
};
// ---------------- team logos ----------------
// Original badge-style marks built from each team's real colors and abbreviation (no copied trademarks).
// One function for every mode: franchise, career, multiplayer, quick game, team pickers and scoreboards.
BRANDING.SHAPES = {
  shield: 'M50 4 L90 18 L86 62 Q78 86 50 97 Q22 86 14 62 L10 18Z',
  round: 'M50 4 A46 46 0 1 1 49.9 4Z',
  hex: 'M50 3 L91 26 L91 74 L50 97 L9 74 L9 26Z',
  badge: 'M14 8 H86 V60 Q86 84 50 97 Q14 84 14 60Z',
  oct: 'M31 4 H69 L96 31 V69 L69 96 H31 L4 69 V31Z',
};
BRANDING.hash = function (s) { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
BRANDING.logo = function (t, sz = 44, opt = {}) {
  if (!t) return '';
  const abbr = String(t.abbr || '?'), id = 'lg' + (t.id || abbr) + sz + (opt.k || ''), B = BRAND[abbr] || {}, h = this.hash(abbr + (t.lg || (t.id && t.id[0]) || ''));
  const nfl = t.lg === 'nfl' || (t.id && t.id[0] === 'N') || (!t.lg && !t.id && typeof NFL_BY !== 'undefined' && NFL_BY[abbr] && !(typeof COLLEGE_BY !== 'undefined' && COLLEGE_BY[abbr]));
  const shape = this.SHAPES[(nfl ? ['round', 'shield', 'oct', 'hex'] : ['shield', 'badge', 'hex', 'round'])[h % 4]];
  const c1 = t.c1 || B.helmet || '#334', c2 = t.c2 || '#ddd', light = typeof RN !== 'undefined' && RN.isLight ? RN.isLight(c1) : false;
  const sh = (c, a) => typeof RN !== 'undefined' && RN.shade ? RN.shade(c, a) : c;
  const f = abbr.length >= 4 ? 22 : abbr.length === 3 ? 29 : 36, ink = c2 === c1 ? (light ? '#111' : '#fff') : c2;
  const stripe = (B.stripes && B.stripes.length) ? B.stripes : [c2];
  const band = h % 3 === 0 ? `<rect x="0" y="22" width="100" height="7" fill="${stripe[0]}" opacity=".9" clip-path="url(#k${id})"/>` : h % 3 === 1 ? stripe.map((c, i) => `<rect x="${46 - stripe.length * 3 + i * 6}" y="0" width="5" height="100" fill="${c}" opacity=".85" clip-path="url(#k${id})"/>`).join('') : `<path d="M0 78 L100 58 L100 70 L0 90Z" fill="${c2}" opacity=".8" clip-path="url(#k${id})"/>`;
  return `<svg class="crest logo" width="${sz}" height="${sz}" viewBox="0 0 100 100" aria-label="${abbr} logo"><defs><linearGradient id="g${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sh(c1, 30)}"/><stop offset="1" stop-color="${sh(c1, -30)}"/></linearGradient><clipPath id="k${id}"><path d="${shape}"/></clipPath></defs>
    <path d="${shape}" fill="url(#g${id})"/>${band}<path d="${shape}" fill="none" stroke="${c2}" stroke-width="6"/><path d="${shape}" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="1.5"/>
    <text x="50" y="${54 + f * 0.36}" text-anchor="middle" font-family="Oswald,Impact,sans-serif" font-weight="900" font-size="${f}" ${abbr.length >= 4 ? 'textLength="56" lengthAdjust="spacingAndGlyphs"' : ''} fill="${ink}" stroke="rgba(0,0,0,.45)" stroke-width="1.2" paint-order="stroke">${abbr.replace(/[<&>"]/g, '')}</text></svg>`;
};
// look a team up by abbreviation (and league when ambiguous) for any mode
BRANDING.team = function (abbr, lg) {
  const n = typeof NFL_BY !== 'undefined' && NFL_BY[abbr], c = typeof COLLEGE_BY !== 'undefined' && COLLEGE_BY[abbr];
  const t = lg === 'nfl' ? n : lg === 'college' ? c : (c || n); if (!t) return { abbr, c1: '#333', c2: '#ccc' };
  return { abbr, c1: t.c1, c2: t.c2, lg: t === n ? 'nfl' : 'college', name: t.city ? t.city + ' ' + t.name : t.name };
};

// ---------------- stadium character ----------------
// What makes each place look like itself, from public stadium descriptions and photos. Fields (all optional):
//   shape: 'bowl' (seats all round) · 'horseshoe' (one end open) · 'sides' (sideline grandstands only) · 'hs' (home
//          bleachers + press box, smaller visitor bleachers, open ends)
//   cap: capacity (sizes the decks) · track: running-track colour (null = none) · turf: [light, dark] mowing stripes
//   ez: 'checker' end zones (ezAlt colour) · hedge: hedges ring the field · scene: what's beyond the open end /
//   above the rim ('trees' | 'hill' | 'skyline' | 'mountains' | 'lake') · hill: letters on the hillside (CBC)
//   bleacher: seat colour for aluminium bleachers
const STADIUM_FX = {
  // CBC High School, W. Michael Ross Stadium (Town and Country, MO): ~3,000 seats; big home grandstand with the
  // press box on top, smaller visitor bleachers across, red track, purple end zones with CADETS in gold, trees and
  // the white C B C letters on the hill beyond the field
  CBC: { shape: 'hs', cap: 3000, track: '#b4473a', turf: ['#4f9a3c', '#3a8231'], scene: 'trees', hill: 'C B C', bleacher: '#8e98a6', ezTxtCol: '#d9c48a' },
  // college
  OSU: { shape: 'horseshoe', cap: 102780, scene: 'skyline' },                 // the Horseshoe: double-decked, south end open
  MICH: { shape: 'bowl', cap: 107601, single: true, scene: 'trees' },         // the Big House: one huge bowl dug into the ground
  PSU: { shape: 'bowl', cap: 106572, scene: 'mountains' },                    // Beaver Stadium, Mount Nittany beyond
  TENN: { shape: 'bowl', cap: 101915, ez: 'checker', ezAlt: '#ffffff', scene: 'lake' },   // Neyland: orange & white checkerboard end zones, the river
  BAMA: { shape: 'bowl', cap: 101821 },
  TEX: { shape: 'horseshoe', cap: 100119, scene: 'skyline' },                 // DKR: Austin skyline over the open south end
  LSU: { shape: 'bowl', cap: 102321 },                                        // Death Valley
  UGA: { shape: 'horseshoe', cap: 92746, hedge: true, scene: 'trees' },       // between the hedges; railroad-track end open
  TAMU: { shape: 'bowl', cap: 102733 },
  AUB: { shape: 'bowl', cap: 88043 },
  FLA: { shape: 'bowl', cap: 88548 },                                         // the Swamp
  CLEM: { shape: 'bowl', cap: 81500, scene: 'hill' },                        // the Hill behind the east end zone
  OU: { shape: 'horseshoe', cap: 80126 },
  USC: { shape: 'bowl', cap: 77500, single: true, track: null },              // the Coliseum: one deep classic bowl
  UCLA: { shape: 'bowl', cap: 89702, single: true, scene: 'mountains' },      // Rose Bowl: single bowl, San Gabriel Mountains
  WASH: { shape: 'horseshoe', cap: 70083, scene: 'lake' },                    // Husky Stadium opens onto Lake Washington
  ORE: { shape: 'horseshoe', cap: 54000, scene: 'trees' },
  BSU: { shape: 'sides', cap: 36387, turf: ['#2a63d6', '#2253bd'], scene: 'mountains' },   // the blue turf
  EWU: { shape: 'sides', cap: 8600, turf: ['#c8373a', '#b02f32'] },          // the red turf
  NEB: { shape: 'bowl', cap: 85458 }, IOWA: { shape: 'bowl', cap: 69250 }, WIS: { shape: 'bowl', cap: 76057 },
  ND: { shape: 'bowl', cap: 77622, single: true, scene: 'skyline' },
  UTAH: { shape: 'horseshoe', cap: 51444, scene: 'mountains' }, COLO: { shape: 'horseshoe', cap: 50183, scene: 'mountains' },
  MIZ: { shape: 'horseshoe', cap: 57321, scene: 'hill', hill: 'M' },          // Faurot Field: the rock "M" on the north end hill
  KSU: { shape: 'bowl', cap: 50000 }, BYU: { shape: 'bowl', cap: 62073, scene: 'mountains' }, STAN: { shape: 'bowl', cap: 50424, scene: 'trees' },
  APP: { shape: 'sides', cap: 30000, scene: 'mountains' }, NDSU: { shape: 'bowl', roof: true }, UNI: { shape: 'bowl', roof: true }, SYR: { shape: 'bowl', roof: true }, UTSA: { shape: 'bowl', roof: true },
};
BRANDING.venueFx = function (abbr, level) {
  if (!abbr) return null; const a = String(abbr);
  const k = level === 'nfl' ? (STADIUM_FX[a + '_N'] ? a + '_N' : null) : (STADIUM_FX[a] ? a : null);
  return k ? STADIUM_FX[k] : null;
};
// fold a team's stadium character into a venue: capacity sets the decks, HS fields get bleachers and a track
BRANDING.venue = function (base, abbr, level) {
  const v = Object.assign({}, base), fx = this.venueFx(abbr, level);
  if (level === 'hs' && !fx) Object.assign(v, { shape: 'hs', track: '#a8503b', scene: 'trees', bleacher: '#8e98a6' });
  if (!fx) return v;
  Object.assign(v, fx);
  if (fx.cap) {
    if (fx.cap < 6000) { v.rows = 9; v.awayRows = 4; v.upper = 0; v.board = 1; v.press = true; }
    else if (fx.cap < 40000) { v.rows = 12; v.upper = 0; v.board = 1; }
    else if (fx.single) { v.rows = 24; v.upper = 0; v.board = 2; v.press = true; }
    else { v.rows = Math.round(12 + fx.cap / 25000); v.upper = Math.round(4 + fx.cap / 9000); v.board = 2; v.press = true; }
  }
  return v;
};
