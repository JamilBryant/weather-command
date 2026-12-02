export async function onRequestGet({request}) {
 const input=new URL(request.url).searchParams.get('url');
 let u; try {u=new URL(input)} catch {return new Response('Invalid URL',{status:400})}
 const awc=u.hostname==='aviationweather.gov' && u.pathname==='/api/data/metar' &&
   [...u.searchParams.keys()].length===3 && /^K[A-Z0-9]{3}$/.test(u.searchParams.get('ids')||'') &&
   u.searchParams.get('format')==='json' && u.searchParams.get('hours')==='3';
 const allowed=u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&(awc||(u.hostname==='air-quality-api.open-meteo.com'&&u.pathname==='/v1/air-quality')||(u.hostname==='api.open-meteo.com'&&u.pathname==='/v1/forecast')||(u.hostname==='api.weather.gov'&&/^\/(points\/[-\d.,]+|gridpoints\/[A-Z]+\/\d+,\d+\/forecast(?:\/hourly)?|stations\/K[A-Z0-9]{3}\/observations\/latest|alerts\/active)$/.test(u.pathname))||(['mesonet.agron.iastate.edu','www.mesonet.agron.iastate.edu'].includes(u.hostname)&&u.pathname==='/cgi-bin/request/asos.py'&&/^[A-Z0-9]{3}$/.test(u.searchParams.get('station')||'')));
 if(!allowed)return new Response('Source not allowed',{status:400});
 try {const upstream=await fetch(u.toString(),{headers:{'User-Agent':'DeIceWeatherCommand/1.0 (public weather dashboard)','Accept':u.hostname==='api.weather.gov'?'application/geo+json':awc?'application/json':'text/csv, text/plain, */*'},redirect:'manual',cf:{cacheTtl:60,cacheEverything:true}});if(upstream.status>=300&&upstream.status<400)return new Response('Weather provider redirected the request',{status:502,headers:{'Cache-Control':'no-store'}});return new Response(upstream.body,{status:upstream.status,headers:{'Content-Type':upstream.headers.get('Content-Type')||'text/plain','Cache-Control':upstream.ok?'public, max-age=60':'no-store','X-Content-Type-Options':'nosniff'}})}catch(e){console.error('Weather upstream failure',u.hostname,e.name,e.message);return new Response('Weather source unavailable: '+(e.name==='TypeError'?'network or runtime error':e.name==='AbortError'?'request timed out':'upstream request failed'),{status:502,headers:{'Cache-Control':'no-store'}})}
}

export default { async fetch(request, env) {
 const path = new URL(request.url).pathname;
 if (path === '/api/weather') {
  if (request.method !== 'GET') return new Response('Method not allowed', {status:405,headers:{Allow:'GET'}});
  return onRequestGet({request});
 }
 if (path.startsWith('/api/')) return new Response('Not found',{status:404});
 return env.ASSETS.fetch(request);
}};
