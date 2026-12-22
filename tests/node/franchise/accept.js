const ctx=require('../../lib/frh.js'); const FR=ctx.FR, U=()=>FR.U;
ctx.FRFLOW.start({mode:'cu',team:'CBAMA',coach:{fn:'Test',ln:'Coach',exp:'Legend'},role:'HC'});
// 1-3: recruit the best 5-star QB in the class, official visit
const qb = U().recruits.map(id=>FR.P(id)).filter(p=>p.pos==='QB').sort((a,b)=>a.ri.nat-b.ri.nat)[0];
U().user.rp=500; ctx.FRREC.act(qb.id,'scout'); ctx.FRREC.act(qb.id,'offer'); ctx.FRREC.act(qb.id,'visit'); ctx.FRREC.visitResult(qb,25); ctx.FRREC.act(qb.id,'pitch',qb.ri.wants[0]);
qb.ri.i['CBAMA']=95; ctx.FRREC.commit(qb,'CBAMA');
console.log('recruit', FR.name(qb), qb.stars+'*', 'nat', qb.ri.nat, 'interest', Math.round(qb.ri.i.CBAMA));
const id=qb.id;
let seasons=0;
for (let y=0;y<5;y++){
  ctx.FRFLOW.simSeason(true);
  const p=FR.P(id); const st=p? JSON.stringify(p.st):'-';
  const rec=U().hist.seasons.at(-1); console.log('season',U().year,'team BAMA',FR.T('CBAMA').hist.at(-1).w+'-'+FR.T('CBAMA').hist.at(-1).l,'champ',rec.cfp===('CBAMA'), 'QB', p? p.team+' yr'+p.yr+' ovr'+p.ovr : 'gone', st.slice(0,120));
  // hold a meeting with him each year
  if (p && p.team==='CBAMA'){ ctx.FRPEOPLE.queue({k:'dev',pid:id}); const ev=U().inbox.at(-1); const sc=ctx.FRPEOPLE.scene(ev); ctx.FRPEOPLE.resolve(ev, sc.choices[0]); }
  // make him the starter once he's good enough
  const t=FR.T('CBAMA'); if (p && p.team==='CBAMA' && p.yr>=2){ t.dc.QB=[id].concat(FR.depth(t).QB.map(x=>x.id).filter(x=>x!==id)); }
  // stop before he is drafted to control the draft
  if (U().phase==='awards' && p && p.team==='CBAMA' && p.yr>=3){ 
    // run offseason step by step until the draft, force SEA to pick him
    while(U().phase!=='draft'){ ctx.FRFLOW.next(); ctx.FRFLOW.autoInbox(); }
    const P2=FR.P(id); if(!P2.declared){ P2.declared=U().year; U().draft.pool.unshift(id); }
    const D=U().draft; while(D.i<D.order.length && D.pool.includes(id)){ const s=D.order[D.i]; if(s.team==='NSEA' || D.i>20){ const cur=D.order[D.i]; cur.team='NSEA'; ctx.FRNFL.makePick(id); break;} const ai=ctx.FRNFL.aiPick(FR.T(s.team),D); if(ai.id===id){ const alt=D.pool.map(x=>FR.P(x)).find(x=>x.id!==id); ctx.FRNFL.makePick(alt.id);} else ctx.FRNFL.makePick(ai.id); }
    console.log('DRAFTED:', FR.name(FR.P(id)), JSON.stringify(FR.P(id).dr), 'team', FR.P(id).team);
    ctx.FRFLOW.next(); // finish draft
    // interview with Seattle
    FR.Co(U().user.coach).rep=95; const sea=FR.T('NSEA'); U().offers=[{t:'NSEA',stage:'invite'}];
    const o=U().offers[0]; ctx.FRJOBS.interviewResult(o,['balanced','culture','develop']); if(o.stage!=='offer'){o.stage='offer';o.sal=9;o.yrs=5;o.buyout=20;}
    ctx.FRJOBS.negotiate(o); ctx.FRJOBS.accept(o); console.log('ACCEPTED job:', U().user.team, 'coach team', FR.Co(U().user.coach).team, FR.Co(U().user.coach).hist.map(h=>h.y+':'+h.team+':'+h.w+'-'+h.l).join(' '));
    ctx.FRFLOW.simOffseason(); break;
  }
  ctx.FRFLOW.simOffseason();
}
const p=FR.P(id); console.log('on SEA roster?', FR.T('NSEA').ros.includes(id), 'pos', p.pos, 'ovr', p.ovr);
// meeting with him in Seattle
ctx.FRPEOPLE.queue({k:'ptime',pid:id,vs:FR.depth(FR.T('NSEA')).QB[0].id}); const ev=U().inbox.at(-1); const sc=ctx.FRPEOPLE.scene(ev); console.log('meeting:', sc.title, '|', ctx.FRPEOPLE.resolve(ev, sc.choices[3]).join(', '));
FR.T('NSEA').dc.QB=[id].concat(FR.depth(FR.T('NSEA')).QB.map(x=>x.id).filter(x=>x!==id));
ctx.FRFLOW.simSeason(true);
console.log('career log:', FR.P(id).car.map(c=>`${c.y} ${c.t} ${c.l} gp${c.gp} pyd${c.s.pyd||0} ptd${c.s.ptd||0}`).join(' | '));
console.log('current NFL season:', JSON.stringify(FR.P(id).st));
console.log('college totals:', JSON.stringify(FR.careerTotals(FR.P(id),'C')));
