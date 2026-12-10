import YAML from 'yaml';
import type { Env, User } from './types';
import { configs, MEDIA_CATEGORIES, type CollectionConfig } from '../../src/lib/studio-collections';
import { branchOf, commitFiles, gh, graphql, listDir, readFileAt, repoOf, tip } from './github';

type Json = Record<string, any>;
export interface Item { id: string; data: Json; body?: string; valid?: boolean; etag?: string }

export class ApiError extends Error {
  status: number;
  errors?: unknown;
  constructor(status: number, message: string, errors?: unknown) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SAFE_FILE = /^[a-z0-9][a-z0-9._-]{0,100}$/;
const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;
const MAX_UPLOAD = 5 * 1024 * 1024;

const slugify = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

function uniqueId(base: string, taken: Set<string>) {
  if (!base) throw new ApiError(422, 'A title is needed to create the file name.');
  if (!taken.has(base)) return base;
  for (let i = 2; ; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
}

function stripEmpty(v: any): any {
  if (Array.isArray(v)) return v.map(stripEmpty);
  if (v && typeof v === 'object') {
    return Object.fromEntries(
      Object.entries(v).filter(([, x]) => x !== '' && x !== null && x !== undefined).map(([k, x]) => [k, stripEmpty(x)])
    );
  }
  return v;
}

const authorOf = (u: User) => ({
  name: u.display_name || u.github_login,
  email: `${u.github_id ? `${u.github_id}+` : ''}${u.github_login}@users.noreply.github.com`,
});
// Changes that don't affect the live site skip the build.
const messageOf = (text: string, live: boolean) => `Studio: ${text}${live ? '' : ' [skip ci]'}`;
const stale = () =>
  new ApiError(409, 'This entry was changed after you opened it (for example by Pages CMS or another person). Cancel, open it again to see the latest version, then repeat your edit.');

function parse(cfg: CollectionConfig, id: string, text: string, oid: string): Item {
  try {
    if (cfg.ext === 'md') {
      const m = FRONTMATTER.exec(text);
      return { id, data: (m ? YAML.parse(m[1]) : {}) ?? {}, body: (m ? m[2] : text).trim(), etag: oid };
    }
    return { id, data: JSON.parse(text), etag: oid };
  } catch {
    return { id, data: {}, valid: false, etag: oid };
  }
}

function serialize(cfg: CollectionConfig, data: Json, body: string) {
  return cfg.ext === 'md'
    ? `---\n${YAML.stringify(data, { lineWidth: 0 }).trimEnd()}\n---\n\n${body}\n`
    : JSON.stringify(data, null, 2) + '\n';
}

// The same fingerprint GitHub gives a file, so the version tag stays valid after a save.
async function gitBlobSha(text: string) {
  const body = new TextEncoder().encode(text);
  const header = new TextEncoder().encode(`blob ${body.length}\0`);
  const all = new Uint8Array(header.length + body.length);
  all.set(header);
  all.set(body, header.length);
  const digest = await crypto.subtle.digest('SHA-1', all);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const checked = (cfg: CollectionConfig, items: Item[]) =>
  items.map((i) => ({ ...i, valid: i.valid === false ? false : cfg.schema.safeParse(i.data).success }));

export async function listItems(env: Env, cfg: CollectionConfig): Promise<Item[]> {
  if (cfg.kind === 'single') {
    const file = await readFileAt(env, `src/content/${cfg.file}`, branchOf(env));
    return file ? checked(cfg, [parse(cfg, 'profile', file.text, file.sha)]) : [];
  }
  if (cfg.kind !== 'dir') throw new ApiError(500, 'Unsupported collection type.');
  const files = await listDir(env, `src/content/${cfg.dir}`);
  return checked(
    cfg,
    files
      .filter((f) => f.name.endsWith(`.${cfg.ext}`) && f.text !== null)
      .map((f) => parse(cfg, f.name.slice(0, -(cfg.ext!.length + 1)), f.text!, f.oid))
  );
}

export async function writeItem(
  env: Env, user: User, name: string, cfg: CollectionConfig,
  id: string | null, input: Json, create: boolean, canPublish: boolean
) {
  const parsed = cfg.schema.safeParse(stripEmpty(input.data ?? {}));
  if (!parsed.success) {
    throw new ApiError(422, 'Please fix the highlighted fields.',
      parsed.error.issues.map((i: any) => ({ path: i.path.join('.'), message: i.message })));
  }
  const data = parsed.data as Json;
  const body = typeof input.body === 'string' ? input.body.trim() : '';
  const base = await tip(env);

  let filePath: string;
  let previousStatus: string | undefined;
  if (cfg.kind === 'single') {
    filePath = `src/content/${cfg.file}`;
    const current = await readFileAt(env, filePath, base.sha);
    if (current && typeof input.etag === 'string' && current.sha !== input.etag) throw stale();
  } else if (cfg.kind === 'dir') {
    const dir = `src/content/${cfg.dir}`;
    if (create) {
      const taken = new Set((await listDir(env, dir)).map((f) => f.name.replace(/\.[^.]+$/, '')));
      id = uniqueId(slugify(String(data[cfg.titleKey])), taken);
    } else if (!id || !ID_RE.test(id)) {
      throw new ApiError(400, 'Invalid id.');
    }
    filePath = `${dir}/${id}.${cfg.ext}`;
    if (!create) {
      const current = await readFileAt(env, filePath, base.sha);
      if (!current) throw new ApiError(404, 'Not found.');
      if (typeof input.etag === 'string' && current.sha !== input.etag) throw stale();
      previousStatus = parse(cfg, id!, current.text, current.sha).data.status;
    }
  } else {
    throw new ApiError(500, 'Unsupported collection type.');
  }

  if (!canPublish && cfg.hasStatus && (data.status === 'published' || previousStatus === 'published')) {
    throw new ApiError(403, 'Only an Administrator or the Owner can publish, unpublish, or edit published entries. Work on a draft instead, or ask an Administrator.');
  }

  const text = serialize(cfg, data, body);
  const affectsLive = cfg.hasStatus ? data.status === 'published' || previousStatus === 'published' : true;
  const commit = await commitFiles(
    env, base, [{ path: filePath, text }],
    messageOf(`${create ? 'create' : 'update'} ${name}/${id ?? 'profile'}`, affectsLive),
    authorOf(user)
  );
  return { id: id ?? 'profile', data, body, previousStatus, etag: await gitBlobSha(text), commit, affectsLive };
}

export async function removeItem(env: Env, user: User, name: string, cfg: CollectionConfig, id: string, canPublish: boolean) {
  if (cfg.kind !== 'dir' || !ID_RE.test(id)) throw new ApiError(400, 'Invalid request.');
  const base = await tip(env);
  const filePath = `src/content/${cfg.dir}/${id}.${cfg.ext}`;
  const current = await readFileAt(env, filePath, base.sha);
  if (!current) throw new ApiError(404, 'Not found.');
  const previous = parse(cfg, id, current.text, current.sha).data.status;
  if (!canPublish && previous === 'published') throw new ApiError(403, 'Only an Administrator or the Owner can delete published entries.');
  const affectsLive = cfg.hasStatus ? previous === 'published' : true;
  const commit = await commitFiles(env, base, [{ path: filePath, remove: true }], messageOf(`delete ${name}/${id}`, affectsLive), authorOf(user));
  return { ok: true, commit, affectsLive };
}

export async function reorderSections(env: Env, user: User, ids: unknown) {
  if (!Array.isArray(ids) || ids.length > 200 || ids.some((i) => typeof i !== 'string' || !ID_RE.test(i))) {
    throw new ApiError(400, 'Invalid list of sections.');
  }
  const cfg = configs.sections;
  const files = await listDir(env, 'src/content/sections');
  const byId = new Map(files.map((f) => [f.name.replace(/\.json$/, ''), f]));
  const base = await tip(env);
  const changes = [];
  let affectsLive = false;
  for (let n = 0; n < ids.length; n++) {
    const file = byId.get(ids[n] as string);
    if (!file || file.text === null) throw new ApiError(404, `Section not found: ${ids[n]}`);
    const data = JSON.parse(file.text);
    if (data.order === (n + 1) * 10) continue;
    data.order = (n + 1) * 10;
    if (data.status === 'published' && data.visible !== false) affectsLive = true;
    changes.push({ path: `src/content/sections/${ids[n]}.json`, text: serialize(cfg, data, '') });
  }
  if (!changes.length) return { ok: true, affectsLive: false };
  const commit = await commitFiles(env, base, changes, messageOf('reorder sections', affectsLive), authorOf(user));
  return { ok: true, commit, affectsLive };
}

// ---------- media ----------
const startsWith = (b: Uint8Array, sig: number[], offset = 0) => sig.every((v, i) => b[offset + i] === v);
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
const SIGNATURES: Record<string, (b: Uint8Array) => boolean> = {
  png: (b) => startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  jpg: (b) => startsWith(b, [0xff, 0xd8, 0xff]),
  jpeg: (b) => startsWith(b, [0xff, 0xd8, 0xff]),
  gif: (b) => startsWith(b, ascii('GIF8')),
  webp: (b) => startsWith(b, ascii('RIFF')) && startsWith(b, ascii('WEBP'), 8),
  pdf: (b) => startsWith(b, ascii('%PDF-')),
};
const extOf = (name: string) => (name.includes('.') ? name.split('.').pop()!.toLowerCase() : '');
const categories = MEDIA_CATEGORIES as readonly string[];

async function mediaFiles(env: Env, treeSha: string) {
  const { owner, name } = repoOf(env);
  const tree = await gh(env, `/repos/${owner}/${name}/git/trees/${treeSha}?recursive=1`);
  return ((tree?.tree ?? []) as any[])
    .filter((e) => e.type === 'blob' && e.path.startsWith('public/media/'))
    .map((e) => {
      const [, , category, file] = e.path.split('/');
      return { category, name: file, sha: e.sha as string, size: (e.size ?? 0) as number, path: e.path as string };
    })
    .filter((m) => categories.includes(m.category) && m.name && SIGNATURES[extOf(m.name)]);
}

async function allContentText(env: Env): Promise<string[]> {
  const dirs = ['projects', 'experience', 'certificates', 'skills', 'sections', 'profile'];
  const { owner, name } = repoOf(env);
  const vars: Record<string, string> = { owner, name };
  const fields = dirs.map((d, i) => {
    vars[`e${i}`] = `${branchOf(env)}:src/content/${d}`;
    return `a${i}: object(expression: $e${i}) { ... on Tree { entries { object { ... on Blob { text } } } } }`;
  }).join('\n');
  const query = `query($owner:String!,$name:String!,${dirs.map((_, i) => `$e${i}:String!`).join(',')}){ repository(owner:$owner,name:$name){ ${fields} } }`;
  const data = await graphql(env, query, vars);
  const texts: string[] = [];
  for (let i = 0; i < dirs.length; i++) {
    for (const e of data?.repository?.[`a${i}`]?.entries ?? []) if (e.object?.text) texts.push(e.object.text);
  }
  return texts;
}

const isUsed = async (env: Env, mediaPath: string) => (await allContentText(env)).some((t) => t.includes(mediaPath));

function checkMediaName(category: string, name: string) {
  if (!categories.includes(category)) throw new ApiError(400, 'Unknown folder.');
  if (!SAFE_FILE.test(name) || name.includes('..') || !SIGNATURES[extOf(name)]) throw new ApiError(400, 'Invalid file name.');
}

export async function mediaList(env: Env) {
  const base = await tip(env);
  return (await mediaFiles(env, base.tree)).map((m) => ({
    category: m.category, name: m.name, path: `/media/${m.category}/${m.name}`, size: m.size,
    type: extOf(m.name) === 'pdf' ? 'file' : 'image',
  }));
}

export async function mediaUpload(env: Env, user: User, input: Json) {
  const { category, filename, data } = input;
  const ext = extOf(String(filename ?? ''));
  if (!categories.includes(category) || !SIGNATURES[ext]) throw new ApiError(400, 'Only PNG, JPG, WebP, GIF, and PDF files are allowed.');
  const b64 = String(data ?? '').replace(/\s/g, '');
  const size = Math.floor((b64.length * 3) / 4) - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0);
  if (size <= 0 || size > MAX_UPLOAD) throw new ApiError(413, 'File must be under 5 MB.');
  const head = Uint8Array.from(atob(b64.slice(0, 32)), (c) => c.charCodeAt(0));
  if (!SIGNATURES[ext](head)) throw new ApiError(400, 'The file contents do not match its type.');

  const stem = String(filename).slice(0, -(ext.length + 1)).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'file';
  const base = await tip(env);
  const taken = new Set((await mediaFiles(env, base.tree)).filter((m) => m.category === category).map((m) => m.name));
  let name = `${stem}.${ext}`;
  for (let i = 2; taken.has(name); i++) name = `${stem}-${i}.${ext}`;

  const commit = await commitFiles(env, base, [{ path: `public/media/${category}/${name}`, base64: b64 }], messageOf(`upload media/${category}/${name}`, false), authorOf(user));
  return { category, name, path: `/media/${category}/${name}`, size, type: ext === 'pdf' ? 'file' : 'image', commit, affectsLive: false };
}

export async function mediaRename(env: Env, user: User, input: Json) {
  const { category, name } = input;
  const next = String(input.newName ?? '').toLowerCase().replace(/[^a-z0-9._-]+/g, '-');
  checkMediaName(category, name);
  checkMediaName(category, next);
  if (extOf(next) !== extOf(name)) throw new ApiError(400, 'The file type cannot change.');
  if (await isUsed(env, `/media/${category}/${name}`)) throw new ApiError(409, 'This file is used in your content. Update those places first.');
  const base = await tip(env);
  const files = await mediaFiles(env, base.tree);
  const file = files.find((m) => m.category === category && m.name === name);
  if (!file) throw new ApiError(404, 'Not found.');
  if (files.some((m) => m.category === category && m.name === next)) throw new ApiError(409, 'A file with that name already exists.');
  const commit = await commitFiles(env, base, [
    { path: `public/media/${category}/${next}`, blobSha: file.sha },
    { path: file.path, remove: true },
  ], messageOf(`rename media/${category}/${name}`, false), authorOf(user));
  return { ok: true, name: next, commit, affectsLive: false };
}

export async function mediaDelete(env: Env, user: User, category: string, name: string) {
  checkMediaName(category, name);
  if (await isUsed(env, `/media/${category}/${name}`)) throw new ApiError(409, 'This file is used in your content. Remove it there first.');
  const base = await tip(env);
  const file = (await mediaFiles(env, base.tree)).find((m) => m.category === category && m.name === name);
  if (!file) throw new ApiError(404, 'Not found.');
  const commit = await commitFiles(env, base, [{ path: file.path, remove: true }], messageOf(`delete media/${category}/${name}`, false), authorOf(user));
  return { ok: true, commit, affectsLive: false };
}