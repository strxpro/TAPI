/** Which questions a person still has to hear, and small answers prepared for them. Pure, no React. */
import type { HeardFrom, InterestId, Me } from '../../api/contract';
import { cleanHandle, HANDLE, isHandle } from '../../config/business';

export const STEPS = ['name', 'surname', 'year', 'likes', 'town', 'heard', 'face', 'ticks', 'hello'] as const;
export type StepId = (typeof STEPS)[number];

/** What the person has said so far. Nothing leaves the phone before the terms are accepted. */
export interface Draft {
  name: string;
  surname: string;
  year: number | null;
  /** Born exactly as many years ago as the account needs: said to have had the birthday already. */
  sure: boolean;
  likes: InterestId[];
  heard: HeardFrom | null;
  photo: { file: Blob; url: string } | null;
  nick: string;
  offers: boolean;
}

/** `given`: what Google or Apple said. `townKnown`: chosen or found on this phone before. */
export function lacking(me: Me, given: { name: string; surname: string }, townKnown: boolean): StepId[] {
  const asks: Record<StepId, boolean> = {
    name: !me.name && !given.name,
    surname: !me.surname && !given.surname,
    year: !me.birthYear,
    likes: !me.interests.length,
    town: !me.town && !townKnown,
    heard: !me.heardFrom,
    face: !me.avatar || !me.handle,
    ticks: !me.termsAccepted,
    hello: true,
  };
  return STEPS.filter((step) => asks[step]);
}

const PLAIN: Record<string, string> = { ł: 'l', ø: 'o', đ: 'd', ß: 'ss', æ: 'ae', œ: 'oe' };
/** A nick from the first name, or nothing when it cannot be written that way. `turn`: the next idea, when that one is taken. */
export function nickFrom(name: string, turn: number, id: string): string {
  const bare = name.toLowerCase().replace(/[łøđßæœ]/g, (sign) => PLAIN[sign] ?? '').normalize('NFD').replace(/[^a-z0-9]/g, '').slice(0, HANDLE.max - 4);
  let seed = 7;
  for (const sign of id) seed = (seed * 31 + sign.charCodeAt(0)) % 9973;
  // Never the year of birth and never the surname: a nick is seen by others.
  const nick = cleanHandle(turn === 0 ? bare : `${bare}.${10 + ((seed * turn) % 89)}`);
  return bare && isHandle(nick) ? nick : '';
}
