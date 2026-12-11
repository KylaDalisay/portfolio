import { savedNote } from './studio-ui';

// Portfolio Studio: content editor and media library.
// Works only while `npm run dev` is running (see the local saving service).
// Portfolio Studio: content editor and media library.
// Works only while `npm run dev` is running (see the local saving service).

interface Field {
  key: string;
  label: string;
  type: string;
  required?: boolean;
  options?: string[];
  help?: string;
  placeholder?: string;
  fields?: Field[];
}

interface Cfg {
  label: string;
  plural: string;
  kind: 'dir' | 'array' | 'single';
  titleKey: string;
  metaKey: string;
  hasStatus: boolean;
  hasBody?: boolean;
  fields: Field[];
}

interface Item {
  id: string;
  data: Record<string, any>;
  body?: string;
  valid?: boolean;
  etag?: string;
}

interface MediaItem {
  category: string;
  name: string;
  path: string;
  size: number;
  type: 'image' | 'file';
}

interface StudioDraft {
  section: string;
  id: string;
  etag: string;
  data: Record<string, any>;
  body?: string;
}

const LABELS: Record<string, string> = {
  published: 'Published',
  review: 'Ready for review',
  draft: 'Draft',
  visible: 'Visible',
  hidden: 'Hidden',
};

const NOTE =
  'Saved changes go to your local content files. Use git commit and push to publish them until automatic publishing arrives in Phase 11.';

const LOADING =
  '<div class="state" role="status" aria-busy="true"><div class="skeleton" aria-hidden="true"><div class="sk"></div><div class="sk w80"></div><div class="sk w60"></div></div><p>Loading…</p></div>';

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    })[c]!,
  );

// ---------- helpers ----------

async function api(
  path: string,
  init: { method?: string; json?: unknown } = {},
) {
  const headers: Record<string, string> = { 'X-Studio': '1' };
  let body: string | undefined;

  if (init.json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(init.json);
  }

  const base = import.meta.env.DEV ? '/__studio/api' : '/api/studio';
  const res = await fetch(base + path, {
    method: init.method ?? 'GET',
    headers,
    body,
  });

  const text = await res.text();
  let data: any = null;

  try {
    data = text ? JSON.parse(text) : null;
  } catch {}

  if (!res.ok || data === null) {
    throw Object.assign(
      new Error(data?.error ?? `Request failed (${res.status})`),
      { errors: data?.errors },
    );
  }

  return data;
}

function toast(message: string, kind: 'ok' | 'error' = 'ok') {
  let box = document.getElementById('toasts');

  if (!box) {
    box = document.createElement('div');
    box.id = 'toasts';
    box.setAttribute('aria-live', 'polite');
    document.body.append(box);
  }

  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = message;
  box.append(el);

  setTimeout(() => el.remove(), kind === 'error' ? 8000 : 4000);
}

function openDialog(
  html: string,
  wide = false,
): Promise<{ value: string; input?: string }> {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = wide ? 'modal wide' : 'modal';
    d.innerHTML = `<form method="dialog">${html}</form>`;

    d.addEventListener('close', () => {
      resolve({
        value: d.returnValue,
        input: d.querySelector<HTMLInputElement>('input[name="value"]')?.value,
      });
      d.remove();
    });

    document.body.append(d);
    d.showModal();
  });
}

const confirmDialog = async (
  title: string,
  message: string,
  action = 'Delete',
) =>
  (await openDialog(
    `<h3>${esc(title)}</h3><p>${esc(message)}</p><div class="modal-actions"><button value="cancel" class="btn btn-ghost sm">Cancel</button><button value="ok" class="btn btn-danger sm">${esc(action)}</button></div>`,
  )).value === 'ok';

async function promptDialog(
  title: string,
  label: string,
  initial: string,
) {
  const r = await openDialog(
    `<h3>${esc(title)}</h3><label>${esc(label)}<input type="text" name="value" value="${esc(initial)}" required></label><div class="modal-actions"><button value="cancel" formnovalidate class="btn btn-ghost sm">Cancel</button><button value="ok" class="btn btn-primary sm">Save</button></div>`,
  );

  return r.value === 'ok' ? (r.input ?? '').trim() : null;
}

const thumb = (m: MediaItem) =>
  m.type === 'image'
    ? `<img src="${esc(m.path)}" alt="" loading="lazy">`
    : '<span class="file-ico">PDF</span>';

async function pickMedia(kind: string): Promise<string | null> {
  let media: MediaItem[] = [];

  try {
    media = await api('/media');
  } catch (e) {
    toast((e as Error).message, 'error');
    return null;
  }

  if (kind === 'image') {
    media = media.filter((m) => m.type === 'image');
  }

  const grid = media.length
    ? `<div class="media-grid">${media
        .map(
          (m) =>
            `<button value="${esc(m.path)}" class="media-card pick-btn">${thumb(m)}<span class="name">${esc(m.name)}</span><span class="sub">${esc(m.category)}</span></button>`,
        )
        .join('')}</div>`
    : '<p>No files yet. Upload some in the Media Library first.</p>';

  const r = await openDialog(
    `<h3>Choose from media library</h3>${grid}<div class="modal-actions"><button value="" class="btn btn-ghost sm">Cancel</button></div>`,
    true,
  );

  return r.value || null;
}

const nice = (m: string) =>
  m.includes('received undefined') || m === 'Required'
    ? 'This field is required.'
    : m;

// ---------- per-tab draft recovery ----------

function draftKey(section: string) {
  return `portfolio-studio-draft:${section}`;
}

function saveTabDraft(draft: StudioDraft) {
  try {
    sessionStorage.setItem(draftKey(draft.section), JSON.stringify(draft));
  } catch {
    // Draft recovery is optional if browser storage is unavailable.
  }
}

function readTabDraft(section: string): StudioDraft | null {
  try {
    const raw = sessionStorage.getItem(draftKey(section));
    if (!raw) return null;

    const draft = JSON.parse(raw) as StudioDraft;

    if (
      !draft ||
      draft.section !== section ||
      typeof draft.id !== 'string' ||
      typeof draft.etag !== 'string' ||
      typeof draft.data !== 'object' ||
      draft.data === null
    ) {
      return null;
    }

    return draft;
  } catch {
    return null;
  }
}

function clearTabDraft(section: string) {
  try {
    sessionStorage.removeItem(draftKey(section));
  } catch {
    // Ignore unavailable browser storage.
  }
}

// ---------- start ----------

const root = document.getElementById('app');

if (root) start(root);

async function start(app: HTMLElement) {
  try {
    await api('/ping');
  } catch {
    app.innerHTML =
      '<div class="state error" role="alert"><div class="ico" aria-hidden="true">!</div><h3>Editing isn’t available here</h3><p>Editing works only on your own computer while <code>npm run dev</code> is running. Online editing arrives with login and publishing (Phases 7 and 11).</p></div>';
    return;
  }

  if (app.dataset.section === 'media') {
    mediaApp(app, JSON.parse(app.dataset.categories ?? '[]'));
  } else {
    contentApp(
      app,
      app.dataset.section!,
      JSON.parse(app.dataset.config!),
    );
  }
}

// ---------- content editor ----------

function contentApp(app: HTMLElement, section: string, cfg: Cfg) {
  let items: Item[] = [];
  let search = '';
  let filter = '';

  const single = cfg.kind === 'single';

  const statusOf = (i: Item) =>
    cfg.hasStatus
      ? (i.data.status ?? 'draft')
      : i.data.visible === false
        ? 'hidden'
        : 'visible';

  async function refresh() {
    const res = await api(`/${section}`);
    items = Array.isArray(res) ? res : [res];
  }

  async function load() {
    app.innerHTML = LOADING;

    try {
      await refresh();
    } catch (e) {
      app.innerHTML = `<div class="state error" role="alert"><div class="ico" aria-hidden="true">!</div><h3>Couldn’t load ${esc(cfg.plural.toLowerCase())}</h3><p>${esc((e as Error).message)}</p><button class="btn btn-ghost sm" data-act="retry">Try again</button></div>`;
      return;
    }

    // Reopen the editor after a full-page reload if this tab has a draft.
    const draft = readTabDraft(section);

    if (single) {
      showEditor(items[0] ?? null);
    } else if (draft && draft.id === '') {
      showEditor(null);
    } else if (draft && draft.id) {
      const draftItem = items.find((i) => i.id === draft.id);

      if (draftItem) {
        showEditor(draftItem);
      } else {
        showList();
      }
    } else {
      showList();

      if (location.hash === '#new') {
        showEditor(null);
      }
    }
  }

  function showList() {
    const statuses = cfg.hasStatus
      ? ['draft', 'review', 'published']
      : ['visible', 'hidden'];

    app.innerHTML = `
      <div class="page-head"><div><h2>${esc(cfg.plural)}</h2><p>${items.length} total</p></div>
        <button class="btn btn-primary sm" type="button" data-act="new">+ New ${esc(cfg.label.toLowerCase())}</button></div>
      <section class="card">
        ${
          items.length === 0
            ? `<div class="state"><div class="ico" aria-hidden="true">+</div><h3>No ${esc(cfg.plural.toLowerCase())} yet</h3><p>Create your first one to get started.</p></div>`
            : `<div class="toolbar">
               <label class="sr-only" for="q">Search</label>
               <input id="q" type="search" placeholder="Search…" value="${esc(search)}">
               <label class="sr-only" for="sf">Filter by status</label>
               <select id="sf"><option value="">All statuses</option>${statuses.map((s) => `<option value="${s}"${s === filter ? ' selected' : ''}>${LABELS[s]}</option>`).join('')}</select>
             </div>
             <div class="table-wrap"><table><thead><tr><th>Title</th><th>Details</th><th>Status</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody id="rows"></tbody></table></div>`
        }
      </section>
      <p class="stat-hint">${NOTE}</p>`;

    if (items.length) {
      renderRows();

      app.querySelector('#q')!.addEventListener('input', (e) => {
        search = (e.target as HTMLInputElement).value;
        renderRows();
      });

      app.querySelector('#sf')!.addEventListener('change', (e) => {
        filter = (e.target as HTMLSelectElement).value;
        renderRows();
      });
    }
  }

  function renderRows() {
    const q = search.trim().toLowerCase();

    const rows = items.filter(
      (i) =>
        (!q ||
          `${i.data[cfg.titleKey] ?? ''} ${i.data[cfg.metaKey] ?? ''}`
            .toLowerCase()
            .includes(q)) &&
        (!filter || statusOf(i) === filter),
    );

    app.querySelector('#rows')!.innerHTML = rows.length
      ? rows
          .map(
            (i) => `<tr>
          <td>${esc(i.data[cfg.titleKey] ?? i.id)}${i.valid === false ? ' <span class="badge draft" title="This file has errors. Open it to fix them.">Needs fixing</span>' : ''}</td>
          <td>${esc(i.data[cfg.metaKey] ?? '')}</td>
          <td><span class="badge ${esc(statusOf(i))}">${esc(LABELS[statusOf(i)] ?? statusOf(i))}</span></td>
          <td class="row-actions"><button class="btn btn-ghost sm" data-act="edit" data-id="${esc(i.id)}">Edit</button><button class="btn btn-ghost sm" data-act="delete" data-id="${esc(i.id)}">Delete</button></td></tr>`,
          )
          .join('')
      : '<tr><td colspan="4" class="empty">Nothing matches your search.</td></tr>';
  }

  // ----- form building -----

  function fieldHtml(f: Field, value: any): string {
    const id = `f-${f.key}`;
    const req = f.required ? ' required' : '';
    const help = f.help
      ? `<p class="help" id="${id}-help">${esc(f.help)}</p>`
      : '';
    const err = `<p class="field-error" id="${id}-err"></p>`;
    const desc = ` aria-describedby="${id}-err${f.help ? ` ${id}-help` : ''}"`;
    const label = `<label for="${id}">${esc(f.label)}${f.required ? ' <span class="req" aria-hidden="true">*</span>' : ''}</label>`;

    let control = '';

    switch (f.type) {
      case 'textarea':
        control = `<textarea id="${id}" name="${esc(f.key)}" rows="${f.key === '__body' ? 10 : 3}"${req}${desc}>${esc(value)}</textarea>`;
        break;

      case 'list':
        control = `<textarea id="${id}" name="${esc(f.key)}" rows="4"${desc}>${esc(Array.isArray(value) ? value.join('\n') : '')}</textarea>`;
        return `<div class="field">${label}${control}<p class="help" id="${id}-help">${esc(f.help ?? 'One item per line.')}</p>${err}</div>`;

      case 'select':
        control = `<select id="${id}" name="${esc(f.key)}"${req}${desc}>${(f.options ?? []).map((o) => `<option value="${esc(o)}"${o === (value ?? (f.required ? '' : '')) ? ' selected' : ''}>${esc(o || 'None')}</option>`).join('')}</select>`;
        break;

      case 'boolean':
        return `<div class="field"><label class="check" for="${id}"><input type="checkbox" id="${id}" name="${esc(f.key)}"${value ? ' checked' : ''}> ${esc(f.label)}</label>${help}${err}</div>`;

      case 'number':
        control = `<input type="number" step="1" id="${id}" name="${esc(f.key)}" value="${esc(value ?? 0)}"${desc}>`;
        break;

      case 'image':
      case 'file':
        control = `<div class="picker"><input type="text" id="${id}" name="${esc(f.key)}" value="${esc(value)}" placeholder="/media/…"${desc}><button type="button" class="btn btn-ghost sm" data-act="pick" data-kind="${f.type}" data-target="${id}">Choose</button></div>`;
        break;

      case 'repeater':
        control = `<div class="repeater" data-key="${esc(f.key)}">${(Array.isArray(value) ? value : []).map((r: any) => repRow(f, r)).join('')}</div><button type="button" class="btn btn-ghost sm" data-act="add-row" data-key="${esc(f.key)}">+ Add</button>`;
        return `<div class="field"><span class="label-text">${esc(f.label)}</span>${control}${err}</div>`;

      default:
        control = `<input type="text" id="${id}" name="${esc(f.key)}" value="${esc(value)}"${f.type === 'month' ? ' inputmode="numeric" pattern="\\d{4}(-\\d{2})?" title="Use YYYY or YYYY-MM"' : ''}${f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : ''}${req}${desc}>`;
    }

    return `<div class="field">${label}${control}${help}${err}</div>`;
  }

  function repRow(f: Field, r: Record<string, any>) {
    return `<fieldset class="rep-row">${f.fields!.map((sf) => `<label>${esc(sf.label)}<input type="text" data-sub="${esc(sf.key)}" value="${esc(r[sf.key] ?? '')}"></label>`).join('')}<button type="button" class="btn btn-ghost sm" data-act="remove-row">Remove</button></fieldset>`;
  }

  function showEditor(item: Item | null) {
    const data = item?.data ?? { status: 'draft', visible: true };

    app.innerHTML = `
      <div class="page-head"><div><h2>${single ? 'Edit your profile' : `${item ? 'Edit' : 'New'} ${esc(cfg.label.toLowerCase())}`}</h2><p>Fields marked * are required.</p></div></div>
      <form class="card form" data-id="${esc(item?.id ?? '')}" data-etag="${esc(item?.etag ?? '')}">
        <div class="error-summary" hidden tabindex="-1" role="alert"></div>
        ${cfg.fields.map((f) => fieldHtml(f, data[f.key])).join('')}
        ${cfg.hasBody ? fieldHtml({ key: '__body', label: 'Full description (Markdown)', type: 'textarea', help: 'Shown on the project’s detail page. Plain text and Markdown formatting are fine.' }, item?.body ?? '') : ''}
        <div class="form-actions">
          <button class="btn btn-primary" type="submit">Save</button>
          ${single ? '' : '<button class="btn btn-ghost" type="button" data-act="cancel">Cancel</button>'}
        </div>
      </form>
      <p class="stat-hint">${NOTE}</p>`;

    // Restore this tab's unsaved draft if it belongs to this editor.
    const draft = readTabDraft(section);

    const matches =
      draft &&
      draft.section === section &&
      draft.id === (item?.id ?? '');

    if (matches && draft) {
      const form = app.querySelector<HTMLFormElement>('form.form');

      if (form) {
        for (const f of cfg.fields) {
          const value = draft.data[f.key];

          if (f.type === 'repeater') {
            const container = form.querySelector<HTMLElement>(
              `.repeater[data-key="${f.key}"]`,
            );

            if (container) {
              container.innerHTML = (
                Array.isArray(value) ? value : []
              )
                .map((r: Record<string, any>) => repRow(f, r))
                .join('');
            }

            continue;
          }

          const el = form.elements.namedItem(f.key) as
            | HTMLInputElement
            | HTMLTextAreaElement
            | HTMLSelectElement
            | null;

          if (!el) continue;

          if (f.type === 'boolean') {
            (el as HTMLInputElement).checked = Boolean(value);
          } else if (f.type === 'list') {
            el.value = Array.isArray(value) ? value.join('\n') : '';
          } else {
            el.value = value ?? '';
          }
        }

        if (cfg.hasBody) {
          const body = form.elements.namedItem(
            '__body',
          ) as HTMLTextAreaElement | null;

          if (body) body.value = draft.body ?? '';
        }

        // Preserve the original ETag to protect against stale saves.
        form.dataset.etag = draft.etag;
      }
    }

    window.scrollTo({ top: 0 });
  }

  function collect(form: HTMLFormElement) {
    const data: Record<string, any> = {};

    for (const f of cfg.fields) {
      if (f.type === 'repeater') {
        const rows = [
          ...form.querySelectorAll<HTMLElement>(
            `.repeater[data-key="${f.key}"] .rep-row`,
          ),
        ].map((row) =>
          Object.fromEntries(
            f.fields!.map((sf) => [
              sf.key,
              row
                .querySelector<HTMLInputElement>(
                  `[data-sub="${sf.key}"]`,
                )!
                .value.trim(),
            ]),
          ),
        );

        data[f.key] = rows.filter((r) => Object.values(r).some(Boolean));
        continue;
      }

      const el = form.elements.namedItem(f.key) as
        | HTMLInputElement
        | HTMLTextAreaElement
        | HTMLSelectElement;

      if (f.type === 'boolean') {
        data[f.key] = (el as HTMLInputElement).checked;
      } else if (f.type === 'list') {
        data[f.key] = el.value
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean);
      } else if (f.type === 'number') {
        data[f.key] = el.value === '' ? undefined : Number(el.value);
      } else {
        data[f.key] = el.value.trim();
      }
    }

    return data;
  }

  function showErrors(
    form: HTMLFormElement,
    errors: { path: string; message: string }[],
  ) {
    const labels = new Map(cfg.fields.map((f) => [f.key, f.label]));
    const box = form.querySelector<HTMLElement>('.error-summary')!;

    box.innerHTML = `<strong>Please fix ${errors.length} problem${errors.length > 1 ? 's' : ''}:</strong><ul>${errors.map((er) => `<li>${esc(labels.get(er.path.split('.')[0]) ?? er.path)}: ${esc(nice(er.message))}</li>`).join('')}</ul>`;

    box.hidden = false;
    box.focus();

    for (const er of errors) {
      const slot = form.querySelector(
        `#f-${CSS.escape(er.path.split('.')[0])}-err`,
      );

      if (slot) slot.textContent = nice(er.message);
    }
  }

  // ----- per-tab draft capture -----

  function captureDraft() {
    const form = app.querySelector<HTMLFormElement>('form.form');

    if (!form) return;

    try {
      saveTabDraft({
        section,
        id: form.dataset.id ?? '',
        etag: form.dataset.etag ?? '',
        data: collect(form),
        body: cfg.hasBody
          ? (form.elements.namedItem('__body') as HTMLTextAreaElement).value
          : undefined,
      });
    } catch {
      // Ignore incomplete form states.
    }
  }

  // Each tab stores its own draft in sessionStorage.
  app.addEventListener('input', captureDraft);
  app.addEventListener('change', captureDraft);

  // ----- events -----

  app.addEventListener('click', async (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');

    if (!btn) return;

    const id = btn.dataset.id ?? '';

    switch (btn.dataset.act) {
      case 'new':
        showEditor(null);
        break;

      case 'edit':
        showEditor(items.find((i) => i.id === id) ?? null);
        break;

      case 'cancel':
        clearTabDraft(section);
        history.replaceState(null, '', location.pathname);
        showList();
        break;

      case 'retry':
        load();
        break;

      case 'remove-row':
        btn.closest('.rep-row')?.remove();
        captureDraft();
        break;

      case 'add-row': {
        const f = cfg.fields.find((x) => x.key === btn.dataset.key)!;

        app
          .querySelector(`.repeater[data-key="${f.key}"]`)!
          .insertAdjacentHTML('beforeend', repRow(f, {}));

        captureDraft();
        break;
      }

      case 'pick': {
        const picked = await pickMedia(btn.dataset.kind ?? 'image');

        if (picked) {
          const target = document.getElementById(
            btn.dataset.target!,
          ) as HTMLInputElement;

          target.value = picked;
          captureDraft();
        }

        break;
      }

      case 'delete': {
        const item = items.find((i) => i.id === id);

        const ok = await confirmDialog(
          `Delete “${item?.data[cfg.titleKey] ?? id}”?`,
          'This removes the file from your content folder. If it is committed in git, you can restore it from history.',
        );

        if (!ok) return;

                try {
          const done = await api(`/${section}/${id}`, { method: 'DELETE' });
          toast(savedNote(done, 'Deleted from your local files.'));
          await refresh();
          showList();
        } catch (err) {
          toast((err as Error).message, 'error');
        }
        break;
      }
    }
  });

  app.addEventListener('submit', async (e) => {
    const form = e.target as HTMLFormElement;

    if (!form.matches('form.form')) return;

    e.preventDefault();

    form.querySelector<HTMLElement>('.error-summary')!.hidden = true;

    form.querySelectorAll('.field-error').forEach((el) => {
      el.textContent = '';
    });

    const button = form.querySelector<HTMLButtonElement>(
      'button[type="submit"]',
    )!;

    button.disabled = true;
    button.textContent = 'Saving…';

    const id = form.dataset.id;

    const payload = {
      data: collect(form),
      body: cfg.hasBody
        ? (form.elements.namedItem('__body') as HTMLTextAreaElement).value
        : undefined,
      etag: form.dataset.etag || undefined,
    };

        try {
      let saved: any;
      if (single) saved = await api(`/${section}`, { method: 'PUT', json: payload });
      else if (id) saved = await api(`/${section}/${id}`, { method: 'PUT', json: payload });
      else saved = await api(`/${section}`, { method: 'POST', json: payload });

      toast(savedNote(saved, `${cfg.label} saved to your local files.`));


      // Clear only this tab's draft after a successful save.
      clearTabDraft(section);

      toast(`${cfg.label} saved to your local files.`);

      await refresh();

      if (single) {
        showEditor(items[0] ?? null);
      } else {
        history.replaceState(null, '', location.pathname);
        showList();
      }
    } catch (err: any) {
      if (err.errors) {
        showErrors(form, err.errors);
      } else {
        toast(err.message, 'error');
      }

      button.disabled = false;
      button.textContent = 'Save';
    }
  });

  load();
}

// ---------- media library ----------

function mediaApp(app: HTMLElement, categories: string[]) {
  let media: MediaItem[] = [];
  let cat = '';
  let q = '';

  const toBase64 = (blob: Blob) =>
    new Promise<string>((resolve, reject) => {
      const r = new FileReader();

      r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
      r.onerror = () => reject(new Error('Could not read the file.'));

      r.readAsDataURL(blob);
    });

  // Shrinks big photos to 1600px wide before upload (also removes hidden location data).
  async function prepare(file: File) {
    let blob: Blob = file;

    if (/^image\/(png|jpeg|webp)$/.test(file.type)) {
      try {
        const bmp = await createImageBitmap(file);

        if (bmp.width > 1600) {
          const canvas = document.createElement('canvas');

          canvas.width = 1600;
          canvas.height = Math.round(
            bmp.height * (1600 / bmp.width),
          );

          canvas
            .getContext('2d')!
            .drawImage(bmp, 0, 0, canvas.width, canvas.height);

          const out = await new Promise<Blob | null>((r) =>
            canvas.toBlob(r, file.type, 0.85),
          );

          if (out && out.size < file.size) {
            blob = out;
          }
        }
      } catch {}
    }

    return toBase64(blob);
  }

  async function refresh() {
    media = await api('/media');
  }

  function render() {
    const rows = media.filter(
      (m) =>
        (!cat || m.category === cat) &&
        (!q || m.name.includes(q.toLowerCase())),
    );

    app.querySelector('#grid')!.innerHTML = rows.length
      ? rows
          .map(
            (m) => `<div class="media-card">${thumb(m)}<span class="name">${esc(m.name)}</span>
          <span class="sub">${esc(m.category)} · ${(m.size / 1024).toFixed(0)} KB</span>
          <span class="row-actions" style="justify-content:flex-start;flex-wrap:wrap">
            <button class="btn btn-ghost sm" data-act="copy" data-path="${esc(m.path)}">Copy path</button>
            <button class="btn btn-ghost sm" data-act="rename" data-cat="${esc(m.category)}" data-name="${esc(m.name)}">Rename</button>
            <button class="btn btn-ghost sm" data-act="delete" data-cat="${esc(m.category)}" data-name="${esc(m.name)}">Delete</button></span></div>`,
          )
          .join('')
      : '<div class="state" style="grid-column:1/-1"><div class="ico" aria-hidden="true">+</div><h3>No files here yet</h3><p>Upload an image or PDF above.</p></div>';
  }

  app.innerHTML = `
    <div class="page-head"><div><h2>Media Library</h2><p>PNG, JPG, WebP, GIF, and PDF files up to 5 MB. Large photos are shrunk to 1600px wide automatically.</p></div></div>
    <section class="card">
      <form class="upload" id="upload">
        <div><label for="up-cat">Folder</label><select id="up-cat">${categories.map((c) => `<option>${esc(c)}</option>`).join('')}</select></div>
        <div><label for="up-file">Files</label><input id="up-file" type="file" multiple accept=".png,.jpg,.jpeg,.webp,.gif,.pdf" required></div>
        <button class="btn btn-primary sm" type="submit">Upload</button>
      </form>
      <div class="toolbar">
        <label class="sr-only" for="mq">Search files</label><input id="mq" type="search" placeholder="Search files…">
        <label class="sr-only" for="mc">Filter by folder</label><select id="mc"><option value="">All folders</option>${categories.map((c) => `<option>${esc(c)}</option>`).join('')}</select>
      </div>
      <div class="media-grid" id="grid"></div>
    </section>
    <p class="stat-hint">Files are saved in <code>public/media/</code>. Renaming or deleting is blocked while a file is used in your content.</p>`;

  app.querySelector('#mq')!.addEventListener('input', (e) => {
    q = (e.target as HTMLInputElement).value;
    render();
  });

  app.querySelector('#mc')!.addEventListener('change', (e) => {
    cat = (e.target as HTMLSelectElement).value;
    render();
  });

  app.querySelector('#upload')!.addEventListener('submit', async (e) => {
    e.preventDefault();

    const input = app.querySelector<HTMLInputElement>('#up-file')!;
    const category = app.querySelector<HTMLSelectElement>('#up-cat')!.value;

    const button = (e.target as HTMLFormElement).querySelector<HTMLButtonElement>(
      'button',
    )!;

    button.disabled = true;
    button.textContent = 'Uploading…';

    for (const file of Array.from(input.files ?? [])) {
      try {
        const data = await prepare(file);

        const saved = await api('/media', {
          method: 'POST',
          json: {
            category,
            filename: file.name,
            data,
          },
        });

        toast(`Uploaded ${saved.name}`);
      } catch (err) {
        toast(`${file.name}: ${(err as Error).message}`, 'error');
      }
    }

    input.value = '';
    button.disabled = false;
    button.textContent = 'Upload';

    await refresh();
    render();
  });

  app.addEventListener('click', async (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');

    if (!btn) return;

    const {
      cat: c = '',
      name = '',
      path = '',
    } = btn.dataset;

    try {
      if (btn.dataset.act === 'copy') {
        await navigator.clipboard.writeText(path);
        toast('Path copied.');
      } else if (btn.dataset.act === 'rename') {
        const next = await promptDialog(
          'Rename file',
          'New file name',
          name,
        );

        if (!next || next === name) return;

        await api('/media', {
          method: 'PATCH',
          json: {
            category: c,
            name,
            newName: next,
          },
        });

        toast('Renamed.');
        await refresh();
        render();
      } else if (btn.dataset.act === 'delete') {
        if (
          !(await confirmDialog(
            `Delete ${name}?`,
            'This permanently removes the file from public/media.',
          ))
        ) {
          return;
        }

        await api(
          `/media?category=${encodeURIComponent(c)}&name=${encodeURIComponent(name)}`,
          {
            method: 'DELETE',
            json: {},
          },
        );

        toast('Deleted.');
        await refresh();
        render();
      }
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  });

  refresh()
    .then(render)
    .catch((err) => toast((err as Error).message, 'error'));
}
