import type { Ctx, Env, User } from './types';
import { can, type Permission } from './permissions';
import { randomToken, sha256Hex } from './crypto';
import { json, readCookies } from './http';

export const SESSION_COOKIE = 'studio_session';
export const SESSION_SECONDS = 7 * 24 * 60 * 60;

export async function createSession(env: Env, userId: number): Promise<string> {
  const token = randomToken();
  const expires = new Date(Date.now() + SESSION_SECONDS * 1000).toISOString();
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
    .bind(await sha256Hex(token), userId, expires).run();
  return token;
}

/** Returns the signed-in, active user, or null. Suspended or revoked accounts never pass. */
export async function getUser(ctx: Pick<Ctx, 'request' | 'env' | 'waitUntil'>): Promise<User | null> {
  const token = readCookies(ctx.request)[SESSION_COOKIE];
  if (!token) return null;
  const now = new Date().toISOString();
  const user = await ctx.env.DB.prepare(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ? AND u.status = 'active'`
  ).bind(await sha256Hex(token), now).first<User>();
  if (!user) return null;

  if (!user.last_active_at || Date.parse(user.last_active_at) < Date.now() - 60_000) {
    ctx.waitUntil(ctx.env.DB.prepare('UPDATE users SET last_active_at = ? WHERE id = ?').bind(now, user.id).run());
  }
  return user;
}

/** Use at the top of every protected endpoint. */
export async function authorize(ctx: Ctx, permission: Permission): Promise<{ user: User } | { error: Response }> {
  const user = await getUser(ctx);
  if (!user) return { error: json({ error: 'Not signed in.' }, 401) };
  if (!can(user.role, permission)) return { error: json({ error: 'You do not have permission to do this.' }, 403) };
  return { user };
}