const JSDIR = require('../../lib/paths').JS;   // repo-relative (works in the source and the flat layout)
// momentum tests: model properties + engine effect size vs a ratings change (seeded, same plays)
const fs=require('fs'),vm=require('vm');
function load(seedBox){ const M=Object.create(Math); M.random=()=>{ seedBox.s=(seedBox.s*1103515245+12345)%2147483648; return seedBox.s/2147483648; };
  const ctx={console,Math:M,JSON,Object,Array,Set,Map,Date};vm.createContext(ctx);
  for(const f of ['util','data','ndata','playbook','weather','penalties','special','engine','momentum']) vm.runInContext(fs.readFileSync(JSDIR+'/'+f+'.js','utf8').replace(/^const (\w+) =/gm,'var $1 ='),ctx,{filename:f}); return ctx; }
const sb={s:1}, C=load(sb), MO=C.MOMENTUM, out={}; const ok=(k,v)=>{ out[k]=v; };
// 1. builds for either team, decays
let v=0; for(const R of [{td:true,kind:'scrimmage'},{yards:25,kind:'scrimmage'},{td:true,kind:'scrimmage'}]) v=MO.update(v,R,{down:1,toGo:10},true);
const peakA=v; let n=0; while(Math.abs(v)>peakA/2){ v=MO.update(v,{yards:3,kind:'scrimmage'},{down:2,toGo:7},true)*1; n++; if(n>50)break; }
let w=0; for(const R of [{td:true,kind:'scrimmage'},{yards:25,kind:'scrimmage'},{td:true,kind:'scrimmage'}]) w=MO.update(w,R,{down:1,toGo:10},false);
ok('1_buildsA', +peakA.toFixed(3)); ok('1_buildsB_mirror', +w.toFixed(3)); ok('1_halfLifePlays', n);
// 2. bounded under any sequence
let mx=0; v=0; let s=7; const rnd=()=>{ s=(s*16807)%2147483647; return s/2147483647; };
for(let i=0;i<200000;i++){ const R={kind:'scrimmage',td:rnd()<0.05,turnover:rnd()<0.03,defTD:rnd()<0.005,sack:rnd()<0.06,yards:Math.floor(rnd()*30-5)}; v=MO.update(v,R,{down:1+Math.floor(rnd()*4),toGo:1+Math.floor(rnd()*12),late:rnd()<0.2},rnd()<0.5); mx=Math.max(mx,Math.abs(v)); }
ok('2_maxAbs_200k_events', +mx.toFixed(3));
// 3. no score input: the model's signature has no score; the late multiplier is symmetric (same for both teams)
ok('3_scoreFree', !/score/.test(MO.update.toString()+MO.delta.toString()));
// 4. effect size in the engine: same seeded plays, offense momentum +1 / 0 / -1, vs offense ratings +6 instead
const R={};for(const a of C.ATTRS)R[a]=70; const NOIN={d:()=>false,p:()=>false,r:()=>false}; const PL=C.PLAYS.filter(p=>p.type!=='kneel');
function run(tag,mom,offAdd){ const st={plays:0,yds:0,comp:0,pass:0,int:0,td:0,sack:0};
  for(let k=0;k<1500;k++){ sb.s=5000+k*7919; const play=PL[(k*13)%PL.length], los=10+((k*7)%85);
    const S=C.createPlay({kind:'scrimmage',los,hashY:[-6,0,6][k%3],play,defCall:['C3','C1','C2','C0','C4'][k%5],user:{pos:'CB',R,abil:'',num:24,w:190,stamina:1},offR:75+offAdd,defR:75,offCol:['#f00','#fff'],defCol:['#00f','#fff'],userSide:'D',userSlot:'none',firstDownX:los+10,down:1+k%4,wind:{x:0,y:0},diff:{ai:0,user:0},level:'college',mom}); S.snapAt=0.2;
    for(let i=0;i<4800&&!S.over;i++) C.stepPlay(S,1/120,NOIN); const r=S.result; if(!r||r.type==='penalty') continue; st.plays++; st.yds+=r.yards||0; if(S.thrown&&!(S.pass&&S.pass.away)){st.pass++; if(S.caught&&!r.turnover&&r.type!=='inc')st.comp++;} if(S.intBy)st.int++; if(r.td)st.td++; if(r.sack)st.sack++; }
  return {ypp:+(st.yds/st.plays).toFixed(2),comp:+(100*st.comp/st.pass).toFixed(1),ints:st.int,tds:st.td,sacks:st.sack}; }
ok('4_mom_plus1', run('p',1,0)); ok('4_mom_0', run('z',0,0)); ok('4_mom_minus1', run('m',-1,0)); ok('4_ratings_plus6_noMom', run('r',0,6));
console.log(JSON.stringify(out,null,1));
