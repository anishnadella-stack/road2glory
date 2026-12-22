'use strict';
// =====================================================================
//  REAL ROSTERS
//  CBC: 2026 varsity roster (MaxPreps list supplied by the player) with this season's starters
//  (QB Daylen Austin-Harvey; WR Arness Webb, Isaiah Thomas, Kingston McPike; RB Jaleel Walker).
//  NFL: first-string QB/RB/WR/TE/DL/CB/S from Ourlads depth charts as of December 2026.
//  Linebackers and offensive linemen for NFL teams, and all college / other high school rosters,
//  are generated. NFL rosters stay as of 2026 even though your pro career starts later.
// =====================================================================
const NFL_ROSTER = {"BUF":{"QB":["Josh Allen",17],"RB":["James Cook",4],"TE":["Dalton Kincaid",86],"WR":[["Tyrell Shavers",14],["DJ Moore",2],["Khalil Shakir",10]],"DE":[["T.J. Sanders",98]],"DT":[["Ed Oliver",91],["DeWayne Carter",90]],"CB":[["Christian Benford",47],["Davison Igbinosun",21]],"S":[["Cole Bishop",24],["Amani Hooker",22]]},"MIA":{"QB":["Kyle McCord",14],"RB":["Ollie Gordon",0],"TE":["Greg Dulcich",85],"WR":[["Chris Bell",18],["Caleb Douglas",7],["Kevin Coleman",21]],"DE":[["Chop Robinson",44],["Josh Uche",9]],"DT":[["Kenneth Grant",78],["Keith Cooper",97]],"CB":[["JuJu Brents",8],["Jason Marshall",4]],"S":[["Dante Trader",11],["Michael Taaffe",16]]},"NE":{"QB":["Drake Maye",10],"RB":["Rhamondre Stevenson",38],"TE":["Hunter Henry",85],"WR":[["Romeo Doubs",87],["Mack Hollins",13],["DeMario Douglas",3]],"DE":[["Milton Williams",97],["Christian Barmore",90]],"DT":[["Cory Durden",94],["DaQuan Jones",99]],"CB":[["Carlton Davis",7],["Christian Gonzalez",0]],"S":[["Kevin Byard",31],["Craig Woodson",4]]},"NYJ":{"QB":["Geno Smith",7],"RB":["Breece Hall",20],"TE":["Mason Taylor",85],"WR":[["Adonai Mitchell",15],["Garrett Wilson",5],["Omar Cooper",11]],"DE":[["Jowon Briggs",91]],"DT":[["Harrison Phillips",97],["T'Vondre Sweat",99]],"CB":[["Azareye'h Thomas",1],["Brandon Stephens",21]],"S":[["Dane Belton",6],["Minkah Fitzpatrick",29]]},"BAL":{"QB":["Jacoby Brissett",11],"RB":["Derrick Henry",22],"TE":["Mark Andrews",89],"WR":[["Ja'Kobi Lane",6],["Rashod Bateman",7],["Zay Flowers",4]],"DE":[["Calais Campbell",93],["Trey Hendrickson",91]],"DT":[["Nnamdi Madubuike",92],["Travis Jones",98]],"CB":[["Nate Wiggins",2],["T.J. Tampa",27]],"S":[["Malaki Starks",24],["Kyle Hamilton",14]]},"CIN":{"QB":["Joe Burrow",9],"RB":["Chase Brown",30],"TE":["Drew Sample",89],"WR":[["Ja'Marr Chase",1],["Tee Higgins",5],["Andrei Iosivas",80]],"DE":[["Myles Murphy",99],["Boye Mafe",53]],"DT":[["Jonathan Allen",93],["Dexter Lawrence",97]],"CB":[["Dax Hill",23],["DJ Turner",0]],"S":[["Bryan Cook",6],["Jordan Battle",27]]},"CLE":{"QB":["Shedeur Sanders",2],"RB":["Quinshon Judkins",10],"TE":["Harold Fannin",44],"WR":[["Denzel Boston",12],["Jerry Jeudy",3],["KC Concepcion",1]],"DE":[["Jared Verse",8],["Isaiah McGuire",57]],"DT":[["Maliek Collins",96],["Mason Graham",94]],"CB":[["Denzel Ward",21],["Tyson Campbell",7]],"S":[["Ronnie Hickman",33],["Grant Delpit",9]]},"PIT":{"QB":["Mason Rudolph",2],"RB":["Jaylen Warren",30],"TE":["Pat Freiermuth",88],"WR":[["DK Metcalf",4],["Michael Pittman",11],["Germie Bernard",17]],"DE":[["Keeanu Benton",95]],"DT":[["Cameron Heyward",97],["Yahya Black",94]],"CB":[["Daylen Everette",23],["Jamel Dean",35]],"S":[["Robert Spears-Jennings",28],["Jaquan Brisker",3]]},"HOU":{"QB":["C.J. Stroud",7],"RB":["David Montgomery",32],"TE":["Dalton Schultz",86],"WR":[["Nico Collins",12],["Marvin Harrison",18],["Xavier Hutchinson",19]],"DE":[["Will Anderson",51],["Danielle Hunter",55]],"DT":[["Tommy Togiai",72],["Sheldon Rankins",98]],"CB":[["Derek Stingley",24],["Kamari Lassiter",3]],"S":[["Reed Blankenship",6],["Calen Bullock",2]]},"IND":{"QB":["Anthony Richardson",5],"RB":["Jonathan Taylor",28],"TE":["Tyler Warren",84],"WR":[["Laquon Treadwell",13],["Deion Burks",80],["Anthony Gould",6]],"DE":[["Arden Key",98],["Laiatu Latu",97]],"DT":[["Adetomiwa Adebawore",95],["Grover Stewart",90]],"CB":[["Justin Walley",27],["Sauce Gardner",1]],"S":[["Cam Bynum",0],["AJ Haulcy",25]]},"JAX":{"QB":["Trevor Lawrence",16],"RB":["Bhayshul Tuten",33],"TE":["Brenton Strange",85],"WR":[["Brian Thomas",7],["Jakobi Meyers",3],["Parker Washington",11]],"DE":[["Travon Walker",44],["Josh Hines-Allen",41]],"DT":[["Arik Armstead",91],["Jordan Davis",90]],"CB":[["Travis Hunter",12],["Montaric Brown",1]],"S":[["Jessie Bates",0],["Antonio Johnson",6]]},"TEN":{"QB":["Cam Ward",1],"RB":["Tony Pollard",20],"TE":["Gunnar Helm",84],"WR":[["Elic Ayomanor",5],["Carnell Tate",14],["Xavier Restrepo",87]],"DE":[["Jermaine Johnson",11],["Jacob Martin",57]],"DT":[["Solomon Thomas",90],["John Franklin-Myers",91]],"CB":[["Cor'Dale Flott",18],["Joshua Williams",25]],"S":[["Kevin Winston",23],["Tony Adams",29]]},"DEN":{"QB":["Bo Nix",10],"RB":["Jonah Coleman",20],"TE":["Evan Engram",1],"WR":[["Courtland Sutton",14],["Jaylen Waddle",17],["Pat Bryant",13]],"DE":[["Malcolm Roach",97],["Zach Allen",99]],"DT":[["D.J. Jones",93],["Tyler Onyedim",98]],"CB":[["Pat Surtain",2],["Riley Moss",21]],"S":[["Brandon Jones",22],["Talanoa Hufanga",9]]},"KC":{"QB":["Patrick Mahomes",15],"RB":["Kenneth Walker",9],"TE":["Travis Kelce",87],"WR":[["Xavier Worthy",1],["Rashee Rice",4],["Josh Downs",12]],"DE":[["George Karlaftis",56],["Ashton Gillotte",97]],"DT":[["Chris Jones",95],["Khyiris Tonga",92]],"CB":[["Nohl Williams",20],["Mansoor Delane",5]],"S":[["Alohi Gilman",17],["Chamarri Conner",27]]},"LV":{"QB":["Fernando Mendoza",15],"RB":["Ashton Jeanty",2],"TE":["Brock Bowers",89],"WR":[["Tre Tucker",1],["Jalen Nailor",9],["Jack Bech",18]],"DE":[["Maxx Crosby",98],["Kwity Paye",95]],"DT":[["Adam Butler",69],["Folorunso Fatukasi",94]],"CB":[["Eric Stokes",5],["Darien Porter",26]],"S":[["Treydan Stukes",31],["Jeremy Chinn",11]]},"LAC":{"QB":["Justin Herbert",10],"RB":["Omarion Hampton",8],"TE":["Charlie Kolar",88],"WR":[["Quentin Johnston",1],["Tre' Harris",9],["Ladd McConkey",15]],"DE":[["Jamaree Caldwell",99]],"DT":[["Teair Tart",93],["Dalvin Tomlinson",94]],"CB":[["Donte Jackson",26],["Cam Hart",20]],"S":[["Elijah Molden",2],["Tony Jefferson",23]]},"DAL":{"QB":["Dak Prescott",4],"RB":["Javonte Williams",33],"TE":["Jake Ferguson",87],"WR":[["George Pickens",3],["CeeDee Lamb",88],["Ryan Flournoy",19]],"DE":[["Quinnen Williams",92]],"DT":[["Otito Ogbonnia",91],["Kenny Clark",97]],"CB":[["Cobie Durant",2],["Joey Porter",25]],"S":[["Malik Hooker",24],["Jalen Thompson",34]]},"NYG":{"QB":["J.J. McCarthy",18],"RB":["Cam Skattebo",44],"TE":["Isaiah Likely",9],"WR":[["Malik Nabers",1],["Malachi Fields",88],["Darnell Mooney",17]],"DE":[["Shelby Harris",93],["Abdul Carter",3]],"DT":[["DJ Reader",98],["Bobby Jamison-Travis",97]],"CB":[["Deonte Banks",2],["Paulson Adebo",21]],"S":[["Ar'Darius Washington",24],["Jev\u00f3n Holland",8]]},"PHI":{"QB":["Joe Milton",14],"RB":["Saquon Barkley",26],"TE":["Dallas Goedert",88],"WR":[["Darius Cooper",80],["DeVonta Smith",6],["Makai Lemon",9]],"DE":[["Jalen Carter",98],["Moro Ojomo",97]],"DT":[["Byron Young",94]],"CB":[["Riq Woolen",2],["Quinyon Mitchell",27]],"S":[["Andrew Mukuba",24],["Marcus Epps",29]]},"WAS":{"QB":["Jayden Daniels",5],"RB":["Jacory Croskey-Merritt",22],"TE":["Chig Okonkwo",85],"WR":[["Treylon Burks",13],["Antonio Williams",14],["Stefon Diggs",3]],"DE":[["Charles Omenihu",90],["Tim Settle",97]],"DT":[["Shy Tuttle",96]],"CB":[["Trey Amos",23],["Amik Robertson",2]],"S":[["Quan Martin",20],["Jeremy Reaves",39]]},"CHI":{"QB":["Caleb Williams",18],"RB":["D'Andre Swift",4],"TE":["Colston Loveland",84],"WR":[["Rome Odunze",15],["Luther Burden",10],["Kalif Raymond",14]],"DE":[["Austin Booker",94],["Montez Sweat",98]],"DT":[["Grady Jarrett",50],["Jeffery Simmons",99]],"CB":[["Jaylon Johnson",1],["Malik Muhammad",24]],"S":[["Cam Lewis",21],["Dillon Thieneman",31]]},"DET":{"QB":["Jared Goff",16],"RB":["Jahmyr Gibbs",0],"TE":["Sam LaPorta",87],"WR":[["Isaac TeSlaa",18],["Jameson Williams",1],["Amon-Ra St. Brown",14]],"DE":[["Derrick Moore",8],["DJ Wonnum",98]],"DT":[["Tyleik Williams",91],["Alim McNeill",54]],"CB":[["Rock Ya-Sin",23],["D.J. Reed",4]],"S":[["Kerby Joseph",31],["Brian Branch",32]]},"GB":{"QB":["Jordan Love",10],"RB":["Josh Jacobs",8],"TE":["Tucker Kraft",85],"WR":[["Christian Watson",9],["Matthew Golden",0],["Savion Williams",83]],"DE":[["Karl Brooks",94],["Devonte Wyatt",95]],"DT":[["Chris McClellan",55],["Jordon Riley",97]],"CB":[["Keisean Nixon",25],["Brandon Cisse",2]],"S":[["Xavier McKinney",29],["Evan Williams",33]]},"MIN":{"QB":["Kirk Cousins",8],"RB":["Jordan Mason",27],"TE":["T.J. Hockenson",87],"WR":[["Justin Jefferson",18],["Tai Felton",13],["Jordan Addison",3]],"DE":[["Tyrion Ingram-Dawkins",90]],"DT":[["Jalen Redmond",61],["Levi Drake Rodriguez",50]],"CB":[["Isaiah Rodgers",2],["Byron Murphy",7]],"S":[["Harrison Smith",22],["Joshua Metellus",44]]},"ATL":{"QB":["Michael Penix",9],"RB":["Bijan Robinson",7],"TE":["Kyle Pitts",8],"WR":[["Drake London",5],["Jahan Dotson",4],["Zachariah Branch",17]],"DE":[["Brandon Dorlus",54]],"DT":[["Gervon Dexter",95],["Maason Smith",92]],"CB":[["C.J. Henderson",26],["A.J. Terrell",24]],"S":[["Xavier Watts",31],["DeMarcco Hellams",23]]},"CAR":{"QB":["Bryce Young",9],"RB":["Chuba Hubbard",30],"TE":["Tommy Tremble",82],"WR":[["Tetairoa McMillan",4],["Jalen Coker",18],["John Metchie",13]],"DE":[["Derrick Brown",95],["Tershawn Wharton",98]],"DT":[["Lee Hunter",92],["Bobby Brown",97]],"CB":[["Mike Jackson",2],["Will Lee",24]],"S":[["Zakee Wheatley",20],["Tre'von Moehrig",7]]},"NO":{"QB":["Tyler Shough",6],"RB":["Travis Etienne",3],"TE":["Juwan Johnson",83],"WR":[["Chris Olave",12],["Jordyn Tyson",0],["Devaughn Vele",14]],"DE":[["Vernon Broughton",91],["Colby Wooden",50]],"DT":[["Khristian Boyd",97],["Nathan Shepherd",93]],"CB":[["Kool-Aid McKinstry",1],["Martin Emerson",22]],"S":[["Julian Blackmon",23],["Jordan Howden",31]]},"TB":{"QB":["Baker Mayfield",6],"RB":["Bucky Irving",7],"TE":["Cade Otton",88],"WR":[["Ted Hurst",17],["Emeka Egbuka",2],["Chris Godwin",14]],"DE":[["Calijah Kancey",94],["A'Shawn Robinson",91]],"DT":[["Vita Vea",50],["Elijah Simmons",92]],"CB":[["Zyon McCollum",27],["Jacob Parrish",25]],"S":[["Antoine Winfield",31],["Tykee Smith",23]]},"ARI":{"QB":["Carson Beck",19],"RB":["Tyler Allgeier",22],"TE":["Trey McBride",85],"WR":[["Simi Fehoko",80],["Reggie Virgil",82],["Harrison Wallace",83]],"DE":[["Walter Nolen",97],["Dante Stills",55]],"DT":[["Roy Lopez",51]],"CB":[["Kei'Trel Clark",13],["Denzel Burke",29]],"S":[["Wydett Williams",31],["Budda Baker",3]]},"LAR":{"QB":["Matthew Stafford",9],"RB":["Blake Corum",24],"TE":["Tyler Higbee",89],"WR":[["CJ Daniels",6],["Konata Mumpfield",4],["Xavier Smith",14]],"DE":[["Braden Fiske",55]],"DT":[["Aaron Donald",99],["Ty Hamilton",57]],"CB":[["Emmanuel Forbes",1],["Trent McDuffie",22]],"S":[["Kam Curl",3],["Quentin Lake",37]]},"SF":{"QB":["Brock Purdy",13],"RB":["Christian McCaffrey",23],"TE":["George Kittle",85],"WR":[["Mike Evans",5],["Deebo Samuel",19],["Keenan Allen",3]],"DE":[["Keion White",56],["Nick Bosa",97]],"DT":[["Osa Odighizuwa",92],["DeForest Buckner",99]],"CB":[["Renardo Green",0],["Deommodore Lenoir",2]],"S":[["Ji'Ayir Brown",27],["Marques Sigle",36]]},"SEA":{"QB":["Sam Darnold",14],"RB":["Zach Charbonnet",26],"TE":["AJ Barner",88],"WR":[["Jaxon Smith-Njigba",11],["Rashid Shaheed",22],["Cooper Kupp",10]],"DE":[["Leonard Williams",99],["DeMarcus Lawrence",0]],"DT":[["Jarran Reed",90],["Rylie Mills",98]],"CB":[["Devon Witherspoon",21],["Josh Jobe",29]],"S":[["Ty Okada",39],["Julian Love",20]]}};

// CBC Cadets 2026 (name, number, class) by depth at each spot
// CBC_DEPTH now lives in js/cbc_data.js (built from the real CBC roster sheet).

const ROSTERS = {
  last(full) { const p = String(full).replace(/\s+(Jr\.?|Sr\.?|II|III|IV)$/i, '').split(' '); return p[p.length - 1]; },
  e(full, num) { return { name: this.last(full), full, num }; },
  POS_GROUP: { QB: 'QB', HB: 'RB', WR: 'WR', DE: 'DE', LB: 'LB', CB: 'CB', K: null },
  // engine slot -> player for a team at this level ({} when we don't have real data)
  // every engine slot for a team: the scrimmage lineup (real data where we have it, otherwise the team's fixed generated
  // roster) plus all special-teams units, staffed from the same roster
  slots(level, abbr, mine, upos) {
    const me = typeof CAREER !== 'undefined' && CAREER.C && CAREER.C.player && mine ? CAREER.C.player.first + ' ' + CAREER.C.player.last : '';
    const full = typeof TEAMROSTER !== 'undefined' ? TEAMROSTER.full(level, abbr, mine) : null, base = this.slotsBase(level, abbr, mine, upos);
    if (!full) return base;
    const o = base || {}, B = TEAMROSTER.by(full.filter((p) => p.full !== me)), g = (pos, i) => (B[pos] || [])[i];
    const want = { QB: g('QB', 0), RB: g('RB', 0), X: g('WR', 0), Z: g('WR', 1), SL: g('WR', 2), TE: g('TE', 0), LT: g('OL', 0), LG: g('OL', 1), C: g('OL', 2), RG: g('OL', 3), RT: g('OL', 4),
      DE1: g('DE', 0), DE2: g('DE', 1), DT1: g('DT', 0), DT2: g('DT', 1), LB1: g('LB', 0), LB2: g('LB', 1), LB3: g('LB', 2), CB1: g('CB', 0), CB2: g('CB', 1), NB: g('CB', 2), S1: g('S', 0), S2: g('S', 1),
      DIME: g('CB', 3) || g('S', 2), DOLLAR: g('S', 2) || g('CB', 4), LB4: g('LB', 3), DL5: g('DT', 2) || g('DE', 2), DL6: g('DE', 2) || g('DT', 3) };   // sub-package personnel (nickel / dime / dollar / 3-4 / goal line) are real roster players too
    for (const k in want) if (!o[k] && want[k]) o[k] = want[k];
    const st = TEAMROSTER.special(full, new Set([me]));
    for (const k in st) if (!o[k] || ['K', 'P', 'KR', 'KR2'].includes(k) && !base) o[k] = st[k];
    // identity fields every screen reads: number from the roster record, one appearance per person
    const rec = new Map(full.map((p) => [p.full, p]));
    for (const k in o) {
      let p = o[k]; if (!p) { delete o[k]; continue; }
      const f = rec.get(p.full); if (f && (p.hin == null || p.w == null)) p = o[k] = Object.assign({}, p, { hin: p.hin ?? f.hin, w: p.w ?? f.w });   // size from the roster record, never re-rolled
      if (p.ap == null) p.ap = this.apFor(p.full || p.name);
    }
    return o;
  },
  slotsBase(level, abbr, mine, upos) {
    if (level === 'hs' || !level) {
      if (!mine) return null;
      const me = typeof CAREER !== 'undefined' && CAREER.C && CAREER.C.player ? CAREER.C.player.first + ' ' + CAREER.C.player.last : '', D = {}, e = (a) => a && this.e(a[0], a[1]);
      for (const k in CBC_DEPTH) D[k] = CBC_DEPTH[k].filter((a) => a[0] !== me); // never put the reprised player on the field twice
      const o = { QB: e(D.QB[0]), RB: e(D.RB[0]), X: e(D.WR[0]), Z: e(D.WR[1]), SL: e(D.WR[2]), TE: e(D.TE[0]), LT: e(D.OL[0]), LG: e(D.OL[1]), C: e(D.OL[2]), RG: e(D.OL[3]), RT: e(D.OL[4]),
        DE1: e(D.DE[0]), DE2: e(D.DE[1]), DT1: e(D.DT[0]), DT2: e(D.DT[1]), LB1: e(D.LB[0]), LB2: e(D.LB[1]), LB3: e(D.LB[2]), CB1: e(D.CB[0]), CB2: e(D.CB[1]), S1: e(D.S[0]), S2: e(D.S[1]), KR: e(D.WR[2]), KR2: e(D.RB[0]) };
      return upos === 'WR' ? Object.assign(o, { Z: e(D.WR[0]), SL: e(D.WR[2]) }) : o;
    }
    if (level === 'nfl' && typeof NFLDB !== 'undefined' && NFLDB.ok()) return NFLDB.slots(abbr); // real Madden 26 lineups and ratings
    if (level === 'nfl') {
      const R = NFL_ROSTER[abbr] || NFL_ROSTER[{ ARZ: 'ARI', ARI: 'ARZ' }[abbr]]; if (!R) return null;
      const e = (a) => a && this.e(a[0], a[1]), o = {};
      o.QB = e(R.QB); o.RB = e(R.RB); o.TE = e(R.TE); o.KR2 = e(R.RB);
      if (R.WR) { o.X = e(R.WR[0]); o.Z = e(R.WR[1]); o.SL = e(R.WR[2]); o.KR = e(R.WR[2] || R.WR[0]); }
      if (R.DE) { o.DE1 = e(R.DE[0]); o.DE2 = e(R.DE[1]); } if (R.DT) { o.DT1 = e(R.DT[0]); o.DT2 = e(R.DT[1]); }
      if (R.CB) { o.CB1 = e(R.CB[0]); o.CB2 = e(R.CB[1]); } if (R.S) { o.S1 = e(R.S[0]); o.S2 = e(R.S[1]); }
      for (const k in o) if (!o[k]) delete o[k];
      return o;
    }
    if (level === 'college' && typeof REAL_CFB !== 'undefined' && REAL_CFB[abbr]) { // real rosters where we have them (Ourlads)
      const R = REAL_CFB[abbr], st = new Set(R.st), by = {};
      for (const row of R.rows) { const [num, nm, pos0, , ht, wt] = row.split('|'), H = +ht, hin = Math.floor(H / 1000) * 12 + Math.floor((H % 1000) / 10), pos = FR.realPos(pos0, hin, +wt); if (!pos) continue; const [last, first] = nm.split(',').map((x) => x.trim()); (by[pos] = by[pos] || []).push({ name: last, full: first + ' ' + last, num: +num, st: st.has(nm.trim()) }); }
      for (const k in by) by[k].sort((a, b) => b.st - a.st);
      const g = (pos, i) => (by[pos] || [])[i], o = { QB: g('QB', 0), RB: g('HB', 0), X: g('WR', 0), Z: g('WR', 1), SL: g('WR', 2), TE: g('TE', 0), LT: g('OT', 0), RT: g('OT', 1), LG: g('OG', 0), RG: g('OG', 1), C: g('C', 0), DE1: g('DE', 0), DE2: g('DE', 1), DT1: g('DT', 0), DT2: g('DT', 1), LB1: g('LB', 0), LB2: g('LB', 1), LB3: g('LB', 2), CB1: g('CB', 0), CB2: g('CB', 1), S1: g('S', 0), S2: g('S', 1), KR: g('WR', 3), KR2: g('HB', 1) };
      for (const k in o) if (!o[k]) delete o[k];
      return o;
    }
    return null; // other college rosters are generated
  },
  // the colours of the team you're on right now (portraits are in your uniform)
  teamCol(C) {
    if (C.level === 'college' && typeof COLLEGE !== 'undefined' && C.col) { const t = COLLEGE.team(C); if (t) return [t.c1, t.c2]; }
    if (C.level === 'nfl' && C.pro && typeof NFL_TEAMS !== 'undefined') { const t = NFL_TEAMS.find((x) => x.abbr === C.pro.team); if (t) return [t.c1, t.c2]; }
    return [CBC.c1, CBC.c2];
  },
  // one appearance per real person, from his roster identity (never from his number, slot or position)
  apFor(full) { return APPEAR.hash('roster|' + String(full || '').trim().toLowerCase()); },
  card(C) {
    const l = this.depth(C); if (!l.length) return ''; const [c1, c2] = this.teamCol(C), P = C.player;
    const face = (p) => { const seed = p.me ? (P.ap != null ? P.ap : (P.ap = APPEAR.seedFor(P.first, P.last))) : this.apFor(p.n), o = { c1, c2, num: p.num, pos: P.pos, size: 34, w: p.me ? P.weight : undefined, hin: p.me ? APPEAR.hinOf(P.height) : undefined };
      return `<span class="dc-face" data-lookwrap='${JSON.stringify(o).replace(/'/g, '&#39;')}'><span class="lk-face">${APPEAR.player(seed, o)}</span>${p.me ? '' : `<button class="lk-edit" data-look="${seed}" data-lookname="${U.esc(p.n)}" title="Set this player's look">✎</button>`}</span>`; };
    return `<div class="card depth"><h4>DEPTH CHART · ${C.player.pos}</h4><div class="dc">${l.map((p, i) => `<div class="dc-r ${p.me ? 'me' : ''}"><i>${i + 1}</i>${face(p)}<b>#${p.num}</b><span>${U.esc(p.n)}</span>${p.cls ? `<small>${p.cls}</small>` : ''}</div>`).join('')}</div></div>`;
  },
  // depth chart list for your position group on your team, with you placed by your current role
  depth(C) {
    const g = this.POS_GROUP[C.player.pos]; if (!g) return [];
    let list = [];
    if ((C.level === 'hs' || !C.level) && CBC_DEPTH[g]) list = CBC_DEPTH[g].map((a) => ({ n: a[0], num: a[1], cls: a[2] }));
    else if (C.level === 'nfl' && C.pro && NFL_ROSTER[C.pro.team]) { const R = NFL_ROSTER[C.pro.team][g]; if (R) list = (Array.isArray(R[0]) ? R : [R]).map((a) => ({ n: a[0], num: a[1] })); }
    const starter = C.level === 'nfl' ? C.pro.depth === 'Starter' : C.level === 'college' ? C.col.depth === 'Starter' : true;
    const me = { n: C.player.first + ' ' + C.player.last, num: C.player.num, me: true };
    list = list.filter((p) => p.n !== me.n);   // v35: reprising a real player — he is you, not a second entry
    const at = starter ? 0 : C.level === 'nfl' && C.pro.depth === 'Practice Squad' ? list.length : Math.min(1, list.length);
    list.splice(at, 0, me);
    return list.slice(0, 5);
  },
};

// =====================================================================
//  POSITION BATTLES (CFB 26 Road to Glory style)
//  A named rival competes with you for the starting job over several weeks.
//  Every practice week, drill, game grade and coach-trust swing moves the meter.
//  Triggers: preseason camp when the job is close, a 5-star recruit committing
//  at your spot, transferring in, walking on, or (NFL) a draft pick at your spot.
// =====================================================================
const BATTLE = {
  name() { return U.pick(FIRST) + ' ' + U.pick(LAST); },
  // a legal number for the rival at your position that nobody listed on your depth chart already wears
  rivalNum(C, b) {
    const taken = new Set(ROSTERS.depth(C).map((p) => +p.num)); taken.add(+C.player.num);
    const R = JERSEY.range(C.player.pos, C.level || 'hs'), h = APPEAR.hash(b.rival);
    for (let i = 0; i < R.length; i++) { const n = R[(h + i) % R.length]; if (!taken.has(n)) return n; }
    return R[0];
  },
  start(C, o) {
    const b = Object.assign({ rival: this.name(), tag: '', ovr: CAREER.ovr(C), pts: 0, weeks: 4, total: 4, for: 'Starter', log: [], season: C.season && C.season.year }, o);
    C.battleDone = null;
    b.total = b.weeks; C.battle = b;
    CAREER.news(`<b>POSITION BATTLE:</b> ${U.esc(b.rival)}${b.tag ? ' (' + b.tag + ')' : ''} vs you for ${b.for === 'Scholarship' ? 'a scholarship' : 'the starting job'}.`);
    return b;
  },
  // called after every week; grade = your game grade (null on byes/sims you sat out)
  week(C, grade, drill) {
    const b = C.battle; if (!b || b.weeks <= 0) return null;
    const ovr = CAREER.ovr(C), trust = C.life.coachTrust || 50;
    const rivalGame = 65 + (b.ovr - 70) * 0.6 + U.gauss() * 7, cp = C.week && C.week.comp;
    // skipping the competition period hands the rival the week's reps
    const d = ((grade != null ? grade : 58) - rivalGame) * 0.8 + (ovr - b.ovr) * 1.4 + (trust - 50) * 0.1 + (drill ? 3 : 0) + (cp ? 0 : -10) + U.gauss() * 4;
    const de = C.player.pos === 'DE'; const d2 = d + (de ? 4 : 0);
    b.pts = U.clamp(b.pts + d2, -100, 100); b.ovr += U.chance(de ? 0.25 : 0.4) ? 1 : 0; b.weeks--;
    b.log.push(Math.round(d + (cp ? cp.d : 0)));
    if (b.weeks > 0) return { d, done: false };
    const won = b.pts >= 0; b.result = won ? 'won' : 'lost';
    CAREER.news(won ? `<b>BATTLE WON:</b> You beat out ${U.esc(b.rival)}.${b.for === 'Scholarship' ? ' Coach put you on scholarship!' : ''}` : `<b>BATTLE LOST:</b> ${U.esc(b.rival)} gets the nod. Keep grinding.`);
    if (C.level === 'college' && b.for === 'Scholarship' && won) C.col.walkOn = false;
    C.battleDone = b; C.battle = null;
    return { d, done: true, won };
  },
  // depth while the battle is live (co-starters until the meter tips), then the result sticks unless the gap gets big
  depth(C, gap) {
    const b = C.battle; if (b && b.for !== 'Scholarship') return b.pts >= (C.player.pos === 'DE' ? 8 : 14) ? 'Starter' : 'Backup';
    const d = C.battleDone; if (!d || d.for === 'Scholarship' || d.season !== (C.season && C.season.year)) return null;
    if (d.result === 'won' && gap > -4) return 'Starter';
    if (d.result === 'lost' && gap < 4) return 'Backup';
    return null;
  },
  // ---------------- competition period: a head-to-head drill every battle week ----------------
  COMP: {
    QB: { title: '7-ON-7 · COMPLETE 5 OF 7', type: 'timing', rounds: 7, label: 'THROW', goal: 5, thr: 0.45, unit: 'completions', line: 'Seven-on-seven, live rush, no checkdowns. You each get seven throws. Complete five or you\'re running with the twos.' },
    HB: { title: 'BLITZ PICKUP & CUTS · WIN 8 OF 10', type: 'sequence', keys: ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'KeyR', 'KeyF'], n: 10, win: 0.85, goal: 8, unit: 'reps', line: 'Inside run and blitz pickup. Ten reps each. Miss a cut or whiff on a pickup and it shows up on film.' },
    WR: { title: 'CONTESTED CATCHES · CATCH 5 OF 6', type: 'catch', n: 6, keys: ['KeyJ', 'KeyK', 'KeyL'], spd: 1.25, goal: 5, unit: 'catches', line: 'Jugs at full speed with a DB in your hip. Six balls each. Catch five or don\'t bother looking at the depth chart.' },
    DE: { title: 'ONE-ON-ONES · WIN 7 OF 9', type: 'sequence', keys: ['KeyQ', 'KeyE', 'ArrowLeft', 'ArrowRight'], n: 9, win: 0.75, goal: 7, unit: 'reps', line: 'Pass-rush one-on-ones against the starting tackles. Nine reps. Win seven.' },
    LB: { title: 'TEAM PERIOD · FIT 8 OF 10', type: 'sequence', keys: ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'], n: 10, win: 0.8, goal: 8, unit: 'fits', line: 'Inside drill. Read your key and fill the right gap. Ten snaps, and I want eight clean fits.' },
    CB: { title: 'PRESS MAN · MIRROR 8 OF 10', type: 'sequence', keys: ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'], n: 10, win: 0.72, goal: 8, unit: 'reps', line: 'Press man against the ones. Ten routes. Lose more than two and you\'re on the bench.' },
    K: { title: 'PRESSURE KICKS · MAKE 5 OF 6', type: 'timing', rounds: 6, label: 'KICK', ladder: true, goal: 5, thr: 0.45, unit: 'kicks', line: 'Whole team on the sideline, clock running. Six kicks, moving back every make. Hit five.' },
  },
  pending(C) { return !!(C.battle && C.battle.weeks > 0 && C.week && !C.week.comp && C.level !== 'hs' && this.COMP[C.player.pos]); },
  teamCol(C) { const t = C.level === 'nfl' ? NFL_BY[C.pro.team] : COLLEGE_BY[C.col.abbr]; return [t.c1, t.c2, t.name]; },
  compete(C, done) {
    const b = C.battle, P = C.player, base = this.COMP[P.pos]; if (!b || !base) return done && done();
    const [c1, c2, tn] = this.teamCol(C), nfl = C.level === 'nfl';
    // tighter windows at higher levels and harder settings
    const hard = (nfl ? 0.9 : 1) * ({ Freshman: 1.15, Varsity: 1.05, 'All-American': 0.95, Heisman: 0.88 }[C.settings && C.settings.difficulty] || 1);
    const def = Object.assign({}, base, { kicker: 'POSITION BATTLE · COMPETITION PERIOD', sub: base.line, win: base.win ? base.win * hard : undefined, spd: base.spd ? base.spd / hard : (base.type === 'catch' ? 1.1 / hard : undefined) });
    const PDx = typeof PRACTICE !== 'undefined' && PRACTICE.ok(C) ? PRACTICE.DRILLS[P.pos] : null;
    if (PDx) Object.assign(def, { title: PDx.title, line: PDx.line, goal: PDx.goal, unit: PDx.unit, kicker: 'POSITION BATTLE · ' + PRACTICE.facility(C).toUpperCase() });
    const n = PDx ? PDx.n : def.rounds || def.n, coach = nfl ? 'Position coach' : (C.col && C.col.coach ? C.col.coach.hc : 'Position coach');
    const port = (seed, name, sub) => `<div class="who">${APPEAR.portrait(seed, { c1, c2, num: '', size: 96 })}<b>${U.esc(name)}</b><small>${sub}</small></div>`;
    UI.modal(`<div class="story"><div class="kicker">${U.esc(PDx ? PRACTICE.facility(C).toUpperCase() : tn.toUpperCase())} · COMPETITION PERIOD · WEEK ${b.total - b.weeks + 1} OF ${b.total}</div><h2>${U.esc(def.title)}</h2>
      <div class="comp-scene">${port(P.ap != null ? P.ap : APPEAR.seedFor(P.first, P.last), P.first + ' ' + P.last, 'You · ' + CAREER.ovr(C) + ' OVR')}<div class="bt-vs">VS</div>${port(APPEAR.hash(b.rival), b.rival, (b.tag || 'Incumbent') + ' · ' + b.ovr + ' OVR')}</div>
      <div class="comp-coach">${APPEAR.portrait(APPEAR.hash(tn + 'coach'), { c1: '#222', c2: c1, size: 64, helmet: false })}<p><b>${U.esc(coach)}:</b> "${U.esc(def.line)}"</p></div>
      <div class="comp-bar">THE BAR: ${def.goal} OF ${n} ${def.unit.toUpperCase()} · YOU GO FIRST</div>
      <div class="choices"><button class="btn gold" data-m="go">LET'S GO</button><button class="btn ghost" data-m="skip">Skip it (the rival gets the reps)</button></div></div>`, (m) => {
      UI.closeModal();
      if (m !== 'go') { C.week.comp = { skipped: true, d: -8 }; b.pts = U.clamp(b.pts - 8, -100, 100); CAREER.news(`<b>BATTLE:</b> You sat out the competition period. ${U.esc(b.rival)} took every first-team rep.`); SAVE.autosave(C); return done && done(); }
      const live = typeof PRACTICE !== 'undefined' && PRACTICE.ok(C), PD = live ? PRACTICE.DRILLS[P.pos] : null;
      if (PD) { def.goal = PD.goal; def.unit = PD.unit; }
      const n2 = PD ? PD.n : n;
      (live ? (cb) => PRACTICE.run(C, (r) => { UI.show('app'); cb({ raw: r.me }); }) : (cb) => ARCADE.run(def, c1, cb))(({ score, raw }) => {
        const n = n2, mine = raw == null ? Math.round(score / 100 * n) : raw;
        const p = live ? U.clamp(PD.goal / PD.n + (b.ovr - 75) * 0.01 + (nfl ? 0.03 : 0), 0.2, 0.88) : U.clamp(0.6 + (b.ovr - 75) * 0.014 + (nfl ? 0.04 : 0), 0.38, 0.93); let rv = 0; for (let i = 0; i < n; i++) if (Math.random() < p) rv++;
        const met = mine >= def.goal, d = Math.round((mine - rv) * 5 + (met ? 6 : -7));
        b.pts = U.clamp(b.pts + d, -100, 100); C.week.comp = { me: mine, rv, n, d, met };
        C.life.coachTrust = U.clamp(C.life.coachTrust + (met && mine >= rv ? 3 : met ? 1 : -3), 0, 100);
        const say = met && mine > rv ? 'That\'s how you take a job. Ones next snap.' : met ? 'You cleared the bar, but so did he. Do it again Saturday.' : mine >= rv ? 'Neither of you hit it. Nobody\'s earning anything today.' : 'He out-worked you. Film room, now.';
        CAREER.news(`<b>COMPETITION PERIOD:</b> ${mine}/${n} ${def.unit} vs ${U.esc(b.rival.split(' ').pop())} ${rv}/${n}. Battle meter ${d >= 0 ? '+' : ''}${d}.`);
        SAVE.autosave(C);
        UI.modal(`<div class="story"><div class="kicker">COMPETITION PERIOD · RESULT</div><h2>${met ? (mine > rv ? 'YOU WON THE PERIOD' : 'BAR CLEARED') : 'BELOW THE BAR'}</h2>
          <div class="comp-scene"><div class="who"><b>YOU</b><div class="comp-res ${met ? 'ok' : 'no'}">${mine}/${n}</div></div><div class="bt-vs">VS</div><div class="who"><b>${U.esc(b.rival.split(' ').pop().toUpperCase())}</b><div class="comp-res ${rv >= def.goal ? 'ok' : 'no'}">${rv}/${n}</div></div></div>
          <div class="comp-coach">${APPEAR.portrait(APPEAR.hash(tn + 'coach'), { c1: '#222', c2: c1, size: 64, helmet: false })}<p><b>${U.esc(coach)}:</b> "${say}"</p></div>
          <div class="comp-bar">BATTLE METER ${d >= 0 ? '+' : ''}${d} · NOW ${b.pts >= 0 ? '+' : ''}${Math.round(b.pts)} (need +14 to start while it's open)</div>
          <div class="choices"><button class="btn gold" data-m="ok">CONTINUE</button></div></div>`, () => { UI.closeModal(); done && done(); });
      });
    });
  },
  card(C) {
    const b = C.battle, last = C.battleDone;
    if (!b) return last && last.result ? `<div class="card battle done ${last.result}"><h4>POSITION BATTLE</h4><div class="bt-res">${last.result === 'won' ? 'WON' : 'LOST'}</div><small>vs ${U.esc(last.rival)}</small></div>` : '';
    const pct = U.clamp(50 + b.pts / 2, 3, 97), P = C.player, [c1, c2] = ROSTERS.teamCol(C);
    if (b.num == null) b.num = this.rivalNum(C, b);   // the rival is a roster player: his number is stored once, with him
    if (b.ap == null) b.ap = ROSTERS.apFor(b.rival);
    const me = APPEAR.player(P.ap != null ? P.ap : (P.ap = APPEAR.seedFor(P.first, P.last)), { c1, c2, num: P.num, pos: P.pos, w: P.weight, hin: APPEAR.hinOf(P.height), size: 64 }), them = APPEAR.player(b.ap, { c1, c2, num: b.num, pos: P.pos, size: 64 });
    return `<div class="card battle"><h4>POSITION BATTLE · ${b.weeks} WK LEFT</h4>
      <div class="bt"><div class="bt-me"><span class="bt-face">${me}</span><b>${U.esc(P.last)}</b><small>#${P.num} · ${CAREER.ovr(C)}</small></div><div class="bt-vs">VS</div><div class="bt-them"><span class="bt-face">${them}</span><b>${U.esc(b.rival.split(' ').pop())}</b><small>#${b.num} · ${b.tag || 'Incumbent'} · ${b.ovr}</small></div></div>
      <div class="bt-bar"><div style="width:${pct}%"></div><i style="left:50%"></i></div>
      <div class="bt-log">${b.log.map((x) => `<span class="${x >= 0 ? 'up' : 'dn'}">${x >= 0 ? '+' : ''}${x}</span>`).join('')}</div>
      ${this.pending(C) ? `<p class="gold"><b>Competition period this week:</b> ${U.esc(this.COMP[P.pos].title)}. It runs before your next game.</p><button class="btn gold" data-act="comp">GO TO COMPETITION PERIOD</button>` : C.week && C.week.comp ? `<p class="dim">This week: ${C.week.comp.skipped ? 'skipped the competition period' : C.week.comp.me + '/' + C.week.comp.n + ' vs ' + C.week.comp.rv + '/' + C.week.comp.n} (${C.week.comp.d >= 0 ? '+' : ''}${C.week.comp.d})</p>` : ''}</div>`;
  },
};
