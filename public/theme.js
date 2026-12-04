(function () {
  'use strict';
  const key='frocast-appearance';
  const choices=new Set(['solar','light','dark','system']);
  const root=document.documentElement;
  const media=window.matchMedia('(prefers-color-scheme: dark)');
  const stored=k=>{try{return window.localStorage.getItem(k)}catch{return null}};
  const save=(k,v)=>{try{window.localStorage.setItem(k,v)}catch{}};
  const defaultPlace={lat:38.17406,lon:-85.7365};
  function coordinates(place){
    return Number.isFinite(place?.lat)&&Math.abs(place.lat)<=90
      &&Number.isFinite(place?.lon)&&Math.abs(place.lon)<=180
      ? {lat:place.lat,lon:place.lon} : defaultPlace;
  }
  const saved=stored(key);
  let choice=choices.has(saved)?saved:'solar', place=defaultPlace, timer;
  try{place=coordinates(JSON.parse(stored('wc3')))}catch{}
  function apply(){
    clearTimeout(timer);
    const now=Date.now();
    const sun=choice==='solar'?window.WCSky?.localDaylight(place,now):null;
    const dark=choice==='solar'&&sun ? !sun.isDay
      : choice==='dark'||((choice==='system'||choice==='solar')&&media.matches);
    if(choice==='solar'){
      // Wake at the boundary, and recheck periodically in case the clock changes.
      const delay=sun?.nextChange>now?sun.nextChange-now:15*60*1000;
      timer=setTimeout(apply,Math.min(15*60*1000,delay));
    }
    const theme=dark?'dark':'light';
    if(root.dataset.theme===theme)return;
    root.dataset.theme=theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',dark?'#171e32':'#f8f7f4');
    window.dispatchEvent(new Event('frocastthemechange'));
  }
  window.WCTheme=Object.freeze({
    setPlace(next){
      place=coordinates(next);
      apply();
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
    apply();
  });
})();
