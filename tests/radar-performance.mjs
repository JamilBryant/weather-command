import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import '../public/radar-viewport.js';
const {padded,contains,overlaps,offset,project,gestureCenter}=globalThis.WCRadarViewport;
const v={w:390,h:820,z:7,left:8300,top:12100};
const first=padded(v);
assert(contains(first,v));
assert(contains(first,{...v,left:v.left+100,top:v.top-100}));
assert(!contains(first,{...v,left:v.left+130}));
assert(!contains(first,{...v,z:8}));
assert(overlaps(first,{...v,left:v.left+400}));
assert(!overlaps(first,{...v,left:v.left+520}));
assert.deepEqual(offset(first,{...v,left:v.left+100,top:v.top-100}),[-228,-28]);
assert.equal(padded({...v,left:0,top:0}).left,0);
// A retained radar image must be projected geographically, not stretched to
// fit the screen. Verify both magnification and zoom out.
const zoomed=project(first,{...v,z:8});
assert.deepEqual(zoomed,{...first,z:8,left:first.left*2,top:first.top*2,w:first.w*2,h:first.h*2});
assert.deepEqual(project(zoomed,v),first);
const center={x:9000,y:12000},rect={left:10,top:20,width:400,height:600};
const start={x:115,y:230},last={x:145,y:280};
const moved=gestureCenter(center,start,last,rect,2);
assert.deepEqual(moved,{x:17875,y:23860});
assert.deepEqual(gestureCenter(center,start,last,rect,1),{x:8970,y:11950});

assert.equal(padded({...v,left:32768-v.w,top:32768-v.h}).w,v.w+128);

const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const gate=html.slice(html.indexOf('let deferredPagesReady'),html.indexOf('function pageFromURL'));
const fake=new Function('Date','historyLoad','frostLoad',gate+`
 const REFRESH_INTERVAL=1800000;let currentPage='home';
 return {ready:()=>{deferredPagesReady=true},set:(p,h,f)=>{currentPage=p;historyLoadStarted=h;frostLoadStarted=f},loadVisibleWeather};`);
let calls=[],time=10000;
const views=fake({now:()=>time},()=>calls.push('history'),()=>calls.push('frost'));
views.set('observations',null,null);views.loadVisibleWeather();assert.deepEqual(calls,[]);
views.ready();views.set('home',null,null);views.loadVisibleWeather(true);assert.deepEqual(calls,['frost']);
views.set('observations',null,time);views.loadVisibleWeather();assert.deepEqual(calls,['frost','history']);
views.set('radar',null,null);views.loadVisibleWeather(true);assert.deepEqual(calls,['frost','history']);
views.set('deice-mode',null,time);views.loadVisibleWeather();assert.deepEqual(calls,['frost','history']);
time+=1800000;views.loadVisibleWeather();assert.deepEqual(calls,['frost','history','frost']);

const workerSource=readFileSync(new URL('../worker.js',import.meta.url),'utf8');
const {default:worker}=await import('data:application/javascript,'+encodeURIComponent(workerSource));
const original=globalThis.fetch;let seen, status=200;
globalThis.fetch=async(url,opts)=>{seen=opts;return new Response(status===204?null:'{}',{status});};
try{
 const req=async url=>worker.fetch(new Request('https://frocast.test/api/weather?url='+encodeURIComponent(url)),{});
 for(const [url,ttl] of [
  ['https://api.weather.gov/points/38.17,-85.74',900],
  ['https://api.weather.gov/alerts/active?point=38.17,-85.74',60],
  ['https://aviationweather.gov/api/data/metar?ids=KSDF&format=json&hours=3',60],
  ['https://aviationweather.gov/api/data/stationinfo?ids=KSDF&format=json',3600]
 ]){
   assert.equal((await req(url)).headers.get('cache-control'),'public, max-age='+ttl);
   assert.deepEqual(seen.cf.cacheTtlByStatus,{'200':ttl,'201-599':-1});
 }
 status=204;
 assert.equal((await req('https://aviationweather.gov/api/data/metar?ids=KSDF&format=json&hours=3')).headers.get('cache-control'),'no-store');
 status=503;
 assert.equal((await req('https://api.weather.gov/points/38.17,-85.74')).headers.get('cache-control'),'no-store');
}finally{globalThis.fetch=original;}
console.log('Buffered panning, lazy page data, and weather-cache freshness and failure rules passed.');
