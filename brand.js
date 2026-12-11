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
    const u = Object.assign({}, uni); u.helmet = B.helmet; u.mask = B.mask; u.stripes = B.stripes; if (B.stripes.length) u.stripe = B.stripes[Math.floor(B.stripes.length / 2)]; u.numHelmet = !!B.numHelmet;
    if (home && B.pants) u.pants = B.pants; return u;
  },
};
