(function (root) {
  'use strict';
  const INTERVAL=5*60_000;
  const rank={Extreme:4,Severe:3,Moderate:2,Minor:1,Unknown:0};
  const str=value=>typeof value==='string'?value.trim():'';
  const time=value=>Date.parse(str(value));
  function normalize(feed, now=Date.now()) {
    if (!Array.isArray(feed?.features)) throw new Error('Invalid NWS alert response');
    const seen=new Set(), alerts=[];
    for (const feature of feed.features) {
      const p=feature?.properties, name=str(p?.event), id=str(feature?.id)||str(p?.id);
      if (!name||!id||seen.has(id)||p.status!=='Actual'||p.messageType==='Cancel') continue;
      const starts=time(p.effective), end=time(p.ends), expires=time(p.expires);
      const cutoff=Math.min(Number.isFinite(end)?end:Infinity,Number.isFinite(expires)?expires:Infinity);
      if (starts>now||cutoff<=now||!Number.isFinite(cutoff)) continue;
      seen.add(id);
      alerts.push({id,name,cutoff,end,expires,severity:str(p.severity),headline:str(p.headline),description:str(p.description),instructions:str(p.instruction),area:str(p.areaDesc)});
    }
    return alerts.sort((a,b)=>(rank[b.severity]||0)-(rank[a.severity]||0)||a.cutoff-b.cutoff||a.id.localeCompare(b.id));
  }
  function localTime(ms, zone) {
    const opts={weekday:'short',hour:'numeric',minute:'2-digit',timeZoneName:'short'};
    if (zone) try {return new Intl.DateTimeFormat('en-US',{...opts,timeZone:zone}).format(ms)} catch {}
    return new Intl.DateTimeFormat('en-US',{...opts,timeZone:'UTC'}).format(ms);
  }
  function create({container,status,document,load,now=Date.now,delay=setTimeout,cancel=clearTimeout}) {
    let key='', point, zone, request, alerts=[], expiryTimer, checkTimer, lastAttempt, signature='';
    function make(tag, cls, value) {
      const el=document.createElement(tag);
      if (cls) el.className=cls;
      if (value) el.textContent=value;
      return el;
    }
    function render() {
      cancel(expiryTimer);
      alerts=alerts.filter(a=>a.cutoff>now());
      const next=JSON.stringify([key,zone,alerts]);
      if (next!==signature) {
        const openIds=new Set([...container.querySelectorAll('details[open]')].map(el=>el.dataset.alertId));
        const focused=document.activeElement?.closest?.('[data-alert-id]')?.dataset.alertId;
        const cards=alerts.map(a=>{
          const card=make('details','nws-alert');card.dataset.alertId=a.id;card.open=openIds.has(a.id);
          if (rank[a.severity]>=3) card.dataset.urgent='';
          const summary=make('summary','nws-alert-summary');
          const label=make('span','nws-alert-label');
          const icon=make('span','nws-alert-icon','⚠');icon.setAttribute('aria-hidden','true');
          label.append(icon,make('span','', 'NWS ALERT'));
          const name=make('strong','nws-alert-name',a.name);
          const bottom=make('span','nws-alert-bottom');
          const timing=Number.isFinite(a.end)?'Until '+localTime(a.end,zone):'Message expires '+localTime(a.expires,zone);
          bottom.append(make('span','nws-alert-time',timing),make('span','nws-alert-action'));
          summary.append(label,name,bottom);
          const body=make('div','nws-alert-body');
          for (const s of [a.headline,a.area&&'Affected areas: '+a.area,a.description,a.instructions]) if (s) body.append(make('p','',s));
          const link=make('a','','Official NWS forecast and alerts ↗');
          link.href='https://forecast.weather.gov/MapClick.php?'+new URLSearchParams({lat:point.lat,lon:point.lon});
          link.target='_blank';link.rel='noopener';
          body.append(link);card.append(summary,body);return card;
        });
        container.replaceChildren(...cards);
        container.hidden=!cards.length;
        if (focused) cards.find(card=>card.dataset.alertId===focused)?.firstElementChild?.focus({preventScroll:true});
        signature=next;
      }
      if (alerts.length) expiryTimer=delay(render,Math.min(2147483647,Math.max(0,Math.min(...alerts.map(a=>a.cutoff))-now())));
    }
    function schedule() {
      cancel(checkTimer);
      if (!document.hidden&&point) checkTimer=delay(check,Math.max(0,lastAttempt+INTERVAL-now()));
    }
    function check() {
      if (!point||document.hidden||request) return request;
      const target=point;
      lastAttempt=now();cancel(checkTimer);
      const url='https://api.weather.gov/alerts/active?point='+target.lat+','+target.lon;
      request=Promise.resolve().then(()=>load(url)).then(feed=>{
        if (point!==target) return;
        alerts=normalize(feed,now());status.textContent='';status.hidden=true;render();
      }).catch(()=>{
        if (point!==target) return;
        alerts=[];render();status.textContent='NWS alerts could not be checked.';status.hidden=false;
      }).finally(()=>{
        if (point===target) {request=null;schedule();}
      });
      return request;
    }
    function setLocation(location) {
      const {lat,lon,timeZone}=location;
      const next=lat+','+lon;
      if (key!==next) {
        key=next; point={lat,lon};zone=timeZone;request=null;lastAttempt=-Infinity;alerts=[];
        status.textContent='';status.hidden=true;render();cancel(checkTimer);
      }
      return check();
    }
    function setZone(next) {if (typeof next==='string'&&next&&next!==zone) {zone=next;render();}}
    function resume() {
      render();
      if (!document.hidden&&point&&now()-lastAttempt>=INTERVAL) return check();
      schedule();
    }
    return {setLocation,setZone,resume};
  }
  root.WCNwsAlerts={create,normalize,localTime};
})(globalThis);
