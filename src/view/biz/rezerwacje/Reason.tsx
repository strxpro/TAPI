import { useState } from 'react';
import { TEXT } from '../../config/business';
import { Area, Button, Item, List, SheetHead, Stack } from '../../kit';
import { useT } from '../../i18n/core';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import './rezerwacje.css';

const TITLE = { decline: 'whyDecline', cancel: 'whyCancel', undo: 'whyUndo' } as const;

/** Why not: two reasons ready to send, or own words. The guest reads exactly this. */
export default function Reason({ params, close }: SheetProps<'biz-reason'>) {
  const t = useT(copy);
  const [own, setOwn] = useState<string | null>(null);
  return (
    <Stack>
      <SheetHead title={t(TITLE[params.what])} {...(own === null && { sub: t(params.what === 'undo' ? 'undoText' : 'whyText') })} />
      {own === null ? (
        <List>
          <Item icon="people" sub={t('reasonRoom')} onPress={() => close({ text: t('reasonRoom') })}>{t('noRoom')}</Item>
          <Item icon="clock" sub={t('reasonClosed')} onPress={() => close({ text: t('reasonClosed') })}>{t('closing')}</Item>
          <Item icon="edit" onPress={() => setOwn('')}>{t('other')}</Item>
        </List>
      ) : (
        <>
          <Area label={t('ownWords')} tone="card" value={own} onChange={setOwn} max={TEXT.reason} rows={3} autoFocus />
          <Button disabled={!own.trim()} onPress={() => close({ text: own.trim() })}>{t('sendReason')}</Button>
        </>
      )}
    </Stack>
  );
}
