// Shared by the schema, the renderer, and the builder. No dependencies on purpose.

export const TEMPLATE_IDS = [
  'about-me', 'project-showcase', 'certificate-gallery', 'tools-technologies',
  'leadership-board', 'experience-timeline', 'achievements', 'seminars-trainings',
  'image-gallery', 'featured-activities', 'stats-highlights', 'text-image',
] as const;

export const LAYOUTS = ['text', 'text-image', 'card-grid', 'logo-grid', 'timeline', 'gallery', 'stats'] as const;

export const LAYOUT_LABELS: Record<string, string> = {
  text: 'Text only',
  'text-image': 'Text and image',
  'card-grid': 'Card grid',
  'logo-grid': 'Logo grid',
  timeline: 'Timeline',
  gallery: 'Image gallery',
  stats: 'Statistics',
};

export const BACKGROUNDS = ['default', 'lavender', 'pink', 'sky', 'white'] as const;
export const ACCENTS = ['primary', 'pink', 'sky'] as const;

export const BLOCK_TYPES = ['heading', 'text', 'image', 'button', 'card', 'tool', 'stat', 'event'] as const;

// Only icons from this list can be used. They must exist in lib/icons.ts.
export const SECTION_ICONS = [
  'award', 'code', 'briefcase', 'user', 'users', 'layers', 'image', 'rocket',
  'wrench', 'chart', 'mail', 'eye', 'file', 'github', 'linkedin', 'history', 'inbox',
] as const;

/** https://…, mailto:…, /path, or #anchor. Blocks javascript:, data:, and //host links. */
export function isSafeLink(v: string): boolean {
  return /^(https?:\/\/[^\s<>"']+|mailto:[^\s<>"']+|\/(?!\/)[^\s<>"']*|#[A-Za-z0-9_-]+)$/i.test(v);
}

/** /media/… file or https:// image link. */
export function isSafeSrc(v: string): boolean {
  return !v.includes('..') && /^(\/media\/[a-z0-9._\/-]+|https:\/\/[^\s<>"']+)$/i.test(v);
}