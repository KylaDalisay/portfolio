import type { Ctx } from '../_lib/types';
import { checkOrigin, readJsonLimited } from '../_lib/http';
import { clientKey, overLimit } from '../_lib/ratelimit';

const BOT = /bot|crawl|spider|slurp|headless|preview|lighthouse|monitor|uptime/i;
const MAX_PAGES_PER_DAY = 500; // stops junk addresses from filling the table

export const onRequestPost = async (ctx: Ctx) => {
  const empty = (status: number) => new Response(null, { status });
  if (checkOrigin(ctx.request)) return empty(403);

  const body = await readJsonLimited(ctx.request, 1024);
  const page = String(body?.page ?? '').split('?')[0].split('#')[0];
  if (!/^\/[A-Za-z0-9/_.-]{0,120}$/.test(page) || page.startsWith('/studio') || page.startsWith('/api')) return empty(400);

  if (BOT.test(ctx.request.headers.get('User-Agent') ?? '')) return empty(204); // not counted
  if (await overLimit(ctx.env, await clientKey(ctx.env, ctx.request, 'view'), 120, 60)) return empty(429);

  const day = new Date().toISOString().slice(0, 10);
  const db = ctx.env.DB;
  const updated = await db.prepare('UPDATE page_views SET count = count + 1 WHERE day = ? AND page = ?').bind(day, page).run();
  if (!updated.meta?.changes) {
    await db.prepare(
      `INSERT INTO page_views (day, page, count)
       SELECT ?, ?, 1 WHERE (SELECT COUNT(*) FROM page_views WHERE day = ?) < ${MAX_PAGES_PER_DAY}
       ON CONFLICT (day, page) DO UPDATE SET count = count + 1`
    ).bind(day, page, day).run();
  }
  return empty(204);
};

export const onRequest = () => new Response(null, { status: 405 });