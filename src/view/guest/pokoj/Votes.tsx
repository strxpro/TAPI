import { useRef } from 'react';
import type { Room } from '../../api/contract';
import { useMutation, useSession } from '../../api';
import { useT } from '../../i18n/core';
import { Block, Empty, feel, Person, Stack, Text, toneFor, Word } from '../../kit';
import { sheets } from '../../shell/app';
import { Refusal } from '../ekipa/parts';
import { copy } from './copy';

/** More than this and the places scroll instead of getting too thin to read. */
const FIT = 4;

/** The answer to "where": every vote makes a place bigger, and the others give way. */
export function Votes({ room, over }: { room: Room; over: boolean }) {
  const t = useT(copy);
  const me = useSession()?.me?.id ?? '';
  const vote = useMutation('rooms.vote', {
    optimistic: (change, { roomId, venueId }) =>
      change('rooms.get', (now) => ({
        ...now,
        votes: now.votes.map((one) => {
          const voters = [...one.voters.filter((id) => id !== me), ...(one.venue.id === venueId ? [me] : [])];
          return { ...one, voters, count: voters.length, mine: one.venue.id === venueId };
        }),
      }), (args) => args.roomId === roomId),
    onSuccess: () => feel('klocek'),
  });
  // The server puts the leader first. Here places keep their spot and only grow, so nothing runs from under a finger.
  const order = useRef<string[]>([]);
  for (const { venue } of room.votes) if (!order.current.includes(venue.id)) order.current.push(venue.id);
  const votes = order.current.flatMap((id) => room.votes.find(({ venue }) => venue.id === id) ?? []);
  // The faces already count the votes; until this person has one, the blocks say what a touch does.
  const quiet = !over && !votes.some(({ mine }) => mine);
  const name = new Map(room.people.map((person) => [person.id, person]));

  const add = async () => {
    const chosen = await sheets.ask('room-place', {});
    if (chosen) await vote.run({ roomId: room.id, venueId: chosen.venueId });
  };
  if (!votes.length) {
    return over ? <Empty grow={3.6} title={t('noVotes')}>{t('whereOver')}</Empty> : <Empty tone="wine" grow={3.6} title={t('whereEmpty')} next={{ name: t('addPlace'), onPress: () => void add(), busy: vote.busy }}>{t('whereEmptyText')}</Empty>;
  }
  const blocks = (
    <>
      {votes.map(({ venue, count, voters, mine }) => (
        <Block key={venue.id} grow={0.75 + count * 0.75} tempo="choose" tone={toneFor(venue.id)} pad="12px 20px 14px" disabled={over} pressed={mine} data={{ 'data-venue': venue.id }}
          label={`${venue.name}, ${count ? t('votes', { count }) : t('noVotes')}${mine ? `, ${t('myVote')}` : ''}`}
          onPress={() => void vote.run({ roomId: room.id, venueId: mine ? null : venue.id })}
        >
          <Word valign="middle">{venue.name}</Word>
          <div className="room-voters">
            <span className="room-faces">{voters.slice(0, 5).map((id) => <Person key={id} name={name.get(id)?.name ?? t('someone')} id={id} avatar={name.get(id)?.avatar ?? null} tone="flip" size={34} silent />)}</span>
            <Text kind="small">{mine ? t('myVote') : quiet ? t('vote') : count ? t('votes', { count }) : t('noVotes')}</Text>
          </div>
        </Block>
      ))}
      {over ? null : <Block key="add" tone="active" grow={0.62} pad="10px 20px" onPress={() => void add()} className={vote.busy ? 'k-breathe' : ''}><Word align="middle" valign="middle">{t('addPlace')}</Word></Block>}
    </>
  );
  return votes.length > FIT ? (
    <div className="room-scroll" style={{ '--grow': 3.6 } as React.CSSProperties}>
      <Stack height={votes.length * 104 + 84}>{blocks}</Stack>
      <Refusal error={vote.error} />
    </div>
  ) : (
    <Stack grow={3.6}>
      {blocks}
      {vote.error ? <div style={{ flex: 'none' }}><Refusal error={vote.error} /></div> : null}
    </Stack>
  );
}
