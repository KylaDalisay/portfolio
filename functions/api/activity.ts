import type { Ctx } from '../_lib/types';
import { authorize } from '../_lib/auth';
import { json } from '../_lib/http';

const CATEGORIES: Record<string, string[]> = {
  auth: ['login', 'logout'],
  content: ['projects.%', 'experience.%', 'certificates.%', 'skills.%', 'profile.%'],
  sections: ['sections.%'],
  media: ['media.%'],
  accounts: ['invite.%', 'role.%', 'user.%', 'owner.%'],
  messages: ['message.%'],
};

export const onRequestGet = async (ctx: Ctx) => {
  const auth = await authorize(ctx, 'activity.read');
  if ('error' in auth) return auth.error;

  const q = new URL(ctx.request.url).searchParams;
  const limit = Math.min(100, Math.max(1, Number(q.get('limit') ?? 50) || 50));
  const before = Number(q.get('before')) || 0;
  const category = q.get('category') ?? '';
  const actor = q.get('actor') ?? '';

  const where: string[] = [];
  const binds: unknown[] = [];
  if (category) {
    if (!Object.hasOwn(CATEGORIES, category)) return json({ error: 'Unknown category.' }, 400);
    where.push(`(${CATEGORIES[category].map(() => 'action LIKE ?').join(' OR ')})`);
    binds.push(...CATEGORIES[category]);
  }
  if (actor) { where.push('actor_login = ?'); binds.push(actor.slice(0, 40)); }
  if (before) { where.push('id < ?'); binds.push(before); }

  const rows = await ctx.env.DB.prepare(
    `SELECT id, actor_login, action, target, detail, created_at FROM activity_log
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY id DESC LIMIT ?`
  ).bind(...binds, limit + 1).all();
  const actors = await ctx.env.DB.prepare(
    'SELECT DISTINCT actor_login AS login FROM activity_log WHERE actor_login IS NOT NULL ORDER BY actor_login LIMIT 50'
  ).all<{ login: string }>();

  return json({
    items: rows.results.slice(0, limit),
    hasMore: rows.results.length > limit,
    actors: actors.results.map((a) => a.login),
  });
};

export const onRequest = () => json({ error: 'Method not allowed.' }, 405);