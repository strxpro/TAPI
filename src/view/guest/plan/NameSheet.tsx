import { useState } from 'react';
import { TEXT } from '../../config/business';
import type { Plan } from '../../api/contract';
import { useMutation, useProblem, useQuery } from '../../api';
import { useT } from '../../i18n/core';
import { Button, feel, Field, say, SheetHead, Wait } from '../../kit';
import { router } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { Ask, Gap, Refusal, Trouble, useWords } from '../ekipa/parts';
import { copy } from './copy';
import { refsWith, staysOf } from './times';

export default function NameSheet({ params: { planId }, close }: SheetProps<'plan-name'>) {
  const t = useT(copy);
  const plan = useQuery('plans.get', { planId });
  return (
    <>
      {plan.status === 'loading' ? <><SheetHead title={t('rename')} /><Wait rows={2} /></> : plan.status === 'error' ? <Trouble error={plan.error} height={300} onAgain={() => void plan.refetch()} /> : <Form plan={plan.data} close={() => close()} />}
    </>
  );
}

function Form({ plan, close }: { plan: Plan; close(): void }) {
  const t = useT(copy);
  const words = useWords();
  const [name, setName] = useState(plan.name);
  const [asking, setAsking] = useState(false);
  const save = useMutation('plans.save', { onSuccess: () => { feel('klocek'); close(); } });
  const problem = useProblem(save.error);
  const remove = useMutation('plans.remove', {
    onSuccess: () => {
      say(words.done.removed);
      close();
      router.back();
    },
  });
  const keep = () => name.trim() && void save.run({ planId: plan.id, name: name.trim(), request: plan.draft.request, stops: refsWith(plan.draft.stops.map(({ place }) => place), staysOf(plan.draft.stops)) });
  if (asking) return <Ask what="removeDayPlan" busy={remove.busy} error={remove.error} onYes={() => void remove.run({ planId: plan.id })} onNo={() => setAsking(false)} />;
  return (
    <Gap>
      <SheetHead title={t('rename')} />
      <Field label={t('name')} value={name} onChange={setName} maxLength={TEXT.planName} enterKeyHint="done" autoComplete="off" error={problem?.fields.name} onKeyDown={(event) => event.key === 'Enter' && keep()} />
      <Button onPress={() => void keep()} busy={save.busy} disabled={!name.trim()}>{t('save')}</Button>
      <Button look="quiet" icon="trash" onPress={() => setAsking(true)}>{t('delete')}</Button>
      {save.error && !problem?.fields.name ? <Refusal error={save.error} /> : null}
    </Gap>
  );
}
