export function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers },
  });
}

export function redirect(location: string, cookies: [string, string][] = []) {
  const headers = new Headers({ Location: location, 'Cache-Control': 'no-store' });
  for (const [name, value] of cookies) headers.append(name, value);
  return new Response(null, { status: 302, headers });
}

export function readCookies(request: Request): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (request.headers.get('Cookie') ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

export const setCookie = (name: string, value: string, opts: { maxAge: number; secure: boolean }): [string, string] => [
  'Set-Cookie',
  `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${opts.maxAge}${opts.secure ? '; Secure' : ''}`,
];
export const clearCookie = (name: string, secure: boolean) => setCookie(name, '', { maxAge: 0, secure });

/** Decodes, collapses extra slashes, and lowercases a path so odd spellings can't slip past checks. */
export function normalizePath(pathname: string): string | null {
  try {
    return decodeURIComponent(pathname).replace(/\\/g, '/').replace(/\/{2,}/g, '/').toLowerCase().replace(/\/+$/, '') || '/';
  } catch {
    return null;
  }
}

/** For requests that change something: they must come from our own pages. */
export function checkSameOrigin(request: Request): Response | null {
  if (request.method === 'GET' || request.method === 'HEAD') return null;
  let originHost = '';
  try { originHost = new URL(request.headers.get('Origin') ?? '').host; } catch {}
  if (originHost !== new URL(request.url).host || request.headers.get('X-Studio') !== '1') {
    return json({ error: 'Blocked: this request did not come from the Studio.' }, 403);
  }
  return null;
}