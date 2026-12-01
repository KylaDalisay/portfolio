import { defineCollection } from 'astro:content';
import { glob, file } from 'astro/loaders';
import { z } from 'astro/zod';

// Shared building blocks
const status = z.enum(['draft', 'review', 'published']).default('draft');
const month = z.string().regex(/^\d{4}(-\d{2})?$/, 'Use YYYY or YYYY-MM, e.g. 2026-03');
const url = z.string().url();

const projectCategories = [
  'Artificial Intelligence', 'Agentic AI', 'Cloud Computing', 'Networking',
  'IT Infrastructure', 'Automation', 'Data Analysis', 'Engineering', 'Office Productivity',
] as const;

const skillCategories = [
  'AI and Agentic AI', 'Cloud Computing', 'Networking', 'Programming', 'IT Infrastructure',
  'Data Analysis', 'Office Productivity', 'Project Management', 'Business Operations',
  'Engineering & Design',
] as const;

const projects = defineCollection({
  loader: glob({ base: './src/content/projects', pattern: '**/*.md' }),
  schema: z.object({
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
  }),
});

const experience = defineCollection({
  loader: glob({ base: './src/content/experience', pattern: '**/*.json' }),
  schema: z.object({
    type: z.enum(['Internship', 'Employment', 'Leadership', 'Academic', 'Volunteer', 'Training']),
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
  }),
});

const certificates = defineCollection({
  loader: glob({ base: './src/content/certificates', pattern: '**/*.json' }),
  schema: z.object({
    title: z.string(),
    issuer: z.string(),
    issueDate: month,
    expirationDate: month.optional(),
    file: z.string().optional(),
    credentialUrl: url.optional(),
    skills: z.array(z.string()).default([]),
    status,
  }),
});

const skills = defineCollection({
  loader: file('src/content/skills.json'),
  schema: z.object({
    name: z.string(),
    category: z.enum(skillCategories),
    icon: z.string().optional(),
    description: z.string().optional(),
    level: z.enum(['Beginner', 'Intermediate', 'Advanced']).optional(),
    order: z.number().default(0),
    visible: z.boolean().default(true),
  }),
});

const profile = defineCollection({
  loader: glob({ base: './src/content/profile', pattern: '*.json' }),
  schema: z.object({
    name: z.string(),
    title: z.string(),
    tagline: z.string(),
    intro: z.string(),
    education: z.array(z.object({ school: z.string(), degree: z.string(), expected: z.string().optional() })),
    careerInterests: z.string(),
    strengths: z.array(z.string()).default([]),
    interests: z.array(z.string()).default([]),
    email: z.string().email(),
    github: url,
    linkedin: url,
    otherLinks: z.array(z.object({ label: z.string(), url })).default([]),
    profileImage: z.string().optional(),
    resume: z.string().optional(),
  }),
});

export const collections = { projects, experience, certificates, skills, profile };