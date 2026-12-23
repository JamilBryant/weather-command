import '../public/airport-brief.js';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import '../public/airport-frost.js';
import '../public/frost-hourly.js';
const f=globalThis.WCAirportFrost, screen=globalThis.WCFrostHourly;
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
assert.equal(rest.night.freeze,t('2026-12-05T08:00Z'));
assert.equal(rest.rows[0].ts,t('2026-12-05T08:00Z'));
assert.equal(rest.night.hours[0].ts,rest.rows[0].ts);
assert.equal(f.project(fixture(),t('2026-12-05T09:00Z')).rows[0].ts,t('2026-12-05T09:00Z'));
assert.equal(f.project(fixture(),t('2026-12-05T04:59Z')).rows[0].ts,t('2026-12-05T04:00Z'));
assert.equal(f.project(fixture(),t('2026-12-05T05:00Z')).rows[0].ts,t('2026-12-05T05:00Z'));
assert.equal(f.project(fixture(),t('2026-12-05T13:03Z')).night,null);
const halfHour=fixture();
halfHour.timezone='America/St_Johns';
halfHour.hourly.time=halfHour.hourly.time.map(timestamp=>timestamp+1800);
const offset=f.project(halfHour,t('2026-12-05T01:01Z'));
assert.equal(offset.rows[0].ts,t('2026-12-05T00:30Z'));
assert.equal(offset.rows[0].t,2.3);
assert.equal(offset.night.hours[0].ts,offset.rows[0].ts);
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
assert.equal(new URL(f.forecastUrl(38,-85)).searchParams.get('past_days'),'1');

const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const inline=html.match(/let frostGeneration=[\s\S]*?(?=<\/script>)/)[0];
const main=html.match(/const \$=id[\s\S]*?(?=;let config)/)[0];
const stub=`
const nodes=new Map();
function el(id){if(!nodes.has(id))nodes.set(id,{hidden:false,textContent:'',innerHTML:'',setAttribute(){},querySelectorAll(){return []}});return nodes.get(id);}
const document={getElementById:el,querySelectorAll:()=>[]}, window={WCAirportFrost:core,WCAirportBrief:globalThis.WCAirportBrief,WCFrostHourly:globalThis.WCFrostHourly};
const config={name:'Nearby city',lat:38.5,lon:-85.7,station:'KSDF'};
let clock=before, rollover=null;
const setTimeout=(handler,delay)=>{rollover={handler,delay};return 1;};
const clearTimeout=()=>{rollover=null;};
class Date extends globalThis.Date{static now(){return clock;}}
let frostLoadStarted, offline=false, result=precip, expectedLat='38.17406';
const get=async url=>{if(offline)throw Error('unavailable'); if(new URL(url).searchParams.get('latitude')!==expectedLat)throw Error('airport coordinates not used'); return result;};
`;
await new Function('assert','core','before','precip',stub+'\n'+main+';\n'+inline+`
return (async()=>{
 await frostLoad();
 assert.equal(el('frostTitle').textContent,'Modeled frost');
 assert.equal(el('frostPlace').textContent,'Modeled forecast · KSDF area');
 Object.assign(config,{station:'KLOU',stationLat:38.2,stationLon:-85.65});
 expectedLat='38.2';
 await frostLoad();
 assert.equal(el('frostPlace').textContent,'Modeled forecast · KLOU area');
 delete config.stationLat;delete config.stationLon;
 expectedLat='38.5';
 await frostLoad();
 assert.equal(el('frostPlace').textContent,'Modeled forecast · Nearby city');
 config.station='KSDF';expectedLat='38.17406';
 await frostLoad();
 assert.equal(el('frostHour').max,23);
 assert.ok(el('frostHours').innerHTML.includes('>09:00</time>'));
 assert.ok(el('frostHours').innerHTML.includes('<small>Now</small>'));
 clock=Date.parse('2026-12-05T08:01Z');
 await frostLoad();
 assert.ok(el('frostHours').innerHTML.includes('>03:00</time>'));
 assert.ok(el('frostHours').innerHTML.includes('<small>Now</small>'));
 frostRange='night';frostRender();
 assert.ok(el('frostHours').innerHTML.includes('>03:00</time>'));
 assert.ok(el('frostHours').innerHTML.includes('<small>Now</small>'));
 assert.equal(rollover.delay,59*60*1000);
 clock=Date.parse('2026-12-05T09:00Z');
 rollover.handler();
 assert.ok(el('frostHours').innerHTML.includes('<small>Now</small><time datetime="2026-12-05T09:00:00.000Z">04:00</time>'));
 clock=before;await frostLoad();
 assert.match(el('frostWindow').textContent,/ to /);
 assert.match(el('frostCoverage').textContent,/12 of 14/);
 assert.equal(el('frostAirLow').textContent,'30°F');
 assert.equal(el('briefFrost').textContent,'Separate icing concern · Air low 30°F');
 assert.equal(el('frostIcingNote').hidden,false);
 assert.equal(el('frostTimeline').hidden,false);
 frostRange='72';frostRender();assert.equal(el('frostHour').max,71);
 result=structuredClone(precip);result.hourly.temperature_2m.fill(7);result.hourly.dew_point_2m.fill(4);result.hourly.weather_code.fill(0);result.hourly.precipitation.fill(0);frostRange='night';await frostLoad();
 assert.equal(el('frostTitle').textContent,'No modeled frost signal');
 assert.equal(el('frostWindow').textContent,'');
 assert.equal((el('frostHours').innerHTML.match(/data-signal="None"/g)??[]).length,14);
 // Warm mixed wet/dry forecast: the headline is not a frost warning.
 result.hourly.temperature_2m.fill(12.2);result.hourly.dew_point_2m.fill(10);
 result.hourly.weather_code[5]=61;result.hourly.precipitation[5]=.3;await frostLoad();
 assert.equal(el('frostTitle').textContent,'No modeled frost signal');
 assert.equal(el('briefFrost').textContent,'No modeled frost signal · Wet/fog hours limited');
 assert.match(el('frostCoverage').textContent,/fog or precipitation limits assessment/);
 assert.ok(el('frostHours').innerHTML.includes('>Wet/fog</strong>'));
 // Missing input still takes priority over warm-weather wording.
 result.hourly.dew_point_2m[6]=null;await frostLoad();
 assert.equal(el('frostTitle').textContent,'Incomplete frost assessment');
 assert.match(el('frostHours').innerHTML,/data-signal="Missing"/);
 offline=true;await frostLoad();
 assert.equal(el('frostTitle').textContent,'Frost forecast unavailable');
 assert.equal(el('briefFrost').textContent,'Frost forecast unavailable');
 assert.equal(el('frostAirLow').textContent,'—');
 assert(el('frostIcingNote').hidden&&el('frostTimeline').hidden);
})();
`)(assert,f,before,precip);
console.log('Airport outlook: prototype agreement, freezing timestamp, missing observations, icing, station coordinates, and failure UI passed.');

const dry=(ts,t,d,clearCalm=true)=>({ts,t,d,c:clearCalm?12:60,w:clearCalm?1:5,kind:'dry',clearCalm});
const nightRanges=screen.nightRanges(fixture().daily);
const sample=[dry(first,6,-4),dry(first+h,1,-.5),dry(first+2*h,-1,-1.5),dry(first+3*h,-.7,null),dry(first+4*h,-1,-1.4),dry(first+5*h,5,2)];
const view=screen.summarize(sample,nightRanges);
assert.deepEqual(view.marks.map(x=>x.label),['None','Frost','Frost','Missing','Frost','None']);
assert.deepEqual(view.windows,[{start:first+h,end:first+2*h},{start:first+4*h,end:first+4*h}]);
assert.equal(screen.classify(dry(first,1,-.5),[]).label,'None'); // no above-freezing radiative signal in daytime
assert.equal(screen.classify(dry(first,1,1),nightRanges).label,'None'); // no deposition cue with above-freezing dew point
assert.equal(screen.classify({...dry(first,1,-.5),kind:'icing'},nightRanges).label,'Icing');
assert.equal(screen.classify({...dry(first,1,-.5),kind:'wet'},nightRanges).label,'Limited');
assert.equal(screen.summarize([],nightRanges).state,'unavailable');
const wet=(ts,t,d)=>({...dry(ts,t,d),kind:'wet'});
assert.equal(screen.summarize([wet(first,12,10),dry(first+h,13,11)],nightRanges).warmWet,true);
assert.equal(screen.summarize([wet(first,2,-1),dry(first+h,13,11)],nightRanges).warmWet,false);
assert.equal(screen.summarize([wet(first,12,null),dry(first+h,13,11)],nightRanges).warmWet,false);
assert.equal(screen.summarize([wet(first,12,10),dry(first+h,null,11)],nightRanges).warmWet,false);
assert.equal(screen.summarize([wet(first,12,10),{...wet(first+h,12,10),kind:'icing'}],nightRanges).state,'icing');
assert.equal(screen.summarize([wet(first,12,10),dry(first+h,-1,-1.5)],nightRanges).state,'frost');
assert.match(html,/data-frost="24" aria-pressed="true" class="active"/);
assert.match(html,/id="frostPills"[\s\S]*id="frostHours"[\s\S]*id="frostDetails"/);
assert.doesNotMatch(html,/Sample (METAR|data)|id="frostReminder"|Wings don’t read the forecast/);
console.log('Hourly frost: no signal, night cue, separate windows, fog, icing and missing data passed.');
