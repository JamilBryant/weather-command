import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import '../public/locations.js';
const {find,resolve,nearby,searchCityResults,nearUrl,remember,readSaved}=globalThis.WCLocations;
const Cincinnati={name:'Cincinnati',latitude:39.12711,longitude:-84.51439,country_code:'US',admin1:'Ohio',timezone:'America/New_York'};
const other={...Cincinnati,latitude:40,admin1:'Iowa'};
const found=searchCityResults({results:[Cincinnati,other,{...Cincinnati,country_code:'CA'}]},'OH');
assert.deepEqual(found,[{kind:'city',name:'Cincinnati, OH',lat:39.12711,lon:-84.51439,timeZone:'America/New_York'}]);
const now=Date.now()/1000;
const row=(id,lat,lon,obsTime=now)=>({icaoId:id,lat,lon,obsTime});
const stations=[row('KLUK',39.1033,-84.4187),row('KCVG',39.0533,-84.6622),row('KZZZ',39.12711,-84.51439,now-21600),row('CYYY',39.12711,-84.51439)];
assert.equal(nearby(stations,found[0]).station,'KLUK');
assert.equal(nearby([row('KCVG',39.05,-84.66,now+3600)],found[0]),null);
assert.equal(nearby([row('KCVG',39,-89)],found[0]),null);
const city=await resolve(found[0],async url=>{assert.equal(url,nearUrl(found[0]));return stations});
assert.equal(city.station,'KLUK');assert.equal(city.lat,Cincinnati.latitude);assert.equal(city.stationLat,39.1033);
const [airport]=await find('kcvG',async url=>{
  assert.equal(new URL(url).searchParams.get('ids'),'KCVG');
  return [{icaoId:'KCVG',country:'US',lat:39.0533,lon:-84.6622,site:'Cincinnati/Northern Kentucky Intl',siteType:['METAR','TAF']}];
});
assert.equal(airport.lat,airport.stationLat);
assert.equal((await find('Cincinnati, Ohio',async url=>{assert.equal(new URL(url).searchParams.get('name'),'Cincinnati');return {results:[Cincinnati,other]}})).length,1);
const vals=new Map(), store={getItem:key=>vals.get(key),setItem:(key,value)=>vals.set(key,value)};
remember(city,store);remember(airport,store);remember(city,store);
assert.deepEqual(readSaved(store).map(x=>x.station),['KLUK','KCVG']);

const workerFile=await readFile(new URL('../worker.js',import.meta.url),'utf8');
const {default:worker}=await import('data:application/javascript,'+encodeURIComponent(workerFile));
const transport=globalThis.fetch;
globalThis.fetch=async()=>new Response('[]',{headers:{'Content-Type':'application/json'}});
const proxy=url=>worker.fetch(new Request('https://weather.test/api/weather?url='+encodeURIComponent(url)),{});
try{
  assert.equal((await proxy(nearUrl(city))).status,200);
  assert.equal((await proxy('https://aviationweather.gov/api/data/stationinfo?ids=KCVG&format=json')).status,200);
  assert.equal((await proxy('https://geocoding-api.open-meteo.com/v1/search?name=Cincinnati&language=en&countryCode=US&count=20')).status,200);
  for(const u of [
    'https://aviationweather.gov/api/data/stationinfo?ids=KCVG,KORD&format=json',
    'https://aviationweather.gov/api/data/metar?bbox=25,-125,50,-66&format=json&hours=3',
    'https://aviationweather.gov/api/data/metar?bbox=38,-86,39,-85&format=json&hours=3&ids=KSEA',
    'https://geocoding-api.open-meteo.com/v1/search?name=Cincinnati&language=en&countryCode=US&count=20&other=true',
    'https://geocoding-api.open-meteo.com/v1/search?name=Cincinnati&language=en&countryCode=US&count=200'
  ])assert.equal((await proxy(u)).status,400,u);
}finally{globalThis.fetch=transport}
console.log('Location: city and airport resolution, nearest active station, saved selections and restricted lookup routes passed.');
