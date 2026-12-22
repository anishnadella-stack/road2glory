process.env.FRF='util,data,cdata,ndata,cbc_data,rosters,madden_data,nfldb,playbook,weather,penalties,engine,momentum,gameflow,cpuai,appear,real_data,brand,fr_data,fr_core,fr_sim,fr_league,fr_rec,fr_nfl,fr_people,fr_flow,teamstats,league';
const ctx=require('../../lib/frh.js'); const {LEAGUE,U}=ctx;
ctx.CAREER={ovr:()=>78};
const C={level:'nfl',player:{first:'Test',last:'Guy',pos:'WR',num:11,olSlot:null},pro:{team:'KC',exp:0,age:22},season:{year:2027,gi:0},calYear:2027};
ctx.TEAMSTATS.year=()=>2027;
let t0=Date.now(); const U_=LEAGUE.build(C); LEAGUE.U=U_; LEAGUE.key=LEAGUE.id(C); LEAGUE.sync(C); console.log('rookies NFL',Object.values(U_.players).filter(p=>p.team[0]==='N'&&p.exp===0).length);console.log('build ms',Date.now()-t0, 'players',Object.keys(U_.players).length);
const nfl=Object.keys(U_.teams).filter(k=>k[0]==='N');
t0=Date.now();
for(let w=0;w<17;w++){ const a=nfl.slice().sort(()=>Math.random()-0.5); for(let i=0;i<a.length;i+=2) LEAGUE.sim(a[i],a[i+1]); LEAGUE.week(C); }
console.log('17 NFL weeks ms',Date.now()-t0);
const lead=(cat,key,n=5,f)=>LEAGUE.players({lg:'N'}).filter(r=>f?f(r):true).sort((a,b)=>(b.s[key]||0)-(a.s[key]||0)).slice(0,n).map(r=>r.p.fn+' '+r.p.ln+' '+r.t.abbr+' '+(r.s[key]||0));
console.log('pass yds',lead('','pyd')); console.log('pass td',lead('','ptd',3)); console.log('rush yds',lead('','ryd')); console.log('rec yds',lead('','recyd')); console.log('sacks',lead('','sck')); console.log('INT',lead('','dint',3)); console.log('tackles',lead('','tkl',3));
const tm=LEAGUE.teams({lg:'N'}); const avg=k=>(tm.reduce((a,r)=>a+r.s[k],0)/tm.length/17).toFixed(1); console.log('team per game: pts',avg('pf'),'yds',avg('yds'),'pass',avg('pyds'),'rush',avg('ryds'),'plays',avg('plays'),'TO',avg('to'),'sacks',avg('sacks'),'pen',avg('pen'));
const top=tm.sort((a,b)=>b.s.pyds-a.s.pyds)[0]; console.log('most passing yds team',top.t.abbr,top.s.pyds, ' fewest pts allowed', tm.sort((a,b)=>a.s.pa-b.s.pa)[0].t.abbr);
for(const a of LEAGUE.AW_N){ const r=LEAGUE.race(a,3); console.log(a.id.padEnd(6), r.map(x=>x.p.fn+' '+x.p.ln+' ('+x.p.pos+','+x.t.abbr+(x.p.exp===0?',R':'')+') '+(x.extra?x.extra.wp.toFixed(2):LEAGUE.line(x.p,x.s))).join(' | ')); }
console.log('aw movement week', U_.lg.aw.wk, 'prev mvp', U_.lg.aw.prev.mvp && U_.lg.aw.prev.mvp.slice(0,3), 'cur', U_.lg.aw.cur.mvp.slice(0,3));
// college: second league, conference filter, rollover + comeback context
const C2={level:'college',player:{first:'Col',last:'Star',pos:'HB',num:5},col:{abbr:'MIZ',year:2},season:{year:2027,gi:0},calYear:2027};
LEAGUE.U=null; t0=Date.now(); const U2=LEAGUE.build(C2); LEAGUE.U=U2; LEAGUE.key=LEAGUE.id(C2); LEAGUE.sync(C2);
const col=Object.keys(U2.teams).filter(k=>k[0]==='C'); for(let w=0;w<12;w++){ const a=col.slice().sort(()=>Math.random()-0.5); for(let i=0;i+1<a.length;i+=2) LEAGUE.sim(a[i],a[i+1]); LEAGUE.week(C2);} console.log('college 12 weeks ms',Date.now()-t0);
console.log('rookies flagged in NFL:', Object.values(U2.players).filter(p=>p.team[0]==='N'&&p.exp===0).length, 'e.g.', Object.values(U2.players).filter(p=>p.team[0]==='N'&&p.exp===0).slice(0,4).map(p=>p.fn+' '+p.ln+' '+p.team).join(', '));
const cl=(k)=>LEAGUE.players({lg:'C'}).sort((a,b)=>(b.s[k]||0)-(a.s[k]||0)).slice(0,3).map(r=>r.p.fn+' '+r.p.ln+' '+r.t.abbr+' '+r.s[k]);
console.log('CFB pass',cl('pyd')); console.log('CFB rush',cl('ryd')); console.log('SEC rush', LEAGUE.players({lg:'C',conf:'SEC'}).sort((a,b)=>(b.s.ryd||0)-(a.s.ryd||0)).slice(0,3).map(r=>r.p.ln+' '+r.t.abbr+' '+r.s.ryd));
for(const a of LEAGUE.AW_C){ const r=LEAGUE.race(a,3); console.log(a.id.padEnd(8), r.map(x=>x.p.fn+' '+x.p.ln+' ('+x.p.pos+','+x.t.abbr+') '+LEAGUE.line(x.p,x.s)).join(' | ').slice(0,260)); }
const tc=LEAGUE.teams({lg:'C'}); console.log('CFB best rushing offense', tc.sort((a,b)=>b.s.ryds-a.s.ryds)[0].t.abbr, 'teams', tc.length);
// rollover → season 2: archive, then comeback race should find candidates
LEAGUE.U=U_; LEAGUE.key=LEAGUE.id(C); C.season.year=2028; ctx.TEAMSTATS.year=()=>2028; LEAGUE.sync(C);
console.log('after rollover year',U_.lg.year,'archived seasons for Mahomes', Object.values(U_.players).find(p=>p.ln==='Mahomes').car.filter(c=>c.l==='N').map(c=>c.y+':'+(c.s.pyd||0)).join(','));
for(let w=0;w<10;w++){ const a=nfl.slice().sort(()=>Math.random()-0.5); for(let i=0;i<a.length;i+=2) LEAGUE.sim(a[i],a[i+1]); LEAGUE.week(C); }
console.log('comeback 2028:', LEAGUE.race(LEAGUE.AW_N.find(a=>a.id==='cpoy'),3).map(x=>x.p.fn+' '+x.p.ln+' prev '+JSON.stringify((x.p.car.find(c=>c.y===2027)||{}).gp)).join(' | '));
console.log('career line Mahomes pyd', LEAGUE.careerLine(Object.values(U_.players).find(p=>p.ln==='Mahomes'),'N').pyd, ' 2027 table rows', LEAGUE.players({lg:'N',year:2027}).length, ' team hist 2027', LEAGUE.teams({lg:'N',year:2027}).length);
