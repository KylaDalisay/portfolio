import type { Env } from './types';
import { sha256Hex } from './crypto';

/** A salted hash of the connection, so we never store an IP address. */
export async function clientKey(env: Env, request: Request, scope: string): Promise<string> {
  const ip = request.headers.get('CF-Connecting-IP') ?? 'local';
  const hash = await sha256Hex(`${env.RATE_LIMIT_SALT ?? 'portfolio'}|${ip}`);
  return `${scope}:${hash.slice(0, 32)}`;
}

/** Counts this attempt. Returns true when the caller is over the limit. */
export async function overLimit(env: Env, bucket: string, limit: number, windowSeconds: number): Promise<boolean> {
  const now = Math.floor(Date.now() / 1000);
  const start = now - (now % windowSeconds);
  const row = await env.DB.prepare(
    `INSERT INTO rate_limits (bucket, window_start, count) VALUES (?, ?, 1)
     ON CONFLICT (bucket, window_start) DO UPDATE SET count = count + 1 RETURNING count`
  ).bind(bucket, start).first<{ count: number }>();
  return (row?.count ?? 1) > limit;
}

/** Deletes counters older than a day. */
export function pruneRateLimits(env: Env) {
  return env.DB.prepare('DELETE FROM rate_limits WHERE window_start < ?')
    .bind(Math.floor(Date.now() / 1000) - 86_400).run();
}