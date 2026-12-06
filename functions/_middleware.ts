import type { Ctx } from './_lib/types';
import { getUser } from './_lib/auth';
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
    // Only Administrators and the Owner may set an entry to "published".
    if ((method === 'POST' || method === 'PUT') && !path.startsWith('/__studio/api/media')) {
      const body = await ctx.request.clone().json().catch(() => null);
      if (body?.data?.status === 'published' && !can(user.role, 'content.publish')) {
        return json({ error: 'Only an Administrator or the Owner can publish. Set the status to “Ready for review” instead.' }, 403);
      }
    }
    return ctx.next();
  }

  if (!user) return redirect('/studio/login');
  if (!can(user.role, pagePermission(path))) return forbiddenPage();
  return noStore(await ctx.next());
};