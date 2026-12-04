import {buildFrostRows,frostHeadline,frostSummarize} from './frost-core.mjs';
import {scheduledShift} from './shift-window.mjs';
const station='KSDF';
const forecastSource='https://api.open-meteo.com/v1/forecast';
const archiveSource='https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py';
export const ENGINE='frocast-frost-47';
export function forecastProjection(data,shift,issued){
 if(!Array.isArray(data?.hourly?.time))return null;
 const rows=buildFrostRows(data.hourly,shift.start);
 const headline=frostHeadline(rows);
 const within=rows.filter(r=>r.ts>=shift.start&&r.ts<shift.end);
 const summary=frostSummarize(within);
 if(!within.length||!within.some(r=>r.level!==null||r.kind==='icing'))return null;
 return {issued,title:headline.title,assessed:summary.known.length,hours:within.length,
   engine:ENGINE,source:'Open-Meteo modeled forecast · KSDF',
   rows:within.map(({ts,t,level,kind,noSignal})=>({ts,airF:t==null?null:Math.round(t*1.8+32),level,kind,noSignal:noSignal===true}))};
}
export async function capturePilotForecast(env,scheduledTime,now=Date.now()){
 const shift=scheduledShift(station,scheduledTime);
 // Never backfill a forecast after the shift is underway; no newer run masquerades as the original.
 if(!env.SHIFT_DB||!shift||now<shift.start||now-shift.start>10*60000)return false;
 const exists=await env.SHIFT_DB.prepare('SELECT 1 FROM shift_forecasts WHERE station=? AND shift_day=?').bind(station,shift.day).first();
 if(exists)return true;
 const q=new URLSearchParams({latitude:'38.17406',longitude:'-85.7365',hourly:'temperature_2m,dew_point_2m,cloud_cover,wind_speed_10m,is_day,precipitation,weather_code',
   timezone:'auto',timeformat:'unixtime',forecast_days:'5',temperature_unit:'celsius',wind_speed_unit:'kmh'});
 const res=await fetch(forecastSource+'?'+q,{signal:AbortSignal.timeout(12000),redirect:'error'});
 if(!res.ok)throw Error('Pilot forecast source unavailable');
 const source=await res.json(),issued=Date.now();
 if(issued-shift.start>10*60000)return false;
 const payload=forecastProjection(source,shift,issued);
 if(!payload)return false;
 await env.SHIFT_DB.prepare('INSERT OR IGNORE INTO shift_forecasts (station,shift_day,issued_at,payload) VALUES (?,?,?,?)')
   .bind(station,shift.day,issued,JSON.stringify(payload)).run();
 return true;
}
const csv=s=>(s.match(/("(?:[^"]|"")*"|[^,]*)(,|$)/g)||[]).filter(Boolean).map(v=>v.replace(/,$/,'').replace(/^"(.*)"$/,'$1').replace(/""/g,'"'));
const number=s=>s&&s!=='M'&&Number.isFinite(+s)?+s:null;
export function parseArchive(text,shift,now){
 const lines=text.trim().split(/\r?\n/).filter(l=>l&&!l.startsWith('#'));
 const col=csv(lines.shift()||'');
 const i=k=>col.indexOf(k);
 if(!['station','valid','metar'].every(k=>i(k)>=0))throw Error('Unexpected archive format');
 const seen=new Set(),rows=[];
 for(const line of lines){
   const c=csv(line),ts=Date.parse((c[i('valid')]||'').replace(' ','T')+'Z'),raw=(c[i('metar')]||'').trim();
   if(c[i('station')]!=='SDF'||!Number.isFinite(ts)||ts<shift.start||ts>=shift.end||ts>now||raw.length>600||!/^((METAR|SPECI) )?KSDF\b/.test(raw))continue;
   const key=ts+'|'+raw;if(seen.has(key))continue;seen.add(key);
   rows.push({ts,airF:number(c[i('tmpf')]),dewF:number(c[i('dwpf')]),windKt:number(c[i('sknt')]),raw});
 }
 return rows.sort((a,b)=>a.ts-b.ts).slice(0,100);
}
const archiveCache=new Map();
export async function reportsFor(shift,now=Date.now()){
 const held=archiveCache.get(shift.day);
 if(held&&held.until>now)return held.promise;
 const promise=(async()=>{
   try{
     const q=new URLSearchParams({station:'SDF',tz:'Etc/UTC',format:'onlycomma',latlon:'no',elev:'no',missing:'M',trace:'T'});
     for(const x of ['tmpf','dwpf','sknt','metar'])q.append('data',x);
     q.append('report_type','3');q.append('report_type','4');
     for(const [n,stamp] of [[1,shift.start],[2,shift.end+86400000]]){
       const d=new Date(stamp);q.set('year'+n,d.getUTCFullYear());q.set('month'+n,1+d.getUTCMonth());q.set('day'+n,d.getUTCDate());
     }
     const r=await fetch(archiveSource+'?'+q,{signal:AbortSignal.timeout(9000),redirect:'error',cf:{cacheTtlByStatus:{200:120,'201-599':-1}}});
     if(!r.ok)throw Error('Archive unavailable');
     return {available:true,rows:parseArchive(await r.text(),shift,now)};
   }catch{return {available:false,rows:[]};}
 })();
 archiveCache.set(shift.day,{until:now+90000,promise});
 if(archiveCache.size>8)archiveCache.delete(archiveCache.keys().next().value);
 return promise;
}
