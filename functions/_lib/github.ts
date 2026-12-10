import type { Env } from './types';
import { b64url } from './crypto';

export class GitHubError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const API = 'https://api.github.com';
let cached: { token: string; expires: number } | null = null;

export const githubConfigured = (env: Env) =>
  Boolean(env.GITHUB_APP_ID && env.GITHUB_APP_INSTALLATION_ID && env.GITHUB_APP_PRIVATE_KEY_B64 && env.GITHUB_REPO);

export function repoOf(env: Env) {
  const [owner, name] = (env.GITHUB_REPO ?? '').split('/');
  if (!/^[\w.-]+$/.test(owner ?? '') || !/^[\w.-]+$/.test(name ?? '')) {
    throw new GitHubError(500, 'GITHUB_REPO must look like owner/repo.');
  }
  return { owner, name };
}
export const branchOf = (env: Env) => env.GITHUB_BRANCH || 'main';

function pemToDer(pem: string): ArrayBuffer {
  const body = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const bin = atob(body);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

// Proves to GitHub that we are the app. The private key never leaves the server.
async function appJwt(env: Env): Promise<string> {
  const pem = atob(env.GITHUB_APP_PRIVATE_KEY_B64 ?? '');
  if (!pem.includes('BEGIN PRIVATE KEY')) {
    throw new GitHubError(500, 'The GitHub App private key must be converted to PKCS#8 format (see the setup steps).');
  }
  const key = await crypto.subtle.importKey('pkcs8', pemToDer(pem), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const enc = new TextEncoder();
  const now = Math.floor(Date.now() / 1000);
  const part = (o: object) => b64url(enc.encode(JSON.stringify(o)));
  const unsigned = `${part({ alg: 'RS256', typ: 'JWT' })}.${part({ iat: now - 60, exp: now + 540, iss: env.GITHUB_APP_ID })}`;
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(unsigned));
  return `${unsigned}.${b64url(new Uint8Array(signature))}`;
}

async function installationToken(env: Env): Promise<string> {
  if (cached && cached.expires > Date.now() + 60_000) return cached.token;
  const res = await fetch(`${API}/app/installations/${env.GITHUB_APP_INSTALLATION_ID}/access_tokens`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${await appJwt(env)}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'portfolio-studio',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });
  if (!res.ok) {
    throw new GitHubError(502, `GitHub rejected the app credentials (${res.status}). Check the App ID, installation ID, and private key.`);
  }
  const body: any = await res.json();
  cached = { token: body.token, expires: Date.parse(body.expires_at) };
  return body.token;
}

async function authHeaders(env: Env) {
  return {
    Authorization: `Bearer ${await installationToken(env)}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'User-Agent': 'portfolio-studio',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

export async function gh(env: Env, path: string, init: { method?: string; body?: unknown } = {}): Promise<any> {
  const method = init.method ?? 'GET';
  const res = await fetch(`${API}${path}`, {
    method,
    headers: await authHeaders(env),
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  if (res.status === 404 && method === 'GET') return null;
  if (!res.ok) {
    const detail: any = await res.json().catch(() => null);
    throw new GitHubError(res.status, detail?.message ? `GitHub said: ${detail.message}` : `GitHub request failed (${res.status}).`);
  }
  return res.status === 204 ? {} : res.json();
}

export async function graphql(env: Env, query: string, variables: Record<string, string>) {
  const res = await fetch(`${API}/graphql`, {
    method: 'POST',
    headers: await authHeaders(env),
    body: JSON.stringify({ query, variables }),
  });
  const body: any = await res.json().catch(() => null);
  if (!res.ok || body?.errors) throw new GitHubError(502, body?.errors?.[0]?.message ?? 'GitHub query failed.');
  return body.data;
}

/** Every file in one folder, with its text, in a single request. */
export async function listDir(env: Env, dir: string): Promise<{ name: string; text: string | null; oid: string }[]> {
  const { owner, name } = repoOf(env);
  const data = await graphql(
    env,
    `query($owner:String!,$name:String!,$expr:String!){repository(owner:$owner,name:$name){object(expression:$expr){... on Tree{entries{name type object{... on Blob{oid text}}}}}}}`,
    { owner, name, expr: `${branchOf(env)}:${dir}` }
  );
  const entries = data?.repository?.object?.entries ?? [];
  return entries
    .filter((e: any) => e.type === 'blob')
    .map((e: any) => ({ name: e.name, text: e.object?.text ?? null, oid: e.object?.oid }));
}

export async function readFileAt(env: Env, path: string, ref: string): Promise<{ text: string; sha: string } | null> {
  const { owner, name } = repoOf(env);
  const encoded = path.split('/').map(encodeURIComponent).join('/');
  const file = await gh(env, `/repos/${owner}/${name}/contents/${encoded}?ref=${encodeURIComponent(ref)}`);
  if (!file || typeof file.content !== 'string') return null;
  const bytes = Uint8Array.from(atob(file.content.replace(/\s/g, '')), (c) => c.charCodeAt(0));
  return { text: new TextDecoder().decode(bytes), sha: file.sha };
}

export async function tip(env: Env): Promise<{ sha: string; tree: string }> {
  const { owner, name } = repoOf(env);
  const ref = await gh(env, `/repos/${owner}/${name}/git/ref/heads/${branchOf(env)}`);
  if (!ref) throw new GitHubError(500, `The branch "${branchOf(env)}" was not found in ${owner}/${name}.`);
  const commit = await gh(env, `/repos/${owner}/${name}/git/commits/${ref.object.sha}`);
  return { sha: ref.object.sha, tree: commit.tree.sha };
}

export interface FileChange {
  path: string;
  text?: string;
  base64?: string;
  blobSha?: string;
  remove?: boolean;
}

/** One commit for any number of files. If the branch moved meanwhile, it refuses instead of overwriting. */
export async function commitFiles(
  env: Env,
  base: { sha: string; tree: string },
  changes: FileChange[],
  message: string,
  author: { name: string; email: string }
) {
  const { owner, name } = repoOf(env);
  const entries: any[] = [];
  for (const c of changes) {
    if (c.remove) entries.push({ path: c.path, mode: '100644', type: 'blob', sha: null });
    else if (c.blobSha) entries.push({ path: c.path, mode: '100644', type: 'blob', sha: c.blobSha });
    else if (c.base64 !== undefined) {
      const blob = await gh(env, `/repos/${owner}/${name}/git/blobs`, { method: 'POST', body: { content: c.base64, encoding: 'base64' } });
      entries.push({ path: c.path, mode: '100644', type: 'blob', sha: blob.sha });
    } else entries.push({ path: c.path, mode: '100644', type: 'blob', content: c.text ?? '' });
  }
  const tree = await gh(env, `/repos/${owner}/${name}/git/trees`, { method: 'POST', body: { base_tree: base.tree, tree: entries } });
  const commit = await gh(env, `/repos/${owner}/${name}/git/commits`, {
    method: 'POST',
    body: { message, tree: tree.sha, parents: [base.sha], author: { ...author, date: new Date().toISOString() } },
  });
  try {
    await gh(env, `/repos/${owner}/${name}/git/refs/heads/${branchOf(env)}`, { method: 'PATCH', body: { sha: commit.sha, force: false } });
  } catch (e) {
    if (e instanceof GitHubError && (e.status === 422 || e.status === 409)) {
      throw new GitHubError(409, 'The repository changed while you were saving. Reload and try again.');
    }
    throw e;
  }
  return { sha: commit.sha as string, url: `https://github.com/${owner}/${name}/commit/${commit.sha}` };
}