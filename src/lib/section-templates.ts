import { SECTION_ICONS } from './section-shared';

export interface Template {
  id: string;
  label: string;
  description: string;
  layout: string;
  columns?: number;
  blocks: Record<string, any>[];
}

// Starter text is placeholder wording. New sections start as drafts, so nothing goes public until you publish.
export const TEMPLATES: Template[] = [
  { id: 'about-me', label: 'About Me', description: 'Text with a photo beside it.', layout: 'text-image',
    blocks: [{ type: 'heading', text: 'A little about me' }, { type: 'text', text: 'Write a short introduction here.' }] },
  { id: 'project-showcase', label: 'Project Showcase', description: 'A grid of project cards with links.', layout: 'card-grid', columns: 3,
    blocks: [{ type: 'card', title: 'Project name', subtitle: 'Category', description: 'One or two sentences about the project.' }] },
  { id: 'certificate-gallery', label: 'Certificate Gallery', description: 'Certificates as cards with an icon or image.', layout: 'card-grid', columns: 3,
    blocks: [{ type: 'card', title: 'Certificate title', subtitle: 'Issuing organization', icon: 'award' }] },
  { id: 'tools-technologies', label: 'Tools and Technologies', description: 'A logo grid with category and proficiency.', layout: 'logo-grid', columns: 4,
    blocks: [{ type: 'tool', name: 'Tool name', category: 'Category' }] },
  { id: 'leadership-board', label: 'Leadership Board', description: 'People cards with name, position, and photo.', layout: 'card-grid', columns: 3,
    blocks: [{ type: 'card', title: 'Person’s name', subtitle: 'Position, Organization', description: 'A short description.' }] },
  { id: 'experience-timeline', label: 'Experience Timeline', description: 'A vertical timeline of entries.', layout: 'timeline',
    blocks: [{ type: 'event', title: 'Role or milestone', subtitle: 'Organization', date: '2026' }] },
  { id: 'achievements', label: 'Achievements', description: 'Highlights as icon cards.', layout: 'card-grid', columns: 3,
    blocks: [{ type: 'card', title: 'Achievement', description: 'What you achieved.', icon: 'award' }] },
  { id: 'seminars-trainings', label: 'Seminars and Trainings', description: 'A timeline of events you attended or led.', layout: 'timeline',
    blocks: [{ type: 'event', title: 'Seminar or training title', subtitle: 'Organizer', date: '2026' }] },
  { id: 'image-gallery', label: 'Image Gallery', description: 'A grid of photos with captions.', layout: 'gallery', columns: 3, blocks: [] },
  { id: 'featured-activities', label: 'Featured Activities', description: 'Larger cards with photos.', layout: 'card-grid', columns: 2,
    blocks: [{ type: 'card', title: 'Activity name', description: 'What happened and why it mattered.' }] },
  { id: 'stats-highlights', label: 'Statistics and Highlights', description: 'Big numbers with labels.', layout: 'stats',
    blocks: [{ type: 'stat', value: '00', label: 'Your label' }] },
  { id: 'text-image', label: 'Text and Image', description: 'A flexible text-and-picture layout.', layout: 'text-image',
    blocks: [{ type: 'heading', text: 'Heading' }, { type: 'text', text: 'Your text goes here.' }] },
];

export interface BlockField {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'select' | 'image' | 'link' | 'icon';
  required?: boolean;
  options?: readonly string[];
  help?: string;
}

const iconField: BlockField = { key: 'icon', label: 'Icon', type: 'icon' };

export const BLOCK_DEFS: Record<string, { label: string; fields: BlockField[] }> = {
  heading: { label: 'Heading', fields: [
    { key: 'text', label: 'Heading text', type: 'text', required: true },
    { key: 'level', label: 'Size', type: 'select', options: ['h3', 'h4'] },
  ] },
  text: { label: 'Text', fields: [
    { key: 'text', label: 'Text', type: 'textarea', required: true, help: 'Plain text. Leave a blank line between paragraphs.' },
  ] },
  image: { label: 'Image', fields: [
    { key: 'src', label: 'Image', type: 'image', required: true },
    { key: 'alt', label: 'Describe the image', type: 'text', required: true, help: 'Helps people using screen readers.' },
    { key: 'caption', label: 'Caption', type: 'text' },
  ] },
  button: { label: 'Button', fields: [
    { key: 'label', label: 'Button text', type: 'text', required: true },
    { key: 'url', label: 'Link', type: 'link', required: true },
    { key: 'style', label: 'Style', type: 'select', options: ['primary', 'ghost'] },
  ] },
  card: { label: 'Card', fields: [
    { key: 'title', label: 'Title (or person’s name)', type: 'text', required: true },
    { key: 'subtitle', label: 'Subtitle (or position)', type: 'text' },
    { key: 'description', label: 'Description', type: 'textarea' },
    { key: 'image', label: 'Image or photo', type: 'image' },
    iconField,
    { key: 'link', label: 'Link', type: 'link' },
    { key: 'linkLabel', label: 'Link text', type: 'text' },
  ] },
  tool: { label: 'Tool or logo', fields: [
    { key: 'name', label: 'Tool name', type: 'text', required: true },
    { key: 'logo', label: 'Logo', type: 'image' },
    { key: 'category', label: 'Category', type: 'text' },
    { key: 'description', label: 'Short description', type: 'textarea' },
    { key: 'level', label: 'Proficiency label (optional)', type: 'text' },
  ] },
  stat: { label: 'Statistic', fields: [
    { key: 'value', label: 'Number or value', type: 'text', required: true },
    { key: 'label', label: 'Label', type: 'text', required: true },
    iconField,
  ] },
  event: { label: 'Timeline entry', fields: [
    { key: 'title', label: 'Title', type: 'text', required: true },
    { key: 'subtitle', label: 'Organization or tag', type: 'text' },
    { key: 'date', label: 'Date', type: 'text' },
    { key: 'description', label: 'Description', type: 'textarea' },
  ] },
};

export const ICON_OPTIONS = ['', ...SECTION_ICONS];