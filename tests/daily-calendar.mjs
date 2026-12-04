import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const js=await readFile(new URL('../public/daily.js',import.meta.url),'utf8');
const {combine,layout,render,icon}=new Function('const window={};'+js+';return window.WCDaily;')();
const zone='America/Kentucky/Louisville';
const now=Date.parse('2027-01-01T03:45:00Z'); // Still Dec. 31 at the station.
const make=(startTime,isDaytime,temperature,shortForecast='',temperatureUnit='F',pop=null)=>({startTime,isDaytime,temperature,shortForecast,temperatureUnit,probabilityOfPrecipitation:{value:pop}});
const periods=[
 make('2026-12-31T02:00:00-05:00',false,19,'Clear'),
 make('2026-12-31T06:00:00-05:00',true,41,'Mostly Sunny'),
 make('2026-12-31T18:00:00-05:00',false,24,'Clear', 'F',0),
 make('2027-01-01T06:00:00-05:00',true,0,'Light Snow','C',60),
 make('2027-01-02T00:00:00-05:00',false,18,'Partly Cloudy'),
 make('2027-01-03T06:00:00-05:00',true,44,'Rain Showers')
];
const calendar=combine(periods,zone,now);
assert.equal(calendar.today,'2026-12-31');
assert.deepEqual(calendar.days.map(d=>[d.date,d.day?.temp??null,d.night?.temp??null]),[
 ['2026-12-31',41,24],['2027-01-01',32,18],['2027-01-03',44,null]
]);
const [dec,jan]=layout(calendar.days);
assert.equal(dec.label,'December 2026');
assert.equal(dec.cells.length,7);
assert.equal(dec.cells[4].date,'2026-12-31');
assert.equal(jan.label,'January 2027');
assert.equal(jan.cells[5].date,'2027-01-01');
assert.equal(jan.cells[6],null);
assert.equal(jan.cells[7].date,'2027-01-03');
assert.match(icon('Light Snow'),/stroke="#2778ab"/);
assert.match(icon('Rain Showers'),/stroke="#247eb4"/);
const buttons=calendar.days.map(d=>({dataset:{date:d.date},setAttribute(k,v){this[k]=v;}}));
const data={};
const host={querySelector:s=>data[s]??(data[s]={}),querySelectorAll:()=>buttons,contains:b=>buttons.includes(b)};
render(host,periods,zone,now);
assert.match(host.innerHTML,/aria-current="date"/);
assert.match(host.innerHTML,/<span class="daily-low">—<\/span>/);
assert.equal(buttons[0]['aria-pressed'],'true');
assert.equal(data['[data-daily-night]'].textContent,'Night: Clear · 0% precipitation chance');
host.onclick({target:{closest:()=>buttons[1]}});
assert.equal(buttons[0]['aria-pressed'],'false');
assert.equal(buttons[1]['aria-pressed'],'true');
assert.equal(data['[data-daily-day]'].textContent,'Day: Light Snow · 60% precipitation chance');
render(host,[],zone,now);
assert.equal(host.onclick,null);
assert.match(host.innerHTML,/Daily forecast unavailable/);
const page=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
const sw=await readFile(new URL('../public/sw.js',import.meta.url),'utf8');
assert.match(page,/<script src="daily\.js">/);
assert.match(page,/WCDaily\.render\(\$\('daily'\),d\.properties\.periods,p\.timeZone\)/);
assert.match(sw,/\.\/daily\.js/);
console.log('Daily calendar: 22 checks passed');

const {readFileSync}=await import('node:fs');
const markup=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const editorial=readFileSync(new URL('../public/editorial.js',import.meta.url),'utf8');
assert.match(markup,/id="dailyCalendar" aria-pressed="true">Calendar<\/button><button type="button" id="dailyRanges" aria-pressed="false"/);
assert.doesNotMatch(editorial,/dailyRanges['"]\)\.click\(/);
