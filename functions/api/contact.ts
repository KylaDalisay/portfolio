import type { Ctx } from '../_lib/types';
import { checkOrigin, json, readJsonLimited } from '../_lib/http';
import { clientKey, overLimit, pruneRateLimits } from '../_lib/ratelimit';
import { notifyNewMessage } from '../_lib/notify';

const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;

// Removes control characters. Single-line fields also lose line breaks.
function clean(value: unknown, max: number, multiline = false): string {
  let s = String(value ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  if (!multiline) s = s.replace(/[\r\n\t]+/g, ' ');
  return s.trim().slice(0, max + 1);
}

export const onRequestPost = async (ctx: Ctx) => {
  const blocked = checkOrigin(ctx.request);
  if (blocked) return blocked;

  const body = await readJsonLimited(ctx.request, 10_000);
  if (!body || typeof body !== 'object') return json({ error: 'Invalid request.' }, 400);

  // Spam trap: real people never see this field. Pretend it worked so bots move on.
  if (String(body.website ?? '').length > 0) return json({ ok: true }, 201);
  // Real people need a couple of seconds to type a message.
  if (!(Number(body.elapsed) >= 2000)) return json({ error: 'That was very fast. Please try again.' }, 400);

  const env = ctx.env;
  if (Math.random() < 0.02) ctx.waitUntil(pruneRateLimits(env));
  if (await overLimit(env, await clientKey(env, ctx.request, 'contact'), 5, 3600) || await overLimit(env, 'contact:all', 100, 3600)) {
    return json({ error: 'Too many messages right now. Please try again later.' }, 429, { 'Retry-After': '3600' });
  }

  const name = clean(body.name, 100);
  const email = clean(body.email, 200);
  const subject = clean(body.subject, 150);
  const message = clean(body.message, 2000, true);

  const fields: Record<string, string> = {};
  if (!name) fields.name = 'Please enter your name.';
  else if (name.length > 100) fields.name = 'Please keep your name under 100 characters.';
  if (!EMAIL.test(email) || email.length > 200) fields.email = 'Please enter a valid email address.';
  if (!subject) fields.subject = 'Please enter a subject.';
  else if (subject.length > 150) fields.subject = 'Please keep the subject under 150 characters.';
  if (message.length < 10) fields.message = 'Please write at least 10 characters.';
  else if (message.length > 2000) fields.message = 'Please keep your message under 2000 characters.';
  else if ((message.match(/https?:\/\//gi) ?? []).length > 2) fields.message = 'Please include at most two links.';
  if (Object.keys(fields).length) return json({ error: 'Please check the highlighted fields.', fields }, 422);

  try {
    await env.DB.prepare('INSERT INTO messages (sender_name, sender_email, subject, body) VALUES (?, ?, ?, ?)')
      .bind(name, email, subject, message).run();
  } catch {
    return json({ error: 'Your message could not be saved.' }, 500);
  }

  ctx.waitUntil(notifyNewMessage(env, { name, email, subject, message }));
  return json({ ok: true }, 201); // only after the message is really saved
};

export const onRequest = () => json({ error: 'Method not allowed.' }, 405);