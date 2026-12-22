const JSDIR = require('../../lib/paths').JS;   // repo-relative (works in the source and the flat layout)
const fs=require('fs'),vm=require('vm');const ctx={console,Math,JSON,Object,Array,Set,Map};vm.createContext(ctx);
for(const f of ['util','data','ndata','playbook','weather','penalties','special','engine']) { try{vm.runInContext(fs.readFileSync(JSDIR+'/'+f+'.js','utf8').replace(/^const (\w+) =/gm,'var $1 ='),ctx,{filename:f});}catch(e){console.log('load',f,e.message)} }
const R={};for(const a of ctx.ATTRS)R[a]=72;const NOIN={d:()=>false,p:()=>false,r:()=>false};
for(const dir of [-1,0,1]){ const st={O:0,D:0,oob:0,illegal:0,n:0,hops:0,dist:0,err:0,firstTouchO:0};
 for(let n=0;n<150;n++){ let S; try{ S=ctx.createPlay({kind:'kickoff',los:35,hashY:0,play:ctx.PLAYS[0],defCall:'C3',user:{pos:'K',R,abil:'',num:3,w:190,stamina:1},offR:80,defR:80,offCol:['#f00','#fff'],defCol:['#00f','#fff'],userSide:'O',userSlot:'none',firstDownX:45,wind:{x:0,y:0},diff:{ai:0,user:0},level:'nfl',onside:{dir}});
  let maxX=0,illegal=false,bounces=0,pz=1;
  for(let i=0;i<120*12&&!S.over;i++){ ctx.stepPlay(S,1/120,NOIN); const b=S.ball; if(S.onside&&S.onside.kicked){maxX=Math.max(maxX,b.x); if(b.z<=0.11&&pz>0.11)bounces++; pz=b.z;}
    if(b.st==='held'&&b.holder&&b.holder.team==='O'&&S.onside&&!S.onside.far&&!S.onside.touchR&&!illegal){illegal=true;} }
  st.n++; const r=S.recovered; if(S.fumbleOOB)st.oob++; else if(r&&r.team==='O')st.O++; else if(r&&r.team==='D')st.D++;
  if(illegal)st.illegal++; st.hops+=bounces; st.dist+=maxX-35; }catch(e){st.err++; if(st.err<2)console.log(e.stack.split('\n').slice(0,4).join(' | '));}}
 console.log('dir',dir,'n',st.n,'kickRecover',st.O,'recvRecover',st.D,'OOB',st.oob,'illegalEarlyKickRecover',st.illegal,'avgBounces',(st.hops/st.n).toFixed(1),'avgMaxDist',(st.dist/st.n).toFixed(1),'err',st.err);}
