import type { Ctx } from '../../_lib/types';
import { randomToken } from '../../_lib/crypto';
import { redirect, setCookie } from '../../_lib/http';

export const onRequestGet = async (ctx: Ctx) => {
  const url = new URL(ctx.request.url);
  const secure = url.protocol === 'https:';
  if (!ctx.env.GITHUB_CLIENT_ID || !ctx.env.GITHUB_CLIENT_SECRET) return redirect('/studio/login?error=not_configured');

  const state = randomToken(24);
  const cookies: [string, string][] = [setCookie('oauth_state', state, { maxAge: 600, secure })];

  const invite = url.searchParams.get('invite') ?? '';
  if (/^[A-Za-z0-9_-]{20,100}$/.test(invite)) cookies.push(setCookie('invite_token', invite, { maxAge: 600, secure }));

  const github = new URL('https://github.com/login/oauth/authorize');
  github.searchParams.set('client_id', ctx.env.GITHUB_CLIENT_ID);
  github.searchParams.set('redirect_uri', `${url.origin}/api/auth/callback`);
  github.searchParams.set('state', state);
  github.searchParams.set('allow_signup', 'false');
  return redirect(github.toString(), cookies);
};

export const onRequest = () => new Response('Method not allowed', { status: 405 });