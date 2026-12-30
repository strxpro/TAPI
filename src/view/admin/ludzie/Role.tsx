import { useState } from 'react';
import { useMutation, useSession } from '../../api';
import { useT } from '../../i18n/core';
import { Block, Button, Hold, say, Text, Word } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { Refused } from './shared';

/** Two different movements on purpose: a tap, then a hold. Nobody becomes an admin by accident. */
export default function Role({ params: { personId, name, isAdmin }, close }: SheetProps<'person-role'>) {
  const t = useT(copy);
  const mine = useSession()?.me?.id === personId;
  const [sure, setSure] = useState(false);
  const set = useMutation('admin.people.setAdmin', { onSuccess: () => { say(isAdmin ? t('roleGiven') : t('roleTaken')); close(true); } });
  return (
    <>
      <Block tone={isAdmin ? 'open' : 'no'} height={230}>
        <Word heading={2} valign="middle" style={{ marginRight: 54, marginBottom: 8 }}>{isAdmin ? t('roleGive') : t('roleTake')}</Word>
        <Text kind="body">{name}</Text>
      </Block>
      <Text style={{ padding: '10px 16px 12px' }}>{mine && !isAdmin ? t('roleMine') : isAdmin ? t('roleGiveText') : t('roleTakeText')}</Text>
      <Refused error={set.error} />
      {sure ? (
        <Hold label={isAdmin ? t('giveLabel') : t('takeLabel')} height={150} busy={set.busy} onDone={() => void set.run({ personId, isAdmin })}>
          <Word valign="middle" style={{ marginBottom: 6 }}>{t('holdReveal')}</Word>
          <Text>{isAdmin ? t('holdGive') : t('holdTakeRole')}</Text>
        </Hold>
      ) : <Button onPress={() => setSure(true)}>{t('sure')}</Button>}
    </>
  );
}
