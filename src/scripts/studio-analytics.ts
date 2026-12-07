// Portfolio Studio: Website Analytics. Needs the sign-in backend.
import { esc, call } from './studio-ui';
import { actionLabel, fmtTime } from './activity-labels';

interface Row { page: string; n: number }
interface Data {
  range: string;
  trackingSince: string | null;
  views: { total: number; series: { day: string; n: number }[]; top: Row[]; projects: Row[] };
  clicks: Record<string, number>;
  submissions: number;
  activity: { actor_login: string | null; action: string; target: string | null; created_at: string }[] | null;
}

const LOADING = '<div class="state" role="status" aria-busy="true"><div class="skeleton" aria-hidden="true"><div class="sk"></div><div class="sk w80"></div><div class="sk w60"></div></div><p>Loading…</p></div>';
const RANGES: [string, string][] = [['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['all', 'All time']];
const CLICK_LABELS: Record<string, string> = { email: 'Email address', email_button: 'Email button', linkedin: 'LinkedIn', github: 'GitHub', other: 'Other links' };
const num = (n: number) => n.toLocaleString();

const card = (label: string, value: string, hint: string, pill = '') =>
  `<div class="card stat"><div class="stat-top"><span>${esc(label)}</span></div><div class="stat-value">${esc(value)}</div>${pill ? `<span class="pill">${esc(pill)}</span>` : ''}<span class="stat-hint">${esc(hint)}</span></div>`;

// A small accessible bar chart drawn as SVG, with a data table underneath.
function barChart(points: { label: string; value: number }[], title: string) {
  const w = 640, h = 220, left = 40, right = 8, top = 12, bottom = 28;
  const max = Math.max(1, ...points.map((p) => p.value));
  const bw = (w - left - right) / points.length;
  const plotH = h - top - bottom;
  const bars = points.map((p, i) => {
    const bh = (p.value / max) * plotH;
    return `<rect class="ax-bar" x="${(left + i * bw + bw * 0.15).toFixed(1)}" y="${(top + plotH - bh).toFixed(1)}" width="${(bw * 0.7).toFixed(1)}" height="${bh.toFixed(1)}" rx="2"><title>${esc(p.label)}: ${p.value}</title></rect>`;
  }).join('');
  const labelAt = [0, Math.floor((points.length - 1) / 2), points.length - 1];
  const labels = [...new Set(labelAt)].map((i) => `<text x="${(left + i * bw + bw / 2).toFixed(1)}" y="${h - 8}" text-anchor="middle">${esc(points[i].label.slice(5))}</text>`).join('');
  const ticks = [0, 0.5, 1].map((f) => {
    const y = top + plotH - f * plotH;
    return `<line x1="${left}" x2="${w - right}" y1="${y}" y2="${y}"/><text x="${left - 6}" y="${y + 4}" text-anchor="end">${Math.round(max * f)}</text>`;
  }).join('');
  return `<div class="chart"><svg class="ax" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}">${ticks}${bars}${labels}</svg>
    <details class="data"><summary>View as a table</summary><div class="table-wrap"><table><thead><tr><th>Day</th><th>Page views</th></tr></thead><tbody>${points.map((p) => `<tr><td>${esc(p.label)}</td><td>${p.value}</td></tr>`).join('')}</tbody></table></div></details></div>`;
}

function hbars(items: { label: string; value: number }[]) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return items.map((i) => `<div class="hbar"><span>${esc(i.label)}</span><div class="track"><div class="fill" style="width:${((i.value / max) * 100).toFixed(1)}%"></div></div><b>${num(i.value)}</b></div>`).join('');
}

const pageTable = (rows: Row[], empty: string) => rows.length
  ? `<div class="table-wrap"><table><thead><tr><th>Page</th><th>Views</th></tr></thead><tbody>${rows.map((r) => `<tr><td><a href="${esc(r.page)}" target="_blank" rel="noopener">${esc(r.page)}</a></td><td>${num(r.n)}</td></tr>`).join('')}</tbody></table></div>`
  : `<p class="empty">${esc(empty)}</p>`;

const root = document.getElementById('analytics-app');
if (root) start(root);

function start(app: HTMLElement) {
  let range = '30';

  async function load() {
    app.innerHTML = LOADING;
    let d: Data;
    try { d = await call(`/api/analytics?range=${range}`); }
    catch (e: any) {
      if (e.status === 401) { location.href = '/studio/login'; return; }
      const msg = e.status === 403 ? 'Your role does not include analytics.'
        : 'Analytics needs the sign-in backend. Start the site with npm run dev:auth and open http://localhost:8788/studio/analytics.';
      app.innerHTML = `<div class="state error" role="alert"><div class="ico" aria-hidden="true">!</div><h3>Analytics isn’t available</h3><p>${esc(msg)}</p><button class="btn btn-ghost sm" data-act="retry">Try again</button></div>`;
      return;
    }

    const c = d.clicks;
    const emailClicks = (c.email ?? 0) + (c.email_button ?? 0);
    const socialClicks = (c.linkedin ?? 0) + (c.github ?? 0) + (c.other ?? 0);
    const rangeLabel = RANGES.find((r) => r[0] === range)![1].toLowerCase();

    app.innerHTML = `
      <div class="page-head"><div><h2>Website Analytics</h2>
        <p>${d.trackingSince ? `Page views have been counted since ${esc(d.trackingSince)}.` : 'No page views have been counted yet.'}</p></div></div>
      <div class="msg-tabs" role="group" aria-label="Date range">
        ${RANGES.map(([v, l]) => `<button class="btn btn-ghost sm" data-act="range" data-range="${v}" aria-pressed="${v === range}">${l}</button>`).join('')}
      </div>

      <section class="stats" aria-label="Summary for ${esc(rangeLabel)}">
        ${card('Page views', num(d.views.total), 'Times a page was loaded')}
        ${card('Unique visitors', '—', 'Counting people reliably needs identifiers, so Studio does not collect them.', 'Not tracked here')}
        ${card('Contact link clicks', num(emailClicks + socialClicks), 'Clicks, not confirmed emails')}
        ${card('Email link clicks', num(emailClicks), 'Someone clicked an email link or button. It does not mean an email was sent.')}
        ${card('Social link clicks', num(socialClicks), 'LinkedIn, GitHub, and other links')}
        ${card('Form submissions', num(d.submissions), 'Messages actually saved in your inbox')}
      </section>

      <div class="note-box">
        <strong>How to read these numbers.</strong> Page views, link clicks, and form submissions are three different things and are never added together.
        Page views are approximate: visitors with “Do Not Track”, ad blockers, and bots may be missed, and reloads count as views.
        For visit counts, enable Cloudflare Web Analytics (free) when you deploy.
        <a href="https://dash.cloudflare.com/?to=/:account/web-analytics" target="_blank" rel="noopener">Open Cloudflare Web Analytics</a>
      </div>

      <div class="two" style="margin-top:1.25rem">
        <section class="card"><h3>Page views per day</h3>${barChart(d.views.series.map((s) => ({ label: s.day, value: s.n })), `Page views per day, ${rangeLabel}${range === 'all' ? ' (latest 90 days shown)' : ''}`)}
          ${range === 'all' ? '<p class="stat-hint">The chart shows the latest 90 days. The card above covers all time.</p>' : ''}</section>
        <section class="card"><h3>Contact link clicks by type</h3>
          ${emailClicks + socialClicks ? hbars(Object.keys(CLICK_LABELS).map((k) => ({ label: CLICK_LABELS[k], value: c[k] ?? 0 }))) : '<p class="empty">No contact link clicks in this period.</p>'}</section>
      </div>

      <div class="two" style="margin-top:1.25rem">
        <section class="card"><h3>Most viewed pages</h3>${pageTable(d.views.top, 'No page views in this period.')}</section>
        <section class="card"><h3>Popular project pages</h3>${pageTable(d.views.projects, 'No project page views in this period.')}</section>
      </div>

      ${d.activity ? `<section class="card" style="margin-top:1.25rem"><h3>Recent activity</h3>${d.activity.length
        ? `<ul class="activity-list">${d.activity.map((a) => `<li><span><strong>${esc(actionLabel(a.action))}</strong>${a.target ? ` · ${esc(a.target)}` : ''}</span><span class="when">${esc(a.actor_login ?? 'System')} · ${esc(fmtTime(a.created_at))}</span></li>`).join('')}</ul>`
        : '<p class="empty">Nothing yet.</p>'}<p class="stat-hint"><a href="/studio/activity">See all activity</a></p></section>` : ''}`;
  }

  app.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!btn) return;
    if (btn.dataset.act === 'range') { range = btn.dataset.range!; load(); }
    else if (btn.dataset.act === 'retry') load();
  });

  load();
}