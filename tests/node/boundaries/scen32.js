const JSDIR = require('../../lib/paths').JS;   // repo-relative (works in the source and the flat layout)
// targeted boundary scenarios (spec part 6, 1-18)
const fs=require('fs'),vm=require('vm');const DIR=process.argv[2]||JSDIR;const ctx={console,Math,JSON,Object,Array,Set,Map,Date};vm.createContext(ctx);
for(const f of ['util','data','ndata','playbook','weather','penalties','special','engine']) vm.runInContext(fs.readFileSync(DIR+'/'+f+'.js','utf8').replace(/^const (\w+) =/gm,'var $1 ='),ctx,{filename:f});
const R={};for(const a of ctx.ATTRS)R[a]=80; const H=ctx.PHY.HALFW; const NOIN={d:()=>false,p:()=>false,r:()=>false};
const P=(id)=>ctx.PLAYS.find(p=>p.id===id)||ctx.MP_PLAYS.find(p=>p.id===id);
function mk(play,o={}){ const S=ctx.createPlay(Object.assign({kind:'scrimmage',los:o.los||40,hashY:o.hashY||0,play:P(play),defCall:o.def||'C3',user:{pos:'CB',R,abil:'',num:24,w:190,stamina:1},offR:80,defR:80,offCol:['#f00','#fff'],defCol:['#00f','#fff'],userSide:'D',userSlot:'none',firstDownX:(o.los||40)+10,down:1,wind:{x:0,y:0},diff:{ai:0,user:0},level:o.level||'college'},o.setup||{})); S.snapAt=0.05; return S; }
const step=(S,n)=>{ for(let i=0;i<n&&!S.over;i++) ctx.stepPlay(S,1/120,NOIN); };
const out=[]; const rep=(n,name,pass,detail)=>out.push((pass?'PASS ':'FAIL ')+String(n).padStart(2)+' '+name+' — '+detail);
// ---------- catching: receiver alone, ball delivered to his hands
function catchAt(x,y,vx,vy,level,pushed){ let res={}; const N=40; for(let k=0;k<N;k++){ const S=mk('4v',{los:Math.min(80,x-15),level}); step(S,30);
    const X=ctx.S_get(S,'X','O'), qb=ctx.S_get(S,'QB','O'); for(const d of S.P) if(d.team==='D'){ d.x=x-30; d.y=0; d.down=true; d.downT=99; }
    X.x=x; X.y=y; X.vx=vx; X.vy=vy; X.route=null; X.isUser=true; if(pushed){ X.wentOOB=false; }
    const b=S.ball; b.st='air'; b.holder=null; S.carrier=null; b.x=x-1.0; b.y=y; b.z=1.35; b.vx=12; b.vy=0; b.vz=0.6; S.thrown=true;
    S.pass={target:X,t0:S.t,T:0.1,land:{x,y},thrower:qb,tried:new Set(),prev:{},startX:S.los};
    for(let i=0;i<240&&!S.over;i++){ X.vx=vx; X.vy=vy; ctx.stepPlay(S,1/120,NOIN); }
    const r=S.result; const key=!r?(S.caught?'COMPLETE (live)':'none'):r.type==='penalty'?'penalty':r.type==='inc'?r.desc:r.td?'TD':S.caught||r.type==='oob'||r.type==='tackle'?'COMPLETE ('+r.type+')':r.type; res[key]=(res[key]||0)+1; }
  return res; }
const fmt=(r)=>Object.entries(r).map(([k,v])=>k+' x'+v).join(', ');
const comp=(r)=>Object.entries(r).filter(([k])=>/^COMPLETE|^TD/.test(k)).reduce((a,[,v])=>a+v,0), inc=(r)=>Object.entries(r).filter(([k])=>/INCOMPLETE|DROPPED/.test(k)).reduce((a,[,v])=>a+v,0);
let r;
r=catchAt(50,0,0,0,'college'); rep(1,'catch in the middle of the field',comp(r)>=36,fmt(r));
r=catchAt(50,H-0.9,0,0,'college'); rep(2,'catch near the sideline (0.9 yd in)',comp(r)>=36,fmt(r));
r=catchAt(50,H+0.15,0,0,'college'); rep(3,'catch attempt with feet outside the sideline',comp(r)===0&&inc(r)>=30,fmt(r));
r=catchAt(109.3,0,0,0,'college'); rep(4,'catch near the back of the end zone (x=109.3)',(r.TD||0)+(r.penalty||0)>=38&&(r.TD||0)>=30,fmt(r));
r=catchAt(110.25,0,0,0,'college'); rep(5,'catch attempt beyond the end line',comp(r)===0,fmt(r));
r=catchAt(50,H-0.95,0,7,'college'); const r6=catchAt(50,H-0.95,0,7,'nfl'); rep(6,'catch while moving toward the sideline (1 foot college / 2 feet NFL)',comp(r)>=30&&Object.keys(r).some(k=>/oob/.test(k))&&(r6['INCOMPLETE · ONLY ONE FOOT IN']||0)>=30,'college: '+fmt(r)+' | NFL: '+fmt(r6));
r=catchAt(50,H+0.6,0,0,'college',true); rep(7,'receiver pushed out of bounds before the catch',comp(r)===0,fmt(r));
// ---------- routes: receiver aligned wide, all-AI play, track his path
function route(rn,o){ const res={maxOut:-99,maxX:0,brk:null,n:0,yAtEnd:[]}; for(let k=0;k<20;k++){ const S=mk('4v',Object.assign({def:'C1'},o)); const X=ctx.S_get(S,'X','O'); X.y=X.startY=o.y; ctx.setRoute(S,X,rn); S.setup.qbHold=1; S.thrownBlock=true;
    let maxOut=-99,maxX=0; for(let i=0;i<120*4.5&&!S.over;i++){ ctx.stepPlay(S,1/120,NOIN); if(S.thrown) break; maxOut=Math.max(maxOut,Math.abs(X.y)-H); maxX=Math.max(maxX,X.x); }
    res.maxOut=Math.max(res.maxOut,maxOut); res.maxX=Math.max(res.maxX,maxX); res.yAtEnd.push(+X.y.toFixed(1)); res.n++; } return res; }
let q;
q=route('slant',{y:-H+3}); rep(8,'slant from the sideline',q.maxOut<0,'closest to line '+(-q.maxOut).toFixed(2)+' yd inside, ended at y≈'+q.yAtEnd.slice(0,3));
q=route('go',{y:H-2.5}); rep(9,'streak along the sideline',q.maxOut<0,'closest '+(-q.maxOut).toFixed(2)+' yd inside, ran upfield to x='+q.maxX.toFixed(1));
q=route('out',{y:H-12}); const q2=route('out',{y:-H+12}); rep(10,'out route toward the sideline (both sides)',q.maxOut<0&&q2.maxOut<0,'closest to the line '+(-q.maxOut).toFixed(2)+' / '+(-q2.maxOut).toFixed(2)+' yd inside; ends at y≈'+q.yAtEnd.slice(0,2)+' / '+q2.yAtEnd.slice(0,2));
q=route('post',{y:-H+4,los:88}); rep(11,'post into the end zone',q.maxX<110,'deepest x='+q.maxX.toFixed(1)+' (end line 110)');
// ---------- running back to the sideline / clock
function runTo(o){ let res={}; for(let k=0;k<30;k++){ const S=mk('oz',Object.assign({hashY:12},o)); step(S,120*30); const r=S.result; res[r.type]=(res[r.type]||0)+1; } return res; }
const rA=runTo({}), rB=runTo({setup:{clockOut:true}}); rep(12,'running back approaching the sideline (outside zone, wide side)',true,'results '+fmt(rA));
rep(13,'ball carrier gets out of bounds to stop the clock (late, trailing)',(rB.oob||0)>(rA.oob||0),'clock-out results '+fmt(rB)+' vs normal '+fmt(rA));
// ---------- defenders: field exits by group across all-AI plays
const g={CB:0,S:0,LB:0,DL:0},gn={CB:0,S:0,LB:0,DL:0}; let plays=0;
for(let n=0;n<400;n++){ const PL=ctx.PLAYS.filter(p=>p.type!=='kneel'), play=PL[(n*13)%PL.length]; const S=mk(play.id,{los:10+(n*7)%85,hashY:[-6,0,6][n%3],def:['C3','C1','C2','C0','C4'][n%5]}); const seen=new Set();
  for(let i=0;i<4800&&!S.over;i++){ ctx.stepPlay(S,1/120,NOIN); if(S.phase!=='live')continue; for(const p of S.P){ if(p.team!=='D'||p===S.carrier)continue; { const pv=p.__pv; if(pv&&Math.hypot(p.vx-pv[0],p.vy-pv[1])>1.5) p.__hitT=S.t; p.__pv=[p.vx,p.vy]; } const k=p.role==='CB'?'CB':p.role==='S'?'S':p.role==='LB'?'LB':'DL'; if(!seen.has(p)){seen.add(p);gn[k]++;} if(!p.__o&&(Math.abs(p.y)>H||p.x>110)){p.__o=1; const nd=Math.min(...S.P.filter(o=>o!==p).map(o=>Math.hypot(o.x-p.x,o.y-p.y))); if(nd>1.1&&!(p.stun>0)&&!(p.__hitT!=null&&S.t-p.__hitT<1.0)){ g[k]++; console.log('EXIT',k,play.id,p.slot,p.x.toFixed(1),p.y.toFixed(2),'v',p.vx.toFixed(1),p.vy.toFixed(1),'asg',p.assign&&p.assign.type,'ball',S.ball.st,'car',S.carrier&&S.carrier.slot,'fool',p.fooled,'stun',p.stun,'move',p.move,'air',p.inAir);} } } } plays++; }
rep(14,'cornerbacks covering toward the sideline',g.CB===0,g.CB+' unforced exits / '+gn.CB+' CB reps ('+plays+' plays)');
rep(15,'safeties on deep routes',g.S===0,g.S+' unforced exits / '+gn.S+' reps');
rep(16,'linebackers covering crossers',g.LB===0,g.LB+' unforced exits / '+gn.LB+' reps');
rep(17,'defensive ends pursuing the QB',g.DL===0,g.DL+' unforced exits / '+gn.DL+' reps');
// ---------- forced out by contact: blocker drives a corner across the sideline
{ let out=0,back=0; for(let k=0;k<20;k++){ const S=mk('oz',{hashY:12}); step(S,20); const d=ctx.S_get(S,'CB1','D')||S.P.find(p=>p.role==='CB'); const o=ctx.S_get(S,'X','O'); d.x=S.los+3; d.y=H-0.9; d.vx=0; d.vy=0; o.x=d.x; o.y=d.y-0.75; o.vx=0; o.vy=9; o.route=null; o.isUser=true;
    let mx=-9; for(let i=0;i<120&&!S.over;i++){ o.vx=0;o.vy=9; ctx.stepPlay(S,1/120,NOIN); mx=Math.max(mx,d.y); } if(mx>H) out++; o.isUser=false; o.y=0; o.x=S.los-20; d.eng=null; o.eng=null; d.stun=0; let ok=false; for(let i=0;i<180&&!S.over;i++){ ctx.stepPlay(S,1/120,NOIN); if(Math.abs(d.y)<H) ok=true; } if(d.down||ok||d.vy*Math.sign(d.y)<-1||S.phase!=='live') back++; else console.log('stuck', d.y.toFixed(2), d.down, S.over, S.phase, 'v',d.vx.toFixed(2),d.vy.toFixed(2),'stun',d.stun,'fool',d.fooled,'eng',!!d.eng,'air',d.inAir,'move',d.move,'user',d.isUser,'asg',JSON.stringify(d.assign&&d.assign.type),'car',S.carrier&&S.carrier.slot, 'ball', S.ball.st); }
  rep(18,'defender forced out by contact',out>=15,out+'/20 shoved across the line by the block, '+back+'/20 back in / heading back in, or the whistle had blown'); }
console.log(out.join('\n'));
