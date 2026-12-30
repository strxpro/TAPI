import type { RoomCard } from '../../api/contract';
import { useQuery } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { Block, Item, List, Text, toneFor, Wait, Word } from '../../kit';
import { router } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { newEvening } from './Crew';
import { cap, Gap, serverNow, SheetTitle, Trouble } from './parts';

export default function EveningsSheet({ close }: SheetProps<'crew-evenings'>) {
  const t = useT(copy);
  const f = useFormat();
  const rooms = useQuery('rooms.mine');
  const now = serverNow();
  const over = (room: RoomCard) => Date.parse(room.revealAt) <= now;
  const go = (room: RoomCard) => {
    close();
    router.push('guest.room', { roomId: room.id });
  };
  const ahead = rooms.data?.filter((room) => !over(room)) ?? [];
  const past = rooms.data?.filter(over) ?? [];
  return (
    <>
      <SheetTitle>{t('evenings')}</SheetTitle>
      <Gap>
        {rooms.status === 'loading' ? <Wait rows={3} /> : null}
        {rooms.status === 'error' ? <Trouble error={rooms.error} height={300} onAgain={() => void rooms.refetch()} /> : null}
        {ahead.map((room) => (
          <Block key={room.id} height={128} tone={toneFor(room.leading?.id ?? room.id)} onPress={() => go(room)} pad="16px 20px 14px">
            <Text kind="small">{cap(f.moment(room.startsAt, { now }))}</Text>
            <Word>{room.name}</Word>
          </Block>
        ))}
        <Block tone="active" height={92} pad="14px 22px" onPress={() => { close(); void newEvening(); }}><Word align="middle" valign="middle">{t('newEvening')}</Word></Block>
        {past.length ? (
          <List title={t('past')}>
            {past.map((room) => <Item key={room.id} sub={t('photosReady')} end={cap(f.date(room.startsAt, 'short'))} onPress={() => go(room)}>{room.name}</Item>)}
          </List>
        ) : null}
      </Gap>
    </>
  );
}
