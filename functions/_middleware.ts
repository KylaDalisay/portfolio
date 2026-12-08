import type { Ctx, User } from './_lib/types';
import { getUser } from './_lib/auth';
import { logActivity } from './_lib/activity';
import { can, type Permission } from './_lib/permissions';
import { checkSameOrigin, json, normalizePath, redirect } from './_lib/http';

function pagePermission(path: string): Permission {
  if (path.startsWith('/studio/admins')) return 'accounts.manage';
  if (path.startsWith('/studio/settings')) return 'security.manage';
  if (path.startsWith('/studio/inbox')) return 'messages.read';
  if (path.startsWith('/studio/analytics')) return 'analytics.read';
  if (path.startsWith('/studio/activity')) return 'activity.read';
  if (path.startsWith('/studio/publishing')) return 'content.publish';
  return 'content.read';
}

function apiPermission(method: string, path: string): Permission {
  const media = path.startsWith('/__studio/api/media');
  if (method === 'GET' || method === 'HEAD') return 'content.read';
  if (method === 'DELETE') return media ? 'media.delete' : 'content.delete';
  return media ? 'media.write' : 'content.write';
}

const noStore = (res: Response) => {
  const out = new Response(res.body, res);
  out.headers.set('Cache-Control', 'private, no-store');
  return out;
};

const forbiddenPage = () =>
  new Response(
    '<!doctype html><meta charset="utf-8"><title>No access</title><body style="font-family:system-ui;max-width:32rem;margin:4rem auto;padding:0 1rem"><h1>No access</h1><p>Your role does not include this page.</p><p><a href="/studio">Back to the dashboard</a></p>',
    { status: 403, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
  );

const COLLECTIONS = ['projects', 'experience', 'certificates', 'skills', 'profile', 'sections'];
// Values that come from a request are trimmed to safe characters before they reach the log.
const safe = (s: unknown) => String(s ?? '').replace(/[^A-Za-z0-9._/ -]/g, '').slice(0, 120);

/** Writes an Activity History entry for a change that just succeeded. */
async function recordActivity(ctx: Ctx, user: User, method: string, path: string, url: URL, payload: any, res: Response) {
  try {
    const actor = { id: user.id, login: user.github_login };
    const parts = path.replace('/__studio/api/', '').split('/').filter(Boolean);
    const area = parts[0];

    if (area === 'media') {
      if (method === 'POST') {
        const d: any = await res.clone().json().catch(() => null);
        if (d?.name) await logActivity(ctx.env, actor, 'media.uploaded', `${safe(d.category)}/${safe(d.name)}`);
      } else if (method === 'PATCH') {
        await logActivity(ctx.env, actor, 'media.renamed', `${safe(payload?.category)}/${safe(payload?.name)}`, `to ${safe(payload?.newName)}`);
      } else if (method === 'DELETE') {
        await logActivity(ctx.env, actor, 'media.deleted', `${safe(url.searchParams.get('category'))}/${safe(url.searchParams.get('name'))}`);
      }
      return;
    }
    if (area === 'sections' && parts[1] === 'reorder') {
      await logActivity(ctx.env, actor, 'sections.reordered');
      return;
    }
    if (!COLLECTIONS.includes(area)) return;

    const created: any = method === 'POST' ? await res.clone().json().catch(() => null) : null;
    const id = safe(method === 'POST' ? created?.id : (parts[1] ?? 'profile'));
    const target = `${area}/${id}`;
    const next = payload?.data?.status;

    if (method === 'DELETE') {
      await logActivity(ctx.env, actor, `${area}.deleted`, target);
    } else if (method === 'POST') {
      await logActivity(ctx.env, actor, `${area}.created`, target);
      if (next === 'published') await logActivity(ctx.env, actor, `${area}.published`, target);
    } else if (method === 'PUT') {
      const info: any = await res.clone().json().catch(() => null);
      const prev = info?.previousStatus;
      if (prev !== undefined && next !== prev && (next === 'published' || prev === 'published')) {
        await logActivity(ctx.env, actor, next === 'published' ? `${area}.published` : `${area}.unpublished`, target, `status: ${safe(prev)} to ${safe(next)}`);
      } else {
        await logActivity(ctx.env, actor, `${area}.updated`, target);
      }
    }
  } catch {
    console.error('Could not write an activity entry');
  }
}

export const onRequest = async (ctx: Ctx) => {
  const path = normalizePath(new URL(ctx.request.url).pathname);
  if (path === null) return new Response('Bad request', { status: 400 });

  const inStudio = path === '/studio' || path.startsWith('/studio/');
  const inLocalApi = path.startsWith('/__studio/');
  if (!inStudio && !inLocalApi) return ctx.next();
  if (path === '/studio/login') return ctx.next(); // the only public Studio page

  const user = await getUser(ctx);

  if (inLocalApi) {
    if (!user) return json({ error: 'Not signed in.' }, 401);
    const method = ctx.request.method;
    if (!can(user.role, apiPermission(method, path))) {
      return json({ error: 'Your role does not allow this action.' }, 403);
    }
    const blocked = checkSameOrigin(ctx.request);
    if (blocked) return blocked;

    const isMedia = path.startsWith('/__studio/api/media');
    let payload: any = null;
    if (['POST', 'PUT', 'PATCH'].includes(method) && !(isMedia && method === 'POST')) {
      payload = await ctx.request.clone().json().catch(() => null);
    }
    const mayPublish = can(user.role, 'content.publish');
    if (!isMedia && payload?.data?.status === 'published' && !mayPublish) {
      return json({ error: 'Only an Administrator or the Owner can publish. Save it as a draft or “Ready for review” instead.' }, 403);
    }

    // Tell the saving service whether this person may publish. This header is set here, never by the browser.
    const headers = new Headers(ctx.request.headers);
    headers.set('X-Studio-Can-Publish', mayPublish ? '1' : '0');
    const res = await ctx.next(new Request(ctx.request, { headers }));

    if (method !== 'GET' && method !== 'HEAD' && res.ok) {
      ctx.waitUntil(recordActivity(ctx, user, method, path, new URL(ctx.request.url), payload, res));
    }
    return res;
  }

  if (!user) return redirect('/studio/login');
  if (!can(user.role, pagePermission(path))) return forbiddenPage();
  return noStore(await ctx.next());
};