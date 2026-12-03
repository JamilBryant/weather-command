let homeMetric='temp', nwsZone;
const hourlyTabs=[...document.querySelectorAll('#homeTabs button')];
function syncHourlyTabs(){
  hourlyTabs.forEach(tab=>{
    const active=tab.dataset.m===homeMetric;
    tab.classList.toggle('active',active);
    tab.setAttribute('aria-pressed',String(active));
  });
}
hourlyTabs.forEach(tab=>tab.onclick=()=>{homeMetric=tab.dataset.m;syncHourlyTabs();updateHourlyValues()});
syncHourlyTabs();

function hourCondition(text){
  if (/freezing|sleet|ice pellets/i.test(text)) return 'ice';
  if (/snow|flurr/i.test(text)) return 'snow';
  if (/thunder|rain|shower|drizzle/i.test(text)) return 'rain';
  if (/cloud|fog|overcast/i.test(text)) return 'cloud';
  return text ? 'clear' : 'unknown';
}

const m3HourIcons={
  clear:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2m-15-7 1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  moon:'<path d="M20 15A8 8 0 0 1 9 4a8.5 8.5 0 1 0 11 11ZM17 3v5m-2.5-2.5h5"/>',
  cloud:'<path d="M6 17a4 4 0 0 1-.5-8 6 6 0 0 1 11.5 1.5A3.3 3.3 0 1 1 18 17Z"/>',
  rain:'<path d="M7 15H6a3.5 3.5 0 1 1 .9-6.9 5.5 5.5 0 0 1 10.3 1.1A3 3 0 1 1 18 15h-1M9 17l-1 3m5-4-1 3m5-2-1 3"/>',
  snow:'<path d="M12 3v18M4 7.5l16 9m-16 0 16-9m-11-3 3 3 3-3m-6 15 3-3 3 3"/>',
  ice:'<path d="M12 3c3 5 6 7 6 11a6 6 0 1 1-12 0c0-4 3-6 6-11Zm-2 11h4m-2-2v4"/>',
  unknown:'<path d="M8 12h8"/>'
};
function m3HourIcon(text,night){
  let kind=hourCondition(text.split(/\b(?:then|becoming)\b/i)[0]);
  if(kind==='clear'&&night)kind='moon';
  return '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+m3HourIcons[kind]+'</svg>';
}
function hourValue(p,metric){
  if(metric==='temp'){
    if(!Number.isFinite(p.temperature)||!['F','C'].includes(p.temperatureUnit))return '—';
    return Math.round(p.temperatureUnit==='C'?p.temperature*9/5+32:p.temperature)+'°';
  }
  if(metric==='pop'){
    const chance=p.probabilityOfPrecipitation?.value;
    return Number.isFinite(chance)&&chance>=0&&chance<=100?Math.round(chance)+'%':'—';
  }
  const wind=typeof p.windSpeed==='string'?p.windSpeed.trim():'';
  return /^\d+(?:\s*[-–]\s*\d+)? mph$/i.test(wind) ? [p.windDirection,wind].filter(Boolean).join(' ') : '—';
}

function hourTime(p,zone){
  const date=new Date(p.startTime);
  if(!p.startTime||!Number.isFinite(+date))return 'Time unavailable';
  // Use the airport forecast's time zone so remote viewers see the same local hours.
  try{return new Intl.DateTimeFormat('en-US',{timeZone:zone||'UTC',hour:'numeric'}).format(date)}
  catch{return new Intl.DateTimeFormat('en-US',{timeZone:'UTC',hour:'numeric'}).format(date)}
}
const hourStrip=$('hourly'), hourControls=$('hourScrollControls');
const hourLabels={temp:'temperature in Fahrenheit',pop:'precipitation chance in percent',wind:'wind in miles per hour'};
let renderedHours=[], selectedHour=0;
const hourDetail=$('hourDetail');
const hourWidth=69, hourPlotHeight=55;
function syncSelectedHour(announce=true){
  const row=renderedHours[selectedHour];
  if(!row){hourDetail.hidden=true;return}
  hourStrip.querySelectorAll('.m3-hour-pill').forEach((b,i)=>{
    b.setAttribute('aria-pressed',String(i===selectedHour));
    b.tabIndex=i===selectedHour?0:-1;
  });
  hourDetail.hidden=false;
  if(announce){
    const temp=hourValue(row,'temp'), rain=hourValue(row,'pop'), wind=hourValue(row,'wind');
    const description=typeof row.shortForecast==='string'&&row.shortForecast.trim()?row.shortForecast.trim():'Conditions unavailable';
    hourDetail.textContent=[hourDay(row,nwsZone),hourTime(row,nwsZone),description,temp==='—'?'Temperature unavailable':temp+'F',
      rain==='—'?'Precipitation chance unavailable':rain+' chance of precipitation',wind==='—'?'Wind unavailable':wind].filter(Boolean).join(' · ');
  }
}
function chooseHour(i,focus=false){
  selectedHour=Math.max(0,Math.min(renderedHours.length-1,i));
  syncSelectedHour();updateHourlyPlot();
  if(focus){
    const pill=hourStrip.querySelector('[data-hour-index="'+selectedHour+'"]');
    if(pill){pill.focus({preventScroll:true});pill.scrollIntoView({block:'nearest',inline:'nearest'})}
  }
}
hourStrip.addEventListener('click',e=>{const b=e.target.closest('.m3-hour-pill');if(b)chooseHour(Number(b.dataset.hourIndex))});
hourStrip.addEventListener('keydown',e=>{
  const b=e.target.closest('.m3-hour-pill');if(!b)return;
  const next=({ArrowRight:selectedHour+1,ArrowLeft:selectedHour-1,Home:0,End:renderedHours.length-1})[e.key];
  if(next===undefined)return;
  e.preventDefault();chooseHour(next,true);
});
function updateHourlyValues(){
  if(!renderedHours.length)return;
  const list=hourStrip.querySelector('.hour-list');
  list.setAttribute('aria-label','Forecast: '+hourLabels[homeMetric]);
  list.querySelectorAll('.hour-value').forEach((value,index)=>{value.textContent=hourValue(renderedHours[index],homeMetric)});
  list.querySelectorAll('.m3-hour-secondary').forEach((value,index)=>{
    const p=renderedHours[index];value.textContent=homeMetric==='pop'?hourValue(p,'temp'):hourValue(p,'pop');
  });
  list.dataset.metric=homeMetric;
  updateHourlyPlot();
  void loadHourModels();
}
const hourPrev=$('hourPrev'), hourNext=$('hourNext');
function syncHourlyScroll(){
  const remaining=hourStrip.scrollWidth-hourStrip.clientWidth-hourStrip.scrollLeft;
  hourControls.hidden=!hourStrip.clientWidth || hourStrip.scrollWidth-hourStrip.clientWidth<=2;
  hourPrev.setAttribute('aria-disabled',String(hourStrip.scrollLeft<=2));
  hourNext.setAttribute('aria-disabled',String(remaining<=2));
}
function scrollHours(direction){
  if((direction<0?hourPrev:hourNext).getAttribute('aria-disabled')==='true')return;
  hourStrip.scrollBy({left:direction*Math.floor(hourStrip.clientWidth*.8),
    behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches?'instant':'smooth'});
}
hourPrev.onclick=()=>scrollHours(-1);
hourNext.onclick=()=>scrollHours(1);
hourStrip.addEventListener('scroll',syncHourlyScroll,{passive:true});
window.addEventListener('resize',syncHourlyScroll);
if(window.ResizeObserver)new window.ResizeObserver(syncHourlyScroll).observe(hourStrip);

function resetHourlyStrip(){
  renderedHours=[];
  hourStrip.scrollLeft=0;
  hourStrip.removeAttribute('tabindex');
  hourControls.hidden=true;
  hourPlotLegend.hidden=true;
  selectedHour=0;
  hourDetail.hidden=true;
}
function hourDay(p,zone){
  const stamp=Date.parse(p.startTime);
  if(!Number.isFinite(stamp))return '';
  const format=timeZone=>new Intl.DateTimeFormat('en-US',{timeZone,weekday:'short',month:'short',day:'numeric'}).format(stamp);
  try{return format(zone||'UTC')}catch{return format('UTC')}
}
const hourPlotLegend=$('hourPlotLegend'), hourModelsButton=$('hourModels'), hourModelStatus=$('hourModelStatus');
const hourModelSources=[['ncep_hrrr_conus','NOAA HRRR'],['ncep_gfs_global','NOAA GFS']];
let wantsModels=false, modelGeneration=0, hourModelData=[], modelPlace='', modelChecked=0;

function clearHourModels(){
  modelGeneration++;
  hourModelData=[];
  modelPlace='';
  modelChecked=0;
  hourModelStatus.textContent='';
}

async function loadHourModels(){
  if(!wantsModels||homeMetric!=='temp'||!renderedHours.length)return;
  const place={lat:config.lat,lon:config.lon}, key=place.lat+':'+place.lon;
  if(key===modelPlace && Date.now()-modelChecked<30*60_000)return;
  modelPlace=key;
  modelChecked=Date.now();
  const ticket=++modelGeneration;
  hourModelStatus.textContent='Loading model temperatures…';
  const results=await Promise.all(hourModelSources.map(async ([model,name])=>{
    try{
      const q=new URLSearchParams({latitude:place.lat,longitude:place.lon,models:model,
        hourly:'temperature_2m',temperature_unit:'fahrenheit',timezone:'GMT',timeformat:'unixtime',forecast_days:'3'});
      const {hourly}=await get('https://api.open-meteo.com/v1/forecast?'+q);
      if(!Array.isArray(hourly?.time)||!Array.isArray(hourly.temperature_2m))return null;
      return {name,byHour:new Map(hourly.time.map((t,i)=>[t,hourly.temperature_2m[i]]))};
    }catch{return null;}
  }));
  if(ticket!==modelGeneration)return;
  hourModelData=results.filter(Boolean);
  hourModelStatus.textContent=hourModelData.length?'':'No model lines available';
  updateHourlyPlot();
}

hourModelsButton.onclick=()=>{
  wantsModels=!wantsModels;
  hourModelsButton.setAttribute('aria-pressed',String(wantsModels));
  if(wantsModels&&!hourModelData.length){modelPlace='';modelChecked=0;}
  updateHourlyPlot();
  void loadHourModels();
};

function hourNumber(p,metric){
  if(metric==='temp'){
    if(!Number.isFinite(p.temperature)||!['C','F'].includes(p.temperatureUnit))return null;
    return Math.round(p.temperatureUnit==='C'?p.temperature*9/5+32:p.temperature);
  }
  const chance=p.probabilityOfPrecipitation?.value;
  return Number.isFinite(chance)&&chance>=0&&chance<=100?chance:null;
}

function makeHourPlot(main, alternatives, metric, selected=0, gaps=[]){
  const values=[...main,...alternatives.flatMap(s=>s.values)].filter(Number.isFinite);
  if(!values.length||metric==='wind')return {svg:'',points:[]};
  const low=metric==='pop'?0:Math.min(...values)-2;
  const high=metric==='pop'?100:Math.max(...values)+2;
  const Y=v=>Math.round(45-(v-low)/(high-low)*35);
  const X=i=>i*hourWidth+hourWidth/2;
  const segments=values=>{
    const groups=[];let last=null,group=null;
    values.forEach((v,i)=>{
      if(!Number.isFinite(v)){last=null;return;}
      if(gaps[i])last=null;
      const x=X(i),y=Y(v);
      if(!last){group={d:'M'+x+' '+y,first:x,last:x};groups.push(group)}
      else {const mid=(last.x+x)/2;group.d+='C'+mid+' '+last.y+' '+mid+' '+y+' '+x+' '+y;group.last=x;}
      last={x,y};
    });
    return groups;
  };
  const w=main.length*hourWidth, baseline=hourPlotHeight-4, groups=segments(main);
  const guide='<path class="hour-guide" d="M0 '+baseline+'H'+w+'"/>';
  const fill=groups.filter(g=>g.first!==g.last).map(g=>'<path class="m3-hour-fill" d="'+g.d+'V'+baseline+'H'+g.first+'Z"/>').join('');
  const alt=alternatives.map(s=>'<path class="hour-alt-line" d="'+segments(s.values).map(g=>g.d).join(' ')+'"/>').join('');
  const line='<path class="hour-main-line" d="'+groups.map(g=>g.d).join(' ')+'"/>';
  const marker=Number.isFinite(main[selected])?'<circle class="hour-dot" cx="'+X(selected)+'" cy="'+Y(main[selected])+'" r="4.5"/>':'';
  return {svg:'<svg viewBox="0 0 '+w+' '+hourPlotHeight+'" aria-hidden="true">'+guide+fill+alt+line+marker+'</svg>',
    points:main.map(v=>Number.isFinite(v)?Y(v):null)};
}

function updateHourlyPlot(){
  const panel=hourStrip.querySelector('.hour-board');
  if(!panel)return;
  const mount=panel.querySelector('.hour-graph');
  const main=renderedHours.map(p=>hourNumber(p,homeMetric));
  const alternatives=homeMetric==='temp'&&wantsModels?hourModelData.map(s=>({name:s.name,
    values:renderedHours.map(p=>s.byHour.get(Date.parse(p.startTime)/1000))})).filter(s=>s.values.filter(Number.isFinite).length>1):[];
  const gaps=renderedHours.map((p,i)=>i>0&&Date.parse(p.startTime)-Date.parse(renderedHours[i-1].startTime)!==3600000);
  const {svg}=makeHourPlot(main,alternatives,homeMetric,selectedHour,gaps);
  panel.classList.toggle('has-plot',!!svg);
  mount.innerHTML=svg;
  hourPlotLegend.hidden=!svg;
  hourModelsButton.hidden=homeMetric!=='temp';
  if(homeMetric!=='temp'||!wantsModels)hourModelStatus.textContent='';
  else if(alternatives.length)hourModelStatus.textContent=alternatives.map(s=>s.name).join(' / ')+' · model estimates';
  else if(modelChecked&&!hourModelData.length&&hourModelStatus.textContent!=='Loading model temperatures…')hourModelStatus.textContent='No model lines available';
  else if(hourModelData.length&&!alternatives.length)hourModelStatus.textContent='No matching model hours';
}

function homeChart(){
  const hours=Array.isArray(nwsHours)?nwsHours.filter(p=>p&&(!Number.isFinite(Date.parse(p.endTime))||Date.parse(p.endTime)>Date.now())).slice(0,24):[];
  if(!hours.length){
    hourStrip.textContent='Hourly forecast unavailable.';
    resetHourlyStrip();
    return;
  }
  const lastScroll=hourStrip.scrollLeft, oldTime=renderedHours[selectedHour]?.startTime;
  const refocus=hourStrip.contains(document.activeElement)&&document.activeElement.classList.contains('m3-hour-pill');
  renderedHours=hours;
  selectedHour=Math.max(0,hours.findIndex(p=>p.startTime===oldTime));
  let lastDay='';
  const now=Date.now();
  const rows=hours.map((p,i)=>{
    const description=typeof p.shortForecast==='string'?p.shortForecast.trim():'';
    const start=Date.parse(p.startTime), end=Date.parse(p.endTime);
    const label=i===0&&start<=now&&now<end?'Now':hourTime(p,nwsZone);
    const time=Number.isFinite(start)?'<time datetime="'+esc(p.startTime)+'">'+esc(label)+'</time>':'<span class="hour-no-time">Unknown time</span>';
    const day=hourDay(p,nwsZone), newDay=day&&day!==lastDay;
    if(day)lastDay=day;
    const dateTag=newDay?'<span class="m3-hour-day" aria-hidden="true">'+esc(day)+'</span>':'';
    const pop=hourValue(p,'pop');
    const detail=[day,hourTime(p,nwsZone),description||'Conditions unavailable',hourValue(p,'temp')==='—'?'Temperature unavailable':hourValue(p,'temp')+' Fahrenheit',pop==='—'?'Precipitation chance unavailable':pop+' chance of precipitation',hourValue(p,'wind')].filter(Boolean).join(', ');
    return '<li class="m3-hour-item">'+dateTag+'<button type="button" class="m3-hour-pill" data-hour-index="'+i+'" aria-pressed="false" tabindex="-1" aria-label="'+esc(detail)+'">'+time+
      '<span class="hour-icon" aria-hidden="true">'+m3HourIcon(description,p.isDaytime===false)+'</span><strong class="hour-value">'+esc(hourValue(p,homeMetric))+'</strong><span class="m3-hour-secondary">'+esc(homeMetric==='pop'?hourValue(p,'temp'):pop)+'</span></button></li>';
  });
  hourStrip.innerHTML='<div class="hour-board m3-hour-board"><div class="hour-graph"></div><ol class="hour-list" role="list" data-metric="'+homeMetric+'" aria-label="Forecast: '+hourLabels[homeMetric]+'">'+rows.join('')+'</ol></div>';
  syncSelectedHour();
  updateHourlyPlot();
  void loadHourModels();
  hourStrip.setAttribute('tabindex','0');
  hourStrip.scrollLeft=lastScroll;
  if(refocus)hourStrip.querySelector('[data-hour-index="'+selectedHour+'"]')?.focus({preventScroll:true});
  syncHourlyScroll();
}

let extraGeneration=0;
let skyPlace='',skyZone;
function renderSkyForZone(place,zone){
  if(!zone)return;
  if(window.WCSky?.render($('sunMoon'),place,zone))skyZone=zone;
}

async function extras(){
  const id=++extraGeneration,place={lat:config.lat,lon:config.lon};
  window.WCTheme?.setPlace(place);
  const q=new URLSearchParams({latitude:place.lat,longitude:place.lon,timezone:'auto'});
  const key=place.lat+':'+place.lon;
  if(key!==skyPlace){
    skyPlace=key;
    skyZone=config.timeZone||(config.station==='KSDF'&&config.kind!=='custom'?'America/Kentucky/Louisville':null);
  }
  if(skyZone)renderSkyForZone(place,skyZone);
  else window.WCSky?.clear($('sunMoon'));
  $('airInfo').textContent='Loading…';
  await Promise.all([
    (async()=>{
      try{
        const data=await get('https://api.open-meteo.com/v1/forecast?'+q+'&daily=sunrise,sunset&forecast_days=3&timeformat=unixtime');
        if(id!==extraGeneration)return;
        window.WCTheme?.setSolar(place,data);
        if(data?.timezone)renderSkyForZone(place,data.timezone);
        else if(!skyZone)window.WCSky?.clear($('sunMoon'),'Local time zone is unavailable.');
      }catch{if(id===extraGeneration&&!skyZone)window.WCSky?.clear($('sunMoon'),'Local time zone is unavailable.')}
    })(),
    (async()=>{
      try{
        const data=await get('https://air-quality-api.open-meteo.com/v1/air-quality?'+q+'&current=us_aqi');
        const n=data.current.us_aqi;
        if(id===extraGeneration)$('airInfo').textContent=n==null?'AQI unavailable':n+' AQI · '+(n<=50?'Good':n<=100?'Moderate':n<=150?'Unhealthy for sensitive groups':n<=200?'Unhealthy':n<=300?'Very unhealthy':'Hazardous');
      }catch{if(id===extraGeneration)$('airInfo').textContent='AQI unavailable'}
    })()
  ]);
}
