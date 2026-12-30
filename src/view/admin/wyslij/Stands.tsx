import { useRef } from 'react';
import { data, usePages } from '../../api';
import type { AdminStandOrder, StandOrderStatus } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Count, Empty, Item, List, Pair, Screen, Stack, Text, Wait, Word } from '../../kit';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { More, Trouble } from '../ludzie/shared';
import { copy } from './copy';

const back = () => router.back();
const LATER: readonly StandOrderStatus[] = ['shipped', 'delivered', 'cancelled'];

/** The number of stands somebody waits for, then one block for each thing to do. */
export default function Stands({ entryKey }: ScreenProps<'admin.stands'>) {
  const t = useT(copy);
  const f = useFormat();
  const words = glossary[useLocale()];
  const pages = usePages('admin.stands.list', { limit: 30 });
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  if (pages.status === 'loading') return <Screen onClose={back} left={t('stands')}><Wait blocks={[1.8, 1, 1, 1]} /></Screen>;
  if (pages.status === 'error') return <Screen onClose={back} left={t('stands')}><Trouble error={pages.error} onAgain={pages.refetch} /></Screen>;
  const items = pages.data?.items ?? [];
  if (!items.length) return <Screen onClose={back} left={t('stands')}><Stack><Empty title={t('noStands')} next={{ name: words.tabs.admin.queue, onPress: () => router.select('admin.queue') }}>{t('allDoneBody')}</Empty></Stack></Screen>;
  const now = data.serverNow();
  // What is already being made goes first: it is one step from leaving.
  const todo = items.filter(({ status }) => status === 'accepted').concat(items.filter(({ status }) => status === 'requested'));
  const pieces = todo.reduce((sum, { quantity }) => sum + quantity, 0);
  const open = (order: AdminStandOrder) => () => void sheets.open('stand-one', { orderId: order.id });
  return (
    <Screen scroll scrollRef={box} onClose={back} left={t('stands')}>
      {pieces ? (
        <Block tone="number" height={216} pad="20px 24px 18px" label={`${pieces} ${t('toDo')}`}><Count value={pieces} valign="middle" style={{ marginBottom: 8 }} /><Text kind="small">{t('toDo')}</Text></Block>
      ) : (
        <Block tone="yes" height={216} pad="24px 26px"><Word valign="middle" align="middle">{t('allDone')}</Word></Block>
      )}
      {todo.map((order) => (
        <Block key={order.id} tone={order.status === 'accepted' ? 'amber' : 'block'} height={150} pad="18px 22px 16px" onPress={open(order)} label={`${order.venue.name}, ${words.standOrder[order.status]}`}>
          <Word valign="middle" style={{ marginBottom: 8 }}>{order.venue.name}</Word>
          <Pair kind="small"><span>{`${t('pieces', { count: order.quantity })}, ${t(order.paid ? 'paid' : 'unpaid').toLowerCase()}`}</span><span>{order.status === 'accepted' ? words.standOrder.accepted : f.moment(order.createdAt, { now })}</span></Pair>
        </Block>
      ))}
      {LATER.map((status) => {
        const group = items.filter((order) => order.status === status);
        return group.length ? (
          <List key={status} tone="card" title={words.standOrder[status]}>
            {group.map((order) => <Item key={order.id} onPress={open(order)} sub={t('pieces', { count: order.quantity })} end={f.moment(order.updatedAt, { now })}>{order.venue.name}</Item>)}
          </List>
        ) : null;
      })}
      <More pages={pages} />
    </Screen>
  );
}
