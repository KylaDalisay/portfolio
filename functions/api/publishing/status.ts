import type { Ctx } from '../../_lib/types';
import { authorize } from '../../_lib/auth';
import { json } from '../../_lib/http';
import { branchOf, gh, githubConfigured, repoOf } from '../../_lib/github';

const SKIP = /\[(skip ci|ci skip|no ci|skip-ci|ci-skip)\]/i;

// Cloudflare reports build results on the commit. This only helps detect failures early.
async function cloudflareState(ctx: Ctx, sha: string): Promise<{ state: 'building' | 'success' | 'failure'; url: string | null } | null> {
  const { owner, name } = repoOf(ctx.env);
  try {
    const checks = await gh(ctx.env, `/repos/${owner}/${name}/commits/${sha}/check-runs`);
    const run = checks?.check_runs?.find((r: any) => /cloudflare/i.test(r.name) || /cloudflare/i.test(r.app?.slug ?? ''));
    if (run) {
      if (run.status !== 'completed') return { state: 'building', url: run.details_url ?? null };
      return { state: run.conclusion === 'success' ? 'success' : 'failure', url: run.details_url ?? null };
    }
    const status = await gh(ctx.env, `/repos/${owner}/${name}/commits/${sha}/status`);
    const s = status?.statuses?.find((x: any) => /cloudflare/i.test(x.context));
    if (s) return { state: s.state === 'success' ? 'success' : s.state === 'pending' ? 'building' : 'failure', url: s.target_url ?? null };
  } catch {
    // Missing permission or no data: fall back to the live-site check alone.
  }
  return null;
}

export const onRequestGet = async (ctx: Ctx) => {
  const auth = await authorize(ctx, 'content.publish');
  if ('error' in auth) return auth.error;
  if (!githubConfigured(ctx.env)) return json({ error: 'Publishing runs on the deployed Studio. Locally, publish with git push.' }, 501);

  const { owner, name } = repoOf(ctx.env);
  const raw: any[] = (await gh(ctx.env, `/repos/${owner}/${name}/commits?sha=${encodeURIComponent(branchOf(ctx.env))}&per_page=30`)) ?? [];
  const commits = raw.map((c) => ({
    sha: c.sha as string,
    message: String(c.commit?.message ?? '').split('\n')[0],
    author: (c.commit?.author?.name ?? null) as string | null,
    date: (c.commit?.author?.date ?? null) as string | null,
    url: c.html_url as string,
    skipped: SKIP.test(c.commit?.message ?? ''),
  }));
  if (!commits.length) return json({ error: 'No commits found.' }, 404);

  const latest = commits[0];
  const deployable = commits.find((c) => !c.skipped) ?? latest; // the newest commit that triggers a build

  // The proof: what commit is the live site actually serving?
  let live: string | null = null;
  try {
    const res = await fetch(new URL(`/version.json?t=${Date.now()}`, ctx.request.url), { headers: { 'Cache-Control': 'no-cache' } });
    if (res.ok) live = ((await res.json()) as any)?.commit ?? null;
  } catch {}

  let state: 'up_to_date' | 'deploying' | 'waiting' | 'finishing' | 'failed' | 'unknown';
  let url: string | null = null;
  if (live && live === deployable.sha) {
    state = 'up_to_date';
  } else {
    const cf = await cloudflareState(ctx, deployable.sha);
    url = cf?.url ?? null;
    if (cf?.state === 'building') state = 'deploying';
    else if (cf?.state === 'failure') state = 'failed';
    else if (cf?.state === 'success') state = 'finishing';
    else state = Date.now() - Date.parse(deployable.date ?? '') < 180_000 ? 'waiting' : 'unknown';
  }
  return json({ state, live, latest, deployable, url, commits: commits.slice(0, 8) });
};

export const onRequest = () => json({ error: 'Method not allowed.' }, 405);