const JSDIR = require('../../lib/paths').JS;   // repo-relative (works in the source and the flat layout)
const fs=require('fs'),vm=require('vm');
const ctx={console,Math,JSON,Object,Array,Set,Map};vm.createContext(ctx);
for(const f of ['util','data','ndata','playbook','weather','penalties','engine']) vm.runInContext(fs.readFileSync(JSDIR+'/'+f+'.js','utf8').replace(/^const (\w+) =/gm,'var $1 ='),ctx,{filename:f});
const R={};for(const a of ctx.ATTRS)R[a]=72;
const NOIN={d:()=>false,p:()=>false,r:()=>false};
const N=+process.argv[2]||120, only=process.argv[3];
const mk=(play,o={})=>ctx.createPlay(Object.assign({kind:'scrimmage',los:o.los||30,hashY:0,play,defCall:o.def||process.env.DEF||'C3',user:{pos:'CB',R,abil:'',num:24,w:190,stamina:1},offR:80,defR:80,offCol:['#f00','#fff'],defCol:['#00f','#fff'],userSide:'D',userSlot:'none',firstDownX:(o.los||30)+(o.toGo||10),wind:{x:0,y:0},diff:{ai:0,user:0},level:'nfl'},o));
console.log('1v1 plays:',ctx.MP_PLAYS.map(p=>p.id).join(' '),'| in PLAYS?',ctx.MP_PLAYS.some(m=>ctx.PLAYS.includes(m)));
for(const play of ctx.MP_PLAYS){ if(only&&play.id!==only)continue;
 const st={n:0,exch:{},full:0,tele:0,fum:0,inc:0,comp:0,td:0,yds:0,flags:{},ends:{},chain:{},err:0};
 for(let n=0;n<N;n++){ let S; try{ S=mk(play,play.id==='tush'?{los:60,toGo:1,def:'C0'}:play.id==='victory'?{los:60}:{} );}catch(e){st.err++;if(st.err<2)console.log(e.stack.split('\n').slice(0,3).join(' | '));continue;}
  S.snapAt=0.2; let prevH=null,prevPos=null,chain=[],maxSteps=120*20;
  try{ for(let i=0;i<maxSteps&&!S.over;i++){ ctx.stepPlay(S,1/120,NOIN); const b=S.ball;
    const h=b.st==='held'?b.holder:null;
    if(h&&h!==prevH&&h.team==='O'&&S.phase==='live'){ if(prevH&&prevPos&&Math.hypot(prevPos.x-b.x,prevPos.y-b.y)>2.2)st.tele++; chain.push(h.slot);}
    if(b.st!=='held')prevH=null; else prevH=h; prevPos={x:b.x,y:b.y};
  } }catch(e){st.err++; if(st.err<3)console.log(play.id,e.stack.split('\n').slice(0,4).join(' | ')); continue;}
  const R2=S.result||{}; st.n++; const ck=chain.join('>'); st.chain[ck]=(st.chain[ck]||0)+1;
  if(S.tr&&S.tr.i>=play.seq.length)st.full++; else if(S.tr&&S.tr.done&&play.seq&&play.seq[play.seq.length-1].run&&S.tr.i>=play.seq.length-1)st.full++;
  st.yds+=R2.yards||0; if(R2.td)st.td++; if(R2.type==='inc'||/INCOMPLETE/.test(R2.desc||''))st.inc++; if(S.caught&&S.caught.team==='O')st.comp++;
  if(/FUMBLE|TURNOVER|GROUND/.test((S.msgs||[]).join(' ')))st.fum++; for(const f of S.flags||[])st.flags[f.id]=(st.flags[f.id]||0)+1;
  const e=(R2.desc||'').slice(0,46); }
 const top=Object.entries(st.chain).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([k,v])=>k+':'+v).join('  ');
 console.log(play.id.padEnd(13),'n',st.n,'err',st.err,'scriptDone',st.full,'tele',st.tele,'avgYds',(st.yds/st.n).toFixed(1),'TD',st.td,'comp',st.comp,'inc',st.inc,'fum',st.fum,'flags',JSON.stringify(st.flags),'|',top);
}
