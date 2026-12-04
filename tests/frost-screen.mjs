import {readFileSync} from 'node:fs';

async function verify(html, Query, tests, ui, integration) {
  for(const [, js] of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)) new Function(js);
  const core=html.match(/function frostPointC[\s\S]*?(?=function frostTime)/)[0];
  const val=html.match(/val=(.*?), fmt=/)[1];
  const unit=new Function('const val='+val+';\n'+core+'\n'+tests)();
  const helpers=html.match(/const \$=id[\s\S]*?(?=;let config)/)[0];
  const browser=html.match(/let frostGeneration[\s\S]*?(?=document\.querySelectorAll\('\[data-frost\]'\))/)[0];
  const render=await new Function('URLSearchParams',ui+'\n'+helpers+';\n'+browser+'\n'+integration)(Query);
  return [...unit,...render];
}

const tests = `
// Smoke-test the same inline functions delivered to the browser.
const assert = (name, condition) => {if (!condition) throw Error(name); done.push(name);};
const done = [];
const f = (t,d,c=10,w=5,day=0,p=0,code=0,end=0) => frostScreen(t,d,c,w,day,p,code,end);
assert('frost point matches FAA rounded example at -10 C', Math.abs(frostPointC(-10)+8.9)<0.1);
assert('no subfreezing frost point for positive dew point', frostPointC(2)===null);
assert('moderate on a humid but above-freezing night', f(3,2).level===1);
assert('high with cool clear calm conditions and small frost point deficit', f(1,-2).level===2);
assert('low when much more cooling is needed', f(1,-15).level===0);
assert('cloud or wind weakens the screening result', f(1,-2,85).level===0 && f(1,-2,10,14).level===1);
assert('daytime result does not clear existing frost', f(1,-2,10,5,1).why.includes('already present'));
assert('fog and freezing fog classified separately', f(2,1,10,5,0,0,45).kind==='weather' && f(-1,-1,10,5,0,0,45).kind==='icing' && f(1,0,10,5,0,0,48).kind==='icing');
assert('freezing rain is not treated as low frost or clear conditions', f(-1,-1,10,5,0,0,0,66).kind==='icing');
assert('null and physically inconsistent inputs stay unassessed', f(1,null).level===null && f(-3,1).level===null && f(1,0,10,5,0,null).level===null);
const start=Date.UTC(2026,11,2,23);
const hr=3600000;
const sample={time:[-1,0,1,2,4,5].map(i=>(start+i*hr)/1000),temperature_2m:[1,1,1,1,1,1],dew_point_2m:[-2,-2,-2,-2,-2,-2],cloud_cover:[10,10,10,10,10,10],wind_speed_10m:[5,5,5,5,5,5],is_day:[0,0,0,0,0,0],precipitation:[1,1,0,1,0,0],weather_code:[61,0,0,67,0,0]};
const rows=buildFrostRows(sample,start+17*60000);
assert('start at current hour and represent entire 72-hour horizon', rows.length===72 && rows[0].ts===start && rows[71].ts===start+71*hr);
assert('precipitation and freezing-rain code use hour ending not starting', rows[0].level===2 && rows[1].kind==='icing');
assert('a missing hour stays in place and does not stitch windows together', rows[3].level===null && rows[3].ts===start+3*hr && frostSummarize(rows.slice(0,5)).windows.length===2);
assert('partial and all-missing counts retained', frostSummarize(rows).unassessed===70 && frostSummarize(rows.slice(5)).peak===null);
// Tonight’s Louisville fixture: overcast and well above freezing through dawn.
const warmNight=[8.9,8.6,8.1,7.8,7.5,7.1,6.6,6.4].map((t,i)=>({ts:start+i*hr,t,day:0,...f(t,3,98,8)}));
const morning={ts:start+8*hr,day:1,...f(6.2,4.2,100,8,1)};
const nextNightRain={ts:start+18*hr,day:0,...f(11,8,100,8,0,2,3,61)};
const later=[...warmNight,morning,nextNightRain];
assert('warm overcast night earns a complete no-signal outlook', frostHeadline(later).title==='No modeled frost signal');
assert('later rain does not change the current-night headline', frostHeadline(later).night.hours.length===8);
const replace=(index,values)=>later.map((r,i)=>i===index?{...r,...values}:r);
assert('a cold hour with low potential does not become no frost expected', frostHeadline(replace(4,f(1,-15,100,8))).title==='Low frost potential');
assert('dry clear 44F is not enough without a cloud buffer',f(6.4,3,10,8).noSignal===false);
assert('a missing hour prevents a no-frost headline',frostHeadline(replace(4,{level:null,noSignal:false})).state==='unknown');
assert('fog and freezing precipitation prevent a no-frost headline',frostHeadline(replace(4,f(6.6,3,100,8,0,0,45))).state==='unknown'&&frostHeadline(replace(4,f(6.6,3,100,8,0,1,3,66))).state==='unknown');
assert('a nighttime forecast must include the transition into daytime',frostHeadline(warmNight).state==='unknown');
assert('during daytime use next night, not daylight lows',frostHeadline([{...morning,ts:start-hr},...warmNight,morning]).state==='none');
assert('high potential remains visible with partial coverage',frostHeadline(replace(4,f(1,-2)).slice(0,7)).state==='high');
assert('a sparse timeline cannot earn a no-signal headline',frostHeadline(later.filter((_,i)=>i!==4)).state==='unknown');
return done;
`;

const ui = `
const nodes=new Map();
const getNode=id=>{
  if(!nodes.has(id)) nodes.set(id,{textContent:'',innerHTML:'',querySelectorAll:()=>[]});
  return nodes.get(id);
};
const document={getElementById:getNode,querySelectorAll:()=>[]};
const config={lat:38.17406,lon:-85.73650,station:'KSDF'};
const start=Math.floor(Date.now()/3600000)*3600000;
let offline=false;
const get=async url=>{
  if(offline) throw Error('fixture failure');
  if(!url.includes('timeformat=unixtime')) throw Error('forecast must request Unix time');
  return {timezone:'America/Kentucky/Louisville',hourly:{
    time:[0,1,2].map(i=>start/1000+i*3600),temperature_2m:[1,0,0],dew_point_2m:[-20,0,0],
    cloud_cover:[80,100,100],wind_speed_10m:[25,25,25],is_day:[0,0,0],precipitation:[0,0,0],weather_code:[3,48,3]}};
};`;

const integration = `
return (async()=>{
  await frostLoad();
  if(getNode('frostTitle').textContent!=='Incomplete outlook') throw Error('partial low must not look complete');
  if(getNode('frostIcingNote').hidden||!getNode('frostIcingNote').textContent.includes('Separate overnight icing concern')) throw Error('hazard not surfaced');
  if(!getNode('frostCoverage').textContent.includes('Coverage incomplete')) throw Error('overnight coverage not surfaced');
  if(!getNode('frostDrivers').textContent.includes('1 of 24 hours')) throw Error('coverage not shown');
  if(!getNode('frostStrip').innerHTML.includes('data-level="null"')) throw Error('unassessed rows not rendered');
  frostRange=72;frostRender();
  if(!getNode('frostDrivers').textContent.includes('1 of 72 hours')) throw Error('72-hour range not rendered');
  if((getNode('frostStrip').innerHTML.match(/class="frostHour"/g)||[]).length!==6) throw Error('more than six hours displayed');
  frostPage=11;frostRender();
  if(!getNode('frostStrip').innerHTML.includes('data-hour="71"')||!getNode('frostNext').disabled) throw Error('72-hour final page unavailable');
  if(!getNode('frostPageLabel').textContent.includes('67–72 of 72')) throw Error('page position missing');
  offline=true;await frostLoad();
  if(!getNode('frostPager').hidden||!getNode('frostAirLow').hidden||!getNode('frostIcingNote').hidden||getNode('frostCoverage').textContent) throw Error('stale forecast UI after failed refresh');
  if(getNode('frostTitle').textContent!=='Outlook unavailable') throw Error('upstream failure not surfaced');
  return ['fixture renders missing and icing hours in both horizons','upstream failure clears the forecast'];
})();`;

const cases = await verify(readFileSync(new URL('../public/index.html', import.meta.url), 'utf8'), URLSearchParams, tests, ui, integration);
for (const name of cases) console.log('PASS '+name);
console.log(cases.length+' checks passed');
