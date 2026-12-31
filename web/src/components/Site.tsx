import type { ReactNode } from 'react';
import { headers } from 'next/headers';
import type { Locale } from '@tapi/api/contract';
import { common } from '@/copy/common';
import { data } from '@/lib/data';
import { LOCALES, localePath } from '@/lib/i18n';
import s from '@/styles/site.module.css';
import { appUrl } from '@/lib/env';
import { Logo } from './Logo';
import { Motion } from './Motion';
import { Outlines } from './Okno';

const LANGUAGE: Record<Locale, string> = { pl: 'Polski', en: 'English', it: 'Italiano' };
const SHORT: Record<Locale, string> = { pl: 'PL', en: 'EN', it: 'IT' };

export async function Site({ locale, children }: { locale: Locale; children: ReactNode }) {
  const t = common[locale];
  const path = (await headers()).get('x-tapi-path') ?? '/';
  const to = (target: string) => ({ href: localePath(locale, target), 'aria-current': path === target ? ('page' as const) : undefined });
  const biz = path === '/dla-lokali';
  return (
    <div data-world={biz ? 'biz' : 'guest'} className={s.world}>
      <Outlines />
      <a className={s.skip} href="#tresc">{t.skip}</a>
      <header className={`${s.wrap} ${s.header}`}>
        <a className={s.logo} {...to('/')} aria-label="TAPI"><Logo /></a>
        {data.mode === 'demo' && <a className={s.chip} data-sample="" href="#pokaz">{t.sampleShort}</a>}
        <nav className={s.links} aria-label={t.menu}>
          <a className={s.onlyWide} {...to('/pomoc')}>{t.nav.help}</a>
          {biz ? <a {...to('/')}>{t.nav.guests}</a> : <a {...to('/dla-lokali')}>{t.nav.venues}</a>}
          {appUrl && !biz && <a className={`${s.open} ${s.onlyWide}`} href={appUrl}>{t.nav.open}</a>}
        </nav>
      </header>
      <main id="tresc" tabIndex={-1} className={s.main}>{children}</main>
      <footer className={s.footer}>
        <div className={`${s.wrap} ${s.footerIn}`}>
          <nav className={s.links} aria-label={t.footer.label}>
            <a {...to('/pobierz')}>{t.nav.download}</a>
            <a {...to('/pomoc')}>{t.nav.help}</a>
            <a {...to('/dla-lokali')}>{t.nav.venues}</a>
            <a {...to('/kontakt')}>{t.footer.contact}</a>
            <a {...to('/regulamin')}>{t.footer.terms}</a>
            <a {...to('/prywatnosc')}>{t.footer.privacy}</a>
            <a {...to('/umowa-dla-lokali')}>{t.footer.biz}</a>
            <a {...to('/usun-konto')}>{t.footer.remove}</a>
          </nav>
          <nav className={`${s.links} ${s.languages}`} aria-label={t.language}>
            {LOCALES.map((other) => (
              <a key={other} href={localePath(other, path)} hrefLang={other} lang={other} aria-label={`${SHORT[other]}, ${LANGUAGE[other]}`} aria-current={other === locale ? 'true' : undefined}>
                {SHORT[other]}
              </a>
            ))}
          </nav>
          <p className={`${s.small} ${s.footnote}`}>
            {data.mode === 'demo' && <span id="pokaz">{t.sample} </span>}
            {t.footer.cookies}
          </p>
          <div className={s.sign} data-in="" aria-hidden="true"><Logo drawn /></div>
        </div>
      </footer>
      <Motion />
    </div>
  );
}
