/** The head of a screen opened from the town: the way back, what this is in big letters, and one thing at the right. It stays while the page is scrolled. */
import type { ReactNode } from 'react';
import { feel, Icon } from '../../kit';
import { useLocale } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { router } from '../../shell/app';

export function Bar({ title, under, children }: { title: string; /** One quiet line: the town. */ under?: string; children?: ReactNode }) {
  const w = glossary[useLocale()];
  return (
    <header className="od-bar">
      <button type="button" className="od-round" data-press="" aria-label={w.buttons.back} onClick={() => { feel('dotyk'); void router.back(); }}><Icon name="back" size={22} weight={2.8} /></button>
      <div><h1 data-long={title.length > 12 || undefined}>{title}</h1>{under ? <p>{under}</p> : null}</div>
      {children}
    </header>
  );
}
