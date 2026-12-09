/* Shared planning projection for live Deice Mode and new shift snapshots.
   Atmospheric forecast only. Never an aircraft surface or cold-soak assessment. */
(function (root) {
  'use strict';
  const H=3600000, ENGINE='airport-frost-0.1-planning';
  const URL='https://api.open-meteo.com/v1/forecast';
  const num=(x,a,b)=>typeof x==='number'&&Number.isFinite(x)&&x>=a&&x<=b?x:null;
  const fmtCode=x=>[0,1,2,3,45,48,51,53,55,56,57,61,63,65,66,67,71,73,75,77,80,81,82,85,86,95,96,99].includes(x)?x:null;
  const freezing=x=>[56,57,66,67].includes(x);
  const floorHour=(t,phase)=>Math.floor((t-phase)/H)*H+phase;
  const ceilHour=(t,phase)=>-Math.floor((phase-t)/H)*H+phase;
  function forecastUrl(lat,lon) {
    if(num(lat,-90,90)===null||num(lon,-180,180)===null)throw Error('Invalid forecast coordinates');
    return URL+'?'+new URLSearchParams({latitude:lat,longitude:lon,
      hourly:'temperature_2m,dew_point_2m,cloud_cover,wind_speed_10m,precipitation,weather_code',
      daily:'sunrise,sunset',timezone:'auto',timeformat:'unixtime',past_days:1,forecast_days:5,temperature_unit:'celsius',wind_speed_unit:'ms'});
  }
  function weather(t,code,precip,endCode){
    if(code===48||(code===45&&t!==null&&t<=0)||freezing(endCode))return 'icing';
    if(code===null||precip===null||endCode===null)return 'missing';
    if(code===45||code>=51||endCode>=51||precip>0)return 'wet';
    return 'dry';
  }
  function rawRows(h,first,count){
    const source=new Map();
    for(const [i,s] of h.time.entries()){
      if(Number.isFinite(s)&&!source.has(s*1000))source.set(s*1000,i);
    }
    return Array.from({length:count},(_,i)=>{
      const ts=first+i*H,j=source.get(ts),end=source.get(ts+H);
      const t=num(h.temperature_2m?.[j],-65,65);
      let d=num(h.dew_point_2m?.[j],-75,45);
      if(t!==null&&d!==null)d=d>t+.5?null:Math.min(t,d);
      const c=num(h.cloud_cover?.[j],0,100),w=num(h.wind_speed_10m?.[j],0,50);
      // Cloud/fog are instantaneous, precipitation amounts and codes describe the preceding hour.
      const kind=weather(t,fmtCode(h.weather_code?.[j]),num(h.precipitation?.[end],0,250),fmtCode(h.weather_code?.[end]));
      return {ts,t,d,c,w,kind,clearCalm:kind==='dry'&&t!==null&&c!==null&&w!==null&&c<=35&&w<=3};
    });
  }
  function nightWindow(daily,now){
    if(!Array.isArray(daily?.sunset)||!Array.isArray(daily?.sunrise))return null;
    for(let i=0;i<daily.sunset.length-1;i++){
      const s=daily.sunset[i],e=daily.sunrise[i+1];
      if(!Number.isFinite(s)||!Number.isFinite(e))continue;
      const start=s*1000,end=e*1000;
      if(end>now&&start<now+48*H&&end>start&&end-start<23*H)return {start,end};
    }
    return null;
  }
  function evaluateNight(rows,{start,end},now){
    // Anchor to the actual forecast hour grid, including airports with fractional UTC offsets.
    const phase=rows[0]?.ts%H||0;
    const nightFirst=ceilHour(start,phase),first=Math.max(floorHour(now,phase),nightFirst);
    const expected=Math.max(0,Math.ceil((end-first)/H));
    const source=new Map(rows.map(r=>[r.ts,r]));
    const hours=Array.from({length:expected},(_,i)=>source.get(first+i*H)||{
      ts:first+i*H,t:null,d:null,c:null,w:null,kind:'missing',clearCalm:false});
    const temps=hours.filter(r=>r.t!==null);
    const complete=expected>0&&temps.length===expected;
    const remaining=now>start, late=first>nightFirst;
    const min=complete?Math.min(...temps.map(r=>r.t)):null;
    let freeze=null, freezeStatus=null, checked=0;
    for(const row of hours){
      if(row.t===null)break;
      checked++;
      if(row.t<=0){freeze=row.ts;freezeStatus=checked===1?(late?'at-first-remaining-sample':'at-first-night-sample'):'first-modeled-freezing-hour';break;}
    }
    const icing=hours.find(r=>r.kind==='icing')||null;
    const favorable=hours.filter(r=>r.clearCalm).length;
    const windy=hours.filter(r=>r.kind==='dry'&&r.t!==null&&r.w!==null&&r.w>=5).length;
    const radiational=favorable>=3&&favorable>=expected*.6;
    const windyCold=windy>=3&&windy>=expected*.6&&min!==null&&min<=0;
    const missingWeather=hours.filter(r=>r.kind==='missing').length;
    const drivers=[];
    if(icing)drivers.push('Freezing fog or freezing precipitation is flagged separately from frost.');
    if(radiational)drivers.push('Several overnight hours have lighter winds and clearer skies.');
    if(windyCold)drivers.push('Cold, windy air is modeled; an arriving cold air mass is not confirmed.');
    if(!complete||missingWeather)drivers.push('Some forecast inputs are missing. No missing hours are filled in.');
    if(hours.some(r=>r.kind==='wet'))drivers.push('Fog or precipitation can prevent assessment of radiational cooling.');
    const title=icing?'Separate icing concern':radiational?'Radiational cooling favored':windyCold?'Cold, windy conditions':
      !complete||missingWeather?'Incomplete overnight forecast':hours.every(r=>r.kind==='wet')?'Fog or precipitation limits outlook':'Overnight weather outlook';
    return {title,start,end,expected,hours,complete,remaining,covered:temps.length,min,freeze,freezeStatus,icing,drivers,
      aircraftFrost:null,coldSoak:'not_assessed'};
  }
  function project(data,now){
    if(!Number.isFinite(now)||!Array.isArray(data?.hourly?.time)||data.hourly.time.length===0)
      throw Error('Hourly forecast missing');
    const zone=typeof data.timezone==='string'?data.timezone:'UTC';
    try{new Intl.DateTimeFormat('en-US',{timeZone:zone});}catch{throw Error('Invalid forecast timezone');}
    const firstSample=data.hourly.time.find(Number.isFinite);
    if(firstSample===undefined)throw Error('Hourly forecast timestamps missing');
    const phase=(firstSample*1000)%H;
    const rows=rawRows(data.hourly,floorHour(now,phase),72);
    const window=nightWindow(data.daily,now);
    const night=window?evaluateNight(rows,window,now):null;
    return {rows,night,zone,engine:ENGINE};
  }
  root.WCAirportFrost=Object.freeze({forecastUrl,rawRows,evaluateNight,project,ENGINE});
})(globalThis);
