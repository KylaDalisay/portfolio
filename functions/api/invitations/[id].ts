import type { Ctx } from '../../_lib/types';
import { authorize } from '../../_lib/auth';
import { checkSameOrigin, json } from '../../_lib/http';
import { logActivity } from '../../_lib/activity';

export const onRequestDelete = async (ctx: Ctx) => {
  const blocked = checkSameOrigin(ctx.request);
  if (blocked) return blocked;
  const auth = await authorize(ctx, 'accounts.manage');
  if ('error' in auth) return auth.error;

  const id = Number(ctx.params.id);
  const invite = Number.isInteger(id)
    ? await ctx.env.DB.prepare(`SELECT id, github_login FROM invitations WHERE id = ? AND status = 'pending'`).bind(id).first<any>()
    : null;
  if (!invite) return json({ error: 'No pending invitation found.' }, 404);

  await ctx.env.DB.prepare(`UPDATE invitations SET status = 'revoked' WHERE id = ?`).bind(id).run();
  await logActivity(ctx.env, { id: auth.user.id, login: auth.user.github_login }, 'invite.revoked', invite.github_login);
  return json({ ok: true });
};

export const onRequest = () => json({ error: 'Method not allowed.' }, 405);