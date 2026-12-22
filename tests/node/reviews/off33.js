const JSDIR = require('../../lib/paths').JS;   // repo-relative (works in the source and the flat layout)
// officiating audit: all-AI plays; how often a reviewable call happens, how often the on-field call is wrong, verdicts
const fs=require('fs'),vm=require('vm');const DIR=process.argv[3]||JSDIR;const ctx={console,Math,JSON,Object,Array,Set,Map,Date};vm.createContext(ctx);
for(const f of ['util','data','ndata','playbook','weather','penalties','special','engine','momentum','officials']) vm.runInContext(fs.readFileSync(DIR+'/'+f+'.js','utf8').replace(/^const (\w+) =/gm,'var $1 ='),ctx,{filename:f});
const N=+process.argv[2]||3000; const R={};for(const a of ctx.ATTRS)R[a]=70; const NOIN={d:()=>false,p:()=>false,r:()=>false};
const PL=ctx.PLAYS.filter(p=>p.type!=='kneel'); const out={plays:0,byLevel:{},kinds:{},wrong:0,wrongKinds:{},verdict:{},altBad:[],ex:[]};
for(let n=0;n<N;n++){ const level=['hs','college','nfl'][n%3], play=PL[(n*13)%PL.length], los=n%4===0?88+(n%9):10+((n*7)%85);
  const S=ctx.createPlay({kind:'scrimmage',los,hashY:[-6,0,6][n%3],play,defCall:['C3','C1','C2','C0','C4'][n%5],user:{pos:'CB',R,abil:'',num:24,w:190,stamina:1},offR:70+n%20,defR:70+(n*3)%20,offCol:['#f00','#fff'],defCol:['#00f','#fff'],userSide:'D',userSlot:'none',firstDownX:Math.min(100,los+10),down:1+n%4,wind:{x:0,y:0},diff:{ai:0,user:0},level}); S.snapAt=0.2;
  for(let i=0;i<4800&&!S.over;i++){ ctx.stepPlay(S,1/120,NOIN); if(S.phase==='dead'&&S.result&&!S._officiated) ctx.OFFICIALS.call(S,level); }
  out.plays++; const rv=S.review; if(!rv) continue;
  out.byLevel[level]=(out.byLevel[level]||0)+1; out.kinds[rv.kind]=(out.kinds[rv.kind]||0)+1;
  const v=ctx.OFFICIALS.verdict(rv); out.verdict[v]=(out.verdict[v]||0)+1;
  if(rv.field!==rv.truth){ out.wrong++; out.wrongKinds[rv.kind]=(out.wrongKinds[rv.kind]||0)+1; const a=rv.truthR,b=rv.fieldR; if(out.ex.length<10) out.ex.push(level+' '+rv.kind+' m='+rv.m.toFixed(3)+' σ='+rv.sigma.toFixed(2)+' occl='+rv.occl+' truth="'+a.desc+'" field="'+b.desc+'" yds '+a.yards+'/'+b.yards+' verdict '+v);
    if(!b||b.desc==null||(rv.kind==='goal'&&!!b.td===!!a.td)) out.altBad.push(rv.kind+' '+(b&&b.desc)); }
}
console.log(JSON.stringify(out,null,1));
