(function(root){
  'use strict';
  const N=5,TTL=12*60_000;
  const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
  function grid(v){
    const world=256*2**v.z;
    const step=Math.max(2**Math.ceil(Math.log2(Math.max(v.w,v.h)/3)),world/4096);
    const n=Math.floor((v.left+v.w/2)/step+.5)*step;
    const m=Math.floor((v.top+v.h/2)/step+.5)*step;
    const left=n-2*step,top=m-2*step,points=[];
    for(let y=0;y<N;y++)for(let x=0;x<N;x++){
      const fx=(left+x*step)/world,fy=(top+y*step)/world;
      const lat=Math.atan(Math.sinh(Math.PI*(1-2*fy)))*180/Math.PI,lon=fx*360-180;
      points.push({lat:lat.toFixed(4),lon:lon.toFixed(4),supported:lat>15&&lat<58&&lon>-140&&lon<-55});
    }
    const key=[left/world,top/world,step/world].join('|');
    return {left,top,step,key,points};
  }
  function parse(data,indices,now=Date.now()){
    if(!Array.isArray(data))data=[data];
    if(data.length!==indices.length)return null;
    const values=Array(N*N).fill(null);
    let t=null;
    for(const [i,d] of data.entries()){
      const r=d?.current,when=r?.time*1000;
      if(!Number.isFinite(when)||when>now+60_000||when<now-45*60_000||d?.current_units?.wind_speed_10m!=='m/s')continue;
      const a=r.wind_speed_10m,dir=r.wind_direction_10m;
      if(!Number.isFinite(a)||a<0||a>100||!Number.isFinite(dir)||dir<0||dir>360)continue;
      if(t!==null&&when!==t)continue;
      t=when;
      const radians=dir*Math.PI/180;
      // Reported direction is where wind comes from. Canvas positive y is south.
      values[indices[i]]=[-a*Math.sin(radians),a*Math.cos(radians)];
    }
    return t===null?null:{values,t};
  }
  function sample(g,values,x,y){
    const a=(x-g.left)/g.step,b=(y-g.top)/g.step;
    if(a<0||b<0||a>N-1||b>N-1)return null;
    const c=Math.min(N-2,Math.floor(a)),r=Math.min(N-2,Math.floor(b)),i=r*N+c,fx=a-c,fy=b-r;
    const vs=[values[i],values[i+1],values[i+N],values[i+N+1]];
    if(vs.some(v=>v===null))return null;
    const ws=[(1-fx)*(1-fy),fx*(1-fy),(1-fx)*fy,fx*fy];
    return [vs.reduce((a,v,i)=>a+v[0]*ws[i],0),vs.reduce((a,v,i)=>a+v[1]*ws[i],0)];
  }
  function make(canvas,controls,button,note){
    const ctx=canvas.getContext('2d'),cache=new Map();
    const media=root.matchMedia('(prefers-reduced-motion: reduce)');
    let enabled=false,active=Boolean(!media.matches),manual=false,v,g,current,timer,raf,ctl,loadingKey='',last=0,p=[];
    const format=t=>new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(t);
    function stop(){
      if(raf)root.cancelAnimationFrame(raf);
      raf=null;last=0;
    }
    function reset(){
      if(!ctx||!v)return;
      const d=Math.min(1.5,root.devicePixelRatio||1);
      canvas.width=Math.round(v.w*d);canvas.height=Math.round(v.h*d);
      ctx.setTransform(d,0,0,d,0,0);
    }
    const velocity=(x,y)=>current&&sample(g,current.values,x+v.left,y+v.top);
    const clear=()=>{if(ctx&&v)ctx.clearRect(0,0,v.w,v.h);};
    function stroke(segments){
      if(!segments.length)return;
      ctx.lineCap='round';ctx.beginPath();
      for(const item of segments){ctx.moveTo(item[0],item[1]);ctx.lineTo(item[2],item[3]);}
      ctx.lineWidth=3;ctx.strokeStyle='rgba(3,18,37,.67)';ctx.stroke();
      ctx.lineWidth=1.35;ctx.strokeStyle='rgba(224,251,255,.91)';ctx.stroke();
    }
    function arrows(){
      clear();const lines=[];
      for(let x=30;x<v.w;x+=52)for(let y=30;y<v.h;y+=52){
        const wind=velocity(x,y);if(!wind)continue;
        const n=Math.hypot(...wind);if(n<.32)continue;
        const dx=wind[0]/n,dy=wind[1]/n,k=clamp(n*1.6,5,17),tx=x+dx*k,ty=y+dy*k;
        lines.push([x,y,tx,ty],[tx,ty,tx-3*dx-2*dy,ty-3*dy+2*dx],[tx,ty,tx-3*dx+2*dy,ty-3*dy-2*dx]);
      }
      stroke(lines);
    }
    function seed(randomAge=false){return {x:Math.random()*v.w,y:Math.random()*v.h,age:randomAge?Math.random()*1.6:0};}
    function animate(ts){
      raf=null;
      if(!enabled||!active||!current||document.hidden)return;
      if(!last)last=ts-22;
      const elapsed=ts-last;
      if(elapsed>=19){
        last=ts;
        const dt=Math.min(.055,elapsed/1000),lines=[];
        ctx.globalCompositeOperation='destination-out';ctx.fillStyle='rgba(0,0,0,.19)';
        ctx.fillRect(0,0,v.w,v.h);ctx.globalCompositeOperation='source-over';
        p=p.map(pt=>{
          const vec=velocity(pt.x,pt.y);
          if(!vec||pt.age>2.5||pt.x<0||pt.x>v.w||pt.y<0||pt.y>v.h)return seed();
          const k=dt*11,x=pt.x+k*vec[0],y=pt.y+k*vec[1];
          if(Math.hypot(...vec)>.18)lines.push([pt.x,pt.y,x,y]);
          return {x,y,age:pt.age+dt};
        });
        stroke(lines);
      }
      raf=root.requestAnimationFrame(animate);
    }
    function apply(){
      stop();clear();
      const possible=Boolean(ctx&&enabled&&current);
      button.disabled=!possible;button.textContent=active?'Pause wind':'Animate wind';
      if(!possible)return;
      if(!active){arrows();return;}
      if(document.hidden)return;
      p=Array.from({length:clamp(Math.round(v.w*v.h/4100),48,250)},()=>seed(true));
      raf=root.requestAnimationFrame(animate);
    }
    button.addEventListener('click',()=>{manual=true;active=!active;apply();});
    media.addEventListener?.('change',e=>{if(!manual){active=!e.matches;apply();}});
    document.addEventListener('visibilitychange',()=>{if(enabled)apply();});
    const covered=(group,result)=>result.values.some((x,i)=>x&&i%N<N-1&&i+N+1<result.values.length&&result.values[i+1]&&result.values[i+N]&&result.values[i+N+1]);
    function set(result){
      current=result&&covered(g,result)?result:null;
      note.textContent=current?'NOAA HRRR wind flow · valid '+format(current.t)+' · modeled 10 m winds':'Wind direction unavailable here. The wind-speed map is separate.';
      apply();
    }
    async function fetchGrid(group){
      const indices=group.points.flatMap((p,i)=>p.supported?[i]:[]);
      if(indices.length<4){set(null);return;}
      if(!enabled||g.key!==group.key)return;
      ctl?.abort();const req=new AbortController();ctl=req;loadingKey=group.key;
      const expiry=setTimeout(()=>req.abort(),11000);
      try{
        const pts=indices.map(i=>group.points[i]);
        const q=new URLSearchParams({latitude:pts.map(p=>p.lat).join(','),longitude:pts.map(p=>p.lon).join(','),
          current:'wind_speed_10m,wind_direction_10m',models:'ncep_hrrr_conus',wind_speed_unit:'ms',timeformat:'unixtime',forecast_days:'1'});
        const res=await fetch('/api/weather?url='+encodeURIComponent('https://api.open-meteo.com/v1/forecast?'+q),{signal:req.signal});
        if(!res.ok)throw Error('Wind source unavailable');
        const result=parse(await res.json(),indices);
        if(!enabled||g.key!==group.key||ctl!==req)return;
        if(!result){set(null);return;}
        cache.set(group.key,{result,checked:Date.now()});
        if(cache.size>20)cache.delete(cache.keys().next().value);
        set(result);
      }catch{if(enabled&&g.key===group.key&&ctl===req)set(null);}
      finally{clearTimeout(expiry);if(ctl===req){ctl=null;loadingKey='';}}
    }
    function update(view){
      if(!view?.w||!view.h)return;
      enabled=true;controls.hidden=false;canvas.hidden=false;
      const group=grid(view),prev=g?.key,changedSize=v?.w!==view.w||v?.h!==view.h;
      const moved=!v||v.left!==view.left||v.top!==view.top||v.z!==view.z;
      v=view;g=group;
      if(changedSize)reset();
      const known=cache.get(group.key);
      if(known&&Date.now()-known.checked<TTL){
        if(moved||changedSize||current!==known.result)set(known.result);
        return;
      }
      if(prev!==group.key){
        ctl?.abort();ctl=null;loadingKey='';current=null;apply();
      }
      if(loadingKey===group.key)return;
      clearTimeout(timer);
      if(!ctx){note.textContent='Wind animation is not supported in this browser.';return;}
      note.textContent='Loading modeled wind direction…';
      timer=setTimeout(()=>fetchGrid(group),220);
    }
    function hide(){
      enabled=false;controls.hidden=true;canvas.hidden=true;clearTimeout(timer);
      ctl?.abort();ctl=null;loadingKey='';current=null;stop();clear();
    }
    return {update,hide};
  }
  root.WCWindFlow={grid,parse,sample,make};
})(typeof window==='object'?window:globalThis);
