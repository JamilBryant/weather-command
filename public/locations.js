(function (root) {
  'use strict';
  const airportPattern=/^K[A-Z0-9]{3}$/;
  const official='https://aviationweather.gov/api/data/';
  const geocoder='https://geocoding-api.open-meteo.com/v1/search';
  const storageKey='frocast-places-v1';
  const radiusMiles=75;
  const states='AL:Alabama|AZ:Arizona|AR:Arkansas|CA:California|CO:Colorado|CT:Connecticut|DE:Delaware|DC:District of Columbia|FL:Florida|GA:Georgia|ID:Idaho|IL:Illinois|IN:Indiana|IA:Iowa|KS:Kansas|KY:Kentucky|LA:Louisiana|ME:Maine|MD:Maryland|MA:Massachusetts|MI:Michigan|MN:Minnesota|MS:Mississippi|MO:Missouri|MT:Montana|NE:Nebraska|NV:Nevada|NH:New Hampshire|NJ:New Jersey|NM:New Mexico|NY:New York|NC:North Carolina|ND:North Dakota|OH:Ohio|OK:Oklahoma|OR:Oregon|PA:Pennsylvania|RI:Rhode Island|SC:South Carolina|SD:South Dakota|TN:Tennessee|TX:Texas|UT:Utah|VT:Vermont|VA:Virginia|WA:Washington|WV:West Virginia|WI:Wisconsin|WY:Wyoming'.split('|').map(s=>s.split(':'));
  const coordinates=(lat,lon)=>Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180;
  const lower48=(lat,lon)=>coordinates(lat,lon)&&lat>=24&&lat<=50&&lon>=-125&&lon<=-66;
  const clean=(s,max=96)=>typeof s==='string'?s.trim().slice(0,max):'';
  function validSaved(p){
    if(!p||!coordinates(p.lat,p.lon)||!airportPattern.test(p.station)||!clean(p.name))return null;
    const out={name:clean(p.name),lat:p.lat,lon:p.lon,station:p.station};
    if(coordinates(p.stationLat,p.stationLon)){out.stationLat=p.stationLat;out.stationLon=p.stationLon}
    if(Number.isFinite(p.stationMiles)&&p.stationMiles>=0)out.stationMiles=p.stationMiles;
    if(clean(p.timeZone))out.timeZone=clean(p.timeZone);
    if(p.kind==='city'||p.kind==='airport'||p.kind==='custom'||p.kind==='device')out.kind=p.kind;
    return out;
  }
  const placeKey=p=>[p.lat.toFixed(4),p.lon.toFixed(4),p.station].join('|');
  function readSaved(store){
    try{
      const arr=JSON.parse(store.getItem(storageKey)||'[]');
      return Array.isArray(arr)?arr.map(validSaved).filter(Boolean).slice(0,20):[];
    }catch{return []}
  }
  function remember(p,store){
    const place=validSaved(p);
    if(!place||place.kind==='device')return;
    const next=[place,...readSaved(store).filter(item=>placeKey(item)!==placeKey(place))].slice(0,20);
    try{store.setItem(storageKey,JSON.stringify(next))}catch{}
  }
  function miles(a,b){
    const rad=d=>d*Math.PI/180;
    const y=Math.sin(rad(b.lat-a.lat)/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(rad(b.lon-a.lon)/2)**2;
    return 3958.76*2*Math.asin(Math.min(1,Math.sqrt(y)));
  }
  function nearby(rows,place,now=Date.now()){
    if(!Array.isArray(rows))return null;
    let winner=null;
    for(const row of rows){
      if(!row||!airportPattern.test(row.icaoId)||!lower48(row.lat,row.lon)||!Number.isFinite(row.obsTime))continue;
      const age=now-row.obsTime*1000;
      if(age< -5*60e3||age>3*3600e3)continue;
      const distance=miles(place,row);
      if(distance<=radiusMiles&&(!winner||distance<winner.stationMiles||distance===winner.stationMiles&&row.icaoId<winner.station))
        winner={station:row.icaoId,stationLat:row.lat,stationLon:row.lon,stationMiles:distance};
    }
    return winner;
  }
  function nearUrl(place){
    const {lat,lon}=place;
    const width=Math.min(1.4,1/Math.cos(lat*Math.PI/180));
    const bbox=[lat-1,lon-width,lat+1,lon+width].map(v=>v.toFixed(3)).join(',');
    return official+'metar?'+new URLSearchParams({bbox,format:'json',hours:'3'});
  }
  function searchCityResults(data,state){
    const region=state&&states.find(pair=>pair.some(x=>x.toLowerCase()===state.toLowerCase()));
    return (Array.isArray(data?.results)?data.results:[]).filter(p=>p&&p.country_code==='US'&&lower48(p.latitude,p.longitude)&&clean(p.name)&&(!state||String(p.admin1).toLowerCase()===(region?.[1]||state).toLowerCase())).map(p=>({
      kind:'city',name:[clean(p.name),states.find(pair=>pair[1]===p.admin1)?.[0]||clean(p.admin1)].filter(Boolean).join(', '),
      lat:p.latitude,lon:p.longitude,timeZone:clean(p.timezone)
    })).slice(0,8);
  }
  async function find(query,get){
    const q=clean(query,80);
    if(q.length<2)return [];
    const code=q.toUpperCase();
    if(airportPattern.test(code)){
      const data=await get(official+'stationinfo?'+new URLSearchParams({ids:code,format:'json'}));
      const airport=Array.isArray(data)&&data.find(p=>p&&p.icaoId===code&&p.country==='US'&&lower48(p.lat,p.lon)&&p.siteType?.includes('METAR'));
      if(!airport)return [];
      return [{kind:'airport',name:clean(airport.site)||code,lat:airport.lat,lon:airport.lon,station:code,stationLat:airport.lat,stationLon:airport.lon,stationMiles:0}];
    }
    const [city,state]=q.split(',').map(s=>s.trim());
    if(!city)return [];
    const data=await get(geocoder+'?'+new URLSearchParams({name:city,language:'en',countryCode:'US',count:'20'}));
    return searchCityResults(data,state);
  }
  async function resolve(p,get){
    if(p.kind==='airport')return validSaved(p);
    const station=nearby(await get(nearUrl(p)),p);
    return station?validSaved({...p,...station}):null;
  }
  const deviceKey='frocast-use-device-location';
  const deviceRecheckMs=30*60_000;
  function approximate(coords){
    if(!lower48(coords?.latitude,coords?.longitude))return null;
    return {lat:Number(coords.latitude.toFixed(2)),lon:Number(coords.longitude.toFixed(2))};
  }
  async function resolveDevice(coords,get){
    const point=approximate(coords);
    if(!point)throw Error('outside');
    const [data,reports]=await Promise.all([
      get('https://api.weather.gov/points/'+point.lat.toFixed(2)+','+point.lon.toFixed(2)),
      get(nearUrl(point))
    ]);
    const p=data?.properties;
    if(!p?.forecast)throw Error('coverage');
    const station=nearby(reports,point);
    if(!station)throw Error('airport');
    const r=p.relativeLocation?.properties;
    const city=clean(r?.city,70), state=clean(r?.state,30);
    return validSaved({...point,...station,kind:'device',name:city?[city,state].filter(Boolean).join(', '):'Current location',
      timeZone:clean(p.timeZone)});
  }
  function mountDevice({geo,permissions,get,store,apply,restore,status,update,now=Date.now,isVisible=()=>true}){
    let serial=0,busy=false,lastAutomatic=-Infinity,preference=null,checking=false;
    const supported=typeof geo?.getCurrentPosition==='function';
    try{preference=store.getItem(deviceKey)??null}catch{}
    function publish(next){
      preference=next;
      try{store.setItem(deviceKey,next)}catch{}
      sync();
    }
    function sync(){update({enabled:preference==='1',busy,supported})}
    function cancel({reset=false,message=''}={}){
      serial++;busy=false;publish('0');
      if(reset)restore();
      status(message);
    }
    const errorText={
      1:'Location access is off. Allow it in your browser settings or search for a city or airport.',
      2:'Your device couldn’t find its location. Try again or use the search below.',
      3:'Location lookup timed out. Try again or use the search below.',
      outside:'Device location is only supported in the continental U.S. Search for a supported city or airport.',
      coverage:'No forecast is available for that location. Try a city or airport instead.',
      airport:'No nearby airport with a recent report was found. Your location was not changed.'
    };
    async function locate(manual,id){
      if(typeof geo?.getCurrentPosition!=='function'){
        status('This browser doesn’t provide location access. Search for a city or airport.');return;
      }
      if(id!==serial)return;
      busy=true;sync();status('Finding your location…');
      try{
        const readPosition=enableHighAccuracy=>new Promise((done,fail)=>geo.getCurrentPosition(done,fail,{enableHighAccuracy,timeout:enableHighAccuracy?12000:6000,maximumAge:60000}));
        let pos;
        try{pos=await readPosition(true)}catch(error){
          if(id!==serial)return;
          if(error?.code!==2&&error?.code!==3)throw error;
          pos=await readPosition(false);
        }
        if(id!==serial)return;
        // Keep permission separate from weather API availability.
        publish('1');
        status('Finding the local forecast and a nearby airport…');
        const place=await resolveDevice(pos.coords,get);
        if(id!==serial)return;
        busy=false;sync();lastAutomatic=now();
        status('Using device location · Airport reports from '+place.station+'.');
        apply(place,{manual});
      }catch(e){
        if(id!==serial)return;
        busy=false;
        if(e?.code===1){restore();sync();status(errorText[1]);return;}
        sync();status(errorText[e?.code]||errorText[e?.message]||'Location lookup is unavailable. Your active location was not changed.');
      }
    }
    async function resume(){
      if(!supported||preference==='0'||busy||checking||!isVisible()||now()-lastAutomatic<deviceRecheckMs)return;
      const id=++serial;
      let permission;
      checking=true;
      try{permission=await permissions?.query?.({name:'geolocation'})}catch{}
      finally{checking=false}
      if(id!==serial||preference==='0'||!isVisible())return;
      if(permission?.state==='denied'){restore();status(errorText[1]);return;}
      if(permission?.state!=='granted'){
        if(permission?.state!=='prompt'||preference!==null){
          status('Tap Use My Location to grant or renew browser permission.');
          return;
        }
        // Ask once for a new visitor. A dismiss/deny never triggers repeated prompts.
        publish('asked');
      }
      lastAutomatic=now();
      await locate(false,id);
    }
    sync();
    return {start:()=>{if(preference===null)publish('asked');return locate(true,++serial)}, resume, stop:()=>cancel({reset:true,message:'Device location is off.'}), cancel};
  }
  function mount({get,active,setActive,store,on,element,make}){
    const output=element('placeResults'), status=element('placeSearchStatus'), input=element('placeQuery');
    const saved=element('savedPlaces');
    let request=0, pending=false;
    const say=value=>{status.textContent=value};
    function button(label,handler){
      const b=make('button');
      b.type='button';b.textContent=label;b.addEventListener('click',handler);
      return b;
    }
    function updateSaved(){
      const base={name:'Louisville, KY',lat:38.17406,lon:-85.7365,station:'KSDF'};
      const choices=[...readSaved(store),base];
      const seen=new Set();
      saved.replaceChildren();
      for(const p of choices){
        if(seen.has(placeKey(p)))continue;
        seen.add(placeKey(p));
        const loaded=placeKey(p)===placeKey(active());
        const b=button(p.name+' · '+p.station,()=>apply(p));
        b.setAttribute('aria-pressed',String(loaded));b.classList.toggle('active',loaded);
        saved.append(b);
      }
    }
    function apply(place){
      request++;pending=false;output.replaceChildren();say('');
      remember(place,store);setActive(place);updateSaved();
    }
    async function select(p){
      if(pending)return;
      const id=++request;
      pending=true;
      say(p.kind==='city'?'Finding a nearby airport with a recent report…':'Loading '+p.name+'…');
      try{
        const selected=await resolve(p,get);
        if(id!==request)return;
        if(!selected){say('No airport with a recent report was found nearby. Try an airport ICAO code or use advanced settings.');return}
        apply(selected);
      }catch{if(id===request)say('Airport lookup is unavailable. Your active location was not changed. Try again in a minute.')}
      finally{if(id===request)pending=false}
    }
    on('placeSearch','submit',async e=>{
      e.preventDefault();
      const id=++request;
      pending=false;output.replaceChildren();
      if(input.value.trim().length<2){say('Enter a city or a four-letter airport ICAO code.');return}
      say('Searching…');
      try{
        const found=await find(input.value,get);
        if(id!==request)return;
        say(found.length?'Choose a match to load its weather.':'No continental U.S. matches. Try a city name or a four-letter ICAO code.');
        for(const p of found)output.append(button(p.name+(p.station?' · '+p.station:''),()=>select(p)));
      }catch{if(id===request)say('Location search is unavailable. Try again or use advanced settings.')}
    });
    updateSaved();
    return {updateSaved};
  }
  root.WCLocations=Object.freeze({validSaved,placeKey,remember,readSaved,nearby,nearUrl,searchCityResults,find,resolve,mount,approximate,resolveDevice,mountDevice});
})(typeof window==='undefined'?globalThis:window);
