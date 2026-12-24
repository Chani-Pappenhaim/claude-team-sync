import { isClientId } from './slack-app.ts';

/** What an invitation link tells: which Slack app to join with, and the workspace's name for display only. */
export interface Invitation {
  clientId: string;
  workspaceName: string;
}

const PAGE = 'https://chani-pappenhaim.github.io/claude-team-sync/';
const MAX_NAME = 80;

const pathOf = ({ clientId, workspaceName }: Invitation) => `${clientId}/${encodeURIComponent(workspaceName)}`;

/** The link to share. Everything after the # stays in the browser and is not sent to the site. */
export const invitationLink = (invitation: Invitation) => `${PAGE}#${pathOf(invitation)}`;

/** The address of an invitation inside the window. */
export const invitationPath = (invitation: Invitation) => `invite/${pathOf(invitation)}`;

/** Reads what a person pasted: the whole invitation link, or only the client id. */
export function readPasted(text: string): Invitation | null {
  const pasted = text.trim();
  if (isClientId(pasted)) return { clientId: pasted, workspaceName: '' };
  return pasted.startsWith(`${PAGE}#`) ? readInvitation(`team-sync://join/${pasted.slice(PAGE.length + 1)}`) : null;
}

/** Reads the address that the invitation page opens. Any site can open such an address, so anything unusual is refused. */
export function readInvitation(address: string): Invitation | null {
  const [, clientId, encoded] = /^team-sync:(?:\/\/)?join\/([\d.]+)\/([^/?#\s"]*)\/?$/.exec(address) ?? [];
  if (!clientId || encoded === undefined || !isClientId(clientId)) return null;
  try {
    return { clientId, workspaceName: decodeURIComponent(encoded).slice(0, MAX_NAME) };
  } catch {
    return null;
  }
}
