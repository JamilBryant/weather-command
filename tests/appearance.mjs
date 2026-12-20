import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const astronomy=require('../public/vendor/astronomy-engine-2.1.19.min.js');
require('../public/sun-moon.js');
const module=await readFile(new URL('../public/theme.js',import.meta.url),'utf8');
const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
const manifest=JSON.parse(await readFile(new URL('../public/manifest.json',import.meta.url),'utf8'));
assert.equal(manifest.name,'The Frocast');
assert.equal(manifest.short_name,'The Frocast');
assert.equal(manifest.start_url,'/');
assert.match(html,/id="appearanceMode"/);
assert.ok(html.indexOf('<script src="theme.js?v=local-sun1">') < html.indexOf('href="dashboard.css"'));
function setup(saved,system=true,blocked=false,start=Date.parse('2026-12-04T20:20:00Z'),initialPlace=null){
  const cache=new Map(), events={};
  let now=start,wake,delay;
  if(initialPlace)cache.set('wc3',JSON.stringify(initialPlace));
  const palette={}, selector={}, attributes={}, media={matches:system,addEventListener(_,f){this.change=f}};
  selector.addEventListener=(_,f)=>{selector.change=f};
  const doc={documentElement:{dataset:palette},querySelector:()=>({setAttribute:(name,value)=>{attributes[name]=value}}),getElementById:()=>selector,addEventListener(_,f){this.ready=f}};
  const window={matchMedia:()=>media,localStorage:{getItem(k){if(blocked)throw Error();return k==='frocast-appearance'?saved:cache.get(k)},setItem(k,v){if(blocked)throw Error();if(k==='frocast-appearance')saved=v;else cache.set(k,v)}},addEventListener:(e,fn)=>events[e]=fn,dispatchEvent(){}};
  new Function('window','document','Date','setTimeout','clearTimeout',module)(window,doc,{now:()=>now},(fn,wait)=>{wake=fn;delay=wait;return 1},()=>{wake=null});window.WCSky={localDaylight:(place,at)=>globalThis.WCSky.localDaylight(place,at,astronomy)};doc.ready();
  return {palette,selector,media,attributes,events,getDelay:()=>delay,onTime(ms){now=ms;wake?.()},theme:window.WCTheme,read:()=>saved,select(v){selector.value=v;selector.change()}};
}
const first=setup('no-such-theme',false);
assert.equal(first.palette.theme,'light');
assert.equal(first.attributes.content,'#f8f7f4');
first.select('dark');assert.equal(first.palette.theme,'dark');assert.equal(first.read(),'dark');
assert.equal(first.attributes.content,'#171e32');
assert.equal(setup(first.read(),false).palette.theme,'dark');
first.media.matches=false;first.media.change();assert.equal(first.palette.theme,'dark');
first.select('system');assert.equal(first.palette.theme,'light');
first.media.matches=true;first.media.change();assert.equal(first.palette.theme,'dark');
first.select('light');first.media.change();assert.equal(first.palette.theme,'light');
const noStorage=setup('dark',false,true);
assert.equal(noStorage.palette.theme,'light');noStorage.select('dark');assert.equal(noStorage.palette.theme,'dark');
// A dark device must still show daylight in Louisville, with no weather
// fetch, timezone metadata, or cached schedule. The same instant in Tokyo is night.
const auto=setup(null,true);
assert.equal(auto.selector.value,'solar');
assert.equal(auto.palette.theme,'light');
auto.media.change();
assert.equal(auto.palette.theme,'light');
const lville={lat:38.17406,lon:-85.7365}, tokyo={lat:35.68,lon:139.69};
assert.equal(setup(null,false,false,Date.parse('2026-12-04T20:20:00Z'),tokyo).palette.theme,'dark');
auto.theme.setPlace(tokyo);
assert.equal(auto.palette.theme,'dark');
auto.theme.setPlace(lville);
assert.equal(auto.palette.theme,'light');
const sun=(p,t)=>globalThis.WCSky.localDaylight(p,t,astronomy);
const sunset=sun(lville,Date.parse('2026-12-04T20:20:00Z')).nextChange;
auto.onTime(sunset-1000);
assert.equal(auto.palette.theme,'light');
assert.ok(auto.getDelay()>0&&auto.getDelay()<1100);
auto.onTime(sunset+1000);
assert.equal(auto.palette.theme,'dark');
const sunrise=sun(lville,sunset+1000).nextChange;
auto.onTime(sunrise+1000);
assert.equal(auto.palette.theme,'light');
auto.onTime(sunrise+20*3600000);
auto.events.pageshow();
assert.equal(auto.palette.theme,'dark');
auto.select('light');
assert.equal(auto.palette.theme,'light');
const polar={lat:78.22,lon:15.65};
assert.deepEqual(sun(polar,Date.UTC(2026,5,21,0)),{isDay:true,nextChange:null});
assert.deepEqual(sun(polar,Date.UTC(2026,11,21,12)),{isDay:false,nextChange:null});
console.log('Appearance: default light, saved Night mode, system behavior, blocked storage and app name passed.');

const css=await readFile(new URL('../public/editorial.css',import.meta.url),'utf8');
const compare=await readFile(new URL('../public/compare.js',import.meta.url),'utf8');
const cache=await readFile(new URL('../public/sw.js',import.meta.url),'utf8');
for(const asset of ['theme.js?v=local-sun1','sun-moon.js?v=sky-layout1','home.js?v=local-sun1','editorial.js?v=day-art1','editorial.css?v=location2','compare.js?v=disclosure1']){
  assert.ok(html.includes(asset)&&cache.includes(asset),asset+' is versioned everywhere');
}
const night=css.match(/:root\[data-theme=dark\]\{([^}]+)\}/)[1];
const tokens=Object.fromEntries([...night.matchAll(/--([\w-]+):\s*(#[a-f0-9]{6})/ig)].map(([,k,v])=>[k,v]));
function luminance(hex){
  const rgb=hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;
}
assert.equal(tokens.paper,'#171e32');
assert.equal(tokens.accent,'#c7c9f4');
assert.match(css,/@media\(max-width:760px\)\{\s*:root\[data-theme=dark\] \.m3-lead \.hero::before\{\s*inset:0;[^}]*radial-gradient\(ellipse 25% 47% at 73% 54%,[^}]*transparent 96%/);
for(const bg of ['paper','surface-low','surface-container','surface-high','tint']){
 for(const fg of ['ink','muted','accent'])assert.ok((luminance(tokens[fg])+.05)/(luminance(tokens[bg])+.05)>=4.5,`${fg} on ${bg}`);
}
assert.match(html,/id="hourPlotLegend"[\s\S]*?id="compareToggle" aria-expanded="false" aria-controls="comparePanel"[\s\S]*?id="comparePanel" role="region" aria-labelledby="compareLabel" hidden/);
const disclosure=compare.slice(compare.indexOf('function setupCompareDisclosure'));
const panel={hidden:true}, button={addEventListener(e,f){assert.equal(e,'click');this.click=f},setAttribute(k,v){this[k]=v}};
let loads=0;
new Function('$','compareLoad',disclosure)(id=>id==='compareToggle'?button:panel,()=>loads++);
for(const [expanded,count] of [[true,1],[false,1],[true,2]]){
 button.click();
 assert.equal(panel.hidden,!expanded);
 assert.equal(button['aria-expanded'],String(expanded));
 assert.equal(loads,count);
}
console.log('Blue Hour palette contrasts, asset versions, and Compare Forecasts disclosure passed.');

const light=css.match(/:root\{([^}]+)\}/)[1];
const dayColors=Object.fromEntries([...light.matchAll(/--([\w-]+):\s*(#[a-f0-9]{6})/ig)].map(([,k,v])=>[k,v]));
assert.equal(dayColors.paper,'#f8f7f4');
for(const bg of [dayColors.paper,dayColors.tint,dayColors['surface-low'],dayColors['surface-high'],'#f1dfce']){
 for(const fg of ['ink','muted','accent'])assert.ok((luminance(bg)+.05)/(luminance(dayColors[fg])+.05)>=4.5,`${fg} on ${bg}`);
}
assert.doesNotMatch(css,/:root\[data-theme=light\][^{}]*\.hero::before/);
assert.match(css,/:root\[data-theme=dark\] \.m3-lead \.hero::before\{[^}]*radial-gradient/);
const art=await readFile(new URL('../public/editorial.js',import.meta.url),'utf8');
assert.match(art,/<circle cx="139" cy="114" r="57" fill="var\(--tint\)"/);
assert.doesNotMatch(art,/sun-cloud|M48 158q69/);
console.log('Daylight contrast, restored daytime art and night-only glow passed.');

assert.match(css,/@media\(hover:hover\) and \(pointer:fine\)\{#hourlySection \.compare-disclosure:hover/);
assert.match(html,/id="locationSettingsLabel"[^>]*>.*Settings<\/span>/);
assert.match(html,/id="frostHeading">Frost Potential <span[^>]*>Experimental<\/span>/);
