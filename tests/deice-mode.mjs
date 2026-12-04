import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const overview = html.slice(html.indexOf('<div id="home">'), html.indexOf('<div id="deice-mode"'));
const deiceMode = html.slice(html.indexOf('<div id="deice-mode"'), html.indexOf('<div id="radar" hidden>'));
assert.match(overview, /CURRENT CONDITIONS[\s\S]+id="hourlySection"[\s\S]+id="dailySection"/);
assert.doesNotMatch(overview, /Airport Conditions|id="frostHero"|id="radarMap"/);
assert.match(deiceMode, /hidden>[\s\S]*<h2[^>]*>Deice Mode<\/h2>[\s\S]*Airport Conditions[\s\S]*Frost Outlook/);
assert.match(deiceMode, /Awaiting airport METAR[\s\S]*Follow approved procedures/);
assert.match(deiceMode, /id="frostHours"[\s\S]*data-frost="24"[\s\S]*data-frost="72"[\s\S]*cannot confirm aircraft surface conditions or rule out cold soak/);
for (const id of ['deiceStamp','details','frostHero','frostTitle','frostStrip','hourlySection','dailySection']) {
  assert.equal(html.split('id="'+id+'"').length-1, 1, id);
}
assert.doesNotMatch(html, /data-page="(?:deice-mode|settings)"/);
assert.match(overview, /id="airportBriefTitle"[\s\S]*id="briefOpen"[^>]+onclick="openDeiceBrief\(\)"/);
assert.match(html, /'deice-mode':'#deice-mode'/);
assert.match(html, /data-page="home"[^>]*>[\s\S]*?<\/svg>Frocast<\/button>/);
console.log('Deice Mode: navigation, unique tool instances, warnings and forecast order passed.');

assert.match(deiceMode, /id="details"[^>]*><\/div>[\s\S]*<details class="deice-raw"><summary>View raw METAR/);
assert.match(deiceMode, /<details id="frostDetails" class="frost-detail"><summary>Hour details and forecast drivers/);
assert.match(deiceMode, /id="frostTimeline" hidden/);
