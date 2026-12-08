
import {
  TEMPLATE_IDS, LAYOUTS, BACKGROUNDS, ACCENTS, SECTION_ICONS, isSafeLink, isSafeSrc,
} from './section-shared';
import { z } from 'astro/zod';

const status = z.enum(['draft', 'review', 'published']).default('draft');

const month = z.preprocess(
  (v) => (typeof v === 'number' ? String(v) : v),
  z.string().regex(/^\d{4}(-\d{2})?$/, 'Use YYYY or YYYY-MM, e.g. 2026-03')
);

const url = z.string().url('Must be a full link starting with https://');

export const projectCategories = [
  'Artificial Intelligence', 'Agentic AI', 'Cloud Computing', 'Networking',
  'IT Infrastructure', 'Automation', 'Data Analysis', 'Engineering', 'Office Productivity',
] as const;

export const skillCategories = [
  'AI and Agentic AI', 'Cloud Computing', 'Networking', 'Programming', 'IT Infrastructure',
  'Data Analysis', 'Office Productivity', 'Project Management', 'Business Operations',
  'Engineering & Design',
] as const;

export const experienceTypes = [
  'Internship', 'Employment', 'Leadership', 'Academic', 'Volunteer', 'Training',
] as const;

export const projectSchema = z.object({
  title: z.string(),
  summary: z.string(),
  category: z.enum(projectCategories),
  cover: z.string().optional(),
  gallery: z.array(z.string()).default([]),
  tech: z.array(z.string()).default([]),
  problem: z.string().optional(),
  objectives: z.array(z.string()).default([]),
  keyFeatures: z.array(z.string()).default([]),
  results: z.string().optional(),
  lessons: z.string().optional(),
  startDate: month,
  endDate: month.optional(),
  github: url.optional(),
  notion: url.optional(),
  demo: url.optional(),
  featured: z.boolean().default(false),
  status,
});

export const experienceSchema = z.object({
  type: z.enum(experienceTypes),
  position: z.string(),
  organization: z.string(),
  description: z.string(),
  responsibilities: z.array(z.string()).default([]),
  achievements: z.array(z.string()).default([]),
  startDate: month.optional(),
  endDate: month.optional(),
  current: z.boolean().default(false),
  skills: z.array(z.string()).default([]),
  media: z.string().optional(),
  visible: z.boolean().default(true),
  status,
});

export const certificateSchema = z.object({
  title: z.string(),
  issuer: z.string(),
  issueDate: month,
  expirationDate: month.optional(),
  file: z.string().optional(),
  credentialUrl: url.optional(),
  skills: z.array(z.string()).default([]),
  status,
});

export const skillSchema = z.object({
  name: z.string(),
  category: z.enum(skillCategories),
  icon: z.string().optional(),
  description: z.string().optional(),
  level: z.enum(['Beginner', 'Intermediate', 'Advanced']).optional(),
  order: z.number().default(0),
  visible: z.boolean().default(true),
});

export const profileSchema = z.object({
  name: z.string(),
  title: z.string(),
  tagline: z.string(),
  intro: z.string(),
  education: z.array(
    z.object({
      school: z.string(),
      degree: z.string(),
      expected: z.string().optional(),
    })
  ),
  careerInterests: z.string(),
  strengths: z.array(z.string()).default([]),
  interests: z.array(z.string()).default([]),
  email: z.string().email('Must be a valid email address'),
  github: url,
  linkedin: url,
  otherLinks: z.array(z.object({ label: z.string(), url })).default([]),
  profileImage: z.string().optional(),
  resume: z.string().optional(),
});

// ---------- Website sections ----------

const link = z.string().refine(
  isSafeLink,
  'Use https://…, mailto:, a /path, or #anchor'
);

const src = z.string().refine(
  isSafeSrc,
  'Use a /media/… path or an https:// image link'
);

const icon = z.enum(SECTION_ICONS);

export const blockSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('heading'),
    text: z.string(),
    level: z.enum(['h3', 'h4']).default('h3'),
  }),
  z.object({
    type: z.literal('text'),
    text: z.string(),
  }),
  z.object({
    type: z.literal('image'),
    src,
    alt: z.string(),
    caption: z.string().optional(),
  }),
  z.object({
    type: z.literal('button'),
    label: z.string(),
    url: link,
    style: z.enum(['primary', 'ghost']).default('primary'),
  }),
  z.object({
    type: z.literal('card'),
    title: z.string(),
    subtitle: z.string().optional(),
    description: z.string().optional(),
    image: src.optional(),
    icon: icon.optional(),
    link: link.optional(),
    linkLabel: z.string().optional(),
  }),
  z.object({
    type: z.literal('tool'),
    name: z.string(),
    logo: src.optional(),
    category: z.string().optional(),
    description: z.string().optional(),
    level: z.string().optional(),
  }),
  z.object({
    type: z.literal('stat'),
    value: z.string(),
    label: z.string(),
    icon: icon.optional(),
  }),
  z.object({
    type: z.literal('event'),
    title: z.string(),
    subtitle: z.string().optional(),
    date: z.string().optional(),
    description: z.string().optional(),
  }),
]);

export const sectionSchema = z.object({
  title: z.string(),
  description: z.string().optional(),
  template: z.enum(TEMPLATE_IDS),
  layout: z.enum(LAYOUTS),
  columns: z.number().int().min(2).max(4).default(3),
  align: z.enum(['left', 'center']).default('left'),
  imageSide: z.enum(['left', 'right']).default('right'),
  background: z.enum(BACKGROUNDS).default('default'),
  accent: z.enum(ACCENTS).default('primary'),
  ownPage: z.boolean().default(false),
  order: z.number().default(0),
  visible: z.boolean().default(true),
  status,
  blocks: z.array(blockSchema).default([]),
});

// ---------- Pages CMS compatibility ----------

// Editors like Pages CMS can leave "" or null in optional fields.
// Treat those as "not set".
function dropEmpty(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(dropEmpty);
  }

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, v]) => v !== '' && v !== null)
        .map(([k, v]) => [k, dropEmpty(v)])
    );
  }

  return value;
}

export const cleaned = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess(dropEmpty, schema);
