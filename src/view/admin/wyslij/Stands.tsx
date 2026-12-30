import { Fragment, useRef } from 'react';
import { data, usePages } from '../../api';
import type { AdminStandOrder, StandOrderStatus } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Empty, Item, List, Screen, SectionHead, Text, Wait, Word } from '../../kit';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { More, Trouble } from '../ludzie/shared';
import { Title } from '../parts';
import { copy } from './copy';
import './send.css';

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
  const head = (title = t('stands'), eyebrow?: string) => <Title {...(eyebrow && { eyebrow })}>{title}</Title>;
  if (pages.status === 'loading') return <Screen onClose={back}>{head()}<Wait blocks={[1.2, 1.2, 1, 1]} /></Screen>;
  if (pages.status === 'error') return <Screen onClose={back}>{head()}<Trouble error={pages.error} onAgain={pages.refetch} height={330} /></Screen>;
  const items = pages.data?.items ?? [];
  if (!items.length) return <Screen onClose={back}>{head()}<Empty title={t('noStands')} next={{ name: words.tabs.admin.queue, onPress: () => router.select('admin.queue') }}>{t('allDoneBody')}</Empty></Screen>;
  const now = data.serverNow();
  // What is already being made goes first: it is one step from leaving.
  const todo = items.filter(({ status }) => status === 'accepted').concat(items.filter(({ status }) => status === 'requested'));
  const pieces = todo.reduce((sum, { quantity }) => sum + quantity, 0);
  const open = (order: AdminStandOrder) => () => void sheets.open('stand-one', { orderId: order.id });
  return (
    <Screen scroll scrollRef={box} onClose={back}>
      {head(pieces ? `${pieces} ${t('toDo')}` : t('allDone'), t('stands'))}
      {todo.map((order) => (
        <Block key={order.id} onPress={open(order)} label={`${order.venue.name}, ${words.standOrder[order.status]}`}>
          <div className="ws-order"><span className="k-tag">{words.standOrder[order.status]}</span><Text kind="small" as="span">{f.moment(order.createdAt, { now })}</Text></div>
          <Word heading={2}>{order.venue.name}</Word>
          <Text kind="note">{`${t('pieces', { count: order.quantity })}, ${t(order.paid ? 'paid' : 'unpaid').toLowerCase()}`}</Text>
        </Block>
      ))}
      {LATER.map((status) => {
        const group = items.filter((order) => order.status === status);
        return group.length ? (
          <Fragment key={status}>
            <SectionHead>{words.standOrder[status]}</SectionHead>
            <List label={words.standOrder[status]}>
              {group.map((order) => <Item key={order.id} onPress={open(order)} sub={t('pieces', { count: order.quantity })} end={f.moment(order.updatedAt, { now })}>{order.venue.name}</Item>)}
            </List>
          </Fragment>
        ) : null;
      })}
      <More pages={pages} />
    </Screen>
  );
}
