import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import '../public/nws-alerts.js';

const {create,normalize,localTime}=globalThis.WCNwsAlerts;
let now=Date.parse('2026-12-06T14:00:00Z');
const date=ms=>new Date(now+ms).toISOString();
const item=(id,changes={})=>({id,properties:{event:'Winter Weather Advisory',status:'Actual',messageType:'Alert',severity:'Moderate',effective:date(-60000),ends:date(60000),expires:date(120000),description:'Official details.',...changes}});
const feed=(...features)=>({features});
assert.deepEqual(normalize(feed(item('a'),item('b',{severity:'Severe'}),item('a'),item('f',{effective:date(1000)}),item('z',{status:'Test'}),item('c',{messageType:'Cancel'}),item('d',{ends:date(-1)}),item('e',{expires:date(-1)})),now).map(a=>a.id),['b','a']);
assert.equal(normalize(feed(item('a',{ends:null})),now)[0].cutoff,now+120000);
assert.throws(()=>normalize({},now));
assert.match(localTime(now,'America/Kentucky/Louisville'),/9:00 AM EST/);
assert.match(localTime(now),/2:00 PM UTC/);
class Elem{
  constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.hidden=true;}
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this.children=children;}
  querySelectorAll(){return this.children.filter(c=>c.open);}
  setAttribute(){}
}
const doc={hidden:false,createElement:tag=>new Elem(tag)};
const container=new Elem('div'),status=new Elem('p');
let loads=[];const timers=new Map();let idx=0;
const app=create({container,status,document:doc,load:url=>new Promise((resolve,reject)=>loads.push({url,resolve,reject})),now:()=>now,delay:(fn,ms)=>{timers.set(++idx,{fn,when:now+ms});return idx},cancel:key=>timers.delete(key)});
const p1=app.setLocation({lat:38,lon:-85});
await Promise.resolve();
const p2=app.setLocation({lat:39,lon:-84});
await Promise.resolve();
loads[1].resolve(feed(item('new'),item('also',{event:'Cold Weather Advisory',ends:null})));
await p2;
assert.equal(container.hidden,false);
assert.equal(container.children[0].children[0].children[1].textContent,'Winter Weather Advisory');
assert.equal(container.children[0].children[1].children[0].textContent,'Official details.');
container.children[0].open=true;
app.setZone('America/Kentucky/Louisville');
assert.match(container.children[0].children[0].children[2].children[0].textContent,/Until .*9:01 AM EST/);
assert.match(container.children[1].children[0].children[2].children[0].textContent,/Message expires/);
assert.equal(container.children[0].open,true);
loads[0].resolve(feed(item('old')));
await p1;
assert.deepEqual(container.children.map(c=>c.dataset.alertId),['new','also']);
now+=120001;
for(const [id,t] of [...timers]) if(t.when<=now){timers.delete(id);t.fn();}
assert.equal(container.hidden,true);
const empty=app.setLocation({lat:39,lon:-84});
await Promise.resolve();loads.at(-1).resolve(feed());await empty;
assert.equal(container.hidden,true);assert.equal(status.hidden,true);
const fail=app.setLocation({lat:39,lon:-84});
await Promise.resolve();loads.at(-1).reject(new Error());await fail;
assert.equal(container.hidden,true);assert.equal(status.hidden,false);
now+=300000;
const retry=app.resume(); await Promise.resolve();loads.at(-1).resolve(feed(item('fresh')));await retry;
assert.equal(container.hidden,false);assert.equal(status.hidden,true);
assert.ok(loads[1].url.endsWith('point=39,-84'));
const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
const sw=await readFile(new URL('../public/sw.js',import.meta.url),'utf8');
assert.match(html,/<section class="hero">.*<\/section><div id="nwsAlerts".* hidden>.*<section class="m3-glance"/);
assert.doesNotMatch(html,/id="alertsSection"|id="alerts"/);
assert.match(sw,/nws-alerts\.js\?v=1/);assert.match(sw,/nws-alerts\.css\?v=1/);
console.log('NWS alert tests passed: active, no alerts, failed feed, delayed location response, expiry, accessibility placement and cache assets.');
