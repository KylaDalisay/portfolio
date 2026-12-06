import { getCollection } from 'astro:content';

export interface StatusCounts {
  total: number;
  published: number;
  review: number;
  draft: number;
}

function count(items: { data: { status: string } }[]): StatusCounts {
  const c: StatusCounts = { total: items.length, published: 0, review: 0, draft: 0 };
  for (const item of items) {
    if (item.data.status === 'published') c.published++;
    else if (item.data.status === 'review') c.review++;
    else c.draft++;
  }
  return c;
}

export async function getContentStats() {
  const [projects, experience, certificates, sections, skills] = await Promise.all([
    getCollection('projects'),
    getCollection('experience'),
    getCollection('certificates'),
    getCollection('sections'),
    getCollection('skills'),
  ]);
  const p = count(projects);
  const e = count(experience);
  const c = count(certificates);
  const s = count(sections);

  return {
    projects: p,
    experience: e,
    certificates: c,
    sections: s,
    skills: skills.length,
    published: p.published + e.published + c.published + s.published,
    review: p.review + e.review + c.review + s.review,
    drafts: p.draft + e.draft + c.draft + s.draft,
  };
}