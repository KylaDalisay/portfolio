// Counts clicks on contact links. A click is NOT a sent email.
const TYPES = ['email', 'email_button', 'linkedin', 'github', 'other'];

document.addEventListener('click', (event) => {
  if (navigator.doNotTrack === '1') return;
  const link = (event.target as HTMLElement).closest<HTMLAnchorElement>('a[data-track], a[href^="mailto:" i]');
  if (!link) return;

  let type = link.dataset.track;
  if (!type && (link.getAttribute('href') ?? '').toLowerCase().startsWith('mailto:')) {
    type = link.classList.contains('btn') ? 'email_button' : 'email';
  }
  if (!type || !TYPES.includes(type)) return;

  try {
    navigator.sendBeacon('/api/track', new Blob([JSON.stringify({ type, page: location.pathname })], { type: 'application/json' }));
  } catch {
    // Tracking must never get in the way of the visitor.
  }
});