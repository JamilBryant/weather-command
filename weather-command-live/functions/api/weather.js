export async function onRequestGet({request}) {
 const input=new URL(request.url).searchParams.get('url');
 let u; try {u=new URL(input)} catch {return new Response('Invalid URL',{status:400})}
 const allowed=u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&((u.hostname==='api.weather.gov'&&/^\/(points\/[-\d.,]+|gridpoints\/[A-Z]+\/\d+,\d+\/forecast(?:\/hourly)?|stations\/K[A-Z0-9]{3}\/observations\/latest|alerts\/active)$/.test(u.pathname))||(u.hostname==='mesonet.agron.iastate.edu'&&u.pathname==='/cgi-bin/request/asos.py'&&/^[A-Z0-9]{3}$/.test(u.searchParams.get('station')||'')));
 if(!allowed)return new Response('Source not allowed',{status:400});
 try {const upstream=await fetch(u.toString(),{headers:{'User-Agent':'WeatherCommand/3.1 (public weather dashboard)','Accept':u.hostname==='api.weather.gov'?'application/geo+json':'text/csv, text/plain, */*'},redirect:'error',signal:AbortSignal.timeout(20000),cf:{cacheTtl:60,cacheEverything:true}});return new Response(upstream.body,{status:upstream.status,headers:{'Content-Type':upstream.headers.get('Content-Type')||'text/plain','Cache-Control':upstream.ok?'public, max-age=60':'no-store','X-Content-Type-Options':'nosniff'}})}catch(e){return new Response('Weather source unavailable',{status:502})}
}
