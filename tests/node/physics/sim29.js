const JSDIR = require('../../lib/paths').JS;   // repo-relative (works in the source and the flat layout)
const fs=require('fs'),vm=require('vm');
const ctx={console,Math,JSON,Object,Array,Set,Map,performance:{now:()=>Date.now()}};vm.createContext(ctx);
for(const f of ['util','data','ndata','playbook','weather','penalties','engine']) vm.runInContext(fs.readFileSync(JSDIR+'/'+f+'.js','utf8').replace(/^const (\w+) =/gm,'var $1 ='),ctx,{filename:f});
const R={};for(const a of ctx.ATTRS)R[a]=70;
const NOIN={d:()=>false,p:()=>false,r:()=>false};
const mk=(play,o={})=>ctx.createPlay(Object.assign({kind:'scrimmage',los:30,hashY:0,play,defCall:'C3',user:{pos:'WR',R,abil:'',num:7,w:190,stamina:1},offR:78,defR:78,offCol:['#f00','#fff'],defCol:['#00f','#fff'],userSide:'O',firstDownX:40,wind:{x:0,y:0},diff:{ai:0,user:0},targetBias:0.4,level:'college'},o));
const res={};const add=(k,n=1)=>res[k]=(res[k]||0)+n;
// 1. toss plays: ball must fly (st 'lat', S.carrier null) before the back has it
const toss=ctx.PLAYS.filter(p=>p.toss);console.log('toss plays',toss.map(p=>p.id).join(','));
for(let n=0;n<200;n++){const S=mk(toss[n%toss.length],{userSide:'D',user:{pos:'LB',R,abil:'',num:50,w:230,stamina:1}});let fly=0,minD=99,inst=false,prevHold=null,maxH=0;
 for(let i=0;i<120*12&&!S.over;i++){ctx.stepPlay(S,1/120,NOIN);const b=S.ball;
  if(b.st==='lat'){fly++;if(S.carrier)inst=true;maxH=Math.max(maxH,b.z);}
  if(prevHold&&prevHold.slot==='QB'&&b.holder&&b.holder.slot==='RB'&&b.st==='held'&&!fly)inst=true; prevHold=b.st==='held'?b.holder:null;}
 add(fly>0?'toss_flew':'toss_noflight'); if(inst)add('toss_INSTANT');
 add('toss_flightFrames',fly); for(const m of S.msgs)if(/TOSS|BOBBLE|GROUND|FUMBLED EXCH|RECOVER|TURNOVER/.test(m))add('m:'+m);}
// 2. run plays: exchanges / fumbles / tackle kinds / strips
const runs=ctx.PLAYS.filter(p=>p.type==='run'&&!p.toss);
for(let n=0;n<1500;n++){const S=mk(runs[n%runs.length],{userSide:'D',user:{pos:'CB',R,abil:'',num:24,w:190,stamina:1}});
 for(let i=0;i<120*15&&!S.over;i++)ctx.stepPlay(S,1/120,NOIN);
 if(S.tk)add('tk:'+S.tk.kind); for(const m of S.msgs)if(/FUMBLE|PUNCHED|BOBBLE|SECURED|EXCHANGE|TURNOVER|RECOVERED|TRUCK|STIFF/.test(m))add('m:'+m); add('broken',S.ev.broken||0); for(const f of S.flags||[])add('flag:'+f.id); add('flagObjs',(S.flagObjs||[]).length); add('flags',(S.flags||[]).length);}
// 3. passes: PI evidence
const pass=ctx.PLAYS.filter(p=>p.type==='pass'&&!p.hail);let piEv=0,dpi=0,dpiNoEv=0,icon=0;
for(let n=0;n<1500;n++){const S=mk(pass[n%pass.length],{userSide:'D',user:{pos:'LB',R,abil:'',num:50,w:230,stamina:1},defCall:['C1','C0','C3','C2'][n%4]});
 for(let i=0;i<120*15&&!S.over;i++)ctx.stepPlay(S,1/120,NOIN);
 if(S.piC)piEv++; for(const f of S.flags||[]){add('pflag:'+f.id); if(f.id==='dpi'){dpi++;} }
 for(const p of S.P)if(p.pbu)add('pbu:'+p.pbu.kind); add('pflagObjs',(S.flagObjs||[]).length); add('pflags',(S.flags||[]).length);}
console.log(JSON.stringify(res,null,0)); console.log('pass plays with contact evidence',piEv,'/1500, dpi',dpi);
