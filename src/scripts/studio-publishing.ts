// Portfolio Studio: Publishing. Shows whether changes are really live.
import { esc, call } from './studio-ui';

interface Commit { sha: string; message: string; author: string | null; date: string | null; url: string; skipped: boolean }
interface Status {
  state: 'up_to_date' | 'deploying' | 'waiting' | 'finishing' | 'failed' | 'unknown';
  live: string | null; latest: Commit; deployable: Commit; url: string | null; commits: Commit[];
}

const short = (s?: string | null) => (s ? s.slice(0, 7) : 'unknown');
const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : '');
const LOADING = '<div class="state" role="status" aria-busy="true"><div class="skeleton" aria-hidden="true"><div class="sk"></div><div class="sk w80"></div><div class="sk w60"></div></div><p>Checking…</p></div>';
const PENDING = ['deploying', 'waiting', 'finishing'];
const QUEUE: [string, string, string][] = [
  ['projects', 'Projects', 'title'], ['experience', 'Experience', 'position'],
  ['certificates', 'Certificates', 'title'], ['sections', 'Website sections', 'title'],
];

const root = document.getElementById('publishing-app');
if (root) start(root);

function start(app: HTMLElement) {
  let timer = 0;
  let polls = 0;

  function banner(s: Status) {
    const c = short(s.deployable.sha);
    const link = s.url ? ` <a href="${esc(s.url)}" target="_blank" rel="noopener">Open the build details</a>` : '';
    switch (s.state) {
      case 'up_to_date': return ['ok', 'The live site is up to date', `It is serving commit ${c}. Everything you published is online.`];
      case 'deploying': return ['work', 'Deploying…', `Cloudflare is building commit ${c}. Your live site keeps serving the previous version until it finishes.${link}`];
      case 'waiting': return ['work', 'Waiting for Cloudflare to start', `Commit ${c} was saved. Cloudflare usually starts building within a minute.`];
      case 'finishing': return ['work', 'Build finished, switching over', `Cloudflare finished building commit ${c}. Waiting for the live site to start serving it.${link}`];
      case 'failed': return ['bad', 'The deployment failed', `Commit ${c} did not build. Your live site is still serving the previous version.${link} Fix the problem and save again.`];
      default: return ['warn', 'Can’t confirm the deployment', `Commit ${c} is not live yet and no build was found. Check your Cloudflare Pages project, and make sure the Git connection is active.${link}`];
    }
  }

  async function queue(): Promise<string> {
    const lines: string[] = [];
    for (const [col, label, titleKey] of QUEUE) {
      try {
        const items: any[] = await call(`/__studio/api/${col}`);
        const review = items.filter((i) => i.data?.status === 'review');
        if (review.length) lines.push(`<li><strong>${esc(label)}</strong>: ${review.map((i) => esc(i.data?.[titleKey] ?? i.id)).join(', ')} <a href="/studio/${col}">Open</a></li>`);
      } catch { /* a collection that fails to load is skipped */ }
    }
    return lines.length ? `<ul class="activity-list">${lines.join('')}</ul>` : '<p class="empty">Nothing is waiting for review.</p>';
  }

  async function load() {
    clearTimeout(timer);
    let s: Status;
    try { s = await call('/api/publishing/status'); }
    catch (e: any) {
      if (e.status === 401) { location.href = '/studio/login'; return; }
      const msg = e.status === 501 || e.status === 404
        ? 'Publishing status works on the deployed Studio. While developing locally, publish with git add, commit, and push.'
        : e.status === 403 ? 'Your role does not include publishing.' : e.message;
      app.innerHTML = `<div class="state error" role="alert"><div class="ico" aria-hidden="true">!</div><h3>Publishing status isn’t available</h3><p>${esc(msg)}</p></div>`;
      return;
    }

    const [cls, title, text] = banner(s);
    const pending = PENDING.includes(s.state);
    app.innerHTML = `
      <div class="page-head"><div><h2>Publishing</h2><p>Changes are saved to GitHub, then Cloudflare builds and deploys them.</p></div>
        <button class="btn btn-ghost sm" data-act="refresh" type="button">Check again</button></div>
      <section class="pub-banner ${cls}" role="status"><h3>${esc(title)}</h3><p>${text}</p>
        ${pending && polls >= 90 ? '<p>This is taking longer than usual. Open your Cloudflare Pages project to see the build log.</p>' : ''}</section>
      <div class="note-box" style="margin-top:1.25rem">
        <strong>How it works.</strong> Saving a draft or “Ready for review” never deploys anything. Setting something to <em>Published</em>, unpublishing it, or editing a published entry creates a deployment.
        “Live” means the website is really serving your newest deployable commit, which is checked here, not assumed.
      </div>
      <div class="two" style="margin-top:1.25rem">
        <section class="card"><h3>Ready for review</h3><div id="queue">${LOADING}</div></section>
        <section class="card"><h3>Recent commits</h3><div class="table-wrap"><table><thead><tr><th>Commit</th><th>Change</th><th>When</th></tr></thead><tbody>
          ${s.commits.map((c) => `<tr><td><a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(short(c.sha))}</a>${c.sha === s.live ? ' <span class="badge published">Live</span>' : ''}</td>
            <td>${esc(c.message)}${c.skipped ? ' <span class="badge draft">Not deployed</span>' : ''}<span class="msg-preview">${esc(c.author ?? '')}</span></td><td>${esc(fmt(c.date))}</td></tr>`).join('')}
        </tbody></table></div></section>
      </div>`;
    queue().then((html) => { const q = document.getElementById('queue'); if (q) q.innerHTML = html; });

    if (pending && polls < 90) { polls++; timer = window.setTimeout(load, 10_000); }
  }

  app.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('[data-act="refresh"]')) { polls = 0; app.innerHTML = LOADING; load(); }
  });
  app.innerHTML = LOADING;
  load();
}