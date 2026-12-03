import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
assert.equal((html.match(/id="radarMap"/g)||[]).length,1);
assert.doesNotMatch(html,/id="homeRadar"|KLVX_loop\.gif/);
assert.match(html,/<div id="homeRadarSlot"><div id="radarSurface"><div id="radarMap"/);
assert.match(html,/<div id="radarPageSlot"><\/div>/);
assert.match(html,/<dialog[^>]+id="radarExpandedDialog"[\s\S]*id="closeRadarExpanded"[\s\S]*id="radarExpandedSlot"/);
assert.match(html,/history\.pushState\(\{frocastExpandedRadar:true\}/);

const entry=html.slice(html.indexOf('const pageHashes='),html.indexOf('async function weatherFetch'));
function fixture(observerAvailable=true, available=true){
  const calls=[];
  let observe,notify;
  const pages=['home','deice-mode','radar','observations','settings'].map(id=>({id,hidden:id!=='home'}));
  const home={},dedicated={},expanded={},dialog={open:false},map={hidden:false},fallback={hidden:true},section={};
  const surface={parentElement:home},widget={frame:4};
  for(const s of [home,dedicated,expanded])s.append=e=>{assert.equal(e,surface);e.parentElement=s;};
  const nodes={homeRadarSlot:home,radarPageSlot:dedicated,radarExpandedSlot:expanded,radarExpandedDialog:dialog,radarSurface:surface,radarMap:map,radarFallback:fallback,mapSection:section};
  const window={
    scrollTo(){},
    IntersectionObserver:observerAvailable?class {constructor(cb){notify=cb;}observe(el){observe=el;}}:undefined
  };
  const controller={open(cfg){calls.push(['open',cfg,surface.parentElement]);widget.frame ||= 4;},close(){calls.push(['close']);}};
  if(available)window.WCRadar=controller;
  const document={querySelectorAll(q){return q==='main>div[id]'?pages:[];}};
  const config={lat:38.17,lon:-85.74,station:'KSDF'};
  const api=new Function('document','window','$','config','draw','scheduleDeiceCheck',entry+';return {show,syncRadar};')(document,window,id=>nodes[id],config,()=>{},()=>{});
  const intersect=isIntersecting=>notify([{isIntersecting}]);
  return {api,calls,observe,intersect,home,dedicated,expanded,dialog,map,fallback,section,surface,controller,window,config};
}

const f=fixture();
assert.equal(f.observe,f.section);
f.api.syncRadar();
assert.equal(f.calls.length,0); // no loads while below the fold
f.intersect(true);
assert.equal(f.calls.length,1);
assert.equal(f.calls[0][2],f.home);
f.api.syncRadar();
assert.equal(f.calls.length,1); // existing map not restarted on weather refresh
f.api.show('radar');
assert.equal(f.calls.length,2);
assert.equal(f.calls[1][2],f.dedicated);
assert.equal(f.surface.parentElement,f.dedicated);
f.dialog.open=true;
f.api.syncRadar();
assert.equal(f.surface.parentElement,f.expanded);
assert.equal(f.calls.length,2); // expand moves the live map without restarting it
f.dialog.open=false;
f.api.syncRadar();
assert.equal(f.surface.parentElement,f.dedicated);
assert.equal(f.calls.length,2);
f.intersect(false);
assert.equal(f.calls.length,2); // a hidden homepage never stops the full tab
f.api.show('home');
assert.equal(f.surface.parentElement,f.home);
assert.deepEqual(f.calls.at(-1),['close']);
f.intersect(true);
assert.equal(f.calls.at(-1)[2],f.home);
f.api.show('deice-mode');
assert.deepEqual(f.calls.at(-1),['close']);
f.config.station='KCVG';
f.api.show('radar');
assert.equal(f.calls.at(-1)[1].station,'KCVG');

const old=fixture(false,false);
old.api.syncRadar();
assert.equal(old.map.hidden,true);
assert.equal(old.fallback.hidden,false);
old.window.WCRadar=old.controller;
old.api.syncRadar();
assert.equal(old.map.hidden,false);
assert.equal(old.fallback.hidden,true);
assert.equal(old.calls[0][2],old.home);
console.log('Shared radar: mount identity, lazy loading, tab switching, station updates and failure handling passed.');
