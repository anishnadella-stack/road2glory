const fs=require('fs'),vm=require('vm');
const ctx={console,Math,JSON,Object,Array,Set,performance:{now:()=>Date.now()}};vm.createContext(ctx);
for(const f of ['util','data','engine']) vm.runInContext(fs.readFileSync(require('./paths').JS+'/'+f+'.js','utf8').replace(/^'use strict';/,'').replace(/^const (\w+) =/gm,'var $1 ='),ctx,{filename:f});
const NOIN={d:()=>false,p:()=>false,r:()=>false};
function userR(pos){const R={};for(const k of ctx.ATTRS)R[k]=60;for(const k of ctx.POSITIONS[pos].key)R[k]=75;return R;}
const out={};
for(const pos of ['QB','HB','WR','DE','LB','CB']){
  const res={};let n=0,yds=0,bad=0,times=[];
  for(let i=0;i<120;i++){
    const play=ctx.PLAYS[i%ctx.PLAYS.length];
    const S=ctx.createPlay({kind:'scrimmage',los:30,hashY:0,play,defCall:['C1','C2','C3','C0'][i%4],user:{pos,R:userR(pos),abil:'',num:7,w:200,stamina:1},offR:78,defR:76,offCol:['#f00','#fff'],defCol:['#00f','#fff'],userSide:['DE','LB','CB'].includes(pos)?'D':'O',firstDownX:40,wind:{x:0,y:0},diff:{ai:0,user:0},targetBias:0.4});
    let steps=0;
    // QB user: auto snap + auto throw via AI hack: emulate pressing space
    let spaceDone=false;
    const inp={d:()=>false,p:(c)=>{if(c==='Space'&&!spaceDone&&pos==='QB'){spaceDone=true;return true;}return false;},r:()=>false};
    while(!S.over&&steps<120*40){
      // for QB user on pass plays, throw to first open after 2s
      if(pos==='QB'&&S.phase==='live'&&!S.thrown&&S.ball.holder&&S.ball.holder.slot==='QB'&&play.type==='pass'&&S.t-S.snapT>1.8){const tgt=S.P.find(p=>p.slot==='X');ctx.throwPass(S,S.ball.holder,tgt,0.6,[0,0]);}
      ctx.stepPlay(S,1/120,inp);steps++;
      for(const p of S.P) if(!isFinite(p.x)||!isFinite(p.y)){bad++;break;}
    }
    const R=S.result; if(!R){res.noresult=(res.noresult||0)+1;continue;}
    res[R.type]=(res[R.type]||0)+1; n++; yds+=R.yards; times.push(S.t.toFixed(1));
    if(!isFinite(S.ball.x)) bad++;
  }
  out[pos]={res,avgYds:(yds/n).toFixed(1),bad};
}
console.log(JSON.stringify(out,null,1));
// kicks
for(const kind of ['fg','pat','kickoff']){
  const r={};
  for(let i=0;i<40;i++){
    const S=ctx.createPlay({kind,los:kind==='fg'?75:kind==='pat'?97:40,hashY:0,play:null,user:{pos:'K',R:Object.assign(userR('K'),{KPW:80,KAC:80}),abil:'',num:3,w:180,stamina:1},offR:78,defR:76,offCol:['#f00','#fff'],defCol:['#00f','#fff'],userSide:'O',wind:{x:1,y:1},diff:{ai:0,user:0}});
    let presses=0,t=0;
    const inp={d:()=>false,p:(c)=>{if(c==='Space'){ if((presses===0&&t>0.3)||(presses===1&&S.kick.power>0.85&&S.kick.stage===1)||(presses===2&&Math.abs(S.kick.acc)<0.1&&S.kick.stage===2)){presses++;return true;} }return false;},r:()=>false};
    let steps=0; while(!S.over&&steps<120*30){ctx.stepPlay(S,1/120,inp);t+=1/120;steps++;}
    const R=S.result; const key=R?(R.desc.split(' ').slice(0,3).join(' ')):'none'; r[key]=(r[key]||0)+1;
  }
  console.log(kind,JSON.stringify(r));
}
