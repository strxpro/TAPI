import { useState } from 'react';
import { useMutation, useQuery } from '../../api';
import { useT } from '../../i18n/core';
import { feel, Icon, Item, List, Person, SheetHead, Wait } from '../../kit';
import { router } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { Ask } from '../ekipa/parts';
import { Trouble } from '../rozmowa/parts';
import { copy } from './copy';
import './kapsula.css';

export default function More({ params: { capsuleId }, close }: SheetProps<'capsule-more'>) {
  const t = useT(copy);
  const one = useQuery('capsules.get', { capsuleId });
  const [asking, setAsking] = useState(false);
  const leave = useMutation('capsules.leave', { onSuccess: () => { feel('odmowa'); close(); void router.back(); } });
  if (one.status === 'loading') return <Wait rows={3} />;
  if (one.status === 'error') return <Trouble error={one.error} onAgain={() => void one.refetch()} />;
  const { name, people, state } = one.data;
  return (
    <div className="ka-more">
      <SheetHead title={name} onClose={() => close()} />
      {asking ? <Ask title={t('leaveAsk')} body={t(people.length > 1 ? 'leaveText' : 'leaveAlone')} yes={t('leaveYes')} busy={leave.busy} error={leave.error} onYes={() => void leave.run({ capsuleId })} onNo={() => setAsking(false)} /> : (
        <>
          <ul>{people.map(({ person, me, added }) => <li key={person.id}><Person name={person.name} id={person.id} avatar={person.avatar} size={44} silent /><b>{me ? t('you') : person.name}</b><small>{added ? <><Icon name="check" size={16} weight={3} />{t('added')}</> : state === 'filling' ? t('notYet') : t('nothing')}</small></li>)}</ul>
          <List label={t('more')}><Item icon="out" arrow={false} onPress={() => setAsking(true)}>{t('leave')}</Item></List>
        </>
      )}
    </div>
  );
}
