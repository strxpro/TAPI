/** Where a touch on a person or a conversation leads, and when somebody who sets out now will be there. */
import { useEffect, useState } from 'react';
import { data, isApiError, metresBetween, minutesOnFoot } from '../../api';
import type { HereNow, Id, Person, TalkCard } from '../../api/contract';
import { location } from '../../feel/bridge';
import { useT } from '../../i18n/core';
import { hueFor, type Barwa } from '../../theme';
import { feel, useAct, type Act, type Press } from '../../kit';
import { router, sheets } from '../../shell/app';
import { tell, useNever, useTold, type Told } from './told';
import { words } from './words';

const MINUTE = 60_000;
/** When the phone does not say how far it is, and farther than anybody walks. */
const USUAL = { min: 30, walk: 45 } as const;

/** The conversation of two, started when there is none yet. The answer is for the button that asked. */
export async function writeTo(personId: Id, talkId?: Id | null, press?: Press) {
  if (talkId) {
    router.push('guest.talk', { talkId }, press);
    return { ok: true, error: null };
  }
  const done = await data.write('talks.openPair', { personId }, { reason: 'crew' });
  if (done.ok) router.push('guest.talk', { talkId: done.value.id }, press);
  return done;
}
export const openCard = ({ id, kind }: Pick<TalkCard, 'id' | 'kind'>, press?: Press): void =>
  void (kind === 'evening' ? router.push('guest.room', { roomId: id }, press) : router.push('guest.talk', { talkId: id }, press));
export const openFriend = (personId: Id, press?: Press): void => void router.push('guest.friend', { personId }, press);

let last: { lat: number; lng: number } | null = null;
/** Where the phone is, only when the person has already allowed it. Never asks. */
export function useSpot(): { lat: number; lng: number } | null {
  const [spot, setSpot] = useState(last);
  useEffect(() => {
    let mounted = true;
    void (async () => {
      if ((await location.permission()) !== 'granted') return;
      const found = await location.get();
      if (found.status !== 'ok') return;
      last = { lat: found.lat, lng: found.lng };
      if (mounted) setSpot(last);
    })().catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);
  return spot;
}
/** To the next full five minutes: „17:50”, not „17:47”. Every hour that is offered anywhere is rounded like this, so that they agree. */
export const roundUp = (at: number): string => new Date(Math.ceil(at / (5 * MINUTE)) * 5 * MINUTE).toISOString();
export function arrival(here: Pick<HereNow, 'lat' | 'lng'>, spot: { lat: number; lng: number } | null, now: number): string {
  const walk = spot ? minutesOnFoot(metresBetween(spot, here)) : USUAL.min;
  return roundUp(now + (walk > USUAL.walk ? USUAL.min : walk) * MINUTE);
}

export interface Coming {
  /** When I would be there. */
  at: string;
  /** I have already said so, and for this hour. */
  told: Told | null;
  act: Act;
  never: Act;
  way(): void;
}
export function useComing(person: Person, here: HereNow): Coming {
  const t = useT(words);
  const at = arrival(here, useSpot(), data.serverNow());
  const told = useTold(here.messageId);
  const name = person.name.trim().split(/\s+/)[0] ?? person.name;
  const act = useAct(async () => {
    const done = await tell({ ...here, person }, at);
    if (done.ok) feel('poszlo');
    return done;
  }, { fail: (error) => (isApiError(error, 'expired') ? t('leftAlready') : undefined) });
  const never = useNever(told, name, act.reset);
  return { at, told, act, never, way: () => { feel('dotyk'); sheets.open('way', { lat: here.lat, lng: here.lng, name: here.venue?.name ?? t('onMap'), distanceM: null, person: { id: person.id, name } }); } };
}

/** A card must not melt into the ground it lies on: a colour close to it takes the one across the circle. */
export function dye(what: Barwa, ground: number): number {
  const own = hueFor(what);
  const apart = Math.abs(((own - ground + 540) % 360) - 180);
  return apart < 34 ? (ground + 150) % 360 : own;
}

export const bare = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').toLocaleLowerCase().trim();

/** „Jestem tu” from outside a conversation: where I am, and then who may know. Nobody is told by himself. */
export async function sayWhere(): Promise<void> {
  const said = await sheets.ask('talk-add', { talkId: '', step: 'here' });
  if (said?.type === 'here') await sheets.ask('talk-to', { what: 'here', here: 'venue' in said ? { venueId: said.venue.id } : { point: said.point } });
}
