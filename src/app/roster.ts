import { channelNameFor, channelOf, describeChannel, leadsOf, projectsIn, type Channel } from '../core/channel.ts';
import { ChatError, UserError } from '../core/errors.ts';
import { findMember, findPerson, requireLead, type Member, type Person } from '../core/team.ts';
import { scopeOf, type LocalStore, type Project, type Settings, type TeamChat } from './ports.ts';

const FRESH_MS = 5 * 60_000;
const NAMES_FRESH_MS = 24 * 60 * 60_000;

interface Snapshot {
  channel: Channel;
  fetchedAt: number;
  namesFetchedAt: number;
  members: Member[];
}

export interface TeamContext {
  chat: TeamChat;
  local: LocalStore;
  settings: Settings;
  project: Project;
}

/** Knows the project's channel, who is in it and who leads. */
export class Roster {
  private readonly context: TeamContext;
  private readonly name: string;

  constructor(context: TeamContext) {
    this.context = context;
    this.name = `teams/${scopeOf(context.settings, context.project)}`;
  }

  /** Members as last seen, without contacting the chat service. */
  known(): Member[] {
    return this.snapshot()?.members ?? [];
  }

  /** The person who opened the project's channel, as last seen. */
  opener(): string {
    return this.snapshot()?.channel.creator ?? '';
  }

  async members(): Promise<Member[]> {
    const snapshot = this.snapshot();
    return snapshot && Date.now() - snapshot.fetchedAt < FRESH_MS ? snapshot.members : this.refresh();
  }

  async channelId(): Promise<string> {
    await this.members();
    return this.snapshot()!.channel.id;
  }

  async refresh(): Promise<Member[]> {
    const { chat, local } = this.context;
    const channel = await this.locate();
    const snapshot = this.snapshot();
    const areNamesFresh = !!snapshot && Date.now() - snapshot.namesFetchedAt < NAMES_FRESH_MS;
    const known = new Map<string, Person>(areNamesFresh ? snapshot.members.map((m) => [m.id, m]) : []);
    const people = await Promise.all((await chat.memberIds(channel.id)).map(async (id) => known.get(id) ?? chat.person(id)));
    const leads = leadsOf(channel);
    const members = people
      .filter((p) => p !== null)
      .map(({ id, handle, name }) => ({ id, handle, name, isLead: leads.includes(id) }));
    local.write(this.name, {
      channel, members, fetchedAt: Date.now(), namesFetchedAt: areNamesFresh ? snapshot.namesFetchedAt : Date.now(),
    } satisfies Snapshot);
    return members;
  }

  /** Opens the project's channel. The person who opens it leads the team. */
  async open(chosenName: string | null = null): Promise<Member[]> {
    const { chat, project } = this.context;
    const mine = projectsIn(await chat.myChannels());
    if (mine.some((p) => p.id === project.id || p.name === project.name)) throw new UserError('PROJECT_EXISTS');
    const channel = await chat.createChannel(chosenName ?? channelNameFor(project.name), chosenName !== null);
    await chat.setPurpose(channel.id, describeChannel(project, []));
    return this.refresh();
  }

  async setLead(nameOrHandle: string, isLead: boolean): Promise<Member> {
    const { chat, settings, project } = this.context;
    const members = await this.refresh();
    const { channel } = this.snapshot()!;
    if (channel.creator !== settings.user) throw new UserError('Only the person who opened the project channel can change roles.');
    const member = findMember(members, nameOrHandle);
    if (member.id === channel.creator) throw new UserError('The person who opened the project channel always stays a team lead.');
    const others = leadsOf(channel).filter((id) => id !== channel.creator && id !== member.id);
    await chat.setPurpose(channel.id, describeChannel(project, isLead ? [...others, member.id] : others));
    await this.refresh();
    return { ...member, isLead };
  }

  async invite(nameOrHandle: string): Promise<Person> {
    const { chat, settings } = this.context;
    const members = await this.refresh();
    requireLead(members, settings.user, 'add teammates');
    const person = findPerson(await chat.people(), nameOrHandle, (wanted) =>
      `Nobody called "${wanted}" is in the Slack workspace. Invite them to the workspace in Slack first.`);
    if (members.some((m) => m.id === person.id)) throw new UserError(`${person.name} is already on the team.`);
    await chat.addToChannel(this.snapshot()!.channel.id, [person.id]);
    await this.refresh();
    return person;
  }

  async dismiss(nameOrHandle: string): Promise<Member> {
    const { chat, settings } = this.context;
    const members = await this.refresh();
    requireLead(members, settings.user, 'remove teammates');
    const { channel } = this.snapshot()!;
    const member = findMember(members, nameOrHandle);
    if (member.id === settings.user) throw new UserError('You cannot remove yourself from the team.');
    if (member.id === channel.creator) throw new UserError('The person who opened the project channel cannot be removed.');
    if (member.isLead && channel.creator === settings.user) await this.setLead(member.id, false);
    await chat.removeFromChannel(channel.id, member.id);
    await this.refresh();
    return member;
  }

  /** Keeps using the channel found first, so that a look-alike cannot take its place. */
  private async locate(): Promise<Channel> {
    const { chat, local, project } = this.context;
    const known = this.snapshot()?.channel.id;
    if (known) {
      try {
        if ((await chat.memberIds(known)).includes(this.context.settings.user)) return await chat.channel(known);
      } catch (error) {
        if (!(error instanceof ChatError && ['channel_not_found', 'not_in_channel'].includes(error.code))) throw error;
      }
      local.remove(this.name);
    }
    const found = channelOf(await chat.myChannels(), project.id);
    if (!found) {
      throw new UserError('You are not in the team of this project anymore. Ask the team lead to add you.');
    }
    return found;
  }

  private snapshot(): Snapshot | null {
    return this.context.local.read<Snapshot>(this.name);
  }
}
