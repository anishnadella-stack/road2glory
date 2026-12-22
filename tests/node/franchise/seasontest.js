const ctx=require('../../lib/frh.js'); const t0=Date.now();
ctx.FRFLOW.start({mode:'cu',team:'CBAMA',coach:{fn:'Test',ln:'Coach',exp:'Veteran'},role:'HCGM'});
const U=()=>ctx.FR.U;
for(let s=0;s<int(process.argv[2]||3);s++){
  const a=Date.now(); ctx.FRFLOW.simSeason(true); const b=Date.now();
  const rec=U().hist.seasons[U().hist.seasons.length-1];
  console.log('Y',U().year,'phase',U().phase,'season ms',b-a,'SB',rec.sb,'CFP',rec.cfp,'heis',ctx.FR.P(rec.awards['Heisman Trophy'])&&ctx.FR.name(ctx.FR.P(rec.awards['Heisman Trophy'])), 'MVP', ctx.FR.P(rec.awards.MVP)&&ctx.FR.name(ctx.FR.P(rec.awards.MVP)));
  const bama=ctx.FR.T('CBAMA'); console.log('  BAMA', bama.hist[bama.hist.length-1], 'rank', bama.rank);
  ctx.FRFLOW.simOffseason(); console.log('  offseason ms',Date.now()-b,'players',Object.keys(U().players).length,'draft picks',U().hist.drafts.length? U().hist.drafts[U().hist.drafts.length-1].picks.length:0, 'phase',U().phase, 'user team', U().user.team);
  const sz=JSON.stringify(U()).length; console.log('  json KB', (sz/1024).toFixed(0));
}
function int(x){return parseInt(x)}
// a drafted player keeps college stats
const d=U().hist.drafts[0]; if(d){ const pk=d.picks[0]; const p=ctx.FR.P(pk.pid); console.log('first pick',pk.n,pk.pos,pk.col,'->',ctx.FR.T(pk.t).abbr, p? p.car.map(c=>c.y+':'+c.t+':'+c.l+':'+(c.s.pyd||c.s.ryd||c.s.recyd||c.s.tkl||0)).join(' '):'gone'); }
console.log('total ms',Date.now()-t0);
const zlib=require('zlib'); const rep=(k,v)=>{ if(v===null||v===false||v===0&&k!=='y'&&k!=='w'&&k!=='l'&&k!=='hs'&&k!=='as'&&k!=='t') return undefined; if(Array.isArray(v)&&!v.length) return undefined; if(v&&typeof v==='object'&&!Array.isArray(v)&&!Object.keys(v).length) return undefined; return v;};
const j1=JSON.stringify(U()), j2=JSON.stringify(U(),rep);
console.log('raw',(j1.length/1024|0),'slim',(j2.length/1024|0),'gz raw',(zlib.gzipSync(j1).length/1024|0),'gz slim',(zlib.gzipSync(j2).length/1024|0));
const cnt={}; for(const p of Object.values(U().players)){const k=p.team==='HS'?'HS':p.team==='FA'?'FA':p.team[0]; cnt[k]=(cnt[k]||0)+1;} console.log(cnt, 'games', U().games.length, 'news', U().news.length);
const parts={players:JSON.stringify(U().players,rep).length,games:JSON.stringify(U().games,rep).length,hist:JSON.stringify(U().hist,rep).length,coaches:JSON.stringify(U().coaches,rep).length}; console.log(parts);
