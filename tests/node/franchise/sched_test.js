const JSDIR = require('../../lib/paths').JS;   // repo-relative (works in the source and the flat layout)
const U={rand:(a=0,b=1)=>a+Math.random()*(b-a),randi:(a,b)=>Math.floor(a+Math.random()*(b-a+1)),pick:a=>a[Math.floor(Math.random()*a.length)],chance:p=>Math.random()<p,clamp:(v,a,b)=>v<a?a:v>b?b:v};
const fs=require('fs');eval(fs.readFileSync(JSDIR+'/ndata.js','utf8').replace(/^const /gm,'global.').replace("U.ordN","global.U_ordN"));
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function games(year, place){
  const D=['East','North','South','West'];
  const div=(c,d)=>NFL_TEAMS.filter(t=>t.conf===c&&t.div===D[d]).map(t=>t.abbr).sort((a,b)=>place[a]-place[b]);
  const G=[];const add=(h,a)=>G.push({h,a});
  for(const c of ['AFC','NFC'])for(let d=0;d<4;d++){const T=div(c,d);for(let i=0;i<4;i++)for(let j=i+1;j<4;j++){add(T[i],T[j]);add(T[j],T[i]);}}
  const intra=[[[0,1],[2,3]],[[0,2],[1,3]],[[0,3],[1,2]]][year%3];
  for(const c of ['AFC','NFC'])for(const [a,b] of intra){const A=div(c,a),B=div(c,b);for(let i=0;i<4;i++)for(let j=0;j<4;j++)((i+j+year)%2?add(A[i],B[j]):add(B[j],A[i]));
  }
  for(let d=0;d<4;d++){const A=div('AFC',d),B=div('NFC',(d+year)%4);for(let i=0;i<4;i++)for(let j=0;j<4;j++)((i+j+year+1)%2?add(A[i],B[j]):add(B[j],A[i]));}
  for(const c of ['AFC','NFC']){const paired=new Set(intra.map(p=>p.join()));for(let a=0;a<4;a++)for(let b=a+1;b<4;b++){if(paired.has(a+','+b))continue;const A=div(c,a),B=div(c,b);for(let p=0;p<4;p++)((p+year+a)%2?add(A[p],B[p]):add(B[p],A[p]));}}
  for(let d=0;d<4;d++){const A=div('AFC',d),B=div('NFC',(d+year+2)%4);for(let p=0;p<4;p++)(year%2?add(B[p],A[p]):add(A[p],B[p]));}
  return G;
}
function weeks(G){
  const teams=NFL_TEAMS.map(t=>t.abbr);
  for(let att=0;att<400;att++){
    const byeN=[2,2,4,4,4,4,4,4,2,2]; const byes={}; const order=shuffle(teams.slice()); let k=0;
    for(let w=0;w<10;w++)for(let i=0;i<byeN[w];i++)byes[order[k++]]=w+4;
    let rem=G.slice(); const W=[]; let ok=true;
    for(let w=0;w<18&&ok;w++){
      const play=teams.filter(t=>byes[t]!==w); let found=null;
      for(let tr=0;tr<400&&!found;tr++){
        const used=new Set(), sel=[]; const pool=shuffle(rem.filter(g=>byes[g.h]!==w&&byes[g.a]!==w));
        // most constrained first
        const left=new Set(play); let fail=false;
        while(left.size){
          let best=null,bc=1e9; for(const t of left){const c=pool.filter(g=>(g.h===t||g.a===t)&&left.has(g.h)&&left.has(g.a)).length; if(c<bc){bc=c;best=t;}}
          if(!bc){fail=true;break;}
          const opts=pool.filter(g=>(g.h===best||g.a===best)&&left.has(g.h)&&left.has(g.a)); const g=opts[Math.floor(Math.random()*opts.length)];
          sel.push(g); left.delete(g.h); left.delete(g.a);
        }
        if(!fail)found=sel;
      }
      if(!found){ok=false;break;}
      W.push(found); rem=rem.filter(g=>!found.includes(g));
    }
    if(ok&&!rem.length) return {W,att};
  }
  return null;
}
const place={};NFL_TEAMS.forEach(t=>place[t.abbr]=Math.random());
let tot=0;for(let y=2030;y<2036;y++){const G=games(y,place);const cnt={};G.forEach(g=>{cnt[g.h]=(cnt[g.h]||0)+1;cnt[g.a]=(cnt[g.a]||0)+1;});const bad=Object.values(cnt).filter(v=>v!==17).length;const pairs=new Set(G.map(g=>[g.h,g.a].sort().join())).size;
const t0=Date.now();const r=weeks(G);tot+=Date.now()-t0;console.log(y,'games',G.length,'bad',bad,'uniquePairs',pairs,'weeks',r?r.W.length+' att '+r.att:'FAIL',Date.now()-t0,'ms');}
