import { useState } from 'react';
import { useMutation, useQuery } from '../../api';
import type { AdminBusiness } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Block, Button, Count, Line, Pair, say, Screen, Stepper, Wait } from '../../kit';
import { router } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Refused, Trouble } from '../ludzie/shared';
import { Note, Title } from '../parts';
import { Meter } from './Business';
import { copy } from './copy';
import './biznes.css';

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
    <Screen scroll onClose={() => router.back()} footer={<Button disabled={same} busy={save.busy} onPress={() => void save.run({ mrrGrosze: money, payingVenues: venues })}>{same ? t('sameGoal') : t('setGoal')}</Button>}>
      <Title>{t('goal')}</Title>
      <Block className="bz-target">
        <p className="k-eyebrow">{t('goalMoney')}</p>
        <Count value={money} format={zloty} />
        <Meter share={money > 0 ? mrrGrosze / money : 0} />
        <Pair kind="small"><span>{t('nowIs', { money: f.money(mrrGrosze) })}</span>{money > 0 ? <span>{f.percent(mrrGrosze / money)}</span> : null}</Pair>
        <div className="bz-steps" role="group" aria-label={t('goalMoney')}>
          <Line>
            {STEPS.map((step) => (
              <Button key={step} look={step > 0 ? 'soft' : 'quiet'} label={f.money(step * 100, { sign: true })} onPress={() => setMoney(Math.max(0, Math.min(1_000_000_000, money + step * 100)))}>{`${step > 0 ? '+' : '−'}${Math.abs(step)}`}</Button>
            ))}
          </Line>
        </div>
      </Block>
      <Block>
        <p className="k-eyebrow">{t('goalVenues')}</p>
        <Stepper size="big" label={t('goalVenues')} value={venues} onChange={setVenues} min={0} max={9999} text={t('venuesCount', { count: venues })} />
      </Block>
      {venues > 0 ? <Note>{t('perVenue', { money: f.money(Math.round(money / venues / 100) * 100) })}</Note> : null}
      <Refused error={save.error} />
    </Screen>
  );
}
