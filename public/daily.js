(function(root){
  'use strict';
  const hourMs = 3600000;
  const utcDay = d => new Date(d+'T12:00:00Z');
  const shift = (d,n) => new Date(+utcDay(d)+n*24*hourMs).toISOString().slice(0,10);
  const escape = x => String(x??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  function todayAt(zone,now){
    const parts=tz=>Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(x=>[x.type,x.value]));
    let p;try{p=parts(zone||'UTC')}catch{p=parts('UTC')}
    return [p.year,p.month,p.day].join('-');
  }
  function combine(periods,zone,now=Date.now()){
    const today=todayAt(zone,now);
    const days=new Map();
    const ordered=(Array.isArray(periods)?periods:[]).filter(p=>p&&Number.isFinite(Date.parse(p.startTime))).sort((a,b)=>Date.parse(a.startTime)-Date.parse(b.startTime));
    for(const p of ordered){
      const match=/^(\d{4}-\d{2}-\d{2})T(\d{2}):/.exec(p.startTime);
      if(!match||typeof p.isDaytime!=='boolean'||!Number.isFinite(+utcDay(match[1])))continue;
      // NWS local timestamps place a night period starting after midnight with the previous evening.
      const date=!p.isDaytime&&Number(match[2])<12?shift(match[1],-1):match[1];
      if(date<today)continue;
      const temp=Number.isFinite(p.temperature)?p.temperatureUnit==='F'?p.temperature:p.temperatureUnit==='C'?p.temperature*9/5+32:null:null;
      const pop=p.probabilityOfPrecipitation?.value;
      const weather={temp,short:typeof p.shortForecast==='string'?p.shortForecast.trim():'',pop:Number.isFinite(pop)&&pop>=0&&pop<=100?pop:null};
      const item=days.get(date)||{date,day:null,night:null};
      const slot=p.isDaytime?'day':'night';
      if(!item[slot])item[slot]=weather;
      days.set(date,item);
    }
    return {today,days:[...days.values()].sort((a,b)=>a.date.localeCompare(b.date))};
  }
  function layout(days){
    const months=new Map();
    for(const day of days){
      const key=day.date.slice(0,7);
      if(!months.has(key))months.set(key,[]);
      months.get(key).push(day);
    }
    return [...months].map(([key,rows])=>{
      const first=rows[0].date,last=rows.at(-1).date;
      const start=shift(first,-utcDay(first).getUTCDay()), end=shift(last,6-utcDay(last).getUTCDay());
      const byDate=new Map(rows.map(d=>[d.date,d]));
      const cells=[];
      for(let date=start;date<=end;date=shift(date,1))cells.push(byDate.get(date)||null);
      return {key,label:utcDay(first).toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'}),cells};
    });
  }
  const svg=(elements)=>'<svg viewBox="0 0 48 42" width="48" height="42" aria-hidden="true" focusable="false">'+elements+'</svg>';
  const sun='<g stroke="#c8720a" stroke-width="2.1" stroke-linecap="round"><path d="M24 4v4m0 25v4M7 20h4m26 0h4M12 8l3 3m18 18 3 3m0-24-3 3M15 29l-3 3"/><circle cx="24" cy="20" r="10" fill="#ffc44e" stroke="#c57512"/></g>';
  const cloud='<path d="M13 31a7 7 0 0 1-1-14 11 11 0 0 1 21 1h2a6.5 6.5 0 0 1 0 13Z" fill="#c2dbea" stroke="#6388a4" stroke-width="1.25"/><path d="M12 27h24" stroke="#effaff" stroke-width="2" opacity=".35" stroke-linecap="round"/>';
  const moon='<path d="M29 7a14 14 0 1 0 11 20 14 14 0 0 1-11-20Z" fill="#d69a2a"/><path d="M36 8v8m-4-4h8" stroke="#916711" stroke-width="1.8" stroke-linecap="round"/>';
  const wet='<path d="m16 31-2 6m11-6-2 6m11-6-2 6" stroke="#247eb4" stroke-width="2.8" stroke-linecap="round"/>';
  const flakes='<path d="M15 32v7m-3.5-3.5h7m7-3.5v7m-3.5-3.5h7m7-3.5v7m-3.5-3.5h7" stroke="#2778ab" stroke-width="1.5" stroke-linecap="round"/>';
  function icon(text,night){
    const s=text.toLowerCase().split(/\b(?:then|becoming)\b/)[0];
    if(/thunder/.test(s))return svg(cloud+'<path d="m25 23-8 11h7l-2 7 11-12h-7l3-6Z" fill="#ffc94d"/>');
    if(/freezing|sleet|wintry|snow/.test(s))return svg('<g transform="translate(0 -3)">'+cloud+'</g>'+flakes);
    if(/rain|showers|drizzle/.test(s))return svg('<g transform="translate(0 -4)">'+cloud+'</g>'+wet);
    if(/fog|haze|smoke/.test(s))return svg('<g transform="translate(0 -4)">'+cloud+'</g><path d="M10 32h28m-23 5h18" stroke="#6692ad" stroke-width="2" stroke-linecap="round"/>');
    if(/partly|mostly (sunny|clear)/.test(s))return svg('<g transform="translate(-3 -4) scale(.82)">'+(night?moon:sun)+'</g><g transform="translate(8 7) scale(.8)">'+cloud+'</g>');
    if(/overcast|cloudy/.test(s))return svg(cloud);
    if(/clear|sunny/.test(s))return svg(night?moon:sun);
    return svg('<path d="M16 22h16" stroke="#7090ac" stroke-width="2" stroke-linecap="round"/>');
  }
  const degrees=n=>Number.isFinite(n)?Math.round(n)+'°':'—';
  const usable=d=>d.day?.short?d.day:d.night?.short?d.night:null;
  const dateText=(day,options)=>utcDay(day.date).toLocaleDateString('en-US',{...options,timeZone:'UTC'});
  function cell(item,today){
    if(!item)return '<span class="daily-blank" aria-hidden="true"></span>';
    const w=usable(item),isToday=item.date===today;
    const info=[dateText(item,{weekday:'long',month:'long',day:'numeric'}),w?.short,'High '+degrees(item.day?.temp),'Low '+degrees(item.night?.temp)].filter(Boolean).join(', ');
    return '<button type="button" class="daily-cell" data-date="'+item.date+'" aria-label="'+escape(info)+'" aria-pressed="false"'+(isToday?' aria-current="date"':'')+'><time datetime="'+item.date+'">'+Number(item.date.slice(-2))+'</time>'+icon(w?.short||'',w===item.night)+'<span class="daily-high">'+degrees(item.day?.temp)+'</span><span class="daily-low">'+degrees(item.night?.temp)+'</span></button>';
  }
  function describe(p){
    if(!p)return 'Not available';
    return [p.short||'Condition not available',p.pop===null?'':p.pop+'% precipitation chance'].filter(Boolean).join(' · ');
  }
  const dailyState=new WeakMap();
  function rangeList(days,today){
    const temps=days.flatMap(d=>[d.day?.temp,d.night?.temp]).filter(Number.isFinite);
    const min=Math.min(...temps),span=Math.max(1,Math.max(...temps)-min);
    return '<div class="daily-range-list">'+days.map(d=>{
      const high=d.day?.temp,low=d.night?.temp,w=usable(d);
      const name=d.date===today?'Today':dateText(d,{weekday:'short'})+' '+Number(d.date.slice(-2));
      const caption=[dateText(d,{weekday:'long',month:'long',day:'numeric'}),w?.short,
        'High '+degrees(high),'Low '+degrees(low)].filter(Boolean).join(', ');
      const len=Number.isFinite(low)&&Number.isFinite(high)?
        '<i style="left:'+((Math.min(low,high)-min)*100/span).toFixed(2)+'%;width:'+(Math.abs(high-low)*100/span).toFixed(2)+'%"></i>':'';
      return '<button type="button" class="daily-range-row" data-date="'+d.date+'" aria-pressed="false" aria-label="'+escape(caption)+'">'+
        '<span>'+escape(name)+'</span>'+icon(w?.short||'',w===d.night)+'<span class="daily-range-low">'+degrees(low)+'</span>'+
        '<span class="daily-range-track" aria-hidden="true">'+len+'</span><span class="daily-range-high">'+degrees(high)+'</span></button>';
    }).join('')+'</div>';
  }
  function setMode(host,mode){
    const state=dailyState.get(host)||{mode:'calendar',periods:[],zone:undefined};
    dailyState.set(host,{...state,mode:mode==='ranges'?'ranges':'calendar'});
    if(Array.isArray(state.periods)&&state.periods.length)render(host,state.periods,state.zone,state.now);
  }
  function render(host, periods, zone, now=Date.now()){
    if(!host)return;
    const mode=dailyState.get(host)?.mode||'calendar';
    dailyState.set(host,{mode,periods,zone,now});
    const prior=host.querySelector?.('[aria-pressed="true"]')?.dataset?.date;
    const {today,days}=combine(periods,zone,now);
    if(!days.length){host.innerHTML='<p class="daily-empty">Daily forecast unavailable.</p>';host.onclick=null;return;}
    const weekdays=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
    host.innerHTML=(mode==='ranges'?rangeList(days,today):layout(days).map(group=>'<div class="daily-month"><h3>'+escape(group.label)+'</h3><div class="daily-weekdays" aria-hidden="true">'+weekdays.map(w=>'<span>'+w+'</span>').join('')+'</div><div class="daily-grid">'+group.cells.map(d=>cell(d,today)).join('')+'</div></div>').join(''))+'<div class="daily-selection" aria-live="polite"><strong data-daily-detail></strong><span data-daily-day></span><span data-daily-night></span></div>';
    const select=date=>{
      const d=days.find(x=>x.date===date);
      if(!d)return;
      host.querySelectorAll('button[data-date]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.date===date)));
      host.querySelector('[data-daily-detail]').textContent=dateText(d,{weekday:'long',month:'short',day:'numeric'});
      host.querySelector('[data-daily-day]').textContent='Day: '+describe(d.day);
      host.querySelector('[data-daily-night]').textContent='Night: '+describe(d.night);
    };
    host.onclick=event=>{const b=event.target.closest?.('button[data-date]');if(b&&host.contains(b))select(b.dataset.date);};
    select((days.find(d=>d.date===prior)||days.find(d=>d.date===today)||days[0]).date);
  }
  function clear(host){
    const mode=dailyState.get(host)?.mode||'calendar';
    dailyState.set(host,{mode,periods:[]});
    host.onclick=null;
  }
  root.WCDaily={combine,layout,render,icon,setMode,clear};
})(typeof window==='object'?window:globalThis);
