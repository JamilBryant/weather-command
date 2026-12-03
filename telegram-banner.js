const LIFETIME = 12 * 60 * 60;
const MAX_BODY = 128 * 1024;
const CHANNEL_ID = /^-100[0-9]+$/;
const TOKEN = /^[a-zA-Z0-9_-]{32,256}$/;
const SENSITIVE_ENTITIES = new Set(['url', 'text_link', 'email', 'phone_number', 'mention', 'text_mention']);
const HEADERS = {'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'};

function configured(env) {
  return env.FROCAST_BANNER_DB && CHANNEL_ID.test(env.FROCAST_TELEGRAM_CHANNEL_ID || '') &&
    TOKEN.test(env.FROCAST_TELEGRAM_WEBHOOK_SECRET || '');
}

function syncedSecret(actual, expected) {
  if (!actual || actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

function visibleText(message) {
  // Opt in explicitly on a line by itself. Never publish captions, replies,
  // forwards, attachments or link/contact metadata from a private channel.
  if (typeof message.text !== 'string' || message.forward_origin ||
      message.is_automatic_forward || message.reply_to_message || message.external_reply ||
      message.quote || message.via_bot || message.is_from_offline ||
      message.entities?.some(entity => SENSITIVE_ENTITIES.has(entity.type))) return null;
  const lines = message.text.split(/\r?\n/);
  if (lines.shift()?.trim() !== '#frocast') return null;
  const text = lines.join(' ').replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/gu, ' ').trim();
  if (!text || [...text].length > 240 || /(?:https?:|tg:|www\.|\bt\.me\b|\btelegram\.me\b)/iu.test(text)) return null;
  return text;
}

async function readUpdate(request) {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0, body = '';
  while (true) {
    const {done, value} = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY) {
      await reader.cancel();
      return null;
    }
    body += decoder.decode(value, {stream: true});
  }
  try { return JSON.parse(body + decoder.decode()); } catch { return null; }
}

function positive(x) { return Number.isSafeInteger(x) && x > 0; }

export async function telegramBannerWebhook(request, env, now = Math.floor(Date.now() / 1000)) {
  if (request.method !== 'POST') return new Response(null, {status: 405, headers: {...HEADERS, Allow: 'POST'}});
  if (!configured(env)) return new Response(null, {status: 404, headers: HEADERS});
  if (!syncedSecret(request.headers.get('X-Telegram-Bot-Api-Secret-Token'), env.FROCAST_TELEGRAM_WEBHOOK_SECRET)) {
    return new Response(null, {status: 403, headers: HEADERS});
  }
  const update = await readUpdate(request);
  if (!update || !positive(update.update_id)) return new Response(null, {status: 400, headers: HEADERS});
  const ok = () => new Response(null, {status: 204, headers: HEADERS});
  const edited = !!update.edited_channel_post;
  const post = update.edited_channel_post ?? update.channel_post;
  if (!post || post.chat?.type !== 'channel' || String(post.chat.id) !== env.FROCAST_TELEGRAM_CHANNEL_ID ||
      !positive(post.message_id) || !positive(post.date) || post.date > now + 60 ||
      post.date + LIFETIME <= now) return ok();
  const text = visibleText(post);
  const clear = !edited && post.text?.trim() === '#frocast-clear' &&
    !post.forward_origin && !post.is_automatic_forward && !post.reply_to_message &&
    !post.external_reply && !post.quote && !post.via_bot;
  try {
    if (text || clear) {
      await env.FROCAST_BANNER_DB.prepare(`
        INSERT INTO deice_banner (slot, message_id, revision, published_at, text)
        VALUES (1, ?, ?, ?, ?)
        ON CONFLICT(slot) DO UPDATE SET message_id=excluded.message_id, revision=excluded.revision,
          published_at=excluded.published_at, text=excluded.text
        WHERE excluded.message_id > deice_banner.message_id OR
          (excluded.message_id = deice_banner.message_id AND excluded.revision > deice_banner.revision)
      `).bind(post.message_id, update.update_id, post.date, text).run();
    } else if (edited) {
      await env.FROCAST_BANNER_DB.prepare(`
        UPDATE deice_banner SET revision=?, text=NULL
        WHERE slot=1 AND message_id=? AND revision<?
      `).bind(update.update_id, post.message_id, update.update_id).run();
    }
    return ok();
  } catch {
    // A transient database failure should be retried by Telegram, without logging private content.
    return new Response(null, {status: 503, headers: HEADERS});
  }
}

export async function publicTelegramBanner(request, env, now = Math.floor(Date.now() / 1000)) {
  if (request.method !== 'GET') return new Response(null, {status: 405, headers: {...HEADERS, Allow: 'GET'}});
  if (!configured(env) || env.FROCAST_BANNER_ENABLED !== 'true') {
    return new Response(null, {status: 204, headers: HEADERS});
  }
  try {
    const row = await env.FROCAST_BANNER_DB.prepare(`
      SELECT text, published_at FROM deice_banner
      WHERE slot=1 AND text IS NOT NULL AND published_at <= ? AND published_at > ?
    `).bind(now, now - LIFETIME).first();
    if (row) return Response.json({
      text: row.text, publishedAt: row.published_at * 1000, expiresAt: (row.published_at + LIFETIME) * 1000
    }, {headers: HEADERS});
    return new Response(null, {status: 204, headers: HEADERS});
  } catch {
    return new Response(null, {status: 503, headers: HEADERS});
  }
}
