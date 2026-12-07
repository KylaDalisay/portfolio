import type { Ctx } from '../../_lib/types';
import { authorize } from '../../_lib/auth';
import { checkSameOrigin, json } from '../../_lib/http';
import { logActivity } from '../../_lib/activity';

const idOf = (ctx: Ctx) => {
  const id = Number(ctx.params.id);
  return Number.isInteger(id) && id > 0 ? id : null;
};

export const onRequestGet = async (ctx: Ctx) => {
  const auth = await authorize(ctx, 'messages.read');
  if ('error' in auth) return auth.error;
  const id = idOf(ctx);
  const row = id && await ctx.env.DB.prepare(
    'SELECT id, sender_name, sender_email, subject, body, is_read, archived, created_at, read_at FROM messages WHERE id = ?'
  ).bind(id).first();
  return row ? json(row) : json({ error: 'Message not found.' }, 404);
};

export const onRequestPatch = async (ctx: Ctx) => {
  const blocked = checkSameOrigin(ctx.request);
  if (blocked) return blocked;
  const auth = await authorize(ctx, 'messages.manage');
  if ('error' in auth) return auth.error;
  const id = idOf(ctx);
  if (!id || !(await ctx.env.DB.prepare('SELECT id FROM messages WHERE id = ?').bind(id).first())) {
    return json({ error: 'Message not found.' }, 404);
  }

  const body: any = await ctx.request.json().catch(() => null);
  const actor = { id: auth.user.id, login: auth.user.github_login };
  const now = new Date().toISOString();

  if (typeof body?.is_read === 'boolean') {
    await ctx.env.DB.prepare('UPDATE messages SET is_read = ?, read_at = ? WHERE id = ?')
      .bind(body.is_read ? 1 : 0, body.is_read ? now : null, id).run();
    await logActivity(ctx.env, actor, body.is_read ? 'message.read' : 'message.unread', `#${id}`);
  }
  if (typeof body?.archived === 'boolean') {
    await ctx.env.DB.prepare('UPDATE messages SET archived = ? WHERE id = ?').bind(body.archived ? 1 : 0, id).run();
    await logActivity(ctx.env, actor, body.archived ? 'message.archived' : 'message.restored', `#${id}`);
  }
  return json({ ok: true });
};

export const onRequestDelete = async (ctx: Ctx) => {
  const blocked = checkSameOrigin(ctx.request);
  if (blocked) return blocked;
  const auth = await authorize(ctx, 'messages.manage');
  if ('error' in auth) return auth.error;
  const id = idOf(ctx);
  if (!id) return json({ error: 'Message not found.' }, 404);
  await ctx.env.DB.prepare('DELETE FROM messages WHERE id = ?').bind(id).run();
  await logActivity(ctx.env, { id: auth.user.id, login: auth.user.github_login }, 'message.deleted', `#${id}`);
  return json({ ok: true });
};

export const onRequest = () => json({ error: 'Method not allowed.' }, 405);