import { useEffect, useMemo, useRef, useState } from 'react';
import type { Plan as PlanData } from '../../api/contract';
import { isApiError, useMutation, useQuery } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { Block, feel, Line, say, Screen, Stack, Text, TextButton, Wait, Word } from '../../kit';
import { router, sheets, useBlock, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Ask, cap, Refusal, serverNow, Trouble } from '../ekipa/parts';
import { useBench } from './bench';
import { Board } from './Board';
import { copy } from './copy';
import { Big, keepStays, NoStops, readStays, useSums } from './parts';
import { keyOf, refOf } from './times';

const back = () => router.back();

export default function Plan({ params, entryKey }: ScreenProps<'guest.plan'>) {
  const t = useT(copy);
  const plan = useQuery('plans.get', params);
  if (plan.status === 'loading') return <Screen onClose={back} left=" "><Wait blocks={[1, 1, 1, 0.6]} /></Screen>;
  if (plan.status === 'error') {
    if (!isApiError(plan.error, 'not_found') && !isApiError(plan.error, 'invalid')) return <Screen onClose={back} left=" "><Trouble error={plan.error} onAgain={() => void plan.refetch()} /></Screen>;
    return (
      <Screen onClose={back} left=" ">
        <Stack>
          <Block grow={2.4}><Word heading={1} valign="middle">{t('goneTitle')}</Word><Text>{t('goneText')}</Text></Block>
          <Block tone="active" onPress={() => router.select('guest.city')}><Word align="middle" valign="middle">{t('city')}</Word></Block>
        </Stack>
      </Screen>
    );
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
  const [kept, setKept] = useState(() => (plan.mine ? readStays(plan.id) : {}));
  const bench = useBench(entryKey, request, saved, kept);
  const sums = useSums(bench.draft);
  const save = useMutation('plans.save', { reason: 'plan' });
  const [asking, setAsking] = useState(false);
  const leaving = useRef(false);

  const now = bench.refs.map(keyOf).join();
  const [base, setBase] = useState(() => saved.map(keyOf).join());
  const dirty = plan.mine && (now !== base || JSON.stringify(bench.stays) !== JSON.stringify(kept));
  useBlock(entryKey, dirty && !leaving.current, () => {
    if (leaving.current) return false;
    setAsking(true);
    return true;
  });
  useEffect(() => {
    if (!dirty) setAsking(false);
  }, [dirty]);

  const keep = async (): Promise<boolean> => {
    const done = await save.run({ ...(plan.mine && { planId: plan.id }), name: plan.name, request, stops: bench.refs.map(refOf) });
    if (!done.ok) return false;
    const changed = Object.keys(bench.stays).length > 0;
    if (changed) await keepStays(done.value.id, bench.stays);
    feel('zgoda');
    say(t(changed ? 'savedHere' : 'saved'));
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
      <Line height={84}>
        {!plan.mine ? <Big busy={save.busy} onPress={() => void keep()}>{t('keepMine')}</Big>
          : dirty ? <Big busy={save.busy} onPress={() => void keep()} data={{ 'data-save': '' }}>{t('saveChanges')}</Big>
            : <Big onPress={() => sheets.open('plan-share', { planId: plan.id })} data={{ 'data-share-plan': '' }}>{t('send')}</Big>}
      </Line>
      <Refusal error={save.error} />
    </>
  );
  return (
    <Screen scroll scrollRef={scroller} onClose={back} left={cap(f.day(plan.date, { now: serverNow() }))} {...(plan.mine && { right: <span className="plan-rename"><TextButton onPress={() => sheets.open('plan-name', { planId: plan.id })}>{t('rename')}</TextButton></span> })} footer={footer}>
      <Word heading={1} height={70} valign="middle" maxSize={62} style={{ margin: '0 14px' }}>{plan.name}</Word>
      {bench.status === 'loading' ? <Wait height={460} blocks={saved.map(() => 1)} /> : bench.status === 'error' ? <Trouble error={bench.error} height={420} onAgain={bench.refetch} />
        : bench.refs.length ? <Board bench={bench} board={entryKey} scroller={scroller} editable={plan.mine} foot={plan.mine ? sums : <>{t('author', { name: plan.author })}<br />{sums}</>} /> : <NoStops {...(saved.length > 0 && { onUndo: () => bench.put(saved, kept) })} />}
    </Screen>
  );
}
