import type { CSSProperties } from 'react';
import type { Friend, Room, RoomCard } from '../../api/contract';
import { useMutation, useSession, venueToday } from '../../api';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { counted } from '../../i18n/glossary';
import { Button, Person, pressOf, SwitchRow } from '../../kit';
import { router, sheets } from '../../shell/app';
import { copy } from './copy';
import { newEvening } from './evening';
import { cap, Refusal, serverNow } from './parts';

export const isOut = (friend: Friend): boolean => friend.lastVisit?.date === venueToday(serverNow());

/** Who goes where, as far as they want it known, and what we do about it together. */
export function Live({ friends, evening, room }: { friends: readonly Friend[]; evening: RoomCard | undefined; room: Room | undefined }) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const me = useSession()?.me;
  const update = useMutation('profile.update', {
    optimistic: (change, { privacy }) => change('session.get', (session) => (session.me ? { ...session, me: { ...session.me, privacy: { ...session.me.privacy, ...privacy } } } : session)),
  });
  const dayOf = (friend: Friend) => friend.lastVisit?.date ?? '';
  const people = [...friends].sort((a, b) => dayOf(b).localeCompare(dayOf(a)));
  return (
    <>
      <div className="cr-rows">
        {people.map((friend, i) => {
          const { id, name, avatar, lastVisit } = friend;
          const out = isOut(friend);
          return (
            <div key={id} className="cr-row k-rise" style={{ '--turn': Math.min(i, 6) } as CSSProperties}>
              <button type="button" className="cr-cover" data-press="" aria-label={name} onClick={() => sheets.open('crew-person', { personId: id })} />
              <span className="cr-face"><Person name={name} id={id} avatar={avatar} size={46} silent />{out ? <i /> : null}</span>
              <span className="cr-main">
                <strong>{name}</strong>
                <small data-acc={out || undefined}>{!lastVisit ? t('silent') : out ? t('today', { venue: lastVisit.venue.name }) : t('lately', { venue: lastVisit.venue.name, date: f.day(lastVisit.date, { now: serverNow() }) })}</small>
              </span>
              {lastVisit ? <button type="button" className="cr-act" data-main={out || undefined} data-press="" aria-label={`${t('show1')}: ${lastVisit.venue.name}`} onClick={(event) => router.push('guest.venue', { venueId: lastVisit.venue.id }, pressOf(event, event.currentTarget))}>{t('show1')}</button> : null}
            </div>
          );
        })}
      </div>
      <section className="cr-call k-rise" style={{ '--turn': 4 } as CSSProperties}>
        {evening ? (
          <>
            <h2>{evening.name}</h2>
            <p>{cap(f.moment(evening.startsAt, { now: serverNow() }))}, {counted(locale, evening.members, 'person')}. {evening.leading ? t('leads', { venue: evening.leading.name }) : t('noPlace')}</p>
            <Button morph={`room-${evening.id}`} onPress={(press) => router.push('guest.room', { roomId: evening.id }, press)}>{t('openIt')}</Button>
            {room?.code ? <Button look="soft" size="small" icon="share" onPress={() => room.code && sheets.open('crew-invite', { kind: 'room', code: room.code, name: evening.name })}>{t('inviteCrew')}</Button> : null}
          </>
        ) : (
          <>
            <h2>{t('nextEvening')}</h2>
            <p>{t('nextText')}</p>
            <Button onPress={() => void newEvening()}>{t('newEvening')}</Button>
          </>
        )}
      </section>
      {me ? (
        <div className="cr-share">
          <SwitchRow icon="pin" sub={t('shareVisitsText')} value={me.privacy.friendsSeeVisits} disabled={update.busy} onChange={(next) => void update.run({ privacy: { friendsSeeVisits: next } })}>{t('shareVisits')}</SwitchRow>
        </div>
      ) : null}
      <Refusal error={update.error} />
      <p className="cr-note">{t('liveNote')}</p>
    </>
  );
}
