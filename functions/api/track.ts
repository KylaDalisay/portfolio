import type { Ctx } from '../_lib/types';
import { checkOrigin, readJsonLimited } from '../_lib/http';
import { clientKey, overLimit } from '../_lib/ratelimit';

const TYPES = ['email', 'email_button', 'linkedin', 'github', 'other'];

export const onRequestPost = async (ctx: Ctx) => {
  const empty = (status: number) => new Response(null, { status });
  if (checkOrigin(ctx.request)) return empty(403);

  const body = await readJsonLimited(ctx.request, 1024);
  const type = body?.type;
  const page = String(body?.page ?? '').split('?')[0].split('#')[0];
  if (!TYPES.includes(type) || !/^\/[A-Za-z0-9/_.-]{0,120}$/.test(page) || page.startsWith('/studio')) return empty(400);

  if (await overLimit(ctx.env, await clientKey(ctx.env, ctx.request, 'track'), 60, 60)) return empty(429);

  const now = new Date().toISOString();
  await ctx.env.DB.prepare(
    `INSERT INTO contact_clicks (day, type, page, count, last_at) VALUES (?, ?, ?, 1, ?)
     ON CONFLICT (day, type, page) DO UPDATE SET count = count + 1, last_at = excluded.last_at`
  ).bind(now.slice(0, 10), type, page, now).run();
  return empty(204);
};

export const onRequest = () => new Response(null, { status: 405 });