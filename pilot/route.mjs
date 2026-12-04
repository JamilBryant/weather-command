import {verifyAccess} from './access.mjs';
import {localCandidates,validateReport,recentShifts} from './shift-window.mjs';
import {reportsFor} from './data.mjs';
import {page} from './page.mjs';
const host='thefrocast.com', station='KSDF', zone='America/Kentucky/Louisville';
const headers={
 'Cache-Control':'private, no-store, max-age=0',
 'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY',
 'Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow',
 'Content-Security-Policy':"default-src 'none'; connect-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"
};
const json=(body,status=200)=>Response.json(body,{status,headers});
const err=(error,status)=>json({error},status);
async function smallBody(request){
 const reader=request.body?.getReader();
 if(!reader)throw Error('Missing report payload');
 const decoder=new TextDecoder();let n=0,s='';
 while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>1200){await reader.cancel();throw Error('Report too long');}s+=decoder.decode(value,{stream:true});}
 return JSON.parse(s+decoder.decode());
}
export async function pilotRoute(request,env){
 const u=new URL(request.url),action=u.searchParams.get('action');
 if(u.hostname!==host||u.protocol!=='https:'||u.pathname!=='/pilot/deice')return err('Not found',404);
 if(!await verifyAccess(request.headers.get('Cf-Access-Jwt-Assertion'),{issuer:env.PILOT_ISSUER,audience:env.PILOT_AUDIENCE}))return err('Private pilot. Sign in with an approved account.',403);
 if(!env.SHIFT_DB)return err('Pilot storage is not available yet.',503);
 if(request.method==='GET'&&!action)return new Response(page,{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
 const now=Date.now(),shifts=recentShifts(station,now);
 try{
  if(request.method==='GET'&&action==='replay'){
   const day=u.searchParams.get('day')||shifts[0]?.day, shift=shifts.find(x=>x.day===day);
   if(!shift)return err('Select a shift from the last seven days.',400);
   const [file,checks,metar]=await Promise.all([
    env.SHIFT_DB.prepare('SELECT payload FROM shift_forecasts WHERE station=? AND shift_day=?').bind(station,day).first(),
    env.SHIFT_DB.prepare('SELECT observed_at,surface,result FROM surface_checks WHERE station=? AND shift_day=? ORDER BY observed_at LIMIT 100').bind(station,day).all(),
    reportsFor(shift,now)
   ]);
   return json({shift,shifts,forecast:file?JSON.parse(file.payload):null,checks:checks.results,metar});
  }
  if(request.method==='POST'&&action==='log'){
   if(request.headers.get('Origin')!=='https://'+host||request.headers.get('X-Frocast-Pilot')!=='1'||!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type')||''))return err('Submit this form from the pilot page.',403);
   let body;try{body=await smallBody(request);}catch{return err('Enter a valid surface check.',400);}
   if(!body||Object.getPrototypeOf(body)!==Object.prototype||Object.keys(body).some(k=>!['local','surface','result','occurrence'].includes(k)))return err('Enter a valid surface check.',400);
   const candidates=localCandidates(body.local,zone);
   if(!candidates.length)return err('That local date or time is not valid in Louisville.',400);
   if(candidates.length===2&&!['first','second'].includes(body.occurrence))return json({error:'That hour occurred twice. Choose which one you checked.',code:'repeated_hour'},409);
   const observedAt=candidates[body.occurrence==='second'&&candidates.length===2?1:0];
   const report=validateReport({station,surface:body.surface,result:body.result,observedAt},now);
   if(!report||!shifts.some(s=>s.day===report.shift.day))return err('Use a past time during a KSDF pilot shift (19:00–06:00 local) in the last seven days.',422);
   const count=await env.SHIFT_DB.prepare('SELECT COUNT(*) AS n FROM surface_checks WHERE station=? AND shift_day=?').bind(station,report.shift.day).first();
   if(count?.n>=100)return err('This pilot shift has reached its report limit.',429);
   const recorded=await env.SHIFT_DB.prepare('INSERT OR IGNORE INTO surface_checks (id,station,shift_day,observed_at,received_at,surface,result) VALUES (?,?,?,?,?,?,?)')
      .bind(crypto.randomUUID(),station,report.shift.day,observedAt,now,report.surface,report.result).run();
   return json({saved:true,day:report.shift.day,duplicate:recorded.meta.changes===0},recorded.meta.changes===0?200:201);
  }
  return err('Not found',404);
 }catch{return err('Pilot data is temporarily unavailable. Nothing was confirmed saved.',503);}
}
