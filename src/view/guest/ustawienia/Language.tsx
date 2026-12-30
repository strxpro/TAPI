import { useEffect, useRef } from 'react';
import type { Locale } from '../../api/contract';
import { setLocale, useLocale, useT } from '../../i18n/core';
import { Block, feel, Stack, Word } from '../../kit';
import { calm } from '../../motion/spring';
import type { SheetProps } from '../../shell/sheets';
import { copy, LANGUAGE_NAMES } from './copy';
import { useKeepLocale } from './locale';

/** Long enough to see the chosen word grow. */
const SEEN_MS = 520;

export default function Language({ close }: SheetProps<'language'>) {
  const t = useT(copy);
  const now = useLocale();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useKeepLocale();
  useEffect(() => () => clearTimeout(timer.current), []);

  const choose = (next: Locale) => {
    clearTimeout(timer.current);
    if (next !== now) {
      feel('zatrzask');
      setLocale(next);
    }
    timer.current = setTimeout(() => close(), next === now || calm() ? 0 : SEEN_MS);
  };
  return (
    <>
      <h2 className="k-text k-small" style={{ padding: '18px 80px 14px 18px' }}>{t('language')}</h2>
      <Stack height={400} role="radiogroup" aria-label={t('language')}>
        {(['pl', 'en', 'it'] as const).map((id) => (
          <Block key={id} role="radio" checked={id === now} label={LANGUAGE_NAMES[id]} tone={id === now ? 'active' : 'block'} grow={id === now ? 1.8 : 1} tempo="choose" onPress={() => choose(id)}>
            <Word valign="middle">{LANGUAGE_NAMES[id]}</Word>
          </Block>
        ))}
      </Stack>
    </>
  );
}
