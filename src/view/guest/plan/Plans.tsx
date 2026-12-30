import { useRef, type CSSProperties } from 'react';
import { requireSession, isApiError, usePages } from '../../api';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { counted } from '../../i18n/glossary';
import { Button, Empty, PageHead, Photo, Screen, toneFor, Wait, Icon, feel, pressOf } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { cap, serverNow, Trouble, useWords } from '../ekipa/parts';
import { copy } from './copy';
import './plan.css';

/** Saved plans, the nearest day first. */
export default function Plans({ entryKey }: ScreenProps<'guest.plans'>) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const words = useWords();
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const plans = usePages('plans.mine');
  const now = serverNow();
  const items = plans.data?.items ?? [];
  const planner = () => (router.nav.stacks[router.tab].at(-2)?.name === 'guest.planner' ? router.back() : router.push('guest.planner'));
  const empty = words.empty.dayPlans;
  return (
    <Screen scroll scrollRef={box} onClose={() => router.back()} left={<span className="k-eyebrow">{t('kicker')}</span>} footer={items.length ? <Button icon="plus" onPress={planner}>{t('newPlan')}</Button> : undefined}>
      <PageHead bar={false} title={t('plansTitle')} />
      {plans.status === 'loading' ? <Wait rows={3} /> : plans.status === 'error' ? (
        isApiError(plans.error, 'not_signed_in') ? <Empty title={empty.title} next={{ name: words.buttons.signIn, onPress: () => void requireSession(() => plans.refetch(), 'plan') }}>{empty.body}</Empty> : <Trouble error={plans.error} height={400} onAgain={() => void plans.refetch()} />
      ) : !items.length ? <Empty title={empty.title} next={{ name: words.buttons.planDay, onPress: planner }}>{empty.body}</Empty> : items.map((plan, i) => (
        <button
          key={plan.id} type="button" className="pl-row k-rise" data-press="" data-morph={`plan-${plan.id}`} style={{ '--turn': Math.min(i, 8) } as CSSProperties}
          aria-label={`${plan.name}, ${f.day(plan.date, { now })}, ${counted(locale, plan.stops, 'stop')}`}
          onPointerDown={() => feel('ugiecie')} onClick={(event) => router.push('guest.plan', { planId: plan.id }, pressOf(event, event.currentTarget, `plan-${plan.id}`))}
        >
          <span className="pl-row-photo" data-tone={toneFor(plan.id)}>{plan.cover ? <Photo photo={plan.cover} /> : <Icon name="route" size={24} />}</span>
          <span><small>{cap(f.day(plan.date, { now }))}</small><strong>{plan.name}</strong><small>{counted(locale, plan.stops, 'stop')}</small></span>
          <Icon name="next" size={16} />
        </button>
      ))}
      {plans.hasMore ? <Button look="quiet" size="small" busy={plans.loadingMore} onPress={() => void plans.loadMore()}>{words.buttons.show}</Button> : null}
    </Screen>
  );
}
