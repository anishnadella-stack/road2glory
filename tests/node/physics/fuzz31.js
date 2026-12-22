const JSDIR = require('../../lib/paths').JS;   // repo-relative (works in the source and the flat layout)
// invariant fuzz: thousands of plays of every kind; reports NaNs, ball/holder inconsistencies, teleports, stuck plays, exceptions
const fs=require('fs'),vm=require('vm');const ctx={console,Math,JSON,Object,Array,Set,Map,Date};vm.createContext(ctx);
for(const f of ['util','data','ndata','playbook','weather','penalties','special','engine']) vm.runInContext(fs.readFileSync(JSDIR+'/'+f+'.js','utf8').replace(/^const (\w+) =/gm,'var $1 ='),ctx,{filename:f});
const N=+process.argv[2]||1500; const R={};for(const a of ctx.ATTRS)R[a]=70;
const NOIN={d:()=>false,p:()=>false,r:()=>false};
const bad={}; const add=(k,ex)=>{ bad[k]=bad[k]||{n:0,ex:[]}; bad[k].n++; if(bad[k].ex.length<3) bad[k].ex.push(ex); };
const kinds=['scrimmage','scrimmage','scrimmage','scrimmage','kickoff','punt','fg','pat'];
const all=ctx.PLAYS.concat(ctx.MP_PLAYS||[]); let steps=0, t0=Date.now(), maxT=0;
for(let n=0;n<N;n++){ const kind=kinds[n%kinds.length], play=all[(n*13)%all.length];
  const los = kind==='kickoff'?35: kind==='pat'?97 : 10+((n*7)%85);
  let S; try{ S=ctx.createPlay({kind,los,hashY:[-6,0,6][n%3],play,defCall:['C3','C1','C2','C0','C4'][n%5],user:{pos:'CB',R,abil:'',num:24,w:190,stamina:1},offR:70+n%20,defR:70+(n*3)%20,offCol:['#f00','#fff'],defCol:['#00f','#fff'],userSide:'D',userSlot:'none',firstDownX:los+10,down:1+n%4,wind:{x:(n%5)-2,y:0},diff:{ai:0,user:0},level:['hs','college','nfl'][n%3],weather:n%7===0?ctx.WEATHER.mods(ctx.WEATHER.pick(['hs','college'][n%2],12,'OSU')):undefined}); S.snapAt=0.2; }
  catch(e){ add('createPlay throws',kind+' '+play.id+' '+e.message); continue; }
  let lastHolder=null, lastBall=null, i=0;
  try{ for(;i<120*40&&!S.over;i++){ ctx.stepPlay(S,1/120,NOIN); steps++; const b=S.ball;
    for(const p of S.P){ if(!isFinite(p.x)||!isFinite(p.y)||!isFinite(p.vx)) { add('NaN player',kind+' '+play.id+' '+p.slot); i=1e9; break; } if(Math.abs(p.y)>40||p.x<-30||p.x>140){ add('player far off field',kind+' '+play.id+' '+p.slot+' '+p.x.toFixed(0)+','+p.y.toFixed(0)); i=1e9; break; } }
    if(!isFinite(b.x)||!isFinite(b.y)||!isFinite(b.z)) { add('NaN ball',kind+' '+play.id+' '+b.st); break; }
    if(b.st==='held'&&!b.holder&&S.phase==='live') add('held ball without holder',kind+' '+play.id);
    if(b.st==='held'&&b.holder&&S.phase==='live'&&Math.hypot(b.x-b.holder.x,b.y-b.holder.y)>2.5) add('held ball far from holder',kind+' '+play.id+' '+Math.hypot(b.x-b.holder.x,b.y-b.holder.y).toFixed(1));
    if(S.carrier && b.st==='held' && b.holder!==S.carrier && S.phase==='live') add('carrier != holder',kind+' '+play.id+' '+(S.carrier.slot)+'/'+(b.holder&&b.holder.slot));
    if(lastBall&&S.phase==='live'&&Math.hypot(b.x-lastBall.x,b.y-lastBall.y)>2.2) add('ball teleport (>2.2yd in 1/120s)',kind+' '+play.id+' '+lastBall.st+'->'+b.st+' '+Math.hypot(b.x-lastBall.x,b.y-lastBall.y).toFixed(1));
    lastBall={x:b.x,y:b.y,st:b.st};
  } }catch(e){ add('stepPlay throws',kind+' '+play.id+' '+e.message+' @'+(e.stack.split('\n')[1]||'').trim()); continue; }
  maxT=Math.max(maxT,S.t);
  if(!S.over) add('play never ended (40s)',kind+' '+play.id+' phase '+S.phase+' t '+S.t.toFixed(1));
  else if(!S.result) add('over without result',kind+' '+play.id);
  else { const r=S.result; if(!isFinite(r.yards)&&r.yards!=null) add('NaN yards',kind+' '+play.id); if(r.desc&&/undefined|NaN/.test(r.desc)) add('bad result text',kind+' '+play.id+' '+r.desc); }
}
console.log(JSON.stringify({plays:N,steps,ms:Date.now()-t0,usPerStep:+(1000*(Date.now()-t0)/steps).toFixed(1),maxPlayT:+maxT.toFixed(1),bad},null,1));
