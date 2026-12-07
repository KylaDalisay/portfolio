// Counts a page view. Sends only the page address. Respects "Do Not Track".
const skip =
  navigator.doNotTrack === '1' ||
  navigator.webdriver ||
  (document as any).prerendering ||
  document.querySelector('meta[name="pv"][content="off"]');

if (!skip) {
  const page = location.pathname.replace(/\/+$/, '') || '/';
  try {
    navigator.sendBeacon('/api/view', new Blob([JSON.stringify({ page })], { type: 'application/json' }));
  } catch {
    // Counting must never get in the way of the visitor.
  }
}