import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {localCandidates,recentShifts,scheduledShift,shiftFor,validateReport} from '../pilot/shift-window.mjs';
import {forecastProjection,parseArchive} from '../pilot/data.mjs';
import {pilotRoute} from '../pilot/route.mjs';
import {page} from '../pilot/page.mjs';

const t=s=>Date.parse(s), zone='America/Kentucky/Louisville', now=t('2026-12-04T08:00Z');
assert.equal(localCandidates('2027-03-14T02:15',zone).length,0);
assert.equal(localCandidates('2027-11-07T01:15',zone).length,2);
const shift=recentShifts('KSDF',now)[0];
assert.equal(shift.day,'2026-12-03');
assert.equal(shift.state,'in-progress');
assert.equal(recentShifts('KSDF',t('2026-12-04T14:00Z'))[0].state,'complete');
assert.equal(shiftFor('KSDF',shift.end),null);
assert.equal(scheduledShift('KSDF',shift.start)?.day,shift.day);
assert.equal(scheduledShift('KSDF',shift.start-3600000),null);
assert.equal(scheduledShift('KSDF',t('2026-07-05T23:00Z'))?.day,'2026-07-05');
const spring=shiftFor('KSDF',t('2027-03-14T08:00Z')),fall=shiftFor('KSDF',t('2027-11-07T08:00Z'));
assert.equal((spring.end-spring.start)/3600000,10);
assert.equal((fall.end-fall.start)/3600000,12);
const record={station:'KSDF',surface:'wing',result:'checked-none-seen',observedAt:now};
assert(validateReport(record,now));
assert.equal(validateReport({...record,aircraft:'not allowed'},now),null);
assert.equal(validateReport({...record,station:'KONT'},now),null);
assert.equal(validateReport(record,now-1000),null);

const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
assert.match(html,/airport-frost\.js/);
const core=globalThis.WCAirportFrost;
assert.match(core.ENGINE,/airport-frost/);
assert.match(html,/#deiceModeTitle|id="deiceModeTitle"/);
const sample={hourly:{time:[0,1,2].map(i=>shift.start/1000+i*3600),
 temperature_2m:[1,1,1],dew_point_2m:[-2,-2,-2],cloud_cover:[10,10,10],wind_speed_10m:[5,5,5],is_day:[0,0,0],precipitation:[0,0,0],weather_code:[0,0,0]}};
const projection=forecastProjection(sample,shift,shift.start);
assert.equal(projection.assessed,3);
assert.equal(projection.basis,'airport-air');
assert.equal(projection.engine,core.ENGINE);
assert.equal(projection.hours,11);
assert.equal(projection.rows[2].kind,'missing');
assert.equal(forecastProjection({},shift,shift.start),null);

const raw='METAR KSDF 040459Z 27005KT 10SM CLR 0302 A3002';
const parsed=parseArchive('station,valid,tmpf,dwpf,sknt,metar\nSDF,2026-12-04 00:59,37.4,M,5,'+raw+'\nSDF,2026-12-04 00:59,37.4,M,5,'+raw+'\nCVG,2026-12-04 01:59,40,30,7,KCVG 040159Z 27005KT',shift,now);
assert.equal(parsed.length,1);
assert.deepEqual([parsed[0].airF,parsed[0].dewF,parsed[0].raw],[37.4,null,raw]);
new Function(page.match(/<script>([\s\S]+)<\/script>/)[1]);

const issuer='https://fixture-team.cloudflareaccess.com', audience='a'.repeat(64);
const secureKey=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:Uint8Array.of(1,0,1),hash:'SHA-256'},true,['sign','verify']);
const jwk=await crypto.subtle.exportKey('jwk',secureKey.publicKey);
const b64=v=>Buffer.from(v).toString('base64url');
async function sign(overrides={}){
 const time=Math.floor(Date.now()/1000);
 const header=b64(JSON.stringify({alg:'RS256',kid:'fixture-key'}));
 const claim=b64(JSON.stringify({iss:issuer,aud:[audience],iat:time-10,exp:time+600,sub:'test-user',email:'owner@example.invalid',...overrides}));
 return header+'.'+claim+'.'+b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',secureKey.privateKey,Buffer.from(header+'.'+claim)));
}
const original=globalThis.fetch;let writes=0;
globalThis.fetch=async url=>String(url).endsWith('/cdn-cgi/access/certs')?Response.json({keys:[{...jwk,kid:'fixture-key'}]}):new Response('station,valid,tmpf,dwpf,sknt,metar\n');
const env={PILOT_ISSUER:issuer,PILOT_AUDIENCE:audience,SHIFT_DB:{prepare(sql){return {bind(){return {first:async()=>null,all:async()=>({results:[]}),run:async()=>{writes++;return {meta:{changes:1}}}}}}}}};
try{
 const make=(url,token,options={})=>new Request(url,{...options,headers:{...(token?{'Cf-Access-Jwt-Assertion':token}:{}),...options.headers}});
 const route='https://thefrocast.com/pilot/deice';
 const auth=await sign();
 assert.equal((await pilotRoute(make(route),env)).status,403);
 assert.equal((await pilotRoute(make(route,await sign({aud:['b'.repeat(64)]})),env)).status,403);
 assert.equal((await pilotRoute(make('https://worker.example.invalid/pilot/deice',auth),env)).status,404);
 const privatePage=await pilotRoute(make(route,auth),env);
 assert.equal(privatePage.status,200);
 assert.match(privatePage.headers.get('cache-control'),/no-store/);
 assert.match(await privatePage.text(),/PRIVATE KSDF PILOT/);
 const replay=await pilotRoute(make(route+'?action=replay',auth),env);
 const data=await replay.json();
 assert.equal(data.forecast,null);
 assert.equal(data.checks.length,0);
 const post={method:'POST',headers:{Origin:'https://wrong.example.invalid','X-Frocast-Pilot':'1','Content-Type':'application/json'},body:'{}'};
 assert.equal((await pilotRoute(make(route+'?action=log',auth,post),env)).status,403);
 const formatter=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'});
 const past=recentShifts('KSDF',Date.now())[1];
 const local=past.day+'T21:00';
 const valid={...post,headers:{...post.headers,Origin:'https://thefrocast.com'},body:JSON.stringify({local,surface:'wing',result:'frost-observed'})};
 assert.equal((await pilotRoute(make(route+'?action=log',null,valid),env)).status,403);
 assert.equal((await pilotRoute(make(route+'?action=log',auth,valid),env)).status,201);
 assert.equal(writes,1);
}finally{globalThis.fetch=original;}
console.log('Shift boundaries, forecast parity, METAR parsing, Access scope, private responses and report submission passed.');
