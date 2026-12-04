/* KSDF pilot shift boundaries and allowed report fields. */
const MIN=60000, HOUR=60*MIN;
export const gateways=Object.freeze({KSDF:Object.freeze({zone:'America/Kentucky/Louisville',from:'19:00',until:'06:00'})});
const clocks=new Map();
function fields(ts,zone){
 if(!clocks.has(zone))clocks.set(zone,new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}));
 return Object.fromEntries(clocks.get(zone).formatToParts(ts).filter(x=>x.type!=='literal').map(x=>[x.type,x.value]));
}
const key=f=>f.year+'-'+f.month+'-'+f.day+'T'+f.hour+':'+f.minute;
const dateOnly=f=>f.year+'-'+f.month+'-'+f.day;
function following(day,shiftDays){
 return new Date(Date.parse(day+'T12:00:00Z')+shiftDays*24*HOUR).toISOString().slice(0,10);
}
/* Probe offsets around the date, then round-trip candidate instants. DST folds return two options instead of choosing silently. */
export function localCandidates(local,zone){
 if(typeof local!=='string'||!/^[1-9]\d{3}-\d\d-\d\dT\d\d:\d\d$/.test(local))return [];
 const nominal=Date.parse(local+'Z'); if(!Number.isFinite(nominal))return [];
 const offsets=new Set();
 for(const h of [-36,-24,-12,0,12,24,36]){
   const probe=nominal+h*HOUR;
   offsets.add(Date.parse(key(fields(probe,zone))+'Z')-probe);
 }
 return [...offsets].map(offset=>nominal-offset).filter(ts=>key(fields(ts,zone))===local).sort((a,b)=>a-b);
}
export function shiftFor(station,ts){
 if(!Object.hasOwn(gateways,station)||!Number.isFinite(ts))return null;
 const {zone,from,until}=gateways[station], f=fields(ts,zone), date=dateOnly(f), time=f.hour+':'+f.minute;
 if(time>=until&&time<from)return null;
 const day=time<until?following(date,-1):date;
 const start=localCandidates(day+'T'+from,zone),end=localCandidates(following(day,1)+'T'+until,zone);
 return start.length===1&&end.length===1&&ts>=start[0]&&ts<end[0]?{station,day,zone,start:start[0],end:end[0]}:null;
}
const surfaceTypes=new Set(['wing','fuselage','tail','other-aircraft-exterior']);
const results=new Set(['frost-observed','checked-none-seen']);
export function validateReport(input,now=Date.now()){
 if(!input||Object.getPrototypeOf(input)!==Object.prototype)return null;
 const keys=['station','surface','result','observedAt'];
 if(Object.keys(input).length!==keys.length||!keys.every(k=>Object.hasOwn(input,k)))return null;
 const {station,surface,result,observedAt}=input;
 if(!Object.hasOwn(gateways,station)||!surfaceTypes.has(surface)||!results.has(result)||!Number.isSafeInteger(observedAt))return null;
 if(observedAt>now||observedAt<now-7*864e5)return null;
 const shift=shiftFor(station,observedAt);
 return shift?{station,surface,result,observedAt,shift}:null;
}

export function recentShifts(station, now=Date.now(), days=7){
 if(!Object.hasOwn(gateways,station)||!Number.isFinite(now))return [];
 const {zone,from,until}=gateways[station], current=fields(now,zone);
 const date=dateOnly(current), clock=current.hour+':'+current.minute;
 const newest=clock>=from?date:following(date,-1);
 return Array.from({length:days},(_,i)=>{
   const day=following(newest,-i);
   const [start]=localCandidates(day+'T'+from,zone),[end]=localCandidates(following(day,1)+'T'+until,zone);
   return {station,day,zone,start,end,state:now<end?'in-progress':'complete'};
 });
}

export function scheduledShift(station,scheduledTime){
 const shift=recentShifts(station,scheduledTime,1)[0];
 return shift&&scheduledTime>=shift.start&&scheduledTime<shift.start+MIN?shift:null;
}
