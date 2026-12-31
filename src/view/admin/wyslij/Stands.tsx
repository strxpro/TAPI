import { Fragment, useRef } from 'react';
import { data, usePages } from '../../api';
import type { AdminStandOrder, StandOrderStatus } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Way } from '../../biz/dzis/Sun';
import { Empty, Icon, Item, List, SectionHead, Wait } from '../../kit';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { More, Trouble } from '../ludzie/shared';
import { Page, Title } from '../parts';
import { copy } from './copy';
import { piecesOf } from './pieces';
import './send.css';

const back = () => router.back();
const LATER: readonly StandOrderStatus[] = ['shipped', 'delivered', 'cancelled'];

/** The number of stands somebody waits for, then one block for each thing to do. */
export default function Stands({ entryKey }: ScreenProps<'admin.stands'>) {
  const t = useT(copy);
  const f = useFormat();
  const words = glossary[useLocale()];
  const pages = usePages('admin.stands.list', { limit: 50 });
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const head = (title = t('stands'), eyebrow?: string) => <Title {...(eyebrow && { eyebrow })}>{title}</Title>;
  if (pages.status === 'loading') return <Page onClose={back}>{head()}<Wait blocks={[1.2, 1.2, 1, 1]} /></Page>;
  if (pages.status === 'error') return <Page onClose={back}>{head()}<Trouble error={pages.error} onAgain={pages.refetch} height={330} /></Page>;
  const items = pages.data?.items ?? [];
  if (!items.length) return <Page onClose={back}>{head()}<Empty title={t('noStands')} next={{ name: words.tabs.admin.queue, onPress: () => router.select('admin.queue') }}>{t('allDoneBody')}</Empty></Page>;
  const now = data.serverNow();
  // What is already being made goes first: it is one step from leaving.
  const todo = items.filter(({ status }) => status === 'accepted').concat(items.filter(({ status }) => status === 'requested'));
  const pieces = todo.length;
  const open = (order: AdminStandOrder) => () => void sheets.open('stand-one', { orderId: order.id });
  return (
    <Page scrollRef={box} onClose={back}>
      {head(pieces ? `${pieces} ${t('toDo')}` : t('allDone'), t('standsAndMore'))}
      {todo.length ? (
        <div className="ap-rows">
          {todo.map((order) => (
            <Way key={order.id} icon="stand" hue={order.status === 'accepted' ? 37 : 92} label={`${order.venue.name}, ${words.standOrder[order.status]}`} end={order.paid ? <Icon name="check" size={22} weight={2.6} label={t('paid')} /> : f.money(order.itemsGrosze + order.shippingGrosze)}
              sub={`${words.standOrder[order.status]} · ${piecesOf(order, t)} · ${f.moment(order.createdAt, { now })}`} onPress={open(order)}>{order.venue.name}</Way>
          ))}
        </div>
      ) : null}
      {LATER.map((status) => {
        const group = items.filter((order) => order.status === status);
        return group.length ? (
          <Fragment key={status}>
            <SectionHead>{words.standOrder[status]}</SectionHead>
            <List label={words.standOrder[status]}>
              {group.map((order) => <Item key={order.id} onPress={open(order)} sub={piecesOf(order, t)} end={f.moment(order.updatedAt, { now })}>{order.venue.name}</Item>)}
            </List>
          </Fragment>
        ) : null;
      })}
      <More pages={pages} />
    </Page>
  );
}
