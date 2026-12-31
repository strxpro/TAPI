/** Money on its way: what has been ordered and not paid yet, and which paid periods end. The history is in the journal. */
import { data, useQuery } from '../../api';
import { Big, Part, Way } from '../../biz/dzis/Sun';
import { useFormat, useT } from '../../i18n/core';
import { Wait } from '../../kit';
import { router, sheets } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { showMatter } from '../kolejka/top';
import { Trouble, useWords } from '../ludzie/shared';
import { Desk } from '../parts';
import { copy } from './copy';

export default function Invoices(_: ScreenProps<'admin.invoices'>) {
  const t = useT(copy);
  const f = useFormat();
  const words = useWords();
  const queue = useQuery('admin.queue.list', { kinds: ['billing'], limit: 50 });
  const stands = useQuery('admin.stands.list', { limit: 50 });
  const business = useQuery('admin.business.get');
  const broken = [queue, stands, business].find(({ error, data: got }) => error && !got);
  const ready = queue.data && stands.data && business.data;
  const plans = (queue.data?.items ?? []).flatMap((item) => (item.kind === 'billing' ? [item] : []));
  const orders = (stands.data?.items ?? []).filter(({ paid, status, itemsGrosze, shippingGrosze }) => !paid && status !== 'cancelled' && itemsGrosze + shippingGrosze > 0);
  const total = plans.reduce((sum, { request }) => sum + request.priceGrosze, 0) + orders.reduce((sum, one) => sum + one.itemsGrosze + one.shippingGrosze, 0);
  const now = data.serverNow();
  const zloty = Math.round(total / 100);
  return (
    <Desk
      name={t('title')}
      onClose={() => router.back()}
      top={broken ? <div className="su-card"><Trouble error={broken.error} onAgain={() => { queue.refetch(); stands.refetch(); business.refetch(); }} height={330} /></div>
        : !ready ? <Wait blocks={[2]} />
        : total ? <Big value={zloty} unit={t('waits')} note={t('count', { count: plans.length + orders.length })} share={Math.min(1, 0.3 * String(zloty).length)} />
        : <div className="ap-none"><b>{t('none')}</b><p>{t('noneText')}</p></div>}
    >
      {ready ? (
        <>
          {plans.length ? (
            <Part title={t('plans')} aside={f.number(plans.length)}>
              <div className="ap-rows">{plans.map(({ id, venue, request, at }) => (
                <Way key={id} icon="money" hue={125} end={f.money(request.priceGrosze)} sub={`${t('plan', { plan: words.plan[request.plan].name, period: t(request.period) })} · ${t('since', { when: f.moment(at, { now }) })}`} onPress={() => showMatter(id)}>{venue.name}</Way>
              ))}</div>
            </Part>
          ) : null}
          {orders.length ? (
            <Part title={t('orders')} aside={f.number(orders.length)}>
              <div className="ap-rows">{orders.map((order) => (
                <Way key={order.id} icon="stand" hue={37} end={f.money(order.itemsGrosze + order.shippingGrosze)} sub={`${t(order.kind === 'stickers' ? 'stickers' : 'stand', { count: order.quantity })} · ${t('since', { when: f.moment(order.createdAt, { now }) })}`} onPress={() => sheets.open('stand-one', { orderId: order.id })}>{order.venue.name}</Way>
              ))}</div>
            </Part>
          ) : null}
          {business.data?.renewals.length ? (
            <Part title={t('ends')}>
              <div className="ap-rows">{business.data.renewals.map(({ venue, until, renew }) => (
                <Way key={venue.id} icon="calendar" hue={renew === false ? 355 : 210} end={f.date(until, 'short')} sub={t(renew === false ? 'leaves' : 'stays')} onPress={(press) => router.push('admin.venue', { venueId: venue.id }, press)}>{venue.name}</Way>
              ))}</div>
            </Part>
          ) : null}
          <Way icon="doc" sub={t('logText')} onPress={(press) => router.push('admin.audit', {}, press)}>{t('log')}</Way>
        </>
      ) : null}
    </Desk>
  );
}
