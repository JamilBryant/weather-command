function exactParams(query, keys) {
 const got=[...query.keys()];
 return got.length===keys.length && keys.every(key=>query.has(key));
}
function localBox(value) {
 const parts=(value||'').split(',');
 if(parts.length!==4||!parts.every(v=>/^-?\d{1,3}(?:\.\d{1,4})?$/.test(v)))return false;
 const [south,west,north,east]=parts.map(Number);
 return south>=23&&north<=51&&west>=-127&&east<=-64&&north>south&&east>west&&north-south<=2.001&&east-west<=2.801;
}
function weatherCacheSeconds(url,geocoding){
 // Keep observations, alerts and gridded forecasts at the existing cadence.
 if(url.hostname==='api.weather.gov'&&url.pathname.startsWith('/points/'))return 900;
 if(url.hostname==='aviationweather.gov'&&url.pathname==='/api/data/stationinfo')return 3600;
 if(url.hostname==='aviationweather.gov'&&url.pathname==='/api/data/taf')return 120;
 if(geocoding)return 300;
 return 60;
}
export async function onRequestGet({request}) {
 const input=new URL(request.url).searchParams.get('url');
 let u; try {u=new URL(input)} catch {return new Response('Invalid URL',{status:400})}
 const q=u.searchParams;
 const awc=u.hostname==='aviationweather.gov' && q.get('format')==='json' && (
   (u.pathname==='/api/data/metar' && q.get('hours')==='3' &&
     (exactParams(q,['ids','format','hours'])&&/^K[A-Z0-9]{3}$/.test(q.get('ids')||'') ||
      exactParams(q,['bbox','format','hours'])&&localBox(q.get('bbox')))) ||
   (['/api/data/stationinfo','/api/data/taf'].includes(u.pathname) && exactParams(q,['ids','format'])&&/^K[A-Z0-9]{3}$/.test(q.get('ids')||''))
 );
 const geocoding=u.hostname==='geocoding-api.open-meteo.com'&&u.pathname==='/v1/search'&&
   exactParams(q,['name','language','countryCode','count'])&&q.get('language')==='en'&&q.get('countryCode')==='US'&&q.get('count')==='20'&&
   /^[\p{L}\p{M}\p{N} .’'&-]{2,80}$/u.test(q.get('name')||'');
 const allowed=u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&(awc||geocoding||(u.hostname==='air-quality-api.open-meteo.com'&&u.pathname==='/v1/air-quality')||(u.hostname==='api.open-meteo.com'&&u.pathname==='/v1/forecast')||(u.hostname==='api.weather.gov'&&/^\/(points\/[-\d.,]+|gridpoints\/[A-Z]+\/\d+,\d+\/forecast(?:\/hourly)?|stations\/K[A-Z0-9]{3}\/observations\/latest|alerts\/active)$/.test(u.pathname))||(['mesonet.agron.iastate.edu','www.mesonet.agron.iastate.edu'].includes(u.hostname)&&u.pathname==='/cgi-bin/request/asos.py'&&/^[A-Z0-9]{3}$/.test(u.searchParams.get('station')||'')));
 if(!allowed)return new Response('Source not allowed',{status:400});
 const ttl=weatherCacheSeconds(u,geocoding);
 try {const upstream=await fetch(u.toString(),{headers:{'User-Agent':'DeIceWeatherCommand/1.0 (public weather dashboard)','Accept':u.hostname==='api.weather.gov'?'application/geo+json':(awc||geocoding)?'application/json':'text/csv, text/plain, */*'},redirect:'manual',cf:{cacheEverything:true,cacheTtlByStatus:{'200':ttl,'201-599':-1}}});if(upstream.status>=300&&upstream.status<400)return new Response('Weather provider redirected the request',{status:502,headers:{'Cache-Control':'no-store'}});return new Response(upstream.body,{status:upstream.status,headers:{'Content-Type':upstream.headers.get('Content-Type')||'text/plain','Cache-Control':upstream.status===200?'public, max-age='+ttl:'no-store','X-Content-Type-Options':'nosniff'}})}catch(e){console.error('Weather upstream failure',u.hostname,e.name,e.message);return new Response('Weather source unavailable: '+(e.name==='TypeError'?'network or runtime error':e.name==='AbortError'?'request timed out':'upstream request failed'),{status:502,headers:{'Cache-Control':'no-store'}})}
}

export default { async fetch(request, env) {
 const path = new URL(request.url).pathname;
 if (path === '/pilot/deice') return (await import('./pilot/route.mjs')).pilotRoute(request,env);
 if (path.startsWith('/pilot/')) return new Response('Not found',{status:404});
 if (path === '/api/weather') {
  if (request.method !== 'GET') return new Response('Method not allowed', {status:405,headers:{Allow:'GET'}});
  return onRequestGet({request});
 }
 if (path.startsWith('/api/')) return new Response('Not found',{status:404});
 return env.ASSETS.fetch(request);
}, scheduled(event,env,ctx) {
 ctx.waitUntil(import('./pilot/data.mjs').then(({capturePilotForecast})=>capturePilotForecast(env,event.scheduledTime)));
}};
