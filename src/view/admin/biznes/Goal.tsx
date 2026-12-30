import { useState } from 'react';
import { useMutation, useQuery } from '../../api';
import type { AdminBusiness } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Block, Button, Count, Line, Pair, say, Screen, Stack, Stepper, Text, Wait, Word } from '../../kit';
import { router } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Refused, Trouble } from '../ludzie/shared';
import { copy } from './copy';
import { Glass } from './Glass';

const STEPS = [-1_000, -100, 100, 1_000] as const;

export default function Goal(_: ScreenProps<'admin.goal'>) {
  const query = useQuery('admin.business.get');
  if (query.status === 'loading') return <Screen onClose={() => router.back()}><Wait blocks={[2, 0.5, 0.7]} /></Screen>;
  if (query.status === 'error') return <Screen onClose={() => router.back()}><Trouble error={query.error} onAgain={query.refetch} /></Screen>;
  return <Setting business={query.data} />;
}

function Setting({ business: { goal, mrrGrosze } }: { business: AdminBusiness }) {
  const t = useT(copy);
  const f = useFormat();
  const [money, setMoney] = useState(goal.mrrGrosze);
  const [venues, setVenues] = useState(goal.payingVenues);
  const save = useMutation('admin.business.setGoal', { onSuccess: () => { say(t('goalSet')); router.back(); } });
  const same = money === goal.mrrGrosze && venues === goal.payingVenues;
  const zloty = (grosze: number) => f.money(Math.round(grosze / 100) * 100);
  return (
    <Screen tone="number" left={t('goal')} onClose={() => router.back()}>
      <Stack>
        <Block tone="tint" grow={2.4} pad={0}>
          <Glass share={money > 0 ? mrrGrosze / money : 0}>
            <Pair kind="small"><span>{t('goalMoney')}</span><span>{t('nowIs', { money: f.money(mrrGrosze) })}</span></Pair>
            <Count heading={1} value={money} align="middle" valign="middle" format={zloty} style={{ margin: '10px 0 8px' }} />
          </Glass>
        </Block>
        <Line grow={0.55} role="group" aria-label={t('goalMoney')}>
          {STEPS.map((step) => (
            <Block key={step} tone={step > 0 ? 'yes' : 'flip'} pad="14px 12px" grow={Math.abs(step) === 1000 ? 1.35 : 1} label={f.money(step * 100, { sign: true })} onPress={() => setMoney(Math.max(0, Math.min(1_000_000_000, money + step * 100)))}>
              <Word align="middle" valign="middle" lines={1}>{`${step > 0 ? '+' : '−'}${Math.abs(step)}`}</Word>
            </Block>
          ))}
        </Line>
        <Block tone="tint" grow={0} pad="14px 20px">
          <Text kind="small">{t('goalVenues')}</Text>
          <Stepper label={t('goalVenues')} value={venues} onChange={setVenues} min={0} max={9999} text={t('venuesCount', { count: venues })} />
          {venues > 0 ? <Text kind="note" style={{ marginTop: 6 }}>{t('perVenue', { money: f.money(Math.round(money / venues / 100) * 100) })}</Text> : null}
        </Block>
        <Refused error={save.error} />
        <Button tone="flip" disabled={same} busy={save.busy} onPress={() => void save.run({ mrrGrosze: money, payingVenues: venues })}>{same ? t('sameGoal') : t('setGoal')}</Button>
      </Stack>
    </Screen>
  );
}
