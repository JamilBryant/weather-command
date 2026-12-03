(function () {
  'use strict';
  const key='frocast-appearance';
  const choices=new Set(['light','dark','system']);
  const root=document.documentElement;
  const media=window.matchMedia('(prefers-color-scheme: dark)');
  let choice='light';
  try {
    const saved=window.localStorage.getItem(key);
    if(choices.has(saved))choice=saved;
  } catch {}
  function apply(){
    const theme=choice==='dark'||(choice==='system'&&media.matches)?'dark':'light';
    root.dataset.theme=theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',theme==='dark'?'#101720':'#fafaf9');
    window.dispatchEvent(new Event('frocastthemechange'));
  }
  apply();
  const onSystem=()=>{if(choice==='system')apply()};
  if(media.addEventListener)media.addEventListener('change',onSystem);
  else media.addListener?.(onSystem);
  document.addEventListener('DOMContentLoaded',()=>{
    const control=document.getElementById('appearanceMode');
    if(!control)return;
    control.value=choice;
    control.addEventListener('change',()=>{
      if(!choices.has(control.value))return;
      choice=control.value;
      try{window.localStorage.setItem(key,choice)}catch{}
      apply();
    });
  });
})();
