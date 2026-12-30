import { useRef, type CSSProperties } from 'react';
import type { Room } from '../../api/contract';
import { useMutation, useSession, type ApiError } from '../../api';
import { useT } from '../../i18n/core';
import { Button, Empty, feel, Icon, IconButton, Person, Photo, toneFor } from '../../kit';
import { router } from '../../shell/app';
import { useFlip } from '../ekipa/flip';
import { Call, Refusal } from '../ekipa/parts';
import { copy } from './copy';

/** The vote is there at once: the faces move before the server answers. */
export function useVote(): NonNullable<Parameters<typeof useMutation<'rooms.vote'>>[1]> {
  const me = useSession()?.me?.id ?? '';
  return {
    optimistic: (change, { roomId, venueId }) =>
      change('rooms.get', (now) => ({
        ...now,
        votes: now.votes.map((one) => {
          const voters = [...one.voters.filter((id) => id !== me), ...(one.venue.id === venueId ? [me] : [])];
          return { ...one, voters, count: voters.length, mine: one.venue.id === venueId };
        }),
      }), (args) => args.roomId === roomId),
    onSuccess: () => feel('klocek'),
  };
}

/** The answer to "where": every vote makes a place a little bigger and its bar longer. */
export function Votes({ room, over, onAdd, adding, error }: { room: Room; over: boolean; onAdd(): void; adding: boolean; error: ApiError | null }) {
  const t = useT(copy);
  const vote = useMutation('rooms.vote', useVote());
  const box = useRef<HTMLDivElement>(null);
  // The server puts the leader first. Here places keep their spot and only grow, so nothing runs from under a finger.
  const order = useRef<string[]>([]);
  for (const { venue } of room.votes) if (!order.current.includes(venue.id)) order.current.push(venue.id);
  const votes = order.current.flatMap((id) => room.votes.find(({ venue }) => venue.id === id) ?? []);
  useFlip(box, votes.map(({ venue, count }) => `${venue.id}${count}`).join());
  const most = Math.max(0, ...votes.map(({ count }) => count));
  const leads = votes.filter(({ count }) => count === most).length === 1 && most > 0;
  const name = new Map(room.people.map((person) => [person.id, person]));

  if (!votes.length) {
    return over ? <Empty title={t('noVotes')}>{t('whereOver')}</Empty> : <><Call title={t('whereEmpty')} text={t('whereEmptyText')}><Button icon="plus" busy={adding} onPress={onAdd}>{t('addPlace')}</Button></Call><Refusal error={error} /></>;
  }
  return (
    <div ref={box} className="room-votes">
      {votes.map(({ venue, count, voters, mine }, i) => (
        <div key={venue.id} className="room-place k-rise" data-venue={venue.id} data-flip={venue.id} data-mine={mine || undefined} style={{ '--turn': Math.min(i, 6), minHeight: 96 + Math.min(count, 5) * 16 } as CSSProperties}>
          <button
            type="button" className="room-cover" data-press="" aria-pressed={mine} aria-disabled={over || undefined}
            aria-label={`${venue.name}, ${count ? t('votes', { count }) : t('noVotes')}${mine ? `, ${t('myVote')}` : ''}`}
            onPointerDown={() => !over && feel('ugiecie')}
            onClick={() => (over ? feel('opor') : void vote.run({ roomId: room.id, venueId: mine ? null : venue.id }))}
          />
          <span className="room-photo" data-tone={toneFor(venue.id)}>{venue.cover ? <Photo photo={venue.cover} /> : <Icon name="pin" size={24} />}</span>
          <span className="room-main">
            <strong>{venue.name}</strong>
            <small>{count ? t('votes', { count }) : t('noVotes')}{leads && count === most ? <b className="k-tag">{t('leads')}</b> : null}</small>
            <span className="room-bar"><i style={{ '--part': room.members ? count / room.members : 0 } as CSSProperties} /></span>
            {count ? <span className="room-faces" aria-hidden="true">{voters.slice(0, 6).map((id) => <span key={id}><Person name={name.get(id)?.name ?? t('someone')} id={id} avatar={name.get(id)?.avatar ?? null} size={26} silent /></span>)}</span> : null}
          </span>
          <span className="room-side">
            {over ? null : <span className="room-tick" aria-hidden="true">{mine ? <Icon name="check" size={14} weight={3} /> : null}</span>}
            <IconButton icon="info" look="bare" size={44} label={t('about', { name: venue.name })} onPress={(press) => router.push('guest.venue', { venueId: venue.id }, press)} />
          </span>
        </div>
      ))}
      <Refusal error={vote.error ?? error} />
    </div>
  );
}
