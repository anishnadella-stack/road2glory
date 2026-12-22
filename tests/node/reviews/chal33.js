const JSDIR = require('../../lib/paths').JS;   // repo-relative (works in the source and the flat layout)
// challenge / review rules: verdicts from evidence, ruleset bookkeeping, CPU strategy, booth territory
const fs=require('fs'),vm=require('vm');const ctx={console,Math,JSON,Object,Array,Set,Map,Date};vm.createContext(ctx);
for(const f of ['util','data','ndata','playbook','weather','penalties','special','engine','momentum','officials']) vm.runInContext(fs.readFileSync(JSDIR+'/'+f+'.js','utf8').replace(/^const (\w+) =/gm,'var $1 ='),ctx,{filename:f});
const O=ctx.OFFICIALS; const res=[]; const t=(name,cond,detail)=>res.push((cond?'PASS ':'FAIL ')+name+(detail?' — '+detail:''));
const rv=(o)=>Object.assign({kind:'catch',m:0.1,field:true,truth:true,int:false,feet:1,end:false,occl:0,truthR:{yards:12},fieldR:{yards:12}},o);
// verdicts come only from the measured margin
t('catch ruled complete, feet in by 0.10 yd → confirmed', O.verdict(rv({m:0.1,field:true}))==='stands');
t('catch ruled complete, foot out by 0.08 yd → overturned', O.verdict(rv({m:-0.08,field:true}))==='overturned');
t('ruled incomplete, actually in by 0.06 → overturned', O.verdict(rv({m:0.06,field:false}))==='overturned');
t('margin 0.02 yd (below replay resolution) → inconclusive, call stands', O.verdict(rv({m:0.02,field:false}))==='inconclusive' && O.verdict(rv({m:-0.02,field:true}))==='inconclusive');
t('goal line: ruled short, ball over by 0.1 → overturned to TD', O.verdict(rv({kind:'goal',m:0.1,field:false}))==='overturned');
t('fumble: ball out 0.3 s before down → stands', O.verdict(rv({kind:'fumble',m:0.3,field:true}))==='stands');
t('same evidence → same verdict every time (no randomness)', [0,1,2,3,4].every(()=>O.verdict(rv({m:-0.05}))==='overturned'));
// who challenges
t('complete catch hurts the defense', O.hurt(rv({field:true}))==='D'); t('ruled TD hurts the defense', O.hurt(rv({kind:'goal',field:true}))==='D'); t('ruled INT hurts the offense', O.hurt(rv({int:true,field:true}))==='O');
// rulesets
const n=O.newCounts('nfl'); t('NFL starts with 2 challenges', n.left===2); let to=O.settle(n,'overturned','nfl'); t('NFL win: no timeout, a 3rd challenge', !to && n.left===2 && n.bonus);
to=O.settle(n,'stands','nfl'); t('NFL loss: timeout charged', to && n.left===1); O.settle(n,'overturned','nfl'); t('only one bonus challenge', n.left===0);
const c=O.newCounts('college'); t('College (2026 rule): 2 challenges, 3rd after a win', c.left===2 && (O.settle(c,'overturned','college'), c.left===2));
t('High school: no replay', !O.rules('hs').replay && O.newCounts('hs').left===0 && !O.canChallenge(O.newCounts('hs'),3,'hs'));
t('no timeouts → cannot challenge', !O.canChallenge(O.newCounts('nfl'),0,'nfl'));
t('booth territory: scores, turnovers, inside 2:00, OT', O.booth({fieldR:{td:true}},1,600,false) && O.booth({fieldR:{turnover:true}},1,600,false) && O.booth({fieldR:{}},2,100,false) && O.booth({fieldR:{}},4,90,false) && O.booth({fieldR:{}},5,0,true) && !O.booth({fieldR:{}},3,300,false));
// CPU: challenges only when it believes the call is wrong AND the stakes justify it
const ctxN={late:false,left:2,timeouts:3,firstDown:false};
t('CPU does not challenge a call it sees as right', !O.cpuChallenge(rv({m:0.2,field:true,truthR:{yards:30},fieldR:{yards:30}}),ctxN));
t('CPU challenges a clearly wrong, costly call (TD taken away)', O.cpuChallenge(rv({kind:'goal',m:0.25,field:false,truthR:{td:true,yards:5},fieldR:{yards:5}}),ctxN));
t('CPU skips a wrong call worth little (4-yard catch, no first down)', !O.cpuChallenge(rv({m:-0.2,field:true,truthR:{yards:0},fieldR:{yards:4}}),ctxN));
t('CPU skips a wrong call it cannot be sure of (0.04 yd)', !O.cpuChallenge(rv({m:-0.04,field:true,truthR:{yards:0},fieldR:{yards:25}}),ctxN));
t('CPU saves a last timeout late unless the stakes are big', !O.cpuChallenge(rv({m:-0.25,field:true,truthR:{yards:0},fieldR:{yards:14}}),{late:true,left:1,timeouts:1,firstDown:true}));
console.log(res.join('\n')); console.log(res.filter(r=>r.startsWith('FAIL')).length+' failed of '+res.length);
