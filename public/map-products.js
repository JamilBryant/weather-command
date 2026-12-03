(function(root){
  'use strict';
  const M=20037508.342789244;
  const coast='https://nowcoast.noaa.gov/geoserver/ows';
  const precip='https://mapservices.weather.noaa.gov/raster/rest/services/obs/mrms_qpe/ImageServer';
  const coastGuide='https://nowcoast.noaa.gov/';
  const products=Object.freeze({
    radar:{label:'Radar',badge:'Observed reflectivity',eyebrow:'NOAA / NWS · CONUS MRMS',url:'https://radar.weather.gov/',link:'Official NWS radar',note:'Reflectivity alone does not identify precipitation type or runway conditions.'},
    futurecast:{label:'Futurecast',badge:'Forecast reflectivity',eyebrow:'NOAA HRRR · Iowa Environmental Mesonet',url:'https://mesonet.agron.iastate.edu/GIS/model.phtml',link:'HRRR forecast source',note:'Simulated reflectivity over the contiguous U.S., not observed radar. Blank areas do not establish dry conditions.',opacity:.80},
    temperature:{label:'Temperature',badge:'Hourly forecast',eyebrow:'WeatherAPI.com · 2 m air temperature',tile:'tmp2m',legend:'<img src="https://weathermaps.weatherapi.com/img/legend_temp_gradient.png" alt="Temperature color legend in degrees Celsius">',url:'https://www.weatherapi.com/docs/weather-maps/',link:'WeatherAPI.com',note:'Forecast, not a surface reading. For general information only, not for aviation or safety decisions.',opacity:.72},
    wind:{label:'Wind',badge:'Hourly wind-speed forecast',eyebrow:'WeatherAPI.com · Wind speed',tile:'wind',legend:'<img src="https://weathermaps.weatherapi.com/img/legend_wind_ms_gradient.png" alt="Wind speed color legend in meters per second">',url:'https://www.weatherapi.com/docs/weather-maps/',link:'WeatherAPI.com',note:'Colors: WeatherAPI.com forecast wind speed. Moving streaks: NOAA HRRR via Open-Meteo. Neither shows live gusts; use the airport report for observed wind.',opacity:.72},
    clouds:{label:'Satellite clouds',badge:'Observed infrared',eyebrow:'NOAA nowCOAST · GOES',wms:'satellite:goes_longwave_imagery',url:coastGuide,link:'NOAA nowCOAST',note:'Infrared satellite imagery, not a forecast or a cloud-cover percentage.',opacity:.6},
    lightning:{label:'Lightning',badge:'Observed density',eyebrow:'NOAA nowCOAST · Lightning',wms:'lightning_detection:ldn_lightning_strike_density',url:coastGuide,link:'NOAA nowCOAST',note:'Blank areas are not proof of no lightning. Do not use this map as a lightning all-clear.',opacity:.76},
    precip:{label:'24h precipitation',badge:'Past 24 hours · inches (radar estimate)',eyebrow:'NOAA / NWS · MRMS precipitation estimates',imageServer:precip,subset:'conus_QPE_24H',raster:'rft_24hr',url:precip,link:'NOAA precipitation estimates',note:'Radar-estimated liquid-equivalent precipitation, not necessarily rain or depth of snow. An unshaded area does not establish a dry surface.',opacity:.75},
    snow:{label:'24h snowfall',badge:'Observed snowfall · inches',eyebrow:'NOAA / NWS · 24-hour snowfall analysis',geo:'https://www.weather.gov/source/crh/snowfall_1.json',period:'https://www.weather.gov/source/crh/snow_date_1.json',url:'https://www.weather.gov/crh/snowfall',link:'NWS snowfall analysis',note:'Shows snowfall totals of 1 inch or more. Blank areas are not proof of zero snowfall or a snow-free surface.',opacity:.68},
    tropical:{label:'Tropical tracks',badge:'NHC forecast',eyebrow:'NOAA nowCOAST · National Hurricane Center',wms:'tropical_cyclones:tropical_cyclone_track_forecast',url:'https://www.nhc.noaa.gov/',link:'National Hurricane Center',note:'Forecast tracks only, not the full area at risk. The overlay can be blank when no tracks are available.',opacity:.87}
  });
  function overlayRequest(key,view,now=Date.now()){
    const product=products[key];
    if(!product||key==='radar'||product.tile||!view?.w||!view.h)return '';
    const scale=2*M/(256*2**view.z), ratio=Math.min(1,1200/Math.max(view.w,view.h));
    const bbox=[view.left*scale-M,M-(view.top+view.h)*scale,(view.left+view.w)*scale-M,M-view.top*scale].map(x=>x.toFixed(2)).join(',');
    const W=Math.max(1,Math.round(view.w*ratio)),H=Math.max(1,Math.round(view.h*ratio));
    const bucket=Math.floor(now/(5*60_000));
    if(product.wms)return coast+'?'+new URLSearchParams({service:'WMS',version:'1.1.1',request:'GetMap',layers:product.wms,
      styles:'',srs:'EPSG:3857',bbox,width:W,height:H,format:'image/png',transparent:'true',_:bucket});
    if(product.imageServer)return product.imageServer+'/exportImage?'+new URLSearchParams({bbox,bboxSR:3857,imageSR:3857,size:W+','+H,format:'png32',
      transparent:'true',mosaicRule:JSON.stringify({where:"idp_subset = '"+product.subset+"'"}),renderingRule:JSON.stringify({rasterFunction:product.raster}),f:'image',_:bucket});
    return '';
  }
  const forecastHour=now=>Math.floor(now/3_600_000)*3_600_000;
  function forecastTiles(key,v,now){
    const p=products[key];
    if(!p?.tile||!v?.w||!v.h)return [];
    const stamp=new Date(forecastHour(now)).toISOString().slice(0,13).replace(/[^0-9]/g,'');
    const z=Math.min(v.z,6), size=256*2**(v.z-z), world=2**z, tiles=[];
    for(let x=Math.floor(v.left/size);x<=Math.floor((v.left+v.w-1)/size);x++)
      for(let y=Math.floor(v.top/size);y<=Math.floor((v.top+v.h-1)/size);y++){
        if(x<0||y<0||x>=world||y>=world)continue;
        tiles.push({left:x*size-v.left,top:y*size-v.top,size,
          url:'https://weathermaps.weatherapi.com/'+p.tile+'/tiles/'+stamp+'/'+z+'/'+x+'/'+y+'.png'});
      }
    return tiles;
  }
  const futureMetadata='https://mesonet.agron.iastate.edu/data/gis/images/4326/hrrr/refd_1080.json';
  function futureFrames(meta,now=Date.now()){
    const stamp=meta?.model_init_utc;
    if(typeof stamp!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:00:00Z$/.test(stamp))return [];
    const run=Date.parse(stamp);
    if(!Number.isFinite(run)||run>now||now-run>4*3600000)return [];
    const key=new Date(run).toISOString().slice(0,16).replace(/\D/g,'');
    const frames=[];
    for(let lead=30;lead<=1080;lead+=30){
      const t=run+lead*60000;
      if(t>now&&t<=now+6.5*3600000)frames.push({run,key,lead,t});
    }
    return frames.slice(0,12);
  }
  function futureTiles(frame,v){
    if(!frame||!v?.w||!v.h)return [];
    const z=Math.min(v.z,8),size=256*2**(v.z-z),world=2**z,result=[];
    for(let x=Math.floor(v.left/size);x<=Math.floor((v.left+v.w-1)/size);x++)
      for(let y=Math.floor(v.top/size);y<=Math.floor((v.top+v.h-1)/size);y++){
        if(x<0||y<0||x>=world||y>=world)continue;
        const lead=String(frame.lead).padStart(4,'0');
        result.push({left:x*size-v.left,top:y*size-v.top,size,
          url:'https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/hrrr::REFD-F'+lead+'-'+frame.key+'/'+z+'/'+x+'/'+y+'.png'});
      }
    return result;
  }
  function futureCrop(t,v,w,h){
    if(!w||!h||!v?.w||!v.h||!t?.size)return null;
    const sx=w/t.size,sy=h/t.size;
    const x=Math.max(0,Math.floor(-t.left*sx)),y=Math.max(0,Math.floor(-t.top*sy));
    const endX=Math.min(w,Math.ceil((v.w-t.left)*sx)),endY=Math.min(h,Math.ceil((v.h-t.top)*sy));
    return endX>x&&endY>y?[x,y,endX-x,endY-y]:null;
  }
  function futureCoverage(total,loaded,readable,echoes){
    if(!loaded)return 'Forecast imagery unavailable';
    if(loaded<total)return 'Partial forecast coverage'+(!echoes&&readable===loaded?' · No echoes on loaded tiles':'');
    if(echoes)return 'Forecast echoes in view';
    if(readable===loaded)return 'No forecast echoes in this view';
    return 'Forecast loaded · Echo coverage could not be checked';
  }
  function suggestProduct(hours,now=Date.now()){
    const next=(Array.isArray(hours)?hours:[]).filter(p=>Date.parse(p?.endTime)>now&&Date.parse(p?.startTime)<now+6*3_600_000);
    if(next.some(p=>p.probabilityOfPrecipitation?.value>=50))return 'radar';
    if(next.some(p=>Number.isFinite(p.temperature)&&((p.temperatureUnit==='F'&&(p.temperature<=32||p.temperature>=90))||
       (p.temperatureUnit==='C'&&(p.temperature<=0||p.temperature>=32.3)))))return 'temperature';
    if(next.some(p=>typeof p.windSpeed==='string'&&/mph$/i.test(p.windSpeed)&&Math.max(...(p.windSpeed.match(/\d+/g)||[]).map(Number))>=20))return 'wind';
    return 'radar';
  }
  root.WCMapProducts={products,overlayRequest,forecastTiles,forecastHour,suggestProduct,futureMetadata,futureFrames,futureTiles,futureCrop,futureCoverage};
})(typeof window==='object'?window:globalThis);
