import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read = name => readFileSync(new URL('../public/' + name, import.meta.url));
const source = read('install.js').toString();
function simulate({userAgent = 'Android Chrome', platform = '', touch = 0, hash = '', installed = false} = {}) {
  const elements = new Map();
  const events = {};
  const location = {hash};
  const get = id => {
    if (!elements.has(id)) {
      const attributes = new Map();
      elements.set(id, {hidden: ['install-button', 'prompt-help', 'install-status'].includes(id),
        setAttribute: (k, v) => attributes.set(k, v), removeAttribute: k => attributes.delete(k), attributes,
        addEventListener: (name, fn) => {elements.get(id)[name] = fn;}});
    }
    return elements.get(id);
  };
  const click = {preventDefault() {}};
  vm.runInNewContext(source, {
    document: {getElementById: get}, window: {addEventListener: (name, fn) => {events[name] = fn;}},
    location, navigator: {userAgent, platform, maxTouchPoints: touch, standalone: installed},
    matchMedia: () => ({matches: false}), history: {replaceState: (_, __, hash) => {location.hash = hash;}}
  });
  return {get, fire: (name, event) => events[name](event), click, location};
}

test('Android shows instructions first, then invokes Chrome only on a click', async () => {
  const p = simulate();
  const button = p.get('install-button');
  assert.equal(p.get('android').hidden, false);
  assert.equal(button.hidden, true);
  let prevented = false, count = 0;
  p.fire('beforeinstallprompt', {preventDefault() {prevented = true;}, async prompt() {count++;},
    userChoice: Promise.resolve({outcome: 'accepted'})});
  assert.equal(prevented, true);
  assert.equal(button.hidden, false);
  assert.equal(count, 0);
  await button.click();
  assert.equal(count, 1);
  assert.equal(button.hidden, true);
  assert.match(p.get('install-status').textContent, /Install confirmed/);
  p.fire('appinstalled');
  assert.match(p.get('install-status').textContent, /was installed/);
});

test('iPhone and desktop-style iPad default to Safari instructions without a prompt', () => {
  for (const options of [{userAgent: 'iPhone CriOS'}, {userAgent: 'Macintosh Safari',platform: 'MacIntel', touch: 5}]) {
    const p = simulate(options);
    assert.equal(p.get('iphone').hidden, false);
    p.fire('beforeinstallprompt', {preventDefault() {assert.fail('should not intercept');}, prompt() {}});
    assert.equal(p.get('install-button').hidden, true);
  }
});

test('device guides can be linked directly and manually switched', () => {
  const p = simulate({hash: '#iphone'});
  assert.equal(p.get('pick-iphone').attributes.get('aria-current'), 'true');
  p.get('pick-android').click(p.click);
  assert.equal(p.location.hash, '#android');
  assert.equal(p.get('iphone').hidden, true);
  assert.equal(p.get('pick-android').attributes.get('aria-current'), 'true');
  const already = simulate({installed: true});
  assert.match(already.get('install-status').textContent, /already using/);
  assert.equal(already.get('install-button').hidden, true);
});

test('Settings and the guide use one app manifest with correctly sized install assets', () => {
  const index = read('index.html').toString(), guide = read('install.html').toString();
  assert.match(index, /href="\/install"/);
  assert.match(guide, /href="\/#settings"/);
  assert.match(guide, /Open as Web App/);
  const manifest = JSON.parse(read('manifest.json'));
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.display, 'standalone');
  for (const page of [index, guide]) {
    assert.match(page, /rel="manifest" href="\/manifest\.json"/);
    assert.match(page, /rel="apple-touch-icon" href="\/install-icon-192\.png"/);
  }
  for (const size of [192, 512]) {
    const file = manifest.icons.find(icon => icon.sizes === size + 'x' + size);
    const png = read(file.src.slice(1));
    assert.equal(png.readUInt32BE(16), size);
    assert.equal(png.readUInt32BE(20), size);
  }
});
