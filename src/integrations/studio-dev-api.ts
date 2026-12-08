
import type { AstroIntegration } from 'astro';
import { createHash } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { configs, MEDIA_CATEGORIES, type CollectionConfig } from '../lib/studio-collections';

type Json = Record<string, any>;

interface Item {
  id: string;
  data: Json;
  body?: string;
  valid?: boolean;
  etag?: string;
}

const ROOT = process.cwd();
const CONTENT = path.join(ROOT, 'src', 'content');
const MEDIA = path.join(ROOT, 'public', 'media');

const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SAFE_FILE = /^[a-z0-9][a-z0-9._-]{0,100}$/;
const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;
const MAX_UPLOAD = 5 * 1024 * 1024;

const etagOf = (text: string) =>
  createHash('sha1').update(text).digest('hex').slice(0, 16);

class HttpError extends Error {
  status: number;
  errors?: unknown;

  constructor(status: number, message: string, errors?: unknown) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

// Real file signatures, so a renamed file can't sneak through.
const SIGNATURES: Record<string, (b: Buffer) => boolean> = {
  png: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  jpg: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  jpeg: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  gif: (b) => b.subarray(0, 4).toString('latin1') === 'GIF8',
  webp: (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP',
  pdf: (b) => b.subarray(0, 5).toString('latin1') === '%PDF-',
};

function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function guard(req: IncomingMessage) {
  const host = String(req.headers.host ?? '');

  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)) {
    throw new HttpError(403, 'Editing only works on localhost.');
  }

  if ((req.method ?? 'GET') !== 'GET') {
    let originHost = '';

    try {
      originHost = new URL(String(req.headers.origin ?? '')).host;
    } catch {}

    const allowed = [host, 'localhost:8788', '127.0.0.1:8788'];

    if (!allowed.includes(originHost) || req.headers['x-studio'] !== '1') {
      throw new HttpError(403, 'Blocked: this request did not come from the Studio page.');
    }

    if (!String(req.headers['content-type'] ?? '').startsWith('application/json')) {
      throw new HttpError(415, 'Expected JSON.');
    }
  }
}

function readJson(req: IncomingMessage, limit = 8 * 1024 * 1024): Promise<Json> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];

    req.on('data', (c: Buffer) => {
      size += c.length;

      if (size > limit) {
        reject(new HttpError(413, 'Request too large.'));
        req.destroy();
        return;
      }

      chunks.push(c);
    });

    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        reject(new HttpError(400, 'Invalid JSON.'));
      }
    });

    req.on('error', reject);
  });
}

const slugify = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

function uniqueId(base: string, taken: Set<string>) {
  if (!base) throw new HttpError(422, 'A title is needed to create the file name.');
  if (!taken.has(base)) return base;

  for (let i = 2; ; i++) {
    if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
  }
}

// Empty form values mean "not provided".
function stripEmpty(v: any): any {
  if (Array.isArray(v)) return v.map(stripEmpty);

  if (v && typeof v === 'object') {
    return Object.fromEntries(
      Object.entries(v)
        .filter(([, x]) => x !== '' && x !== null && x !== undefined)
        .map(([k, x]) => [k, stripEmpty(x)])
    );
  }

  return v;
}

async function writeAtomic(file: string, text: string) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  await fs.writeFile(tmp, text, 'utf8');
  await fs.rename(tmp, file);
}

async function readJsonFile<T>(file: string, fallback: T): Promise<any> {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch (err: any) {
    if (err.code === 'ENOENT') return fallback;
    throw new HttpError(500, `Could not read ${path.basename(file)}. Check it for typos.`);
  }
}

// Check whether the content has changed since the editor opened it.
async function assertFresh(file: string, expectedEtag?: string) {
  if (!expectedEtag) {
    throw new HttpError(409, 'This entry has no edit version. Reload it before saving.');
  }

  const current = await fs.readFile(file, 'utf8').catch(() => {
    throw new HttpError(404, 'This entry no longer exists. Reload the collection.');
  });

  if (etagOf(current) !== expectedEtag) {
    throw new HttpError(
      409,
      'This entry was changed elsewhere after you opened it. Reload the entry and review the latest version before saving.'
    );
  }
}

async function readOne(cfg: CollectionConfig, file: string, id: string): Promise<Item> {
  try {
    const raw = await fs.readFile(file, 'utf8');

    if (cfg.ext === 'md') {
      const m = FRONTMATTER.exec(raw);

      return {
        id,
        data: (m ? YAML.parse(m[1]) : {}) ?? {},
        body: (m ? m[2] : raw).trim(),
        etag: etagOf(raw),
      };
    }

    return {
      id,
      data: JSON.parse(raw),
      etag: etagOf(raw),
    };
  } catch {
    return { id, data: {}, valid: false };
  }
}

async function readAll(cfg: CollectionConfig): Promise<Item[]> {
  let items: Item[] = [];

  if (cfg.kind === 'dir') {
    const dir = path.join(CONTENT, cfg.dir!);
    await fs.mkdir(dir, { recursive: true });

    for (const name of (await fs.readdir(dir)).sort()) {
      if (!name.endsWith(`.${cfg.ext}`)) continue;

      items.push(
        await readOne(
          cfg,
          path.join(dir, name),
          name.slice(0, -(cfg.ext!.length + 1))
        )
      );
    }
  } else if (cfg.kind === 'array') {
    const file = path.join(CONTENT, cfg.file!);
    const arr: Json[] = await readJsonFile(file, []);

    items = arr.map(({ id, ...data }) => ({
      id,
      data,
      etag: etagOf(JSON.stringify({ id, ...data })),
    }));
  } else {
    const file = path.join(CONTENT, cfg.file!);
    const data = await readJsonFile(file, null);

    if (data) {
      const raw = await fs.readFile(file, 'utf8');

      items = [{
        id: 'profile',
        data,
        etag: etagOf(raw),
      }];
    }
  }

  return items.map((i) => ({
    ...i,
    valid: i.valid === false ? false : cfg.schema.safeParse(i.data).success,
  }));
}

async function write(
  cfg: CollectionConfig,
  id: string | null,
  input: Json,
  create: boolean,
  canPublish = true
) {
  const parsed = cfg.schema.safeParse(stripEmpty(input.data ?? {}));

  if (!parsed.success) {
    throw new HttpError(
      422,
      'Please fix the highlighted fields.',
      parsed.error.issues.map((i: any) => ({
        path: i.path.join('.'),
        message: i.message,
      }))
    );
  }

  const data = parsed.data as Json;
  const body = typeof input.body === 'string' ? input.body.trim() : '';

  if (cfg.kind === 'single') {
    const file = path.join(CONTENT, cfg.file!);

    if (!create) {
      await assertFresh(file, input.etag);
    }

    await writeAtomic(file, JSON.stringify(data, null, 2) + '\n');

    const raw = await fs.readFile(file, 'utf8');

    return {
      id: 'profile',
      data,
      etag: etagOf(raw),
    };
  }

  if (cfg.kind === 'array') {
    const file = path.join(CONTENT, cfg.file!);
    const arr: Json[] = await readJsonFile(file, []);

    if (create) {
      id = uniqueId(
        slugify(String(data[cfg.titleKey])),
        new Set(arr.map((x) => x.id))
      );

      arr.push({ id, ...data });
    } else {
      const idx = arr.findIndex((x) => x.id === id);

      if (idx < 0) throw new HttpError(404, 'Not found.');

      const current = etagOf(JSON.stringify(arr[idx]));

      if (!input.etag || current !== input.etag) {
        throw new HttpError(
          409,
          'This entry was changed elsewhere after you opened it. Reload the entry and review the latest version before saving.'
        );
      }

      arr[idx] = { id, ...data };
    }

    await writeAtomic(file, JSON.stringify(arr, null, 2) + '\n');

    return {
      id,
      data,
      etag: etagOf(JSON.stringify({ id, ...data })),
    };
  }

  const dir = path.join(CONTENT, cfg.dir!);
  await fs.mkdir(dir, { recursive: true });

  if (create) {
    const taken = new Set(
      (await fs.readdir(dir)).map((n) => n.replace(/\.[^.]+$/, ''))
    );

    id = uniqueId(slugify(String(data[cfg.titleKey])), taken);
  }

  const file = path.join(dir, `${id}.${cfg.ext}`);

  let previousStatus: string | undefined;

  if (!create) {
    const previous = await readOne(cfg, file, id!);

    if (previous.valid === false) {
      throw new HttpError(404, 'Not found or the existing entry could not be read.');
    }

    await assertFresh(file, input.etag);
    previousStatus = previous.data.status;
  }

  // Editors cannot publish, unpublish, or change an entry that is already published.
  if (
    !canPublish &&
    cfg.hasStatus &&
    (data.status === 'published' || previousStatus === 'published')
  ) {
    throw new HttpError(
      403,
      'Only an Administrator or the Owner can publish, unpublish, or edit published entries. Work on a draft instead, or ask an Administrator.'
    );
  }

  const text = cfg.ext === 'md'
    ? `---\n${YAML.stringify(data, { lineWidth: 0 }).trimEnd()}\n---\n\n${body}\n`
    : JSON.stringify(data, null, 2) + '\n';

  await writeAtomic(file, text);

  return {
    id,
    data,
    body,
    previousStatus,
    etag: etagOf(text),
  };
}

async function remove(cfg: CollectionConfig, id: string) {
  if (cfg.kind === 'array') {
    const file = path.join(CONTENT, cfg.file!);
    const arr: Json[] = await readJsonFile(file, []);

    if (!arr.some((x) => x.id === id)) {
      throw new HttpError(404, 'Not found.');
    }

    await writeAtomic(
      file,
      JSON.stringify(arr.filter((x) => x.id !== id), null, 2) + '\n'
    );
  } else {
    await fs.unlink(
      path.join(CONTENT, cfg.dir!, `${id}.${cfg.ext}`)
    ).catch(() => {
      throw new HttpError(404, 'Not found.');
    });
  }

  return { ok: true };
}

async function contentRoute(
  cfg: CollectionConfig,
  method: string,
  id: string | undefined,
  req: IncomingMessage
) {
  const canPublish = req.headers['x-studio-can-publish'] !== '0';

  if (cfg.kind === 'single') {
    if (method === 'GET') {
      return (await readAll(cfg))[0] ?? { id: 'profile', data: {} };
    }

    if (method === 'PUT') {
      return write(cfg, 'profile', await readJson(req), false, canPublish);
    }

    throw new HttpError(405, 'Method not allowed.');
  }

  if (!id) {
    if (method === 'GET') return readAll(cfg);

    if (method === 'POST') {
      return write(cfg, null, await readJson(req), true, canPublish);
    }

    throw new HttpError(405, 'Method not allowed.');
  }

  if (!ID_RE.test(id)) {
    throw new HttpError(400, 'Invalid id.');
  }

  if (method === 'GET') {
    const found = (await readAll(cfg)).find((i) => i.id === id);

    if (!found) throw new HttpError(404, 'Not found.');

    return found;
  }

  if (method === 'PUT') {
    return write(cfg, id, await readJson(req), false, canPublish);
  }

  if (method === 'DELETE') {
    return remove(cfg, id);
  }

  throw new HttpError(405, 'Method not allowed.');
}

// ---------- Media ----------

const extOf = (name: string) => path.extname(name).slice(1).toLowerCase();

function checkMediaName(category: string, name: string) {
  if (!(MEDIA_CATEGORIES as readonly string[]).includes(category)) {
    throw new HttpError(400, 'Unknown folder.');
  }

  if (!SAFE_FILE.test(name) || name.includes('..') || !SIGNATURES[extOf(name)]) {
    throw new HttpError(400, 'Invalid file name.');
  }
}

async function findUsage(mediaPath: string): Promise<string[]> {
  const hits: string[] = [];

  for (const rel of await fs.readdir(CONTENT, { recursive: true })) {
    if (!/\.(md|json)$/.test(rel)) continue;

    const text = await fs.readFile(path.join(CONTENT, rel), 'utf8').catch(() => '');

    if (text.includes(mediaPath)) {
      hits.push(rel.replace(/\\/g, '/'));
    }
  }

  return hits;
}

async function mediaRoute(method: string, req: IncomingMessage, url: URL) {
  if (method === 'GET') {
    const out: Json[] = [];

    for (const category of MEDIA_CATEGORIES) {
      const dir = path.join(MEDIA, category);
      const names = await fs.readdir(dir).catch(() => [] as string[]);

      for (const name of names.sort()) {
        if (!SIGNATURES[extOf(name)]) continue;

        const stat = await fs.stat(path.join(dir, name));

        out.push({
          category,
          name,
          path: `/media/${category}/${name}`,
          size: stat.size,
          type: extOf(name) === 'pdf' ? 'file' : 'image',
        });
      }
    }

    return out;
  }

  if (method === 'POST') {
    const { category, filename, data } = await readJson(req);
    const ext = extOf(String(filename ?? ''));

    if (!(MEDIA_CATEGORIES as readonly string[]).includes(category) || !SIGNATURES[ext]) {
      throw new HttpError(400, 'Only PNG, JPG, WebP, GIF, and PDF files are allowed.');
    }

    const buf = Buffer.from(String(data ?? ''), 'base64');

    if (buf.length === 0 || buf.length > MAX_UPLOAD) {
      throw new HttpError(413, 'File must be under 5 MB.');
    }

    if (!SIGNATURES[ext](buf)) {
      throw new HttpError(400, 'The file contents do not match its type.');
    }

    const stem = String(filename)
      .slice(0, -(ext.length + 1))
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'file';

    const dir = path.join(MEDIA, category);
    await fs.mkdir(dir, { recursive: true });

    const taken = new Set(await fs.readdir(dir));
    let name = `${stem}.${ext}`;

    for (let i = 2; taken.has(name); i++) {
      name = `${stem}-${i}.${ext}`;
    }

    await fs.writeFile(path.join(dir, name), buf);

    return {
      category,
      name,
      path: `/media/${category}/${name}`,
      size: buf.length,
      type: ext === 'pdf' ? 'file' : 'image',
    };
  }

  if (method === 'PATCH') {
    const { category, name, newName } = await readJson(req);

    const next = String(newName ?? '')
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-');

    checkMediaName(category, name);
    checkMediaName(category, next);

    if (extOf(next) !== extOf(name)) {
      throw new HttpError(400, 'The file type cannot change.');
    }

    const used = await findUsage(`/media/${category}/${name}`);

    if (used.length) {
      throw new HttpError(
        409,
        `This file is used in: ${used.join(', ')}. Update those first.`
      );
    }

    const to = path.join(MEDIA, category, next);

    if (await fs.access(to).then(() => true, () => false)) {
      throw new HttpError(409, 'A file with that name already exists.');
    }

    await fs.rename(path.join(MEDIA, category, name), to);

    return { ok: true, name: next };
  }

  if (method === 'DELETE') {
    const category = url.searchParams.get('category') ?? '';
    const name = url.searchParams.get('name') ?? '';

    checkMediaName(category, name);

    const used = await findUsage(`/media/${category}/${name}`);

    if (used.length) {
      throw new HttpError(
        409,
        `This file is used in: ${used.join(', ')}. Remove it there first.`
      );
    }

    await fs.unlink(path.join(MEDIA, category, name)).catch(() => {
      throw new HttpError(404, 'Not found.');
    });

    return { ok: true };
  }

  throw new HttpError(405, 'Method not allowed.');
}

async function reorderSections(req: IncomingMessage) {
  const { ids } = await readJson(req);

  if (
    !Array.isArray(ids) ||
    ids.length > 200 ||
    ids.some((i) => typeof i !== 'string' || !ID_RE.test(i))
  ) {
    throw new HttpError(400, 'Invalid list of sections.');
  }

  const dir = path.join(CONTENT, 'sections');

  // Read everything first, so a missing file stops the whole change.
  const loaded: { file: string; data: Json }[] = [];

  for (const id of ids as string[]) {
    const file = path.join(dir, `${id}.json`);

    const text = await fs.readFile(file, 'utf8').catch(() => {
      throw new HttpError(404, `Section not found: ${id}`);
    });

    loaded.push({
      file,
      data: JSON.parse(text),
    });
  }

  for (let n = 0; n < loaded.length; n++) {
    loaded[n].data.order = (n + 1) * 10;

    await writeAtomic(
      loaded[n].file,
      JSON.stringify(loaded[n].data, null, 2) + '\n'
    );
  }

  return { ok: true };
}

// ---------- Router ----------

async function handle(req: IncomingMessage, res: ServerResponse) {
  try {
    guard(req);

    const url = new URL(req.url ?? '/', 'http://localhost');
    const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    const method = req.method ?? 'GET';

    if (parts.length === 0 || parts[0] === 'ping') {
      return send(res, 200, { ok: true });
    }

    if (parts[0] === 'media') {
      return send(res, 200, await mediaRoute(method, req, url));
    }

    if (parts[0] === 'sections' && parts[1] === 'reorder' && method === 'POST') {
      return send(res, 200, await reorderSections(req));
    }

    if (!Object.hasOwn(configs, parts[0])) {
      throw new HttpError(404, 'Unknown collection.');
    }

    send(res, 200, await contentRoute(configs[parts[0]], method, parts[1], req));
  } catch (err) {
    if (err instanceof HttpError) {
      return send(res, err.status, { error: err.message, errors: err.errors });
    }

    console.error('[studio-api]', err);
    send(res, 500, { error: 'Unexpected error. Check the terminal for details.' });
  }
}

export default function studioDevApi(): AstroIntegration {
  return {
    name: 'studio-dev-api',
    hooks: {
      // Runs ONLY in npm run dev. It is never part of the built website.
      'astro:server:setup': ({ server }) => {
        server.middlewares.use('/__studio/api', (req, res) => {
          void handle(req, res);
        });
      },
    },
  };
}
