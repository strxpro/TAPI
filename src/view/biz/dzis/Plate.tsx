/**
 * Whose panel this is and what plan it has: at the top left of every screen of the firm, like the town of a guest. The coloured
 * half opens the plan out of itself, the name changes the venue. Staff see the name of the plan, never its days or prices, and a
 * touch tells them what it gives and who can change it.
 */
import type { BizVenueRef, PlanId } from '../../api/contract';
import { data, useQuery } from '../../api';
import { defineCopy, useT, type T } from '../../i18n/core';
import { feel, Icon, pressOf, ZnakLokalu } from '../../kit';
import { router, sheets } from '../../shell/app';
import { barwa } from '../../theme';
import { leftOf, PLAN_HUE, type Left } from '../plan/left';
import { Ring } from '../plan/Ring';
import { useHere } from './venue';
import './plate.css';

export const leftCopy = defineCopy({
  pl: { plan: 'Plan {plan}', trial: 'próba', days: { one: '{count} dzień', few: '{count} dni', many: '{count} dni' }, months: '{count} mies.', today: 'kończy się dziś', todayShort: 'dziś', left: 'zostało: {left}', change: 'Zmień lokal, teraz: {name}' },
  en: { plan: '{plan} plan', trial: 'trial', days: { one: '{count} day', other: '{count} days' }, months: '{count} mo', today: 'ends today', todayShort: 'today', left: '{left} left', change: 'Change venue, now: {name}' },
  it: { plan: 'Piano {plan}', trial: 'prova', days: { one: '{count} giorno', other: '{count} giorni' }, months: '{count} mesi', today: 'finisce oggi', todayShort: 'oggi', left: 'resta: {left}', change: 'Cambia locale, ora: {name}' },
});
/** „18 dni”, and beyond two months „5 mies.”: a day more or less says nothing there. */
export const leftWords = (t: T<(typeof leftCopy)['pl']>, { days }: Left): string => (days < 1 ? t('todayShort') : days > 60 ? t('months', { count: Math.floor(days / 30) }) : t('days', { count: days }));

/** The plan in the list of my venues: the same colour, name and days as on the plate. */
export function PlanTag({ venue }: { venue: BizVenueRef }) {
  const t = useT(leftCopy);
  const owner = venue.role === 'owner';
  const state = useQuery('biz.plan.get', { venueId: venue.id }, { enabled: owner }).data;
  const plan = state?.plan ?? venue.plan;
  const left = state ? leftOf(state, data.serverNow()) : null;
  return <span className="tl-tag" {...barwa(PLAN_HUE[plan])}><b>{plan.toUpperCase()}</b>{left ? <small>{leftWords(t, left)}</small> : null}</span>;
}

export function Plate({ still = false }: { /** On the screen of the plan itself: it says the same, and leads nowhere. */ still?: boolean }) {
  const t = useT(leftCopy);
  const { venue, owner, mine, status } = useHere();
  const works = venue !== undefined && venue.access === 'active';
  const asked = useQuery('biz.plan.get', { venueId: venue?.id ?? '' }, { enabled: owner && works });
  if (!venue) return status === 'error' || !mine.length ? null : <span className="tl" data-wait="" aria-hidden="true" />;
  const state = owner ? asked.data : undefined;
  const plan: PlanId = state?.plan ?? venue.plan;
  const left = state ? leftOf(state, data.serverNow()) : null;
  const name = plan.toUpperCase();
  const words = left ? leftWords(t, left) : null;
  const trial = state?.by === 'trial';
  const inside = (
    <>
      <span className="tl-sign"><Ring size={48} by={owner ? state?.by : 'free'} left={left} /><ZnakLokalu venue={venue} size={33} /></span>
      <span className="tl-plan-words"><b>{name}</b>{words ? <small key={words} data-soon={left?.soon || undefined}>{words}</small> : trial ? <small>{t('trial')}</small> : null}</span>
    </>
  );
  const say = [t('plan', { plan: name }), trial && t('trial'), left && (left.days < 1 ? t('today') : t('left', { left: words ?? '' }))].filter(Boolean).join(', ');
  return (
    <span className="tl">
      {!works ? null : owner && !still ? (
        <button type="button" className="tl-plan" data-press="" data-morph="biz-plan" aria-label={say} {...barwa(PLAN_HUE[plan])} onPointerDown={() => feel('dotyk')} onClick={(event) => router.push('biz.plan', {}, pressOf(event, event.currentTarget, 'biz-plan'))}>{inside}</button>
      ) : !owner && !still ? (
        <button type="button" className="tl-plan" data-press="" aria-haspopup="dialog" aria-label={say} {...barwa(PLAN_HUE[plan])} onPointerDown={() => feel('dotyk')} onClick={() => sheets.open('biz-plan-about')}>{inside}</button>
      ) : <span className="tl-plan" role="img" aria-label={say} {...barwa(PLAN_HUE[plan])}>{inside}</span>}
      <button type="button" className="tl-name" data-press="" aria-haspopup="dialog" aria-label={t('change', { name: venue.name })} onPointerDown={() => feel('dotyk')} onClick={() => sheets.open('biz-venues')}>
        {works ? null : <ZnakLokalu venue={venue} size={33} />}
        <span data-long={venue.name.length > 11 || undefined}>{venue.name}</span><Icon name="down" size={15} weight={2.8} />
      </button>
    </span>
  );
}
