'use strict';
// =====================================================================
//  FRANCHISE / CONNECTED UNIVERSE — static data
//  Ratings in this mode are generated estimates (not official EA ratings). Real-world anchors:
//  NFL first-string names come from the Ourlads depth charts already in rosters.js (Dec 2026);
//  the salary cap and rookie scale follow ndata.js (2026 cap $301.2M). Market values per position
//  are approximations of the 2025-26 top-of-market contracts and scale with the cap.
// =====================================================================
const FRD = {
  POS: ['QB', 'HB', 'WR', 'TE', 'OT', 'OG', 'C', 'DE', 'DT', 'LB', 'CB', 'S', 'K', 'P'],
  POS_NAME: { QB: 'Quarterback', HB: 'Halfback', WR: 'Wide Receiver', TE: 'Tight End', OT: 'Offensive Tackle', OG: 'Guard', C: 'Center', DE: 'Defensive End', DT: 'Defensive Tackle', LB: 'Linebacker', CB: 'Cornerback', S: 'Safety', K: 'Kicker', P: 'Punter' },
  // key attributes and their weight in OVR
  W: {
    QB: { THP: .2, SAC: .17, MAC: .15, DAC: .12, TUP: .1, AWR: .14, SPD: .06, AGI: .03, CAR: .03 },
    HB: { SPD: .18, ACC: .1, AGI: .12, CAR: .1, BCV: .12, BTK: .1, JKM: .08, TRK: .07, CTH: .06, SFA: .04, SPM: .03 },
    WR: { SPD: .18, CTH: .18, RTE: .16, CIT: .1, RLS: .08, SPC: .07, ACC: .08, AGI: .07, JMP: .04, AWR: .04 },
    TE: { CTH: .18, RBK: .14, PBK: .08, STR: .12, RTE: .12, CIT: .1, SPD: .1, AWR: .08, JMP: .04, BTK: .04 },
    OT: { PBK: .32, RBK: .28, STR: .2, AWR: .12, AGI: .04, ACC: .04 },
    OG: { RBK: .32, PBK: .28, STR: .22, AWR: .12, AGI: .03, ACC: .03 },
    C: { PBK: .28, RBK: .3, STR: .18, AWR: .18, AGI: .03, ACC: .03 },
    DE: { PMV: .18, FMV: .18, BSH: .14, STR: .12, SPD: .12, TAK: .1, PUR: .08, ACC: .08 },
    DT: { BSH: .22, STR: .2, PMV: .18, TAK: .12, PUR: .08, FMV: .08, AWR: .06, SPD: .06 },
    LB: { TAK: .16, PUR: .12, PRC: .14, ZCV: .1, MCV: .06, BSH: .1, SPD: .1, AWR: .12, HPW: .1 },
    CB: { SPD: .16, MCV: .18, ZCV: .16, PRS: .08, AGI: .1, ACC: .08, CTH: .08, AWR: .1, TAK: .06 },
    S: { ZCV: .16, SPD: .14, PRC: .12, TAK: .14, PUR: .1, MCV: .08, AWR: .12, HPW: .08, ACC: .06 },
    K: { KPW: .5, KAC: .5 },
    P: { KPW: .55, KAC: .45 },
  },
  // engine role for each position
  ROLE: { QB: 'QB', HB: 'RB', WR: 'WR', TE: 'TE', OT: 'OL', OG: 'OL', C: 'OL', DE: 'DE', DT: 'DL', LB: 'LB', CB: 'CB', S: 'S', K: 'K', P: 'K' },
  // body: [height inches, weight] typical + spread
  BODY: { QB: [75, 220, 2, 15], HB: [70, 212, 2, 14], WR: [73, 195, 3, 15], TE: [77, 250, 2, 12], OT: [78, 315, 1, 15], OG: [76, 315, 1, 14], C: [75, 305, 1, 12], DE: [76, 262, 2, 15], DT: [75, 305, 2, 18], LB: [74, 236, 2, 10], CB: [71, 190, 2, 9], S: [72, 205, 2, 10], K: [72, 195, 2, 15], P: [74, 210, 2, 14] },
  // roster templates
  CROSTER: { QB: 3, HB: 3, WR: 5, TE: 2, OT: 4, OG: 3, C: 2, DE: 4, DT: 3, LB: 5, CB: 4, S: 3, K: 1, P: 1 },
  NROSTER: { QB: 3, HB: 3, WR: 6, TE: 3, OT: 4, OG: 3, C: 2, DE: 4, DT: 4, LB: 5, CB: 5, S: 4, K: 1, P: 1 },
  STARTERS: { QB: 1, HB: 1, WR: 3, TE: 1, OT: 2, OG: 2, C: 1, DE: 2, DT: 2, LB: 3, CB: 2, S: 2, K: 1, P: 1 },
  // engine slots filled from the depth chart
  SLOTMAP: { QB: ['QB', 0], RB: ['HB', 0], X: ['WR', 0], Z: ['WR', 1], SL: ['WR', 2], TE: ['TE', 0], LT: ['OT', 0], RT: ['OT', 1], LG: ['OG', 0], RG: ['OG', 1], C: ['C', 0],
    DE1: ['DE', 0], DE2: ['DE', 1], DT1: ['DT', 0], DT2: ['DT', 1], LB1: ['LB', 0], LB2: ['LB', 1], LB3: ['LB', 2], CB1: ['CB', 0], CB2: ['CB', 1], NB: ['CB', 2], S1: ['S', 0], S2: ['S', 1], K: ['K', 0], P: ['P', 0], KR: ['WR', 3], KR2: ['HB', 1] },
  DEV: { X: { n: 'Superstar', k: 1.55, c: '#ffd23f' }, E: { n: 'Elite', k: 1.3, c: '#c07cff' }, N: { n: 'Normal', k: 1, c: '#8fd1ff' }, S: { n: 'Slow', k: 0.72, c: '#aab' }, L: { n: 'Limited', k: 0.45, c: '#777' } },
  // peak ages by position (decline starts after)
  PEAK: { QB: 29, HB: 25, WR: 27, TE: 27, OT: 28, OG: 28, C: 28, DE: 27, DT: 28, LB: 26, CB: 26, S: 27, K: 31, P: 31 },
  TRAITS: ['Leader', 'Competitive', 'Quiet', 'Vocal', 'Ambitious', 'Loyal', 'Temperamental', 'Team-first', 'Media-focused', 'Reserved', 'Confident', 'Coachable', 'Independent'],
  // how each trait reacts to coaching styles: honest / tough / warm / demand
  TRAIT_FX: {
    Leader: { honest: 2, tough: 1, warm: 1, demand: 0 }, Competitive: { honest: 1, tough: 2, warm: -1, demand: 1 }, Quiet: { honest: 1, tough: -1, warm: 2, demand: -1 },
    Vocal: { honest: 1, tough: -1, warm: 1, demand: -2 }, Ambitious: { honest: 1, tough: 0, warm: 0, demand: 1 }, Loyal: { honest: 2, tough: 0, warm: 2, demand: -1 },
    Temperamental: { honest: 0, tough: -3, warm: 1, demand: -3 }, 'Team-first': { honest: 1, tough: 1, warm: 1, demand: 1 }, 'Media-focused': { honest: -1, tough: -2, warm: 2, demand: -1 },
    Reserved: { honest: 2, tough: -1, warm: 1, demand: 0 }, Confident: { honest: 0, tough: -2, warm: 1, demand: -1 }, Coachable: { honest: 2, tough: 2, warm: 1, demand: 2 }, Independent: { honest: 1, tough: -2, warm: 0, demand: -2 },
  },
  FIRST: ['Marcus', 'Jalen', 'Tyler', 'Caleb', 'Dominic', 'Isaiah', 'Luke', 'Cam', 'Drew', 'Elijah', 'Mason', 'Trey', 'Owen', 'Bryce', 'Xavier', 'Nolan', 'Jaylen', 'DeShawn', 'Malik', 'Andre', 'Terrance', 'Quinton', 'Brandon', 'Chris', 'Darius', 'Jordan', 'Kendrick', 'Lamar', 'Micah', 'Nate', 'Omar', 'Parker', 'Reggie', 'Shane', 'Tre', 'Vince', 'Wes', 'Zach', 'Aiden', 'Blake', 'Carter', 'Devin', 'Emmanuel', 'Garrett', 'Hunter', 'Ivan', 'Jace', 'Kobe', 'Landon', 'Marquise', 'Nico', 'Payton', 'Quincy', 'Rashad', 'Sam', 'Tavion', 'Ty', 'Will', 'Xander', 'Zion', 'Austin', 'Bo', 'Cedric', 'Dante', 'Eli', 'Gavin', 'Hayden', 'Jamal', 'Keon', 'Logan', 'Miles', 'Nash', 'Pierce', 'Ryan', 'Sean', 'Tanner', 'Trevon', 'Cody', 'Javon', 'Kyler', 'Brock', 'Colby', 'Deion', 'Easton', 'Grady', 'Jett', 'Kade', 'Mekhi', 'Roman', 'Tate', 'Cole', 'Josiah', 'Jaxon', 'Amari', 'Bryson', 'Daxton', 'Ezekiel', 'Griffin', 'Jabari', 'Khalil', 'Luca', 'Malachi', 'Noah', 'Rhett', 'Silas', 'Tobias', 'Wyatt', 'Darnell', 'Kevin', 'Joe', 'Matt', 'Ben', 'Jake', 'Steven', 'Antonio', 'Carlos', 'Mateo', 'Kai', 'Tua', 'Sione'],
  LAST: ['Brooks', 'Carter', 'Mitchell', 'Hayes', 'Reed', 'Sullivan', 'Coleman', 'Wallace', 'Bennett', 'Price', 'Ford', 'Murphy', 'Gray', 'Porter', 'Diaz', 'Kim', 'Johnson', 'Williams', 'Jackson', 'Harris', 'Robinson', 'Walker', 'Young', 'Allen', 'King', 'Wright', 'Scott', 'Green', 'Baker', 'Adams', 'Nelson', 'Hill', 'Campbell', 'Roberts', 'Turner', 'Phillips', 'Parker', 'Evans', 'Edwards', 'Collins', 'Stewart', 'Morris', 'Rogers', 'Cook', 'Morgan', 'Bell', 'Bailey', 'Cooper', 'Richardson', 'Cox', 'Howard', 'Ward', 'Torres', 'Peterson', 'Ramirez', 'James', 'Watson', 'Brooks', 'Kelly', 'Sanders', 'Barnes', 'Ross', 'Henderson', 'Jenkins', 'Perry', 'Powell', 'Long', 'Patterson', 'Hughes', 'Flores', 'Washington', 'Butler', 'Simmons', 'Foster', 'Gonzales', 'Bryant', 'Alexander', 'Russell', 'Griffin', 'Hamilton', 'Graham', 'Sims', 'Woods', 'Cole', 'West', 'Jordan', 'Owens', 'Reynolds', 'Fisher', 'Ellis', 'Harrison', 'Gibson', 'McDonald', 'Cruz', 'Marshall', 'Ortiz', 'Gomez', 'Murray', 'Freeman', 'Wells', 'Webb', 'Simpson', 'Stevens', 'Tucker', 'Porter', 'Hunter', 'Hicks', 'Crawford', 'Henry', 'Boyd', 'Mason', 'Moreno', 'Kennedy', 'Warren', 'Dixon', 'Burns', 'Gordon', 'Shaw', 'Holmes', 'Rice', 'Robertson', 'Hunt', 'Black', 'Daniels', 'Palmer', 'Mills', 'Nichols', 'Grant', 'Knight', 'Ferguson', 'Stone', 'Hawkins', 'Dunn', 'Perkins', 'Hudson', 'Spencer', 'Gardner', 'Stephens', 'Payne', 'Pierce', 'Berry', 'Matthews', 'Arnold', 'Wagner', 'Willis', 'Ray', 'Watkins', 'Olson', 'Carroll', 'Duncan', 'Snyder', 'Hart', 'Cunningham', 'Bradley', 'Lane', 'Andrews', 'Ruiz', 'Harper', 'Fox', 'Riley', 'Armstrong', 'Carpenter', 'Weaver', 'Greene', 'Lawrence', 'Elliott', 'Chavez', 'Sims', 'Austin', 'Peters', 'Kelley', 'Franklin', 'Lawson', 'Fields', 'Mahoney', 'Tuiasosopo', 'Fifita', 'Okafor', 'Adeyemi', 'Nwosu'],
  STATES: [['TX', 18], ['FL', 15], ['GA', 12], ['CA', 12], ['OH', 7], ['LA', 6], ['AL', 6], ['PA', 5], ['NC', 5], ['MS', 4], ['SC', 4], ['TN', 4], ['VA', 4], ['MI', 4], ['NJ', 4], ['IL', 4], ['MO', 3], ['MD', 3], ['AZ', 3], ['OK', 3], ['WA', 2], ['IN', 2], ['KY', 2], ['AR', 2], ['UT', 2], ['NY', 2], ['CO', 2], ['MN', 1], ['WI', 1], ['IA', 1], ['KS', 1], ['NE', 1], ['OR', 1], ['NV', 1], ['HI', 1]],
  CITIES: { TX: ['Houston', 'Dallas', 'Austin', 'San Antonio', 'Katy', 'Allen', 'Tyler'], FL: ['Miami', 'Tampa', 'Jacksonville', 'Orlando', 'Fort Lauderdale'], GA: ['Atlanta', 'Savannah', 'Valdosta', 'Macon'], CA: ['Los Angeles', 'San Diego', 'Santa Ana', 'Sacramento', 'Oakland'], OH: ['Columbus', 'Cincinnati', 'Cleveland', 'Massillon'], LA: ['New Orleans', 'Baton Rouge', 'Shreveport'], AL: ['Birmingham', 'Mobile', 'Hoover', 'Montgomery'], PA: ['Pittsburgh', 'Philadelphia', 'Harrisburg'], NC: ['Charlotte', 'Raleigh', 'Durham'], MS: ['Jackson', 'Hattiesburg', 'Tupelo'], SC: ['Columbia', 'Greenville', 'Charleston'], TN: ['Nashville', 'Memphis', 'Knoxville'], VA: ['Richmond', 'Norfolk', 'Chesapeake'], MI: ['Detroit', 'Grand Rapids', 'Ann Arbor'], NJ: ['Newark', 'Paterson', 'Camden'], IL: ['Chicago', 'Naperville', 'Peoria'], MO: ['St. Louis', 'Kansas City', 'Springfield'], MD: ['Baltimore', 'Silver Spring'], AZ: ['Phoenix', 'Chandler', 'Tucson'], OK: ['Tulsa', 'Oklahoma City', 'Norman'] },
  HS_SUFFIX: ['High School', 'HS', 'Prep', 'Academy', 'Catholic'],
  HS_NAMES: ['Central', 'North', 'South', 'East', 'West', 'Lincoln', 'Washington', 'Jefferson', 'St. Thomas', 'Bishop', 'Mater Dei', 'IMG', 'Duncanville', 'North Shore', 'Westlake', 'Grayson', 'Mill Creek', 'Buford', 'Hoover', 'Thompson', 'St. Frances', 'De La Salle', 'St. John Bosco', 'Allen', 'Katy', 'Southlake', 'Colquitt County', 'Lake Travis', 'Archbishop Moeller', 'Bergen Catholic', 'Chaminade', 'Cass Tech', 'Chandler', 'Mission Viejo', 'Carrollton', 'Rockledge', 'Lowndes', 'Parkview', 'Hamilton', 'Clinton'],
  COACH_FIRST: ['Mike', 'Dan', 'Ray', 'Tom', 'Greg', 'Steve', 'Jim', 'Kevin', 'Brian', 'Scott', 'Kirk', 'Lane', 'Mark', 'Brent', 'Josh', 'Matt', 'Sean', 'Kyle', 'Bill', 'Todd', 'Shane', 'Dave', 'Pete', 'Andy', 'Doug', 'Jerry', 'Rich', 'Bobby', 'Chip', 'Ryan'],
  COACH_LAST: ['Hollis', 'Kessler', 'Morrow', 'Delgado', 'Brandt', 'Whitfield', 'Okafor', 'Sutter', 'Langley', 'Pruitt', 'Carrington', 'Mercer', 'Dawkins', 'Fairbanks', 'Holloway', 'Kincaid', 'Lockhart', 'Mathis', 'Novak', 'Pendleton', 'Raines', 'Stroud', 'Tillman', 'Vaughn', 'Whitlock', 'Yates', 'Bannister', 'Calloway', 'Driscoll', 'Garrison'],
  OFF_SCHEMES: ['Spread', 'Air Raid', 'West Coast', 'Pro Style', 'Power Run', 'Option'],
  DEF_SCHEMES: ['4-3', '3-4', 'Nickel 4-2-5', 'Multiple', 'Tampa 2', 'Blitz-Heavy 3-3-5'],
  OUTLETS: ['ESPN', 'The Athletic', 'CBS Sports', 'On3', '247Sports', 'NFL Network', 'Yahoo Sports', 'FOX Sports', 'local radio'],
  INJURIES: [['Ankle sprain', 1, 3], ['Hamstring strain', 1, 4], ['Concussion', 1, 3], ['High ankle sprain', 3, 6], ['Shoulder sprain', 2, 5], ['MCL sprain', 3, 7], ['Broken hand', 3, 6], ['Turf toe', 2, 6], ['Groin strain', 1, 3], ['Torn ACL', 30, 45], ['Broken collarbone', 6, 10], ['Torn pectoral', 16, 30], ['Achilles tear', 36, 52]],
  // positional market value at a 99 OVR, in $M/yr at the 2026 cap ($301.2M), loosely anchored to the 2025-26 top of market
  MARKET: { QB: 58, DE: 40, WR: 38, OT: 30, CB: 31, DT: 30, LB: 21, S: 21, TE: 19, HB: 19, OG: 22, C: 17, K: 6, P: 4 },
  POS_VALUE: { QB: 1.6, DE: 1.25, OT: 1.18, WR: 1.15, CB: 1.12, DT: 1.05, LB: 0.9, S: 0.9, TE: 0.88, OG: 0.85, C: 0.82, HB: 0.8, K: 0.35, P: 0.3 },
  CAP0: 301.2, CAPYEAR0: 2026, CAPGROW: 0.065,
  // Fitzgerald-Spielberger-style value curve (pick 1 = 3000 points, flattening late)
  pickVal(n) { return Math.round(3000 * Math.exp(-0.0254 * (n - 1)) * (n > 100 ? 0.85 : 1) + 40); },
  C_AWARDS: ['Heisman Trophy', 'Maxwell Award', 'Walter Camp Award', 'Davey O\'Brien Award', 'Doak Walker Award', 'Biletnikoff Award', 'John Mackey Award', 'Outland Trophy', 'Lombardi Award', 'Bednarik Award', 'Butkus Award', 'Jim Thorpe Award', 'Rimington Trophy', 'Lou Groza Award', 'Coach of the Year'],
  N_AWARDS: ['MVP', 'Offensive Player of the Year', 'Defensive Player of the Year', 'Offensive Rookie of the Year', 'Defensive Rookie of the Year', 'Comeback Player of the Year', 'Coach of the Year'],
  NIL_TIERS: [[95, 2.4], [90, 1.2], [85, 0.6], [80, 0.25], [75, 0.1], [0, 0.03]],
};
