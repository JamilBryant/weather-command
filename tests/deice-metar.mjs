import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import '../public/observations.js';
const {chooseMetar,derivedHumidity}=globalThis.WCObservations;
const now=Date.parse('2026-12-03T05:47:00Z'), timestamp='2026-12-03T04:56:00Z';
const report='METAR KSDF 030456Z 14007KT 10SM OVC300 09/04 A3014 RMK AO2';
const awc={icaoId:'KSDF',obsTime:Date.parse(timestamp)/1000,rawOb:report,temp:8.9,dewp:4.4,visib:'10+',cover:'OVC',clouds:[{cover:'OVC',base:30000}]};
const nws={stationId:'KSDF',timestamp,rawMessage:'',cloudLayers:[]};
const match=chooseMetar(nws,[awc],now,'KSDF');
assert.equal(match.source,'AWC');
assert.equal(match.rawMessage,report);
assert.equal(match.ceilingFt,30000);
assert.equal(match.windDirectionDeg,140);
assert.equal(match.windSpeedKt,7);
assert.equal(match.gustState,'not-reported');
assert.equal(match.altimeterInHg,30.14);
assert.equal(match.visibilityAtLeast,true);
assert.equal(chooseMetar({...nws,timestamp:'2026-12-03T05:34:00Z'},[awc],now,'KSDF').rawMessage,report);
assert.equal(chooseMetar({...nws,rawMessage:report.replace('KSDF','KLOU')},null,now,'KSDF').status,'unavailable');
assert.equal(chooseMetar({...nws,rawMessage:report.replace('030456Z','030457Z')},null,now,'KSDF').status,'unavailable');
assert.equal(chooseMetar({...nws,rawMessage:report},null,now,'KSDF').altimeterInHg,30.14);
assert.equal(chooseMetar({...nws,rawMessage:report.replace(' A3014','')+' A3000'},null,now,'KSDF').altimeterInHg,null);
assert.equal(chooseMetar({...nws,rawMessage:report.replace('14007KT','COR 14007KT')},[awc],now,'KSDF').source,'NWS');
assert.equal(chooseMetar(nws,null,now+60*60000,'KSDF',match).status,'stale');
assert.equal(chooseMetar(nws,null,now+60*60000,'KSDF',match).retained,true);
assert.ok(derivedHumidity(match.temperatureF,match.dewpointF)>70);
assert.equal(derivedHumidity(31,38),null);
assert.equal(derivedHumidity(31,31),100);

const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
assert.match(html,/<a class="brand" id="frocastHome" href="\.\/" aria-label="The Frocast homepage">/);
assert.match(html,/id="deice-mode"[\s\S]*id="deiceRawMetar"[\s\S]*id="deiceOfficialMetar"/);
const scheduler=html.slice(html.indexOf('const DEICE_CHECK_INTERVAL'),html.indexOf('function reportSource'));
let t=1000, pending=null, calls=0;
const doc={hidden:false};
const create=new Function('document','setTimeout','clearTimeout','Date','onCheck',`
 let lastMetarStarted=1000,deiceTimer,currentPage='home';
 function current(){lastMetarStarted=Date.now();onCheck();scheduleDeiceCheck();}
 ${scheduler}
 return {scheduleDeiceCheck,page(p){currentPage=p;scheduleDeiceCheck(true)}};`);
const app=create(doc,(f,delay)=>{pending={f,delay};return 1},()=>{pending=null},{now:()=>t},()=>calls++);
app.page('deice-mode');assert.equal(calls,0);assert.equal(pending.delay,300000);
app.page('home');assert.equal(pending,null);
t+=61000;app.page('deice-mode');assert.equal(calls,1);assert.equal(pending.delay,300000);
t+=300000;pending.f();assert.equal(calls,2);
doc.hidden=true;t+=300000;pending.f();assert.equal(calls,2);assert.equal(pending,null);
console.log('Deice METAR: tied feeds, full report provenance, altimeter, freshness, and active-tab check cadence passed.');
