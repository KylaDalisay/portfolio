// Portfolio Studio: Contact Inbox. Needs the sign-in backend.
import { esc, call, toast, confirmDialog } from './studio-ui';

interface Msg {
  id: number; sender_name: string; sender_email: string; subject: string;
  preview?: string; body?: string; is_read: number; archived: number; created_at: string;
}
interface Counts { unread: number; inbox: number; archived: number }

const LOADING = '<div class="state" role="status" aria-busy="true"><div class="skeleton" aria-hidden="true"><div class="sk"></div><div class="sk w80"></div><div class="sk w60"></div></div><p>Loading…</p></div>';
const fmt = (iso: string) => new Date(iso).toLocaleString();

const root = document.getElementById('inbox-app');
if (root) start(root);

function start(app: HTMLElement) {
  let tab: 'inbox' | 'archived' = 'inbox';

  function problem(e: any) {
    if (e.status === 401) { location.href = '/studio/login'; return; }
    const msg = e.status === 403
      ? 'Your role does not include the inbox.'
      : e.status === 404
        ? 'The inbox needs the sign-in backend. Start the site with npm run dev:auth and open http://localhost:8788/studio/inbox.'
        : e.message;
    app.innerHTML = `<div class="state error" role="alert"><div class="ico" aria-hidden="true">!</div><h3>The inbox isn’t available</h3><p>${esc(msg)}</p><button class="btn btn-ghost sm" data-act="retry">Try again</button></div>`;
  }

  async function showList() {
    app.innerHTML = LOADING;
    let data: { messages: Msg[]; counts: Counts };
    try { data = await call(`/api/messages?filter=${tab}`); } catch (e) { problem(e); return; }
    const { messages, counts } = data;

    app.innerHTML = `
      <div class="page-head"><div><h2>Contact Inbox</h2>
        <p>${counts.unread} unread · ${counts.inbox} in inbox · ${counts.archived} archived</p></div></div>
      <div class="msg-tabs" role="group" aria-label="Show">
        <button class="btn btn-ghost sm" data-act="tab" data-tab="inbox" aria-pressed="${tab === 'inbox'}">Inbox</button>
        <button class="btn btn-ghost sm" data-act="tab" data-tab="archived" aria-pressed="${tab === 'archived'}">Archived</button>
      </div>
      <section class="card">${messages.length ? `<div class="table-wrap"><table><thead><tr><th>From</th><th>Subject</th><th>Received</th></tr></thead><tbody>
        ${messages.map((m) => `<tr class="msg-row${m.is_read ? '' : ' unread'}">
          <td>${m.is_read ? '' : '<span class="unread-dot" title="Unread"></span><span class="sr-only">Unread: </span>'}${esc(m.sender_name)}<span class="msg-preview">${esc(m.sender_email)}</span></td>
          <td><button class="link-btn" data-act="open" data-id="${m.id}">${esc(m.subject)}</button><span class="msg-preview">${esc(m.preview ?? '')}${(m.preview ?? '').length >= 140 ? '…' : ''}</span></td>
          <td>${esc(fmt(m.created_at))}</td></tr>`).join('')}
        </tbody></table></div>`
        : `<div class="state"><div class="ico" aria-hidden="true">✉</div><h3>${tab === 'inbox' ? 'No messages yet' : 'Nothing archived'}</h3><p>${tab === 'inbox' ? 'Messages from your contact form will appear here.' : 'Archived messages will appear here.'}</p></div>`}
      </section>`;
  }

  async function showMessage(id: string) {
    app.innerHTML = LOADING;
    let m: Msg & { body: string };
    try { m = await call(`/api/messages/${id}`); } catch (e) { problem(e); return; }

    if (!m.is_read) {
      try { await call(`/api/messages/${id}`, { method: 'PATCH', json: { is_read: true } }); m.is_read = 1; } catch { /* viewing still works */ }
    }
    const reply = `mailto:${encodeURIComponent(m.sender_email).replace(/%40/g, '@')}?subject=${encodeURIComponent(`Re: ${m.subject}`)}`;
    app.innerHTML = `
      <div class="page-head"><div><h2>${esc(m.subject)}</h2>
        <p>From ${esc(m.sender_name)} &lt;${esc(m.sender_email)}&gt; · ${esc(fmt(m.created_at))}</p></div>
        <button class="btn btn-ghost sm" data-act="back" type="button">Back to inbox</button></div>
      <section class="card msg-detail">
        <div class="msg-body">${esc(m.body)}</div>
        <div class="form-actions">
          <a class="btn btn-primary sm" href="${esc(reply)}">Reply in my email app</a>
          <button class="btn btn-ghost sm" data-act="toggle-read" data-id="${m.id}" data-read="${m.is_read}">Mark as unread</button>
          <button class="btn btn-ghost sm" data-act="toggle-archive" data-id="${m.id}" data-archived="${m.archived}">${m.archived ? 'Move to inbox' : 'Archive'}</button>
          <button class="btn btn-ghost sm" data-act="delete" data-id="${m.id}">Delete</button>
        </div>
        <p class="stat-hint">“Reply” opens your own email app. Studio does not send replies, and it can’t tell whether you sent one.</p>
      </section>`;
  }

  app.addEventListener('click', async (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!btn) return;
    const { act, id } = btn.dataset;
    try {
      if (act === 'retry' || act === 'back') await showList();
      else if (act === 'tab') { tab = btn.dataset.tab as 'inbox' | 'archived'; await showList(); }
      else if (act === 'open') await showMessage(id!);
      else if (act === 'toggle-read') {
        await call(`/api/messages/${id}`, { method: 'PATCH', json: { is_read: btn.dataset.read !== '1' } });
        toast('Marked as unread.');
        await showList();
      } else if (act === 'toggle-archive') {
        const archive = btn.dataset.archived !== '1';
        await call(`/api/messages/${id}`, { method: 'PATCH', json: { archived: archive } });
        toast(archive ? 'Archived.' : 'Moved to inbox.');
        await showList();
      } else if (act === 'delete') {
        if (!(await confirmDialog('Delete this message?', 'This permanently removes it from the database. It cannot be undone.'))) return;
        await call(`/api/messages/${id}`, { method: 'DELETE' });
        toast('Message deleted.');
        await showList();
      }
    } catch (err) { toast((err as Error).message, 'error'); }
  });

  showList();
}