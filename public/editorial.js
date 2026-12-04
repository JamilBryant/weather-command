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
  function art(kind,mode){
    if(mode==='night'&&(kind==='night'||kind==='night-cloud')){
      const cloudy=kind==='night-cloud';
      const accents='<path d="M43 172q77-76 177-24m-150 37q57-47 134-34m-8-86v14m-7-7h14M82 68v12m-6-6h12" opacity=".4"/><circle cx="161" cy="55" r="2.2" fill="currentColor" stroke="none" opacity=".55"/>';
      const moon=cloudy?'M129 126a37 37 0 0 1-3-60c-3 22 8 40 29 47':'M153 73c-11 23 0 47 24 57-10 24-40 35-64 23-22-11-29-37-18-56 12-22 34-30 58-24Z';
      const cloud=cloudy?'<path d="M112 159a17 17 0 1 1 0-34c7-17 31-20 43-4a20 20 0 1 1 17 38Z" stroke-width="3"/>':'';
      id('materialArt').innerHTML='<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><g>'+accents+'</g><path d="'+moon+'" stroke-width="3"/>'+cloud+'</g>';
      return;
    }

    if(mode==='day'&&(kind==='sunny'||kind==='sun-cloud'||kind==='cloud')){
      const sky='<path d="M48 158q69-69 167-38m-144 58q56-46 119-38" opacity=".38"/>';
      const sun=kind==='cloud'?'':kind==='sunny'?'<circle cx="141" cy="106" r="37"/>':'<path d="M92 122a34 34 0 1 1 65-17"/>';
      const rays=kind==='cloud'?'':'<path d="M125 51v-13m-38 30-9-9m-7 40H58m104-29 9-9" opacity=".76"/>';
      const cloud=kind==='sunny'?'':'<path d="M101 157a18 18 0 1 1 0-36c7-17 31-20 43-5a21 21 0 1 1 16 41Z"/>';
      id('materialArt').innerHTML='<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.8">'+sky+sun+rays+cloud+'</g>';
      return;
    }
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
    const classified=classify(weather,mode==='night');
    const cloudy=weather?.status==='fresh'&&(/cloud|overcast/i.test(weather.textDescription||'')||/\b(?:FEW|SCT|BKN|OVC)\d{3}\b/.test(weather.rawMessage||''));
    const partly=weather?.status==='fresh'&&/partly|mostly sunny|scattered/i.test(weather.textDescription||'');
    const kind=classified==='night'&&cloudy?'night-cloud':
      mode==='day'&&partly&&(classified==='sunny'||classified==='cloud')?'sun-cloud':classified;
    const key=mode+':'+kind;
    if(key!==seen){
      seen=key;
      // The existing Deice and radar detail styles key on this attribute.
      root.dataset.material=mode;
      root.dataset.weatherInk=kind;
      art(kind,mode);
      document.querySelector('meta[name=theme-color]')?.setAttribute('content',getComputedStyle(root).getPropertyValue('--paper').trim());
    }
    const zone=window.WCEditorialZone||Intl.DateTimeFormat().resolvedOptions().timeZone;
    try{id('deskDate').textContent=new Intl.DateTimeFormat('en-US',{timeZone:zone,weekday:'long',month:'short',day:'numeric'}).format(new Date());}catch{}
  }
  window.FrocastMaterial=Object.freeze({
    observe(report){weather=report;apply()},
    classify
  });
  window.addEventListener('frocasteditorialzone',apply);
  window.addEventListener('frocastthemechange',()=>{seen=null;apply()});
  function place(){id('heroPlace').textContent=id('location').textContent;apply()}
  new MutationObserver(place).observe(id('location'),{childList:true,characterData:true,subtree:true});place();
  apply();
})();
