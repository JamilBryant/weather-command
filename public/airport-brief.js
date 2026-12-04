/* For the home summary only. Use the already selected observation and shared outlook. */
((root) => {
  'use strict';
  function observation(report,zone){
    if(!report||!Number.isFinite(report.timestampMs)||!['fresh','stale'].includes(report.status))return 'Unavailable';
    const options={month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZoneName:'short'};
    let time;
    try{time=new Intl.DateTimeFormat('en-US',{...options,timeZone:zone||'UTC'}).format(report.timestampMs)}
    catch{time=new Intl.DateTimeFormat('en-US',{...options,timeZone:'UTC'}).format(report.timestampMs)}
    const age=Number.isFinite(report.ageMinutes)?Math.max(0,Math.round(report.ageMinutes))+' min old':'';
    return [time,report.status==='stale'?'Stale report':report.retained?'Last known':age].filter(Boolean).join(' · ');
  }
  function outlook(n){
    if(!n)return 'Overnight window unavailable';
    const temperature=Number.isFinite(n.min)?' · Air low '+Math.round(n.min*9/5+32)+'°F':'';
    return n.title+temperature;
  }
  root.WCAirportBrief=Object.freeze({observation,outlook});
})(typeof window==='object'?window:globalThis);
