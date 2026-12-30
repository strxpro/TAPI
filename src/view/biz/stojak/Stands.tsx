/** The code of the venue and the stand that carries it. The first view: take the code, or order the stand. */
import { useRef, useState } from 'react';
import { data, useMutation, useProblem, useQuery } from '../../api';
import { makeLink, type BizVenue, type Stand, type StandOrder } from '../../api/contract';
import { PRICES } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { Button, Eyebrow, feel, Item, Line, List, pressOf, Qr, say, Screen, Wait } from '../../kit';
import { router, sheets, useScroll, useVenueId } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Stand3D } from '../../stand';
import { Title } from '../lokal/common';
import { Trouble } from '../wyniki/Trouble';
import { copy } from './copy';
import './stojak.css';

/** Something is still on its way; a new order waits until it is done. */
const isOpen = ({ status }: StandOrder) => status === 'requested' || status === 'accepted';
const DAY_MS = 86_400_000;

export default function Stands({ entryKey, active }: ScreenProps<'biz.stands'>) {
  const t = useT(copy);
  const venueId = useVenueId();
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const on = { enabled: venueId !== null };
  const list = useQuery('biz.stands.list', { venueId: venueId ?? '' }, on);
  const venue = useQuery('biz.venue.get', { venueId: venueId ?? '' }, on);
  const failed = list.status === 'error' ? list : venue.status === 'error' ? venue : null;
  return (
    <Screen scroll scrollRef={box} left={<Title>{t('title')}</Title>} onClose={() => router.back()}>
      {failed ? <Trouble error={failed.error} onAgain={() => { void list.refetch(); void venue.refetch(); }} />
        : list.data && venue.data ? <Shelf venue={venue.data} stands={list.data.stands} orders={list.data.orders} active={active} old={list.old} />
        : <Wait blocks={[2, 2, 1]} />}
    </Screen>
  );
}

function Shelf({ venue, stands, orders, active, old }: { venue: BizVenue; stands: readonly Stand[]; orders: readonly StandOrder[]; active: boolean; old: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const waiting = orders.find(isOpen);
  // What is over stays for two weeks, then it is history.
  const recent = waiting ?? orders.find(({ status, updatedAt }) => status === 'shipped' || data.serverNow() - Date.parse(updatedAt) < 14 * DAY_MS);
  // The code to print first: the one inside a stand cannot be changed when it is lost.
  const main = stands.find((one) => one.active && one.type === 'qr') ?? stands.find((one) => one.active) ?? stands[0];
  const color = recent?.design.color ?? 'black';
  const open = (one: Stand) => void sheets.open('stand-code', { standId: one.id });
  const lastTap = (one: Stand) => !one.active ? t('sleeping') : one.lastTapAt ? t('lastTap', { when: f.relative(one.lastTapAt, { now: data.serverNow(), timeZone: venue.timezone }) }) : t('noTap');

  return (
    <>
      <p className="b-lead">{t('lead')}</p>
      {main ? (
        <section className="bs-code">
          <div>
            <Eyebrow>{t('own')}</Eyebrow>
            <h2>{t('yours')}</h2>
            <Button look="quiet" size="small" icon="download" onPress={() => open(main)}>{t('get')}</Button>
          </div>
          <button type="button" data-press="" tabIndex={-1} aria-hidden="true" onClick={() => (feel('dotyk'), open(main))}><Qr value={makeLink('stand', main.code)} size={104} /></button>
        </section>
      ) : <div className="bs-none">{t('noCode')}</div>}

      {recent ? <Order order={recent} venueId={venue.id} /> : null}
      <section className="bs-stand">
        <button type="button" className="bs-stand-open" disabled={Boolean(waiting)} data-press="" aria-label={t('orderSay', { price: f.money(PRICES.stand.one) })} aria-hidden={waiting ? true : undefined}
          onClick={(event) => (feel('ugiecie'), pressOf(event, event.currentTarget), void sheets.ask('stand-order', { color }))} />
        <div className="bs-stand-top">
          <Stand3D venue={venue.name} payload={main ? makeLink('stand', main.code) : ''} color={color} caption={recent?.design.caption ?? ''} lang={locale} quality="still" interactive={false} autoplay={false} paused={!active} style={{ width: 84, height: 100, flex: 'none' }} />
          <div>
            <Eyebrow>TAPI Smart Stand</Eyebrow>
            <h2>{t('standTitle')}</h2>
          </div>
        </div>
        <p>{t('standText')}</p>
        {waiting ? null : <span className="bs-stand-go" aria-hidden="true"><b>{recent ? t('again') : t('order')}</b><small>{t('from', { price: f.money(PRICES.stand.one) })}</small></span>}
      </section>

      {stands.length > 0 ? (
        <List title={t('codes')}>
          {stands.map((one) => (
            <Item key={one.id} icon={one.type === 'qr' ? 'qr' : 'stand'} sub={lastTap(one)} end={<span className="bs-letters">{one.code}</span>} onPress={() => open(one)}>{t(one.type === 'qr' ? 'own' : 'ours')}</Item>
          ))}
        </List>
      ) : null}
      <p className="b-hint">{t('where')}</p>
      {old ? <p className="b-hint">{t('old')}</p> : null}
    </>
  );
}

const STEPS = ['requested', 'accepted', 'shipped', 'delivered'] as const;

/** The order on its road: where it stands and what comes next. */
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
    <section className="bs-order k-rise" role="group" aria-label={t(status)}>
      <p>{status === 'requested' ? t('ordered', { date: f.date(order.createdAt, 'short') }) : t('changed', { date: f.date(order.updatedAt, 'short') })}</p>
      <h2>{t(status)}</h2>
      {at >= 0 ? (
        <div className="bs-road" role="img" aria-label={t('step', { now: at + 1, all: STEPS.length })}>
          {STEPS.map((step, i) => <i key={step} data-on={i <= at || undefined} />)}
        </div>
      ) : null}
      <p>{t('pieces', { count: order.quantity })}, {f.money(order.itemsGrosze + order.shippingGrosze)}</p>
      {next || order.tracking ? <p>{next}{order.tracking ? <><br />{t('tracking', { number: order.tracking })}</> : null}</p> : null}
      {problem ? <p role="alert">{problem.title}</p> : null}
      {isOpen(order) ? asking ? (
        <div role="group" aria-label={t('cancelAsk')}>
          <Line>
            <Button size="small" look="quiet" onPress={() => setAsking(false)}>{t('cancelNo')}</Button>
            <Button size="small" look="ink" busy={cancel.busy} onPress={() => void cancel.run({ venueId, orderId: order.id })}>{t('cancelYes')}</Button>
          </Line>
        </div>
      ) : <button type="button" className="bs-cancel" data-press="" onClick={() => (feel('dotyk'), setAsking(true))}>{t('cancel')}</button> : null}
    </section>
  );
}
