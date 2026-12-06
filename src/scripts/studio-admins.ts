// Portfolio Studio: Admin Management (Owner only). Needs the sign-in backend.
import { esc, call, toast, openDialog, confirmDialog } from './studio-ui';

interface UserRow { id: number; github_login: string; display_name: string | null; avatar_url: string | null; role: string; status: string; last_login_at: string | null; last_active_at: string | null }
interface InviteRow { id: number; github_login: string; role: string; status: string; created_at: string; expires_at: string; invited_by_login: string | null }
interface LogRow { id: number; actor_login: string | null; action: string; target: string | null; created_at: string }
interface Data { me: number; users: UserRow[]; invitations: InviteRow[]; activity: LogRow[] }

const ROLES: Record<string, string> = { owner: 'Owner', admin: 'Administrator', editor: 'Editor', viewer: 'Viewer' };
const ACTIONS: Record<string, string> = {
  login: 'Signed in', logout: 'Signed out', 'owner.created': 'Owner account created',
  'invite.created': 'Invitation created', 'invite.accepted': 'Invitation accepted', 'invite.revoked': 'Invitation revoked',
  'role.changed': 'Role changed', 'user.suspended': 'Account suspended', 'user.restored': 'Access restored', 'user.revoked': 'Access revoked',
};
const STATUS: Record<string, string> = { active: 'Active', suspended: 'Suspended', revoked: 'Revoked', pending: 'Pending', accepted: 'Accepted', expired: 'Expired' };
const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : 'Never');
const LOADING = '<div class="state" role="status" aria-busy="true"><div class="skeleton" aria-hidden="true"><div class="sk"></div><div class="sk w80"></div><div class="sk w60"></div></div><p>Loading…</p></div>';

console.log('Admin Management script loaded');
const root = document.getElementById('admins-app');
console.log('Admin Management root:', root);
if (root) start(root);

function badge(status: string) {
  const cls = status === 'active' || status === 'accepted' ? 'published' : status === 'pending' ? 'review' : 'draft';
  return `<span class="badge ${cls}">${esc(STATUS[status] ?? status)}</span>`;
}

async function start(app: HTMLElement) {
  let data: Data;
  const load = async () => (data = await call('/api/admins'));
  app.innerHTML = LOADING;
  try {
    await load();
  } catch (e: any) {
    if (e.status === 401) { location.href = '/studio/login'; return; }
    const msg = e.status === 403
      ? 'Only the Owner can manage accounts.'
      : 'Account management needs sign-in. Start the site with npm run dev:auth and open http://localhost:8788/studio.';
    app.innerHTML = `<div class="state error" role="alert"><div class="ico" aria-hidden="true">!</div><h3>Account management isn’t available</h3><p>${esc(msg)}</p></div>`;
    return;
  }

  const render = () => {
    app.innerHTML = `
      <div class="page-head"><div><h2>Admin Management</h2><p>Invite people, change roles, and remove access. Only you, the Owner, can see this page.</p></div></div>

      <section class="card"><h3>Invite someone</h3>
        <form id="invite-form" class="upload">
          <div><label for="inv-login">GitHub username</label><input type="text" id="inv-login" required maxlength="39" placeholder="octocat"></div>
          <div><label for="inv-role">Role</label><select id="inv-role"><option value="editor">Editor</option><option value="admin">Administrator</option><option value="viewer">Viewer</option></select></div>
          <button class="btn btn-primary sm" type="submit">Create invitation</button>
        </form>
        <p class="stat-hint">This creates a private one-time link, valid for 7 days, that only works for that GitHub username. It does not send an email, so you share the link yourself.</p>
      </section>

      <section class="card" style="margin-top:1.25rem"><h3>Accounts</h3>
        <div class="table-wrap"><table><thead><tr><th>Person</th><th>Role</th><th>Status</th><th>Last active</th><th>Last sign-in</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>
        ${data.users.map((u) => {
          const locked = u.role === 'owner' || u.id === data.me;
          return `<tr>
            <td>${u.avatar_url ? `<img src="${esc(u.avatar_url)}" alt="" width="24" height="24" style="border-radius:50%;vertical-align:middle;margin-right:.5rem">` : ''}${esc(u.display_name || u.github_login)} <span class="sub">@${esc(u.github_login)}</span></td>
            <td>${locked ? esc(ROLES[u.role]) : `<label class="sr-only" for="role-${u.id}">Role for ${esc(u.github_login)}</label><select id="role-${u.id}" data-role-for="${u.id}" data-login="${esc(u.github_login)}" data-current="${esc(u.role)}">${['admin', 'editor', 'viewer'].map((r) => `<option value="${r}"${r === u.role ? ' selected' : ''}>${ROLES[r]}</option>`).join('')}</select>`}</td>
            <td>${badge(u.status)}</td><td>${esc(fmt(u.last_active_at))}</td><td>${esc(fmt(u.last_login_at))}</td>
            <td class="row-actions">${locked ? '' : (u.status === 'active'
              ? `<button class="btn btn-ghost sm" data-act="suspend" data-id="${u.id}" data-login="${esc(u.github_login)}">Suspend</button>`
              : `<button class="btn btn-ghost sm" data-act="restore" data-id="${u.id}" data-login="${esc(u.github_login)}">Restore</button>`)
              + (u.status !== 'revoked' ? `<button class="btn btn-ghost sm" data-act="revoke" data-id="${u.id}" data-login="${esc(u.github_login)}">Revoke access</button>` : '')}</td></tr>`;
        }).join('')}
        </tbody></table></div></section>

      <section class="card" style="margin-top:1.25rem"><h3>Invitations</h3>
        ${data.invitations.length ? `<div class="table-wrap"><table><thead><tr><th>GitHub username</th><th>Role</th><th>Status</th><th>Created</th><th>Expires</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>
        ${data.invitations.map((i) => `<tr><td>@${esc(i.github_login)}</td><td>${esc(ROLES[i.role])}</td><td>${badge(i.status)}</td><td>${esc(fmt(i.created_at))}</td><td>${esc(fmt(i.expires_at))}</td>
          <td class="row-actions">${i.status === 'pending' ? `<button class="btn btn-ghost sm" data-act="revoke-invite" data-id="${i.id}" data-login="${esc(i.github_login)}">Revoke</button>` : ''}</td></tr>`).join('')}
        </tbody></table></div>` : '<p class="empty">No invitations yet.</p>'}</section>

      <section class="card" style="margin-top:1.25rem"><h3>Recent account activity</h3>
        ${data.activity.length ? `<div class="table-wrap"><table><thead><tr><th>When</th><th>Who</th><th>What</th><th>About</th></tr></thead><tbody>
        ${data.activity.map((a) => `<tr><td>${esc(fmt(a.created_at))}</td><td>${esc(a.actor_login ?? 'System')}</td><td>${esc(ACTIONS[a.action] ?? a.action)}</td><td>${esc(a.target ?? '')}</td></tr>`).join('')}
        </tbody></table></div>` : '<p class="empty">Nothing yet.</p>'}</section>`;
  };

  const refresh = async () => { await load(); render(); };
  render();

  app.addEventListener('submit', async (e) => {
    if ((e.target as HTMLElement).id !== 'invite-form') return;
    e.preventDefault();
    const login = (app.querySelector('#inv-login') as HTMLInputElement).value.trim();
    const role = (app.querySelector('#inv-role') as HTMLSelectElement).value;
    try {
      const res = await call('/api/admins', { method: 'POST', json: { login, role } });
      const choice = await openDialog(`<h3>Invitation created</h3>
        <p>Send this link privately to <strong>@${esc(res.login)}</strong> (${esc(ROLES[res.role])}). It works once, expires in 7 days, and will not be shown again.</p>
        <label>Invitation link<input type="text" readonly value="${esc(res.link)}" onfocus="this.select()"></label>
        <div class="modal-actions"><button value="copy" class="btn btn-primary sm">Copy link</button><button value="" class="btn btn-ghost sm">Done</button></div>`, true);
      if (choice.value === 'copy') { await navigator.clipboard.writeText(res.link).catch(() => {}); toast('Link copied.'); }
      await refresh();
    } catch (err) { toast((err as Error).message, 'error'); }
  });

  app.addEventListener('change', async (e) => {
    const sel = (e.target as HTMLElement).closest<HTMLSelectElement>('[data-role-for]');
    if (!sel) return;
    const next = sel.value;
    const ok = await confirmDialog(`Change role for @${sel.dataset.login}?`, `They will become ${ROLES[next]} immediately.`, 'Change role');
    if (!ok) { sel.value = sel.dataset.current!; return; }
    try { await call(`/api/admins/${sel.dataset.roleFor}`, { method: 'PATCH', json: { role: next } }); toast('Role updated.'); }
    catch (err) { toast((err as Error).message, 'error'); }
    await refresh();
  });

  app.addEventListener('click', async (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!btn) return;
    const { act, id, login } = btn.dataset;
    try {
      if (act === 'suspend' && (await confirmDialog(`Suspend @${login}?`, 'They are signed out right away and cannot sign in until restored.', 'Suspend'))) {
        await call(`/api/admins/${id}`, { method: 'PATCH', json: { status: 'suspended' } }); toast('Account suspended.');
      } else if (act === 'restore') {
        await call(`/api/admins/${id}`, { method: 'PATCH', json: { status: 'active' } }); toast('Access restored.');
      } else if (act === 'revoke' && (await confirmDialog(`Revoke access for @${login}?`, 'They are signed out right away and cannot sign in. You can restore them later.', 'Revoke'))) {
        await call(`/api/admins/${id}`, { method: 'PATCH', json: { status: 'revoked' } }); toast('Access revoked.');
      } else if (act === 'revoke-invite' && (await confirmDialog(`Revoke the invitation for @${login}?`, 'The link will stop working.', 'Revoke'))) {
        await call(`/api/invitations/${id}`, { method: 'DELETE' }); toast('Invitation revoked.');
      } else return;
      await refresh();
    } catch (err) { toast((err as Error).message, 'error'); }
  });
}