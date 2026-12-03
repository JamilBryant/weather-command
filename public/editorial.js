(() => {
  'use strict';
  const root=document.documentElement, id=s=>document.getElementById(s);
  let weather=null, seen=null;
  function classify(obs,dark){
    if (obs?.status!=='fresh') return dark?'night':'cloud';
    const desc=(obs.textDescription||'').toLowerCase(), wx=(obs.weatherText||'').toUpperCase();
    if(/snow|flurr|ice pellets|sleet/.test(desc)||/(?:^|[ ,])[-+]?(?:SH|BLSN|DR)?(?:SN|SG|PL)(?:[A-Z]{2})*(?:$|[ ,])/.test(wx))return 'snow';
    if(/rain|shower|drizzle|thunder/.test(desc)||/(?:^|[ ,])[-+]?(?:SH|TS|FZ)?(?:RA|DZ|TS)(?:[A-Z]{2})*(?:$|[ ,])/.test(wx))return 'rain';
    if(dark)return 'night';
    if(/clear|sunny|fair/.test(desc)||/\b(?:CLR|SKC|CAVOK|NSC|NCD)\b/.test(obs.rawMessage||''))return 'sunny';
    return 'cloud';
  }
  function art(kind){
    const disc='<circle cx="139" cy="114" r="57" fill="var(--tint)"/>';
    const ring='<g fill="none" stroke="var(--line)" stroke-width="1.2"><circle cx="139" cy="114" r="86" stroke-dasharray="1 5"/><path d="M130 27h18m-9-9v18M43 114h17m-8-8v16m175-8h-9"/></g>';
    const cloud='<path d="M84 136c-15 0-27-11-27-25s11-25 27-25c6-19 23-31 42-31 23 0 40 15 44 37 3-1 6-2 10-2 13 0 25 11 25 24s-11 22-24 22Z" fill="var(--paper)" stroke="var(--chart)" stroke-width="2.8" stroke-linejoin="round"/>';
    const mark={
      sunny:'<circle cx="139" cy="114" r="33" fill="var(--chart)"/><g stroke="var(--chart)" stroke-width="2.8" stroke-linecap="round"><path d="M139 64v-9m0 109v9M89 114H80m109 0h9m-94-36-7-7m78 78 7 7M104 150l-7 7m78-79 7-7"/></g>',
      rain:cloud+'<path d="m97 151-9 18m28-18-9 18m28-18-9 18m28-18-9 18" fill="none" stroke="var(--chart)" stroke-width="3" stroke-linecap="round"/>',
      night:'<path d="M164 66c-12 27 2 54 25 60-10 23-34 36-60 29-24-7-39-32-32-56 7-24 33-42 67-33Z" fill="var(--chart)"/><path d="M182 72v24m-12-12h24m-83 78v12m-6-6h12" stroke="var(--chart)" stroke-width="2.5" stroke-linecap="round"/>',
      cloud:cloud+'<path d="M75 153h77m-53 14h62" stroke="var(--chart)" stroke-width="2" stroke-linecap="round"/>',
      snow:cloud+'<path d="M98 148v18m-8-14 16 10m-16 0 16-10m25-4v18m-8-14 16 10m-16 0 16-10m25-4v18m-8-14 16 10m-16 0 16-10" stroke="var(--chart)" stroke-width="1.7" stroke-linecap="round"/>'
    };
    id('materialArt').innerHTML='<g>'+disc+ring+mark[kind]+'</g>';
  }
  function apply(){
    const mode=root.dataset.theme==='dark'?'night':'day';
    const kind=classify(weather,mode==='night');
    const key=mode+':'+kind;
    if(key!==seen){
      seen=key;
      // The existing Deice and radar detail styles key on this attribute.
      root.dataset.material=mode;
      root.dataset.weatherInk=kind;
      art(kind);
      document.querySelector('meta[name=theme-color]')?.setAttribute('content',getComputedStyle(root).getPropertyValue('--paper').trim());
    }
    const zone=window.WCEditorialZone||Intl.DateTimeFormat().resolvedOptions().timeZone;
    try{id('deskDate').textContent=new Intl.DateTimeFormat('en-US',{timeZone:zone,weekday:'long',month:'short',day:'numeric'}).format(new Date());}catch{}
  }
  const num=(v,n=0)=>Number.isFinite(v)?v.toFixed(n):null;
  function updateMetrics(r,icao){
    const host=id('m3MetricsGrid'), stamp=id('m3MetricsStamp');
    stamp.textContent=icao+' · '+(r.status==='fresh'?'Latest airport observation':r.status==='stale'?'Last report · stale':'No usable airport observation');
    host.replaceChildren();
    const dp=num(r.dewpointF), humidity=num(r.humidityPct), vis=num(r.visibilityMi,1), pressure=num(r.altimeterInHg,2);
    const ws=num(r.windSpeedKt), dir=r.windVariable?'Variable':Number.isFinite(r.windDirectionDeg)?Math.round(r.windDirectionDeg)+'°':'Direction unavailable';
    const wind=ws==null?'Unavailable':Number(ws)===0?'Calm':ws+' kt';
    const items=[
      ['Wind',wind,Number(ws)===0&&ws!==null?'No sustained wind':dir],
      ['Humidity',humidity==null?'Unavailable':humidity+'%',dp==null?'Dew point unavailable':'Dew point '+dp+'°F'],
      ['Visibility',vis==null?'Unavailable':vis+(r.visibilityAtLeast?'+':'')+' mi','Reported visibility'],
      ['Altimeter',pressure==null?'Unavailable':pressure+' inHg','Airport pressure setting']
    ];
    items.forEach(([label,val,note],i)=>{
      const tile=document.createElement('article');tile.className='m3-metric';
      const small=document.createElement('small'),strong=document.createElement('b'),span=document.createElement('span');
      small.textContent=label;strong.textContent=val;span.textContent=note;tile.append(small,strong,span);
      if(i===0&&Number.isFinite(r.windDirectionDeg)&&Number(ws)>0){
        const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');svg.setAttribute('viewBox','0 0 32 32');svg.setAttribute('aria-hidden','true');svg.setAttribute('data-wind','');p.setAttribute('d','M16 4 24 26 16 21 8 26Z');p.setAttribute('fill','currentColor');svg.style.transform='rotate('+r.windDirectionDeg+'deg)';svg.append(p);tile.append(svg);
      }
      if(i===1&&humidity!=null){const fluid=document.createElement('div'),fill=document.createElement('i');fluid.className='fluid';fluid.setAttribute('aria-hidden','true');fill.style.height=humidity+'%';fluid.append(fill);tile.append(fluid)}
      host.append(tile);
    });
  }
  window.FrocastMaterial=Object.freeze({
    observe(report,icao){weather=report;updateMetrics(report,icao);apply()},
    classify
  });
  window.addEventListener('frocasteditorialzone',apply);
  window.addEventListener('frocastthemechange',()=>{seen=null;apply()});
  function place(){id('heroPlace').textContent=id('location').textContent;apply()}
  new MutationObserver(place).observe(id('location'),{childList:true,characterData:true,subtree:true});place();
  id('dailyRanges').click();
  apply();
})();
