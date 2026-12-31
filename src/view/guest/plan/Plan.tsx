import { useEffect, useMemo, useRef, useState } from 'react';
import type { Plan as PlanData } from '../../api/contract';
import { isApiError, useMutation, useQuery, useTown } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { Button, Chip, Empty, feel, IconButton, Nazwa, say, Screen, Wait } from '../../kit';
import { router, sheets, useBlock, useScroll } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { Ask, cap, Refusal, serverNow, Trouble } from '../ekipa/parts';
import { useBench } from './bench';
import { copy } from './copy';
import { DayRow } from './DayRow';
import { lengthOf, peopleOf, signOf, spanOf } from './days';
import { Going } from './Going';
import { PLAN_HUE } from './hue';
import { dayAt, minuteOf, restFrom } from './now';
import { Table } from './parts';
import { plentyOf, Purse, timesOf, useWallet } from './Purse';
import { clockOf, hoursOf, refOf, refsWith, staysOf } from './times';
import './plan.css';

const back = () => router.back();

export default function Plan({ params, entryKey }: ScreenProps<'guest.plan'>) {
  const t = useT(copy);
  useLight(entryKey, PLAN_HUE);
  const plan = useQuery('plans.get', params);
  if (plan.status === 'loading') return <div className="pl" {...barwa(PLAN_HUE)}><Screen ground="full" onClose={back} left=" "><Wait blocks={[0.8, 1.4, 1.4, 1.4]} /></Screen></div>;
  if (plan.status === 'error') {
    const gone = isApiError(plan.error, 'not_found') || isApiError(plan.error, 'invalid');
    return <div className="pl" {...barwa(PLAN_HUE)}><Screen ground="full" onClose={back} left=" ">{gone ? <Empty title={t('goneTitle')} next={{ name: t('city'), onPress: () => router.select('guest.city') }}>{t('goneText')}</Empty> : <Trouble error={plan.error} onAgain={() => void plan.refetch()} />}</Screen></div>;
  }
  return <Open key={plan.data.id} plan={plan.data} entryKey={entryKey} />;
}

function Open({ plan, entryKey }: { plan: PlanData; entryKey: string }) {
  const t = useT(copy);
  const f = useFormat();
  const scroller = useRef<HTMLDivElement>(null);
  useScroll(entryKey, scroller);
  const { request } = plan.draft;
  const saved = useMemo(() => plan.draft.stops.map(({ place }) => refOf(place)), [plan.draft]);
  const [kept, setKept] = useState(() => staysOf(plan.draft.stops));
  const bench = useBench(entryKey, request, saved, kept);
  const wallet = useWallet(bench, request);
  const [going, setGoing] = useState(false);
  const save = useMutation('plans.save', { reason: 'plan' });
  const [asking, setAsking] = useState(false);
  const leaving = useRef(false);

  const now = signOf(bench.refs);
  const [base, setBase] = useState(() => signOf(saved));
  const [money, setMoney] = useState(request.budgetGrosze);
  const dirty = plan.mine && (now !== base || bench.request.days !== request.days || bench.request.budgetGrosze !== money || JSON.stringify(bench.stays) !== JSON.stringify(kept));
  useBlock(entryKey, dirty && !leaving.current, () => {
    if (leaving.current) return false;
    setAsking(true);
    return true;
  });
  useEffect(() => {
    if (!dirty) setAsking(false);
  }, [dirty]);

  const keep = async (): Promise<boolean> => {
    const done = await save.run({ ...(plan.mine && { planId: plan.id }), name: plan.name, request: bench.request, stops: refsWith(bench.refs, bench.stays) });
    if (!done.ok) return false;
    feel('zgoda');
    say(t('saved'));
    if (!plan.mine) router.replace('guest.plan', { planId: done.value.id });
    setBase(now);
    setMoney(bench.request.budgetGrosze);
    setKept(bench.stays);
    return true;
  };
  const leave = () => {
    leaving.current = true;
    router.back();
  };
  const zone = useTown().town.timezone;
  /** Today it starts; planned for another day it is laid anew from this moment, as a plan of its own. */
  const go = () => {
    const minute = minuteOf(bench.request, serverNow(), zone);
    const day = dayAt(bench.request, bench.slots, minute);
    if (day !== null) {
      feel('rozped');
      bench.setDay(day);
      return setGoing(true);
    }
    const rest = restFrom(bench.request, bench.slots, bench.day, minute);
    if (!rest) return feel('opor');
    feel('rozped');
    say(t('movedToNow'));
    router.push('guest.draft', { request: rest.request, stops: rest.stops, name: plan.name });
  };
  if (going) return <Going planId={plan.id} bench={bench} zone={zone} entryKey={entryKey} onEnd={() => setGoing(false)} />;

  const footer = asking ? (
    <Ask title={t('unsavedTitle')} body={t('unsavedText')} no={t('dontSave')} yes={t('save')} busy={save.busy} error={save.error} onNo={leave} onYes={async () => { if (await keep()) leave(); }} />
  ) : !bench.refs.length ? undefined : (
    <>
      <Refusal error={save.error} />
      {!plan.mine ? <Button icon="bookmark" busy={save.busy} onPress={() => void keep()}>{t('keepMine')}</Button>
        : dirty ? <span data-save=""><Button busy={save.busy} onPress={() => void keep()}>{t('saveChanges')}</Button></span>
          : (
            <div className="pl-two">
              <span data-share-plan=""><Button look="quiet" icon="share" onPress={() => sheets.open('plan-share', { planId: plan.id })}>{t('send')}</Button></span>
              <span data-go=""><Button icon="walk" onPress={go}>{t('goNow')}</Button></span>
            </div>
          )}
    </>
  );
  const { from, to } = hoursOf(bench.request, bench.day);
  const days = lengthOf(bench.request);
  const times = timesOf(bench, plan.mine ? wallet : undefined);
  return (
    <div className="pl" {...barwa(PLAN_HUE)}>
      <Screen ground="full" scroll scrollRef={scroller} onClose={back} left={plan.mine ? <IconButton icon="edit" label={t('rename')} onPress={() => sheets.open('plan-name', { planId: plan.id })} /> : <Chip icon="route" onPress={() => router.push('guest.planner')}>{t('ownPlan')}</Chip>} footer={footer}>
        <Nazwa as="h1" max={50} lines={3}>{plan.name}</Nazwa>
        <p className="pl-when">{[days > 1 ? spanOf(plan.date, days, (date) => f.date(date)) : `${cap(f.day(plan.date, { now: serverNow() }))}, ${clockOf(from)}–${clockOf(to)}`, t('people', { count: peopleOf(bench.request) }), ...(plan.mine ? [] : [t('author', { name: plan.author })])].join(' · ')}</p>
        <Purse bench={bench} wallet={plan.mine ? wallet : undefined} />
        <DayRow bench={bench} editable={plan.mine} times={times} />
        {bench.status === 'loading' ? <Wait blocks={saved.map(() => 1.4)} /> : bench.status === 'error' ? <Trouble error={bench.error} height={360} onAgain={bench.refetch} />
          : <Table bench={bench} board={entryKey} scroller={scroller} editable={plan.mine} busy={wallet.busy} times={times} plenty={plentyOf(bench, wallet)} />}
        <p className="pl-fine">{t('honest')}</p>
      </Screen>
    </div>
  );
}
