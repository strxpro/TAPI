import { useState } from 'react';
import { data, requireSession, useMutation, useProblem, useQuery, useSession } from '../../api';
import { makeLink, type Id, type RoomCard } from '../../api/contract';
import { share } from '../../feel/bridge';
import { useFormat, useT } from '../../i18n/core';
import { feel, Icon, Item, List, say, SheetHead, Text, Wait } from '../../kit';
import { router, sheets } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { Trouble } from './parts';
import './lokal.css';

const HURRY_MS = 700;

/** The place goes to an evening that is already planned, to a new one, or to anybody as a link. */
export default function InviteCrew({ params, close }: SheetProps<'venue-invite'>) {
  const t = useT(copy);
  const f = useFormat();
  const venue = useQuery('venues.get', params);
  const signedIn = Boolean(useSession()?.me);
  const rooms = useQuery('rooms.mine', {}, { enabled: signedIn });
  const send = useMutation('rooms.send');
  const problem = useProblem(send.error, data.serverNow());
  const [to, setTo] = useState<Id | null>(null);
  /** When it went. The second tap of a hurried finger must not open the evening it was sent to. */
  const [sent, setSent] = useState<Readonly<Record<Id, number>>>({});
  if (venue.status === 'error') return <Trouble error={venue.error} onAgain={venue.refetch} what="thing" />;
  if (venue.status !== 'ready') return <Wait blocks={[0.6, 1.4]} />;
  const { id: venueId, name, slug } = venue.data;
  const now = data.serverNow();
  const coming = (rooms.data ?? []).filter((room) => Date.parse(room.revealAt) > now);

  const give = async (roomId: Id): Promise<boolean> => {
    if (send.busy) return false;
    setTo(roomId);
    const done = await send.run({ roomId, content: { type: 'venue', venueId } });
    setTo(null);
    if (done.ok) {
      feel('zgoda');
      setSent((before) => ({ ...before, [roomId]: performance.now() }));
    } else if (done.error) feel('odmowa');
    return done.ok;
  };
  const fresh = async () => {
    const made = await requireSession(() => sheets.ask('crew-new', {}), 'crew');
    if (!made) return;
    const done = await data.write('rooms.send', { roomId: made.roomId, content: { type: 'venue', venueId } }, {});
    if (!done.ok && done.error) say(t('notSent', { name }), { urgent: true });
    router.push('guest.room', { roomId: made.roomId });
  };
  const row = (room: RoomCard) => {
    const at = sent[room.id];
    const done = at !== undefined;
    return (
      <Item
        key={room.id} icon="people" sub={`${f.moment(room.startsAt, { now })} · ${t('crewPeople', { count: room.members })}`} arrow={false} disabled={to === room.id} label={done ? undefined : t('crewSend', { name: room.name })}
        end={done ? <span className="k-tag k-pop"><Icon name="check" size={12} weight={2.8} />{t('crewSent')}</span> : <Icon name="arrow" size={16} />}
        onPress={() => {
          if (!done) return void give(room.id);
          if (performance.now() - at < HURRY_MS) return;
          close();
          router.push('guest.room', { roomId: room.id });
        }}
      >{room.name}</Item>
    );
  };
  return (
    <div className="v-sheet">
      <SheetHead title={t('crewTitle')} sub={t('crewSub', { name })} />
      {signedIn && rooms.status === 'loading' ? <Wait blocks={[0.8]} /> : null}
      {coming.length ? <List>{coming.map(row)}</List> : null}
      {problem ? <div role="alert"><Text kind="small">{problem.title}. {problem.body}</Text></div> : null}
      <List>
        <Item icon="plus" sub={t('crewNewSub')} onPress={() => void fresh()}>{t('crewNew')}</Item>
        <Item icon="share" sub={t('crewLinkSub')} onPress={() => void share({ text: name, url: makeLink('venue', slug) })}>{t('crewLink')}</Item>
      </List>
    </div>
  );
}
