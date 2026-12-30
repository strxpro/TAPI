import { useRef, useState } from 'react';
import { data, useMutation, useProblem, useQuery } from '../../api';
import { makeLink, type BizVenue, type Stand, type StandDesign, type StandOrder } from '../../api/contract';
import { PRICES } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { Block, Button, Choice, feel, Item, Line, List, Pair, say, Screen, Text, Wait, Word } from '../../kit';
import { router, sheets, useScroll, useVenueId } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Stand3D, type Stand3DHandle } from '../../stand';
import { useRoom } from '../wyniki/room';
import { Trouble } from '../wyniki/Trouble';
import { copy } from './copy';

type Color = StandDesign['color'];
/** Something is still on its way; a new order waits until it is done. */
const isOpen = ({ status }: StandOrder) => status === 'requested' || status === 'accepted';
const DAY_MS = 86_400_000;

export default function Stands({ entryKey, active }: ScreenProps<'biz.stands'>) {
  const t = useT(copy);
  const room = useRoom();
  const venueId = useVenueId();
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const on = { enabled: venueId !== null };
  const list = useQuery('biz.stands.list', { venueId: venueId ?? '' }, on);
  const venue = useQuery('biz.venue.get', { venueId: venueId ?? '' }, on);
  const failed = list.status === 'error' ? list : venue.status === 'error' ? venue : null;
  return (
    <Screen scroll scrollRef={box} left={<h1 className="k-text k-sub">{t('title')}</h1>} onClose={() => router.back()}>
      {failed ? <Trouble error={failed.error} height={room(690)} onAgain={() => { void list.refetch(); void venue.refetch(); }} />
        : list.data && venue.data ? <Shelf venue={venue.data} stands={list.data.stands} orders={list.data.orders} active={active} old={list.old} />
        : <Wait blocks={[3.4, 0.5, 0.6]} height={room(600)} />}
    </Screen>
  );
}

function Shelf({ venue, stands, orders, active, old }: { venue: BizVenue; stands: readonly Stand[]; orders: readonly StandOrder[]; active: boolean; old: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const room = useRoom();
  const waiting = orders.find(isOpen);
  // What is over stays for two weeks, then it is history.
  const recent = waiting ?? orders.find(({ status, updatedAt }) => status === 'shipped' || data.serverNow() - Date.parse(updatedAt) < 14 * DAY_MS);
  const [color, setColor] = useState<Color>(recent?.design.color ?? 'black');
  const stand = useRef<Stand3DHandle>(null);
  const shown = stands.find((one) => one.active) ?? stands[0];
  const paint = (next: Color) => {
    setColor(next);
    stand.current?.faceFront();
  };

  return (
    <>
      <div data-own-drag="" style={{ height: room(400), flex: 'none', position: 'relative' }}>
        <Stand3D ref={stand} venue={venue.name} payload={shown ? makeLink('stand', shown.code) : ''} color={color} caption={recent?.design.caption ?? ''} lang={locale} paused={!active} autoplay="sway" onTouch={() => feel('bum')} style={{ position: 'absolute', inset: 0 }} />
      </div>
      <Choice label={t('color')} value={color} onChange={paint} height={62} options={[{ id: 'black', name: t('black') }, { id: 'white', name: t('white') }]} />
      {recent ? <Order order={recent} venueId={venue.id} /> : null}
      {waiting ? null : (
        <Block tone="yes" height={room(118)} pad="16px 22px" label={t('orderSay', { price: f.money(PRICES.stand.one) })} onPress={() => void sheets.ask('stand-order', { color })}>
          <div style={{ flex: 1, display: 'flex', alignItems: 'end', gap: 16, minHeight: 0 }}>
            <Word valign="middle" lines={1} style={{ alignSelf: 'stretch' }}>{recent ? t('again') : t('order')}</Word>
            <Text align="end">{t('from', { price: f.money(PRICES.stand.one) })}</Text>
          </div>
        </Block>
      )}
      {stands.length > 0 ? (
        <List title={t('codes')}>
          {stands.map((one) => (
            <Item
              key={one.id}
              sub={!one.active ? t('sleeping') : one.lastTapAt ? t('lastTap', { when: f.relative(one.lastTapAt, { now: data.serverNow(), timeZone: venue.timezone }) }) : t('noTap')}
              end={one.code}
              onPress={() => void sheets.open('stand-code', { standId: one.id })}
            >
              {t(one.type === 'qr' ? 'own' : 'ours')}
            </Item>
          ))}
        </List>
      ) : <Text kind="small" style={{ padding: '12px 18px' }}>{t('noCode')}</Text>}
      <Block tone="open" height={room(300)} pad="22px 22px 20px">
        <Word lines={3} valign="middle">{t('where')}</Word>
        <Text style={{ marginTop: 10 }}>{t('whereNote')}</Text>
      </Block>
      {old ? <Text kind="note" align="middle" style={{ padding: 12 }}>{t('old')}</Text> : null}
    </>
  );
}

const STEPS = ['requested', 'accepted', 'shipped', 'delivered'] as const;

/** The order on its road: four blocks, the one it stands on is the biggest. */
function Order({ order, venueId }: { order: StandOrder; venueId: string }) {
  const t = useT(copy);
  const f = useFormat();
  const [asking, setAsking] = useState(false);
  const cancel = useMutation('biz.stands.cancelOrder', {
    onSuccess: () => {
      feel('odmowa');
      setAsking(false);
      say(t('cancelledSay'));
    },
  });
  const problem = useProblem(cancel.error, data.serverNow());
  const { status } = order;
  const at = STEPS.findIndex((step) => step === status);
  const next = {
    requested: t('nextRequested'), accepted: order.paid ? t('nextPaid') : t('nextAccepted'), shipped: t('nextShipped'), delivered: '', cancelled: order.reason ?? t('nextCancelled'),
  }[status];
  return (
    <Block tone="number" height={status === 'cancelled' || status === 'delivered' ? 200 : 284} pad="18px 20px 14px" role="group" label={t(status)}>
      <Pair kind="small">
        <span>{status === 'requested' ? t('ordered', { date: f.date(order.createdAt, 'short') }) : t('changed', { date: f.date(order.updatedAt, 'short') })}</span>
        <span>{t('pieces', { count: order.quantity })}, {f.money(order.itemsGrosze + order.shippingGrosze)}</span>
      </Pair>
      <Word heading={2} valign="middle" lines={1} style={{ margin: '8px 0' }}>{t(status)}</Word>
      {at >= 0 ? (
        <Line height={16} gap={4} role="img" aria-label={t('step', { now: at + 1, all: STEPS.length })}>
          {STEPS.map((step, i) => <span key={step} data-tone={i <= at ? 'flip' : 'tint'} style={{ borderRadius: 8, flexGrow: i === at ? 2.6 : 1 }} />)}
        </Line>
      ) : null}
      {next || order.tracking ? <Text kind="small" style={{ margin: '12px 0 0' }}>{next}{order.tracking ? <><br />{t('tracking', { number: order.tracking })}</> : null}</Text> : null}
      {problem ? <Text kind="note" style={{ marginTop: 6 }}>{problem.title}</Text> : null}
      {isOpen(order) ? (
        <div style={{ marginTop: 12 }}>
          {asking ? (
            <Line height={56} role="group" aria-label={t('cancelAsk')}>
              <Button size="small" tone="tint" grow={1} onPress={() => setAsking(false)}>{t('cancelNo')}</Button>
              <Button size="small" tone="flip" grow={1.5} busy={cancel.busy} onPress={() => void cancel.run({ venueId, orderId: order.id })}>{t('cancelYes')}</Button>
            </Line>
          ) : <Line height={56}><Button size="small" tone="tint" grow={1} onPress={() => setAsking(true)}>{t('cancel')}</Button></Line>}
        </div>
      ) : null}
    </Block>
  );
}
