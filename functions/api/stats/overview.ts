import type { Ctx } from '../../_lib/types';
import { authorize } from '../../_lib/auth';
import { can } from '../../_lib/permissions';
import { json } from '../../_lib/http';

export const onRequestGet = async (ctx: Ctx) => {
  const auth = await authorize(ctx, 'content.read');
  if ('error' in auth) return auth.error;
  const db = ctx.env.DB;
  const role = auth.user.role;

  let clicks: number | null = null;
  let submissions: number | null = null;
  let unread: number | null = null;

  if (can(role, 'analytics.read')) {
    clicks = (await db.prepare('SELECT COALESCE(SUM(count), 0) AS n FROM contact_clicks').first<{ n: number }>())?.n ?? 0;
  }
  if (can(role, 'messages.read')) {
    submissions = (await db.prepare('SELECT COUNT(*) AS n FROM messages').first<{ n: number }>())?.n ?? 0;
    unread = (await db.prepare('SELECT COUNT(*) AS n FROM messages WHERE archived = 0 AND is_read = 0').first<{ n: number }>())?.n ?? 0;
  }
  return json({ clicks, submissions, unread });
};

export const onRequest = () => json({ error: 'Method not allowed.' }, 405);