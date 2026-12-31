/** What the chosen plan holds, in the owner's own numbers: a full pin is something that works now, an empty one a place still free. */
import type { CSSProperties } from 'react';
import type { PlanId, PlanState } from '../../api/contract';
import { PLANS, PRICES, STICKER_ORDER } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Count, feel, Icon, PinShape, pressOf, type IconName, type Press } from '../../kit';
import { router } from '../../shell/app';
import { barwa } from '../../theme';
import { HUE } from '../dzis/Sun';
import { copy } from './copy';

type Kind = keyof PlanState['used'];
const ROWS: readonly { kind: Kind; name: 'offers' | 'stories' | 'events' | 'photos' | 'team'; hue: number; go(press: Press): void }[] = [
  { kind: 'activeOffers', name: 'offers', hue: HUE.coupons, go: () => router.select('biz.offers') },
  { kind: 'liveStories', name: 'stories', hue: HUE.stories, go: (press) => router.push('biz.story-new', {}, press) },
  { kind: 'upcomingEvents', name: 'events', hue: HUE.events, go: () => router.select('biz.offers') },
  { kind: 'photos', name: 'photos', hue: HUE.scans, go: (press) => router.push('biz.photos', {}, press) },
  { kind: 'team', name: 'team', hue: HUE.guests, go: (press) => router.push('biz.team', {}, press) },
];
const MORE: readonly { id: 'bookings' | 'insta' | 'ad'; icon: IconName; hue: number; has(plan: PlanId): boolean }[] = [
  { id: 'bookings', icon: 'calendar', hue: HUE.bookings, has: (plan) => PLANS[plan].bookings },
  { id: 'insta', icon: 'camera', hue: HUE.stories, has: (plan) => PLANS[plan].liveStories > 0 },
  { id: 'ad', icon: 'spark', hue: HUE.reviews, has: (plan) => PLANS[plan].sponsored },
];

export function Places({ state, plan }: { state: PlanState; plan: PlanId }) {
  const t = useT(copy);
  const f = useFormat();
  const mine = plan === state.plan;
  const limits = mine ? state.limits : PLANS[plan];
  return (
    <>
      <ul className="bp-places" aria-label={t('places')}>
        {ROWS.map(({ kind, name, hue, go }) => {
          const [used, max, had] = [state.used[kind], limits[kind], state.limits[kind]];
          const more = max - had;
          return (
            <li key={kind} {...barwa(hue)}>
              <button type="button" className="bp-place" data-press="" disabled={!mine || max === 0} aria-label={`${t(name)}: ${max ? t('of', { used, max }) : t('none')}`} onPointerDown={() => feel('dotyk')} onClick={(event) => go(pressOf(event, event.currentTarget))}>
                <span className="bp-place-head"><b>{t(name)}</b>{more > 0 && !mine ? <em key={`${plan}${more}`}>+{more}</em> : null}<strong>{max ? t('of', { used, max }) : t('none')}</strong></span>
                {max || used ? <span className="bp-pins" aria-hidden="true">
                  {/* What is there already stays when the plan gets smaller: nothing disappears. */}
                  {Array.from({ length: Math.max(max, used) }, (_, i) => <i key={i} data-full={i < used || undefined} data-over={i >= max || undefined} data-new={(!mine && i >= had) || undefined} style={{ '--n': Math.max(0, i - Math.max(had, used)) } as CSSProperties} />)}
                </span> : null}
              </button>
            </li>
          );
        })}
      </ul>
      <ul className="bp-more" aria-label={t('more')}>
        {MORE.map(({ id, icon, hue, has }) => (
          <li key={id} data-on={has(plan) || undefined} aria-label={`${t(id)}: ${t(has(plan) ? 'yes' : 'none')}`} {...barwa(hue)}>
            <span key={String(has(plan))} aria-hidden="true"><PinShape size={64} /><Icon name={has(plan) ? icon : 'lock'} size={27} weight={2.2} /></span><b>{t(id)}</b>
          </li>
        ))}
      </ul>
      <dl className="bp-facts">
        <div><dt>{t('results')}</dt><dd><Count value={limits.resultsDays} label={t('days', { count: limits.resultsDays })} /> <small>{t('daysWord', { count: limits.resultsDays })}</small></dd></div>
        <div><dt>{t('standOne')}</dt><dd>{f.money(Math.round((PRICES.stand.one * (100 - PRICES.standOffPercent[plan])) / 100))}</dd></div>
        <div><dt>{t('stickersMore', { count: STICKER_ORDER.step })}</dt><dd>{f.money(PRICES.stickers.ten[plan])}</dd></div>
      </dl>
    </>
  );
}
