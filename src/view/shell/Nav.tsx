/** The bottom bar: four blocks and the ball. Same place in every world, other words and colours. */
import { memo, useEffect, useLayoutEffect, useRef } from 'react';
import { feel } from '../feel/feel';
import { useLocale } from '../i18n/core';
import { glossary } from '../i18n/glossary';
import { Dot } from './Dot';
import { preload, TABS, type Tab, type World } from './routes';
import { router } from './app';
import './nav.css';

export function tabWord(locale: keyof typeof glossary, tab: Tab): string {
  const [world, name] = tab.split('.') as [World, string];
  return (glossary[locale].tabs[world] as Record<string, string>)[name] ?? name;
}

interface Props {
  world: World;
  tab: Tab;
  /** How many things wait behind a tab. 0 and missing draw nothing. */
  badges: Partial<Record<Tab, number>>;
  frameRef: (element: HTMLElement | null) => void;
  /** Rises when the ball has something to answer to: it has just landed. */
  bounce: number;
}

/** Letters get narrower first, then smaller, until every word stands whole. */
const FITS = [[62, 1], [56, 1], [50, 1], [50, 0.94], [50, 0.88], [50, 0.82], [50, 0.76]] as const;

export const Nav = memo(function Nav({ world, tab, badges, frameRef, bounce }: Props) {
  const locale = useLocale();
  const bar = useRef<HTMLElement | null>(null);
  const tabs: readonly Tab[] = TABS[world];
  const middle = tabs[2] as Tab;

  useLayoutEffect(() => {
    const element = bar.current;
    if (!element) return;
    const fit = () => {
      const words = [...element.querySelectorAll<HTMLElement>('.nav-tab')];
      for (const [stretch, size] of FITS) {
        element.style.setProperty('--nav-stretch', `${stretch}%`);
        element.style.setProperty('--nav-size', String(size));
        if (words.every((word) => word.scrollWidth <= word.clientWidth)) return;
      }
    };
    fit();
    void document.fonts.ready.then(fit);
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [world, locale]);

  // The middle screen is the one people wait for: have its code ready.
  useEffect(() => void setTimeout(() => void preload(middle), 1200), [middle]);

  const side = (part: readonly Tab[], where: 'left' | 'right') => (
    <div className={`nav-side nav-${where}`}>
      {part.map((name) => {
        const count = badges[name] ?? 0;
        return (
          <button
            key={name}
            type="button"
            className="nav-tab"
            data-tone={name === tab ? 'active' : 'nav'}
            aria-current={name === tab ? 'page' : undefined}
            onPointerDown={() => {
              void preload(name);
              feel('ugiecie');
            }}
            onClick={() => {
              if (name !== tab) feel('zatrzask');
              router.select(name);
            }}
          >
            <span>{tabWord(locale, name)}</span>
            {count > 0 && <i className="nav-count">{count > 99 ? '99+' : count}</i>}
          </button>
        );
      })}
    </div>
  );
  return (
    <nav
      className="nav"
      ref={(element) => {
        bar.current = element;
        frameRef(element);
      }}
    >
      {side(tabs.slice(0, 2), 'left')}
      {side(tabs.slice(3), 'right')}
      <i className="nav-ring" />
      <Dot word={tabWord(locale, middle)} on={tab === middle} bounce={bounce} onPress={() => router.select(middle)} onTouch={() => void preload(middle)} />
    </nav>
  );
});
