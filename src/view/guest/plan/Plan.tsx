import { useEffect, useMemo, useRef, useState } from 'react';
import type { Plan as PlanData } from '../../api/contract';
import { isApiError, useMutation, useQuery } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { counted } from '../../i18n/glossary';
import { Button, Empty, feel, IconButton, PageHead, say, Screen, Wait } from '../../kit';
import { router, sheets, useBlock, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Ask, cap, Refusal, serverNow, Trouble } from '../ekipa/parts';
import { useBench } from './bench';
import { Board } from './Board';
import { copy } from './copy';
import { signOf } from './days';
import { Cost, DayLine, NoStops } from './parts';
import { clockOf, refOf, refsWith, staysOf } from './times';

const back = () => router.back();

export default function Plan({ params, entryKey }: ScreenProps<'guest.plan'>) {
  const t = useT(copy);
  const plan = useQuery('plans.get', params);
  if (plan.status === 'loading') return <Screen onClose={back} left=" "><Wait blocks={[0.8, 1.4, 1.4, 1.4]} /></Screen>;
  if (plan.status === 'error') {
    const gone = isApiError(plan.error, 'not_found') || isApiError(plan.error, 'invalid');
    return <Screen onClose={back} left=" ">{gone ? <Empty title={t('goneTitle')} next={{ name: t('city'), onPress: () => router.select('guest.city') }}>{t('goneText')}</Empty> : <Trouble error={plan.error} onAgain={() => void plan.refetch()} />}</Screen>;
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
  const save = useMutation('plans.save', { reason: 'plan' });
  const [asking, setAsking] = useState(false);
  const leaving = useRef(false);

  const now = signOf(bench.refs);
  const [base, setBase] = useState(() => signOf(saved));
  const dirty = plan.mine && (now !== base || bench.request.days !== request.days || JSON.stringify(bench.stays) !== JSON.stringify(kept));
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
    setKept(bench.stays);
    return true;
  };
  const leave = () => {
    leaving.current = true;
    router.back();
  };
  const footer = asking ? (
    <Ask title={t('unsavedTitle')} body={t('unsavedText')} no={t('dontSave')} yes={t('save')} busy={save.busy} error={save.error} onNo={leave} onYes={async () => { if (await keep()) leave(); }} />
  ) : !bench.refs.length ? undefined : (
    <>
      <Refusal error={save.error} />
      {!plan.mine ? <Button icon="bookmark" busy={save.busy} onPress={() => void keep()}>{t('keepMine')}</Button>
        : dirty ? <span data-save=""><Button busy={save.busy} onPress={() => void keep()}>{t('saveChanges')}</Button></span>
          : <span data-share-plan=""><Button icon="share" onPress={() => sheets.open('plan-share', { planId: plan.id })}>{t('send')}</Button></span>}
    </>
  );
  const { slots } = bench;
  return (
    <Screen scroll scrollRef={scroller} onClose={back} left={<span className="k-eyebrow">{cap(f.day(plan.date, { now: serverNow() }))}</span>} {...(plan.mine && { right: <IconButton icon="edit" label={t('rename')} onPress={() => sheets.open('plan-name', { planId: plan.id })} /> })} footer={footer}>
      <PageHead bar={false} title={plan.name} {...(!plan.mine && { sub: t('author', { name: plan.author }) })} />
      {bench.status === 'loading' ? <Wait blocks={[1.4, ...saved.map(() => 1.4)]} /> : bench.status === 'error' ? <Trouble error={bench.error} height={420} onAgain={bench.refetch} />
        : bench.refs.length ? (
          <>
            <Cost draft={bench.draft} />
            <DayLine end={slots.length ? `${clockOf(slots[0]!.from)}–${clockOf(slots.at(-1)!.to)}` : ''}>{counted(f.locale, bench.refs.length, 'stop')}</DayLine>
            <Board bench={bench} board={entryKey} scroller={scroller} editable={plan.mine} />
          </>
        ) : <NoStops {...(saved.length > 0 && { onUndo: () => bench.put(saved, kept, request) })} />}
    </Screen>
  );
}
