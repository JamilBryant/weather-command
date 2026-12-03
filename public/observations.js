(function (root) {
  'use strict';
  const MAX_AGE_MINUTES = 90; // Routine METARs are hourly; allow feed latency without treating old data as current.
  const SUSPECT = new Set(['X', 'Q', 'B']);
  const number = n => typeof n === 'number' && Number.isFinite(n) ? n : null;
  const within = (n, min, max) => number(n) !== null && n >= min && n <= max ? n : null;
  const unit = quantity => typeof quantity?.unitCode === 'string' ? quantity.unitCode.split(':').pop() : '';
  const suspect = quantity => SUSPECT.has(quantity?.qualityControl);
  function convert(quantity, conversions) {
    const v = number(quantity?.value);
    if (v === null || suspect(quantity) || !Object.hasOwn(conversions, unit(quantity))) return null;
    return conversions[unit(quantity)](v);
  }
  const fx = x => x;
  const cToF = c => c * 9 / 5 + 32;
  const kmhToKt = x => x / 1.852;
  const msToKt = x => x * 3600 / 1852;
  const mphToKt = x => x / 1.150779448;
  const speedUnits = {'km_h-1':kmhToKt, km_h:kmhToKt, 'm_s-1':msToKt, m_s:msToKt, kt:fx, 'mi_h-1':mphToKt, mi_h:mphToKt};
  const tempUnits = {degC: cToF, degF: fx, K: x => cToF(x - 273.15)};
  const lengthFt = {m: x => x / 0.3048, ft: fx};
  const lengthMi = {m: x => x / 1609.344, km: x => x / 1.609344, mi: fx, ft: x => x / 5280};

  function metarHeader(raw, timestampMs, expectedStation) {
    if (typeof raw !== 'string' || !Number.isFinite(timestampMs)) return null;
    const words = raw.trim().toUpperCase().split(/\s+/);
    if (words[0] === 'METAR' || words[0] === 'SPECI') words.shift();
    if (words[0] === 'COR') words.shift();
    if (!/^[A-Z][A-Z0-9]{3}$/.test(words[0] || '') || (expectedStation && words[0] !== expectedStation.toUpperCase())) return null;
    const d = new Date(timestampMs);
    const pad = n => String(n).padStart(2, '0');
    return words[1] === pad(d.getUTCDate()) + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + 'Z' ? words : null;
  }

  function parseMetarWind(raw, timestampMs, expectedStation = '') {
    const words = metarHeader(raw, timestampMs, expectedStation);
    if (!words) return null;
    let i = 2;
    while (words[i] === 'AUTO' || words[i] === 'COR') i++;
    // Only the main wind group. In particular, never use historical "PK WND" remarks as a current gust.
    const wind = /^(VRB|\d{3})(\d{2,3})(?:G(\d{2,3}))?(KT|MPS|KMH)$/.exec(words[i] || '');
    if (!wind || (wind[1] !== 'VRB' && +wind[1] > 360)) return null;
    const toKt = {KT:speedUnits.kt, MPS:speedUnits.m_s, KMH:speedUnits.km_h}[wind[4]];
    const speedKt = toKt(+wind[2]);
    const gustKt = wind[3] === undefined ? null : toKt(+wind[3]);
    if (gustKt !== null && (gustKt < speedKt || gustKt <= 0)) return null;
    return {directionDeg: wind[1] === 'VRB' ? null : +wind[1], variable: wind[1] === 'VRB', speedKt, gustKt};
  }

  function parseMetarTemperatures(raw, timestampMs, station) {
    const tokens = metarHeader(raw, timestampMs, station);
    if (!tokens) return null;
    const remarks = tokens.indexOf('RMK');
    const body = tokens.slice(2, remarks < 0 ? undefined : remarks);
    const pressure = body.findIndex(t => /^[AQ]\d{4}$/.test(t));
    const groups = body.slice(0, pressure < 0 ? undefined : pressure)
      .map(t => /^(M?\d{2})\/(M?\d{2}|\/\/)?$/.exec(t)).filter(Boolean);
    if (groups.length !== 1) return null;
    const [, air, dew] = groups[0];
    const whole = t => t && t !== '//' ? (t.startsWith('M') ? -1 : 1) * Number(t.replace('M', '')) : null;
    const precise = remarks < 0 ? [] : tokens.slice(remarks + 1)
      .map(t => /^T([01])(\d{3})(?:([01])(\d{3}))?$/.exec(t)).filter(Boolean);
    const usePrecision = (coarse, sign, digits) => {
      if (coarse === null || digits === undefined) return coarse;
      const c = (sign === '1' ? -1 : 1) * Number(digits) / 10;
      return Math.abs(c - coarse) <= 0.51 ? c : coarse;
    };
    const [, airSign, airDigits, dewSign, dewDigits] = precise.length === 1 ? precise[0] : [];
    return {
      temperatureC: usePrecision(whole(air), airSign, airDigits),
      dewpointC: usePrecision(whole(dew), dewSign, dewDigits)
    };
  }

  function altimeter(raw,timestampMs,station){
    const tokens=metarHeader(raw,timestampMs,station);
    if(!tokens)return null;
    const body=tokens.slice(2,tokens.includes('RMK')?tokens.indexOf('RMK'):undefined);
    const group=body.find(t=>/^A\d{4}$/.test(t));
    return group?within(Number(group.slice(1))/100,20,35):null;
  }

  function finish(values, timestampMs, nowMs, source) {
    const candidateAge = (nowMs - timestampMs) / 60000;
    const validTime = Number.isFinite(timestampMs) && Number.isFinite(nowMs) && candidateAge >= -5;
    const ageMinutes = validTime ? Math.max(0, candidateAge) : null;
    // Invalid timestamps cannot support claims about current conditions. Stale-but-timestamped values
    // are retained for the caller to label or hide, not re-timed as fresh.
    return {
      ...(validTime ? values : {
        temperatureF:null, dewpointF:null, humidityPct:null, windDirectionDeg:null, windVariable:false,
        windSpeedKt:null, windGustKt:null, gustState:'unavailable', visibilityMi:null,
        ceilingFt:null, ceilingState:'unavailable', altimeterInHg:null, textDescription:'', weatherText:'', rawMessage:''
      }),
      status: !validTime ? 'unavailable' : ageMinutes > MAX_AGE_MINUTES ? 'stale' : 'fresh',
      timestampMs: validTime ? timestampMs : null, ageMinutes, source
    };
  }

  function normalize(p, nowMs = Date.now(), expectedStation = '') {
    p = p || {};
    const stationMatches = !expectedStation || !p.stationId || p.stationId === expectedStation.toUpperCase();
    const timestampMs = stationMatches && typeof p.timestamp === 'string' ? Date.parse(p.timestamp) : NaN;
    const rawMessage = typeof p.rawMessage === 'string' ? p.rawMessage : '';
    const metar = parseMetarWind(rawMessage, timestampMs, expectedStation);
    let windSpeedKt = within(convert(p.windSpeed, speedUnits), 0, 300);
    if (windSpeedKt === null && !suspect(p.windSpeed)) windSpeedKt = metar?.speedKt ?? null;
    let windDirectionDeg = within(convert(p.windDirection, {'degree_(angle)':fx, degree:fx, deg:fx}), 0, 360);
    if (windDirectionDeg === null && !suspect(p.windDirection)) windDirectionDeg = metar?.directionDeg ?? null;
    const windVariable = !!metar?.variable;
    if (windVariable) windDirectionDeg = null;
    let windGustKt = within(convert(p.windGust, speedUnits), 0.001, 300);
    if (windGustKt === null && !suspect(p.windGust)) windGustKt = metar?.gustKt ?? null;
    if (windGustKt !== null && windSpeedKt !== null && windGustKt + 0.5 < windSpeedKt) windGustKt = null;
    const noGustReported = !suspect(p.windGust) && (metar ? metar.gustKt === null : p.windGust?.value === null && windSpeedKt !== null);
    const gustState = windGustKt !== null ? 'reported' : noGustReported ? 'not-reported' : 'unavailable';

    const layers = Array.isArray(p.cloudLayers) ? p.cloudLayers : [];
    const ceilingLayers = layers.filter(layer => ['BKN','OVC','VV'].includes(layer?.amount));
    const heights = ceilingLayers.map(layer => within(convert(layer.base, lengthFt), 0, 100000)).filter(v => v !== null);
    // If one ceiling layer lacks a base, the lowest base cannot be established.
    const ceilingFt = heights.length && heights.length === ceilingLayers.length ? Math.min(...heights) : null;
    const ceilingState = ceilingFt !== null ? 'reported' : !ceilingLayers.length && layers.some(l => ['CLR','SKC','NSC','NCD','FEW','SCT'].includes(l?.amount)) ? 'not-reported' : 'unavailable';
    const textDescription = typeof p.textDescription === 'string' ? p.textDescription : '';
    const weatherText = Array.isArray(p.presentWeather) ? p.presentWeather.map(x => x?.rawString || x?.weather).filter(x => typeof x === 'string' && x).join(', ') : '';

    const rawTemps = parseMetarTemperatures(rawMessage, timestampMs, expectedStation || p.stationId);
    // NOAA may omit the decoded fields even when the same bulletin reports them.
    // Do not repair a rejected value, use a different bulletin, or use forecast air temperatures.
    const reportedTemp = (quantity, rawC) => within(convert(quantity, tempUnits), -150, 150) ??
      (!suspect(quantity) && quantity?.value == null && Number.isFinite(rawC) ? within(cToF(rawC), -150, 150) : null);
    return finish({
      temperatureF: reportedTemp(p.temperature, rawTemps?.temperatureC),
      dewpointF: reportedTemp(p.dewpoint, rawTemps?.dewpointC),
      humidityPct: within(convert(p.relativeHumidity, {percent:fx}), 0, 100),
      windDirectionDeg, windVariable, windSpeedKt, windGustKt, gustState,
      visibilityMi:within(convert(p.visibility, lengthMi), 0, 150), ceilingFt, ceilingState,
      textDescription, weatherText, rawMessage, altimeterInHg:altimeter(rawMessage,timestampMs,expectedStation)
    }, timestampMs, nowMs, 'NWS');
  }

  function metarCandidate(rows, nowMs, expectedStation) {
    if (!Array.isArray(rows) || !Number.isFinite(nowMs)) return null;
    let latest = null;
    for (const row of rows) {
      if (expectedStation && row?.icaoId !== expectedStation.toUpperCase()) continue;
      if (!Number.isFinite(row?.obsTime)) continue;
      const timestampMs = row.obsTime * 1000;
      const age = (nowMs - timestampMs) / 60000;
      if (age < -5 || !metarHeader(row.rawOb, timestampMs, expectedStation) || (latest && latest.timestampMs > timestampMs)) continue;
      if (latest && latest.timestampMs === timestampMs && !/\bCOR\b/.test(row.rawOb)) continue;
      latest = {
        row, rawMessage:row.rawOb, timestampMs, ageMinutes:Math.max(0, age),
        status:age > MAX_AGE_MINUTES ? 'stale' : 'fresh'
      };
    }
    return latest;
  }

  function latestMetar(rows, nowMs = Date.now(), expectedStation = '') {
    const candidate = metarCandidate(rows, nowMs, expectedStation);
    if (!candidate) return null;
    const {row, ...raw} = candidate;
    return raw;
  }

  function normalizeAWC(candidate, nowMs, station) {
    const {row, timestampMs, rawMessage} = candidate;
    const q = (value, unitCode) => ({value, unitCode});
    const visibility = row.visib;
    const visText = typeof visibility === 'string' ? visibility.trim() : '';
    const visNumber = /^\d+(?:\.\d+)?\+?$/.test(visText) ? Number(visText.replace('+','')) : number(visibility);
    const textDescription = {SKC:'Clear',CLR:'Clear',NSC:'No significant clouds',FEW:'Mostly clear',SCT:'Partly cloudy',BKN:'Mostly cloudy',OVC:'Overcast',VV:'Sky obscured'}[row.cover] || '';
    const result = normalize({
      stationId:station, timestamp:new Date(timestampMs).toISOString(), rawMessage, textDescription,
      temperature:q(row.temp,'degC'), dewpoint:q(row.dewp,'degC'), visibility:q(visNumber,'mi'),
      cloudLayers:Array.isArray(row.clouds) ? row.clouds.map(layer=>({amount:layer?.cover,base:q(layer?.base,'ft')})) : [],
      presentWeather:typeof row.wxString==='string' && row.wxString.trim() ? [{rawString:row.wxString.trim()}] : []
    }, nowMs, station);
    return {...result, source:'AWC', visibilityAtLeast:result.visibilityMi!==null&&visText.endsWith('+')};
  }

  function chooseObservation(nws, rows, nowMs = Date.now(), station = '', previous = null) {
    const fromNWS = normalize(nws, nowMs, station);
    const metar = metarCandidate(rows, nowMs, station);
    const correction = metar && /\bCOR\b/.test(metar.rawMessage);
    // Keep every displayed field in the same report. Prefer richer NWS data on ordinary ties.
    const result = metar && (fromNWS.timestampMs === null || metar.timestampMs > fromNWS.timestampMs ||
      (metar.timestampMs === fromNWS.timestampMs && correction))
      ? normalizeAWC(metar, nowMs, station) : fromNWS;
    return retainNewer(result,previous,nowMs);
  }

  function retainNewer(result,previous,nowMs){
    if (previous?.timestampMs != null && (result.timestampMs === null || previous.timestampMs > result.timestampMs ||
      (previous.timestampMs===result.timestampMs && /\bCOR\b/.test(previous.rawMessage) && !/\bCOR\b/.test(result.rawMessage)))) {
      const ageMinutes = Math.max(0,(nowMs-previous.timestampMs)/60000);
      return {...previous, ageMinutes, status:ageMinutes > MAX_AGE_MINUTES?'stale':'fresh', retained:true};
    }
    return result;
  }

  function chooseMetar(nws,rows,nowMs=Date.now(),station='',previous=null){
    const fromNWS=normalize(nws,nowMs,station);
    const nwsValid=fromNWS.timestampMs!==null&&!!metarHeader(fromNWS.rawMessage,fromNWS.timestampMs,station);
    const awc=metarCandidate(rows,nowMs,station);
    const nwsCorrection=nwsValid&&/\bCOR\b/.test(fromNWS.rawMessage.split(' RMK ')[0]);
    const awcCorrection=awc&&/\bCOR\b/.test(awc.rawMessage.split(' RMK ')[0]);
    // Deice displays one validated bulletin. A timestamp-only NWS observation
    // cannot replace a complete AWC METAR, even if it is newer.
    const result=awc&&(!nwsValid||awc.timestampMs>fromNWS.timestampMs||
      (awc.timestampMs===fromNWS.timestampMs&&(!nwsCorrection||awcCorrection)))?
      normalizeAWC(awc,nowMs,station):nwsValid?fromNWS:normalize(null,nowMs,station);
    return retainNewer(result,previous,nowMs);
  }

  function derivedHumidity(tempF,dewF){
    if(!Number.isFinite(tempF)||!Number.isFinite(dewF)||dewF>tempF+1)return null;
    const exponent=f=>{const t=(f-32)*5/9;return 17.625*t/(243.04+t);};
    return Math.min(100,Math.round(100*Math.exp(exponent(dewF)-exponent(tempF))));
  }

  root.WCObservations = Object.freeze({normalize, parseMetarWind, latestMetar, chooseObservation, chooseMetar, derivedHumidity, MAX_AGE_MINUTES});
})(typeof window === 'undefined' ? globalThis : window);
