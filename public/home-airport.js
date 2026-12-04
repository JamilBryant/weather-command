(function(root){
  'use strict';
  const finite=Number.isFinite;
  function stationZone(place,forecastZone){
    if(place.station==='KSDF')return 'America/Kentucky/Louisville';
    if(place.kind==='airport'||(finite(place.stationLat)&&finite(place.stationLon)&&place.lat===place.stationLat&&place.lon===place.stationLon))return forecastZone||'UTC';
    return 'UTC'; // A city and its airport may sit on opposite sides of a time-zone boundary.
  }
  function clock(ms,zone){
    const format=z=>new Intl.DateTimeFormat('en-US',{timeZone:z,month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZoneName:'short'});
    let f;try{f=format(zone)}catch{f=format('UTC')}
    const p=Object.fromEntries(f.formatToParts(ms).map(({type,value})=>[type,value]));
    return {short:p.hour+':'+p.minute+' '+p.timeZoneName,date:p.month+' '+p.day};
  }
  function view(report,place,forecastZone,hero,decode=s=>s){
    const zone=stationZone(place,forecastZone);
    const available=finite(report?.timestampMs)&&report.status!=='unavailable'&&!!report.rawMessage;
    const time=available?clock(report.timestampMs,zone):null;
    const age=available&&finite(report.ageMinutes)?Math.max(0,Math.round(report.ageMinutes))+' min old':'';
    const stale=available&&report.status==='stale';
    const info=available?[report.source==='AWC'?'NOAA Aviation Weather Center':'NOAA / NWS',time.date,age,report.retained?'Last known report':''].filter(Boolean).join(' · '):'No usable METAR / SPECI was returned for this airport.';
    const location=['city','device'].includes(place.kind)&&finite(place.stationMiles)?Math.round(place.stationMiles)+' mi from forecast location':place.kind==='airport'?'Selected gateway':'Airport report';
    const wind=available&&finite(report.windSpeedKt)?
      report.windSpeedKt===0?'Calm':[
        report.windVariable?'Variable':finite(report.windDirectionDeg)?String(Math.round(report.windDirectionDeg)).padStart(3,'0')+'°':null,
        Math.round(report.windSpeedKt)+' kt'
      ].filter(Boolean).join(' · '):'Unavailable';
    const gust=available&&finite(report.windGustKt)?'Gust '+Math.round(report.windGustKt)+' kt':
      available&&report.gustState==='not-reported'?'Gusts not reported':'Gusts unavailable';
    const visibility=available&&finite(report.visibilityMi)?String(Math.round(report.visibilityMi*10)/10)+(report.visibilityAtLeast?'+':'')+' mi':'Unavailable';
    const ceiling=available&&finite(report.ceilingFt)?Math.round(report.ceilingFt).toLocaleString('en-US')+' ft AGL':
      available&&report.ceilingState==='not-reported'?'Not reported':'Unavailable';
    const present=available?(report.weatherText?decode(report.weatherText):'Not reported'):'Unavailable';
    const separate=finite(hero?.temperatureF)&&finite(hero?.timestampMs)&&(!available||hero.timestampMs!==report.timestampMs);
    const temperatureSource=separate?clock(hero.timestampMs,zone):null;
    return {
      title:place.station+' · '+(time?time.short:'Report unavailable'),
      context:[location,age,stale?'Stale report':''].filter(Boolean).join(' · '), info,
      wind,gust,visibility,ceiling,present,stale,available,
      raw:available?report.rawMessage:'No raw METAR or SPECI available.',
      temperatureNote:temperatureSource?'Homepage temperature is from a separate airport observation at '+temperatureSource.short+'.':''
    };
  }
  root.WCHomeAirport=Object.freeze({view,stationZone,clock});
})(typeof window==='undefined'?globalThis:window);
