import type { Ctx } from '../../_lib/types';
import { SESSION_COOKIE, getUser } from '../../_lib/auth';
import { sha256Hex } from '../../_lib/crypto';
import { checkSameOrigin, clearCookie, json, readCookies } from '../../_lib/http';
import { logActivity } from '../../_lib/activity';

export const onRequestPost = async (ctx: Ctx) => {
  const blocked = checkSameOrigin(ctx.request);
  if (blocked) return blocked;
  const user = await getUser(ctx);
  const token = readCookies(ctx.request)[SESSION_COOKIE];
  if (token) await ctx.env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256Hex(token)).run();
  if (user) await logActivity(ctx.env, { id: user.id, login: user.github_login }, 'logout');
  const secure = new URL(ctx.request.url).protocol === 'https:';
  return json({ ok: true }, 200, { 'Set-Cookie': clearCookie(SESSION_COOKIE, secure)[1] });
};

export const onRequest = () => new Response('Method not allowed', { status: 405 });