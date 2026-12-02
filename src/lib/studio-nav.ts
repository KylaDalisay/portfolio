import type { IconName } from './icons';

export interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: IconName;
  group: 'top' | 'content' | 'engagement' | 'admin';
  phase: number; // which phase builds the full page
  description: string;
}

export const navGroups = [
  { id: 'content', label: 'Content' },
  { id: 'engagement', label: 'Engagement' },
  { id: 'admin', label: 'Administration' },
] as const;

export const navItems: NavItem[] = [
  { id: 'overview', label: 'Overview', href: '/studio', icon: 'dashboard', group: 'top', phase: 4, description: 'Your site at a glance.' },
  { id: 'sections', label: 'Website Sections', href: '/studio/sections', icon: 'layers', group: 'content', phase: 6, description: 'Build, reorder, and publish custom sections.' },
  { id: 'projects', label: 'Projects', href: '/studio/projects', icon: 'code', group: 'content', phase: 5, description: 'Manage your project portfolio.' },
  { id: 'experience', label: 'Experience', href: '/studio/experience', icon: 'briefcase', group: 'content', phase: 5, description: 'Internships, leadership, and training.' },
  { id: 'certificates', label: 'Certificates', href: '/studio/certificates', icon: 'award', group: 'content', phase: 5, description: 'Certificates and credentials.' },
  { id: 'skills', label: 'Skills & Tools', href: '/studio/skills', icon: 'wrench', group: 'content', phase: 5, description: 'Skills and tools by category.' },
  { id: 'profile', label: 'Profile & About', href: '/studio/profile', icon: 'user', group: 'content', phase: 5, description: 'Your name, intro, links, and resume.' },
  { id: 'media', label: 'Media Library', href: '/studio/media', icon: 'image', group: 'content', phase: 5, description: 'Images, certificates, and files.' },
  { id: 'inbox', label: 'Contact Inbox', href: '/studio/inbox', icon: 'inbox', group: 'engagement', phase: 8, description: 'Messages from your contact form.' },
  { id: 'analytics', label: 'Website Analytics', href: '/studio/analytics', icon: 'chart', group: 'engagement', phase: 9, description: 'Page views and contact clicks.' },
  { id: 'admins', label: 'Admin Management', href: '/studio/admins', icon: 'users', group: 'admin', phase: 7, description: 'Invite people and manage roles.' },
  { id: 'publishing', label: 'Publishing', href: '/studio/publishing', icon: 'rocket', group: 'admin', phase: 11, description: 'Review, publish, and track deployments.' },
  { id: 'activity', label: 'Activity History', href: '/studio/activity', icon: 'history', group: 'admin', phase: 9, description: 'A log of important actions.' },
  { id: 'settings', label: 'Settings', href: '/studio/settings', icon: 'sliders', group: 'admin', phase: 7, description: 'Security and studio settings.' },
];