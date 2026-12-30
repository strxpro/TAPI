import { useEffect, useRef } from 'react';
import type { Locale } from '../../api/contract';
import { setLocale, useLocale, useT } from '../../i18n/core';
import { feel, Icon, SheetHead } from '../../kit';
import { walk } from '../../kit/Segments';
import { calm } from '../../motion/spring';
import type { SheetProps } from '../../shell/sheets';
import { copy, LANGUAGE_NAMES } from './copy';
import { useKeepLocale } from './locale';

/** Long enough to see the tick land. */
const SEEN_MS = 460;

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
      <SheetHead title={t('languageTitle')} sub={t('languageText')} />
      <div className="u-langs" role="radiogroup" aria-label={t('language')} onKeyDown={walk}>
        {(['pl', 'en', 'it'] as const).map((id) => {
          const on = id === now;
          return (
            <button key={id} type="button" className="u-lang" role="radio" aria-checked={on} aria-label={LANGUAGE_NAMES[id]} tabIndex={on ? 0 : -1} data-press="" onClick={() => choose(id)}>
              <span className="k-square" aria-hidden="true">{id.toUpperCase()}</span>
              <span><b lang={id}>{LANGUAGE_NAMES[id]}</b>{on ? null : <small>{t(id)}</small>}</span>
              {on ? <span className="k-tick" data-on=""><Icon name="check" size={12} weight={3.2} /></span> : null}
            </button>
          );
        })}
      </div>
    </>
  );
}
