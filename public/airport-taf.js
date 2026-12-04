(function(root){
'use strict';
const base='https://aviationweather.gov';
const stationOk=s=>typeof s==='string'&&/^K[A-Z0-9]{3}$/.test(s);
const epoch=n=>typeof n==='number'&&Number.isFinite(n)&&n>=946684800&&n<4102444800?n*1000:null;
const issueTime=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\dT.*Z$/.test(s)&&Number.isFinite(Date.parse(s))?Date.parse(s):epoch(s);
const weatherNames={DZ:'drizzle',RA:'rain',SN:'snow',SG:'snow grains',IC:'ice crystals',PL:'ice pellets',GR:'hail',GS:'small hail or snow pellets',UP:'unknown precipitation',BR:'mist',FG:'fog',FU:'smoke',VA:'volcanic ash',DU:'dust',SA:'sand',HZ:'haze',PY:'spray',SQ:'squalls',FC:'funnel cloud',SS:'sandstorm',DS:'duststorm'};
const prefixes={MI:'shallow',PR:'partial',BC:'patchy',DR:'low drifting',BL:'blowing',SH:'showers of',TS:'thunderstorms with',FZ:'freezing'};
const winterCodes=/(?:FZ(?:RA|DZ|FG)|SN|SG|PL|IC|BLSN|GS)/;
function describeWx(raw){
 if(typeof raw!=='string'||!raw.trim())return '';
 return raw.trim().split(/\s+/).map(code=>{
  if(code==='NSW')return 'no significant weather';
  if(code==='TS'||code==='VCTS')return code==='TS'?'thunderstorms':'thunderstorms nearby';
  let x=code,severity='',vicinity='',prefix='';
  if(x[0]==='-'||x[0]==='+'){severity=x[0]==='-'?'light ':'heavy ';x=x.slice(1);}
  if(x.startsWith('VC')){vicinity=' nearby';x=x.slice(2);}
  if(prefixes[x.slice(0,2)]){prefix=prefixes[x.slice(0,2)]+' ';x=x.slice(2);}
  if(x.length&&x.length%2===0){
   const parts=x.match(/../g);
   if(parts.every(p=>weatherNames[p]))return severity+prefix+parts.map(p=>weatherNames[p]).join(' and ')+vicinity;
  }
  return code;
 }).join(' · ');
}
const sentence=s=>s?s[0].toUpperCase()+s.slice(1):s;
function visibility(v){
 if(v==='6+'||v==='P6SM')return 'over 6 mi';
 const s=typeof v==='number'?String(v):typeof v==='string'?v.trim():'';
 if(/^\d{1,3}(?:\.\d+|(?: \d+)?\/\d+)?$/.test(s)){
  if(Number(s)>100)return '';
  return s+' mi';
 }
 if(/^M\d+\/\d+SM$/.test(s))return 'under '+s.slice(1,-2)+' mi';
 return '';
}
function groupType(g,index){
 const type=String(g.fcstChange??'').trim().toUpperCase();
 const p=String(g.probability??type.match(/\bPROB(30|40)\b/)?.[1]??'');
 if(type.includes('PROB')||p==='30'||p==='40')return {kind:'probability',label:(p==='30'||p==='40'?p+'% chance':'Probability')+(type.includes('TEMPO')?' · Temporary':'')};
 if(type==='TEMPO')return {kind:'temporary',label:'Temporary (TEMPO)'};
 if(type==='BECMG')return {kind:'transition',label:'Becoming (BECMG)'};
 if(type==='FM'||(!type&&index===0))return {kind:'prevailing',label:''};
 return {kind:'other',label:'Other forecast group'};
}
function groupInfo(g,idx,start,end){
 if(!g||typeof g!=='object')return null;
 const from=epoch(g.timeFrom),to=epoch(g.timeTo);
 if(from===null||to===null||to<=from||to<=start||from>=end)return null;
 const {kind,label}=groupType(g,idx), transitionEnd=kind==='transition'?epoch(g.timeBec):null, rawWeather=typeof g.wxString==='string'?g.wxString.trim():'', wx=describeWx(rawWeather);
 const layers=(Array.isArray(g.clouds)?g.clouds:[]).filter(c=>c&&typeof c.cover==='string');
 const bases=layers.filter(c=>['BKN','OVC','VV'].includes(c.cover)&&Number.isFinite(c.base)&&c.base>=0).map(c=>c.base);
 if(Number.isFinite(g.vertVis)&&g.vertVis>=0)bases.push(g.vertVis);
 const ceiling=bases.length?Math.min(...bases):null;
 const vis=visibility(g.visib), facts=[];
 if(vis)facts.push('Visibility '+vis);
 if(ceiling!==null)facts.push('Ceiling '+ceiling.toLocaleString('en-US')+' ft');
 else if(layers.length&&layers.every(c=>['SKC','CLR','NSC','NCD','FEW','SCT'].includes(c.cover)))facts.push('No ceiling forecast');
 const cloud=layers[0]?.cover;
 const sky={SKC:'Clear skies',CLR:'Clear skies',NSC:'No significant cloud',NCD:'No cloud detected',FEW:'Few clouds',SCT:'Scattered clouds',BKN:'Broken clouds',OVC:'Overcast',VV:'Obscured sky'}[cloud];
 const title=sentence(wx)||(kind==='prevailing'?(sky||(facts.length?'Forecast conditions':'See raw forecast')):(!facts.length?sky:'')||'');
 const hasWinter=rawWeather.split(/\s+/).some(x=>winterCodes.test(x));
 const hasThunder=rawWeather.split(/\s+/).some(x=>/^(?:[+-]|VC)?TS/.test(x));
 return {kind,label,from:Math.max(start,from),to:Math.min(end,to),transitionEnd:transitionEnd!==null&&transitionEnd>from?Math.min(end,to,transitionEnd):null,title,facts,hasWinter,hasThunder,ceiling,vis};
}
function forecast(rows,station,now=Date.now()){
 if(!stationOk(station)||!Array.isArray(rows))return {state:'missing'};
 const reports=rows.filter(x=>x?.icaoId===station&&typeof x.rawTAF==='string'&&x.rawTAF.trim())
  .map(x=>({x,issued:issueTime(x.issueTime)??issueTime(x.bulletinTime),received:issueTime(x.dbPopTime)}))
  .filter(r=>r.issued!==null&&r.issued<=now+600000)
  .sort((a,b)=>b.issued-a.issued||(b.received??0)-(a.received??0));
 if(!reports.length)return {state:'missing'};
 const {x,issued}=reports[0], raw=x.rawTAF.trim();
 const start=epoch(x.validTimeFrom),end=epoch(x.validTimeTo);
 const common={raw,issued,start,end,lat:x.lat,lon:x.lon,amended:/\bAMD\b/.test(String(x.remarks??''))||/^TAF AMD\b/.test(raw)};
 if(/\b(?:CNL|NIL)\b/.test(raw))return {...common,state:'cancelled'};
 if(start===null||end===null||end<=start)return {...common,state:'undecoded'};
 if(end<=now)return {...common,state:'expired'};
 const groups=(Array.isArray(x.fcsts)?x.fcsts:[]).map((g,i)=>groupInfo(g,i,start,end)).filter(Boolean)
  .filter(g=>g.to>now).sort((a,b)=>a.from-b.from||(a.kind==='prevailing'?-1:0)-(b.kind==='prevailing'?-1:0));
 return {...common,state:groups.length?'ready':'undecoded',groups};
}
function makeClock(zone){
 let full,clock,day;
 const dayOptions={month:'short',day:'numeric'};
 const timeOptions={hour:'2-digit',minute:'2-digit',hourCycle:'h23'};
 const formatter=(timeZone,options)=>new Intl.DateTimeFormat('en-US',{timeZone,...options});
 try{
  if(!zone)throw Error();
  full=formatter(zone,{...dayOptions,...timeOptions,timeZoneName:'short'});
 }catch{zone='UTC';full=formatter(zone,{...dayOptions,...timeOptions,timeZoneName:'short'});}
 clock=formatter(zone,timeOptions);day=formatter(zone,dayOptions);
 return {zone,stamp:t=>full.format(t),short:t=>day.format(t)+' · '+clock.format(t),
  window:(a,b)=>day.format(a)===day.format(b)?day.format(a)+' · '+clock.format(a)+'–'+clock.format(b):day.format(a)+' · '+clock.format(a)+' to '+day.format(b)+' · '+clock.format(b)};
}
function draw(panel,station,model={state:'loading'},zone){
 const set=(id,value)=>{panel.querySelector('[data-taf="'+id+'"]').textContent=value;};
 const raw=panel.querySelector('[data-taf=rawBlock]'),list=panel.querySelector('[data-taf=list]'),
  highlight=panel.querySelector('[data-taf=highlight]'),valid=panel.querySelector('[data-taf=valid]');
 const doc=panel.ownerDocument,clock=makeClock(zone);
 const el=(name,text,cls)=>{let e=doc.createElement(name);e.textContent=text;if(cls)e.className=cls;return e;};
 panel.querySelector('[data-taf=official]').href=base+'/data/taf/?id='+encodeURIComponent(station);
 raw.hidden=!model.raw;if(!model.raw)raw.open=false;
 set('raw',model.raw||'');
 set('stamp',station+(model.issued?' · '+(model.amended?'Amended ':'Issued ')+clock.stamp(model.issued):''));
 list.replaceChildren();list.hidden=true;highlight.hidden=true;valid.hidden=true;
 const messages={loading:'Checking for the latest airport forecast…',missing:'No TAF is available for this airport.',expired:'The latest TAF has expired. No current forecast is shown.',cancelled:'The latest TAF is canceled or unavailable.',unavailable:'The official TAF feed is temporarily unavailable.',undecoded:'A report was returned, but there is no timeline to display. Check the raw TAF.'};
 const status=panel.querySelector('[data-taf=status]');
 status.hidden=model.state==='ready';
 status.textContent=messages[model.state]||'';
 if(model.state!=='ready')return;
 const {groups,start,end}=model;
 const win=clock.window(start,end);
 const groupWindow=g=>clock.window(g.from,g.transitionEnd??g.to);
 set('valid','Valid '+win+' · '+(clock.zone==='UTC'?'UTC':'Airport local time'));
 valid.hidden=false;
 const prevailing=groups.filter(g=>g.kind==='prevailing');
 const conditional=groups.filter(g=>g.kind!=='prevailing');
 const focus=prevailing.find(g=>g.hasWinter||g.hasThunder)
   ??conditional.find(g=>g.hasWinter||g.hasThunder)
   ??groups.find(g=>g.ceiling!==null&&g.ceiling<1000)
   ??null;
 if(focus){
  const desc=(focus.hasWinter||focus.hasThunder)?focus.title:'Ceiling '+focus.ceiling.toLocaleString('en-US')+' ft';
  set('highlightTitle',(focus.label?focus.label+': ':'')+desc);
  const extra=conditional.find(g=>g!==focus&&g.kind==='temporary'&&g.from<focus.to&&g.to>focus.from&&g.facts.length);
  set('highlightTime',groupWindow(focus)+(extra?' · Temporary: '+extra.facts[0].toLowerCase()+' ('+groupWindow(extra)+')':''));
 }else{
  set('highlightTitle','Forecast at a glance');
  set('highlightTime','Timing of forecast changes for '+station+'.');
 }
 highlight.hidden=false;list.hidden=false;
 for(const g of groups){
  const isMain=g.kind==='prevailing';
  const li=el('li','',isMain?'taf-prevailing':'taf-conditional');
  const time=el('span',isMain?clock.short(g.from):groupWindow(g),'taf-row-time');
  const copy=el('div','','taf-copy');
  const headline=isMain?g.title:g.label+(g.title?' · '+g.title:'');
  copy.append(el('strong',headline));
  if(g.facts.length)copy.append(el('small',g.facts.join(' · ')));
  li.append(time,copy);list.append(li);
 }
}
function mount(panel,fetchWeather){
 let key='',seq=0,last=0,timer,current,renderZone;
 function update(station,{force=false}={}){
  if(!stationOk(station))return;
  if(key!==station){key=station;last=0;seq++;clearTimeout(timer);current=null;renderZone=station==='KSDF'?'America/Kentucky/Louisville':null;draw(panel,station,undefined,renderZone);}
  if(!force&&Date.now()-last<5*60000)return;
  last=Date.now();const id=++seq;
  fetchWeather(base+'/api/data/taf?ids='+station+'&format=json').then(async r=>{
   if(!r.ok)throw Error();
   const rows=r.status===204?[]:await r.json();
   if(seq!==id)return;
   current=forecast(rows,station);
   draw(panel,station,current,renderZone);clearTimeout(timer);
   const activeReport=current;
   if(current.state==='ready')timer=setTimeout(()=>{
    if(current!==activeReport||key!==station)return;
    current={...current,state:'expired'};
    draw(panel,station,current,renderZone);
   },Math.max(0,current.end-Date.now()));
   if(!renderZone&&typeof current.lat==='number'&&Math.abs(current.lat)<=90&&typeof current.lon==='number'&&Math.abs(current.lon)<=180){
    try{
     const response=await fetchWeather('https://api.weather.gov/points/'+current.lat.toFixed(4)+','+current.lon.toFixed(4));
     if(!response.ok)return;
     const z=(await response.json())?.properties?.timeZone;
     if(typeof z==='string'&&seq===id){renderZone=z;draw(panel,station,current,renderZone);}
    }catch{}
   }
  }).catch(()=>{
   if(seq!==id)return;
   clearTimeout(timer);current={state:'unavailable'};draw(panel,station,current,renderZone);
  });
 }
 function reset(){key='';last=0;seq++;clearTimeout(timer);current=null;draw(panel,'',undefined,null);}
 return {update,reset};
}
root.WCAirportTaf=Object.freeze({forecast,makeClock,mount,visibility,describeWx});
})(typeof window==='object'?window:globalThis);
