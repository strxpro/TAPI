import { useState } from 'react';
import { useMutation, useQuery } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { Block, Button, feel, Line, Person, say, Text, toneFor, Wait, Word } from '../../kit';
import { sheets } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { newEvening } from './Crew';
import { Ask, firstName, Gap, Trouble, useWords } from './parts';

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
    return <Block height={200}><Word heading={2} valign="middle">{t('noFriends')}</Word><Text>{t('nobody')}</Text></Block>;
  }
  return (
    <Gap>
      <Block tone={toneFor(person.id)} height={262} pad="20px 22px 20px">
        <Person name={person.name} id={person.id} avatar={person.avatar} tone="flip" size={72} silent />
        <Word heading={2} label={person.name}>{firstName(person.name)}</Word>
        <Text kind="small" style={{ marginTop: 8 }}>
          {friend?.lastVisit ? t('last', { venue: friend.lastVisit.venue.name, date: f.day(friend.lastVisit.date) }) : friend ? `${t('level', { level: friend.level })}. ${t('since', { date: f.date(friend.since) })}` : member?.owner ? t('host') : person.name}
        </Text>
      </Block>
      {asking === 'block' ? <Ask what="blockPerson" busy={block.busy} error={block.error} onYes={() => void block.run({ personId })} onNo={() => setAsking(null)} /> : null}
      {asking === 'remove' ? <Ask title={t('removeAsk')} body={t('removeText')} busy={remove.busy} error={remove.error} onYes={() => void remove.run({ personId })} onNo={() => setAsking(null)} /> : null}
      {asking === 'kick' && roomId ? <Ask title={t('kickAsk')} body={t('kickText')} busy={kick.busy} error={kick.error} onYes={() => void kick.run({ roomId, personId })} onNo={() => setAsking(null)} /> : null}
      {asking ? null : (
        <>
          {friend && !roomId ? <Button onPress={() => { close(); void newEvening(); }}>{t('newEvening')}</Button> : null}
          {friend ? <Button tone="block" onPress={() => setAsking('remove')}>{t('remove')}</Button> : null}
          {roomId && room.data?.mine && member && !member.me ? <Button tone="block" onPress={() => setAsking('kick')}>{t('kick')}</Button> : null}
          <Line height={64}>
            <Button size="small" tone="block" onPress={() => setAsking('block')}>{words.buttons.block}</Button>
            <Button size="small" tone="block" onPress={() => sheets.open('report', { target: 'person', targetId: personId })}>{words.buttons.report}</Button>
          </Line>
        </>
      )}
    </Gap>
  );
}
