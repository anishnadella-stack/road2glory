const ctx=require('../../lib/frh.js');
ctx.FR.newUniverse({mode:'cu'});
const U=ctx.FR.U; console.log('players',Object.keys(U.players).length,'teams',Object.keys(U.teams).length,'coaches',Object.keys(U.coaches).length);
for (const lv of ['N','C']) {
  const T=Object.values(U.teams).filter(t=>t.id[0]===lv); let pts=0,n=0,pl=0,py=0,ry=0,to=0,sk=0,ot=0,t3=0,a3=0,cmp=0,att=0;
  for(let i=0;i<300;i++){ const a=ctx.U.pick(T),b=ctx.U.pick(T.filter(x=>x!==a)); const G=ctx.FRSIM.newGame(a,b); ctx.FRSIM.run(G); ctx.FRSIM.finalize(G);
    for(const S of [G.H,G.A]){pts+=S.sc;n++;pl+=S.ts.plays;py+=S.ts.pyds;ry+=S.ts.ryds;to+=S.ts.to;sk+=S.ts.sacks;t3+=S.ts.c3;a3+=S.ts.a3;} if(G.ot)ot++; }
  console.log(lv,'ppg',(pts/n).toFixed(1),'plays',(pl/n).toFixed(0),'pass',(py/n).toFixed(0),'rush',(ry/n).toFixed(0),'TO',(to/n).toFixed(2),'sacks',(sk/n).toFixed(2),'3rd%',(t3/a3*100).toFixed(0),'OT games',ot);
}
const qbs=Object.values(U.players).filter(p=>p.pos==='QB'&&p.st.att).sort((a,b)=>b.st.att-a.st.att).slice(0,3); for(const q of qbs) console.log(q.fn,q.ln,q.team,JSON.stringify(q.st), ctx.FR.rating(q.st));
