const FIXED: Record<string, string> = {
  login: 'Signed in',
  logout: 'Signed out',
  'owner.created': 'Owner account created',
  'invite.created': 'Invited someone',
  'invite.accepted': 'Accepted an invitation',
  'invite.revoked': 'Revoked an invitation',
  'role.changed': 'Changed a role',
  'user.suspended': 'Suspended an account',
  'user.restored': 'Restored access',
  'user.revoked': 'Revoked access',
  'message.read': 'Marked a message as read',
  'message.unread': 'Marked a message as unread',
  'message.archived': 'Archived a message',
  'message.restored': 'Moved a message to the inbox',
  'message.deleted': 'Deleted a message',
  'media.uploaded': 'Uploaded media',
  'media.renamed': 'Renamed media',
  'media.deleted': 'Deleted media',
  'sections.reordered': 'Reordered sections',
};

const NOUN: Record<string, string> = {
  projects: 'project', experience: 'experience entry', certificates: 'certificate',
  skills: 'skill', profile: 'profile', sections: 'section',
};
const VERB: Record<string, string> = {
  created: 'Created', updated: 'Edited', deleted: 'Deleted', published: 'Published', unpublished: 'Unpublished',
};

export function actionLabel(action: string): string {
  if (Object.hasOwn(FIXED, action)) return FIXED[action];
  const [area, verb] = action.split('.');
  if (Object.hasOwn(NOUN, area) && Object.hasOwn(VERB, verb ?? '')) return `${VERB[verb]} ${NOUN[area]}`;
  return action;
}

export const fmtTime = (iso: string) => new Date(iso).toLocaleString();