import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
for(const [,script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new Function(script);
const source=html.slice(html.indexOf('function createHistoryClock'),html.indexOf('const REFRESH_INTERVAL'));
const rows=[
  {ts:Date.parse('2026-12-03T04:56:00Z'),t:41,d:38,drct:'170',sknt:'6',p01i:'T',wxcodes:'-RA BR',metar:'KSDF 030456Z 00000KT'},
  {ts:Date.parse('2026-12-03T05:00:00Z'),t:38,metar:'KSDF 030500Z 00000KT'}
];
const config={station:'KSDF'};
const text=[], g={};
for(const name of ['scale','clearRect','beginPath','moveTo','lineTo','stroke'])g[name]=()=>{};
g.fillText=(x)=>text.push(x);
const nodes={recordsWide:{},historyPager:{},historyHint:{},historyNewer:{},historyOlder:{},historyPageLabel:{},records:{},historyStatus:{},historyZone:{},chart:{offsetWidth:350,getContext:()=>g},ct:{checked:true},cd:{},ch:{}};
const api=new Function('config','document','rows','$','esc','devicePixelRatio',`let interval='60';${source};return {createHistoryClock,historyReportStatus,historyWeather,render,setHistoryClock,page(n){historyPage=n;render()},hour(){interval='60';render()},day(){interval='day';render()}};`)(config,{querySelectorAll:()=>[]},rows,id=>nodes[id],x=>String(x??'—'),1);
assert.deepEqual(api.createHistoryClock('America/Kentucky/Louisville').at(rows[1].ts),{date:'2026-12-03',time:'0000',name:'EST'});
assert.deepEqual(api.createHistoryClock('America/Kentucky/Louisville').at(Date.parse('2026-07-04T04:00:00Z')),{date:'2026-07-04',time:'0000',name:'EDT'});
assert.deepEqual([5,6].map(h=>api.createHistoryClock('America/Kentucky/Louisville').at(Date.UTC(2026,10,1,h,30)).name),['EDT','EST']);
assert.equal(api.createHistoryClock('America/Chicago').at(rows[1].ts).time,'2300');
assert.equal(api.createHistoryClock('invalid').local,false);
api.render();
assert.match(nodes.records.innerHTML,/local time \(24-hour\)/);
assert.match(nodes.records.innerHTML,/2026-12-02 2356 EST/);
assert.match(nodes.records.innerHTML,/2026-12-03 0000 EST/);
assert.match(nodes.records.innerHTML,/>Weather<\/th>/);
assert.match(nodes.records.innerHTML,/>Light rain, mist<span/);
assert.match(nodes.records.innerHTML,/>Not reported<span/);
assert.match(nodes.records.innerHTML,/Trace/);
assert.match(nodes.records.innerHTML,/KSDF 030456Z/);
assert.ok(nodes.historyPager.hidden);
assert.equal(api.historyWeather('M'),'Not reported');
assert.equal(api.historyWeather('FZRA'),'Freezing rain');
assert.equal(api.historyWeather('+SN BR'),'Heavy snow, mist');
assert.equal(api.historyWeather('VCSH'),'Showers nearby');
assert.equal(api.historyWeather('ZZ'),'ZZ');
assert.ok(text.includes('2356 EST')&&text.includes('0000 EST'));
api.historyReportStatus();
assert.match(nodes.historyStatus.textContent,/newest 2026-12-03 0000 EST/);
api.day();
assert.match(nodes.records.innerHTML,/scope="row">12\/03<\/th><td>38°<\/td><td>38°<\/td><td>1<\/td>/);
assert.match(nodes.records.innerHTML,/scope="row">12\/02<\/th><td>41°<\/td><td>41°<\/td><td>1<\/td>/);
api.setHistoryClock('America/Chicago');
assert.match(nodes.records.innerHTML,/scope="row">12\/02<\/th><td>38°<\/td><td>41°<\/td><td>2<\/td>/);
assert.equal(nodes.historyZone.textContent,'Local airport time (24-hour)');
console.log('History: hourly table, status, chart, local day boundaries, DST and original UTC METAR passed.');

for(let i=1;i<=10;i++)rows.push({ts:rows[1].ts+i*60000,t:39,metar:'fixture-'+i});
api.hour();
assert.equal((nodes.records.innerHTML.match(/data-history-report=/g)||[]).length,4);
assert.equal(nodes.historyPager.hidden,false);
assert.equal(nodes.historyPageLabel.textContent,'1–4 of 12');
assert.match(nodes.records.innerHTML,/fixture-10/);
api.page(2);
assert.equal(nodes.historyPageLabel.textContent,'9–12 of 12');
assert.equal(nodes.historyOlder.disabled,true);
assert.match(nodes.records.innerHTML,/KSDF 030456Z/);
assert.doesNotMatch(nodes.records.innerHTML,/fixture-10/);

assert.match(html,/<option value="24" selected>Last 24 hours<\/option>/);

assert.equal((nodes.recordsWide.innerHTML.match(/<th scope="col">/g)||[]).length,14);
assert.equal((nodes.recordsWide.innerHTML.match(/<th scope="row">/g)||[]).length,12);
assert.match(nodes.recordsWide.innerHTML,/Light rain, mist \(-RA BR\)/);
assert.match(nodes.recordsWide.innerHTML,/fixture-10/);
