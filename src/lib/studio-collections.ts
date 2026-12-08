import { z } from 'astro/zod';
import {
  projectSchema, experienceSchema, certificateSchema, skillSchema, profileSchema,
  projectCategories, experienceTypes, skillCategories, sectionSchema
} from './schemas';

export const MEDIA_CATEGORIES = ['profile', 'projects', 'certificates', 'gallery', 'documents'] as const;

export type FieldType =
  | 'text' | 'textarea' | 'select' | 'boolean' | 'month' | 'number'
  | 'list' | 'image' | 'file' | 'repeater';

export interface Field {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: readonly string[];
  help?: string;
  placeholder?: string;
  fields?: Field[]; // for repeaters
}

export interface CollectionConfig {
  label: string;
  plural: string;
  kind: 'dir' | 'array' | 'single';
  dir?: string;
  ext?: 'md' | 'json';
  file?: string;
  titleKey: string;
  metaKey: string;
  hasStatus: boolean;
  hasBody?: boolean;
  schema: z.ZodTypeAny;
  fields: Field[];
}

const statusField: Field = {
  key: 'status',
  label: 'Publishing status',
  type: 'select',
  options: ['draft', 'review', 'published'],
  help: 'Only “published” entries appear on the public website.',
};

export const configs: Record<string, CollectionConfig> = {
  projects: {
    label: 'Project', plural: 'Projects', kind: 'dir', dir: 'projects', ext: 'md',
    titleKey: 'title', metaKey: 'category', hasStatus: true, hasBody: true,
    schema: projectSchema,
    fields: [
      { key: 'title', label: 'Title', type: 'text', required: true },
      { key: 'summary', label: 'Short description', type: 'textarea', required: true },
      { key: 'category', label: 'Category', type: 'select', required: true, options: projectCategories },
      { key: 'startDate', label: 'Start date', type: 'month', required: true, placeholder: '2026-03' },
      { key: 'endDate', label: 'Completion date', type: 'month', placeholder: '2026-06' },
      { key: 'tech', label: 'Technologies used', type: 'list' },
      { key: 'cover', label: 'Cover image', type: 'image' },
      { key: 'gallery', label: 'Gallery images', type: 'list', help: 'One image path per line, e.g. /media/gallery/photo.jpg' },
      { key: 'github', label: 'GitHub URL', type: 'text', placeholder: 'https://github.com/…' },
      { key: 'notion', label: 'Notion case study URL', type: 'text', placeholder: 'https://…' },
      { key: 'demo', label: 'Live demo URL', type: 'text', placeholder: 'https://…' },
      { key: 'problem', label: 'Problem statement', type: 'textarea' },
      { key: 'objectives', label: 'Objectives', type: 'list' },
      { key: 'keyFeatures', label: 'Key features', type: 'list' },
      { key: 'results', label: 'Results', type: 'textarea' },
      { key: 'lessons', label: 'Lessons learned', type: 'textarea' },
      { key: 'featured', label: 'Featured on the home page', type: 'boolean' },
      statusField,
    ],
  },
  experience: {
    label: 'Experience entry', plural: 'Experience', kind: 'dir', dir: 'experience', ext: 'json',
    titleKey: 'position', metaKey: 'organization', hasStatus: true,
    schema: experienceSchema,
    fields: [
      { key: 'type', label: 'Type', type: 'select', required: true, options: experienceTypes },
      { key: 'position', label: 'Position', type: 'text', required: true },
      { key: 'organization', label: 'Organization', type: 'text', required: true },
      { key: 'description', label: 'Description', type: 'textarea', required: true },
      { key: 'responsibilities', label: 'Responsibilities', type: 'list' },
      { key: 'achievements', label: 'Achievements', type: 'list' },
      { key: 'startDate', label: 'Start date', type: 'month', placeholder: '2025-06' },
      { key: 'endDate', label: 'End date', type: 'month', placeholder: '2026-01' },
      { key: 'current', label: 'This is my current position', type: 'boolean' },
      { key: 'skills', label: 'Skills gained', type: 'list' },
      { key: 'media', label: 'Supporting image', type: 'image' },
      { key: 'visible', label: 'Visible on the website', type: 'boolean' },
      statusField,
    ],
  },
  certificates: {
    label: 'Certificate', plural: 'Certificates', kind: 'dir', dir: 'certificates', ext: 'json',
    titleKey: 'title', metaKey: 'issuer', hasStatus: true,
    schema: certificateSchema,
    fields: [
      { key: 'title', label: 'Certificate title', type: 'text', required: true },
      { key: 'issuer', label: 'Issuing organization', type: 'text', required: true },
      { key: 'issueDate', label: 'Issue date', type: 'month', required: true, placeholder: '2026-01' },
      { key: 'expirationDate', label: 'Expiration date', type: 'month', placeholder: '2029-01' },
      { key: 'file', label: 'Certificate image or PDF', type: 'file' },
      { key: 'credentialUrl', label: 'Credential URL', type: 'text', placeholder: 'https://…' },
      { key: 'skills', label: 'Related skills', type: 'list' },
      statusField,
    ],
  },
  skills: {
    label: 'Skill', plural: 'Skills & Tools', kind: 'dir', dir: 'skills', ext: 'json',
    titleKey: 'name', metaKey: 'category', hasStatus: false,
    schema: skillSchema,
    fields: [
      { key: 'name', label: 'Skill or tool name', type: 'text', required: true },
      { key: 'category', label: 'Category', type: 'select', required: true, options: skillCategories },
      { key: 'icon', label: 'Icon or logo', type: 'image' },
      { key: 'description', label: 'Short description', type: 'textarea' },
      { key: 'level', label: 'Proficiency label (optional)', type: 'select', options: ['', 'Beginner', 'Intermediate', 'Advanced'] },
      { key: 'order', label: 'Display order', type: 'number', help: 'Lower numbers appear first.' },
      { key: 'visible', label: 'Visible on the website', type: 'boolean' },
    ],
  },
  profile: {
    label: 'Profile', plural: 'Profile & About', kind: 'single', file: 'profile/profile.json',
    titleKey: 'name', metaKey: 'title', hasStatus: false,
    schema: profileSchema,
    fields: [
      { key: 'name', label: 'Name', type: 'text', required: true },
      { key: 'title', label: 'Professional title', type: 'text', required: true },
      { key: 'tagline', label: 'Tagline', type: 'textarea', required: true },
      { key: 'intro', label: 'Introduction', type: 'textarea', required: true },
      {
        key: 'education', label: 'Education', type: 'repeater',
        fields: [
          { key: 'school', label: 'School', type: 'text' },
          { key: 'degree', label: 'Degree', type: 'text' },
          { key: 'expected', label: 'Expected graduation (optional)', type: 'text' },
        ],
      },
      { key: 'careerInterests', label: 'Career interests', type: 'textarea', required: true },
      { key: 'strengths', label: 'Personal strengths', type: 'list' },
      { key: 'interests', label: 'Professional interests', type: 'list' },
      { key: 'email', label: 'Email', type: 'text', required: true },
      { key: 'github', label: 'GitHub URL', type: 'text', required: true },
      { key: 'linkedin', label: 'LinkedIn URL', type: 'text', required: true },
      {
        key: 'otherLinks', label: 'Other links', type: 'repeater',
        fields: [
          { key: 'label', label: 'Label', type: 'text' },
          { key: 'url', label: 'URL', type: 'text' },
        ],
      },
      { key: 'profileImage', label: 'Profile image', type: 'image' },
      { key: 'resume', label: 'Resume file', type: 'file' },
    ],
  },
  sections: {
  label: 'Section',
  plural: 'Website Sections',
  kind: 'dir',
  dir: 'sections',
  ext: 'json',
  titleKey: 'title',
  metaKey: 'template',
  hasStatus: true,
  schema: sectionSchema,
  fields: [],
},
};