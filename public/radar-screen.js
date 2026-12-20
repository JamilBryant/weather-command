(() => {
  'use strict';
  const by=id=>document.getElementById(id);
  const map=by('radarMap'), dialog=by('radarExpandedDialog');
  const location=by('location'), temp=by('temperature'), obs=by('status');
  const locationPanel=dialog?.querySelector('.radar-screen-location');
  const moreSources=dialog?.querySelector('.radar-screen-sources');
  const toggler=by('radarMetarToggle'), panel=by('radarMetarDetails');
  const stamp=by('deiceStamp'), raw=by('deiceRawMetar'), readings=by('details'), station=by('deiceStationName');
  if(!map||!obs||!location||!temp||!locationPanel||!moreSources||!toggler||!panel||!stamp||!raw||!readings)return;
  const fields=new Set(['Air temperature','Dew point','Wind','Wind gusts','Visibility','Ceiling (AGL)']);
  function updateMetar(){
    by('radarMetarStamp').textContent=stamp.textContent;
    by('radarMetarRaw').textContent=raw.textContent;
    const items=[];
    for(const item of readings.children){
      const caption=item.querySelector('small')?.textContent,value=item.querySelector('b')?.textContent;
      if(!fields.has(caption)||!value)continue;
      const pair=document.createElement('div'),label=document.createElement('dt'),result=document.createElement('dd');
      label.textContent=caption;result.textContent=value;pair.append(label,result);items.push(pair);
    }
    by('radarMetarReadings').replaceChildren(...items);
  }
  function expandMetar(open){
    panel.hidden=!open;
    toggler.setAttribute('aria-expanded',String(open));
    if(open){moreSources.open=false;updateMetar();}
  }
  toggler.addEventListener('click',()=>expandMetar(panel.hidden));
  moreSources.addEventListener('toggle',()=>{if(moreSources.open&&!panel.hidden)expandMetar(false);});
  const metarChanges=new MutationObserver(()=>{if(!panel.hidden)updateMetar();});
  for(const el of [stamp,raw,readings])metarChanges.observe(el,{childList:true,characterData:true,subtree:true});
  let shell;
  function mount(){
    const next=map.querySelector('.wr-shell');
    if(!next||next===shell)return;
    shell=next;
    const bar=shell.querySelector('.wr-bar'), timeline=shell.querySelector('.wr-controls'), meta=shell.querySelector('.wr-meta');
    if(!bar||!timeline||!meta)return;
    const picker=bar.querySelector('.wr-picker');
    const stage=shell.querySelector('.wr-stage');
    const wind=meta.querySelector('.wr-wind-controls'), key=meta.querySelector('.wr-layer-key');
    if(!picker||!stage||!wind||!key)return;
    const floats=document.createElement('div');
    floats.className='wr-side-controls';
    stage.after(floats);
    floats.append(stage.querySelector('.wr-zoom'),picker);
    new ResizeObserver(()=>floats.style.setProperty('--rd-dock-height',meta.offsetHeight+'px')).observe(meta);
    meta.prepend(bar,timeline,wind,key);
    const foot=document.createElement('div');
    foot.className='wr-screen-footer';
    const status=meta.querySelector('.wr-status'), links=meta.querySelector('.wr-links'), note=meta.querySelector('.wr-note');
    const credit=links?.querySelector('a[href="https://www.openstreetmap.org/copyright"]');
    if(!status||!links||!note||!credit)return;
    const info=document.createElement('div');
    info.className='wr-screen-information';
    const creditWrap=document.createElement('div');
    creditWrap.className='wr-screen-credit';
    creditWrap.append(links.querySelector('.wr-natural-credit'),credit);
    for(const n of [...links.childNodes])if(n.nodeType===3)n.remove();
    const detailsBody=moreSources.querySelector('.radar-page-source-links');
    moreSources.querySelector('.wr-screen-map-notes')?.remove();
    const notes=document.createElement('div');
    notes.className='wr-screen-map-notes';
    notes.append(bar.querySelector('.wr-source-name'),links,note);
    detailsBody.before(notes);
    info.append(status,creditWrap,moreSources);
    foot.append(locationPanel,info);
    meta.append(foot);

    // Keep the timeline and status visible. Phone users can reveal the
    // station report, layer legend and source links without leaving the map.
    key.id='radarDockLegend';
    locationPanel.id='radarDockLocation';
    moreSources.id='radarDockSources';
    const detailsButton=document.createElement('button');
    detailsButton.type='button';
    detailsButton.className='wr-dock-details';
    detailsButton.textContent='Details';
    detailsButton.setAttribute('aria-controls','radarDockLegend radarDockLocation radarDockSources');
    const setDockOpen=open=>{
      meta.dataset.dockDetails=open?'open':'closed';
      detailsButton.textContent=open?'Close':'Details';
      detailsButton.setAttribute('aria-expanded',String(open));
      if(!open){moreSources.open=false;expandMetar(false);}
    };
    detailsButton.addEventListener('click',()=>setDockOpen(detailsButton.getAttribute('aria-expanded')!=='true'));
    dialog.addEventListener('close',()=>setDockOpen(false));
    bar.append(detailsButton);
    setDockOpen(false);
  }
  function updateLocation(){
    by('radarPageLocation').textContent=/^[A-Z0-9]{4}(?= · |$)/.test(station?.textContent??'')?station.textContent:location.textContent;
    by('radarScreenTemp').textContent=temp.textContent;
    by('radarScreenObservation').textContent=obs.dataset.observationStatus==='fresh'?'Airport observation':
      obs.dataset.observationStatus==='stale'?'Last airport report · stale':'Airport observation unavailable';
    by('radarScreenTemp').setAttribute('aria-label',Number.isFinite(parseFloat(temp.textContent))?temp.textContent+'F':'Temperature unavailable');
  }
  new MutationObserver(mount).observe(map,{childList:true});
  const changes=new MutationObserver(updateLocation);
  for(const el of [location,temp,obs,station].filter(Boolean))changes.observe(el,{childList:true,subtree:true,characterData:true,attributes:el===obs,attributeFilter:el===obs?['data-observation-status']:undefined});
  dialog.addEventListener('close',()=>{moreSources.open=false;expandMetar(false);});
  mount();updateLocation();
})();
