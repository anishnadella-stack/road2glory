'use strict';
// ---------------- College data (Stage 2) ----------------
// [name, abbr, conf, prestige 1-6, c1, c2, mascot]
const COLLEGES = [
  // SEC
  ['Alabama','BAMA','SEC',6,'#9e1b32','#ffffff','Crimson Tide'],['Georgia','UGA','SEC',6,'#ba0c2f','#000000','Bulldogs'],['Texas','TEX','SEC',6,'#bf5700','#ffffff','Longhorns'],
  ['LSU','LSU','SEC',5,'#461d7c','#fdd023','Tigers'],['Oklahoma','OU','SEC',5,'#841617','#fdf9d8','Sooners'],['Tennessee','TENN','SEC',5,'#ff8200','#ffffff','Volunteers'],
  ['Texas A&M','TAMU','SEC',5,'#500000','#ffffff','Aggies'],['Ole Miss','MISS','SEC',5,'#ce1126','#14213d','Rebels'],['Florida','FLA','SEC',4,'#0021a5','#fa4616','Gators'],
  ['Auburn','AUB','SEC',4,'#0c2340','#e87722','Tigers'],['Missouri','MIZ','SEC',4,'#000000','#f1b82d','Tigers'],['South Carolina','SCAR','SEC',4,'#73000a','#000000','Gamecocks'],
  ['Arkansas','ARK','SEC',4,'#9d2235','#ffffff','Razorbacks'],['Kentucky','UK','SEC',3,'#0033a0','#ffffff','Wildcats'],['Mississippi State','MSST','SEC',3,'#660000','#ffffff','Bulldogs'],
  ['Vanderbilt','VAN','SEC',3,'#000000','#cfae70','Commodores'],
  // Big Ten
  ['Ohio State','OSU','B1G',6,'#bb0000','#666666','Buckeyes'],['Michigan','MICH','B1G',6,'#00274c','#ffcb05','Wolverines'],['Oregon','ORE','B1G',6,'#154733','#fee123','Ducks'],
  ['Penn State','PSU','B1G',5,'#041e42','#ffffff','Nittany Lions'],['USC','USC','B1G',5,'#990000','#ffc72c','Trojans'],['Indiana','IU','B1G',4,'#990000','#ffffff','Hoosiers'],
  ['Iowa','IOWA','B1G',4,'#000000','#ffcd00','Hawkeyes'],['Nebraska','NEB','B1G',4,'#e41c38','#ffffff','Cornhuskers'],['Washington','WASH','B1G',4,'#4b2e83','#b7a57a','Huskies'],
  ['Wisconsin','WIS','B1G',4,'#c5050c','#ffffff','Badgers'],['Illinois','ILL','B1G',3,'#13294b','#e84a27','Fighting Illini'],['UCLA','UCLA','B1G',3,'#2d68c4','#f2a900','Bruins'],
  ['Minnesota','MINN','B1G',3,'#7a0019','#ffcc33','Golden Gophers'],['Michigan State','MSU','B1G',3,'#18453b','#ffffff','Spartans'],['Maryland','MD','B1G',3,'#e03a3e','#ffd520','Terrapins'],
  ['Purdue','PUR','B1G',3,'#000000','#cfb991','Boilermakers'],['Northwestern','NU','B1G',3,'#4e2a84','#ffffff','Wildcats'],['Rutgers','RUTG','B1G',2,'#cc0033','#000000','Scarlet Knights'],
  // Big 12
  ['Utah','UTAH','B12',4,'#cc0000','#ffffff','Utes'],['Kansas State','KSU','B12',3,'#512888','#d1d1d1','Wildcats'],['BYU','BYU','B12',3,'#002e5d','#ffffff','Cougars'],
  ['Iowa State','ISU','B12',3,'#c8102e','#f1be48','Cyclones'],['Oklahoma State','OKST','B12',3,'#ff7300','#000000','Cowboys'],['Texas Tech','TTU','B12',3,'#cc0000','#000000','Red Raiders'],
  ['Arizona State','ASU','B12',3,'#8c1d40','#ffc627','Sun Devils'],['Colorado','COLO','B12',3,'#000000','#cfb87c','Buffaloes'],['TCU','TCU','B12',3,'#4d1979','#ffffff','Horned Frogs'],
  ['Baylor','BAY','B12',3,'#154734','#ffb81c','Bears'],['Kansas','KU','B12',3,'#0051ba','#e8000d','Jayhawks'],['Arizona','ARIZ','B12',2,'#cc0033','#003366','Wildcats'],
  ['Cincinnati','CIN','B12',2,'#e00122','#000000','Bearcats'],['Houston','HOU','B12',2,'#c8102e','#ffffff','Cougars'],['UCF','UCF','B12',2,'#000000','#ffc904','Knights'],
  ['West Virginia','WVU','B12',2,'#002855','#eaaa00','Mountaineers'],
  // ACC + independent
  ['Clemson','CLEM','ACC',5,'#f56600','#522d80','Tigers'],['Miami','MIA','ACC',5,'#f47321','#005030','Hurricanes'],['Florida State','FSU','ACC',5,'#782f40','#ceb888','Seminoles'],
  ['Louisville','LOU','ACC',3,'#ad0000','#000000','Cardinals'],['SMU','SMU','ACC',3,'#0033a0','#c8102e','Mustangs'],['North Carolina','UNC','ACC',3,'#7bafd4','#ffffff','Tar Heels'],
  ['NC State','NCST','ACC',3,'#cc0000','#ffffff','Wolfpack'],['Georgia Tech','GT','ACC',3,'#b3a369','#003057','Yellow Jackets'],['Virginia Tech','VT','ACC',3,'#630031','#cf4420','Hokies'],
  ['Duke','DUKE','ACC',2,'#003087','#ffffff','Blue Devils'],['Pittsburgh','PITT','ACC',2,'#003594','#ffb81c','Panthers'],['Syracuse','SYR','ACC',2,'#f76900','#000e54','Orange'],
  ['Stanford','STAN','ACC',3,'#8c1515','#ffffff','Cardinal'],['Virginia','UVA','ACC',2,'#232d4b','#f84c1e','Cavaliers'],['Boston College','BC','ACC',2,'#8a100b','#bc9b6a','Eagles'],
  ['Cal','CAL','ACC',2,'#003262','#fdb515','Golden Bears'],['Wake Forest','WAKE','ACC',2,'#000000','#9e7e38','Demon Deacons'],
  ['Notre Dame','ND','IND',5,'#0c2340','#c99700','Fighting Irish'],
  // Group of Five
  ['Boise State','BSU','G5',3,'#0033a0','#d64309','Broncos'],['Memphis','MEM','G5',2,'#003087','#898d8d','Tigers'],['Tulane','TUL','G5',2,'#006747','#418fde','Green Wave'],
  ['James Madison','JMU','G5',2,'#450084','#cbb677','Dukes'],['App State','APP','G5',2,'#000000','#ffcc00','Mountaineers'],['UTSA','UTSA','G5',2,'#0c2340','#f15a22','Roadrunners'],
  ['Liberty','LIB','G5',2,'#002d62','#c41230','Flames'],['Toledo','TOL','G5',2,'#002855','#ffc72c','Rockets'],['Ohio','OHIO','G5',1,'#00694e','#ffffff','Bobcats'],
  ['Missouri State','MOST','G5',1,'#5e0009','#ffffff','Bears'],
  // FCS
  ['North Dakota State','NDSU','FCS',2,'#0a5640','#ffc72a','Bison'],['South Dakota State','SDST','FCS',2,'#0033a0','#ffd100','Jackrabbits'],['Montana','MONT','FCS',1,'#70003c','#999999','Grizzlies'],
  ['Southeast Missouri','SEMO','FCS',1,'#c8102e','#000000','Redhawks'],['Illinois State','ILST','FCS',1,'#ce1126','#ffffff','Redbirds'],['Northern Iowa','UNI','FCS',1,'#4b116f','#ffcc00','Panthers'],
].map(([name, abbr, conf, p, c1, c2, mascot]) => ({ name, abbr, conf, p, c1, c2, mascot }));
const COLLEGE_BY = Object.fromEntries(COLLEGES.map((c) => [c.abbr, c]));
const CONF_NAMES = { SEC: 'SEC', B1G: 'Big Ten', B12: 'Big 12', ACC: 'ACC', IND: 'Independent', G5: 'Group of Five', FCS: 'FCS' };
const BOWLS = ['Citrus Bowl', 'Gator Bowl', 'Alamo Bowl', 'Holiday Bowl', 'Music City Bowl', 'Liberty Bowl', 'Las Vegas Bowl', 'Pinstripe Bowl', 'Texas Bowl', 'Duke\'s Mayo Bowl', 'Sun Bowl', 'Armed Forces Bowl'];
const CFP_QF = ['Rose Bowl', 'Sugar Bowl', 'Orange Bowl', 'Peach Bowl'];
const CFP_SF = ['Fiesta Bowl', 'Cotton Bowl'];
const POS_AWARDS = { QB: 'Davey O\'Brien Award', HB: 'Doak Walker Award', WR: 'Biletnikoff Award', DE: 'Ted Hendricks Award', LB: 'Butkus Award', CB: 'Jim Thorpe Award', K: 'Lou Groza Award' };
const YEAR_NAMES = ['', 'Freshman', 'Sophomore', 'Junior', 'Senior', '5th-Year Senior'];
const HEISMAN_NAMES = ['Jaylen Carter (QB)', 'Marcus Reed (HB)', 'DeShawn Price (WR)', 'Cole Whitaker (QB)', 'Trey Bennett (QB)', 'Isaiah Ford (HB)', 'Malik Porter (WR)', 'Bryce Coleman (QB)', 'Andre Hayes (DE)', 'Tavion Brooks (QB)'];
const RIVALS = [['MIZ','ARK'],['MIZ','KU'],['MIZ','ILL'],['OSU','MICH'],['BAMA','AUB'],['BAMA','LSU'],['BAMA','TENN'],['UGA','FLA'],['UGA','AUB'],['TEX','OU'],['TEX','TAMU'],['ND','USC'],['USC','UCLA'],['OU','OKST'],['KU','KSU'],['IOWA','ISU'],['IOWA','NEB'],['IU','PUR'],['CLEM','SCAR'],['FSU','MIA'],['FSU','FLA'],['ORE','WASH'],['MICH','MSU'],['PSU','OSU'],['ILL','NU'],['MISS','MSST'],['STAN','CAL'],['BYU','UTAH'],['VAN','TENN'],['UK','LOU'],['UNC','NCST'],['DUKE','UNC'],['WIS','MINN'],['PITT','WVU'],['ARIZ','ASU'],['SEMO','MOST'],['NDSU','SDST']];
const isRival = (a, b) => RIVALS.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
