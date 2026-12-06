import type { Ctx } from '../../_lib/types';
import { authorize } from '../../_lib/auth';
import { randomToken, sha256Hex } from '../../_lib/crypto';
import { checkSameOrigin, json } from '../../_lib/http';
import { logActivity } from '../../_lib/activity';

const INVITE_DAYS = 7;
const GITHUB_LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;

export const onRequestGet = async (ctx: Ctx) => {
  const auth = await authorize(ctx, 'accounts.manage');
  if ('error' in auth) return auth.error;
  const db = ctx.env.DB;
  const now = new Date().toISOString();

  const users = await db.prepare(
    `SELECT id, github_login, display_name, avatar_url, role, status, created_at, last_login_at, last_active_at
     FROM users ORDER BY CASE role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 WHEN 'editor' THEN 2 ELSE 3 END, github_login`
  ).all();
  const invitations = await db.prepare(
    `SELECT i.id, i.github_login, i.role,
            CASE WHEN i.status = 'pending' AND i.expires_at <= ? THEN 'expired' ELSE i.status END AS status,
            i.created_at, i.expires_at, i.accepted_at, u.github_login AS invited_by_login
     FROM invitations i LEFT JOIN users u ON u.id = i.invited_by ORDER BY i.id DESC LIMIT 50`
  ).bind(now).all();
  const activity = await db.prepare(
    'SELECT id, actor_login, action, target, created_at FROM activity_log ORDER BY id DESC LIMIT 20'
  ).all();

  return json({ me: auth.user.id, users: users.results, invitations: invitations.results, activity: activity.results });
};

export const onRequestPost = async (ctx: Ctx) => {
  const blocked = checkSameOrigin(ctx.request);
  if (blocked) return blocked;
  const auth = await authorize(ctx, 'accounts.manage');
  if ('error' in auth) return auth.error;
  const db = ctx.env.DB;

  const body: any = await ctx.request.json().catch(() => null);
  const login = String(body?.login ?? '').trim().replace(/^@/, '');
  const role = body?.role;
  if (!GITHUB_LOGIN.test(login)) return json({ error: 'Enter a valid GitHub username.' }, 400);
  if (!['admin', 'editor', 'viewer'].includes(role)) return json({ error: 'Choose Administrator, Editor, or Viewer.' }, 400);

  if (await db.prepare('SELECT id FROM users WHERE github_login = ?').bind(login).first()) {
    return json({ error: 'That person already has an account.' }, 409);
  }
  const now = new Date().toISOString();
  if (await db.prepare(`SELECT id FROM invitations WHERE github_login = ? AND status = 'pending' AND expires_at > ?`).bind(login, now).first()) {
    return json({ error: 'There is already a pending invitation for that username. Revoke it first.' }, 409);
  }

  const token = randomToken(32);
  const expires = new Date(Date.now() + INVITE_DAYS * 86_400_000).toISOString();
  await db.prepare('INSERT INTO invitations (github_login, role, token_hash, invited_by, expires_at) VALUES (?, ?, ?, ?, ?)')
    .bind(login, role, await sha256Hex(token), auth.user.id, expires).run();
  await logActivity(ctx.env, { id: auth.user.id, login: auth.user.github_login }, 'invite.created', login, role);

  // The link is shown once. Only its hash is kept.
  const link = `${new URL(ctx.request.url).origin}/api/auth/login?invite=${token}`;
  return json({ login, role, expires_at: expires, link }, 201);
};

export const onRequest = () => json({ error: 'Method not allowed.' }, 405);