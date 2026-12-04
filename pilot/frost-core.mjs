/* Keep this core identical to the one shipped in Deice Mode. Parity is tested. */
const val=x=>x==null||x===''||x==='M'||!Number.isFinite(+x)?null:+x;
function frostPointC(d) {
  if (!Number.isFinite(d) || d < -90 || d > 0) return null;
  const a = 17.62 * d / (243.12 + d);
  return 272.62 * a / (22.46 - a);
}
function frostScreen(t, d, c, w, day, p, code, endingCode) {
  const unavailable = (why, kind = 'missing') => ({level:null, why, kind, cooling:null});
  if ([56,57,66,67].includes(endingCode)) return unavailable('Freezing drizzle or freezing rain forecast; separate icing hazard', 'icing');
  if (code === 48) return unavailable('Rime-depositing fog forecast; separate icing hazard', 'icing');
  if (code === 45 && Number.isFinite(t) && t <= 0)
    return unavailable('Fog with air at or below freezing; separate icing concern', 'icing');
  if (code === 45) return unavailable('Fog forecast; this radiational frost screen does not assess fog', 'weather');
  if ((Number.isFinite(endingCode) && endingCode >= 51) || (Number.isFinite(p) && p > 0))
    return unavailable('Precipitation forecast; this screen does not assess precipitation icing', 'weather');
  if (Number.isFinite(code) && code >= 51)
    return unavailable('Precipitation reported by the model before this hour; start-of-hour fog status unavailable', 'weather');
  if (![t,d,c,w,day,p,code,endingCode].every(Number.isFinite) || d < -90 || d > t + 0.5 ||
      c < 0 || c > 100 || w < 0 || p < 0 || ![0,1].includes(day) || ![0,1,2,3].includes(code))
    return unavailable('Missing or inconsistent forecast inputs');
  const point = frostPointC(d);
  // Above-freezing dew point can mean liquid dew before freezing; it is not a subfreezing frost point.
  const cooling = Math.max(0, t - (point ?? 0));
  const night = day === 0;
  const high = night && point !== null && c <= 35 && w <= 10 && t <= 4 && cooling <= 3;
  const moderate = night && c <= 70 && w <= 18 && t <= 8 && cooling <= 6;
  const level = high ? 2 : moderate ? 1 : 0;
  const why = high ? 'Clearer skies and lighter winds; only modest cooling to the frost point needed'
    : moderate && point === null ? 'Dew point above freezing; wet surfaces could freeze if they cool enough'
    : moderate ? 'Some conditions favor overnight cooling toward the frost point'
    : day === 1 ? 'Daylight hour; frost already present or cold-soaked surfaces are not assessed'
    : 'Conditions less favorable for new radiational frost; frost is not excluded';
  // Distinguish a clearly unfavourable *radiational* frost forecast from ordinary low potential.
  // Keep borderline temperatures and any fog/precipitation out of the no-signal category.
  const noSignal=night&&level===0&&(t>=9||(t>=6&&c>=85));
  return {level, why:noSignal?'Air stays well above freezing under the modeled conditions; no radiational frost signal':why,
    kind:'assessed', cooling:point === null ? null : cooling, noSignal};
}
function frostSummarize(rows) {
  const known = rows.filter(x => x.level !== null);
  const peak = known.length ? Math.max(...known.map(x => x.level)) : null;
  const unassessed = rows.length - known.length;
  const hazards = rows.filter(x => x.kind === 'icing');
  const windows = [];
  for (const x of rows) {
    if (x.level !== 2) continue;
    const last = windows.at(-1);
    if (last && last[1] === x.ts) last[1] = x.ts + 3600000;
    else windows.push([x.ts, x.ts + 3600000]);
  }
  return {known, peak, unassessed, hazards, windows};
}
function buildFrostRows(h, now) {
  const keys = ['temperature_2m','dew_point_2m','cloud_cover','wind_speed_10m','is_day','weather_code'];
  const start = Math.floor(now / 3600000) * 3600000;
  const source = new Map();
  for (const [i, seconds] of h.time.entries()) {
    if (Number.isFinite(seconds) && !source.has(seconds * 1000)) source.set(seconds * 1000, i);
  }
  return Array.from({length:72}, (_, hour) => {
    const ts = start + hour * 3600000;
    const i = source.get(ts);
    const [t,d,c,w,day,code] = keys.map(key => val(h[key]?.[i]));
    // Precipitation amounts and precipitation weather codes describe the preceding hour.
    const end = source.get(ts + 3600000);
    const p = val(h.precipitation?.[end]);
    const endingCode = val(h.weather_code?.[end]);
    return {ts,t,d,c,w,day,fp:frostPointC(d),...frostScreen(t,d,c,w,day,p,code,endingCode)};
  });
}
function frostOvernight(rows){
  if(!rows.length)return {hours:[],complete:false};
  // At night, use what remains before morning; by day, use the next overnight window.
  // A gap before or during the window prevents a confident no-signal headline.
  const start=rows.findIndex(r=>r.day===0);
  if(start<0)return {hours:[],complete:false};
  const following=rows.findIndex((r,i)=>i>start&&r.day===1);
  const hours=rows.slice(start,following<0?undefined:following);
  const complete=following>start&&rows.slice(0,start).every(r=>r.day===1)&&
    hours.every((r,i)=>r.day===0&&r.level!==null&&(i===0||r.ts===hours[i-1].ts+3600000))&&
    rows[following].ts===hours.at(-1).ts+3600000;
  return {hours,complete};
}
function frostHeadline(rows){
  const night=frostOvernight(rows);
  const {peak,unassessed}=frostSummarize(night.hours);
  if(night.complete&&night.hours.every(r=>r.noSignal))
    return {title:'No modeled frost signal',state:'none',night};
  if(peak===2)return {title:'High frost potential',state:'high',night};
  if(peak===1)return {title:'Moderate frost potential',state:'moderate',night};
  if(!night.complete||unassessed)
    return {title:rows.some(r=>r.level!==null)?'Incomplete outlook':'Outlook unavailable',state:'unknown',night};
  return {title:'Low frost potential',state:'low',night};
}
export {buildFrostRows,frostHeadline,frostSummarize};
