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
let renderedHours=[];
function updateHourlyValues(){
  if(!renderedHours.length)return;
  const list=hourStrip.querySelector('.hour-list');
  list.setAttribute('aria-label','Forecast: '+hourLabels[homeMetric]);
  list.querySelectorAll('.hour-value').forEach((value,index)=>{value.textContent=hourValue(renderedHours[index],homeMetric)});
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
  hourRiskKey.hidden=true;
}
function hourDay(p,zone){
  const stamp=Date.parse(p.startTime);
  if(!Number.isFinite(stamp))return '';
  const format=timeZone=>new Intl.DateTimeFormat('en-US',{timeZone,weekday:'short',month:'short',day:'numeric'}).format(stamp);
  try{return format(zone||'UTC')}catch{return format('UTC')}
}
const hourRiskKey=$('hourRiskKey'), hourPlotLegend=$('hourPlotLegend'), hourModelsButton=$('hourModels'), hourModelStatus=$('hourModelStatus');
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

function hourPart(p,zone){
  const stamp=Date.parse(p.startTime);
  if(!Number.isFinite(stamp))return '';
  const getHour=timeZone=>+new Intl.DateTimeFormat('en-US',{timeZone,hour:'numeric',hourCycle:'h23'}).format(stamp);
  let hour;
  try{hour=getHour(zone||'UTC')}catch{hour=getHour('UTC')}
  return hour>=6&&hour<12?'Morning':hour>=12&&hour<18?'Afternoon':hour>=18?'Evening':'Overnight';
}

function makeHourPlot(main, alternatives, metric){
  const values=[...main,...alternatives.flatMap(s=>s.values)].filter(Number.isFinite);
  if(!values.length||metric==='wind')return {svg:'',points:[]};
  const low=metric==='pop'?0:Math.min(...values)-2;
  const high=metric==='pop'?100:Math.max(...values)+2;
  const Y=v=>Math.round(94-(v-low)/(high-low)*69);
  const X=i=>i*64+32;
  const segments=points=>{
    let d='',open=false;
    points.forEach((v,i)=>{
      if(!Number.isFinite(v)){open=false;return;}
      d+=(open?'L':'M')+X(i)+' '+Y(v)+' ';
      open=true;
    });
    return d.trim();
  };
  const w=main.length*64;
  const guides=[32,64,96].map(y=>`<path class="hour-guide" d="M0 ${y}H${w}"/>`).join('');
  const alt=alternatives.map(s=>`<path class="hour-alt-line" d="${segments(s.values)}"/>`).join('');
  const line=`<path class="hour-main-line" d="${segments(main)}"/>`;
  const dots=main.map((v,i)=>Number.isFinite(v)?`<circle class="hour-dot" cx="${X(i)}" cy="${Y(v)}" r="3.7"/>`:'').join('');
  return {svg:`<svg viewBox="0 0 ${w} 109" preserveAspectRatio="none" aria-hidden="true">${guides}${alt}${line}${dots}</svg>`,
    points:main.map(v=>Number.isFinite(v)?Y(v):null)};
}

function updateHourlyPlot(){
  const panel=hourStrip.querySelector('.hour-board');
  if(!panel)return;
  const mount=panel.querySelector('.hour-graph');
  const main=renderedHours.map(p=>hourNumber(p,homeMetric));
  const alternatives=homeMetric==='temp'&&wantsModels?hourModelData.map(s=>({name:s.name,
    values:renderedHours.map(p=>s.byHour.get(Date.parse(p.startTime)/1000))})).filter(s=>s.values.filter(Number.isFinite).length>1):[];
  const {svg,points}=makeHourPlot(main,alternatives,homeMetric);
  panel.classList.toggle('has-plot',!!svg);
  mount.innerHTML=svg;
  panel.querySelectorAll('.hour-value').forEach((v,i)=>{
    if(Number.isFinite(points[i]))v.style.setProperty('--reading-y',Math.max(9,points[i]-22)+'px');
    else v.style.removeProperty('--reading-y');
  });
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
  const lastScroll=hourStrip.scrollLeft;
  renderedHours=hours;
  let lastDay='',lastPart='';
  const rows=hours.map(p=>{
    const description=typeof p.shortForecast==='string'?p.shortForecast.trim():'';
    const time=p.startTime&&Number.isFinite(Date.parse(p.startTime))
      ? `<time datetime="${esc(p.startTime)}">${esc(hourTime(p,nwsZone))}</time>`
      : '<span class="hour-no-time">Unknown time</span>';
    const day=hourDay(p,nwsZone), newDay=day&&day!==lastDay;
    if(day)lastDay=day;
    const part=hourPart(p,nwsZone), newPart=part&&(part!==lastPart||newDay);
    if(part)lastPart=part;
    const pop=hourNumber(p,'pop');
    const risk=pop===null?'unknown':pop===0?'zero':pop<25?'low':pop<60?'medium':'high';
    return `<li class="hour-cell" data-sky="${hourCondition(description)}"${newPart?' data-part-start':''} title="${esc(description||'Conditions unavailable')}">${newDay?`<span class="hour-date">${esc(day)}</span>`:'<span class="hour-date" aria-hidden="true"></span>'}${newPart?`<span class="hour-part">${esc(part)}</span>`:'<span class="hour-part" aria-hidden="true"></span>'}<span class="hour-risk" data-risk="${risk}" aria-hidden="true"></span><span class="hour-icon" aria-hidden="true">${description?(window.WCDaily?.icon(description,p.isDaytime===false)||''):''}</span><strong class="hour-value">${esc(hourValue(p,homeMetric))}</strong>${time}<span class="hour-condition">${esc(description||'Conditions unavailable')}</span></li>`;
  });
  hourStrip.innerHTML=`<div class="hour-board"><div class="hour-graph"></div><ol class="hour-list" role="list" aria-label="Forecast: ${hourLabels[homeMetric]}">${rows.join('')}</ol></div>`;
  updateHourlyPlot();
  void loadHourModels();
  hourRiskKey.hidden=false;
  hourStrip.setAttribute('tabindex','0');
  hourStrip.scrollLeft=lastScroll;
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
