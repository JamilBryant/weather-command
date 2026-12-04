const CACHE='wc-frocast-light-radar-41';
const ASSETS=[
  "./",
  "./index.html",
  "./icon.svg",
  "./manifest.json",
  "./theme.js?v=morning1",
  "./icon.svg?v=afro3",
  "./dashboard.css",
  "./radar.css",
  "./editorial-foundation.css",
  "./material-deice.css?v=frost-evidence1",
  "./material-radar.css?v=2",
  "./editorial.css?v=day-art1",
  "./editorial-inner-type.css?v=1",
  "./radar-screen.css?v=lightmap1",
  "./history-brief.css?v=full-day1",
  "./editorial.js?v=day-art1",
  "./radar-screen.js?v=lightmap1",
  "./material-radar-page.js?v=lightmap1",
  "./locations.js?v=device1",
  "./observations.js?v=metar-temp1",
  "./map-products.js?v=wind1",
  "./wind-flow.js?v=1",
  "./radar.js?v=lightmap1",
  "./daily.js",
  "./compare.js?v=disclosure1",
  "./vendor/astronomy-engine-2.1.19.min.js",
  "./sun-moon.js",
  "./home.js?v=hourly2",
  "./fonts/lato-bold-latin.woff2",
  "./fonts/lato-regular-latin.woff2",
  "./fonts/markazi-text-latin.woff2",
  "./fonts/newsreader-latin.woff2"
];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)))});
self.addEventListener('activate',e=>e.waitUntil(Promise.all([self.clients.claim(),caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('wc')&&k!==CACHE).map(k=>caches.delete(k))))])));
self.addEventListener('fetch',e=>{let u=new URL(e.request.url);if(e.request.method==='GET'&&u.origin===self.location.origin&&!u.pathname.startsWith('/api/'))e.respondWith(fetch(e.request).catch(()=>caches.match(e.request)))});
