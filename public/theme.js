(function () {
  'use strict';
  const key='frocast-appearance', solarKey='frocast-solar-v1';
  const choices=new Set(['solar','light','dark','system']);
  const root=document.documentElement;
  const media=window.matchMedia('(prefers-color-scheme: dark)');
  const stored=k=>{try{return window.localStorage.getItem(k)}catch{return null}};
  const save=(k,v)=>{try{window.localStorage.setItem(k,v)}catch{}};
  function placeKey(place){
    return Number.isFinite(place?.lat)&&Number.isFinite(place?.lon)
      ? place.lat.toFixed(4)+','+place.lon.toFixed(4) : '38.1741,-85.7365';
  }
  const saved=stored(key);
  let choice=choices.has(saved)?saved:'solar', place=placeKey(), schedule=null, timer;
  try{
    place=placeKey(JSON.parse(stored('wc3')));
    const cache=JSON.parse(stored(solarKey));
    if(cache?.place===place)schedule=cache.schedule;
  }catch{}
  function dateKey(ms,zone){
    const pieces=new Intl.DateTimeFormat('en-US',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(ms);
    return ['year','month','day'].map(t=>pieces.find(p=>p.type===t)?.value).join('-');
  }
  function solarData(data){
    const zone=data?.timezone, rise=data?.daily?.sunrise, set=data?.daily?.sunset;
    if(typeof zone!=='string'||!Array.isArray(rise)||!Array.isArray(set))return null;
    const days=[];
    for(let i=0;i<Math.min(rise.length,set.length,4);i++){
      if(!Number.isFinite(rise[i])||!Number.isFinite(set[i])||rise[i]>=set[i]||set[i]-rise[i]>=86400)continue;
      const dawn=rise[i]*1000,dusk=set[i]*1000;
      try{const date=dateKey(dawn,zone);if(date===dateKey(dusk,zone))days.push({date,dawn,dusk})}catch{}
    }
    return days.length?{zone,days}:null;
  }
  function currentDay(data, now=Date.now()){
    try{
      if(!Array.isArray(data?.days))return null;
      const date=dateKey(now,data.zone);
      return data.days.find(d=>d?.date===date&&Number.isFinite(d.dawn)&&Number.isFinite(d.dusk)&&d.dusk>d.dawn)||null;
    }catch{return null}
  }
  function apply(){
    clearTimeout(timer);
    const now=Date.now(), day=choice==='solar'?currentDay(schedule,now):null;
    let dark=choice==='dark'||((choice==='system'||choice==='solar')&&media.matches);
    if(day)dark=now<day.dawn||now>=day.dusk;
    if(choice==='solar'){
      // A short recheck also catches clock changes and stale cached data.
      const cutoff=day&&[day.dawn,day.dusk].find(t=>t>now);
      timer=setTimeout(apply,Math.min(15*60*1000,cutoff?cutoff-now:15*60*1000));
    }
    const theme=dark?'dark':'light';
    if(root.dataset.theme===theme)return;
    root.dataset.theme=theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',dark?'#101720':'#fafaf9');
    window.dispatchEvent(new Event('frocastthemechange'));
  }
  window.WCTheme=Object.freeze({
    setPlace(next){
      const id=placeKey(next);
      if(id===place)return;
      place=id;schedule=null;
      try{const cached=JSON.parse(stored(solarKey));if(cached?.place===place)schedule=cached.schedule}catch{}
      apply();
    },
    setSolar(next,data) {
      const fresh=solarData(data);
      if(fresh&&placeKey(next)===place){schedule=fresh;save(solarKey,JSON.stringify({place,schedule:fresh}));apply()}
      const day=currentDay(fresh);
      if(!day)return null;
      const format=new Intl.DateTimeFormat('en-US',{timeZone:fresh.zone,hour:'numeric',minute:'2-digit'});
      return {sunrise:format.format(day.dawn),sunset:format.format(day.dusk)};
    }
  });
  apply();
  const onSystem=()=>{if(choice==='system'||choice==='solar')apply()};
  if(media.addEventListener)media.addEventListener('change',onSystem);
  else media.addListener?.(onSystem);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)apply()});
  window.addEventListener('pageshow',apply);
  document.addEventListener('DOMContentLoaded',()=>{
    const control=document.getElementById('appearanceMode');
    if(!control)return;
    control.value=choice;
    control.addEventListener('change',()=>{
      if(!choices.has(control.value))return;
      choice=control.value;save(key,choice);apply();
    });
  });
})();
