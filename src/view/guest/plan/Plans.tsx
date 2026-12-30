import { useRef } from 'react';
import { requireSession, isApiError, usePages } from '../../api';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { counted } from '../../i18n/glossary';
import { Block, Button, Empty, Pair, Photo, Screen, Stack, toneFor, Wait, Word } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { cap, serverNow, Trouble, useWords } from '../ekipa/parts';
import { copy } from './copy';

/** Saved plans. The nearest one is the biggest, the rest wait under it. */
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
  const alone = items.length === 1;
  const planner = () => (router.nav.stacks[router.tab].at(-2)?.name === 'guest.planner' ? router.back() : router.push('guest.planner'));
  const title = <h1 style={{ font: 'inherit', fontStretch: 'inherit' }}>{t('mine')}</h1>;
  if (plans.status === 'loading') return <Screen onClose={() => router.back()} left={title}><Wait blocks={[1.8, 1, 1]} /></Screen>;
  if (plans.status === 'error') {
    return (
      <Screen onClose={() => router.back()} left={title}>
        {isApiError(plans.error, 'not_signed_in') ? <Stack><Empty tone="lemon" title={words.empty.dayPlans.title} next={{ name: words.buttons.signIn, onPress: () => void requireSession(() => plans.refetch(), 'plan') }}>{words.empty.dayPlans.body}</Empty></Stack> : <Trouble error={plans.error} onAgain={() => void plans.refetch()} />}
      </Screen>
    );
  }
  if (!items.length) return <Screen onClose={() => router.back()} left={title}><Stack><Empty tone="lemon" title={words.empty.dayPlans.title} next={{ name: words.buttons.planDay, onPress: planner }}>{words.empty.dayPlans.body}</Empty></Stack></Screen>;
  return (
    <Screen {...(alone ? {} : { scroll: true, scrollRef: box })} onClose={() => router.back()} left={title} footer={<Block tone="active" height={84} pad="12px 20px" onPress={planner}><Word align="middle" valign="middle">{t('newPlan')}</Word></Block>}>
      {items.map((plan, i) => (
        <Block key={plan.id} {...(i ? { height: 138 } : alone ? { grow: 1 } : { height: 330 })} tone={toneFor(plan.id)} morph={`plan-${plan.id}`} pad={i ? '14px 14px 14px 20px' : '18px 20px 20px'} onPress={(press) => router.push('guest.plan', { planId: plan.id }, press)} label={`${plan.name}, ${f.day(plan.date, { now })}, ${counted(locale, plan.stops, 'stop')}`}>
          {i ? (
            <div className="plans-row">
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}><span className="k-text k-small">{cap(f.day(plan.date, { now }))}</span><Word valign="middle">{plan.name}</Word></div>
              {plan.cover ? <Photo photo={plan.cover} shape="round" size={104} /> : null}
            </div>
          ) : (
            <>
              <Pair><span>{cap(f.day(plan.date, { now }))}</span><span>{counted(locale, plan.stops, 'stop')}</span></Pair>
              <Word valign="middle">{plan.name}</Word>
              {plan.cover ? <Photo photo={plan.cover} shape="soft" {...(alone ? { grow: 1.6 } : { height: 132 })} radius={24} /> : null}
            </>
          )}
        </Block>
      ))}
      {plans.hasMore ? <Button tone="block" busy={plans.loadingMore} onPress={() => void plans.loadMore()}>{words.buttons.show}</Button> : null}
    </Screen>
  );
}
