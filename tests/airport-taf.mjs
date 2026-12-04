import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import '../public/airport-taf.js';
const t=globalThis.WCAirportTaf, now=Date.parse('2026-12-05T05:30:00Z');
const h=s=>Date.parse('2026-12-05T'+s+':00Z')/1000;
const snowTaf={
  icaoId:'KSDF',issueTime:'2026-12-05T03:00:00Z',validTimeFrom:h('03:00'),validTimeTo:h('23:59'),
  rawTAF:'TAF KSDF 050300Z 0503/0524 ...',lat:38.17739,lon:-85.73075,
  fcsts:[
    {timeFrom:h('03:00'),timeTo:h('06:00'),visib:'6+',clouds:[{cover:'OVC',base:3500}]},
    {timeFrom:h('06:00'),timeTo:h('12:00'),fcstChange:'FM',wxString:'-SN',visib:4,clouds:[{cover:'OVC',base:1800}]},
    {timeFrom:h('08:00'),timeTo:h('11:00'),fcstChange:'TEMPO',visib:'2',clouds:[{cover:'BKN',base:900}]},
    {timeFrom:h('10:00'),timeTo:h('12:00'),fcstChange:'TEMPO',probability:30,wxString:'-FZRA',visib:'',clouds:[]},
    {timeFrom:h('12:00'),timeTo:h('23:59'),fcstChange:'FM',visib:'6+',clouds:[{cover:'BKN',base:2500}]},
    {timeFrom:h('13:00'),timeBec:h('15:00'),timeTo:h('23:59'),fcstChange:'BECMG',wxString:'NSW',clouds:[]}
  ]
};
const f=(r=[snowTaf],s='KSDF',n=now)=>t.forecast(r,s,n);
const p=f();
assert.equal(p.state,'ready');
assert.deepEqual(p.groups.map(x=>x.kind),['prevailing','prevailing','temporary','probability','prevailing','transition']);
assert.equal(p.groups[1].title,'Light snow');
assert.deepEqual(p.groups[1].facts,['Visibility 4 mi','Ceiling 1,800 ft']);
assert.equal(p.groups[2].label,'Temporary (TEMPO)');
assert.equal(p.groups[3].label,'30% chance · Temporary');
assert.equal(p.groups[3].title,'Light freezing rain');
assert.deepEqual(p.groups[3].facts,[],'conditional visibility/ceiling not invented');
assert.equal(p.groups[5].transitionEnd,h('15:00')*1000);
assert.equal(p.groups[1].hasWinter,true);
assert.equal(p.groups[0].hasWinter,false);
assert.equal(f([snowTaf],'KORD').state,'missing');
assert.equal(f([]).state,'missing');
assert.equal(f([snowTaf],'KSDF',h('23:59')*1000).state,'expired');
assert.equal(f([snowTaf],'KSDF',h('12:00')*1000).groups[0].from,h('12:00')*1000);
assert.equal(f([snowTaf,{...snowTaf,issueTime:'2026-12-05T05:00:00Z',rawTAF:'TAF KSDF 050500Z CNL'}]).state,'cancelled','new cancellation overrides older valid TAF');
assert.equal(f([{...snowTaf,fcsts:[]}]).state,'undecoded');
assert.equal(f([{...snowTaf,remarks:' AMD'}]).amended,true);
assert.match(t.makeClock('America/Kentucky/Louisville').window(h('06:00')*1000,h('12:00')*1000),/01:00–07:00/);
assert.match(t.makeClock('America/Kentucky/Louisville').window(h('03:00')*1000,h('06:00')*1000),/Dec 4 · 22:00 to Dec 5 · 01:00/);
assert.equal(t.makeClock('invalid').zone,'UTC');
assert.equal(t.visibility('9999'),'');
assert.equal(t.visibility('6+'),'over 6 mi');
assert.equal(t.visibility('1 1/2'),'1 1/2 mi');
assert.equal(t.visibility(''),'');
assert.equal(t.describeWx('VCTS'),'thunderstorms nearby');
assert.equal(t.describeWx('-FZDZ BR'),'light freezing drizzle · mist');
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
assert.match(html,/Airport Conditions[\s\S]*id="airportForecast"[\s\S]*Frost Outlook/);
assert.match(html,/data-taf="rawBlock"[\s\S]*<summary>Raw TAF/);
console.log('Airport TAF: valid times, overnight time zone, amendments, TEMPO and PROB, no false values, expiration, and API rendering hooks passed.');
