// Portfolio Studio: Website Sections builder (works only while `npm run dev` is running).
import { esc, api, toast, openDialog, confirmDialog, nice, pickMedia, savedNote } from './studio-ui';
import { renderSection } from '../lib/section-render';
import { TEMPLATES, BLOCK_DEFS, ICON_OPTIONS, type BlockField } from '../lib/section-templates';
import { LAYOUTS, LAYOUT_LABELS, BACKGROUNDS, ACCENTS, BLOCK_TYPES } from '../lib/section-shared';


interface Sec {
  id: string;
  data: Record<string, any>;
  valid?: boolean;
  etag?: string;
}

const STATUS: Record<string, string> = { draft: 'Draft', review: 'Ready for review', published: 'Published' };
const BG_LABELS: Record<string, string> = { default: 'Default (warm white)', lavender: 'Lavender', pink: 'Soft pink', sky: 'Sky blue', white: 'White' };
const ACCENT_LABELS: Record<string, string> = { primary: 'Purple', pink: 'Pink', sky: 'Sky blue' };
const NOTE = 'Saved changes go to your local content files. Commit and push to publish them until automatic publishing arrives in Phase 11.';
const LOADING = '<div class="state" role="status" aria-busy="true"><div class="skeleton" aria-hidden="true"><div class="sk"></div><div class="sk w80"></div><div class="sk w60"></div></div><p>Loading…</p></div>';
const templateLabel = (id: string) => TEMPLATES.find((t) => t.id === id)?.label ?? id;

// Drag-and-drop. Rows only become draggable while their handle is held.
function sortable(container: HTMLElement, rowSel: string, onChange: () => void) {
  let dragging: HTMLElement | null = null;
  const reset = () => container.querySelectorAll<HTMLElement>(rowSel).forEach((r) => (r.draggable = false));
  container.addEventListener('mousedown', (e) => {
    const handle = (e.target as HTMLElement).closest('.drag-handle');
    if (handle) handle.closest<HTMLElement>(rowSel)!.draggable = true;
  });
  container.addEventListener('mouseup', reset);
  container.addEventListener('dragstart', (e) => {
    dragging = (e.target as HTMLElement).closest<HTMLElement>(rowSel);
    if (!dragging) return;
    e.dataTransfer!.effectAllowed = 'move';
    e.dataTransfer!.setData('text/plain', '');
    dragging.classList.add('dragging');
  });
  container.addEventListener('dragover', (e) => {
    if (!dragging) return;
    e.preventDefault();
    const over = (e.target as HTMLElement).closest<HTMLElement>(rowSel);
    if (!over || over === dragging || over.parentElement !== dragging.parentElement) return;
    const box = over.getBoundingClientRect();
    over.parentElement!.insertBefore(dragging, e.clientY > box.top + box.height / 2 ? over.nextSibling : over);
  });
  container.addEventListener('dragend', () => {
    if (!dragging) return;
    dragging.classList.remove('dragging');
    dragging = null;
    reset();
    onChange();
  });
}

const root = document.getElementById('sections-app');
if (root) boot(root);

async function boot(app: HTMLElement) {
  try {
    await api('/ping');
  } catch {
    app.innerHTML = '<div class="state error" role="alert"><div class="ico" aria-hidden="true">!</div><h3>Editing isn’t available here</h3><p>The section builder works only on your own computer while <code>npm run dev</code> is running. Online editing arrives with login and publishing (Phases 7 and 11).</p></div>';
    return;
  }
  init(app);
}

function init(app: HTMLElement) {
  let items: Sec[] = [];
  let editing: {
    id: string | null;
    template: string;
    order: number;
    wasStatus: string;
    etag?: string;
  } | null = null;
  let previewTimer = 0;

  const sorted = () => [...items].sort((a, b) => (a.data.order ?? 0) - (b.data.order ?? 0) || a.id.localeCompare(b.id));
  const refresh = async () => { items = await api('/sections'); };

  async function load() {
    app.innerHTML = LOADING;
    try { await refresh(); } catch (e) {
      app.innerHTML = `<div class="state error" role="alert"><div class="ico" aria-hidden="true">!</div><h3>Couldn’t load sections</h3><p>${esc((e as Error).message)}</p><button class="btn btn-ghost sm" data-act="retry">Try again</button></div>`;
      return;
    }
    showList();
    if (location.hash === '#new') showPicker();
  }

  // ---------- list ----------
  function rowHtml(it: Sec) {
    const d = it.data;
    const st = d.status ?? 'draft';
    const live = st === 'published' && d.visible !== false;
    const where = d.ownPage ? `/sections/${it.id}` : `/#section-${it.id}`;
    const id = esc(it.id);
    const name = esc(d.title ?? it.id);
    return `<li class="sec-row" data-id="${id}">
      <button type="button" class="icon-btn drag-handle" aria-label="Drag to reorder ${name}" title="Drag to reorder">⠿</button>
      <div class="sec-main"><strong>${name}</strong><span class="sub">${esc(templateLabel(d.template))}${d.ownPage ? ' · Own page' : ''}</span></div>
      <span class="badge ${esc(st)}">${esc(STATUS[st] ?? st)}</span>
      ${d.visible === false ? '<span class="badge hidden">Hidden</span>' : ''}
      ${it.valid === false ? '<span class="badge draft" title="This file has errors. Open it to fix them.">Needs fixing</span>' : ''}
      <div class="sec-actions">
        <button class="btn btn-ghost sm" data-act="up" data-id="${id}" aria-label="Move ${name} up">↑</button>
        <button class="btn btn-ghost sm" data-act="down" data-id="${id}" aria-label="Move ${name} down">↓</button>
        <button class="btn btn-ghost sm" data-act="edit" data-id="${id}">Edit</button>
        <button class="btn btn-ghost sm" data-act="preview" data-id="${id}">Preview</button>
        <button class="btn btn-ghost sm" data-act="toggle" data-id="${id}">${d.visible === false ? 'Show' : 'Hide'}</button>
        <button class="btn btn-ghost sm" data-act="dup" data-id="${id}">Duplicate</button>
        <button class="btn btn-ghost sm" data-act="delete" data-id="${id}">Delete</button>
        ${live ? `<a class="btn btn-ghost sm" href="${esc(where)}" target="_blank" rel="noopener">View on site</a>` : ''}
      </div></li>`;
  }

  function showList() {
    editing = null;
    const rows = sorted();
    app.innerHTML = `
      <div class="page-head"><div><h2>Website Sections</h2>
        <p>Drag rows (or use the arrows) to change the order. Published sections appear on the home page after Certificates.</p></div>
        <button class="btn btn-primary sm" type="button" data-act="new">+ New section</button></div>
      <section class="card">${rows.length
        ? `<ul class="sec-list" id="sec-list">${rows.map(rowHtml).join('')}</ul>`
        : '<div class="state"><div class="ico" aria-hidden="true">+</div><h3>No sections yet</h3><p>Create your first one from a template.</p></div>'}
      </section>
      <p class="stat-hint">${NOTE}</p>`;
    const list = app.querySelector<HTMLElement>('#sec-list');
    if (list) sortable(list, '.sec-row', () => saveOrder([...list.querySelectorAll<HTMLElement>('.sec-row')].map((r) => r.dataset.id!)));
  }

  async function saveOrder(ids: string[]) {
    try {
      await api('/sections/reorder', { method: 'POST', json: { ids } });
      toast('Order saved to your local files.');
    } catch (e) { toast((e as Error).message, 'error'); }
    await refresh().catch(() => {});
    showList();
  }

  function showPicker() {
    app.innerHTML = `
      <div class="page-head"><div><h2>Choose a template</h2><p>You can change everything afterwards.</p></div>
        <button class="btn btn-ghost sm" type="button" data-act="back">Cancel</button></div>
      <div class="tpl-grid">${TEMPLATES.map((t) => `<button type="button" class="card tpl-card" data-act="tpl" data-id="${t.id}"><strong>${esc(t.label)}</strong><span>${esc(t.description)}</span><span class="tag">${esc(LAYOUT_LABELS[t.layout])}</span></button>`).join('')}</div>`;
  }

  // ---------- editor ----------
  const selectHtml = (name: string, label: string, options: readonly string[], value: string, labels: Record<string, string> = {}, help = '') =>
    `<div class="field"><label for="s-${name}">${esc(label)}</label><select id="s-${name}" name="${name}">${options.map((o) => `<option value="${esc(o)}"${o === value ? ' selected' : ''}>${esc(labels[o] ?? o)}</option>`).join('')}</select>${help ? `<p class="help">${esc(help)}</p>` : ''}</div>`;
  const checkHtml = (name: string, label: string, checked: boolean, help = '') =>
    `<div class="field"><label class="check" for="s-${name}"><input type="checkbox" id="s-${name}" name="${name}"${checked ? ' checked' : ''}> ${esc(label)}</label>${help ? `<p class="help">${esc(help)}</p>` : ''}</div>`;

  function blockField(f: BlockField, value: any, uid: string) {
    const id = `${uid}-${f.key}`;
    const label = `<label for="${id}">${esc(f.label)}${f.required ? ' <span class="req" aria-hidden="true">*</span>' : ''}</label>`;
    const help = f.help ? `<p class="help">${esc(f.help)}</p>` : '';
    if (f.type === 'textarea') return `<div class="field">${label}<textarea id="${id}" data-f="${f.key}" rows="4">${esc(value)}</textarea>${help}</div>`;
    if (f.type === 'select' || f.type === 'icon') {
      const opts: readonly string[] = f.type === 'icon' ? ICON_OPTIONS : f.options!;
      const cur = value ?? opts[0];
      return `<div class="field">${label}<select id="${id}" data-f="${f.key}">${opts.map((o) => `<option value="${esc(o)}"${o === cur ? ' selected' : ''}>${esc(o || 'None')}</option>`).join('')}</select></div>`;
    }
    if (f.type === 'image') return `<div class="field">${label}<div class="picker"><input type="text" id="${id}" data-f="${f.key}" value="${esc(value)}" placeholder="/media/…"><button type="button" class="btn btn-ghost sm" data-act="pick" data-target="${id}">Choose</button></div>${help}</div>`;
    return `<div class="field">${label}<input type="text" id="${id}" data-f="${f.key}" value="${esc(value)}"${f.type === 'link' ? ' placeholder="https://… or /page or #anchor"' : ''}>${help}</div>`;
  }

  function blockHtml(b: Record<string, any>) {
    const def = BLOCK_DEFS[b.type];
    if (!def) return '';
    const uid = `b${Math.random().toString(36).slice(2, 9)}`;
    return `<div class="block" data-type="${esc(b.type)}">
      <div class="block-head">
        <button type="button" class="icon-btn drag-handle" aria-label="Drag block" title="Drag to reorder">⠿</button>
        <strong>${esc(def.label)}</strong>
        <span class="block-tools">
          <button type="button" class="icon-btn" data-act="b-up" aria-label="Move block up">↑</button>
          <button type="button" class="icon-btn" data-act="b-down" aria-label="Move block down">↓</button>
          <button type="button" class="icon-btn" data-act="b-del" aria-label="Remove block">✕</button>
        </span></div>
      <div class="block-body">${def.fields.map((f) => blockField(f, b[f.key], uid)).join('')}</div></div>`;
  }

  function openEditor(item: Sec | null, templateId?: string) {
    const tpl = TEMPLATES.find((t) => t.id === templateId);
    const d: Record<string, any> = item
      ? item.data
      : {
          template: tpl!.id, title: tpl!.label, layout: tpl!.layout, columns: tpl!.columns ?? 3,
          align: 'left', imageSide: 'right', background: 'default', accent: 'primary',
          ownPage: false, visible: true, status: 'draft', blocks: structuredClone(tpl!.blocks),
        };
    const maxOrder = Math.max(0, ...items.map((i) => i.data.order ?? 0));
    editing = {
      id: item?.id ?? null,
      template: d.template,
      order: item ? (d.order ?? 0) : maxOrder + 10,
      wasStatus: item ? (d.status ?? 'draft') : '',
      etag: item?.etag,
    };
    app.innerHTML = `
      <div class="page-head"><div><h2>${item ? 'Edit' : 'New'} section</h2><p>Template: ${esc(templateLabel(d.template))}. Fields marked * are required.</p></div>
        <button class="btn btn-ghost sm" type="button" data-act="back">Back to sections</button></div>
      <div class="sec-editor">
        <form class="card form" id="sec-form" data-id="${esc(item?.id ?? '')}">
          <div class="error-summary" hidden tabindex="-1" role="alert"></div>
          <div class="field"><label for="s-title">Section title <span class="req" aria-hidden="true">*</span></label>
            <input type="text" id="s-title" name="title" required value="${esc(d.title)}"><p class="field-error" id="s-title-err"></p></div>
          <div class="field"><label for="s-description">Short description</label>
            <textarea id="s-description" name="description" rows="2">${esc(d.description)}</textarea></div>
          ${selectHtml('layout', 'Layout', LAYOUTS, d.layout, LAYOUT_LABELS)}
          ${selectHtml('columns', 'Columns (for grids and galleries)', ['2', '3', '4'], String(d.columns ?? 3))}
          ${selectHtml('align', 'Heading alignment', ['left', 'center'], d.align ?? 'left')}
          ${selectHtml('imageSide', 'Image side (text and image layout)', ['left', 'right'], d.imageSide ?? 'right')}
          ${selectHtml('background', 'Background', BACKGROUNDS, d.background ?? 'default', BG_LABELS)}
          ${selectHtml('accent', 'Accent color', ACCENTS, d.accent ?? 'primary', ACCENT_LABELS)}
          ${checkHtml('ownPage', 'Show on its own page instead of the home page', !!d.ownPage, item ? `Own-page address: /sections/${item.id}` : 'The address is made from the title when you save.')}
          ${checkHtml('visible', 'Visible on the website', d.visible !== false)}
          ${selectHtml('status', 'Publishing status', ['draft', 'review', 'published'], d.status ?? 'draft', STATUS, 'Only “published” and visible sections appear on the site.')}
          <div class="field"><span class="label-text">Content blocks</span>
            <div id="blocks" class="blocks">${(d.blocks ?? []).map(blockHtml).join('')}</div>
            <div class="add-block"><label class="sr-only" for="add-type">Block type</label>
              <select id="add-type">${BLOCK_TYPES.map((t) => `<option value="${t}">${esc(BLOCK_DEFS[t].label)}</option>`).join('')}</select>
              <button type="button" class="btn btn-ghost sm" data-act="add-block">+ Add block</button></div></div>
          <div class="form-actions"><button class="btn btn-primary" type="submit">Save</button>
            <button class="btn btn-ghost" type="button" data-act="back">Cancel</button></div>
        </form>
        <aside class="card preview-pane" aria-label="Live preview"><h3>Live preview</h3>
          <div class="preview-surface" id="preview"></div>
          <p class="stat-hint">Updates as you type. Nothing is saved until you press Save.</p></aside>
      </div>
      <p class="stat-hint">${NOTE}</p>`;
    sortable(app.querySelector<HTMLElement>('#blocks')!, '.block', updatePreview);
    updatePreview();
    window.scrollTo({ top: 0 });
  }

  function collect(): Record<string, any> {
    const form = app.querySelector<HTMLFormElement>('#sec-form')!;
    const f = (n: string) => form.elements.namedItem(n) as HTMLInputElement;
    return {
      title: f('title').value.trim(),
      description: f('description').value.trim(),
      template: editing!.template,
      layout: f('layout').value,
      columns: Number(f('columns').value),
      align: f('align').value,
      imageSide: f('imageSide').value,
      background: f('background').value,
      accent: f('accent').value,
      ownPage: f('ownPage').checked,
      visible: f('visible').checked,
      status: f('status').value,
      order: editing!.order,
      blocks: [...form.querySelectorAll<HTMLElement>('.block')].map((b) => {
        const o: Record<string, any> = { type: b.dataset.type };
        b.querySelectorAll<HTMLInputElement>('[data-f]').forEach((el) => { o[el.dataset.f!] = el.value.trim(); });
        return o;
      }),
    };
  }

  function updatePreview() {
    const el = app.querySelector('#preview');
    if (el) el.innerHTML = renderSection(collect() as any);
  }

  function showErrors(form: HTMLFormElement, errors: { path: string; message: string }[]) {
    const blocks = [...form.querySelectorAll<HTMLElement>('.block')];
    const lines = errors.map((er) => {
      const p = er.path.split('.');
      if (p[0] === 'blocks' && p[1] !== undefined) {
        const label = BLOCK_DEFS[blocks[Number(p[1])]?.dataset.type ?? '']?.label ?? 'Block';
        return `Block ${Number(p[1]) + 1} (${label})${p[2] ? `, ${p[2]}` : ''}: ${nice(er.message)}`;
      }
      return `${p[0]}: ${nice(er.message)}`;
    });
    const box = form.querySelector<HTMLElement>('.error-summary')!;
    box.innerHTML = `<strong>Please fix ${lines.length} problem${lines.length > 1 ? 's' : ''}:</strong><ul>${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`;
    box.hidden = false;
    box.focus();
    for (const er of errors) {
      const slot = form.querySelector(`#s-${CSS.escape(er.path.split('.')[0])}-err`);
      if (slot) slot.textContent = nice(er.message);
    }
  }

  // ---------- actions ----------
  async function move(id: string, delta: number) {
    const ids = sorted().map((i) => i.id);
    const from = ids.indexOf(id);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= ids.length) return;
    [ids[from], ids[to]] = [ids[to], ids[from]];
    await saveOrder(ids);
  }

  app.addEventListener('click', async (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!btn) return;
    const id = btn.dataset.id ?? '';
    const item = items.find((i) => i.id === id);
    try {
      switch (btn.dataset.act) {
        case 'retry': load(); break;
        case 'new': showPicker(); break;
        case 'tpl': openEditor(null, id); break;
        case 'back': history.replaceState(null, '', location.pathname); showList(); break;
        case 'edit': if (item) openEditor(item); break;
        case 'up': await move(id, -1); break;
        case 'down': await move(id, 1); break;
        case 'preview':
          if (item) await openDialog(`<div class="preview-surface">${renderSection(item.data as any)}</div><div class="modal-actions"><button value="" class="btn btn-ghost sm">Close</button></div>`, true);
          break;
        case 'toggle':
          if (item) {
            const next = item.data.visible === false;
            await api(`/sections/${id}`, {
              method: 'PUT',
              json: { data: { ...item.data, visible: next }, etag: item.etag },
            });
            toast(next ? 'Section is visible again.' : 'Section hidden from the website.');
            await refresh(); showList();
          }
          break;
        case 'dup':
          if (item) {
            const maxOrder = Math.max(0, ...items.map((i) => i.data.order ?? 0));
            await api('/sections', { method: 'POST', json: { data: { ...item.data, title: `Copy of ${item.data.title}`, status: 'draft', order: maxOrder + 10 } } });
            toast('Duplicated as a draft.');
            await refresh(); showList();
          }
          break;
        case 'delete':
          if (item && (await confirmDialog(`Delete “${item.data.title ?? id}”?`, 'This removes the file from your content folder. If it is committed in git, you can restore it from history.'))) {
            await api(`/sections/${id}`, { method: 'DELETE' });
            toast('Section deleted from your local files.');
            await refresh(); showList();
          }
          break;
        case 'add-block': {
          const type = app.querySelector<HTMLSelectElement>('#add-type')!.value;
          const blocks = app.querySelector<HTMLElement>('#blocks')!;
          blocks.insertAdjacentHTML('beforeend', blockHtml({ type }));
          blocks.lastElementChild?.querySelector<HTMLElement>('input, textarea, select')?.focus();
          updatePreview();
          break;
        }
        case 'b-up': { const b = btn.closest<HTMLElement>('.block')!; b.previousElementSibling?.before(b); btn.focus(); updatePreview(); break; }
        case 'b-down': { const b = btn.closest<HTMLElement>('.block')!; b.nextElementSibling?.after(b); btn.focus(); updatePreview(); break; }
        case 'b-del': btn.closest('.block')!.remove(); updatePreview(); break;
        case 'pick': {
          const picked = await pickMedia('image');
          if (picked) {
            const input = document.getElementById(btn.dataset.target!) as HTMLInputElement;
            input.value = picked;
            input.dispatchEvent(new Event('input', { bubbles: true }));
          }
          break;
        }
      }
    } catch (err) { toast((err as Error).message, 'error'); }
  });

  const schedule = (e: Event) => {
    if (!(e.target as HTMLElement).closest('#sec-form')) return;
    clearTimeout(previewTimer);
    previewTimer = window.setTimeout(updatePreview, 150);
  };
  app.addEventListener('input', schedule);
  app.addEventListener('change', schedule);

  app.addEventListener('submit', async (e) => {
    const form = e.target as HTMLFormElement;
    if (form.id !== 'sec-form' || !editing) return;
    e.preventDefault();
    form.querySelector<HTMLElement>('.error-summary')!.hidden = true;
    form.querySelectorAll('.field-error').forEach((el) => (el.textContent = ''));

    const data = collect();
    if (data.status === 'published' && editing.wasStatus !== 'published') {
      const ok = await confirmDialog('Publish this section?', 'It will appear on your website (on localhost now, and online once you commit and push).', 'Publish');
      if (!ok) return;
    }
    const button = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    button.disabled = true;
    button.textContent = 'Saving…';
    try {
      if (editing.id) {
        await api(`/sections/${editing.id}`, {
          method: 'PUT',
          json: { data, etag: editing.etag },
        });
}
      else await api('/sections', { method: 'POST', json: { data } });
      toast('Section saved to your local files.');
      history.replaceState(null, '', location.pathname);
      await refresh();
      showList();
    } catch (err: any) {
      if (err.errors) showErrors(form, err.errors);
      else toast(err.message, 'error');
      button.disabled = false;
      button.textContent = 'Save';
    }
  });

  load();
}