(function(root){
  'use strict';
  const MS_HOUR=3_600_000, MS_DAY=24*MS_HOUR;
  const stages=['New Moon','Waxing Crescent','First Quarter','Waxing Gibbous','Full Moon','Waning Gibbous','Last Quarter','Waning Crescent'];
  function dateParts(ms,zone,clock=false){
    const opts={timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'};
    if(clock)Object.assign(opts,{hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
    return Object.fromEntries(new Intl.DateTimeFormat('en-US',opts).formatToParts(ms)
      .filter(p=>p.type!=='literal').map(({type,value})=>[type,Number(value)]));
  }
  function zonedMidnight(ms,zone,offset=0){
    const {year,month,day}=dateParts(ms,zone);
    const local=Date.UTC(year,month-1,day+offset);
    let utc=local;
    for(let i=0;i<4;i++){
      const p=dateParts(utc,zone,true);
      const seen=Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute,p.second);
      if(seen===local)return utc;
      utc+=local-seen;
    }
    return utc;
  }
  function phaseName(angle){
    const phase=((angle%360)+360)%360;
    // Use a narrow window around each exact principal phase, rather than calling several days "Full Moon".
    const principal=Math.round(phase/90)*90;
    if(Math.abs(phase-principal)<=6)return stages[(principal/45)%8];
    return stages[1+2*Math.floor(phase/90)];
  }
  function calculate(place,zone,now=Date.now(),A=root.Astronomy){
    if(!A||typeof zone!=='string'||!zone||!Number.isFinite(place?.lat)||!Number.isFinite(place?.lon))return null;
    try {
      const day=zonedMidnight(now,zone), end=zonedMidnight(now,zone,1);
      const prior=zonedMidnight(now,zone,-1), after=zonedMidnight(now,zone,2);
      const obs=new A.Observer(place.lat,place.lon,0);
      const event=(callback,start,stop)=>{
        const hit=callback(new Date(start),(stop-start)/MS_DAY)?.date?.getTime();
        return Number.isFinite(hit)&&hit>=start&&hit<stop?hit:null;
      };
      const rise=(body,dir,start,stop)=>event((d,n)=>A.SearchRiseSet(body,obs,dir,d,n),start,stop);
      const height=(dir,alt)=>event((d,n)=>A.SearchAltitude(A.Body.Sun,obs,dir,d,n,alt),day,end);
      const dawn=rise(A.Body.Sun,1,day,end), dusk=rise(A.Body.Sun,-1,day,end);
      const dayValid=dawn!==null&&dusk!==null&&dawn<dusk;
      const isDay=dayValid&&(now>=dawn&&now<dusk);
      const nextDawn=dusk===null?null:rise(A.Body.Sun,1,end,after);
      const daylight=dayValid?dusk-dawn:null;
      const tonight=nextDawn!==null&&nextDawn>dusk?nextDawn-dusk:null;
      let span=null;
      if(dayValid){
        if(isDay)span=dusk-dawn;
        else if(now<dawn){const prev=rise(A.Body.Sun,-1,prior,day);if(prev!==null)span=dawn-prev}
        else {span=tonight;}
      }
      const angle=A.MoonPhase(new Date(now));
      const lit=A.Illumination(A.Body.Moon,new Date(now)).phase_fraction;
      const nextNew=A.SearchMoonPhase(0,new Date(now),40)?.date?.getTime();
      const moonrise=rise(A.Body.Moon,1,now,now+7*MS_DAY), moonset=rise(A.Body.Moon,-1,now,now+7*MS_DAY);
      return {zone,day,end,dawn,dusk,isDay,span,daylight,tonight,
        morning:[height(1,-4),height(1,6)], evening:[height(-1,6),height(-1,-4)],
        moonrise,moonset,nextNew:Number.isFinite(nextNew)?nextNew:null,
        phase:Number.isFinite(angle)?phaseName(angle):'', lit:Number.isFinite(lit)?lit:null,waxing:angle<180,
        nextRefresh:Math.min(end,...[dawn,dusk,moonrise,moonset].filter(t=>t!==null&&t>now))
      };
    }catch{return null;}
  }
  // The next rise/set tells us whether the Sun is up without a network
  // request or a time-zone lookup. Search from just AFTER the current instant
  // so sunrise is inclusive and sunset exclusive, even on the timer callback.
  function localDaylight(place,now=Date.now(),A=root.Astronomy){
    if(!A||!Number.isFinite(place?.lat)||!Number.isFinite(place?.lon))return null;
    try{
      const observer=new A.Observer(place.lat,place.lon,0), sun=A.Body.Sun;
      const date=new Date(now+1);
      const search=direction=>A.SearchRiseSet(sun,observer,direction,date,2)?.date?.getTime()??Infinity;
      const rise=search(1),set=search(-1),next=Math.min(rise,set);
      if(Number.isFinite(next))return {isDay:set<rise,nextChange:next};
      // In polar day/night there may be no crossing in the next two days.
      const eq=A.Equator(sun,date,observer,true,true);
      const altitude=A.Horizon(date,observer,eq.ra,eq.dec).altitude;
      return Number.isFinite(altitude)?{isDay:altitude>=-.833,nextChange:null}:null;
    }catch{return null}
  }
  function moonShape(lit,waxing){
    if(!Number.isFinite(lit)||lit<=0.001)return '';
    if(lit>=.999)return '<circle cx="50" cy="50" r="46"/>';
    const radius=46, sweep=waxing?1:0, mid=radius*Math.abs(2*lit-1);
    const inner=lit>.5?sweep:1-sweep;
    return '<path d="M50 4 A46 46 0 0 '+sweep+' 50 96 '+(mid<.01?'L50 4':'A'+mid.toFixed(2)+' 46 0 0 '+inner+' 50 4')+' Z"/>';
  }
  function moonArt(lit,waxing){
    const shape=moonShape(lit,waxing);
    return '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">'+
      '<circle cx="50" cy="50" r="46" class="sky2-moon-shadow"/>'+
      '<g class="sky2-moon-light">'+shape+'</g>'+
      '<g class="sky2-craters"><circle cx="61" cy="37" r="9"/><circle cx="61" cy="65" r="6"/>'+
      '<circle cx="74" cy="53" r="4"/><circle cx="20" cy="46" r="4"/><circle cx="29" cy="67" r="3"/></g>'+
      '<circle cx="50" cy="50" r="46" class="sky2-moon-rim"/></svg>';
  }
  let timer;
  function clear(panel,text='Calculating local sun and moon times…'){
    clearTimeout(timer);
    if(!panel)return;
    panel.querySelector('[data-sky=dateline]').textContent='';
    panel.querySelector('[data-sky-content]').hidden=true;
    const status=panel.querySelector('[data-sky-status]');
    status.hidden=false;status.textContent=text;
  }
  function render(panel,place,zone){
    if(!panel)return false;
    const now=Date.now(), data=calculate(place,zone,now);
    if(!data){clear(panel,'Local sun and moon times are unavailable.');return false;}
    clearTimeout(timer);
    const set=(name,value)=>{panel.querySelector('[data-sky="'+name+'"]').textContent=value;};
    const clock=new Intl.DateTimeFormat('en-US',{timeZone:zone,hour:'numeric',minute:'2-digit',hour12:true});
    const date=new Intl.DateTimeFormat('en-US',{timeZone:zone,month:'short',day:'numeric'});
    const time=t=>Number.isFinite(t)?clock.format(Math.round(t/60_000)*60_000).replace(/\s+/g,' '):'—';
    const next=t=>t!==null?(t>=data.end?date.format(t)+' · ':'')+time(t):'—';
    const duration=ms=>{
      const mins=Math.round(ms/60_000);
      return Math.floor(mins/60)+' hr '+mins%60+' min';
    };
    const range=([start,end])=>{
      const first=time(start),last=time(end);
      const compact=first.slice(-2)===last.slice(-2)&&first!=='—'?first.slice(0,-3):first;
      return start===null||end===null?'—':compact+'–'+last;
    };
    const localDate=new Intl.DateTimeFormat('en-US',{timeZone:zone,weekday:'long',month:'short',day:'numeric'}).format(now);
    const shortZone=new Intl.DateTimeFormat('en-US',{timeZone:zone,timeZoneName:'short'}).formatToParts(now).find(p=>p.type==='timeZoneName')?.value;
    set('dateline',localDate+(shortZone?' · '+shortZone:''));
    set('duration',data.daylight===null?'Not available':duration(data.daylight));
    set('dawn',time(data.dawn));set('dusk',time(data.dusk));
    set('morningRange',range(data.morning));set('eveningRange',range(data.evening));
    const nightRow=panel.querySelector('[data-sky=night]');
    nightRow.hidden=data.tonight===null;
    if(data.tonight!==null){
      const strong=panel.ownerDocument.createElement('strong');
      strong.textContent=duration(data.tonight);
      nightRow.replaceChildren('Tonight · ',strong,' of darkness');
    }else nightRow.textContent='';
    set('phase',data.phase?data.phase[0]+data.phase.slice(1).toLowerCase():'Phase unavailable');
    set('illumination',data.lit===null?'':(data.lit*100).toFixed(1)+'% illuminated');
    set('moonrise',next(data.moonrise));set('newMoon',data.nextNew===null?'—':date.format(data.nextNew));
    set('moonset',next(data.moonset));set('zone',clock.resolvedOptions().timeZone.replaceAll('_',' '));
    panel.querySelector('.sky2-arc').classList.toggle('sky2-arc-unavailable',data.daylight===null);
    panel.querySelector('[data-moon-art]').innerHTML=moonArt(data.lit,data.waxing);
    panel.querySelector('[data-sky-status]').hidden=true;
    panel.querySelector('[data-sky-content]').hidden=false;
    if(root.document)timer=setTimeout(()=>render(panel,place,zone),Math.max(500,Math.min(5*60_000,data.nextRefresh-now+250)));
    return true;
  }
  root.WCSky={calculate,localDaylight,zonedMidnight,phaseName,moonShape,render,clear};
})(typeof window==='object'?window:globalThis);
