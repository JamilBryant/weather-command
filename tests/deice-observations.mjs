import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const window = {};
vm.runInNewContext(readFileSync(new URL('../public/observations.js', import.meta.url), 'utf8'), { window });
const { normalize, latestMetar, parseMetarWind } = window.WCObservations;
const now = Date.parse('2026-12-02T22:30:00Z');
const quantity = (code, value, qualityControl = 'V') => ({ unitCode: 'wmoUnit:' + code, value, qualityControl });
const timestamp = '2026-12-02T22:05:00Z';
const nws = {
  stationId: 'KSDF', timestamp, rawMessage: '',
  temperature: quantity('degC', 16), dewpoint: quantity('degC', 4),
  relativeHumidity: quantity('percent', 44.78682951445),
  windSpeed: quantity('km_h-1', 12.96), windDirection: quantity('degree_(angle)', 170),
  windGust: quantity('km_h-1', null, 'Z'), visibility: quantity('m', 16093.44),
  cloudLayers: [{ amount:'CLR', base: quantity('m', 3810) }]
};
const verify = patch => normalize({ ...nws, ...patch }, now, 'KSDF');
const obs = verify({});
assert.equal(obs.status, 'fresh');
assert.equal(obs.ageMinutes, 25);
assert.equal(obs.temperatureF, 60.8);
assert.equal(obs.dewpointF, 39.2);
assert.equal(obs.windDirectionDeg, 170);
assert.equal(Math.round(obs.windSpeedKt), 7);
assert.equal(obs.windGustKt, null);
assert.equal(obs.gustState, 'not-reported');
assert.equal(obs.ceilingFt, null);
assert.equal(obs.ceilingState, 'not-reported');
assert.equal(obs.visibilityMi, 10);
assert.equal(verify({ windSpeed:null, windGust:null }).gustState, 'unavailable');
assert.equal(verify({ windSpeed:quantity('km_h-1', 0) }).windSpeedKt, 0);
assert.equal(verify({ windGust:quantity('km_h-1', 37.04) }).windGustKt, 20);
assert.equal(verify({ windSpeed:quantity('m_s-1', 5.144444444444) }).windSpeedKt.toFixed(2), '10.00');
assert.equal(verify({ windSpeed:quantity('nonsense', 7) }).windSpeedKt, null);
assert.equal(verify({ visibility:quantity('m', -1) }).visibilityMi, null);

const metar = 'METAR KSDF 022156Z AUTO 18008G17KT 10SM BKN300 RMK PK WND 19034/2150';
const metarTime = '2026-12-02T21:56:00Z';
const fromRaw = changes => verify({ timestamp:metarTime, rawMessage:metar, windSpeed:null, windDirection:null, ...changes });
assert.equal(fromRaw({}).windGustKt, 17);
assert.equal(fromRaw({}).windSpeedKt, 8);
assert.equal(fromRaw({}).windDirectionDeg, 180);
assert.equal(fromRaw({ rawMessage:metar.replace('18008G17KT','18008KT') }).gustState, 'not-reported');
assert.equal(fromRaw({ rawMessage:metar.replace('18008G17KT','VRB08G17KT') }).windVariable, true);
assert.equal(fromRaw({ rawMessage:metar.replace('022156Z','022055Z') }).windGustKt, null);
assert.equal(fromRaw({ rawMessage:metar.replace('KSDF','KLOU') }).windGustKt, null);
assert.equal(fromRaw({ windGust:quantity('km_h-1', 100, 'X') }).gustState, 'unavailable');
assert.equal(fromRaw({ windGust:quantity('km_h-1', null, 'Q') }).windGustKt, null);
assert.equal(parseMetarWind('KSDF 022156Z 00000KT', Date.parse(metarTime), 'KSDF').speedKt, 0);
assert.equal(verify({ cloudLayers:[{amount:'OVC',base:quantity('m',null)}, {amount:'BKN',base:quantity('m',914.4)}] }).ceilingState, 'unavailable');
assert.equal(verify({ cloudLayers:[{amount:'VV',base:quantity('m',0)}, {amount:'BKN',base:quantity('m',914.4)}] }).ceilingFt, 0);
assert.equal(verify({ stationId:'KLOU' }).status, 'unavailable');
assert.equal(verify({ timestamp:'2026-12-02T22:42:00Z' }).temperatureF, null);
assert.equal(verify({ timestamp:'2026-12-02T20:45:00Z' }).status, 'stale');

const latest = latestMetar([
  {icaoId:'KSDF',obsTime:1796244960,rawOb:'METAR KSDF 022056Z 16009KT 10SM'},
  {icaoId:'KLOU',obsTime:1796248560,rawOb:'METAR KLOU 022156Z 18018G30KT 10SM'},
  {icaoId:'KSDF',obsTime:1796248560,reportTime:'2026-12-02T22:00:00Z',rawOb:'METAR KSDF 022156Z 18008KT 10SM'},
  {icaoId:'KSDF',obsTime:1796248560,rawOb:'METAR KSDF 022156Z COR 18008KT 10SM'}
], now, 'KSDF');
assert.equal(latest.timestampMs, 1796248560000);
assert.equal(latest.ageMinutes, 34);
assert.match(latest.rawMessage, /COR/);
assert.equal(latestMetar([], now, 'KSDF'), null);
console.log('36 deice observation assertions passed');
