let homeMetric='temp', nwsZone, hourlyExpanded=false;
const hourlyTabs=[...document.querySelectorAll('#homeTabs button')];
function syncHourlyTabs(){
  hourlyTabs.forEach(tab=>{
    const active=tab.dataset.m===homeMetric;
    tab.classList.toggle('active',active);
    tab.setAttribute('aria-pressed',String(active));
  });
}
hourlyTabs.forEach(tab=>tab.onclick=()=>{homeMetric=tab.dataset.m;syncHourlyTabs();homeChart()});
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
function homeChart(){
  const hours=Array.isArray(nwsHours)?nwsHours.filter(p=>p&&(!Number.isFinite(Date.parse(p.endTime))||Date.parse(p.endTime)>Date.now())).slice(0,24):[];
  const toggle=$('hourlyToggle');
  toggle.hidden=hours.length<=5;
  $('hourly').textContent='';
  if(!hours.length){$('hourly').textContent='Hourly forecast unavailable.';return}
  const rows=hours.map(p=>{
    const description=typeof p.shortForecast==='string'?p.shortForecast.trim():'';
    const time=p.startTime&&Number.isFinite(Date.parse(p.startTime))
      ? `<time datetime="${esc(p.startTime)}">${esc(hourTime(p,nwsZone))}</time>`
      : '<span class="hour-no-time">Time unavailable</span>';
    return `<li class="hour-row" data-sky="${hourCondition(description)}">${time}<span class="hour-condition"><span class="hour-icon" aria-hidden="true">${description?(window.WCDaily?.icon(description,p.isDaytime===false)||''):''}</span><span>${esc(description||'Conditions unavailable')}</span></span><strong class="hour-value">${esc(hourValue(p,homeMetric))}</strong></li>`;
  });
  $('hourly').innerHTML=`<ol class="hour-list" aria-label="Local time at selected location, ${{temp:'temperature in Fahrenheit',pop:'precipitation chance in percent',wind:'wind in miles per hour'}[homeMetric]}">${rows.slice(0,5).join('')}</ol><ol class="hour-list" id="hourlyMore" start="6"${hourlyExpanded?'':' hidden'} aria-label="Later forecast hours">${rows.slice(5).join('')}</ol>`;
  syncHourlyToggle();
}
function syncHourlyToggle(){
  $('hourlyToggle').setAttribute('aria-expanded',String(hourlyExpanded));
  $('hourlyToggle').textContent=hourlyExpanded?'Show fewer hours':'Show all hours';
}
$('hourlyToggle').onclick=()=>{
  hourlyExpanded=!hourlyExpanded;
  if($('hourlyMore'))$('hourlyMore').hidden=!hourlyExpanded;
  syncHourlyToggle();
};

let extraGeneration=0;
async function extras(){
  const id=++extraGeneration,place={lat:config.lat,lon:config.lon};
  window.WCTheme?.setPlace(place);
  const q=new URLSearchParams({latitude:place.lat,longitude:place.lon,timezone:'auto'});
  $('sunInfo').textContent=$('airInfo').textContent='Loading…';
  await Promise.all([
    (async()=>{
      try{
        const data=await get('https://api.open-meteo.com/v1/forecast?'+q+'&daily=sunrise,sunset&forecast_days=3&timeformat=unixtime');
        if(id!==extraGeneration)return;
        const times=window.WCTheme?.setSolar(place,data);
        $('sunInfo').textContent=times?'Sunrise '+times.sunrise+' · Sunset '+times.sunset+' (local)':'Sun data unavailable';
      }catch{if(id===extraGeneration)$('sunInfo').textContent='Sun data unavailable'}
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
