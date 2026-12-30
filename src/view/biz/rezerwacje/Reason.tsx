import { useState } from 'react';
import { TEXT } from '../../config/business';
import { Area, Block, Button, Stack, Text, Word } from '../../kit';
import { useT } from '../../i18n/core';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import './rezerwacje.css';

/** Why not: two reasons ready to send, or own words. The guest reads exactly this. */
export default function Reason({ params, close }: SheetProps<'biz-reason'>) {
  const t = useT(copy);
  const [own, setOwn] = useState<string | null>(null);
  return (
    <Stack>
      <Text as="h2" className="rz-pad">{t(params.what === 'decline' ? 'whyDecline' : 'whyCancel')}</Text>
      {own === null ? (
        <>
          <Block tone="active" height={128} onPress={() => close({ text: t('reasonRoom') })}><Word valign="middle">{t('noRoom')}</Word></Block>
          <Block tone="active" height={128} onPress={() => close({ text: t('reasonClosed') })}><Word valign="middle">{t('closing')}</Word></Block>
          <Block height={96} onPress={() => setOwn('')}><Word valign="middle">{t('other')}</Word></Block>
        </>
      ) : (
        <>
          <Area label={t('ownWords')} tone="card" value={own} onChange={setOwn} max={TEXT.reason} rows={3} autoFocus />
          <Button disabled={!own.trim()} onPress={() => close({ text: own.trim() })}>{t('sendReason')}</Button>
        </>
      )}
    </Stack>
  );
}
