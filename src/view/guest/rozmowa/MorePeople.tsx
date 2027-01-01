import { useState } from 'react';
import type { Id } from '../../api/contract';
import { isApiError, useMutation, useTalk } from '../../api';
import { useT } from '../../i18n/core';
import { Button, feel, SheetHead, Wait } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { Lista, makeLinkOf, Odmowa, useShare } from './parts';
import { FriendPick, toggled } from './People';
import './talk.css';

export default function MorePeople({ params: { talkId }, close }: SheetProps<'talk-people'>) {
  const t = useT(copy);
  const { talk } = useTalk(talkId, { active: false });
  const [chosen, setChosen] = useState<ReadonlySet<Id>>(new Set());
  const share = useShare();
  const add = useMutation('talks.addPeople', { onSuccess: () => { feel('zgoda'); close(); } });
  if (!talk) return <Wait height={300} blocks={[0.5, 1.4]} />;
  return (
    <Lista>
      <SheetHead title={t('whoIn')} sub={talk.name} onClose={() => close()} />
      <FriendPick chosen={chosen} onToggle={(id) => setChosen(toggled(chosen, id))} without={talk.people.map(({ id }) => id)} />
      {isApiError(add.error, 'not_allowed') ? <p className="t-refusal" role="alert">{t('notBack')}</p> : <Odmowa error={add.error} />}
      <div className="sheet-foot t-pairbtn">
        {talk.code ? <Button look="soft" icon="share" onPress={() => void share(t('inviteText', { name: talk.name }), makeLinkOf(talk))}>{t('link')}</Button> : null}
        <Button disabled={!chosen.size} busy={add.busy} onPress={() => void add.run({ talkId, personIds: [...chosen] })}>{t('add')}</Button>
      </div>
    </Lista>
  );
}
