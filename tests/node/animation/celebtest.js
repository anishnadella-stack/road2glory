const JSDIR = require('../../lib/paths').JS;   // repo-relative (works in the source and the flat layout)
const fs=require('fs'),vm=require('vm');
const ctx={console,Math,JSON,Object,Array,Set,Map,performance:{now:()=>Date.now()}};vm.createContext(ctx);
for(const f of ['util','data','playbook','penalties','celebrate','engine']) vm.runInContext(fs.readFileSync(JSDIR+'/'+f+'.js','utf8').replace(/^'use strict';/,'').replace(/^const (\w+) =/gm,'var $1 ='),ctx,{filename:f});
const {ANIM,CELEB,U,PHY}=ctx; let pass=0,fail=0;
function mk(los){ const R={}; for(const k of ctx.ATTRS)R[k]=80; return ctx.createPlay({kind:'scrimmage',los:los||80,hashY:0,play:ctx.PLAYS.find(p=>p.type==='pass'),defCall:'C3',user:{pos:'WR',R,abil:'',num:1,w:195,stamina:1},offR:80,defR:80,offCol:['#f00','#fff'],defCol:['#00f','#fff'],userSide:'O',firstDownX:90,wind:{x:0,y:0},diff:{ai:0,user:0},targetBias:0,level:'nfl',noPen:true}); }
function run(name,S,kind,setup,extra,level){
  const u=S.user; setup&&setup(S,u);
  const startDown=u.down, startPose=u.pose; let violations=[], maxT=0, standBeforeCeleb=true, overlap=99, sawK=0, sawParty=false, inBounds=true;
  const ctl=CELEB.start(S,u,kind,level||'college'); let t=0, done=false;
  while(!done && t<15){ const dt=1/60; done=CELEB.step(ctl,dt); t+=dt;
    if(u.down && (u.celeb||ctl.phase==='perform'||ctl.phase==='gather')) violations.push('celebrating while down at '+t.toFixed(2));
    if(u.gu!=null && u.gu<1 && u.ast!=='getup') violations.push('getup without getup state');
    sawK=Math.max(sawK,u.celebK||0);
    if(ctl.phase==='party'){ sawParty=true; const ps=[u,...ctl.mates.map(m=>m.p)]; for(let i=0;i<ps.length;i++)for(let j=i+1;j<ps.length;j++) overlap=Math.min(overlap,Math.hypot(ps[i].x-ps[j].x,ps[i].y-ps[j].y)); for(const m of ctl.mates) if(Math.abs(m.p.y)>PHY.HALFW+0.7) inBounds=false; }
  }
  const parts=[u,...ctl.mates.map(m=>m.p)];
  const endOk=parts.every(p=>!p.down&&!p.celeb&&p.z===0&&ANIM.state(p)==='stand'&&p.gu==null);
  const refused=parts.some(p=>(p.astLog||[]).length);
  let ok=done&&!violations.length&&endOk&&!refused;
  if(kind==='pose') ok=ok&&sawK>=1;
  if(kind==='team') ok=ok&&sawParty&&overlap>0.6&&inBounds&&ctl.mates.length>=2;
  if(extra) ok=ok&&extra(ctl,u);
  ok?pass++:fail++;
  console.log(`${ok?'PASS':'FAIL'} ${name}: start ${startDown?'down/'+startPose:'standing'} · finished ${done} in ${t.toFixed(2)}s · ${ctl.log.join(' → ')}${kind==='pose'?' · pose peak '+sawK.toFixed(2):''}${kind==='team'?' · min spacing '+overlap.toFixed(2)+' yd':''}${violations.length?' · VIOL '+violations[0]:''}${!endOk?' · END STATE BAD '+parts.map(p=>ANIM.state(p)+(p.down?'D':'')+(p.celeb||'')).join(','):''}${refused?' · refused '+parts.map(p=>p.astLog).join(';'):''}`);
  return ctl;
}
const S0=mk(); const put=(u,x,y)=>{u.x=x;u.y=y;u.vx=u.vy=0;u.z=0;};
run('1 Heisman pose while standing',mk(),'pose',(S,u)=>put(u,101,0));
run('2 Heisman pose after a diving TD',mk(),'pose',(S,u)=>{put(u,100.4,2); ctx.fall(u,'stomach',9,'fall');});
run('3 Heisman pose after being tackled at the goal line',mk(),'pose',(S,u)=>{put(u,100.2,-3); u.vx=6; const d=S.P.find(p=>p.team==='D'); d.x=u.x-0.6; d.y=u.y; d.vx=8; ctx.fall(u,ANIM.poseFromHit(u,d,6),9,'tackled');},(c,u)=>u.pose==='stomach');
run('4 Heisman pose while lying on the back',mk(),'pose',(S,u)=>{put(u,103,4); ctx.fall(u,'back',9,'tackled');},(c)=>c.log[1].includes('back'));
run('5 Heisman pose while lying on the stomach',mk(),'pose',(S,u)=>{put(u,103,4); ctx.fall(u,'stomach',9,'tackled');});
run('6 Celebrate with team while standing',mk(),'team',(S,u)=>put(u,104,0));
run('7 Celebrate with team after recovering from the ground (sitting)',mk(),'team',(S,u)=>{put(u,101,3); ctx.fall(u,'sit',9,'tackled'); for(const p of S.P.filter(p=>p.team==='O').slice(0,3)) ctx.fall(p,'side',1,'fall');});
run('8 Team celebration at the sideline',mk(),'team',(S,u)=>put(u,102,PHY.HALFW-0.3),(c,u)=>c.mates.every(m=>m.slot.y<=PHY.HALFW+0.6));
run('9 Team celebration, teammates 2–60 yds away',mk(30),'team',(S,u)=>{put(u,100.5,-6); const ms=S.P.filter(p=>p.team==='O'&&p!==u); ms.forEach((p,i)=>{p.x=100-[2,8,20,35,48,60][i%6]; p.y=(i%5-2)*5;});},(c)=>c.mates.length>=2);
run('9b Team celebration, every teammate 35+ yds away',mk(30),'team',(S,u)=>{put(u,100.5,-6); const ms=S.P.filter(p=>p.team==='O'&&p!==u); ms.forEach((p,i)=>{p.x=60-i*2; p.y=(i%5-2)*6;});},(c)=>c.mates.length===3);
// 10 consecutive celebrations: same session, three plays back to back (mix of kinds, grounded and standing)
{ let ok=true; const kinds=['pose','team','dance','team','pose','ref']; for(let i=0;i<kinds.length;i++){ const S=mk(); const u=S.user; put(u,100+i%3,i-2); if(i%2) ctx.fall(u,ANIM.POSES[i%6],9,'tackled'); const before=fail; run('10.'+(i+1)+' consecutive #'+(i+1)+' ('+kinds[i]+')',S,kinds[i]); if(fail>before) ok=false; } console.log((ok?'PASS':'FAIL')+' 10 Multiple celebrations in consecutive plays'); ok?pass++:fail++; }
// lock: a standing celebration can not be issued to a grounded player
{ const S=mk(), u=S.user; ctx.fall(u,'back',9,'tackled'); const r=ANIM.set(u,'celebrate'); const ok=r===false && u.down && ANIM.state(u)==='grounded'; console.log((ok?'PASS':'FAIL')+' lock: celebrate command refused while grounded ('+u.astLog+')'); ok?pass++:fail++; }
// recovery animation differs by posture
{ const seq=ANIM.POSES.map(p=>p+': '+ANIM.REC[p].keys.map(k=>k[0]).join('>')+' ('+ANIM.REC[p].T+'s)'); const ok=new Set(ANIM.POSES.map(p=>ANIM.REC[p].keys[0][0])).size>=5; console.log((ok?'PASS':'FAIL')+' recovery chosen by posture:\n   '+seq.join('\n   ')); ok?pass++:fail++; }
// league libraries: the Heisman pose is college/HS only, and the controller refuses it in the NFL (not just hidden)
{ const ids=(l)=>CELEB.libFor(l).map(c=>c.id);
  const t=[['college library has the Heisman pose',ids('college').includes('pose')],['high school uses the college library (Heisman available)',ids('hs').includes('pose')],
    ['NFL library has no Heisman pose',!ids('nfl').includes('pose')],['NFL library: individual, signature, team and group categories',['individual','signature','team','group'].every(c=>CELEB.LIB.nfl.some(x=>x.cat===c))],
    ['college library: individual, signature and team categories',['individual','signature','team'].every(c=>CELEB.LIB.college.some(x=>x.cat===c))],
    ['NFL-only celebrations (spike, flex, group) not in college',!['spike','flex','group'].some(k=>ids('college').includes(k))]];
  for(const [n,ok] of t){ console.log((ok?'PASS':'FAIL')+' '+n); ok?pass++:fail++; }
  const S=mk(), u=S.user; put(u,102,0); const c=CELEB.start(S,u,'pose','nfl'); let k=0, saw=false; while(!CELEB.step(c,1/60)&&k++<900) if(u.celeb==='heisman') saw=true;
  const ok=c.rejected==='pose' && c.kind==='ref' && !saw; console.log((ok?'PASS':'FAIL')+' NFL controller rejects the Heisman pose ('+c.log.find(l=>l.startsWith('rejected'))+', heisman frames '+saw+')'); ok?pass++:fail++;
  const S2=mk(), u2=S2.user; put(u2,102,0); const c2=CELEB.start(S2,u2,'pose','college'); let saw2=false, k2=0; while(!CELEB.step(c2,1/60)&&k2++<900) if(u2.celeb==='heisman') saw2=true;
  const ok2=!c2.rejected && saw2; console.log((ok2?'PASS':'FAIL')+' college controller performs the Heisman pose'); ok2?pass++:fail++; }
// every celebration in both libraries completes, including from the ground (recovery happens first)
for (const lv of ['college','nfl']) for (const c of CELEB.libFor(lv)) for (const grounded of [false,true]) { const S=mk(); const u=S.user; put(u,103,1); run(lv+' '+c.id+(grounded?' (from the ground)':''),S,c.id,grounded?((S,u)=>ctx.fall(u,'stomach',9,'tackled')):null,null,lv); }
console.log(`\n${pass} passed, ${fail} failed`);
