export const page=String.raw`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Shift Replay · The Frocast</title>
<style>
:root{color-scheme:dark;--p:#25211f;--s:#312924;--ink:#f0e5d8;--muted:#cbbdb1;--accent:#e7be97;--line:#645448;--blue:#bfd5df;--green:#bdd6c3;--red:#ffd1b4}*{box-sizing:border-box}body{margin:0;background:var(--p);color:var(--ink);font:15px/1.45 system-ui,sans-serif}main,header{width:min(1050px,calc(100% - 34px));margin:auto}header{padding:14px 0;border-bottom:1px solid var(--line);display:flex;justify-content:space-between;align-items:center;gap:8px}header b{font:700 26px Georgia,serif}a{color:var(--accent)}button,select,input{font:inherit;color:var(--ink);background:var(--s);border:1px solid var(--line);border-radius:8px;padding:7px 10px}button{cursor:pointer}button:focus-visible,a:focus-visible,summary:focus-visible{outline:2px solid var(--accent);outline-offset:2px}button:disabled{opacity:.6;cursor:default}h1,h2,p{margin:0}h1{font:700 clamp(37px,6vw,59px)/1 Georgia,serif;letter-spacing:-.043em;margin:4px 0 7px}h2{font:700 20px/1.15 Georgia,serif}.kicker{color:var(--accent);font-size:11px;font-weight:800;letter-spacing:.12em;margin-top:19px}.intro{display:flex;justify-content:space-between;align-items:end;gap:12px;flex-wrap:wrap}.intro p,small,.foot{color:var(--muted)}.controls{display:flex;flex-wrap:wrap;align-items:center;gap:7px 12px;margin:16px 0 11px}.accent{background:#594331;color:#ffe8d1;border-color:#947155;font-weight:700}.status{color:var(--muted);font-size:13px;margin:7px 0}.board{border:1px solid var(--line);border-radius:12px;padding:11px 13px;background:var(--s);margin-top:12px}.axis,.lane{display:grid;grid-template-columns:185px minmax(0,1fr);gap:9px}.axis{color:var(--muted);font-size:11px;font-weight:700;min-height:25px}.lane{padding:10px 0;border-top:1px solid var(--line)}.lane small{display:block;margin-top:3px;font-size:11px}.grid{position:relative;min-height:41px}.grid .tick,.pin,.hour{position:absolute;left:var(--x)}.tick{font-variant-numeric:tabular-nums;transform:translateX(-50%);white-space:nowrap}.tick:first-child{transform:none}.tick:last-child{transform:translateX(-100%)}.hours .hour{top:0;bottom:0;width:var(--w);padding:1px 2px;border-radius:4px;overflow:hidden;font-size:10px;white-space:nowrap;text-align:center}.hour.high{background:#724c36}.hour.moderate{background:#594a37}.hour.low,.hour.none{background:#41443b}.hour.unknown{border-style:dashed;background:transparent}.hour.icing{background:#54373c;color:#ffd7db}.pin{transform:translateX(-50%);width:30px;height:34px;margin-top:1px;padding:0;background:none;border-color:transparent;font-weight:750;color:var(--blue);font-size:11px}.pin.first{transform:none}.pin.last{transform:translateX(-100%)}.pin.frost{color:var(--red)}.pin.clear{color:var(--green)}.pin em{display:block;font-style:normal}.pin:hover,.pin[aria-pressed=true]{background:#5b493a;border-color:var(--line)}.lane-copy{display:block;color:var(--muted);font-size:13px}.focus{padding:9px 11px;border:1px solid var(--line);border-radius:8px;margin:9px 0;min-height:40px;font-size:13px}.foot{font-size:12px;margin:10px 0 28px}.archive{border:1px solid var(--line);border-radius:8px;padding:7px 10px;margin-top:9px}.archive>summary{cursor:pointer;color:var(--accent)}.archive ul{padding-left:17px;font-size:13px}.archive code{overflow-wrap:anywhere;color:var(--blue)}dialog{max-width:min(510px,calc(100% - 22px));background:var(--s);color:var(--ink);padding:20px;border:1px solid var(--line);border-radius:12px}dialog::backdrop{background:#18110ddd}dialog h2{font-size:26px}dialog p{margin:5px 0;color:var(--muted);font-size:13px}dialog label{display:block;margin:7px 0}dialog :is(input[type=datetime-local],select){width:100%;margin-top:3px;display:block}fieldset{border:1px solid var(--line);margin:8px 0;border-radius:7px}.actions{display:flex;justify-content:end;gap:7px}.error{color:var(--red)}[hidden]{display:none!important}
@media(max-width:680px){.axis{display:none}.lane{display:block}.lane .grid{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;min-height:0}.grid .pin,.hours .hour{position:static;width:auto;height:auto;min-height:34px;padding:4px 7px;transform:none;border:1px solid var(--line)}}
</style></head><body>
<header><b>The Frocast</b><a href="/#deice-mode">Back to Deice Mode</a></header>
<main><p class="kicker">DEICE MODE / PRIVATE KSDF PILOT</p>
<div class="intro"><div><h1>Shift Replay</h1><p>What we expected. What was reported.</p></div><button type="button" class="accent" id="open">Log a surface check</button></div>
<div class="controls"><label>Shift <select id="shifts" disabled><option>Loading…</option></select></label><span id="window" class="status"></span></div><p id="status" class="status" role="status"></p>
<section class="board" id="board" aria-label="Shift timeline" hidden>
<div class="axis"><span>LOUISVILLE LOCAL TIME</span><div class="grid" id="ticks"></div></div>
<div class="lane"><div><h2>What we expected</h2><small id="forecastSource">Shift-start modeled forecast</small></div><div class="grid hours" id="forecast"></div></div>
<div class="lane"><div><h2>Airport observations</h2><small>Official METAR/SPECI · IEM archive</small></div><div class="grid" id="metar"></div></div>
<div class="lane"><div><h2>Surface checks</h2><small>Private reports · Not METAR</small></div><div class="grid" id="checks"></div></div>
</section>
<p id="focus" class="focus" aria-live="polite" hidden>Choose a timeline entry to see its details.</p>
<details class="archive" id="rawPanel" hidden><summary id="rawSummary">Official reports for this shift</summary><ul id="raw"></ul></details>
<details class="archive" id="allChecksPanel" hidden><summary>All surface checks for this shift</summary><ul id="allChecks"></ul></details>
<p class="foot">No report means unknown, not no frost. An individual check only describes the surface checked. Shift Replay is for review and planning, not aircraft inspection or operational clearance.</p>
</main>
<dialog id="log" aria-labelledby="logTitle"><form id="reportForm">
<h2 id="logTitle">Log a surface check</h2><p>KSDF · Louisville · This report stays in the private pilot. Do not enter aircraft or crew identifiers.</p>
<label>Observed at · Louisville local time<input name="local" type="datetime-local" required></label>
<label id="fold" hidden>Which occurrence of this repeated hour?<select name="occurrence"><option value="">Choose an occurrence</option><option value="first">First occurrence</option><option value="second">Second occurrence</option></select></label>
<label>Surface checked<select name="surface" required><option value="">Choose a surface</option><option value="wing">Aircraft wing</option><option value="fuselage">Aircraft fuselage</option><option value="tail">Aircraft tail</option><option value="other-aircraft-exterior">Other aircraft exterior</option></select></label>
<fieldset><legend>What did you see?</legend><label><input type="radio" name="result" required value="frost-observed"> Frost observed</label><label><input type="radio" name="result" value="checked-none-seen"> Checked, none seen</label></fieldset>
<p id="formStatus" class="error" role="status"></p>
<div class="actions"><button type="button" id="cancel">Cancel</button><button type="submit" class="accent" id="submit">Save check</button></div>
</form></dialog>
<script>
'use strict';
const by=id=>document.getElementById(id),zone='America/Kentucky/Louisville',form=by('reportForm'),dialog=by('log'),select=by('shifts');
const tf=new Intl.DateTimeFormat('en-US',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const df=new Intl.DateTimeFormat('en-US',{timeZone:zone,month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZoneName:'short'});
const names={'wing':'Aircraft wing','fuselage':'Aircraft fuselage','tail':'Aircraft tail','other-aircraft-exterior':'Other aircraft exterior'};
const outcomes={'frost-observed':'Frost observed','checked-none-seen':'Checked, none seen'};
let gen=0,chosen=null;
function elem(tag,text,cls){let n=document.createElement(tag);if(text!==null)n.textContent=text;if(cls)n.className=cls;return n}
function detail(t){by('focus').hidden=false;by('focus').textContent=t;}
function laneEmpty(l,t){l.replaceChildren(elem('span',t,'lane-copy'));}
async function call(query,options={}){
 const r=await fetch('/pilot/deice?'+query,{...options,credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json',...options.headers}});
 if(r.redirected||!r.headers.get('content-type')?.includes('application/json'))throw Error('Your pilot session may have expired. Reload this page to sign in again.');
 const d=await r.json();return {ok:r.ok,d};
}
function draw(d){
 by('board').hidden=false;detail('Choose a timeline entry to see its details.');
 const s=d.shift, span=s.end-s.start, x=t=>100*(t-s.start)/span;
 by('window').textContent=df.format(s.start)+' – '+df.format(s.end)+(s.state==='in-progress'?' · Shift in progress':'');
 const ticks=by('ticks');ticks.replaceChildren();for(let i=0;i<=4;i++){const e=elem('span',tf.format(s.start+i*span/4),'tick');e.style.setProperty('--x',i*25+'%');ticks.append(e);}
 const fc=by('forecast');fc.replaceChildren();by('forecastSource').textContent=d.forecast?'Saved '+df.format(d.forecast.issued)+' · '+d.forecast.assessed+' of '+d.forecast.hours+(d.forecast.basis==='airport-air'?' hourly air temperatures available':' hours assessed'):'Shift-start modeled forecast';
 if(!d.forecast)laneEmpty(fc,'No forecast snapshot saved for this shift.');
 else for(const row of d.forecast.rows){
   const type=row.kind==='icing'?'icing':d.forecast.basis==='airport-air'?'neutral':row.level===null?'unknown':row.level===2?'high':row.level===1?'moderate':row.noSignal?'none':'low';
   const label=d.forecast.basis==='airport-air'?(row.kind==='icing'?'Separate icing cue':row.airF==null?'No air temperature':row.kind==='missing'?'Air forecast · Weather data incomplete':row.kind==='wet'?'Air forecast · Fog or precipitation':row.clearCalm?'Air forecast · Clearer and calmer':'Airport air forecast'):{icing:'Icing concern',unknown:'Not assessed',high:'High frost potential',moderate:'Moderate frost potential',none:'No modeled signal',low:'Low frost potential'}[type];
   const b=elem('button',tf.format(row.ts),'hour '+type);b.type='button';b.style.setProperty('--x',x(row.ts)+'%');b.style.setProperty('--w',(Math.min(3600000,s.end-row.ts)/span*100)+'%');b.setAttribute('aria-label',tf.format(row.ts)+' '+label);b.title=b.getAttribute('aria-label');
   b.onclick=()=>detail(df.format(row.ts)+' · '+label+(row.airF==null?'':' · Air '+row.airF+'°F')+' · Shift-start forecast, not an observation.');fc.append(b);
 }
 function point(box,ts,label,note,cls){
   const v=x(ts),b=elem('button',null,'pin '+(cls||'')+(v<3?' first':'')+(v>97?' last':''));
   b.type='button';b.style.setProperty('--x',v+'%');b.append(elem('em',label),elem('span',tf.format(ts)));
   b.title=note;b.setAttribute('aria-label',note);b.onclick=()=>detail(note);box.append(b);
 }
 const m=by('metar'), raw=by('raw');m.replaceChildren();raw.replaceChildren();
 by('rawPanel').hidden=!d.metar.rows.length;by('rawSummary').textContent=d.metar.rows.length+' official reports for this shift';
 if(!d.metar.rows.length)laneEmpty(m,d.metar.available?'No archive reports for this shift yet.':'METAR archive is unavailable right now.');
 let last=-100;
 for(const o of d.metar.rows){
   const lab=o.airF==null?'Report':Math.round(o.airF)+'°F', note=df.format(o.ts)+' · '+o.raw;
   if(x(o.ts)-last>=8){point(m,o.ts,lab,note);last=x(o.ts);}
   const li=elem('li',null);li.append(elem('span',df.format(o.ts)+' · '),elem('code',o.raw));raw.append(li);
 }
 const c=by('checks'),all=by('allChecks');c.replaceChildren();all.replaceChildren();by('allChecksPanel').hidden=!d.checks.length;
 if(!d.checks.length)laneEmpty(c,'No surface reports.');
 last=-100;
 for(const o of d.checks){
   const frost=o.result==='frost-observed', note=df.format(o.observed_at)+' · '+outcomes[o.result]+' · '+names[o.surface]+'. Time observed, not onset.';
   if(x(o.observed_at)-last>=8){point(c,o.observed_at,frost?'Frost':'None',note,frost?'frost':'clear');last=x(o.observed_at);}
   all.append(elem('li',note));
 }
}
async function load(day,message=''){
 const mine=++gen;by('status').textContent='Loading shift…';
 try{
  const {d,ok}=await call('action=replay'+(day?'&day='+encodeURIComponent(day):''));
  if(mine!==gen)return;
  if(!ok)throw Error(d.error||'Couldn’t load this shift.');
  select.replaceChildren(...d.shifts.map(s=>{const o=elem('option',s.day+(s.state==='in-progress'?' · In progress':''));o.value=s.day;return o;}));select.disabled=false;select.value=d.shift.day;
  chosen=d.shift;draw(d);by('status').textContent=message;
 }catch(e){if(mine===gen)by('status').textContent=e.message;}
}
function localNow(){
 const f=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const x=Object.fromEntries(f.formatToParts().filter(p=>p.type!=='literal').map(p=>[p.type,p.value]));
 return x.year+'-'+x.month+'-'+x.day+'T'+x.hour+':'+x.minute;
}
by('open').onclick=()=>{form.reset();form.elements.local.value=localNow();by('fold').hidden=true;by('formStatus').textContent='';dialog.showModal();};
by('cancel').onclick=()=>dialog.close();
form.elements.local.oninput=()=>{by('fold').hidden=true;form.elements.occurrence.value='';};
form.onsubmit=async e=>{
 e.preventDefault();const d=new FormData(form);by('submit').disabled=true;
 try{
  const report={local:d.get('local'),surface:d.get('surface'),result:d.get('result')};
  if(!by('fold').hidden)report.occurrence=d.get('occurrence');
  const res=await call('action=log',{method:'POST',headers:{'Content-Type':'application/json','X-Frocast-Pilot':'1'},body:JSON.stringify(report)});
  if(!res.ok){if(res.d.code==='repeated_hour')by('fold').hidden=false;throw Error(res.d.error||'Couldn’t save that check.');}
  dialog.close();await load(res.d.day,res.d.duplicate?'That check was already saved.':'Surface check saved in the private pilot.');
 }catch(e){by('formStatus').textContent=e.message;}finally{by('submit').disabled=false;}
};
select.onchange=()=>load(select.value);
void load();if(location.hash==='#log')by('open').click();
</script></body></html>`;
