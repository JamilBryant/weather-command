(function(root){
  'use strict';
  const size=z=>256*2**z;
  function padded(v,pad=128){
    const max=size(v.z), left=Math.max(0,v.left-pad),top=Math.max(0,v.top-pad);
    return {...v,left,top,w:Math.min(max,v.left+v.w+pad)-left,h:Math.min(max,v.top+v.h+pad)-top};
  }
  const contains=(a,b)=>a?.z===b.z&&a.left<=b.left&&a.top<=b.top&&a.left+a.w>=b.left+b.w&&a.top+a.h>=b.top+b.h;
  const overlaps=(a,b)=>a?.z===b.z&&a.left<b.left+b.w&&a.top<b.top+b.h&&a.left+a.w>b.left&&a.top+a.h>b.top;
  const offset=(box,view)=>[box.left-view.left,box.top-view.top];
  root.WCRadarViewport={padded,contains,overlaps,offset};
})(typeof window==='object'?window:globalThis);
