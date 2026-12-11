export interface MediaItem { category: string; name: string; path: string; size: number; type: 'image' | 'file' }

export const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export async function call(url: string, init: { method?: string; json?: unknown } = {}) {
  const headers: Record<string, string> = { 'X-Studio': '1' };
  let body: string | undefined;
  if (init.json !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(init.json); }
  const res = await fetch(url, { method: init.method ?? 'GET', headers, body });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch {}
  if (!res.ok || data === null) {
    throw Object.assign(new Error(data?.error ?? `Request failed (${res.status})`), { errors: data?.errors, status: res.status });
  }
  return data;
}

const STUDIO_API_BASE = import.meta.env.DEV
  ? '/__studio/api'
  : '/api/studio';

export const api = (path: string, init: { method?: string; json?: unknown } = {}) =>
  call(STUDIO_API_BASE + path, init);

export function toast(message: string, kind: 'ok' | 'error' = 'ok') {
  let box = document.getElementById('toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.setAttribute('aria-live', 'polite'); document.body.append(box); }
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = message;
  box.append(el);
  setTimeout(() => el.remove(), kind === 'error' ? 8000 : 4000);
}

export function openDialog(html: string, wide = false): Promise<{ value: string; input?: string }> {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = wide ? 'modal wide' : 'modal';
    d.innerHTML = `<form method="dialog">${html}</form>`;
    d.addEventListener('close', () => {
      resolve({ value: d.returnValue, input: d.querySelector<HTMLInputElement>('input[name="value"]')?.value });
      d.remove();
    });
    document.body.append(d);
    d.showModal();
  });
}

export const confirmDialog = async (title: string, message: string, action = 'Delete') =>
  (await openDialog(`<h3>${esc(title)}</h3><p>${esc(message)}</p><div class="modal-actions"><button value="cancel" class="btn btn-ghost sm">Cancel</button><button value="ok" class="btn ${action === 'Delete' ? 'btn-danger' : 'btn-primary'} sm">${esc(action)}</button></div>`)).value === 'ok';

export const nice = (m: string) => (m.includes('received undefined') || m === 'Required' ? 'This field is required.' : m);

export const thumb = (m: MediaItem) =>
  m.type === 'image' ? `<img src="${esc(m.path)}" alt="" loading="lazy">` : '<span class="file-ico">PDF</span>';

export async function pickMedia(kind: string): Promise<string | null> {
  let media: MediaItem[] = [];
  try { media = await api('/media'); } catch (e) { toast((e as Error).message, 'error'); return null; }
  if (kind === 'image') media = media.filter((m) => m.type === 'image');
  const grid = media.length
    ? `<div class="media-grid">${media.map((m) => `<button value="${esc(m.path)}" class="media-card pick-btn">${thumb(m)}<span class="name">${esc(m.name)}</span><span class="sub">${esc(m.category)}</span></button>`).join('')}</div>`
    : '<p>No files yet. Upload some in the Media Library first.</p>';
  const r = await openDialog(`<h3>Choose from media library</h3>${grid}<div class="modal-actions"><button value="" class="btn btn-ghost sm">Cancel</button></div>`, true);
  return r.value || null;
}

/** What to tell the person after a save. Only claims what actually happened. */
export function savedNote(res: any, localMessage: string): string {
  if (!res?.commit) return localMessage; // saved to local files
  return res.affectsLive
    ? 'Saved to GitHub. A deployment was requested. Check the Publishing page to see when it is live.'
    : 'Saved to GitHub. This change stays off the public website.';
}