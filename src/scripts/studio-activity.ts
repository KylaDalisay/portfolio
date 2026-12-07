// Portfolio Studio: Activity History. Needs the sign-in backend.
import { esc, call } from './studio-ui';
import { actionLabel, fmtTime } from './activity-labels';

interface Item { id: number; actor_login: string | null; action: string; target: string | null; detail: string | null; created_at: string }

const PAGE_SIZE = 50;
const CATEGORIES: [string, string][] = [
  ['', 'All activity'], ['auth', 'Sign-ins'], ['content', 'Content'], ['sections', 'Sections'],
  ['media', 'Media'], ['accounts', 'Accounts and invitations'], ['messages', 'Messages'],
];
const LOADING = '<div class="state" role="status" aria-busy="true"><div class="skeleton" aria-hidden="true"><div class="sk"></div><div class="sk w80"></div><div class="sk w60"></div></div><p>Loading…</p></div>';

const root = document.getElementById('activity-app');
if (root) start(root);

function start(app: HTMLElement) {
  let category = '';
  let actor = '';
  let items: Item[] = [];
  let actors: string[] = [];
  let hasMore = false;

  async function fetchPage(reset: boolean) {
    const before = reset || !items.length ? '' : `&before=${items[items.length - 1].id}`;
    const data = await call(`/api/activity?limit=${PAGE_SIZE}&category=${encodeURIComponent(category)}&actor=${encodeURIComponent(actor)}${before}`);
    items = reset ? data.items : [...items, ...data.items];
    hasMore = data.hasMore;
    actors = data.actors;
  }

  function problem(e: any) {
    if (e.status === 401) { location.href = '/studio/login'; return; }
    const msg = e.status === 403 ? 'Your role does not include activity history.'
      : 'Activity history needs the sign-in backend. Start the site with npm run dev:auth and open http://localhost:8788/studio/activity.';
    app.innerHTML = `<div class="state error" role="alert"><div class="ico" aria-hidden="true">!</div><h3>Activity isn’t available</h3><p>${esc(msg)}</p><button class="btn btn-ghost sm" data-act="retry">Try again</button></div>`;
  }

  function render() {
    app.innerHTML = `
      <div class="page-head"><div><h2>Activity History</h2><p>Important actions, newest first. It never records passwords, tokens, or message contents.</p></div></div>
      <section class="card">
        <div class="toolbar">
          <label class="sr-only" for="f-cat">Type of activity</label>
          <select id="f-cat">${CATEGORIES.map(([v, l]) => `<option value="${v}"${v === category ? ' selected' : ''}>${l}</option>`).join('')}</select>
          <label class="sr-only" for="f-actor">Person</label>
          <select id="f-actor"><option value="">Everyone</option>${actors.map((a) => `<option value="${esc(a)}"${a === actor ? ' selected' : ''}>${esc(a)}</option>`).join('')}</select>
        </div>
        ${items.length ? `<div class="table-wrap"><table><thead><tr><th>When</th><th>Who</th><th>What</th><th>Affected</th></tr></thead><tbody>
          ${items.map((i) => `<tr><td>${esc(fmtTime(i.created_at))}</td><td>${esc(i.actor_login ?? 'System')}</td>
            <td>${esc(actionLabel(i.action))}${i.detail ? `<span class="msg-preview">${esc(i.detail)}</span>` : ''}</td><td>${esc(i.target ?? '')}</td></tr>`).join('')}
        </tbody></table></div>${hasMore ? '<div class="form-actions" style="margin-top:1rem"><button class="btn btn-ghost sm" data-act="more">Load more</button></div>' : ''}`
        : '<div class="state"><div class="ico" aria-hidden="true">✓</div><h3>No activity found</h3><p>Nothing matches these filters yet.</p></div>'}
      </section>`;
  }

  async function reload() {
    app.innerHTML = LOADING;
    try { await fetchPage(true); render(); } catch (e) { problem(e); }
  }

  app.addEventListener('change', (e) => {
    const t = e.target as HTMLSelectElement;
    if (t.id === 'f-cat') { category = t.value; reload(); }
    if (t.id === 'f-actor') { actor = t.value; reload(); }
  });
  app.addEventListener('click', async (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!btn) return;
    if (btn.dataset.act === 'retry') reload();
    if (btn.dataset.act === 'more') { try { await fetchPage(false); render(); } catch (err) { problem(err); } }
  });

  reload();
}