const fs=require('fs'),vm=require('vm');
const ctx={console,Math,JSON,Object,Array,Set,Map,Date,setTimeout,clearTimeout,performance:{now:()=>Date.now()}};vm.createContext(ctx);
const files=(process.env.FRF||'util,data,cdata,ndata,cbc_data,rosters,madden_data,nfldb,playbook,weather,penalties,engine,momentum,gameflow,cpuai,appear,real_data,brand,fr_data,fr_core,fr_sim,fr_league,fr_rec,fr_nfl,fr_people,fr_flow').split(',');
for(const f of files){ const p=require('./paths').JS+'/'+f+'.js'; if(!fs.existsSync(p)) continue; vm.runInContext(fs.readFileSync(p,'utf8').replace(/^const (\w+) =/gm,'var $1 ='),ctx,{filename:f}); }
vm.runInContext("var RN={shade:(h)=>h,isLight:()=>false}; var UI={toast(){},render(){},modal(){},closeModal(){},app:()=>({})}; var SAVE={autosave(){}}; if(typeof FRREC==='undefined') var FRREC={newClass(){}}; if(typeof FRCAP==='undefined') var FRCAP={newContract:(p,v,y,yr)=>({v,y}),value:()=>5};",ctx);
module.exports=ctx;
