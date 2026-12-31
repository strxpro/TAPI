/** „?”: two to four sentences about the screen it was opened on, each on its own pin. */
import { useEffect } from 'react';
import { useLocale, useT } from '../../i18n/core';
import { Button, SheetHead, TextButton } from '../../kit';
import { sheets } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { barwa } from '../../theme';
import { helpOf, helpSeen } from '../silnik/guide';
import { copy } from './copy';
import './help.css';

export default function HelpSheet({ params: { screen }, close }: SheetProps<'biz-help'>) {
  const t = useT(copy);
  const lines = helpOf(screen, useLocale()) ?? [];
  useEffect(() => helpSeen(screen), [screen]);
  return (
    <div className="hp" {...barwa('biz')}>
      <SheetHead title={t('helpTitle')} />
      <ol>{lines.map((line, i) => <li key={line} style={{ '--turn': i } as object} className="k-rise"><b aria-hidden="true">{i + 1}</b><p>{line}</p></li>)}</ol>
      <Button onPress={() => close()}>{t('tourDone')}</Button>
      {screen === 'biz.today' ? <TextButton onPress={() => (close(), sheets.open('biz-tour'))}>{t('tourAgain')}</TextButton> : null}
    </div>
  );
}
