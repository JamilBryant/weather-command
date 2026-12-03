import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {publicTelegramBanner, telegramBannerWebhook} from '../telegram-banner.js';
import worker from '../worker.js';

const now = 1_796_264_000;
const channel = -1001234567890;
const secret = 'test_secret_that_is_not_a_real_telegram_secret';
const db = new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('../migrations/0001_deice_banner.sql', import.meta.url), 'utf8'));
const env = {
  FROCAST_TELEGRAM_CHANNEL_ID: String(channel),
  FROCAST_TELEGRAM_WEBHOOK_SECRET: secret,
  FROCAST_BANNER_ENABLED: 'true',
  FROCAST_BANNER_DB: {
    prepare(sql) {
      return {bind(...args) {
        return {run: async () => db.prepare(sql).run(...args), first: async () => db.prepare(sql).get(...args)};
      }};
    }
  }
};
const publicRequest = new Request('https://thefrocast.com/api/deice-update');
const show = (at = now, e = env) => publicTelegramBanner(publicRequest, e, at);
let revision = 100;
function send(id, text, {edit, token = secret, extra, updateId = revision++, e = env} = {}) {
  const post = {chat: {type: 'channel', id: channel}, message_id: id, date: now - 60, text, ...extra};
  return telegramBannerWebhook(new Request('https://thefrocast.com/api/telegram/banner', {
    method: 'POST', headers: {'X-Telegram-Bot-Api-Secret-Token': token},
    body: JSON.stringify({update_id: updateId, [edit ? 'edited_channel_post' : 'channel_post']: post})
  }), e, now);
}
assert.equal((await worker.fetch(publicRequest, {})).status, 204);
assert.equal((await telegramBannerWebhook(new Request('https://thefrocast.com/api/telegram/banner'), env)).status, 405);
assert.equal((await send(1, '#frocast\nNot configured', {e: {}})).status, 404);
assert.equal((await send(1, '#frocast\nWrong secret', {token: 'wrong'})).status, 403);
await send(1, '#frocast\nWrong channel', {extra: {chat: {type:'channel', id: channel - 1}}});
await send(1, 'Private routine update');
await send(1, 'Here’s a post mentioning #frocast');
await send(1, '#frocast\nPrivate invite https://t.me/+test');
await send(1, '#frocast\nHidden invite', {extra: {entities: [{type:'text_link', url:'https://t.me/+test'}]}});
await send(1, '#frocast\nPrivate forwarded text', {extra: {forward_origin: {type:'channel'}}});
await send(1, undefined, {extra: {caption: '#frocast\nPrivate caption', photo: [{}]}});
await send(1, '#frocast\n' + 'a'.repeat(241));
await send(1, '#frocast\nOld', {extra: {date: now - 43200}});
assert.equal((await show()).status, 204);
assert.equal(db.prepare('SELECT count(*) AS count FROM deice_banner').get().count, 0);
await send(2, '#frocast\nWeather planning update for Louisville.', {updateId: 300});
const first = await show();
assert.equal(first.headers.get('Cache-Control'), 'no-store');
assert.deepEqual(await first.json(), {text: 'Weather planning update for Louisville.',
  publishedAt: (now - 60) * 1000, expiresAt: (now - 60 + 43200) * 1000});
assert.equal((await show(now, {...env, FROCAST_BANNER_ENABLED:'false'})).status, 204);
assert.equal((await show(now - 61)).status, 204);
assert.equal((await show(now + 43200 - 60)).status, 204);
await send(3, 'Another private post');
await send(2, '#frocast\nCorrected public text', {edit:true, updateId: 301});
await send(2, '#frocast\nWeather planning update for Louisville.', {updateId: 300});
assert.equal((await (await show()).json()).text, 'Corrected public text');
await send(2, 'Now private', {edit:true, updateId: 302});
await send(2, '#frocast\nWeather planning update for Louisville.', {updateId: 300});
assert.equal((await show()).status, 204);
await send(4, '#frocast\nNewest public update', {updateId: 303});
await send(3, '#frocast\nOut of order', {updateId: 304});
assert.equal((await (await show()).json()).text, 'Newest public update');
await send(5, '#frocast-clear', {updateId: 305});
await send(4, '#frocast\nOut of order again', {edit:true, updateId: 306});
assert.equal((await show()).status, 204);
const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
assert.match(html, /<\/nav>\s*<aside class="deice-update" aria-label="Deice Update" aria-live="polite" hidden>/);
assert.match(html, /src="deice-update\.js" defer/);
const client = readFileSync(new URL('../public/deice-update.js', import.meta.url), 'utf8');
assert.match(client, /message\.textContent = update\.text/);
assert.doesNotMatch(client, /innerHTML|telegram\.org|t\.me\//);
console.log('Telegram banner: opt-in, channel and secret checks, text-only, expiry, edit/clear, and default-off passed');
