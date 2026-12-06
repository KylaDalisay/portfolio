import type { Ctx, Role, User } from '../../_lib/types';
import { clearCookie, readCookies, redirect, setCookie } from '../../_lib/http';
import { createSession, SESSION_SECONDS } from '../../_lib/auth';
import { safeEqual, sha256Hex } from '../../_lib/crypto';
import { logActivity } from '../../_lib/activity';

export const onRequestGet = async (ctx: Ctx) => {
  const url = new URL(ctx.request.url);
  const secure = url.protocol === 'https:';
  const jar = readCookies(ctx.request);
  const cleanup: [string, string][] = [clearCookie('oauth_state', secure), clearCookie('invite_token', secure)];
  const fail = (code: string) => redirect(`/studio/login?error=${code}`, cleanup);
  const db = ctx.env.DB;

  // 1. The "state" proves this sign-in was started by us, in this browser.
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  if (!code || !state || !jar.oauth_state || !safeEqual(state, jar.oauth_state)) return fail('state');

  // 2. Trade the code for a short-lived GitHub token, use it once to learn who this is, then discard it.
  let gh: any;
  try {
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': 'portfolio-studio' },
      body: JSON.stringify({
        client_id: ctx.env.GITHUB_CLIENT_ID,
        client_secret: ctx.env.GITHUB_CLIENT_SECRET,
        code,
        redirect_uri: `${url.origin}/api/auth/callback`,
      }),
    });
    const accessToken = ((await tokenRes.json()) as any)?.access_token;
    if (!accessToken) return fail('github');
    const userRes = await fetch('https://api.github.com/user', {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/vnd.github+json', 'User-Agent': 'portfolio-studio' },
    });
    if (!userRes.ok) return fail('github');
    gh = await userRes.json();
  } catch {
    return fail('github');
  }
  if (typeof gh?.id !== 'number' || typeof gh?.login !== 'string') return fail('github');

  const now = new Date().toISOString();
  const name = typeof gh.name === 'string' ? gh.name.slice(0, 100) : null;
  const avatar =
    typeof gh.avatar_url === 'string' && gh.avatar_url.startsWith('https://avatars.githubusercontent.com/') ? gh.avatar_url : null;

  // 3. Is this someone we already know?
  let user = await db.prepare('SELECT * FROM users WHERE github_id = ?').bind(gh.id).first<User>();

  if (user) {
    if (user.status !== 'active') return fail('suspended');
    try {
      await db.prepare('UPDATE users SET github_login = ?, display_name = ?, avatar_url = ?, last_login_at = ?, last_active_at = ? WHERE id = ?')
        .bind(gh.login, name, avatar, now, now, user.id).run();
    } catch {
      // The new username is taken by another row; keep the old one.
      await db.prepare('UPDATE users SET display_name = ?, avatar_url = ?, last_login_at = ?, last_active_at = ? WHERE id = ?')
        .bind(name, avatar, now, now, user.id).run();
    }
  } else {
    // 4. A new person: they are either the Owner's first sign-in, or they hold a valid invitation.
    let role: Role;
    let inviteId: number | null = null;
    const count = await db.prepare('SELECT COUNT(*) AS n FROM users').first<{ n: number }>();

    if ((count?.n ?? 0) === 0) {
      const owner = (ctx.env.OWNER_GITHUB_LOGIN ?? '').trim().toLowerCase();
      if (!owner || gh.login.toLowerCase() !== owner) return fail('not_invited');
      role = 'owner';
    } else if (jar.invite_token) {
      const invite = await db.prepare(
        `SELECT id, github_login, role FROM invitations WHERE token_hash = ? AND status = 'pending' AND expires_at > ?`
      ).bind(await sha256Hex(jar.invite_token), now).first<{ id: number; github_login: string; role: Role }>();
      if (!invite) return fail('invite');
      if (invite.github_login.toLowerCase() !== gh.login.toLowerCase()) return fail('invite_mismatch');
      role = invite.role;
      inviteId = invite.id;
    } else {
      return fail('not_invited');
    }

    try {
      await db.prepare(
        'INSERT INTO users (github_id, github_login, display_name, avatar_url, role, last_login_at, last_active_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).bind(gh.id, gh.login, name, avatar, role, now, now).run();
    } catch {
      return fail('conflict');
    }
    user = await db.prepare('SELECT * FROM users WHERE github_id = ?').bind(gh.id).first<User>();
    if (!user) return fail('server');
    if (inviteId !== null) {
      await db.prepare(`UPDATE invitations SET status = 'accepted', accepted_at = ? WHERE id = ?`).bind(now, inviteId).run();
    }
    await logActivity(ctx.env, { id: user.id, login: user.github_login }, role === 'owner' ? 'owner.created' : 'invite.accepted', user.github_login, role);
  }

  // 5. Start a session.
  const token = await createSession(ctx.env, user.id);
  ctx.waitUntil(db.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now).run());
  await logActivity(ctx.env, { id: user.id, login: user.github_login }, 'login');
  return redirect('/studio', [setCookie('studio_session', token, { maxAge: SESSION_SECONDS, secure }), ...cleanup]);
};

export const onRequest = () => new Response('Method not allowed', { status: 405 });