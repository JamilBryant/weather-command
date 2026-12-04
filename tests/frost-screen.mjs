import '../public/airport-brief.js';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import '../public/airport-frost.js';
const f=globalThis.WCAirportFrost;
const t=s=>Date.parse(s), h=3600000, first=t('2026-12-04T23:00Z');
const start=t('2026-12-04T22:25Z'), end=t('2026-12-05T12:41Z');
const time=Array.from({length:16},(_,i)=>(first+i*h)/1000);
const a=[3,2.3,1.5,1.1,.8,.5,.3,.1,.05,-.3,-.5,-.8,-1,-.7,-.6,-.5];
const fill=x=>time.map(()=>x);
function fixture() {
  return {timezone:'America/Kentucky/Louisville',daily:{sunset:[start/1000,(start+24*h)/1000],sunrise:[(end-24*h)/1000,end/1000]},
   hourly:{time:[...time],temperature_2m:[...a],dew_point_2m:fill(-1.5),cloud_cover:fill(17),wind_speed_10m:fill(1.6),
    precipitation:fill(0),weather_code:fill(1)}};
}
const before=start-8*h, state=f.project(fixture(),before);
assert.equal(state.night.title,'Radiational cooling favored');
assert.equal(state.night.min,-1);
assert.equal(state.night.freeze,t('2026-12-05T08:00Z'));
assert.equal(state.night.covered,14);
assert.equal(state.night.aircraftFrost,null);
assert.equal(state.night.coldSoak,'not_assessed');
assert.equal(state.night.remaining,false);
const rest=f.project(fixture(),t('2026-12-05T08:01Z'));
assert.equal(rest.night.remaining,true);
assert.equal(rest.night.freezeStatus,'at-first-remaining-sample');
assert.equal(rest.night.freeze,t('2026-12-05T09:00Z'));
const missing=fixture();missing.hourly.temperature_2m[3]=null;
assert.equal(f.project(missing,before).night.min,null);
assert.equal(f.project(missing,before).night.freeze,null);
assert.equal(f.project(missing,before).night.covered,13);
const precip=fixture();precip.hourly.weather_code[5]=66;precip.hourly.precipitation[5]=.2;
assert.equal(f.project(precip,before).night.icing.ts,first+4*h);
assert.equal(f.project(precip,before).night.title,'Separate icing concern');
const cloudy=fixture();cloudy.hourly.weather_code.fill(45);cloudy.hourly.temperature_2m.fill(-2);
assert(f.project(cloudy,before).night.icing);
assert.equal(f.project({...fixture(),daily:{}},before).night,null);
assert.doesNotThrow(()=>f.project({...fixture(),timezone:'UTC'},before));
assert.throws(()=>f.project({...fixture(),timezone:'bad'},before));
assert(new URL(f.forecastUrl(38,-85)).searchParams.get('wind_speed_unit')==='ms');

const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const inline=html.match(/let frostGeneration=[\s\S]*?(?=<\/script>)/)[0];
const main=html.match(/const \$=id[\s\S]*?(?=;let config)/)[0];
const stub=`
const nodes=new Map();
function el(id){if(!nodes.has(id))nodes.set(id,{hidden:false,textContent:'',innerHTML:'',setAttribute(){}});return nodes.get(id);}
const document={getElementById:el,querySelectorAll:()=>[]}, window={WCAirportFrost:core,WCAirportBrief:globalThis.WCAirportBrief};
const config={name:'Nearby city',lat:38.5,lon:-85.7,station:'KSDF'};
const Date={now:()=>before};
let frostLoadStarted, offline=false;
const get=async url=>{if(offline)throw Error('unavailable'); if(new URL(url).searchParams.get('latitude')!=='38.17406')throw Error('airport coordinates not used'); return precip;};
`;
await new Function('assert','core','before','precip',stub+'\n'+main+';\n'+inline+`
return (async()=>{
 await frostLoad();
 assert.equal(el('frostTitle').textContent,'Separate icing concern');
 assert.match(el('frostCoverage').textContent,/14 of 14/);
 assert.equal(el('frostAirLow').textContent,'30°F');
 assert.equal(el('briefFrost').textContent,'Separate icing concern · Air low 30°F');
 assert.equal(el('frostIcingNote').hidden,false);
 assert.equal(el('frostTimeline').hidden,false);
 frostRange='72';frostRender();assert.equal(el('frostHour').max,71);
 offline=true;await frostLoad();
 assert.equal(el('frostTitle').textContent,'Outlook unavailable');
 assert.equal(el('briefFrost').textContent,'Outlook unavailable');
 assert.equal(el('frostAirLow').textContent,'—');
 assert(el('frostIcingNote').hidden&&el('frostTimeline').hidden);
})();
`)(assert,f,before,precip);
console.log('Airport outlook: prototype agreement, freezing timestamp, missing observations, icing, station coordinates, and failure UI passed.');
