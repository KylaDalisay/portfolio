
import type { Ctx } from '../../_lib/types';
import { authorize } from '../../_lib/auth';
import { can } from '../../_lib/permissions';
import { json, checkSameOrigin, readJsonLimited } from '../../_lib/http';
import { logActivity } from '../../_lib/activity';
import {
  ApiError,
  listItems,
  writeItem,
  removeItem,
  reorderSections,
  mediaList,
  mediaUpload,
  mediaRename,
  mediaDelete,
} from '../../_lib/store';
import { configs } from '../../../src/lib/studio-collections';

function audit(ctx: Ctx, user: { id: number; github_login: string }, action: string, target: string, detail?: string) {
  ctx.waitUntil(
    logActivity(ctx.env, { id: user.id, login: user.github_login }, action, target, detail)
      .catch(() => undefined)
  );
}

export const onRequest = async (ctx: Ctx): Promise<Response> => {
  try {
    const url = new URL(ctx.request.url);
    const parts = decodeURIComponent(
      url.pathname.slice('/api/studio'.length)
    ).split('/').filter(Boolean);

    const method = ctx.request.method.toUpperCase();
    const collection = parts[0] ?? '';
    const id = parts[1] ?? '';

    if (collection === 'ping' && method === 'GET') {
      const auth = await authorize(ctx, 'content.read');
      if ('error' in auth) return auth.error;
      return json({ ok: true });
    }

    const isMedia = collection === 'media';
    const isReorder = collection === 'sections' && id === 'reorder';

    let permission:
      | 'content.read'
      | 'content.write'
      | 'content.delete'
      | 'media.write'
      | 'media.delete';

    if (method === 'GET' || method === 'HEAD') {
      permission = 'content.read';
    } else if (isMedia && method === 'DELETE') {
      permission = 'media.delete';
    } else if (isMedia) {
      permission = 'media.write';
    } else if (method === 'DELETE') {
      permission = 'content.delete';
    } else {
      permission = 'content.write';
    }

    const auth = await authorize(ctx, permission);
    if ('error' in auth) return auth.error;

    const user = auth.user;
    const canPublish = can(user.role, 'content.publish');

    if (method !== 'GET' && method !== 'HEAD') {
      const blocked = checkSameOrigin(ctx.request);
      if (blocked) return blocked;
    }

    if (isMedia) {
      if (method === 'GET') {
        return json(await mediaList(ctx.env));
      }

      if (method === 'POST' || method === 'PATCH') {
        const input = await readJsonLimited(ctx.request, 7_500_000);
        if (!input || typeof input !== 'object' || Array.isArray(input)) {
          return json({ error: 'Invalid request body.' }, 400);
        }

        if (method === 'POST') {
          const result = await mediaUpload(ctx.env, user, input);
          audit(ctx, user, 'media.uploaded', result.path, result.name);
          return json(result, 201);
        }

        const result = await mediaRename(ctx.env, user, input);
        audit(ctx, user, 'media.renamed', `${input.category}/${input.name}`, String(input.newName ?? ''));
        return json(result);
      }

      if (method === 'DELETE') {
        const category = url.searchParams.get('category') ?? '';
        const name = url.searchParams.get('name') ?? '';
        const result = await mediaDelete(ctx.env, user, category, name);
        audit(ctx, user, 'media.deleted', `${category}/${name}`);
        return json(result);
      }

      return json({ error: 'Method not allowed.' }, 405);
    }

    if (isReorder && method === 'POST') {
      const input = await readJsonLimited(ctx.request, 1_000_000);
      if (!input || typeof input !== 'object' || Array.isArray(input)) {
        return json({ error: 'Invalid request body.' }, 400);
      }

      const result = await reorderSections(ctx.env, user, input.ids);
      audit(ctx, user, 'content.reordered', 'sections');
      return json(result);
    }

    if (!Object.hasOwn(configs, collection)) {
      return json({ error: 'Collection not found.' }, 404);
    }

    const cfg = configs[collection as keyof typeof configs];

    if (method === 'GET' && parts.length === 1) {
      return json(await listItems(ctx.env, cfg));
    }

    if (method === 'POST' && parts.length === 1) {
      if (cfg.kind !== 'dir') {
        return json({ error: 'This collection cannot create entries.' }, 405);
      }

      const input = await readJsonLimited(ctx.request, 1_000_000);
      if (!input || typeof input !== 'object' || Array.isArray(input)) {
        return json({ error: 'Invalid request body.' }, 400);
      }

      const result = await writeItem(
        ctx.env, user, collection, cfg, null, input, true, canPublish
      );
      audit(ctx, user, 'content.created', `${collection}/${result.id}`);
      return json(result, 201);
    }

    if (method === 'PUT' && parts.length === 1) {
      if (cfg.kind !== 'single') {
        return json({ error: 'An entry ID is required.' }, 400);
      }

      const input = await readJsonLimited(ctx.request, 1_000_000);
      if (!input || typeof input !== 'object' || Array.isArray(input)) {
        return json({ error: 'Invalid request body.' }, 400);
      }

      const result = await writeItem(
        ctx.env, user, collection, cfg, null, input, false, canPublish
      );
      audit(ctx, user, 'content.updated', `${collection}/profile`);
      return json(result);
    }

    if (method === 'PUT' && parts.length === 2 && id !== 'reorder') {
      if (cfg.kind !== 'dir') {
        return json({ error: 'Invalid collection operation.' }, 400);
      }

      const input = await readJsonLimited(ctx.request, 1_000_000);
      if (!input || typeof input !== 'object' || Array.isArray(input)) {
        return json({ error: 'Invalid request body.' }, 400);
      }

      const result = await writeItem(
        ctx.env, user, collection, cfg, id, input, false, canPublish
      );
      audit(ctx, user, 'content.updated', `${collection}/${id}`);
      return json(result);
    }

    if (method === 'DELETE' && parts.length === 2) {
      const result = await removeItem(
        ctx.env, user, collection, cfg, id, canPublish
      );
      audit(ctx, user, 'content.deleted', `${collection}/${id}`);
      return json(result);
    }

    return json({ error: 'Method not allowed.' }, 405);
  } catch (error) {
    if (error instanceof ApiError) {
      return json(
        { error: error.message, errors: error.errors },
        error.status
      );
    }

    return json({
      error: error instanceof Error ? error.message : 'An unexpected error occurred.'
    }, 500);
  }
};
