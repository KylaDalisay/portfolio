import { defineCollection } from 'astro:content';
import { glob, file } from 'astro/loaders';
import {
  projectSchema, experienceSchema, certificateSchema, skillSchema, profileSchema, sectionSchema,
} from './lib/schemas';

const projects = defineCollection({
  loader: glob({ base: './src/content/projects', pattern: '**/*.md' }),
  schema: projectSchema,
});
const experience = defineCollection({
  loader: glob({ base: './src/content/experience', pattern: '**/*.json' }),
  schema: experienceSchema,
});
const certificates = defineCollection({
  loader: glob({ base: './src/content/certificates', pattern: '**/*.json' }),
  schema: certificateSchema,
});
const skills = defineCollection({
  loader: file('src/content/skills.json'),
  schema: skillSchema,
});
const profile = defineCollection({
  loader: glob({ base: './src/content/profile', pattern: '*.json' }),
  schema: profileSchema,
});
const sections = defineCollection({
  loader: glob({ base: './src/content/sections', pattern: '**/*.json' }),
  schema: sectionSchema,
});

export const collections = { projects, experience, certificates, skills, profile, sections };