import { useState } from 'react';
import { useMutation, useQuery } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { Button, Empty, feel, Item, List, Person, say, Wait } from '../../kit';
import { sheets } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { newEvening } from './evening';
import { Ask, Gap, serverNow, Trouble, useWords } from './parts';

export default function PersonSheet({ params: { personId, roomId }, close }: SheetProps<'crew-person'>) {
  const t = useT(copy);
  const f = useFormat();
  const words = useWords();
  const friends = useQuery('friends.list');
  const room = useQuery('rooms.get', { roomId: roomId ?? '' }, { enabled: roomId !== undefined });
  const [asking, setAsking] = useState<'remove' | 'block' | 'kick' | null>(null);
  const friend = friends.data?.find(({ id }) => id === personId);
  const member = room.data?.people.find(({ id }) => id === personId);
  const person = friend ?? member;
  const gone = (text: string) => () => {
    feel('odmowa');
    say(text);
    close();
  };
  const remove = useMutation('friends.remove', { onSuccess: gone(t('removed')) });
  const block = useMutation('friends.block', { onSuccess: gone(words.done.blocked) });
  const kick = useMutation('rooms.removeMember', { onSuccess: gone(t('kicked')) });

  if (!person) {
    if (friends.status === 'error') return <Trouble error={friends.error} height={320} onAgain={() => void friends.refetch()} />;
    if (friends.status === 'loading' || (roomId && room.status === 'loading')) return <Wait height={320} blocks={[2, 0.6, 0.6]} />;
    return <Empty height={200} title={t('noFriends')}>{t('nobody')}</Empty>;
  }
  return (
    <Gap>
      <header className="cr-person">
        <Person name={person.name} id={person.id} avatar={person.avatar} size={76} silent />
        <h1>{person.name}</h1>
        <p>
          {friend ? `${t('level', { level: friend.level })}. ${t('since', { date: f.date(friend.since) })}` : member?.owner ? t('host') : null}
          {friend?.lastVisit ? <span>{t('lately', { venue: friend.lastVisit.venue.name, date: f.day(friend.lastVisit.date, { now: serverNow() }) })}</span> : null}
        </p>
      </header>
      {asking === 'block' ? <Ask what="blockPerson" busy={block.busy} error={block.error} onYes={() => void block.run({ personId })} onNo={() => setAsking(null)} /> : null}
      {asking === 'remove' ? <Ask title={t('removeAsk')} body={t('removeText')} busy={remove.busy} error={remove.error} onYes={() => void remove.run({ personId })} onNo={() => setAsking(null)} /> : null}
      {asking === 'kick' && roomId ? <Ask title={t('kickAsk')} body={t('kickText')} busy={kick.busy} error={kick.error} onYes={() => void kick.run({ roomId, personId })} onNo={() => setAsking(null)} /> : null}
      {asking ? null : (
        <>
          {friend && !roomId ? <Button onPress={() => { close(); void newEvening(); }}>{t('newEvening')}</Button> : null}
          <List label={person.name}>
            {roomId && room.data?.mine && member && !member.me ? <Item icon="out" arrow={false} onPress={() => setAsking('kick')}>{t('kick')}</Item> : null}
            {friend ? <Item icon="minus" arrow={false} onPress={() => setAsking('remove')}>{t('remove')}</Item> : null}
            <Item icon="lock" arrow={false} onPress={() => setAsking('block')}>{words.buttons.block}</Item>
            <Item icon="flag" arrow={false} onPress={() => sheets.open('report', { target: 'person', targetId: personId })}>{words.buttons.report}</Item>
          </List>
        </>
      )}
    </Gap>
  );
}
