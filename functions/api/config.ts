import type { Ctx } from '../_lib/types';
import { authorize } from '../_lib/auth';
import { json } from '../_lib/http';

// Only a Pages CMS address is ever returned.
const PAGES_CMS = /^https:\/\/app\.pagescms\.org\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+(\/[A-Za-z0-9._\/-]*)?$/;

export const onRequestGet = async (ctx: Ctx) => {
  const auth = await authorize(ctx, 'content.publish');
  if ('error' in auth) return auth.error;
  const url = ctx.env.PAGES_CMS_URL ?? '';
  return json({ pagesCmsUrl: PAGES_CMS.test(url) ? url : null });
};

export const onRequest = () => json({ error: 'Method not allowed.' }, 405);