import { useMutation, useQuery } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { Button, Empty, Item, List, Person, say, Wait } from '../../kit';
import { sheets } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { Gap, serverNow, SheetTitle, Trouble, useWords } from './parts';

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
        {friends.data?.length === 0 ? <Empty height={240} title={t('noFriends')} next={{ name: words.buttons.invite, onPress: () => sheets.replace('crew-invite', { kind: 'friend' }) }}>{t('noFriendsText')}</Empty> : null}
        {friends.data?.length ? (
          <List label={t('friends')}>
            {friends.data.map(({ id, name, avatar, level, lastVisit }) => (
              <Item key={id} arrow start={<Person name={name} id={id} avatar={avatar} size={44} silent />} sub={lastVisit ? t('lately', { venue: lastVisit.venue.name, date: f.day(lastVisit.date, { now: serverNow() }) }) : t('level', { level })} onPress={() => sheets.open('crew-person', { personId: id })}>{name}</Item>
            ))}
          </List>
        ) : null}
        {blocked.data?.length ? (
          <List title={t('blocked')}>
            {blocked.data.map(({ id, name }) => (
              <Item key={id} end={<span className="k-acc">{words.buttons.unblock}</span>} label={`${words.buttons.unblock}: ${name}`} disabled={unblock.busy} onPress={() => void unblock.run({ personId: id })}>{name}</Item>
            ))}
          </List>
        ) : null}
      </Gap>
      <div className="cr-foot sheet-foot cr-two">
        <Button look="quiet" onPress={() => sheets.open('crew-code', {})}>{t('haveCode')}</Button>
        {friends.data?.length ? <Button icon="share" onPress={() => sheets.open('crew-invite', { kind: 'friend' })}>{words.buttons.invite}</Button> : null}
      </div>
    </>
  );
}
