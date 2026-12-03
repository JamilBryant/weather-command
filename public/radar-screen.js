(() => {
  'use strict';
  const by=id=>document.getElementById(id);
  const map=by('radarMap'), dialog=by('radarExpandedDialog');
  const location=by('location'), temp=by('temperature'), obs=by('status');
  const locationPanel=dialog?.querySelector('.radar-screen-location');
  const moreSources=dialog?.querySelector('.radar-screen-sources');
  if(!map||!obs||!location||!temp||!locationPanel||!moreSources)return;
  let shell;
  function mount(){
    const next=map.querySelector('.wr-shell');
    if(!next||next===shell)return;
    shell=next;
    const bar=shell.querySelector('.wr-bar'), timeline=shell.querySelector('.wr-controls'), meta=shell.querySelector('.wr-meta');
    if(!bar||!timeline||!meta)return;
    const dock=document.createElement('div');
    dock.className='wr-top-dock';
    bar.before(dock);
    dock.append(bar,timeline);
    const foot=document.createElement('div');
    foot.className='wr-screen-footer';
    foot.append(locationPanel,moreSources);
    meta.prepend(foot);
  }
  function updateLocation(){
    by('radarPageLocation').textContent=location.textContent;
    by('radarScreenTemp').textContent=temp.textContent;
    by('radarScreenObservation').textContent=obs.dataset.observationStatus==='fresh'?'Airport observation':
      obs.dataset.observationStatus==='stale'?'Last airport report · stale':'Airport observation unavailable';
    by('radarScreenTemp').setAttribute('aria-label',Number.isFinite(parseFloat(temp.textContent))?temp.textContent+'F':'Temperature unavailable');
  }
  new MutationObserver(mount).observe(map,{childList:true});
  const changes=new MutationObserver(updateLocation);
  for(const el of [location,temp,obs])changes.observe(el,{childList:true,subtree:true,characterData:true,attributes:el===obs,attributeFilter:el===obs?['data-observation-status']:undefined});
  dialog.addEventListener('close',()=>{moreSources.open=false});
  mount();updateLocation();
})();
