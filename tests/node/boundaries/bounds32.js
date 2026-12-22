const JSDIR = require('../../lib/paths').JS;   // repo-relative (works in the source and the flat layout)
// boundary audit: N all-AI scrimmage plays; where catches happen, who leaves the field and why
const fs=require('fs'),vm=require('vm');const DIR=process.argv[3]||JSDIR;const ctx={console,Math,JSON,Object,Array,Set,Map,Date};vm.createContext(ctx);
for(const f of ['util','data','ndata','playbook','weather','penalties','special','engine']) vm.runInContext(fs.readFileSync(DIR+'/'+f+'.js','utf8').replace(/^const (\w+) =/gm,'var $1 ='),ctx,{filename:f});
const N=+process.argv[2]||1200; const R={};for(const a of ctx.ATTRS)R[a]=70; const H=ctx.PHY.HALFW;
const NOIN={d:()=>false,p:()=>false,r:()=>false};
const out={plays:0,catches:0,catchOOBside:0,catchBeyondEnd:0,catchOOBex:[],compOOBside:0,tdBeyond:0,res:{},
  leftField:{},leftFieldEx:{},carrierOOB:0,carrierOOBopen:0,carrierOOBforced:0,carrierStepOut:0,maxOver:{}};
const grp=(p)=>p.team==='O'?(p.role==='OL'?'OL':['X','Z','SL','WR','TE','RB','FB','QB'].includes(p.slot)?(p.slot==='RB'||p.slot==='FB'?'RB':p.slot==='QB'?'QB':p.slot==='TE'?'TE':'WR'):p.slot):(['CB1','CB2','CB3','NB','CB'].some(s=>p.slot.startsWith(s.slice(0,2)))&&p.slot.startsWith('CB')?'CB':p.slot.startsWith('S')||p.slot==='FS'||p.slot==='SS'?'S':p.slot.startsWith('LB')||/LB$/.test(p.slot)?'LB':'DL');
const PL=ctx.PLAYS.filter(p=>p.type!=='kneel'); let seed=1;
for(let n=0;n<N;n++){ const play=PL[(n*13)%PL.length], los=10+((n*7)%85);
  const S=ctx.createPlay({kind:'scrimmage',los,hashY:[-6,0,6][n%3],play,defCall:['C3','C1','C2','C0','C4','C2M'][n%6],user:{pos:'CB',R,abil:'',num:24,w:190,stamina:1},offR:70+n%20,defR:70+(n*3)%20,offCol:['#f00','#fff'],defCol:['#00f','#fff'],userSide:'D',userSlot:'none',firstDownX:los+10,down:1+n%4,wind:{x:0,y:0},diff:{ai:0,user:0},level:['hs','college','nfl'][n%3]}); S.snapAt=0.2;
  const left=new Set(); let caughtSeen=false;
  for(let i=0;i<120*40&&!S.over;i++){ ctx.stepPlay(S,1/120,NOIN);
    if(S.caught&&!caughtSeen){ caughtSeen=true; const c=S.caught; out.catches++; if(Math.abs(c.y)>H){out.catchOOBside++; if(out.catchOOBex.length<6) out.catchOOBex.push(play.id+' y='+c.y.toFixed(2)+' x='+c.x.toFixed(1));} if(c.x>110) out.catchBeyondEnd++; S._cOOB=Math.abs(c.y)>H||c.x>110; }
    if(S.phase!=='live') continue;
    for(const p of S.P){ if(p===S.carrier||p.down) continue; const over=Math.max(Math.abs(p.y)-H, p.x-110, -10-p.x); if(over>0.3&&!left.has(p)){ left.add(p); const g=grp(p)+(S.thrown?'/afterThrow':S.carrier&&S.carrier.slot!=='QB'?'/afterHandoff':'/beforeThrow'); out.leftField[g]=(out.leftField[g]||0)+1; (out.leftFieldEx[g]=out.leftFieldEx[g]||[]).length<3&&out.leftFieldEx[g].push(play.id+' '+p.slot+' '+(p.route&&p.route.name||p.assign&&p.assign.type||'')); }
      if(over>0) { const g=grp(p); out.maxOver[g]=Math.max(out.maxOver[g]||0,+over.toFixed(1)); } }
  }
  out.plays++; const r=S.result; if(!r) continue; out.res[r.type]=(out.res[r.type]||0)+1;
  if(S._cOOB&&!r.turnover&&r.type!=='inc'){ out.compOOBside++; if(r.td) out.tdBeyond++; }
  if(r.type==='oob'&&S.carrier){ out.carrierOOB++; const d=Math.min(...S.P.filter(o=>o.team!==S.carrier.team&&!o.down).map(o=>Math.hypot(o.x-S.carrier.x,o.y-S.carrier.y))); if(S.carrier.stepOut) out.carrierStepOut++; else if(d>4) out.carrierOOBopen++; }   // v37: a chosen step-out (only ever decided with a tackler inside 2.6 yd) is pressure, even if he has drifted clear by the whistle
}
console.log(JSON.stringify(out,null,1));
