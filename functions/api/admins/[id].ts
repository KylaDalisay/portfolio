import type { Ctx } from '../../_lib/types';
import { authorize } from '../../_lib/auth';
import { checkSameOrigin, json } from '../../_lib/http';
import { logActivity } from '../../_lib/activity';

export const onRequestPatch = async (ctx: Ctx) => {
  const blocked = checkSameOrigin(ctx.request);
  if (blocked) return blocked;
  const auth = await authorize(ctx, 'accounts.manage');
  if ('error' in auth) return auth.error;
  const db = ctx.env.DB;

  const id = Number(ctx.params.id);
  const target = Number.isInteger(id) ? await db.prepare('SELECT id, github_login, role, status FROM users WHERE id = ?').bind(id).first<any>() : null;
  if (!target) return json({ error: 'Account not found.' }, 404);
  if (target.role === 'owner') return json({ error: 'The Owner account cannot be changed.' }, 403);
  if (target.id === auth.user.id) return json({ error: 'You cannot change your own account.' }, 400);

  const body: any = await ctx.request.json().catch(() => null);
  const actor = { id: auth.user.id, login: auth.user.github_login };

  if (body?.role !== undefined) {
    if (!['admin', 'editor', 'viewer'].includes(body.role)) return json({ error: 'Invalid role.' }, 400);
    await db.prepare('UPDATE users SET role = ? WHERE id = ?').bind(body.role, id).run();
    await logActivity(ctx.env, actor, 'role.changed', target.github_login, `${target.role} to ${body.role}`);
    return json({ ok: true });
  }

  if (body?.status !== undefined) {
    if (!['active', 'suspended', 'revoked'].includes(body.status)) return json({ error: 'Invalid status.' }, 400);
    await db.prepare('UPDATE users SET status = ? WHERE id = ?').bind(body.status, id).run();
    if (body.status !== 'active') await db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id).run(); // sign them out everywhere now
    const action = body.status === 'active' ? 'user.restored' : body.status === 'suspended' ? 'user.suspended' : 'user.revoked';
    await logActivity(ctx.env, actor, action, target.github_login);
    return json({ ok: true });
  }
  return json({ error: 'Nothing to change.' }, 400);
};

export const onRequest = () => json({ error: 'Method not allowed.' }, 405);