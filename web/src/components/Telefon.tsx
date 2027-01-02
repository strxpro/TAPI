import type { CSSProperties, ReactNode } from 'react';
import Image from 'next/image';
import type { Locale } from '@tapi/api/contract';
import { barwa } from '@/lib/barwa';
import { ekran, type EkranId } from '@/lib/ekrany';
import s from '@/styles/site.module.css';
import t from '@/styles/telefon.module.css';

export interface Ekran {
  id: EkranId;
  /** Which word of the menu opens it, from 0. A screen without one is behind a window of another screen. */
  tab?: number;
  hue: number;
  title: string;
  body: string;
}
interface Props {
  /** Of the whole set on the page. */
  name: string;
  locale: Locale;
  screens: readonly Ekran[];
  words: { tabs: readonly string[]; how: string; enter?: string; open: string };
  /** Where a tap on the picture itself leads: the app that runs in a browser. */
  app: string | null;
  children?: ReactNode;
}

/**
 * The phone with real screens of the app. Its menu is the menu of the picture: radios lie on it, so it works without
 * a script, and a chosen screen grows out of its own word, as in the app.
 */
export async function Telefon({ name, locale, screens, words, app, children }: Props) {
  const files = await Promise.all(screens.map(({ id }) => ekran(locale, id)));
  const id = (screen: Ekran): string => `${name}-${screen.id}`;
  const inside = screens.find(({ tab }) => tab === undefined);
  return (
    <div className={t.set}>
      {screens.map((screen, i) => <input key={screen.id} className={t.pick} type="radio" name={name} id={id(screen)} defaultChecked={i === 0} aria-label={screen.tab === undefined ? words.enter : words.tabs[screen.tab]} />)}
      <div className={t.paints} aria-hidden="true">
        {screens.map(({ id: key, hue, tab }) => { const { style, ...rest } = barwa(hue); return <i key={key} {...rest} style={{ ...style, '--at': tab ?? 2 } as CSSProperties} />; })}
      </div>
      <div className={`${s.wrap} ${t.in}`}>
        <div className={t.says}>
          {screens.map(({ id: key, title, body }) => <div key={key} className={t.say}><h2>{title.split('\n').map((line, i) => <span key={line}>{i > 0 && ' '}{line}</span>)}</h2><p>{body}</p></div>)}
        </div>
        <div className={t.phone} data-in="" data-rise="">
          <div className={t.glass}>
            <div className={t.screens}>
              {screens.map(({ id: key, tab, title }, i) => {
                const file = files[i];
                return file && <Image key={key} src={file} alt={`TAPI: ${tab === undefined ? title.replace('\n', ' ') : words.tabs[tab]}`} sizes="(min-width: 60rem) 360px, 300px" style={{ '--at': tab ?? 2 } as CSSProperties} />;
              })}
            </div>
            {app && <a className={t.live} href={app} aria-label={words.open} />}
            {inside && <label className={t.door} htmlFor={id(inside)} title={words.enter} />}
            <div className={t.menu} role="presentation">
              {screens.filter(({ tab }) => tab !== undefined).sort((a, b) => (a.tab ?? 0) - (b.tab ?? 0)).map((screen) => <label key={screen.id} htmlFor={id(screen)} />)}
            </div>
          </div>
        </div>
        <div className={t.low}><p>{words.how}</p>{children}</div>
      </div>
    </div>
  );
}

/** One screen in a phone. All of it is a door to the app. */
export async function Ekranik({ id, locale, app, open }: { id: EkranId; locale: Locale; app: string | null; open: string }) {
  return (
    <div className={t.phone}>
      <div className={t.glass}>
        <Image className={t.only} src={await ekran(locale, id)} alt={open} sizes="(min-width: 60rem) 360px, 300px" loading="eager" />
        {app && <a className={t.live} data-whole="" href={app} aria-label={open} />}
      </div>
    </div>
  );
}

/** A piece of one screen on a paper: it looks out of the lower edge. `from`: how much of its top is cut away, 0–1. */
export async function Wycinek({ id, locale, from = 0 }: { id: EkranId; locale: Locale; from?: number }) {
  return <span className={t.piece} style={{ '--from': from } as CSSProperties} aria-hidden="true"><Image src={await ekran(locale, id)} alt="" sizes="(min-width: 60rem) 400px, 66vw" /></span>;
}
