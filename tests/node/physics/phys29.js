const JSDIR = require('../../lib/paths').JS;   // repo-relative (works in the source and the flat layout)
// controlled contact tests: size/strength-dependent stiff arm, a QB stiff-arming three DL, repeated stiff arms
const fs=require('fs'),vm=require('vm');
const ctx={console,Math,JSON,Object,Array,Set,Map};vm.createContext(ctx);
for(const f of ['util','data','ndata','playbook','weather','penalties','engine']) vm.runInContext(fs.readFileSync(JSDIR+'/'+f+'.js','utf8').replace(/^const (\w+) =/gm,'var $1 ='),ctx,{filename:f});
const R=(v,o={})=>{const r={};for(const a of ctx.ATTRS)r[a]=v;return Object.assign(r,o);};
function trial(cw,cR,defs,move,N=3000,prior=0){let broke=0;
 for(let n=0;n<N;n++){const S={P:[],t:5,los:30,kind:'scrimmage',setup:{level:'college'},ev:{broken:0},msgs:[],ball:{st:'held'},phase:'live',sfx:[]};
  const c={team:'O',slot:'RB',x:40,y:0,vx:7,vy:0,mass:cw/200,rad:0.35,R:cR,move,moveT:0.3,stamina:1,load:prior,stiffN:prior};S.P.push(c);S.carrier=c;S.ball.holder=c;
  defs.forEach((d,i)=>S.P.push({team:'D',slot:'D'+i,x:40.6+i*0.1,y:(i-1)*0.25*(defs.length>1),vx:-4,vy:0,mass:d.w/200,rad:0.36,R:d.R,tackleCD:0,stun:0}));
  ctx.endPlay=()=>{S.over=true};
  vm.runInContext('',ctx); ctx.__S=S; vm.runInContext('tackles(__S,1/120)',ctx); for(let k=0;k<300&&S.wrap&&!S.over;k++){ S.t+=1/120; vm.runInContext('tackles(__S,1/120)',ctx); } if(!S.tk&&!S.over)broke++;}   // v34: a pile resolves before we count
 return (broke/N*100).toFixed(1)+'%';}
const rb=R(80,{STR:88,SFA:90,BTK:85,TRK:88}), qb=R(70,{STR:55,SFA:50,BTK:50,TRK:40}), dl=R(78,{STR:90,TAK:78}), cb=R(75,{STR:55,TAK:70});
console.log('230-lb power back stiff-arms a 185-lb CB:   ', trial(230,rb,[{w:185,R:cb}],'stiff'));
console.log('230-lb power back stiff-arms a 300-lb DL:   ', trial(230,rb,[{w:300,R:dl}],'stiff'));
console.log('210-lb QB stiff-arms a 300-lb DL:           ', trial(210,qb,[{w:300,R:dl}],'stiff'));
console.log('210-lb QB stiff-arms three 300-lb DL:       ', trial(210,qb,[{w:300,R:dl},{w:300,R:dl},{w:300,R:dl}],'stiff'));
console.log('power back, 3rd stiff arm this play vs CB:  ', trial(230,rb,[{w:185,R:cb}],'stiff',3000,2));
console.log('power back trucks CB / trucks DL:           ', trial(230,rb,[{w:185,R:cb}],'truck'), trial(230,rb,[{w:300,R:dl}],'truck'));
console.log('power back no move vs CB:                   ', trial(230,rb,[{w:185,R:cb}],null));
