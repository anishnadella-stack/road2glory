'use strict';
// =====================================================================
//  NFL DATA — 32 teams in their real divisions, uniforms, roof types, contract math, shop
//  Money figures anchored to published 2026 numbers (cap $301.2M, rookie minimum $885K,
//  No. 1 pick ≈ $57.3M/4 yrs); later seasons are projected, not real.
// =====================================================================
U.ordN = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };

const NFL_TEAMS = [
  // AFC
  { abbr: 'BUF', city: 'Buffalo', name: 'Bills', conf: 'AFC', div: 'East', c1: '#00338D', c2: '#C60C30', cold: 1 },
  { abbr: 'MIA', city: 'Miami', name: 'Dolphins', conf: 'AFC', div: 'East', c1: '#008E97', c2: '#FC4C02' },
  { abbr: 'NE', city: 'New England', name: 'Patriots', conf: 'AFC', div: 'East', c1: '#002244', c2: '#C60C30', cold: 1 },
  { abbr: 'NYJ', city: 'New York', name: 'Jets', conf: 'AFC', div: 'East', c1: '#125740', c2: '#ffffff', cold: 1 },
  { abbr: 'BAL', city: 'Baltimore', name: 'Ravens', conf: 'AFC', div: 'North', c1: '#241773', c2: '#9E7C0C', cold: 1 },
  { abbr: 'CIN', city: 'Cincinnati', name: 'Bengals', conf: 'AFC', div: 'North', c1: '#FB4F14', c2: '#000000', cold: 1 },
  { abbr: 'CLE', city: 'Cleveland', name: 'Browns', conf: 'AFC', div: 'North', c1: '#311D00', c2: '#FF3C00', cold: 1 },
  { abbr: 'PIT', city: 'Pittsburgh', name: 'Steelers', conf: 'AFC', div: 'North', c1: '#101820', c2: '#FFB612', cold: 1 },
  { abbr: 'HOU', city: 'Houston', name: 'Texans', conf: 'AFC', div: 'South', c1: '#03202F', c2: '#A71930', roof: 1 },
  { abbr: 'IND', city: 'Indianapolis', name: 'Colts', conf: 'AFC', div: 'South', c1: '#002C5F', c2: '#A2AAAD', roof: 1 },
  { abbr: 'JAX', city: 'Jacksonville', name: 'Jaguars', conf: 'AFC', div: 'South', c1: '#006778', c2: '#D7A22A' },
  { abbr: 'TEN', city: 'Tennessee', name: 'Titans', conf: 'AFC', div: 'South', c1: '#0C2340', c2: '#4B92DB' },
  { abbr: 'DEN', city: 'Denver', name: 'Broncos', conf: 'AFC', div: 'West', c1: '#FB4F14', c2: '#002244', cold: 1 },
  { abbr: 'KC', city: 'Kansas City', name: 'Chiefs', conf: 'AFC', div: 'West', c1: '#E31837', c2: '#FFB81C', cold: 1 },
  { abbr: 'LV', city: 'Las Vegas', name: 'Raiders', conf: 'AFC', div: 'West', c1: '#000000', c2: '#A5ACAF', roof: 1 },
  { abbr: 'LAC', city: 'Los Angeles', name: 'Chargers', conf: 'AFC', div: 'West', c1: '#0080C6', c2: '#FFC20E', roof: 1 },
  // NFC
  { abbr: 'DAL', city: 'Dallas', name: 'Cowboys', conf: 'NFC', div: 'East', c1: '#003594', c2: '#869397', roof: 1 },
  { abbr: 'NYG', city: 'New York', name: 'Giants', conf: 'NFC', div: 'East', c1: '#0B2265', c2: '#A71930', cold: 1 },
  { abbr: 'PHI', city: 'Philadelphia', name: 'Eagles', conf: 'NFC', div: 'East', c1: '#004C54', c2: '#A5ACAF', cold: 1 },
  { abbr: 'WAS', city: 'Washington', name: 'Commanders', conf: 'NFC', div: 'East', c1: '#5A1414', c2: '#FFB612', cold: 1 },
  { abbr: 'CHI', city: 'Chicago', name: 'Bears', conf: 'NFC', div: 'North', c1: '#0B162A', c2: '#C83803', cold: 1 },
  { abbr: 'DET', city: 'Detroit', name: 'Lions', conf: 'NFC', div: 'North', c1: '#0076B6', c2: '#B0B7BC', roof: 1 },
  { abbr: 'GB', city: 'Green Bay', name: 'Packers', conf: 'NFC', div: 'North', c1: '#203731', c2: '#FFB612', cold: 1 },
  { abbr: 'MIN', city: 'Minnesota', name: 'Vikings', conf: 'NFC', div: 'North', c1: '#4F2683', c2: '#FFC62F', roof: 1 },
  { abbr: 'ATL', city: 'Atlanta', name: 'Falcons', conf: 'NFC', div: 'South', c1: '#A71930', c2: '#000000', roof: 1 },
  { abbr: 'CAR', city: 'Carolina', name: 'Panthers', conf: 'NFC', div: 'South', c1: '#0085CA', c2: '#101820' },
  { abbr: 'NO', city: 'New Orleans', name: 'Saints', conf: 'NFC', div: 'South', c1: '#101820', c2: '#D3BC8D', roof: 1 },
  { abbr: 'TB', city: 'Tampa Bay', name: 'Buccaneers', conf: 'NFC', div: 'South', c1: '#D50A0A', c2: '#34302B' },
  { abbr: 'ARI', city: 'Arizona', name: 'Cardinals', conf: 'NFC', div: 'West', c1: '#97233F', c2: '#ffffff', roof: 1 },
  { abbr: 'LAR', city: 'Los Angeles', name: 'Rams', conf: 'NFC', div: 'West', c1: '#003594', c2: '#FFA300', roof: 1 },
  { abbr: 'SF', city: 'San Francisco', name: '49ers', conf: 'NFC', div: 'West', c1: '#AA0000', c2: '#B3995D' },
  { abbr: 'SEA', city: 'Seattle', name: 'Seahawks', conf: 'NFC', div: 'West', c1: '#002244', c2: '#69BE28', cold: 1 },
];
const NFL_BY = Object.fromEntries(NFL_TEAMS.map((t) => [t.abbr, t]));
const NFL_DIVS = ['East', 'North', 'South', 'West'];
const NFL_THANKSGIVING_HOSTS = ['DET', 'DAL']; // traditional Thanksgiving Day hosts

// Bigger name pools for rosters, draft classes and jersey nameplates
const NAME_FIRST = ['Marcus', 'Jalen', 'Tyler', 'Caleb', 'Dominic', 'Isaiah', 'Luke', 'Cam', 'Drew', 'Elijah', 'Mason', 'Trey', 'Owen', 'Bryce', 'Xavier', 'Nolan', 'Andre', 'DeShawn', 'Malik', 'Jordan', 'Chris', 'Brandon', 'Devin', 'Darius', 'Tre', 'Javon', 'Kendrick', 'Logan', 'Garrett', 'Austin', 'Ty', 'Quinn', 'Rashad', 'Zion', 'Micah', 'Jaylen', 'Carson', 'Bo', 'Desmond', 'Terrell', 'Emeka', 'Kofi', 'Mateo', 'Diego', 'Tanner', 'Colby', 'Hunter', 'Keon', 'Amari', 'Jabari', 'Kobe', 'Reggie', 'Dante', 'Sam', 'Jake', 'Nate', 'Riley', 'Grant', 'Parker', 'Wyatt'];
const NAME_LAST = ['Brooks', 'Carter', 'Mitchell', 'Hayes', 'Reed', 'Sullivan', 'Coleman', 'Wallace', 'Bennett', 'Price', 'Ford', 'Murphy', 'Gray', 'Porter', 'Diaz', 'Kim', 'Johnson', 'Williams', 'Jackson', 'Harris', 'Robinson', 'Walker', 'Young', 'Allen', 'Wright', 'Scott', 'Green', 'Baker', 'Adams', 'Nelson', 'Hill', 'Campbell', 'Roberts', 'Turner', 'Phillips', 'Parker', 'Evans', 'Edwards', 'Collins', 'Stewart', 'Morris', 'Rogers', 'Cook', 'Morgan', 'Bell', 'Bailey', 'Rivera', 'Cooper', 'Richardson', 'Cox', 'Howard', 'Ward', 'Torres', 'Peterson', 'Ramirez', 'James', 'Watson', 'Henderson', 'Jenkins', 'Perry', 'Powell', 'Long', 'Patterson', 'Hughes', 'Flores', 'Washington', 'Butler', 'Simmons', 'Foster', 'Bryant', 'Alexander', 'Russell', 'Griffin', 'Hamilton', 'Graham', 'Okafor', 'Mensah', 'Tuilagi', 'Fifita', 'Nwosu', 'Adeyemi', 'Lockett', 'Kelce', 'Boateng', 'Moss', 'Sanders', 'Dawkins', 'Battle', 'Fortune', 'Banks'];
const rndName = () => U.pick(NAME_FIRST) + ' ' + U.pick(NAME_LAST);

// ---------------- money ----------------
const CAP_2026 = 301.2; // $M, published
const NFLM = {
  // published 2026 cap; later years projected at +5.5%/yr (clearly labelled in the UI)
  cap(year) { return year <= 2026 ? CAP_2026 : CAP_2026 * Math.pow(1.055, year - 2026); },
  capProjected(year) { return year > 2026; },
  // rookie minimum: $885K (2026), $930K (2027, per CBA schedule); later years projected
  minSalary(year, exp) {
    const base = year <= 2026 ? 0.885 : year === 2027 ? 0.93 : 0.93 + 0.045 * (year - 2027);
    const step = [0, 0.12, 0.19, 0.26, 0.33, 0.33, 0.33, 0.415][Math.min(7, exp || 0)];
    return base + step * (base / 0.885);
  },
  // rookie wage scale: 4-year totals ($M) by pick, anchored to the 2026 scale and scaled with the cap
  RS_2026: [[1, 57.3], [5, 45], [10, 32], [14, 24.2], [20, 20.8], [32, 16.8], [64, 8.3], [100, 6.3], [140, 5.3], [180, 4.8], [220, 4.6], [257, 4.4]],
  rookieDeal(pick, year) {
    const T = this.RS_2026, f = this.cap(year) / CAP_2026;
    let v = T[T.length - 1][1];
    for (let i = 1; i < T.length; i++) if (pick <= T[i][0]) { const [x0, y0] = T[i - 1], [x1, y1] = T[i]; v = Math.exp(Math.log(y0) + (Math.log(y1) - Math.log(y0)) * (pick - x0) / (x1 - x0)); break; }
    const total = v * f, bonusShare = pick <= 32 ? 0.62 : pick <= 64 ? 0.4 : pick <= 100 ? 0.22 : 0.1;
    return { years: 4, total, bonus: total * bonusShare, guar: pick <= 32 ? 1 : pick <= 64 ? 0.55 : 0.2, option: pick <= 32 };
  },
  // top-of-market APY as share of the cap, by position (approximate current market shape)
  TOP_SHARE: { QB: 0.2, WR: 0.135, DE: 0.135, CB: 0.105, LB: 0.075, HB: 0.065, K: 0.022 },
  marketAPY(pos, ovr, age, year) {
    const top = this.cap(year) * this.TOP_SHARE[pos];
    const q = U.clamp((ovr - 62) / 35, 0, 1);
    let v = top * Math.pow(q, 2.1);
    const ageF = age >= 33 ? 0.55 : age >= 31 ? 0.72 : age >= 29 ? 0.88 : 1;
    return Math.max(this.minSalary(year, 4), v * ageF);
  },
  fmt(m) { if (m == null) return '—'; m = +m; return m >= 1 ? '$' + (m >= 100 ? m.toFixed(0) : m.toFixed(1)) + 'M' : '$' + Math.round(m * 1000) + 'K'; },
};

// ---------------- shop ----------------
// cost in $M. kind: 'boost' (temporary, N games), 'perm' (permanent upgrade), 'life' (lifestyle)
const SHOP = [
  { id: 'film', kind: 'boost', name: 'Film tablet + analyst', cost: 0.015, games: 3, fx: { AWR: 4 }, d: '+4 Awareness for 3 games' },
  { id: 'speed', kind: 'boost', name: 'Speed coach (one week)', cost: 0.06, games: 2, fx: { SPD: 2, ACC: 3 }, d: '+2 SPD, +3 ACC for 2 games' },
  { id: 'posx', kind: 'boost', name: 'Position specialist session', cost: 0.08, games: 3, fx: 'pos3', d: '+3 to your top position skills for 3 games' },
  { id: 'massage', kind: 'boost', name: 'Massage & recovery team', cost: 0.025, games: 3, fx: { STA: 5 }, energy: 15, d: '+5 STA for 3 games, +15 energy now' },
  { id: 'cryo', kind: 'boost', name: 'Cryo / hyperbaric package', cost: 0.04, games: 4, inj: 0.5, energy: 10, d: 'Halves injury risk for 4 games, +10 energy' },
  { id: 'scout', kind: 'boost', name: 'Opponent scouting report', cost: 0.02, games: 1, fx: { AWR: 6 }, d: '+6 Awareness next game' },
  { id: 'jugs', kind: 'boost', name: 'Jugs machine + hands coach', cost: 0.03, games: 3, fx: { CTH: 4, CIT: 3 }, d: '+4 Catching, +3 Catch in Traffic for 3 games' },
  { id: 'strength', kind: 'boost', name: 'Strength camp', cost: 0.05, games: 3, fx: { STR: 3, BTK: 2, TRK: 2 }, d: '+3 STR, +2 Break Tackle & Trucking for 3 games' },
  { id: 'yoga', kind: 'boost', name: 'Yoga & mobility block', cost: 0.03, games: 4, fx: { AGI: 3 }, inj: 0.7, d: '+3 Agility and 30% lower injury risk for 4 games' },
  { id: 'meals', kind: 'boost', name: 'Nutritionist meal prep', cost: 0.035, games: 3, fx: { STA: 3, SPD: 1 }, d: '+3 STA, +1 SPD for 3 games' },
  { id: 'sleep', kind: 'boost', name: 'Sleep pod & biometrics', cost: 0.03, games: 4, fx: { STA: 3 }, energy: 20, d: '+20 energy now, +3 STA for 4 games' },
  { id: 'elite', kind: 'boost', name: 'Elite position guru (in-season)', cost: 0.18, games: 2, fx: 'pos5', d: '+5 to your top position skills for 2 games' },
  { id: 'chef', kind: 'perm', name: 'Personal chef', cost: 0.35, d: 'Slows physical decline 25%, +2 STA once', once: true },
  { id: 'trainer', kind: 'perm', name: 'Full-time personal trainer', cost: 0.6, d: '+1 to two position skills every offseason; slows decline 15%', once: true },
  { id: 'gym', kind: 'perm', name: 'Home training facility', cost: 2.5, d: '+2 skill points every week', once: true },
  { id: 'mind', kind: 'perm', name: 'Mental performance coach', cost: 0.2, d: 'Stadium Pulse affects you 40% less; +1 AWR each offseason', once: true },
  { id: 'found', kind: 'perm', name: 'Start a charitable foundation', cost: 1.0, d: '+Brand; makes you eligible for Man of the Year consideration', once: true },
  { id: 'pool', kind: 'perm', name: 'Recovery pool & cold tubs at home', cost: 0.9, d: 'Injuries heal twice as fast', once: true },
  { id: 'speedlab', kind: 'perm', name: 'Private speed lab', cost: 1.5, d: 'Speed & acceleration decline 20% slower', once: true },
  { id: 'analytics', kind: 'perm', name: 'Personal analytics staff', cost: 1.2, d: '+1 skill point every week, +1 AWR each offseason', once: true },
  { id: 'jet', kind: 'perm', name: 'Private jet', cost: 12, brand: 6, d: '+5 energy every week (no more commercial flights), +6 Brand', once: true },
  { id: 'cbc', kind: 'life', name: 'Donate to your high school program', cost: 0.5, brand: 3, energy: 5, d: '+3 Brand, +5 energy · your name on the weight room', once: true },
  { id: 'camp', kind: 'life', name: 'Host a youth football camp', cost: 0.25, brand: 3, d: '+3 Brand' },
  { id: 'watch', kind: 'life', name: 'Diamond watch', cost: 0.08, brand: 1, d: '+1 Brand', once: true },
  { id: 'resto', kind: 'life', name: 'Open a restaurant', cost: 1.8, brand: 4, d: '+4 Brand', once: true },
  { id: 'boat', kind: 'life', name: 'Yacht', cost: 4, brand: 5, d: '+5 Brand', once: true },
  { id: 'car', kind: 'life', name: 'Supercar', cost: 0.4, brand: 4, d: '+4 Brand', once: true },
  { id: 'chain', kind: 'life', name: 'Custom chain', cost: 0.12, brand: 2, d: '+2 Brand', once: true },
  { id: 'house', kind: 'life', name: 'House for your parents', cost: 1.5, brand: 3, energy: 20, d: 'Peace of mind: +20 energy, +3 Brand', once: true },
  { id: 'mansion', kind: 'life', name: 'Mansion', cost: 8, brand: 8, d: '+8 Brand', once: true },
];

// position-specific decline onset (age) and ratings that decline
const DECLINE = { HB: 27, WR: 29, CB: 29, LB: 30, DE: 30, QB: 32, K: 35 };
const PHYS = ['SPD', 'ACC', 'AGI', 'JMP', 'STA', 'STR'];
