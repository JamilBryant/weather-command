(() => {
  'use strict';
  const page=document.getElementById('deice-mode');
  const panel=page?.querySelector('.deice');
  const source=panel?.querySelector('#details');
  const raw=panel?.querySelector('.deice-raw');
  const checked=panel?.querySelector('#deiceLastChecked');
  const notice=panel?.querySelector(':scope > small');
  const note=panel?.querySelector('#deiceNote');
  const tools=panel?.querySelector(':scope > .controls');
  const intro=page?.querySelector('.deice-mode-intro');
  if(!panel||!source||!raw||!checked||!notice||!note||!tools||!intro)return;

  const cardTitle=panel.querySelector('h3');
  cardTitle.textContent='Airport conditions';
  const detail=document.createElement('details');
  detail.className='m3-deice-disclosure';
  const summary=document.createElement('summary');
  summary.textContent='Full METAR & station details';
  const content=document.createElement('div');
  content.className='m3-deice-detail-content';
  detail.append(summary,content);
  const tiles=document.createElement('div');
  tiles.className='m3-deice-glance';
  tiles.setAttribute('role','group');
  tiles.setAttribute('aria-label','Key airport readings');
  panel.insertBefore(tiles,checked);
  panel.append(detail);
  content.append(checked,raw,source,note,tools);

  // The existing caution is always visible, not tucked inside the disclosure.
  const caution=document.createElement('div');
  caution.className='m3-deice-notice';
  caution.append(notice);
  intro.append(caution);
  const key=['Air temperature','Dew point','Wind','Reported weather'];
  function sync(){
    const byLabel=new Map([...source.children].map(node=>[node.querySelector('small')?.textContent.trim(),node]));
    const entries=key.map(label=>byLabel.get(label)?.cloneNode(true)).filter(Boolean);
    tiles.replaceChildren(...entries);
    tiles.hidden=!entries.length;
  }
  new MutationObserver(sync).observe(source,{childList:true,subtree:true,characterData:true});
  sync();
})();
