import type { Ctx } from '../../_lib/types';
import { authorize } from '../../_lib/auth';
import { json } from '../../_lib/http';

export const onRequestGet = async (ctx: Ctx) => {
  const auth = await authorize(ctx, 'messages.read');
  if ('error' in auth) return auth.error;
  const archived = new URL(ctx.request.url).searchParams.get('filter') === 'archived' ? 1 : 0;

  const rows = await ctx.env.DB.prepare(
    `SELECT id, sender_name, sender_email, subject, substr(body, 1, 140) AS preview, is_read, archived, created_at
     FROM messages WHERE archived = ? ORDER BY created_at DESC, id DESC LIMIT 100`
  ).bind(archived).all();
  const counts = await ctx.env.DB.prepare(
    `SELECT COALESCE(SUM(archived = 0 AND is_read = 0), 0) AS unread,
            COALESCE(SUM(archived = 0), 0) AS inbox,
            COALESCE(SUM(archived = 1), 0) AS archived FROM messages`
  ).first();
  return json({ messages: rows.results, counts });
};

export const onRequest = () => json({ error: 'Method not allowed.' }, 405);