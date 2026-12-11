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
const CBC_DEPTH = {
  QB: [['Daylen Austin-Harvey', 19, 'Jr.'], ['Franklin McGinty', 9, 'Sr.'], ['Weston Gannon', 15, 'Sr.'], ['Leroy Soell', 9, 'So.']],
  RB: [['Jaleel Walker', 4, 'Jr.'], ['Steven Keeteman', 34, 'Sr.'], ['Landen Neumann', 31, 'Sr.'], ['Jaylyn Patton', 38, 'Sr.'], ['Tys Scheulen', 7, 'So.']],
  WR: [['Arness Webb', 6, 'Sr.'], ['Isaiah Thomas', 13, 'Jr.'], ['Kingston McPike', 2, 'Jr.'], ['Miles Mask', 88, 'Sr.'], ['Nolan Zenhari', 46, 'So.']],
  TE: [['Aldrico Bell', 85, 'Sr.'], ['Simon Ricks', 80, 'Sr.']],
  OL: [['Elijah Carpenter', 79, 'Jr.'], ['John Picarella III', 71, 'Sr.'], ['Brayden Charleville', 62, 'So.'], ['Aiden Dauby', 64, 'Jr.'], ['Hayden Clark', 77, 'Jr.'], ['Broderick Stockmann', 78, 'So.'], ['Preston Anderson', 54, 'Jr.'], ['Elijah Gilliam', 65, 'So.']],
  DE: [['George Sanders', 55, 'Sr.'], ['Cameron Johnson', 58, 'So.']],
  DT: [['Marcus Aljaghbir', 97, 'So.'], ['Ty Stephens-Givens', 29, 'Jr.'], ['Will Corbin', 97, 'Sr.']],
  LB: [['Tristan Jones', 30, 'Sr.'], ['Frank Pfyl', 16, 'Jr.'], ['Gabriel Wilson', 8, 'Sr.'], ['Atticus Fields', 44, 'Jr.'], ['Khailil Greenlee', 23, 'So.'], ['Marcus Parr', 45, 'So.'], ['Caleb Peete', 29, 'Jr.']],
  CB: [['Jakah Cooper', 24, 'Jr.'], ['Jackson Brandon', 27, 'Sr.'], ['Kameron Terrell', 21, '']],
  S: [['Milton Proctor III', 0, 'So.'], ['Weston Gannon', 15, 'Sr.'], ['Bodie Delong', 30, 'So.']],
};
// Kingston McPike's number wasn't on the roster list provided; #2 is a stand-in until it's confirmed.

const ROSTERS = {
  last(full) { const p = String(full).replace(/\s+(Jr\.?|Sr\.?|II|III|IV)$/i, '').split(' '); return p[p.length - 1]; },
  e(full, num) { return { name: this.last(full), full, num }; },
  POS_GROUP: { QB: 'QB', HB: 'RB', WR: 'WR', DE: 'DE', LB: 'LB', CB: 'CB', K: null },
  // engine slot -> player for a team at this level ({} when we don't have real data)
  slots(level, abbr, mine, upos) {
    if (level === 'hs' || !level) {
      if (!mine) return null;
      const D = CBC_DEPTH, e = (a) => a && this.e(a[0], a[1]);
      const o = { QB: e(D.QB[0]), RB: e(D.RB[0]), X: e(D.WR[0]), Z: e(D.WR[1]), SL: e(D.WR[2]), TE: e(D.TE[0]), LT: e(D.OL[0]), LG: e(D.OL[1]), C: e(D.OL[2]), RG: e(D.OL[3]), RT: e(D.OL[4]),
        DE1: e(D.DE[0]), DE2: e(D.DE[1]), DT1: e(D.DT[0]), DT2: e(D.DT[1]), LB1: e(D.LB[0]), LB2: e(D.LB[1]), LB3: e(D.LB[2]), CB1: e(D.CB[0]), CB2: e(D.CB[1]), S1: e(D.S[0]), S2: e(D.S[1]), KR: e(D.WR[2]), KR2: e(D.RB[0]) };
      return upos === 'WR' ? Object.assign(o, { Z: e(D.WR[0]), SL: e(D.WR[2]) }) : o;
    }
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
  card(C) {
    const l = this.depth(C); if (!l.length) return '';
    return `<div class="card depth"><h4>DEPTH CHART · ${C.player.pos}</h4><div class="dc">${l.map((p, i) => `<div class="dc-r ${p.me ? 'me' : ''}"><i>${i + 1}</i><b>#${p.num}</b><span>${U.esc(p.n)}</span>${p.cls ? `<small>${p.cls}</small>` : ''}</div>`).join('')}</div></div>`;
  },
  // depth chart list for your position group on your team, with you placed by your current role
  depth(C) {
    const g = this.POS_GROUP[C.player.pos]; if (!g) return [];
    let list = [];
    if ((C.level === 'hs' || !C.level) && CBC_DEPTH[g]) list = CBC_DEPTH[g].map((a) => ({ n: a[0], num: a[1], cls: a[2] }));
    else if (C.level === 'nfl' && C.pro && NFL_ROSTER[C.pro.team]) { const R = NFL_ROSTER[C.pro.team][g]; if (R) list = (Array.isArray(R[0]) ? R : [R]).map((a) => ({ n: a[0], num: a[1] })); }
    const starter = C.level === 'nfl' ? C.pro.depth === 'Starter' : C.level === 'college' ? C.col.depth === 'Starter' : true;
    const me = { n: C.player.first + ' ' + C.player.last, num: C.player.num, me: true };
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
    const rivalGame = 62 + (b.ovr - 70) * 0.6 + U.gauss() * 7;
    const d = ((grade != null ? grade : 60) - rivalGame) * 0.9 + (ovr - b.ovr) * 1.6 + (trust - 50) * 0.12 + (drill ? 4 : 0) + U.gauss() * 4;
    b.pts = U.clamp(b.pts + d, -100, 100); b.ovr += U.chance(0.35) ? 1 : 0; b.weeks--;
    b.log.push(Math.round(d));
    if (b.weeks > 0) return { d, done: false };
    const won = b.pts >= 0; b.result = won ? 'won' : 'lost';
    CAREER.news(won ? `<b>BATTLE WON:</b> You beat out ${U.esc(b.rival)}.${b.for === 'Scholarship' ? ' Coach put you on scholarship!' : ''}` : `<b>BATTLE LOST:</b> ${U.esc(b.rival)} gets the nod. Keep grinding.`);
    if (C.level === 'college' && b.for === 'Scholarship' && won) C.col.walkOn = false;
    C.battleDone = b; C.battle = null;
    return { d, done: true, won };
  },
  // depth while the battle is live (co-starters until the meter tips), then the result sticks unless the gap gets big
  depth(C, gap) {
    const b = C.battle; if (b) return b.pts >= 8 ? 'Starter' : 'Backup';
    const d = C.battleDone; if (!d || d.season !== (C.season && C.season.year)) return null;
    if (d.result === 'won' && gap > -4) return 'Starter';
    if (d.result === 'lost' && gap < 4) return 'Backup';
    return null;
  },
  card(C) {
    const b = C.battle, last = C.battleDone;
    if (!b) return last && last.result ? `<div class="card battle done ${last.result}"><h4>POSITION BATTLE</h4><div class="bt-res">${last.result === 'won' ? 'WON' : 'LOST'}</div><small>vs ${U.esc(last.rival)}</small></div>` : '';
    const pct = U.clamp(50 + b.pts / 2, 3, 97), P = C.player;
    return `<div class="card battle"><h4>POSITION BATTLE · ${b.weeks} WK LEFT</h4>
      <div class="bt"><div class="bt-me"><b>${U.esc(P.last)}</b><small>#${P.num} · ${CAREER.ovr(C)}</small></div><div class="bt-vs">VS</div><div class="bt-them"><b>${U.esc(b.rival.split(' ').pop())}</b><small>${b.tag || 'Incumbent'} · ${b.ovr}</small></div></div>
      <div class="bt-bar"><div style="width:${pct}%"></div><i style="left:50%"></i></div>
      <div class="bt-log">${b.log.map((x) => `<span class="${x >= 0 ? 'up' : 'dn'}">${x >= 0 ? '+' : ''}${x}</span>`).join('')}</div></div>`;
  },
};
