'use strict';
// ---------- Ratings ----------
const ATTRS = ['SPD','ACC','AGI','STR','AWR','STA','CTH','CIT','SPC','RTE','RLS','JMP','CAR','BCV','JKM','SPM','SFA','TRK','BTK',
  'THP','SAC','MAC','DAC','TUP','PBK','RBK','PMV','FMV','BSH','TAK','PUR','PRC','HPW','MCV','ZCV','PRS','KPW','KAC'];

const ATTR_NAMES = {SPD:'Speed',ACC:'Acceleration',AGI:'Agility',STR:'Strength',AWR:'Awareness',STA:'Stamina',CTH:'Catching',
  CIT:'Catch in Traffic',SPC:'Spectacular Catch',RTE:'Route Running',RLS:'Release',JMP:'Jumping',CAR:'Carrying',BCV:'Ball Carrier Vision',
  JKM:'Juke Move',SPM:'Spin Move',SFA:'Stiff Arm',TRK:'Trucking',BTK:'Break Tackle',THP:'Throw Power',SAC:'Short Accuracy',
  MAC:'Medium Accuracy',DAC:'Deep Accuracy',TUP:'Throw Under Pressure',PBK:'Pass Block',RBK:'Run Block',PMV:'Power Moves',
  FMV:'Finesse Moves',BSH:'Block Shedding',TAK:'Tackle',PUR:'Pursuit',PRC:'Play Recognition',HPW:'Hit Power',MCV:'Man Coverage',
  ZCV:'Zone Coverage',PRS:'Press',KPW:'Kick Power',KAC:'Kick Accuracy'};

// Offsets applied on top of a base rating for AI players and for the user's starting build
const ROLE_PROFILE = {
  QB: {SPD:-6,ACC:-4,STR:-8,THP:10,SAC:10,MAC:8,DAC:5,TUP:6,AWR:6,CTH:-20,TAK:-30},
  RB: {SPD:10,ACC:10,AGI:10,CAR:10,BCV:8,JKM:8,SPM:6,SFA:6,TRK:6,BTK:8,CTH:2,STA:6},
  WR: {SPD:12,ACC:10,AGI:10,STR:-10,CTH:10,CIT:6,SPC:6,RTE:10,RLS:8,JMP:8,BCV:2},
  TE: {SPD:-2,STR:6,CTH:4,CIT:6,RTE:-2,PBK:4,RBK:6},
  OL: {SPD:-28,ACC:-18,AGI:-22,STR:14,PBK:12,RBK:12,AWR:4,CTH:-40,TAK:-30},
  DL: {SPD:-14,ACC:-6,AGI:-10,STR:14,PMV:8,FMV:2,BSH:10,TAK:6,PUR:2},
  DE: {SPD:2,ACC:6,AGI:0,STR:6,PMV:8,FMV:8,BSH:8,TAK:6,PUR:6},
  LB: {SPD:2,ACC:4,STR:4,TAK:10,PUR:8,PRC:8,HPW:8,ZCV:2,MCV:-4,BSH:6},
  CB: {SPD:12,ACC:10,AGI:10,STR:-12,MCV:10,ZCV:8,PRS:8,CTH:0,JMP:6,TAK:-6},
  S:  {SPD:6,ACC:6,AGI:4,MCV:2,ZCV:10,TAK:4,PUR:6,PRC:6,HPW:4},
  K:  {KPW:12,KAC:12,SPD:-20,STR:-15,TAK:-30},
};
const ROLE_WT = {QB:205,RB:200,WR:185,TE:240,OL:290,DL:285,DE:245,LB:225,CB:180,S:195,K:180};

// User-selectable positions (CFB 26 RTG style + DE and K as requested)
const POSITIONS = {
  QB: {name:'Quarterback', role:'QB', key:['THP','SAC','MAC','DAC','TUP','AWR','SPD','AGI','CAR'],
       w:{THP:.2,SAC:.15,MAC:.15,DAC:.12,TUP:.12,AWR:.12,SPD:.07,AGI:.04,CAR:.03}, ht:"6'2\"", wt:205},
  HB: {name:'Halfback', role:'RB', key:['SPD','ACC','AGI','CAR','BCV','BTK','JKM','SPM','SFA','TRK','CTH','STR'],
       w:{SPD:.18,ACC:.1,AGI:.12,CAR:.1,BCV:.1,BTK:.1,JKM:.08,SPM:.05,SFA:.05,TRK:.07,CTH:.05}, ht:"5'11\"", wt:200},
  WR: {name:'Wide Receiver', role:'WR', key:['SPD','ACC','AGI','CTH','CIT','SPC','RTE','RLS','JMP','AWR','BCV'],
       w:{SPD:.18,CTH:.18,CIT:.1,SPC:.08,RTE:.16,RLS:.08,ACC:.08,AGI:.06,JMP:.04,AWR:.04}, ht:"6'1\"", wt:185},
  DE: {name:'Defensive End', role:'DE', key:['SPD','ACC','STR','PMV','FMV','BSH','TAK','PUR','HPW','AWR'],
       w:{STR:.12,PMV:.16,FMV:.16,BSH:.14,TAK:.12,PUR:.08,SPD:.1,ACC:.07,AWR:.05}, ht:"6'4\"", wt:245},
  LB: {name:'Middle Linebacker', role:'LB', key:['SPD','ACC','STR','TAK','PUR','PRC','HPW','BSH','ZCV','MCV','CTH','AWR'],
       w:{TAK:.16,PUR:.12,PRC:.14,ZCV:.1,MCV:.06,BSH:.1,SPD:.1,AWR:.12,HPW:.1}, ht:"6'2\"", wt:225},
  CB: {name:'Cornerback', role:'CB', key:['SPD','ACC','AGI','MCV','ZCV','PRS','CTH','JMP','TAK','AWR'],
       w:{SPD:.16,MCV:.18,ZCV:.16,PRS:.08,AGI:.1,ACC:.08,CTH:.08,AWR:.1,TAK:.06}, ht:"5'11\"", wt:180},
  K:  {name:'Kicker', role:'K', key:['KPW','KAC','AWR'], w:{KPW:.5,KAC:.5}, ht:"6'0\"", wt:180},
};

// Archetypes (names follow CFB 25/26 where they exist)
const ARCHETYPES = {
  QB: [
    {id:'pocket', name:'Pocket Passer', d:'Strong arm, reads from the pocket.', b:{THP:4,DAC:5,TUP:5,AWR:3,SPD:-4}, ab:{name:'Pinpoint', d:'Tighter accuracy on all throws', fx:'acc'}},
    {id:'dual', name:'Dual Threat', d:'Can beat you with arm and legs.', b:{SPD:5,ACC:4,AGI:3,MAC:2}, ab:{name:'Dual Threat', d:'Accurate throws on the run', fx:'onrun'}},
    {id:'creator', name:'Backfield Creator', d:'Extends plays, improvises.', b:{AGI:5,TUP:4,SAC:3}, ab:{name:'Escape Artist', d:'Breaks more sacks', fx:'escape'}},
    {id:'runner', name:'Pure Runner', d:'Runs first, throws second.', b:{SPD:8,ACC:6,AGI:6,BTK:6,THP:-4,DAC:-6}, ab:{name:'Shifty', d:'Better jukes when running', fx:'juke'}},
  ],
  HB: [
    {id:'backfield', name:'Backfield Threat', d:'Weapon out of the backfield.', b:{CTH:8,RTE:6,AGI:3}, ab:{name:'Safety Valve', d:'Sure hands in the flat', fx:'hands'}},
    {id:'contact', name:'Contact Seeker', d:'Runs through arm tackles.', b:{TRK:8,BTK:6,STR:6,SPD:-3}, ab:{name:'Bruiser', d:'Truck & break tackles more often', fx:'truck'}},
    {id:'ew', name:'East/West Playmaker', d:'Lateral quickness, big cuts.', b:{AGI:6,JKM:8,SPM:5,STR:-4}, ab:{name:'Juke Box', d:'Jukes freeze defenders longer', fx:'juke'}},
    {id:'elusive', name:'Elusive Bruiser', d:'Balanced power and wiggle.', b:{BTK:5,JKM:4,SFA:6,TRK:3}, ab:{name:'Arm Bar', d:'Stronger stiff arm', fx:'stiff'}},
    {id:'nsr', name:'North/South Receiver', d:'Downhill runner who can catch.', b:{SPD:3,CTH:6,BCV:5}, ab:{name:'Downhill', d:'Faster acceleration upfield', fx:'burst'}},
  ],
  WR: [
    {id:'contested', name:'Contested Specialist', d:'Wins 50/50 balls.', b:{CIT:8,SPC:8,JMP:6,STR:4,SPD:-3}, ab:{name:'Mossed', d:'Wins aggressive catches', fx:'aggr'}},
    {id:'ers', name:'Elusive Route Runner', d:'Sharp cuts, creates space.', b:{RTE:6,AGI:6,ACC:4}, ab:{name:'Route Technician', d:'Sharper cuts on routes', fx:'cuts'}},
    {id:'gritty', name:'Gritty Possession', d:'Moves the chains, tough hands.', b:{CTH:6,CIT:6,STR:3,SPD:-3}, ab:{name:'Sure Hands', d:'Possession catches rarely drop', fx:'hands'}},
    {id:'route', name:'Route Artist', d:'Precise route tree.', b:{RTE:8,RLS:6,AWR:4}, ab:{name:'Release', d:'Beats press coverage', fx:'release'}},
    {id:'speed', name:'Speedster', d:'Takes the top off the defense.', b:{SPD:8,ACC:6,CTH:-3,STR:-4}, ab:{name:'Deep Threat', d:'Extra top speed on go routes', fx:'burst'}},
  ],
  DE: [
    {id:'power', name:'Power Rusher', d:'Bull rushes through tackles.', b:{STR:6,PMV:8,FMV:-3}, ab:{name:'Bull Rush', d:'Power moves win more', fx:'power'}},
    {id:'speedr', name:'Speed Rusher', d:'Bends the edge.', b:{SPD:6,ACC:6,FMV:8,STR:-4}, ab:{name:'Edge Threat', d:'Finesse moves win more', fx:'finesse'}},
    {id:'setter', name:'Edge Setter', d:'Sets the edge against the run.', b:{BSH:8,TAK:6,STR:3}, ab:{name:'Run Stopper', d:'Sheds run blocks faster', fx:'shed'}},
  ],
  LB: [
    {id:'lurker', name:'Lurker', d:'Rangy coverage backer.', b:{ZCV:8,SPD:4,CTH:6}, ab:{name:'Lurk Artist', d:'Better interceptions', fx:'hawk'}},
    {id:'signal', name:'Signal Caller', d:'Diagnoses plays early.', b:{PRC:8,AWR:8,PUR:4}, ab:{name:'Diagnose', d:'Reads plays faster', fx:'read'}},
    {id:'thumper', name:'Thumper', d:'Hits hard, fills gaps.', b:{HPW:8,TAK:6,STR:5,ZCV:-4}, ab:{name:'Enforcer', d:'Hit stick forces fumbles', fx:'hit'}},
  ],
  CB: [
    {id:'boundary', name:'Boundary', d:'Physical outside corner.', b:{PRS:6,STR:4,MCV:4}, ab:{name:'Lockdown', d:'Tighter man coverage', fx:'cover'}},
    {id:'bump', name:'Bump and Run', d:'Jams at the line.', b:{PRS:8,MCV:6,ZCV:-3}, ab:{name:'Jammer', d:'Press wins more', fx:'press'}},
    {id:'field', name:'Field', d:'Speed to cover the wide side.', b:{SPD:6,ACC:4,ZCV:4}, ab:{name:'Closing Speed', d:'Faster breaks on the ball', fx:'burst'}},
    {id:'zone', name:'Zone', d:'Reads the QB, jumps routes.', b:{ZCV:8,CTH:6,AWR:5}, ab:{name:'Ball Hawk', d:'Better interceptions', fx:'hawk'}},
  ],
  K: [
    {id:'acc', name:'Accurate', d:'Splits the uprights.', b:{KAC:8}, ab:{name:'Ice Veins', d:'Slower accuracy needle', fx:'ice'}},
    {id:'pow', name:'Power', d:'Big leg, long range.', b:{KPW:8}, ab:{name:'Big Leg', d:'More kick power', fx:'leg'}},
  ],
};

// Star builds (CFB 26 RTG)
const STAR_BUILDS = [
  {stars:2, name:'Underdog', base:60, tape:42, d:'Two-star. Lower starting attributes. Prove everybody wrong.'},
  {stars:3, name:'Contributor', base:66, tape:58, d:'Three-star. Solid foundation. Room to rise.'},
  {stars:4, name:'Blue Chip', base:72, tape:77, d:'Four-star. Starts with your archetype ability.'},
  {stars:5, name:'Elite', base:78, tape:90, d:'Five-star. Starts with ability. Staying there takes near-perfect tape.'},
];

// ---------- Schools ----------
// p = prestige 1-6, ac = academics 1-5, mi = miles from St. Louis (approx)
const SCHOOLS = [
  ['Alabama','BAMA',6,3,'#9e1b32','#ffffff',520],['Georgia','UGA',6,3,'#ba0c2f','#000000',560],['Ohio State','OSU',6,4,'#bb0000','#666666',420],
  ['Texas','TEX',6,4,'#bf5700','#ffffff',820],['Michigan','MICH',6,5,'#00274c','#ffcb05',510],['LSU','LSU',5,3,'#461d7c','#fdd023',680],
  ['Oregon','ORE',6,3,'#154733','#fee123',2000],['Notre Dame','ND',5,5,'#0c2340','#c99700',330],['Penn State','PSU',5,4,'#041e42','#ffffff',730],
  ['Clemson','CLEM',5,3,'#f56600','#522d80',650],['Oklahoma','OU',5,3,'#841617','#fdf9d8',500],['USC','USC',5,4,'#990000','#ffc72c',1850],
  ['Missouri','MIZ',4,3,'#000000','#f1b82d',125],['Tennessee','TENN',5,3,'#ff8200','#ffffff',480],['Florida State','FSU',5,3,'#782f40','#ceb888',850],
  ['Nebraska','NEB',4,3,'#e41c38','#ffffff',450],['Iowa','IOWA',4,4,'#000000','#ffcd00',260],['Arkansas','ARK',4,3,'#9d2235','#ffffff',330],
  ['Kansas State','KSU',3,3,'#512888','#d1d1d1',380],['Illinois','ILL',3,4,'#13294b','#e84a27',180],['Kansas','KU',3,3,'#0051ba','#e8000d',260],
  ['Purdue','PUR',3,4,'#000000','#cfb991',250],['Northwestern','NU',3,5,'#4e2a84','#ffffff',300],['Vanderbilt','VAN',3,5,'#000000','#cfae70',310],
  ['Stanford','STAN',3,5,'#8c1515','#ffffff',2050],['Iowa State','ISU',3,3,'#c8102e','#f1be48',350],['Indiana','IU',4,4,'#990000','#ffffff',250],
  ['Kentucky','UK',3,3,'#0033a0','#ffffff',330],['Memphis','MEM',2,3,'#003087','#898d8d',280],['Toledo','TOL',2,3,'#002855','#ffc72c',450],
  ['Missouri State','MOST',1,3,'#5e0009','#ffffff',215],['Southeast Missouri','SEMO',1,3,'#c8102e','#000000',115],['Illinois State','ILST',1,3,'#ce1126','#ffffff',165],
].map(([name,abbr,p,ac,c1,c2,mi]) => ({name,abbr,p,ac,c1,c2,mi}));

// ---------- High school ----------
const CBC = {name:'Christian Brothers College HS', short:'CBC', mascot:'Cadets', c1:'#4f2683', c2:'#c5a253', rating:80};

const HS_OPPS = {
  ROCK:{name:'Rockhurst',mascot:'Hawklets',abbr:'ROCK',c1:'#1d3c8f',c2:'#ffffff',r:79},
  KIRK:{name:'Kirkwood',mascot:'Pioneers',abbr:'KIRK',c1:'#c8102e',c2:'#ffffff',r:73},
  RITR:{name:'Cardinal Ritter',mascot:'Lions',abbr:'RITR',c1:'#a6192e',c2:'#f2a900',r:77},
  LUTN:{name:'Lutheran North',mascot:'Crusaders',abbr:'LUTN',c1:'#00205b',c2:'#ffb81c',r:74},
  DSMT:{name:'De Smet Jesuit',mascot:'Spartans',abbr:'DSMT',c1:'#b31b1b',c2:'#002f6c',r:80},
  CHAM:{name:'Chaminade',mascot:'Red Devils',abbr:'CHAM',c1:'#cc0000',c2:'#111111',r:75},
  SLUH:{name:'St. Louis U. High',mascot:'Jr. Billikens',abbr:'SLUH',c1:'#003da5',c2:'#ffffff',r:78},
  VIAN:{name:'Vianney',mascot:'Griffins',abbr:'VIAN',c1:'#7a0019',c2:'#c99700',r:73},
  FHOW:{name:'Francis Howell',mascot:'Vikings',abbr:'FHOW',c1:'#2a5caa',c2:'#ffffff',r:71},
  JCTY:{name:'Jefferson City',mascot:'Jays',abbr:'JCTY',c1:'#002d72',c2:'#ffffff',r:74},
  LIBN:{name:'Liberty North',mascot:'Eagles',abbr:'LIBN',c1:'#002f6c',c2:'#9ea2a2',r:82},
  BSPR:{name:'Blue Springs',mascot:'Wildcats',abbr:'BSPR',c1:'#002d62',c2:'#ffc72c',r:79},
  LSN:{name:"Lee's Summit North",mascot:'Broncos',abbr:'LSN',c1:'#00205b',c2:'#a6192e',r:78},
  LIND:{name:'Lindbergh',mascot:'Flyers',abbr:'LIND',c1:'#002f6c',c2:'#ffc72c',r:70},
  SUMM:{name:'Summit',mascot:'Falcons',abbr:'SUMM',c1:'#00483a',c2:'#b9975b',r:69},
};

const SCHED_FULL = [
  {o:'ROCK',home:true,t:'reg',label:'Week 1'},{o:'KIRK',home:false,t:'reg',label:'Week 2'},{o:'RITR',home:true,t:'reg',label:'Week 3'},
  {o:'LUTN',home:false,t:'reg',label:'Week 4'},{o:'DSMT',home:true,t:'reg',label:'Week 5 · Rivalry',rival:true},{o:'CHAM',home:false,t:'reg',label:'Week 6'},
  {o:'SLUH',home:true,t:'reg',label:'Week 7 · Rivalry',rival:true},{o:'VIAN',home:false,t:'reg',label:'Week 8'},{o:'FHOW',home:true,t:'reg',label:'Week 9 · Senior Night',senior:true},
  {o:'JCTY',home:false,t:'reg',label:'Week 10'},
  {o:'LIND',home:true,t:'po',label:'District Semifinal'},{o:'SUMM',home:true,t:'po',label:'District Championship'},
  {o:'DSMT',home:true,t:'po',label:'State Quarterfinal',rival:true},{o:'BSPR',home:false,t:'po',label:'State Semifinal'},{o:'LIBN',home:false,t:'po',label:'Show-Me Bowl · Class 6 State Final',final:true},
];
const SCHED_SHOWCASE = [
  {o:'ROCK',home:true,t:'reg',label:'Week 1'},{o:'DSMT',home:true,t:'reg',label:'Week 5 · Rivalry',rival:true},
  {o:'SLUH',home:false,t:'reg',label:'Week 7 · Senior Night',rival:true,senior:true},
  {o:'BSPR',home:false,t:'po',label:'State Semifinal'},{o:'LIBN',home:false,t:'po',label:'Show-Me Bowl · Class 6 State Final',final:true},
];

// ---------- Routes & plays ----------
// points: [depth from LOS, lateral (+ = toward sideline / outside)]; stop = settle at end
const ROUTES = {
  go:{pts:[[45,0]]}, seam:{pts:[[8,-0.5],[45,-1.5]]}, slant:{pts:[[2.5,0],[7,-5],[30,-22]]},
  out:{pts:[[9,0],[9.6,20]]}, dig:{pts:[[12,0],[12.6,-25]]}, curl:{pts:[[12,0],[10,-1.2]],stop:true},
  hitch:{pts:[[6,0],[5,-0.3]],stop:true}, post:{pts:[[11,0],[40,-16]]}, corner:{pts:[[10,0],[30,14]]},
  flat:{pts:[[1.5,2],[4,12],[5,22]]}, wheel:{pts:[[1,5],[4,10],[45,11]]}, drag:{pts:[[2,0],[4.5,-35]]},
  comeback:{pts:[[16,0],[13.5,4]],stop:true}, swing:{pts:[[-1,4],[1,10],[3,20]]}, block:null,
};
const PLAYS = [
  {id:'4v', name:'Four Verticals', type:'pass', routes:{X:'go',Z:'go',SL:'seam',TE:'seam',RB:'block'}, read:['SL','X','Z','TE'], drop:1.7, tag:'Deep'},
  {id:'mesh', name:'Mesh', type:'pass', routes:{X:'slant',Z:'dig',SL:'drag',TE:'drag',RB:'wheel'}, read:['SL','X','TE','Z','RB'], drop:1.1, tag:'Quick'},
  {id:'curl', name:'Curl Flats', type:'pass', routes:{X:'curl',Z:'curl',SL:'flat',TE:'hitch',RB:'swing'}, read:['X','SL','Z','TE','RB'], drop:1.2, tag:'Short'},
  {id:'smash', name:'Smash', type:'pass', routes:{X:'hitch',Z:'hitch',SL:'corner',TE:'out',RB:'block'}, read:['SL','X','Z','TE'], drop:1.4, tag:'Medium'},
  {id:'post', name:'Post Wheel', type:'pass', routes:{X:'post',Z:'comeback',SL:'wheel',TE:'out',RB:'block'}, read:['X','SL','Z','TE'], drop:1.6, tag:'Deep'},
  {id:'slants', name:'Double Slants', type:'pass', routes:{X:'slant',Z:'slant',SL:'out',TE:'flat',RB:'swing'}, read:['X','Z','SL','TE','RB'], drop:0.8, tag:'Quick'},
  {id:'iz', name:'Inside Zone', type:'run', hole:1.5, carrier:'RB', routes:{X:'block',Z:'block',SL:'block',TE:'block',RB:'block'}, tag:'Run'},
  {id:'oz', name:'Outside Zone', type:'run', hole:7, carrier:'RB', routes:{X:'block',Z:'block',SL:'block',TE:'block',RB:'block'}, tag:'Run'},
  {id:'pwr', name:'Power', type:'run', hole:-3, carrier:'RB', routes:{X:'block',Z:'block',SL:'block',TE:'block',RB:'block'}, tag:'Run'},
  {id:'qbp', name:'QB Power', type:'run', hole:2.5, carrier:'QB', routes:{X:'block',Z:'block',SL:'block',TE:'block',RB:'block'}, tag:'QB Run'},
  {id:'qbd', name:'QB Draw', type:'run', hole:1, carrier:'QB', draw:true, routes:{X:'block',Z:'block',SL:'block',TE:'block',RB:'block'}, tag:'QB Run'},
  {id:'ro', name:'Read Option', type:'run', hole:4, carrier:'QB', option:true, routes:{X:'block',Z:'block',SL:'block',TE:'block',RB:'block'}, tag:'Option · 5 = give'},
  {id:'pa', name:'PA Boot', type:'pass', pa:true, boot:true, routes:{X:'post',Z:'comeback',SL:'corner',TE:'drag',RB:'flat'}, read:['TE','Z','SL','X','RB'], drop:1.8, tag:'Play Action'},
];
const DEF_CALLS = [
  {id:'C1', name:'Cover 1 Man', d:'Man across, single-high safety.'},
  {id:'C2', name:'Cover 2 Zone', d:'Two deep halves, corners squat flats.'},
  {id:'C3', name:'Cover 3 Zone', d:'Three deep, four under.'},
  {id:'C0', name:'Cover 0 Blitz', d:'All-out pressure. No help deep.'},
];

// pd = pass-defense multiplier: how hard the AI makes life on your throws (break on the ball, INTs, contested catches, deep accuracy)
const DIFFICULTY = {Freshman:{ai:-8,user:6,pd:0.85}, Varsity:{ai:-3,user:3,pd:1.0}, 'All-American':{ai:0,user:0,pd:1.12}, Heisman:{ai:5,user:-3,pd:1.28}};

const FIRST = ['Marcus','Jalen','Tyler','Caleb','Dominic','Isaiah','Luke','Cam','Drew','Elijah','Mason','Trey','Owen','Bryce','Xavier','Nolan'];
const LAST = ['Brooks','Carter','Mitchell','Hayes','Reed','Sullivan','Coleman','Wallace','Bennett','Price','Ford','Murphy','Gray','Porter','Diaz','Kim'];
