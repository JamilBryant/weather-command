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
  // Reproject an already loaded image across integer zoom levels. Keep its
  // original geographic bounds and observation timestamp until replacement.
  function project(box,view){
    const scale=2**(view.z-box.z);
    return {z:view.z,left:box.left*scale,top:box.top*scale,w:box.w*scale,h:box.h*scale};
  }
  function gestureCenter(center,start,last,rect,scale){
    const dx=start.x-rect.left-rect.width/2,dy=start.y-rect.top-rect.height/2;
    const ex=last.x-rect.left-rect.width/2,ey=last.y-rect.top-rect.height/2;
    return {x:(center.x+dx)*scale-ex,y:(center.y+dy)*scale-ey};
  }
  root.WCRadarViewport={padded,contains,overlaps,offset,project,gestureCenter};
})(typeof window==='object'?window:globalThis);
