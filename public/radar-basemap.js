/* Public-domain Natural Earth at regional zooms; street tiles remain the close-up fallback. */
(function(root){
  'use strict';
  const parts=['land','lakes','state','road','river'];
  const ns='http://www.w3.org/2000/svg';
  const regional=(v)=>{
    if(!v||v.z<4||v.z>8)return false;
    const f=2**(7-v.z), x=(v.left+v.w/2)*f,y=(v.top+v.h/2)*f;
    return x>4390&&x<11000&&y>10480&&y<14600;
  };
  function labelsFor(v,cities,site){
    const factor=2**(v.z-7), selected=[], boxes=[];
    const near=site&&{x:site.x-v.left,y:site.y-v.top};
    for(const [name,x,y,rank] of cities){
      if(rank>(v.z===4?2:v.z===5?4:v.z===6?6:v.z===7?7:8))continue;
      const a=x*factor-v.left,b=y*factor-v.top;
      const main=Boolean(near&&Math.hypot(a-near.x,b-near.y)<26&&rank<=5);
      const w=name.length*(main?8:6.15)+10;
      const tx=a,ty=b-(main&&Math.abs(a-near.x)<28&&Math.abs(b-near.y)<13?10:0);
      if(tx<w/2||tx>v.w-w/2||ty<25||ty>v.h-12)continue;
      const box=[tx-w/2,ty-14,tx+w/2,ty+6];
      if(boxes.some(([l,t,r,d])=>box[0]<r&&box[2]>l&&box[1]<d&&box[3]>t))continue;
      boxes.push(box);selected.push({name,x:tx,y:ty,main});
      if(selected.length>=80)break;
    }
    return selected;
  }
  let data=null,pending;
  function load(){
    if(data)return Promise.resolve(data);
    if(!pending){
      const all=[...parts,'cities'];
      pending=Promise.all(all.map(async name=>{
        const r=await fetch('radar-map/'+name+'.json?v=natural1');
        if(!r.ok)throw Error('Basemap asset unavailable');
        return [name,await r.json()];
      })).then(pairs=>data=Object.fromEntries(pairs)).catch(e=>{pending=null;throw e});
    }
    return pending;
  }
  function svg(tag,attrs={}){
    const el=document.createElementNS(ns,tag);
    for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
    return el;
  }
  function make(back,front,drawAgain){
    let loading=false,failed=false,drawn=null;
    const shapes=parts.map(kind=>svg('path',{class:'wr-geo-'+kind,'vector-effect':'non-scaling-stroke'}));
    back.append(...shapes);
    return {
      update(v,station){
        const use=regional(v)&&Boolean(data);
        back.toggleAttribute('hidden',!use);
        front.toggleAttribute('hidden',!use);
        if(!use){
          if(!regional(v)||failed)return false;
          if(!loading){loading=true;load().then(drawAgain,()=>{failed=true;drawAgain();});}
          return 'pending';
        }
        // Reposition the existing SVG when a small drag stays inside its
        // buffer; avoid reprojecting the large paths and rebuilding city labels.
        if(drawn?.z===v.z && drawn.stationX===station?.x && drawn.stationY===station?.y && v.left>=drawn.left+32 && v.top>=drawn.top+32 &&
          v.left+v.w<=drawn.left+drawn.w-32 && v.top+v.h<=drawn.top+drawn.h-32){
          for(const el of [back,front]){el.style.left=drawn.left-v.left+'px';el.style.top=drawn.top-v.top+'px';}
          return true;
        }
        const f=2**(7-v.z), pad=256;
        const overscan={...v,left:v.left-pad,top:v.top-pad,w:v.w+2*pad,h:v.h+2*pad};
        drawn={...overscan,stationX:station?.x,stationY:station?.y};
        for(const el of [back,front])Object.assign(el.style,{inset:'auto',left:-pad+'px',top:-pad+'px',width:overscan.w+'px',height:overscan.h+'px'});
        back.setAttribute('viewBox',[overscan.left*f,overscan.top*f,overscan.w*f,overscan.h*f].join(' '));
        back.setAttribute('data-map-zoom',v.z);
        if(!shapes[0].hasAttribute('d'))shapes.forEach((el,i)=>el.setAttribute('d',data[parts[i]]));
        front.setAttribute('viewBox','0 0 '+overscan.w+' '+overscan.h);
        const markers=labelsFor(overscan,data.cities,station).map(({name,x,y,main})=>{
          const t=svg('text',{x,y,class:main?'wr-city wr-city-major':'wr-city'});
          t.textContent=name;return t;
        });
        front.replaceChildren(...markers);
        return true;
      }
    };
  }
  root.WCRadarBasemap={make,regional,labelsFor};
})(typeof window==='object'?window:globalThis);
