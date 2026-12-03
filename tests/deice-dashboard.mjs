import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const source = await readFile(new URL('../worker.js', import.meta.url),'utf8');
const {default:worker} = await import('data:application/javascript,'+encodeURIComponent(source));
const request = (upstream,method='GET') => new Request('https://weather.test/api/weather?url='+encodeURIComponent(upstream),{method});
const exact = 'https://aviationweather.gov/api/data/metar?ids=KSDF&format=json&hours=3';

test('route accepts official METAR JSON and leaves current NWS route intact',async(t)=>{
  const calls=[];
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    calls.push({url,accept:options.headers.Accept});
    return new Response('[]',{headers:{'Content-Type':'application/json'}});
  });
  assert.equal((await worker.fetch(request(exact),{})).status,200);
  const current='https://api.weather.gov/stations/KSDF/observations/latest';
  assert.equal((await worker.fetch(request(current),{})).status,200);
  assert.deepEqual(calls,[{url:exact,accept:'application/json'},{url:current,accept:'application/geo+json'}]);
});

test('route rejects broad aviation queries and other paths',async(t)=>{
  const call=t.mock.method(globalThis,'fetch',async()=>new Response('Unexpected'));
  const wrong=[
    exact.replace('ids=KSDF','ids=KSDF,KCVG'),
    exact.replace('hours=3','hours=24'),
    exact.replace('format=json','format=xml'),
    exact+'&ids=KCVG',
    exact.replace('/metar?','/taf?'),
    exact.replace('https:','http:')
  ];
  for (const url of wrong) assert.equal((await worker.fetch(request(url),{})).status,400);
  assert.equal((await worker.fetch(request(exact,'POST'),{})).status,405);
  assert.equal(call.mock.callCount(),0);
});

test('dashboard only exposes hourly/SPECI and daily history',async()=>{
  const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
  assert.match(html,/<title>DE-ICE WEATHER COMMAND<\/title>/);
  assert.doesNotMatch(html,/data-i="5"|interval='5'|report_type',\s*'1'/);
  assert.match(html,/data-i="60"/);
  assert.match(html,/data-i="day"/);
  assert.match(html,/q\.append\('report_type','3'\);q\.append\('report_type','4'\)/);
  assert.match(html,/const REFRESH_INTERVAL=30\*60\*1000/);
  assert.match(html,/class="deice"[\s\S]+id="frostHero"/);
  assert.match(html,/id="radarMap"/);
  const manifest=JSON.parse(await readFile(new URL('../public/manifest.json',import.meta.url),'utf8'));
  assert.equal(manifest.name,'DE-ICE WEATHER COMMAND');
});
