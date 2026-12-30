import { useState } from 'react';
import { useMutation, useQuery } from '../../api';
import { useT } from '../../i18n/core';
import { Block, Button, Item, List, Person, Wait, Word } from '../../kit';
import { router, sheets } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { Ask, Gap, SheetTitle, Trouble } from '../ekipa/parts';
import { copy } from './copy';

export default function PeopleSheet({ params: { roomId }, close }: SheetProps<'room-people'>) {
  const t = useT(copy);
  const room = useQuery('rooms.get', { roomId });
  const [asking, setAsking] = useState(false);
  const leave = useMutation('rooms.leave', { onSuccess: () => { close(); router.select('guest.crew'); router.pop(router.nav.stacks['guest.crew'].length - 1); } });
  if (room.status === 'loading') return <><SheetTitle>{t('people')}</SheetTitle><Wait rows={4} /></>;
  if (room.status === 'error') return <Trouble error={room.error} height={320} onAgain={() => void room.refetch()} />;
  const { people, code, name } = room.data;
  return (
    <>
      <SheetTitle>{t('people')}</SheetTitle>
      <Gap>
        {asking ? <Ask what="leaveEvening" busy={leave.busy} error={leave.error} onYes={() => void leave.run({ roomId })} onNo={() => setAsking(false)} /> : (
          <>
            {code ? <Block tone="active" height={92} pad="14px 22px" onPress={() => sheets.open('crew-invite', { kind: 'room', code, name })}><Word align="middle" valign="middle">{t('invite')}</Word></Block> : null}
            <List label={t('people')}>
              {people.map((person) => (
                <Item key={person.id} start={<Person name={person.name} id={person.id} avatar={person.avatar} size={48} silent />} {...(person.owner && { sub: t('host') })} {...(!person.me && { onPress: () => sheets.open('crew-person', { personId: person.id, roomId }) })}>{person.me ? t('you') : person.name}</Item>
              ))}
            </List>
            <Button tone="block" onPress={() => setAsking(true)}>{t('leave')}</Button>
          </>
        )}
      </Gap>
    </>
  );
}
