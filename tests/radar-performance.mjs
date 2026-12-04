import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import '../public/radar-viewport.js';
const {padded,contains,overlaps,offset}=globalThis.WCRadarViewport;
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
assert.equal(padded({...v,left:32768-v.w,top:32768-v.h}).w,v.w+128);

const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const gate=html.slice(html.indexOf('let deferredPagesReady'),html.indexOf('function pageFromURL'));
const fake=new Function('Date','historyLoad','frostLoad','window','document','$','weatherFetch','setInterval','config',gate+`
 const REFRESH_INTERVAL=1800000;let currentPage='home';
 return {ready:()=>{deferredPagesReady=true},set:(p,h,f)=>{currentPage=p;historyLoadStarted=h;frostLoadStarted=f},loadVisibleWeather};`);
let calls=[],time=10000;
const views=fake({now:()=>time},()=>calls.push('history'),()=>calls.push('frost'),{WCAirportTaf:{mount:()=>({update:()=>calls.push('taf')})}},{hidden:false},()=>({}),()=>{},()=>{},{station:'KSDF'});
views.set('observations',null,null);views.loadVisibleWeather();assert.deepEqual(calls,[]);
views.ready();views.set('home',null,null);views.loadVisibleWeather(true);assert.deepEqual(calls,['frost']);
views.set('observations',null,time);views.loadVisibleWeather();assert.deepEqual(calls,['frost','history']);
views.set('radar',null,null);views.loadVisibleWeather(true);assert.deepEqual(calls,['frost','history']);
views.set('deice-mode',null,time);views.loadVisibleWeather();assert.deepEqual(calls,['frost','history','taf']);
time+=1800000;views.loadVisibleWeather();assert.deepEqual(calls,['frost','history','taf','taf','frost']);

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
  ['https://aviationweather.gov/api/data/stationinfo?ids=KSDF&format=json',3600],
  ['https://aviationweather.gov/api/data/taf?ids=KSDF&format=json',120]
 ]){
   assert.equal((await req(url)).headers.get('cache-control'),'public, max-age='+ttl);
   assert.deepEqual(seen.cf.cacheTtlByStatus,{'200':ttl,'201-599':-1});
 }
 for(const suffix of ['ids=KSDF,KSFO&format=json','ids=KSDF&format=json&hours=3','ids=KSDF&ids=KORD&format=json','ids=KSDF&format=xml']) assert.equal((await req('https://aviationweather.gov/api/data/taf?'+suffix)).status,400);
 status=204;
 assert.equal((await req('https://aviationweather.gov/api/data/metar?ids=KSDF&format=json&hours=3')).headers.get('cache-control'),'no-store');
 assert.equal((await req('https://aviationweather.gov/api/data/taf?ids=KSDF&format=json')).status,204);
 status=503;
 assert.equal((await req('https://api.weather.gov/points/38.17,-85.74')).headers.get('cache-control'),'no-store');
}finally{globalThis.fetch=original;}
console.log('Buffered panning, lazy page data, and weather-cache freshness and failure rules passed.');
