/** The code of the venue and the stand that carries it. The first view: take the code, or order the stand. */
import { useRef, useState } from 'react';
import { data, useMutation, useProblem, useQuery } from '../../api';
import { makeLink, type BizVenue, type Stand, type StandOrder } from '../../api/contract';
import { PRICES, STICKER_ORDER } from '../../config/business';
import { orderBill } from '../../config/orders';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { Button, feel, Item, Line, List, PinShape, Qr, say, Wait } from '../../kit';
import { router, sheets, useScroll, useVenueId } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Stand3D } from '../../stand';
import { barwa, hueFor, tones } from '../../theme';
import { HUE, Part, Sun } from '../dzis/Sun';
import { Trouble } from '../wyniki/Trouble';
import { copy } from './copy';
import { Sticker } from './Sticker';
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
  const head = { name: t('title'), help: 'biz.stands', onClose: () => router.back(), scrollRef: box } as const;
  if (failed) return <Sun {...head} top={<Trouble error={failed.error} onAgain={() => { void list.refetch(); void venue.refetch(); }} />} />;
  if (!list.data || !venue.data) return <Sun {...head} top={<Wait blocks={[3, 1, 1]} />} />;
  return <Shelf head={head} venue={venue.data} stands={list.data.stands} orders={list.data.orders} active={active} old={list.old} />;
}

type Head = Pick<React.ComponentProps<typeof Sun>, 'name' | 'help' | 'onClose' | 'scrollRef'>;

function Shelf({ head, venue, stands, orders, active, old }: { head: Head; venue: BizVenue; stands: readonly Stand[]; orders: readonly StandOrder[]; active: boolean; old: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const owner = venue.role === 'owner';
  const plan = useQuery('biz.plan.get', { venueId: venue.id }, { enabled: owner });
  const today = useQuery('biz.today.get', { venueId: venue.id });
  // One order of each kind may be on its road at the same time.
  const kindOf = (one: StandOrder) => one.kind ?? 'stand';
  const waiting = (kind: 'stand' | 'stickers') => orders.some((one) => kindOf(one) === kind && isOpen(one));
  // What is over stays for two weeks, then it is history.
  const recent = (['stand', 'stickers'] as const).flatMap((kind) => {
    const own = orders.filter((one) => kindOf(one) === kind);
    return own.find(isOpen) ?? own.find(({ status, updatedAt }) => status === 'shipped' || data.serverNow() - Date.parse(updatedAt) < 14 * DAY_MS) ?? [];
  });
  // The code to print first: the one inside a stand cannot be changed when it is lost.
  const main = stands.find((one) => one.active && one.type === 'qr') ?? stands.find((one) => one.active) ?? stands[0];
  const last = recent.find((one) => kindOf(one) === 'stand');
  const [color, setColor] = useState<'black' | 'white'>(last?.design.color ?? 'black');
  const open = (one: Stand) => void sheets.open('stand-code', { standId: one.id });
  const lastTap = (one: Stand) => !one.active ? t('sleeping') : one.lastTapAt ? t('lastTap', { when: f.relative(one.lastTapAt, { now: data.serverNow(), timeZone: venue.timezone }) }) : t('noTap');
  const ask = { quantity: 1, delivery: 'handover', plan: plan.data?.plan ?? 'base', paid: plan.data?.by === 'paid' } as const;
  const standBill = orderBill({ ...ask, kind: 'stand' });
  const stickBill = orderBill({ ...ask, kind: 'stickers', quantity: STICKER_ORDER.min });
  const accent = tones(hueFor(venue)).full;
  const scans = today.data?.feed.filter(({ kind }) => kind === 'tap' || kind === 'first_tap').slice(0, 5) ?? [];

  return (
    <Sun
      {...head}
      top={main ? (
        <>
          <button type="button" className="bs-code" data-press="" aria-label={`${t('yours')}: ${main.code}`} onPointerDown={() => feel('dotyk')} onClick={() => open(main)}>
            <span><Qr value={makeLink('stand', main.code)} size={196} /></span>
            <b>{main.code}</b>
          </button>
          <Button icon="download" onPress={() => open(main)}>{t('get')}</Button>
          <p className="bs-lead">{t('lead')}</p>
        </>
      ) : <div className="bs-none"><PinShape size={86} /><p>{t('noCode')}</p></div>}
    >
      {recent.map((one) => <Order key={one.id} order={one} venueId={venue.id} />)}
      <section className="bs-stand" aria-label={t('ours')} {...barwa(venue)}>
        <h2>{t('ours')}</h2>
        <div className="bs-stage" data-own-drag="">
          <Stand3D venue={venue.name} payload={main ? makeLink('stand', main.code) : ''} color={color} accent={accent} caption={last?.design.caption ?? ''} lang={locale} autoplay="sway" paused={!active} onTouch={() => feel('bum')} style={{ position: 'absolute', inset: '0 20px' }} />
        </div>
        <div className="bs-colors" role="radiogroup" aria-label={t('color')}>
          {(['black', 'white'] as const).map((id) => <button key={id} type="button" role="radio" aria-checked={color === id} data-press="" onClick={() => (feel('zatrzask'), setColor(id))}><i data-color={id} />{t(id)}</button>)}
        </div>
        <p>{t('standText')}</p>
        {owner ? waiting('stand') ? null : <Button label={t('orderSay', { price: f.money(standBill.itemsGrosze) })} onPress={() => void sheets.ask('stand-order', { color })}>{`${last ? t('again') : t('order')}, ${f.money(standBill.itemsGrosze)}`}</Button> : <p>{t('ownerOrders')}</p>}
        {standBill.discountGrosze > 0 && plan.data ? <small>{t('cheaper', { price: f.money(PRICES.stand.one), plan: plan.data.plan.toUpperCase() })}</small> : null}
      </section>

      <section className="bs-stand" aria-label={t('stickers')} {...barwa(HUE.reviews)}>
        <h2>{t('stickers')}</h2>
        <div className="bs-roll" aria-hidden="true">
          {[0, 1, 2].map((i) => <Sticker key={i} link={main ? makeLink('stand', main.code) : ''} name={venue.name} turn={i} />)}
        </div>
        <p>{t('stickersText')}</p>
        {owner ? waiting('stickers') ? null : <Button onPress={() => void sheets.ask('stand-order', { color: 'white', kind: 'stickers' })}>{stickBill.itemsGrosze ? t('stickersFrom', { price: f.money(stickBill.itemsGrosze) }) : t('stickersFree', { count: STICKER_ORDER.min })}</Button> : <p>{t('ownerOrders')}</p>}
      </section>

      <Part title={t('scans')}>
        {today.status === 'loading' ? <Wait rows={3} /> : scans.length ? (
          <ul className="od-recent">
            {scans.map(({ at, kind }, i) => <li key={`${at}${i}`}><b>{f.relative(at, { now: data.serverNow(), timeZone: venue.timezone })}</b><small>{t(kind === 'first_tap' ? 'firstTime' : 'cameBack')}</small></li>)}
          </ul>
        ) : <p className="su-text">{t('noScans')}</p>}
        <Button look="soft" icon="chart" onPress={() => router.push('biz.results')}>{t('allScans')}</Button>
      </Part>

      {stands.length > 0 ? (
        <Part title={t('codes')}>
          <div className="su-list"><List label={t('codes')}>
            {stands.map((one) => (
              <Item key={one.id} icon={one.type === 'qr' ? 'qr' : one.type === 'sticker' ? 'tag' : 'stand'} sub={lastTap(one)} end={<span className="bs-letters">{one.code}</span>} onPress={() => open(one)}>{t(one.type === 'qr' ? 'own' : one.type === 'sticker' ? 'stickers' : 'ours')}</Item>
            ))}
          </List></div>
          <p className="su-text">{t('where')}</p>
          {old ? <p className="su-text">{t('old')}</p> : null}
        </Part>
      ) : null}
    </Sun>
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
      <p>{t(order.kind === 'stickers' ? 'stickers' : 'ours')}. {status === 'requested' ? t('ordered', { date: f.date(order.createdAt, 'short') }) : t('changed', { date: f.date(order.updatedAt, 'short') })}</p>
      <h2>{t(status)}</h2>
      {at >= 0 ? (
        <div className="bs-road" role="img" aria-label={t('step', { now: at + 1, all: STEPS.length })}>
          {STEPS.map((step, i) => <i key={step} data-on={i <= at || undefined} />)}
        </div>
      ) : null}
      <p>{t('pieces', { count: order.quantity })}, {f.money(order.itemsGrosze + order.shippingGrosze)}{order.kind !== 'stickers' && order.stickers ? `. ${t('withStickers', { count: order.stickers })}` : ''}</p>
      {next || order.tracking ? <p>{next}{order.tracking ? <><br />{t('tracking', { number: order.tracking })}</> : null}</p> : null}
      {problem ? <p role="alert">{problem.title}</p> : null}
      {isOpen(order) ? asking ? (
        <div role="group" aria-label={t('cancelAsk')}>
          <Line>
            <Button size="small" look="quiet" onPress={() => setAsking(false)}>{t('cancelNo')}</Button>
            <Button size="small" busy={cancel.busy} onPress={() => void cancel.run({ venueId, orderId: order.id })}>{t('cancelYes')}</Button>
          </Line>
        </div>
      ) : <button type="button" className="bs-cancel" data-press="" onClick={() => (feel('dotyk'), setAsking(true))}>{t('cancel')}</button> : null}
    </section>
  );
}
