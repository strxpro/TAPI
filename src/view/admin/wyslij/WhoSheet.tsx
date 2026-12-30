import { useState } from 'react';
import { useProblem, useQuery } from '../../api';
import type { Audience, InterestId, Locale } from '../../api/contract';
import { INTERESTS } from '../../config/business';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Button, Chips, Choice, Count, Text } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { Finder } from './Finder';

const IDS = Object.keys(INTERESTS) as InterestId[];

/** Every change is counted at once, so nobody guesses how many people a group has. */
export default function WhoSheet({ params, close }: SheetProps<'send-who'>) {
  const t = useT(copy);
  const words = glossary[useLocale()];
  const [now, setNow] = useState<Audience>(params.audience);
  const set = (part: Audience) => setNow((old) => ({ ...old, ...part }));
  const audience: Audience = {
    ...(now.locales?.length && { locales: now.locales }),
    ...(now.interests?.length && { interests: now.interests }),
    ...(now.visitedVenueId && { visitedVenueId: now.visitedVenueId }),
    ...(now.quietDays && { quietDays: now.quietDays }),
  };
  const estimate = useQuery('admin.broadcast.estimate', { audience }, { keepPrevious: true });
  const problem = useProblem(estimate.error);
  const people = estimate.data?.people ?? 0;
  return (
    <>
      <Block tone={people === 0 && estimate.data ? 'open' : 'number'} height={176} pad="18px 82px 16px 24px" role="status" label={estimate.data ? `${people} ${t('people', { count: people })}` : t('counting')}>
        {estimate.data ? <Count value={people} valign="middle" style={{ marginBottom: 8 }} /> : null}
        <Text kind="small">{estimate.data ? (people === 0 ? t('nobody') : `${t('people', { count: people })}, ${t('phones', { count: estimate.data.pushes })}`) : (problem?.title ?? t('counting'))}</Text>
      </Block>
      <div style={{ margin: '10px 0 8px' }}>
        <Text kind="small" style={{ margin: '0 16px 8px' }}>{t('interests')}</Text>
        <Chips<InterestId> label={t('interests')} value={now.interests ?? []} onChange={(interests) => set({ interests })} options={IDS.map((id) => ({ id, name: words.interests[id] }))} />
        <Text kind="small" style={{ margin: '14px 16px 8px' }}>{t('locales')}</Text>
        <Chips<Locale> label={t('locales')} value={now.locales ?? []} onChange={(locales) => set({ locales })} options={[{ id: 'pl', name: t('polish') }, { id: 'en', name: t('english') }, { id: 'it', name: t('italian') }]} />
      </div>
      <Choice<'0' | '14' | '30'> label={t('lately')} letters="text" height={68} value={now.quietDays === 14 ? '14' : now.quietDays === 30 ? '30' : '0'} onChange={(days) => setNow(({ quietDays: _, ...old }) => ({ ...old, ...(days !== '0' && { quietDays: Number(days) }) }))}
        options={[{ id: '0', name: t('anytime') }, { id: '14', name: t('days14') }, { id: '30', name: t('days30') }]} />
      <Finder what="venue" title={t('guestsOf')} none={t('anyVenue')} id={now.visitedVenueId ?? null} onPick={(one) => setNow(({ visitedVenueId: _, ...old }) => ({ ...old, ...(one && { visitedVenueId: one.id }) }))} />
      <Button onPress={() => close(audience)}>{t('take')}</Button>
    </>
  );
}
