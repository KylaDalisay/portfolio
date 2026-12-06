import type { Env } from './types';

export async function logActivity(
  env: Env,
  actor: { id: number | null; login: string | null },
  action: string,
  target?: string,
  detail?: string
) {
  // Never put tokens, secrets, or message contents here.
  await env.DB.prepare(
    'INSERT INTO activity_log (user_id, actor_login, action, target, detail) VALUES (?, ?, ?, ?, ?)'
  ).bind(actor.id, actor.login, action, target ?? null, detail ?? null).run();
}