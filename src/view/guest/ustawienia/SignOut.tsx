import { useState } from 'react';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Line, say } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { leave, listsHere } from './leave';

export default function SignOut({ close }: SheetProps<'sign-out'>) {
  const t = useT(copy);
  const { done, buttons } = glossary[useLocale()];
  const [lists] = useState(listsHere);
  const [leaving, setLeaving] = useState(false);
  const goOut = async () => {
    if (leaving) return;
    setLeaving(true);
    try {
      await leave();
      feel('zgoda');
      say(done.signedOut);
      close();
    } catch {
      feel('odmowa');
      setLeaving(false);
      say(buttons.retry, { urgent: true });
    }
  };
  return (
    <div className="u-sheet">
      <h1>{t('signOutAsk')}</h1>
      <p>{t(lists ? 'signOutLists' : 'signOutText')}</p>
      <Line>
        <Button look="quiet" disabled={leaving} onPress={() => { feel('cofnij'); close(); }}>{t('stay')}</Button>
        <Button look="ink" busy={leaving} onPress={() => void goOut()}>{t('signOut')}</Button>
      </Line>
    </div>
  );
}
