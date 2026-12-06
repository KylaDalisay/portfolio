import { getCollection, getEntry, type CollectionEntry } from 'astro:content';


const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-03" -> "Mar 2026", "2026" -> "2026" */
export function formatMonth(value: string): string {
  const [year, month] = value.split('-');
  return month ? `${MONTHS[Number(month) - 1]} ${year}` : year;
}

export function formatPeriod(start?: string, end?: string, current = false): string {
  const from = start ? formatMonth(start) : '';
  if (current) return from ? `${from} – Present` : 'Present';
  const to = end ? formatMonth(end) : '';
  if (from && to && from !== to) return `${from} – ${to}`;
  return from || to;
}

export async function getProfile() {
  const entry = await getEntry('profile', 'profile');
  if (!entry) throw new Error('Missing file: src/content/profile/profile.json');
  return entry.data;
}

export async function getProjects() {
  const all = await getCollection('projects', ({ data }) => data.status === 'published');
  return all.sort((a, b) => b.data.startDate.localeCompare(a.data.startDate));
}

export async function getFeaturedProjects(limit = 3) {
  return (await getProjects()).filter((p) => p.data.featured).slice(0, limit);
}

export async function getExperience() {
  const all = await getCollection(
    'experience',
    ({ data }) => data.status === 'published' && data.visible
  );
  return all.sort(
    (a, b) =>
      Number(b.data.current) - Number(a.data.current) ||
      (b.data.startDate ?? '').localeCompare(a.data.startDate ?? '') ||
      a.id.localeCompare(b.id)
  );
}

export async function getCertificates() {
  const all = await getCollection('certificates', ({ data }) => data.status === 'published');
  return all.sort((a, b) => b.data.issueDate.localeCompare(a.data.issueDate));
}

export async function getSkills() {
  const all = await getCollection('skills', ({ data }) => data.visible);
  return all.sort((a, b) => a.data.order - b.data.order || a.data.name.localeCompare(b.data.name));
}

export async function getSections(): Promise<CollectionEntry<'sections'>[]> {
  const all = await getCollection('sections', (s: CollectionEntry<'sections'>) => s.data.status === 'published' && s.data.visible);
  return all.sort(
    (a: CollectionEntry<'sections'>, b: CollectionEntry<'sections'>) =>
      a.data.order - b.data.order || a.id.localeCompare(b.id)
  );
}