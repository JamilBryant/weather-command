/* DE-ICE WEATHER COMMAND · interactive NOAA/NWS radar */
(function RadarApp() {
  'use strict';
  const {products,overlayRequest,forecastTiles,forecastHour,futureMetadata,futureFrames,futureTiles,futureCrop,futureCoverage}=window.WCMapProducts;
  const {padded,contains,overlaps,offset,project,gestureCenter}=window.WCRadarViewport;
  const SERVICE = 'https://mapservices.weather.noaa.gov/eventdriven/rest/services/radar/radar_base_reflectivity_time/ImageServer';
  const ORIGIN = 20037508.342789244;
  const STEP = 900;
  const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
  const world = z => 256 * 2 ** z;
  const point = (lat, lon, z) => {
    const size = world(z), sin = Math.sin(clamp(lat, -85, 85) * Math.PI / 180);
    return {x: (lon + 180) / 360 * size, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size};
  };
  function imageRequest(view, frame) {
    const scale = 2 * ORIGIN / world(view.z);
    const bbox = [view.left * scale - ORIGIN, ORIGIN - (view.top + view.h) * scale,
      (view.left + view.w) * scale - ORIGIN, ORIGIN - view.top * scale];
    const ratio = Math.min(1, 1400 / Math.max(view.w, view.h));
    const query = new URLSearchParams({
      bbox:bbox.map(x => x.toFixed(2)).join(','), bboxSR:3857, imageSR:3857,
      size:[Math.max(1, Math.round(view.w * ratio)), Math.max(1, Math.round(view.h * ratio))].join(','),
      format:'png32', interpolation:'RSP_NearestNeighbor', adjustAspectRatio:'false', f:'image'
    });
    if (frame?.id !== undefined) query.set('mosaicRule', JSON.stringify({mosaicMethod:'esriMosaicLockRaster',lockRasterIds:[frame.id]}));
    else if (frame?.bucket) query.set('_', frame.bucket);
    return SERVICE + '/exportImage?' + query;
  }
  const CATALOG = SERVICE + '/query?' + new URLSearchParams({
    where:'category=1', outFields:'objectid,idp_validtime,idp_subset', orderByFields:'idp_validtime DESC',
    returnGeometry:'false', resultRecordCount:72, f:'json'
  });
  const getAttr = (row,k) => Object.entries(row?.attributes || {}).find(([name]) => name.toLowerCase() === k)?.[1];
  function framesOf(data, now) {
    const known = new Map();
    for (const row of data?.features || []) {
      // The catalog interleaves geographic mosaics; only CONUS rasters cover KSDF.
      if(getAttr(row,'idp_subset')!=='CONUS') continue;
      const id = getAttr(row,'objectid'), t = getAttr(row,'idp_validtime');
      if (Number.isInteger(id) && Number.isFinite(t) && t <= now + 120000 && t >= now - 4 * 3600000 && !known.has(t)) known.set(t,{id,t});
    }
    const frames = [...known.values()].sort((a,b) => a.t-b.t);
    const earliest = frames.at(-1)?.t - 50 * 60000;
    return frames.filter(f => f.t >= earliest).slice(-10);
  }
  function textTime(t) {
    return new Intl.DateTimeFormat(undefined, {month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(t);
  }
  let app;
  function mount(root) {
    root.innerHTML = `
      <div class="wr-shell">
        <div class="wr-bar">
          <div class="wr-mode-group" role="group" aria-label="Reflectivity mode">
            <button type="button" class="wr-mode" data-mode="radar" aria-pressed="true">Radar</button>
            <button type="button" class="wr-mode" data-mode="futurecast" aria-pressed="false">Futurecast</button>
          </div>
          <strong class="wr-active-title">Radar</strong>
          <time class="wr-frame-time" hidden></time>
          <span class="wr-eyebrow wr-source-name">NOAA / NWS · CONUS MRMS</span>
          <label class="wr-picker"><span class="wr-layers-label" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/></svg>Layers</span><select class="wr-product" aria-label="Map layers">${Object.entries(products).map(([key,p])=>'<option value="'+key+'">'+p.label+'</option>').join('')}</select></label>
        </div>
        <div class="wr-stage">
          <div class="wr-view" role="region" aria-label="Interactive weather map. Arrow keys to pan, plus and minus to zoom." tabindex="0">
            <div class="wr-pan"><div class="wr-base" aria-hidden="true"></div><svg class="wr-vector" aria-hidden="true" hidden></svg><div class="wr-layer" aria-hidden="true"></div><canvas class="wr-wind-canvas" aria-hidden="true" hidden></canvas><svg class="wr-map-labels" aria-hidden="true" hidden></svg><div class="wr-pin" aria-hidden="true"></div></div>
          </div>
          <div class="wr-zoom">
            <button type="button" class="wr-in" aria-label="Zoom in">+</button>
            <button type="button" class="wr-out" aria-label="Zoom out">−</button>
            <button type="button" class="wr-home" aria-label="Center on selected location" title="Center on selected location">⌖</button>
          </div>
        </div>
        <div class="wr-controls" hidden>
          <button type="button" class="wr-play" aria-label="Play recent radar frames" aria-pressed="false">▶</button>
          <label class="wr-range-label"><span>Recent observations</span><input class="wr-range" type="range" min="0" max="0" value="0" aria-label="Radar observation frame"></label>
          <button type="button" class="wr-latest" aria-label="Show the latest radar frame">Latest</button>
        </div>
        <div class="wr-meta">
          <p class="wr-status" role="status">Loading map…</p>
          <div class="wr-wind-controls" hidden><button type="button" class="wr-wind-animation" disabled>Pause wind</button><span class="wr-wind-status" role="status">Loading modeled wind direction…</span></div>
          <div class="wr-layer-key" hidden></div>
          <div class="wr-links"><a class="wr-source-link" href="https://radar.weather.gov/" target="_blank" rel="noopener">Open official NWS radar ↗</a> · <a href="https://www.naturalearthdata.com/" class="wr-natural-credit" hidden>Natural Earth</a><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a></div>
          <div class="wr-note">Continental U.S. radar; reflectivity does not identify precipitation type or runway conditions.</div>
        </div>
      </div>`;
    const $ = s => root.querySelector(s);
    const view = $('.wr-view'), base = $('.wr-base'), pan = $('.wr-pan'), layer = $('.wr-layer'), pin = $('.wr-pin');
    const status = $('.wr-status'), range = $('.wr-range'), controls = $('.wr-controls'), play = $('.wr-play');
    const frameClock=$('.wr-frame-time');
    const vector=window.WCRadarBasemap?.make($('.wr-vector'),$('.wr-map-labels'),()=>{
      if(visible&&center){if(gesture){deferredDraw=true;return;}renderBase(viewport());writeStatus();}
    });
    const windFlow=window.WCWindFlow?.make($('.wr-wind-canvas'),$('.wr-wind-controls'),$('.wr-wind-animation'),$('.wr-wind-status'));
    const zoomIn = $('.wr-in'), zoomOut = $('.wr-out'), picker=$('.wr-product'), modes=root.querySelectorAll('.wr-mode');
    let product='radar',manualProduct=false,snowCache,snowRequest;
    let z=7, center, site, visible=false, requestCtl, viewKey='', lastFrame='', loadId=0, retryId, resizeId, refreshId, playId;
    let frames=[], index=-1, future=[], futureIndex=0, futureUnavailable=false, cacheAt=0, playing=false, tileGeneration=0, baseNotice='', radarNotice='', wanted='';
    const tiles=new Map(), pointers=new Map(), frameImages=new Map();
    let gesture,tap,tapReady=false, motionFrame=0, shownRadar=null, shownTiles=null, deferredDraw=false;
    const viewport = () => {
      const w=view.clientWidth,h=view.clientHeight;
      return {w,h,z,left:Math.floor(center.x-w/2),top:Math.floor(center.y-h/2)};
    };
    function writeStatus() {
      status.textContent = [radarNotice, baseNotice].filter(Boolean).join(' · ');
    }
    function showFrameTime(t){
      frameClock.hidden=!Number.isFinite(t);
      if(frameClock.hidden){frameClock.removeAttribute('datetime');frameClock.textContent='';return;}
      frameClock.dateTime=new Date(t).toISOString();
      frameClock.textContent=new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(t);
    }
    function renderBase(v) {
      const vectorState=vector?.update(v,point(site.stationLat,site.stationLon,v.z));
      const vectorReady=vectorState===true;
      base.hidden=Boolean(vectorState);
      $('.wr-natural-credit').hidden=!vectorReady;
      $('a[href="https://www.openstreetmap.org/copyright"]').hidden=Boolean(vectorState);
      if(vectorState){++tileGeneration;baseNotice='';for(const img of tiles.values())img.remove();tiles.clear();return;}
      const found=new Set(), generation=++tileGeneration;
      let total=0, failed=0;
      const tall=2 ** z;
      for(let x=Math.floor(v.left/256); x<=Math.floor((v.left+v.w-1)/256); x++) {
        for(let y=Math.floor(v.top/256);y<=Math.floor((v.top+v.h-1)/256);y++) {
          if(y<0||y>=tall||x<0||x>=tall) continue;
          const id=z+'/'+x+'/'+y;
          let img=tiles.get(id);
          if(!img) {
            img=new Image();
            img.alt=''; img.draggable=false; img.decoding='async';
            img.src='https://tile.openstreetmap.org/'+id+'.png';
            tiles.set(id,img); base.append(img);
          }
          total++; found.add(id);
          img.style.left=x*256-v.left+'px';img.style.top=y*256-v.top+'px';
          const markFailure=()=>{if(generation===tileGeneration&&++failed===total){baseNotice='Street map unavailable';writeStatus();}};
          img.onerror=markFailure;
          img.onload=()=>{if(generation===tileGeneration&&baseNotice){baseNotice='';writeStatus();}};
          if(img.complete&&!img.naturalWidth) queueMicrotask(markFailure);
        }
      }
      for(const [id,img] of tiles) if(!found.has(id)){img.remove();tiles.delete(id);}
    }
    const sequence=()=>product==='futurecast'?future:product==='radar'?frames:[];
    const frameIndex=()=>product==='futurecast'?futureIndex:index;
    const earliest=()=>product==='futurecast'?0:Math.max(0,frames.length-1);
    function setPlay(on) {
      playing=!!on && sequence().length > 1;
      clearTimeout(playId);
      play.textContent=playing?'Ⅱ':'▶';
      play.setAttribute('aria-label', playing?'Pause radar animation':product==='futurecast'?'Play forecast frames':'Play recent radar frames');
      play.setAttribute('aria-pressed', String(playing));
      if(playing) scheduleFrame();
    }
    function scheduleFrame() {
      clearTimeout(playId);
      if(playing&&visible&&!pointers.size) playId=setTimeout(()=>{if(!pointers.size)select((frameIndex()+1)%sequence().length);},frameIndex()===sequence().length-1?1450:STEP);
    }
    function renderFrame(v=viewport()) {
      if(!visible||!v.w||!v.h) return;
      if(gesture){deferredDraw=true;return;}
      if(product==='wind')windFlow?.update(v);
      if(product==='futurecast'){renderFuture(v);return;}
      if(product!=='radar'){renderOverlay(v);return;}

      const frame=frames[index] || {bucket: Math.floor(Date.now()/300000)};
      const frameKey=frame.id ?? 'latest:'+frame.bucket;
      const label=frame.t?'Observed '+textTime(frame.t)+(Date.now()-frame.t>20*60000?' · delayed':''):
        'Latest available image · observation time unavailable';
      const reusable=[...frameImages.values()].find(e=>e.frameKey===frameKey&&contains(e.box,v));
      const box=reusable?.box||padded(v,Math.min(320,Math.max(160,Math.round(Math.min(v.w,v.h)*.65))));
      const key=frameKey+'|'+[box.z,box.left,box.top,box.w,box.h].join('|');
      function position(entry,view){
        const projected=project(entry.box,view);
        const [x,y]=offset(projected,view);
        Object.assign(entry.img.style,{left:x+'px',top:y+'px',width:projected.w+'px',height:projected.h+'px'});
      }
      if(shownRadar&&overlaps(project(shownRadar.box,v),v)){
        position(shownRadar,v);
        if(shownRadar.frameKey!==frameKey||!contains(shownRadar.box,v)){
          radarNotice='Previous radar imagery shown · updating coverage';writeStatus();
        }
      }else if(shownRadar){
        layer.replaceChildren();shownRadar=null;lastFrame='';showFrameTime();
      }
      if(wanted===key){if(lastFrame===key)scheduleFrame();return;}
      wanted=key;
      const id=++loadId;
      clearTimeout(retryId);
      let entry=reusable;
      let newImage=false;
      if(!entry){
        const img=new Image();img.alt='';img.draggable=false;img.decoding='async';
        img.className='wr-buffered-radar';
        img.style.width=box.w+'px';img.style.height=box.h+'px';
        entry={box,img,frameKey};
        frameImages.set(key,entry);newImage=true;
        while(frameImages.size>12) frameImages.delete(frameImages.keys().next().value);
      }
      const {img}=entry;
      function ready(){
        if(id!==loadId||!visible) return;
        clearTimeout(retryId);
        if(gesture){wanted='';deferredDraw=true;return;}
        const currentView=viewport();
        if(!contains(box,currentView)){wanted='';renderFrame(currentView);return;}
        position(entry,currentView);
        if(shownRadar!==entry)layer.replaceChildren(img);
        shownRadar=entry;lastFrame=key;
        showFrameTime(frame.t);
        radarNotice=label;
        range.setAttribute('aria-valuetext',label);
        writeStatus();scheduleFrame();
      }
      function fail(){
        if(id!==loadId||!visible) return;
        clearTimeout(retryId);
        frameImages.delete(key);wanted='';
        if(gesture){deferredDraw=true;return;}
        if(shownRadar&&overlaps(project(shownRadar.box,viewport()),viewport())){
          radarNotice='Previous radar imagery shown · unable to load full coverage';
        }else{
          layer.replaceChildren();shownRadar=null;lastFrame='';showFrameTime();
          radarNotice='Radar image unavailable. Open official NWS radar.';
        }
        writeStatus();setPlay(false);
      }
      if(!shownRadar){radarNotice='Loading radar image…';writeStatus();}
      img.onload=ready;img.onerror=fail;
      if(newImage)img.src=imageRequest(box,frame);
      else if(img.complete){img.naturalWidth?ready():fail();return;}
      retryId=setTimeout(fail,12500);
    }
    function renderFuture(v){
      const frame=future[futureIndex];
      if(!frame){
        showFrameTime();
        radarNotice=futureUnavailable?'A current Futurecast run is unavailable. Switch to Radar for observations.':'Loading Futurecast…';
        writeStatus();return;
      }
      const key='futurecast|'+viewKey+'|'+frame.key+'|'+frame.lead;
      if(wanted===key){if(lastFrame===key)scheduleFrame();return;}
      wanted=key;
      const id=++loadId;
      clearTimeout(retryId);
      const caption='Forecast valid '+textTime(frame.t)+' · HRRR run '+textTime(frame.run);
      const tiles=futureTiles(frame,v);
      range.setAttribute('aria-valuetext',caption);
      renderTileLayer(tiles,key,id,caption,v,frame.t);
    }
    async function refreshFuture(){
      if(!visible||product!=='futurecast')return;
      futureUnavailable=false;
      requestCtl?.abort();
      const ctl=new AbortController();requestCtl=ctl;
      const timeout=setTimeout(()=>ctl.abort(),12000);
      try{
        const res=await fetch(futureMetadata,{signal:ctl.signal,cache:'no-cache'});
        if(!res.ok)throw Error('No forecast metadata');
        const next=futureFrames(await res.json());
        if(!next.length)throw Error('No current forecast frames');
        if(!visible||product!=='futurecast'||requestCtl!==ctl)return;
        const old=future[futureIndex];
        future=next;
        updateTimeline();
        const keep=next.findIndex(f=>f.t===old?.t);
        select(keep<0?0:keep);
      }catch{
        if(!visible||product!=='futurecast'||requestCtl!==ctl)return;
        future=[];futureIndex=0;futureUnavailable=true;setPlay(false);updateTimeline();
        clearTimeout(retryId);++loadId;wanted='';lastFrame='';layer.replaceChildren();shownTiles=null;showFrameTime();
        radarNotice='A current Futurecast run is unavailable. Switch to Radar for observations.';writeStatus();
      }finally{clearTimeout(timeout);}
    }
    function renderOverlay(v){
      const spec=products[product], now=Date.now(), key=product+'|'+viewKey+'|'+(spec.tile?forecastHour(now):Math.floor(now/300000));
      if(wanted===key)return;
      wanted=key;
      const id=++loadId;
      clearTimeout(retryId);
      if(spec.tile){renderForecastTiles(v,now,key,id);return}
      if(spec.geo){void renderSnow(v,key,id);return}
      const img=new Image();img.alt='';img.draggable=false;img.decoding='async';
      img.style.opacity=String(spec.opacity||.7);
      function fail(){
        if(id!==loadId||!visible)return;
        clearTimeout(retryId);++loadId;layer.replaceChildren();lastFrame='';wanted='';
        radarNotice=spec.label+' unavailable here. Check the official source below.';writeStatus();
      }
      function ready(){
        if(id!==loadId||!visible)return;
        clearTimeout(retryId);
        layer.replaceChildren(img);lastFrame=key;
        radarNotice=spec.label+' · '+spec.badge;writeStatus();
      }
      radarNotice='Loading '+spec.label.toLowerCase()+'…';writeStatus();
      img.onload=ready;img.onerror=fail;
      img.src=overlayRequest(product,v,now);
      retryId=setTimeout(fail,12500);
    }
    function renderForecastTiles(v,now,key,id){
      const spec=products[product];
      renderTileLayer(forecastTiles(product,v,now),key,id,spec.badge+' · valid '+textTime(forecastHour(now)),v);
    }
    // Keep an already-rendered tiled image through pans and frame changes. Its
    // coordinates still describe the old viewport, so translate and clip it
    // rather than stretching stale weather or presenting it as the new frame.
    function positionShownTiles(v){
      if(!shownTiles)return false;
      const {box,el}=shownTiles;
      const projected=project(box,v);
      if(!overlaps(projected,v)){
        layer.replaceChildren();shownTiles=null;showFrameTime();return false;
      }
      const [x,y]=offset(projected,v),scale=2**(v.z-box.z);
      el.style.transformOrigin='0 0';
      el.style.transform='translate3d('+x+'px,'+y+'px,0) scale('+scale+')';
      return true;
    }
    function renderTileLayer(tiles,key,id,caption,v,validTime){
      const spec=products[product], futureView=product==='futurecast'?v:null;
      const retained=positionShownTiles(v);
      let good=0, pending=tiles.length, closed=false, readable=0, echoes=false, ctx=null;
      if(futureView)ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
      function inspect(img,t){
        if(!ctx||echoes)return;
        try{
          const w=img.naturalWidth,h=img.naturalHeight,crop=futureCrop(t,futureView,w,h);
          if(!crop)return;
          if(ctx.canvas.width!==w||ctx.canvas.height!==h){ctx.canvas.width=w;ctx.canvas.height=h;}
          else ctx.clearRect(0,0,w,h);
          ctx.drawImage(img,0,0);
          const rgba=ctx.getImageData(...crop).data;
          readable++;
          for(let p=3;p<rgba.length;p+=4)if(rgba[p]>0){echoes=true;break;}
        }catch{/* Unreadable imagery is never treated as a clear map. */}
      }
      const readyLayer=document.createElement('div');
      Object.assign(readyLayer.style,{position:'absolute',left:'0',top:'0',width:v.w+'px',height:v.h+'px',overflow:'hidden'});
      const failed=()=>{
        if(id!==loadId||!visible)return;
        clearTimeout(retryId);++loadId;lastFrame='';wanted='';
        if(!retained){layer.replaceChildren();shownTiles=null;showFrameTime();}
        radarNotice=retained
          ? spec.label+' imagery unavailable for the selected frame. Previous imagery shown.'
          : spec.label+' imagery unavailable here. Check the source below.';
        writeStatus();setPlay(false);
      };
      function finish(){
        if(id!==loadId||!visible||closed)return;
        closed=true;
        clearTimeout(retryId);
        if(!good){failed();return;}
        layer.replaceChildren(readyLayer);shownTiles={box:v,el:readyLayer};lastFrame=key;
        radarNotice=forecastCoverage()+caption;
        function forecastCoverage(){
          if(futureView)return futureCoverage(tiles.length,good,readable,echoes)+' · ';
          if(good<tiles.length)return 'Partial map coverage · ';
          return '';
        }
        if(product==='futurecast'){showFrameTime(validTime);range.setAttribute('aria-valuetext',caption);scheduleFrame();}
        writeStatus();
      }
      radarNotice=(retained?'Previous imagery shown · ':'')+(futureView?'Loading '+caption.toLowerCase()+'…':'Loading '+spec.label.toLowerCase()+' imagery…');writeStatus();
      if(!pending){failed();return;}
      retryId=setTimeout(finish,12000);
      const settle=()=>{if(--pending===0)finish();};
      for(const t of tiles){
        const img=new Image();img.alt='';img.draggable=false;img.decoding='async';img.className='wr-forecast-tile';
        if(futureView)img.crossOrigin='anonymous';
        Object.assign(img.style,{left:t.left+'px',top:t.top+'px',width:t.size+'px',height:t.size+'px',opacity:String(spec.opacity)});
        img.onload=()=>{if(id!==loadId||!visible||closed)return;if(futureView)inspect(img,t);readyLayer.append(img);good++;settle();};
        img.onerror=settle;img.src=t.url;
      }
    }
    async function renderSnow(v,key,id){
      const spec=products[product];
      radarNotice='Loading snowfall analysis…';writeStatus();
      try{
        if(!snowCache||Date.now()-snowCache.checked>3*3_600_000){
          if(!snowRequest)snowRequest=Promise.all([
            fetch(spec.geo,{credentials:'omit',signal:AbortSignal.timeout(14000)}).then(r=>{if(!r.ok)throw Error();return r.json();}),
            fetch(spec.period,{credentials:'omit',signal:AbortSignal.timeout(12000)}).then(r=>r.ok?r.json():null).catch(()=>null)
          ]).then(([geo,date])=>{
            if(!Array.isArray(geo?.features))throw Error();
            return {geo,date,checked:Date.now()};
          }).finally(()=>{snowRequest=null});
          snowCache=await snowRequest;
        }
        if(id!==loadId||!visible)return;
        const canvas=document.createElement('canvas');
        const fit=Math.min(1,1300/Math.max(v.w,v.h));
        canvas.width=Math.ceil(v.w*fit);canvas.height=Math.ceil(v.h*fit);canvas.style.opacity=String(spec.opacity);
        const ctx=canvas.getContext('2d');ctx.scale(fit,fit);
        const groups=snowCache.geo.features.slice().sort((a,b)=>Number(a.properties?.snowfall)-Number(b.properties?.snowfall));
        for(const feature of groups){
          const {geometry,properties}=feature;
          const color=properties?.color;
          if(!/^rgb\(\s*\d{1,3},\s*\d{1,3},\s*\d{1,3}\s*\)$/.test(color||''))continue;
          const polygons=geometry?.type==='MultiPolygon'?geometry.coordinates:geometry?.type==='Polygon'?[geometry.coordinates]:[];
          for(const rings of polygons){
            ctx.beginPath();
            for(const ring of rings){
              let start=true;
              for(const [lon,lat] of ring){
                if(!Number.isFinite(lon)||!Number.isFinite(lat))continue;
                const p=point(lat,lon,v.z);
                if(start){ctx.moveTo(p.x-v.left,p.y-v.top);start=false;}
                else ctx.lineTo(p.x-v.left,p.y-v.top);
              }
              ctx.closePath();
            }
            ctx.fillStyle=color;ctx.fill('evenodd');
          }
        }
        layer.replaceChildren(canvas);lastFrame=key;
        const period=snowCache.date?.valid_time;
        radarNotice=spec.badge+(typeof period==='string'?' · period ending '+period.trim():' · period end unavailable');
        writeStatus();
      }catch{
        if(id!==loadId||!visible)return;
        layer.replaceChildren();lastFrame='';wanted='';radarNotice='Snowfall analysis unavailable. Check the official source below.';writeStatus();
      }
    }
    function updateProduct(){
      const p=products[product];
      showFrameTime();
      $('.wr-eyebrow').textContent=p.eyebrow;
      for(const mode of modes)mode.setAttribute('aria-pressed',String(mode.dataset.mode===product));
      $('.wr-note').textContent=p.note;
      const a=$('.wr-source-link');a.href=p.url;a.textContent=p.link+' ↗';
      const key=$('.wr-layer-key'), reflectivity=product==='radar'||product==='futurecast';
      key.hidden=!p.legend&&!reflectivity;
      key.innerHTML=reflectivity
        ? '<div class="wr-reflectivity-key"><span>Weaker echoes</span><i aria-hidden="true"></i><span>Stronger echoes</span></div>'
        : p.legend||'';
      updateTimeline();
    }
    function updateTimeline(){
      const forecast=product==='futurecast';
      controls.hidden=sequence().length<2;
      range.max=String(Math.max(0,sequence().length-1));
      range.value=String(Math.max(0,frameIndex()));
      range.removeAttribute('aria-valuetext');
      range.setAttribute('aria-label',forecast?'Futurecast forecast frame':'Radar observation frame');
      $('.wr-range-label span').textContent=forecast?'Next 6 hours · forecast':'Recent observations';
      const latest=$('.wr-latest');
      latest.textContent=forecast?'First':'Latest';
      latest.setAttribute('aria-label',forecast?'Show the first forecast frame':'Show the latest radar frame');
    }
    function chooseProduct(key,manual){
      if(!Object.hasOwn(products,key))return;
      if(manual)manualProduct=true;
      if(key===product||(!manual&&manualProduct))return;
      if(product==='wind')windFlow?.hide();
      product=key;shownRadar=null;shownTiles=null;picker.value=key;setPlay(false);requestCtl?.abort();clearTimeout(retryId);++loadId;
      layer.replaceChildren();lastFrame='';wanted='';
      updateProduct();draw();
      if(product==='radar'&&(Date.now()-cacheAt>240000||!frames.length))refresh();
      if(product==='futurecast')refreshFuture();
    }
    picker.onchange=()=>chooseProduct(picker.value,true);
    for(const mode of modes)mode.onclick=()=>chooseProduct(mode.dataset.mode,true);
    function boundCenter() {
      const size=world(z);
      center.x=clamp(center.x,view.clientWidth/2,size-view.clientWidth/2);
      center.y=clamp(center.y,view.clientHeight/2,size-view.clientHeight/2);
    }
    function draw(force=false) {
      if(!visible||!center) return;
      if(gesture){deferredDraw=true;return;}
      deferredDraw=false;
      boundCenter();
      const v=viewport();
      if(!v.w||!v.h) return;
      pan.style.transform='';
      const k=[v.z,v.left,v.top,v.w,v.h].join('|');
      if(k!==viewKey) {
        viewKey=k;baseNotice='';
        if(product!=='radar'){
          lastFrame='';wanted='';
          if(!positionShownTiles(v)){
            showFrameTime();layer.replaceChildren();
          }
        }
        renderBase(v);writeStatus();
      }
      const p=point(site.stationLat,site.stationLon,z);
      pin.style.left=p.x-v.left+'px';pin.style.top=p.y-v.top+'px';
      zoomIn.disabled=z>=11;zoomOut.disabled=z<=4;
      renderFrame(v);
    }
    function centerOnSite() { z=7;center=point(site.lat,site.lon,z);draw(); }
    function zoom(delta,x=view.clientWidth/2,y=view.clientHeight/2) {
      const next=clamp(z+delta,4,11);
      if(next===z) return;
      const factor=2 ** (next-z), dx=x-view.clientWidth/2,dy=y-view.clientHeight/2;
      center={x:(center.x+dx)*factor-dx,y:(center.y+dy)*factor-dy};
      z=next;draw(true);
    }
    function select(next) {
      const selected=clamp(next,0,Math.max(0,sequence().length-1));
      if(product==='futurecast')futureIndex=selected;else index=selected;
      range.value=String(selected);renderFrame();
    }
    async function refresh() {
      if(!visible||product!=='radar')return;
      cacheAt=Date.now();
      requestCtl?.abort();
      const ctl=new AbortController();requestCtl=ctl;
      const timeout=setTimeout(()=>ctl.abort(),12000);
      try {
        const res=await fetch(CATALOG,{signal:ctl.signal,cache:'no-cache'});
        if(!res.ok) throw Error('catalog unavailable');
        const next=framesOf(await res.json(),Date.now());
        if(!visible||product!=='radar'||ctl!==requestCtl) return;
        if(!next.length){
          if(frames.length){setPlay(false);frames=[];index=-1;controls.hidden=true;renderFrame();}
          return;
        }
        const old=frames[index];
        const onLatest=index===frames.length-1;
        frames=next;range.max=String(next.length-1);controls.hidden=next.length<2;
        const keep=next.findIndex(f=>old&&f.id===old.id);
        select(!onLatest&&keep>=0?keep:next.length-1);
      } catch {
        // The service's default export remains usable even if the time catalog is down.
      } finally { clearTimeout(timeout); }
    }
    function open(cfg) {
      const latitude=typeof cfg?.lat==='number'&&Number.isFinite(cfg.lat)?clamp(cfg.lat,-84,84):38.17406;
      const longitude=typeof cfg?.lon==='number'&&Number.isFinite(cfg.lon)?clamp(cfg.lon,-180,180):-85.73650;
      const station=String(cfg?.station || 'KSDF').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,5)||'KSDF';
      visible=true;
      const stationLat=Number.isFinite(cfg?.stationLat)?clamp(cfg.stationLat,-84,84):latitude;
      const stationLon=Number.isFinite(cfg?.stationLon)?clamp(cfg.stationLon,-180,180):longitude;
      const changed=!site||site.lat!==latitude||site.lon!==longitude||site.station!==station||site.stationLat!==stationLat||site.stationLon!==stationLon;
      site={lat:latitude,lon:longitude,station,stationLat,stationLon};
      pin.textContent=station;
      if(cfg?.autoProduct)chooseProduct(cfg.autoProduct,false);
      if(changed||!center) centerOnSite(); else draw();
      if(product==='radar'&&(Date.now()-cacheAt>240000||!frames.length))refresh();
      if(product==='futurecast')refreshFuture();
      clearInterval(refreshId);refreshId=setInterval(()=>{if(product==='radar'){refresh();if(!frames.length)renderFrame();}else if(product==='futurecast'){refreshFuture();}else renderFrame();},300000);
    }
    function close() {
      visible=false;windFlow?.hide();requestCtl?.abort();clearInterval(refreshId);clearTimeout(retryId);++loadId;
      pointers.clear();gesture=null;tap=null;tapReady=false;deferredDraw=false;clearGesturePaint();setPlay(false);wanted='';
    }
    zoomIn.onclick=()=>zoom(1);
    zoomOut.onclick=()=>zoom(-1);
    $('.wr-home').onclick=centerOnSite;
    $('.wr-latest').onclick=()=>{setPlay(false);select(earliest());};
    play.onclick=()=>setPlay(!playing);
    range.oninput=()=>{setPlay(false);select(+range.value);};
    view.addEventListener('keydown', e=>{
      if(e.key==='+'||e.key==='=')zoom(1);
      else if(e.key==='-')zoom(-1);
      else if(e.key==='Home')centerOnSite();
      else if(e.key==='ArrowLeft'){center.x-=100;draw();}
      else if(e.key==='ArrowRight'){center.x+=100;draw();}
      else if(e.key==='ArrowUp'){center.y-=100;draw();}
      else if(e.key==='ArrowDown'){center.y+=100;draw();}
      else return;
      e.preventDefault();
    });
    view.addEventListener('wheel',e=>{
      if(document.activeElement!==view&&!e.ctrlKey) return;
      e.preventDefault();
      if(!e.deltaY) return;
      const rect=view.getBoundingClientRect();
      zoom(e.deltaY<0?1:-1,e.clientX-rect.left,e.clientY-rect.top);
    },{passive:false});
    function gesturePoint() {
      const [a,b]=pointers.values();
      return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}:{...a,d:0};
    }
    function beginGesture() {
      if(!pointers.size) {gesture=null;return;}
      const pt=gesturePoint(),rect=view.getBoundingClientRect();
      gesture={start:pt,last:pt,z,left:rect.left,top:rect.top,width:rect.width,height:rect.height};
      pan.classList.add('wr-gesturing');
    }
    function clearGesturePaint(){
      if(motionFrame)cancelAnimationFrame(motionFrame);
      motionFrame=0;
      pan.style.transform='';
      pan.classList.remove('wr-gesturing');
    }
    function paintGesture(){
      motionFrame=0;
      if(!gesture)return;
      const {start,last,left,top,width,height}=gesture,q=start.d&&last.d?clamp(last.d/start.d,2**(4-z),2**(11-z)):1;
      const dx=last.x-start.x+(1-q)*(start.x-left-width/2);
      const dy=last.y-start.y+(1-q)*(start.y-top-height/2);
      pan.style.transform='translate3d('+dx+'px,'+dy+'px,0) scale('+q+')';
    }
    function finishGesture(allowZoom) {
      if(!gesture) return;
      const current=gesture,{start,last}=current;
      const change=allowZoom&&start.d&&last.d?Math.log2(last.d/start.d):0;
      const next=clamp(z+Math.round(change),4,11);
      center=gestureCenter(center,start,last,current,2**(next-z));
      z=next;
      gesture=null;
      clearGesturePaint();
      if(deferredDraw||next!==current.z||last.x!==start.x||last.y!==start.y)draw(true);
    }
    view.addEventListener('pointerdown',e=>{
      if((e.pointerType==='mouse'&&e.button!==0)||pointers.size>=2) return;
      tapReady=false;
      if(pointers.size){finishGesture(false);tap=null;}
      else tap={id:e.pointerId,x:e.clientX,y:e.clientY,at:Date.now()};
      view.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});beginGesture();
    });
    view.addEventListener('pointermove',e=>{
      if(!pointers.has(e.pointerId)) return;
      if(tap&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>9)tap=null;
      pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});gesture.last=gesturePoint();
      if(!motionFrame)motionFrame=requestAnimationFrame(paintGesture);
    });
    const release=e=>{
      if(!pointers.has(e.pointerId)) return;
      const wasTap=e.type==='pointerup'&&pointers.size===1&&tap?.id===e.pointerId&&Date.now()-tap.at<550&&
        Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<=9;
      tap=null;
      if(e.type==='pointerup'){
        pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
        gesture.last=gesturePoint();
      }
      finishGesture(e.type==='pointerup');pointers.delete(e.pointerId);beginGesture();
      if(!pointers.size&&wanted&&lastFrame===wanted)scheduleFrame();
      tapReady=wasTap;
    };
    view.addEventListener('click',event=>{
      if(!tapReady)return;
      tapReady=false;
      event.preventDefault();
      window.dispatchEvent(new CustomEvent('frocast-map-tap',{detail:{view}}));
    });
    view.addEventListener('pointerup',release);
    view.addEventListener('pointercancel',release);
    view.addEventListener('lostpointercapture',release);
    const observer=new ResizeObserver(()=>{clearTimeout(resizeId);if(visible)resizeId=setTimeout(draw,150);});
    observer.observe(view);
    updateProduct();
    return {open,close,suggest(key){if(visible)chooseProduct(key,false)},destroy(){close();clearTimeout(resizeId);observer.disconnect();}};
  }
  window.WCRadar={
    open(cfg){
      const target=document.getElementById('radarMap');
      if(!target) return;
      if(app?.root!==target){app?.api.destroy();app={root:target,api:mount(target)};}
      app.api.open(cfg);
    },
    close(){app?.api.close();},
    suggest(key){app?.api.suggest(key);}
  };
})();
