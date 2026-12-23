/** The team's Slack app. This identifier is public by design and is not a secret. */
export const CLIENT_ID = '12894674054374.12991973303617';

/** Must match the return address and the permissions in slack/app-manifest.json. */
export const RETURN_PORT = 41_789;
export const RETURN_PATH = '/slack';
export const SCOPES = [
  'chat:write', 'groups:read', 'groups:write', 'groups:history', 'im:read', 'im:write', 'im:history',
  'mpim:read', 'mpim:write', 'mpim:history', 'users:read',
];
