import manifest from '../../slack/app-manifest.json' with { type: 'json' };

/** The Slack app of the first workspace. This identifier is public by design and is not a secret. */
export const CLIENT_ID = '12894674054374.12991973303617';

/** Must match the return address in slack/app-manifest.json. */
export const RETURN_PORT = 41_789;
export const RETURN_PATH = '/slack';
export const SCOPES = manifest.oauth_config.scopes.user;

export const isClientId = (text: string) => /^\d{5,20}\.\d{5,20}$/.test(text);

/** Slack's page for creating the same app in another workspace, already filled in. */
export const NEW_APP_PAGE = `https://api.slack.com/apps?${new URLSearchParams({ new_app: '1', manifest_json: JSON.stringify(manifest) })}`;
