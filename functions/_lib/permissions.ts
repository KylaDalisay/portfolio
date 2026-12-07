import type { Role } from './types';

export type Permission =
  | 'content.read' | 'content.write' | 'content.delete' | 'content.publish'
  | 'media.write' | 'media.delete'
  | 'messages.read'  | 'messages.manage' | 'analytics.read' | 'activity.read'
  | 'accounts.manage' | 'security.manage';

const ALL: Permission[] = [
  'content.read', 'content.write', 'content.delete', 'content.publish',
  'media.write', 'media.delete', 'messages.read', 'messages.manage',  'analytics.read', 'activity.read',
  'accounts.manage', 'security.manage',
];

export const MATRIX: Record<Role, readonly Permission[]> = {
  owner: ALL,
  admin: [
    'content.read', 'content.write', 'content.delete', 'content.publish',
    'media.write', 'media.delete', 'messages.read', 'messages.manage', 'analytics.read', 'activity.read',
  ],
  editor: ['content.read', 'content.write', 'media.write'],
  viewer: ['content.read', 'activity.read'],
};

export const can = (role: Role, permission: Permission) => MATRIX[role]?.includes(permission) ?? false;
export const isRole = (v: unknown): v is Role => typeof v === 'string' && Object.hasOwn(MATRIX, v);

