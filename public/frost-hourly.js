/* Atmospheric planning screen only. It does not estimate aircraft skin or fuel temperature. */
(function(root){
  'use strict';
  const H=3_600_000, NEAR_FREEZING_MAX=2.2;
  function nightRanges(daily){
    const dawn=daily?.sunrise, dusk=daily?.sunset;
    if(!Array.isArray(dawn)||!Array.isArray(dusk))return [];
    return dusk.flatMap((s,i)=>{
      const e=dawn[i+1];
      return Number.isFinite(s)&&Number.isFinite(e)&&e>s&&e-s<23*3600
        ? [{start:s*1000,end:e*1000}]:[];
    });
  }
  function classify(row,nights){
    if(row?.kind==='icing')return {label:'Icing',reason:'Separate modeled icing cue, not frost.'};
    if(row?.kind==='wet')return {label:'Limited',reason:'Fog or precipitation limits the frost assessment; this is not a frost signal.'};
    if(row?.kind!=='dry'||![row.t,row.d,row.c,row.w].every(Number.isFinite))
      return {label:'Missing',reason:'Forecast inputs are missing for this hour.'};
    const night=nights.some(n=>row.ts>=n.start&&row.ts<n.end);
    if(row.d<=0&&row.t<=0&&row.t-row.d<=2)
      return {label:'Frost',reason:'Subfreezing air with dew point close to air temperature.'};
    if(night&&row.clearCalm&&row.t<=NEAR_FREEZING_MAX&&row.d<=0&&row.t-row.d<=3)
      return {label:'Frost',reason:'Near-freezing air, lighter wind, clearer sky and moisture support a frost signal.'};
    return {label:'None',reason:'No modeled frost signal from this screening rule. Not a surface check.'};
  }
  function summarize(hours,nights){
    const marks=hours.map(row=>classify(row,nights)),windows=[];
    for(const [i,mark] of marks.entries()){
      if(mark.label!=='Frost')continue;
      const ts=hours[i].ts,last=windows.at(-1);
      if(last?.end===ts-H)last.end=ts;
      else windows.push({start:ts,end:ts});
    }
    const complete=marks.filter(x=>x.label==='None'||x.label==='Frost').length;
    const state=windows.length?'frost':marks.some(x=>x.label==='Icing')?'icing':
      !marks.length?'unavailable':complete===marks.length?'none':'partial';
    // Presentation only: a complete warm temperature forecast has no signal from
    // either existing frost rule, even if wet hours cannot be fully assessed.
    // Never suppress missing inputs, near-freezing wet hours, or icing.
    const limited=marks.filter(x=>x.label==='Limited').length;
    const warmWet=state==='partial'&&limited>0&&marks.every(x=>['None','Limited'].includes(x.label))&&
      hours.every(row=>[row.t,row.d,row.c,row.w].every(Number.isFinite)&&row.t>NEAR_FREEZING_MAX);
    return {marks,windows,state,complete,limited,warmWet};
  }
  root.WCFrostHourly=Object.freeze({nightRanges,classify,summarize});
})(globalThis);
