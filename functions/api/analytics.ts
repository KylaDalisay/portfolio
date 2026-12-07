import type { Ctx } from '../_lib/types';
import { authorize } from '../_lib/auth';
import { can } from '../_lib/permissions';
import { json } from '../_lib/http';

const dayString = (d: Date) => d.toISOString().slice(0, 10);

export const onRequestGet = async (ctx: Ctx) => {
  const auth = await authorize(ctx, 'analytics.read');
  if ('error' in auth) return auth.error;
  const db = ctx.env.DB;

  const range = new URL(ctx.request.url).searchParams.get('range') ?? '30';
  const days = ({ '7': 7, '30': 30, '90': 90 } as Record<string, number>)[range];
  if (range !== 'all' && !days) return json({ error: 'Invalid range.' }, 400);

  const since = days ? dayString(new Date(Date.now() - (days - 1) * 86_400_000)) : '0000-00-00';
  const chartDays = days ?? 90; // "all time" charts the latest 90 days; totals still cover everything
  const chartSince = dayString(new Date(Date.now() - (chartDays - 1) * 86_400_000));

  const total = await db.prepare('SELECT COALESCE(SUM(count), 0) AS n FROM page_views WHERE day >= ?').bind(since).first<{ n: number }>();
  const daily = await db.prepare('SELECT day, SUM(count) AS n FROM page_views WHERE day >= ? GROUP BY day').bind(chartSince).all<{ day: string; n: number }>();
  const top = await db.prepare('SELECT page, SUM(count) AS n FROM page_views WHERE day >= ? GROUP BY page ORDER BY n DESC LIMIT 10').bind(since).all();
  const projects = await db.prepare(
    `SELECT page, SUM(count) AS n FROM page_views WHERE day >= ? AND page LIKE '/projects/%' GROUP BY page ORDER BY n DESC LIMIT 5`
  ).bind(since).all();
  const clicks = await db.prepare('SELECT type, SUM(count) AS n FROM contact_clicks WHERE day >= ? GROUP BY type').bind(since).all<{ type: string; n: number }>();
  const submissions = await db.prepare('SELECT COUNT(*) AS n FROM messages WHERE substr(created_at, 1, 10) >= ?').bind(since).first<{ n: number }>();
  const first = await db.prepare('SELECT MIN(day) AS d FROM page_views').first<{ d: string | null }>();

  // Fill in days with no views so the chart has no gaps.
  const byDay = new Map(daily.results.map((r) => [r.day, r.n]));
  const series: { day: string; n: number }[] = [];
  for (let i = chartDays - 1; i >= 0; i--) {
    const day = dayString(new Date(Date.now() - i * 86_400_000));
    series.push({ day, n: byDay.get(day) ?? 0 });
  }

  const activity = can(auth.user.role, 'activity.read')
    ? (await db.prepare('SELECT id, actor_login, action, target, detail, created_at FROM activity_log ORDER BY id DESC LIMIT 8').all()).results
    : null;

  return json({
    range,
    trackingSince: first?.d ?? null,
    views: { total: total?.n ?? 0, series, top: top.results, projects: projects.results },
    clicks: Object.fromEntries(clicks.results.map((r) => [r.type, r.n])),
    submissions: submissions?.n ?? 0,
    activity,
  });
};

export const onRequest = () => json({ error: 'Method not allowed.' }, 405);