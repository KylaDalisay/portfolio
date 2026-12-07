// Fills the Overview with real data when the sign-in backend is available.
import { actionLabel, fmtTime } from './activity-labels';

function fill(key: string, value: number | null, hint: string) {
  const card = document.querySelector<HTMLElement>(`[data-stat="${key}"]`);
  if (!card) return;
  const pill = card.querySelector<HTMLElement>('.pill');
  if (value === null) { if (pill) pill.textContent = 'No access with your role'; return; }
  card.querySelector('.stat-value')!.textContent = String(value);
  const note = document.createElement('span');
  note.className = 'stat-hint';
  note.textContent = hint;
  pill?.replaceWith(note);
}

if (document.querySelector('[data-stat]')) {
  fetch('/api/stats/overview', { headers: { 'X-Studio': '1' } })
    .then((res) => (res.ok ? res.json() : null))
    .then((s) => {
      if (!s) return; // local mode: the cards keep saying "Not connected yet"
      fill('clicks', s.clicks, 'Link clicks, not confirmed emails');
      fill('submissions', s.submissions, 'Messages saved in your inbox');
      fill('unread', s.unread, 'Waiting to be read');
    })
    .catch(() => {});
}

const box = document.getElementById('recent-activity');
if (box) {
  fetch('/api/activity?limit=5', { headers: { 'X-Studio': '1' } })
    .then(async (res) => {
      if (res.status === 403) { box.textContent = 'Recent activity isn’t available for your role.'; return; }
      if (!res.ok) return; // local mode: keep the placeholder
      const data = await res.json();
      if (!data.items.length) return;
      const list = document.createElement('ul');
      list.className = 'activity-list';
      for (const a of data.items) {
        const li = document.createElement('li');
        const what = document.createElement('span');
        const strong = document.createElement('strong');
        strong.textContent = actionLabel(a.action);
        what.append(strong, a.target ? ` · ${a.target}` : '');
        const when = document.createElement('span');
        when.className = 'when';
        when.textContent = `${a.actor_login ?? 'System'} · ${fmtTime(a.created_at)}`;
        li.append(what, when);
        list.append(li);
      }
      box.replaceChildren(list);
    })
    .catch(() => {});
}