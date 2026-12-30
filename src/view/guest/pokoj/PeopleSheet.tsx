import { useState } from 'react';
import { useMutation, useQuery } from '../../api';
import { useT } from '../../i18n/core';
import { Button, Item, List, Person, SheetHead, Wait } from '../../kit';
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
      <SheetHead title={t('people')} sub={name} />
      <Gap>
        {asking ? <Ask what="leaveEvening" busy={leave.busy} error={leave.error} onYes={() => void leave.run({ roomId })} onNo={() => setAsking(false)} /> : (
          <>
            {code ? <Button icon="share" onPress={() => sheets.open('crew-invite', { kind: 'room', code, name })}>{t('invite')}</Button> : null}
            <List label={t('people')}>
              {people.map((person) => (
                <Item key={person.id} start={<Person name={person.name} id={person.id} avatar={person.avatar} size={44} silent />} {...(person.owner && { sub: t('host') })} arrow={!person.me} {...(!person.me && { onPress: () => sheets.open('crew-person', { personId: person.id, roomId }) })}>{person.me ? t('you') : person.name}</Item>
              ))}
            </List>
            <Button look="quiet" icon="out" onPress={() => setAsking(true)}>{t('leave')}</Button>
          </>
        )}
      </Gap>
    </>
  );
}
