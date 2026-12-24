import { roomNameFor, type Channel } from '../core/channel.ts';
import type { TeamChat } from './ports.ts';

/** A private channel for a few people, which this plugin opened and marked. */
export interface Room {
  id: string;
  /** Everyone who is in it now, sorted. */
  people: string[];
}

export interface RoomKind {
  /** The description that marks the channels of this kind. */
  mark: string;
  /** The beginning of the name of a new channel. */
  name: string;
}

const isMarked = (mark: string) => (c: Channel) => c.purpose === mark && c.purposeSetBy === c.creator;

/** The person's rooms of one kind, oldest first, with the people who are in them now. */
export async function findRooms(chat: TeamChat, { mark }: RoomKind): Promise<Room[]> {
  const marked = (await chat.myChannels()).filter(isMarked(mark)).sort((a, b) => a.createdAt - b.createdAt);
  return Promise.all(marked.map(async ({ id }) => ({ id, people: (await chat.memberIds(id)).sort() })));
}

/** Finds the room with exactly these people, or opens one. A chosen name is only for a new one. Anyone in a room can add others, so it is checked every time. */
export async function openRoom(chat: TeamChat, kind: RoomKind, user: string, others: string[], chosenName: string | null = null): Promise<Room> {
  const people = [...new Set([...others, user])].sort();
  const existing = (await findRooms(chat, kind)).find((room) => room.people.join() === people.join());
  if (existing) return existing;
  const everyone = await chat.people();
  const handles = people.map((id) => everyone.find((p) => p.id === id)?.handle ?? id);
  const { id } = await chat.createChannel(chosenName ?? roomNameFor(kind.name, handles), chosenName !== null);
  await chat.setPurpose(id, kind.mark);
  await chat.addToChannel(id, people.filter((p) => p !== user));
  return { id, people };
}
