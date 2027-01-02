import { useRef, type CSSProperties } from 'react';
import { requireSession, isApiError, usePages } from '../../api';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { counted } from '../../i18n/glossary';
import { Button, Empty, feel, Nazwa, pressOf, Rzecz, Screen, Wait } from '../../kit';
import { router, useScroll } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { cap, serverNow, Trouble, useWords } from '../ekipa/parts';
import { copy } from './copy';
import { PLAN_HUE } from './hue';
import { dayHue } from './Purse';
import './plan.css';

/** Saved plans, the nearest day first. */
export default function Plans({ entryKey }: ScreenProps<'guest.plans'>) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const words = useWords();
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  useLight(entryKey, PLAN_HUE);
  const plans = usePages('plans.mine');
  const now = serverNow();
  const items = plans.data?.items ?? [];
  const planner = () => (router.nav.stacks[router.tab].at(-2)?.name === 'guest.planner' ? router.back() : router.push('guest.planner'));
  const empty = words.empty.dayPlans;
  return (
    <div className="pl" {...barwa(PLAN_HUE)}>
      <Screen ground="dusk" scroll scrollRef={box} onClose={() => router.back()} left=" " footer={items.length ? <Button icon="plus" onPress={planner}>{t('newPlan')}</Button> : undefined}>
        <Nazwa as="h1" max={56} lines={2}>{t('plansTitle')}</Nazwa>
        {plans.status === 'loading' ? <Wait rows={3} /> : plans.status === 'error' ? (
          isApiError(plans.error, 'not_signed_in') ? <Empty title={empty.title} next={{ name: words.buttons.signIn, onPress: () => void requireSession(() => plans.refetch(), 'plan') }}>{empty.body}</Empty> : <Trouble error={plans.error} height={400} onAgain={() => void plans.refetch()} />
        ) : !items.length ? <Empty title={empty.title} next={{ name: words.buttons.planDay, onPress: planner }}>{empty.body}</Empty> : items.map((plan, i) => (
          <button
            key={plan.id} type="button" className="pl-row" data-press="" data-morph={`plan-${plan.id}`} {...barwa(dayHue(i))} style={{ '--turn': Math.min(i, 8) } as CSSProperties}
            aria-label={`${plan.name}, ${f.day(plan.date, { now })}, ${counted(locale, plan.stops, 'stop')}`}
            onPointerDown={() => feel('ugiecie')} onClick={(event) => router.push('guest.plan', { planId: plan.id }, pressOf(event, event.currentTarget, `plan-${plan.id}`))}
          >
            <span><small>{cap(f.day(plan.date, { now }))}</small><strong>{plan.name}</strong><small>{(plan.days ?? 1) > 1 ? `${t('days', { count: plan.days! })}, ` : ''}{counted(locale, plan.stops, 'stop')}</small></span>
            <span className="pl-row-thing" aria-hidden="true"><Rzecz picture={plan.cover} size={104} /></span>
          </button>
        ))}
        {plans.hasMore ? <Button look="quiet" size="small" busy={plans.loadingMore} onPress={() => void plans.loadMore()}>{words.buttons.show}</Button> : null}
      </Screen>
    </div>
  );
}
