// Fills the contact cards on the Overview with real numbers when the backend is available.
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