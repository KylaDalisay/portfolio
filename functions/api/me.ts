import type { Ctx } from '../_lib/types';
import { getUser } from '../_lib/auth';
import { MATRIX } from '../_lib/permissions';
import { json } from '../_lib/http';

export const onRequestGet = async (ctx: Ctx) => {
  const user = await getUser(ctx);
  if (!user) return json({ error: 'Not signed in.' }, 401);
  return json({
    id: user.id,
    login: user.github_login,
    name: user.display_name,
    avatar: user.avatar_url,
    role: user.role,
    permissions: MATRIX[user.role],
  });
};

export const onRequest = () => new Response('Method not allowed', { status: 405 });