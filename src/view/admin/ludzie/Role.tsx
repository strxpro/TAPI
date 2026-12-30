import { useState } from 'react';
import { useMutation, useSession } from '../../api';
import { useT } from '../../i18n/core';
import { Button, say, SheetHead, Text } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { HoldButton } from '../parts';
import { copy } from './copy';
import './ludzie.css';
import { Refused } from './shared';

/** Two different movements on purpose: a tap, then a hold. Nobody becomes an admin by accident. */
export default function Role({ params: { personId, name, isAdmin }, close }: SheetProps<'person-role'>) {
  const t = useT(copy);
  const mine = useSession()?.me?.id === personId;
  const [sure, setSure] = useState(false);
  const set = useMutation('admin.people.setAdmin', { onSuccess: () => { say(isAdmin ? t('roleGiven') : t('roleTaken')); close(true); } });
  return (
    <div className="lu-form">
      <SheetHead eyebrow={name} title={isAdmin ? t('roleGive') : t('roleTake')} />
      <Text kind="body">{mine && !isAdmin ? t('roleMine') : isAdmin ? t('roleGiveText') : t('roleTakeText')}</Text>
      <Refused error={set.error} />
      {sure ? <HoldButton label={isAdmin ? t('giveLabel') : t('takeLabel')} word={t('holdReveal')} sub={isAdmin ? t('holdGive') : t('holdTakeRole')} busy={set.busy} onDone={() => void set.run({ personId, isAdmin })} />
        : <Button onPress={() => setSure(true)}>{t('sure')}</Button>}
    </div>
  );
}
