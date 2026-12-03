import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
for(const [,script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new Function(script);
const source=html.slice(html.indexOf('function createHistoryClock'),html.indexOf('const REFRESH_INTERVAL'));
const rows=[
  {ts:Date.parse('2026-12-03T04:56:00Z'),t:41,metar:'KSDF 030456Z 00000KT'},
  {ts:Date.parse('2026-12-03T05:00:00Z'),t:38,metar:'KSDF 030500Z 00000KT'}
];
const config={station:'KSDF'};
const text=[], g={};
for(const name of ['scale','clearRect','beginPath','moveTo','lineTo','stroke'])g[name]=()=>{};
g.fillText=(x)=>text.push(x);
const nodes={records:{},historyStatus:{},historyZone:{},chart:{offsetWidth:350,getContext:()=>g},ct:{checked:true},cd:{},ch:{}};
const api=new Function('config','document','rows','$','esc','devicePixelRatio',`let interval='60';${source};return {createHistoryClock,historyReportStatus,render,setHistoryClock,day(){interval='day';render()}};`)(config,{querySelectorAll:()=>[]},rows,id=>nodes[id],x=>String(x??'—'),1);
assert.deepEqual(api.createHistoryClock('America/Kentucky/Louisville').at(rows[1].ts),{date:'2026-12-03',time:'0000',name:'EST'});
assert.deepEqual(api.createHistoryClock('America/Kentucky/Louisville').at(Date.parse('2026-07-04T04:00:00Z')),{date:'2026-07-04',time:'0000',name:'EDT'});
assert.deepEqual([5,6].map(h=>api.createHistoryClock('America/Kentucky/Louisville').at(Date.UTC(2026,10,1,h,30)).name),['EDT','EST']);
assert.equal(api.createHistoryClock('America/Chicago').at(rows[1].ts).time,'2300');
assert.equal(api.createHistoryClock('invalid').local,false);
api.render();
assert.match(nodes.records.innerHTML,/Local time \(24-hour\)/);
assert.match(nodes.records.innerHTML,/2026-12-02 2356 EST/);
assert.match(nodes.records.innerHTML,/2026-12-03 0000 EST/);
assert.match(nodes.records.innerHTML,/KSDF 030456Z/);
assert.ok(text.includes('2356 EST')&&text.includes('0000 EST'));
api.historyReportStatus();
assert.match(nodes.historyStatus.textContent,/newest 2026-12-03 0000 EST/);
api.day();
assert.match(nodes.records.innerHTML,/<td>2026-12-03<\/td><td>38<\/td><td>38<\/td><td>1<\/td>/);
assert.match(nodes.records.innerHTML,/<td>2026-12-02<\/td><td>41<\/td><td>41<\/td><td>1<\/td>/);
api.setHistoryClock('America/Chicago');
assert.match(nodes.records.innerHTML,/<td>2026-12-02<\/td><td>38<\/td><td>41<\/td><td>2<\/td>/);
assert.equal(nodes.historyZone.textContent,'Local airport time (24-hour)');
console.log('History: hourly table, status, chart, local day boundaries, DST and original UTC METAR passed.');
