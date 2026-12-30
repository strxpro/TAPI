import { useMutation, useQuery } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { Button, Empty, Item, List, Person, say, Text, Wait } from '../../kit';
import { sheets } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { Gap, SheetTitle, Trouble, useWords } from './parts';

export default function FriendsSheet(_: SheetProps<'crew-friends'>) {
  const t = useT(copy);
  const f = useFormat();
  const words = useWords();
  const friends = useQuery('friends.list');
  const blocked = useQuery('friends.blocked');
  const unblock = useMutation('friends.unblock', { onSuccess: () => say(words.done.undone) });
  return (
    <>
      <SheetTitle>{t('friends')}</SheetTitle>
      <Gap>
        {friends.status === 'loading' ? <Wait rows={4} /> : null}
        {friends.status === 'error' ? <Trouble error={friends.error} height={300} onAgain={() => void friends.refetch()} /> : null}
        {friends.data?.length === 0 ? <Empty height={300} title={t('noFriends')} next={{ name: words.buttons.invite, onPress: () => sheets.replace('crew-invite', { kind: 'friend' }) }}>{t('noFriendsText')}</Empty> : null}
        {friends.data?.length ? (
          <>
            <List label={t('friends')}>
              {friends.data.map(({ id, name, avatar, level, lastVisit }) => (
                <Item key={id} start={<Person name={name} id={id} avatar={avatar} size={48} silent />} sub={lastVisit ? t('last', { venue: lastVisit.venue.name, date: f.day(lastVisit.date) }) : t('level', { level })} onPress={() => sheets.open('crew-person', { personId: id })}>{name}</Item>
              ))}
            </List>
            <Button onPress={() => sheets.open('crew-invite', { kind: 'friend' })}>{words.buttons.invite}</Button>
          </>
        ) : null}
        <Button tone="block" onPress={() => sheets.open('crew-code', {})}>{t('haveCode')}</Button>
        {blocked.data?.length ? (
          <List title={t('blocked')}>
            {blocked.data.map(({ id, name }) => (
              <Item key={id} end={<Text kind="small">{words.buttons.unblock}</Text>} label={`${words.buttons.unblock}: ${name}`} disabled={unblock.busy} onPress={() => void unblock.run({ personId: id })}>{name}</Item>
            ))}
          </List>
        ) : null}
      </Gap>
    </>
  );
}
