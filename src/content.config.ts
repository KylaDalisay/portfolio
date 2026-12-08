
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import {
  projectSchema, experienceSchema, certificateSchema, skillSchema, profileSchema, sectionSchema, cleaned,
} from './lib/schemas';

const projects = defineCollection({
  loader: glob({ base: './src/content/projects', pattern: '**/*.md' }),
  schema: cleaned(projectSchema),
});
const experience = defineCollection({
  loader: glob({ base: './src/content/experience', pattern: '**/*.json' }),
  schema: cleaned(experienceSchema),
});
const certificates = defineCollection({
  loader: glob({ base: './src/content/certificates', pattern: '**/*.json' }),
  schema: cleaned(certificateSchema),
});
const skills = defineCollection({
  loader: glob({ base: './src/content/skills', pattern: '**/*.json' }),
  schema: cleaned(skillSchema),
});
const profile = defineCollection({
  loader: glob({ base: './src/content/profile', pattern: '*.json' }),
  schema: cleaned(profileSchema),
});
const sections = defineCollection({
  loader: glob({ base: './src/content/sections', pattern: '**/*.json' }),
  schema: cleaned(sectionSchema),
});

export const collections = { projects, experience, certificates, skills, profile, sections };
