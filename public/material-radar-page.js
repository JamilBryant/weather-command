(() => {
  'use strict';
  const map = document.getElementById('radarMap');
  if (!map) return;
  const layerKinds = Object.freeze({
    radar:['Observed radar','observed'],
    futurecast:['Modeled forecast','forecast'],
    temperature:['Hourly forecast','forecast'],
    wind:['Hourly forecast','forecast'],
    clouds:['Satellite observation','observed'],
    lightning:['Observed density','observed'],
    precip:['Radar estimate','estimate'],
    snow:['Snowfall analysis','analysis'],
    tropical:['Track forecast','forecast']
  });
  let toolbar, picker, tag, heading;
  const providerObserver = new MutationObserver(updateIdentity);
  function updateIdentity() {
    const product=window.WCMapProducts?.products?.[picker?.value];
    if(!tag || !heading || !product) return;
    const kind=layerKinds[picker.value];
    if(!kind)return;
    if(heading.textContent!==product.label)heading.textContent=product.label;
    heading.hidden=picker.value==='radar'||picker.value==='futurecast';
    if(tag.textContent!==kind[0]) tag.textContent=kind[0];
    tag.dataset.kind=kind[1];
  }
  function mountToolbar() {
    const bar=map.querySelector('.wr-bar');
    if(!bar || bar===toolbar) return;
    const productPicker=map.querySelector('.wr-product');
    const title=bar.querySelector('strong');
    const provider=map.querySelector('.wr-eyebrow');
    if(!productPicker || !title || !provider) return;
    providerObserver.disconnect();
    toolbar=bar;picker=productPicker;heading=title;
    const row=document.createElement('div');
    row.className='wr-identity';
    tag=document.createElement('span');
    tag.className='wr-kind';
    title.before(row);
    row.append(bar.querySelector('.wr-frame-time'),title,tag);
    // The engine also selects suggested products without a DOM change event.
    providerObserver.observe(provider,{childList:true,characterData:true,subtree:true});
    updateIdentity();
  }
  new MutationObserver(mountToolbar).observe(map,{childList:true});
  map.addEventListener('change',e=>{if(e.target===picker)updateIdentity();});
  mountToolbar();
})();
