import type { ReactNode } from 'react';
import { headers } from 'next/headers';
import type { Locale } from '@tapi/api/contract';
import { common } from '@/copy/common';
import { data } from '@/lib/data';
import { LOCALES, localePath } from '@/lib/i18n';
import s from '@/styles/site.module.css';

const LANGUAGE: Record<Locale, string> = { pl: 'Polski', en: 'English', it: 'Italiano' };
const SHORT: Record<Locale, string> = { pl: 'PL', en: 'EN', it: 'IT' };

export async function Site({ locale, children }: { locale: Locale; children: ReactNode }) {
  const t = common[locale];
  const path = (await headers()).get('x-tapi-path') ?? '/';
  const to = (target: string) => ({ href: localePath(locale, target), 'aria-current': path === target ? ('page' as const) : undefined });
  return (
    <>
      <a className={s.skip} href="#tresc">{t.skip}</a>
      <header className={`${s.wrap} ${s.header}`}>
        <a className={s.logo} {...to('/')}>TAPI</a>
        <nav className={s.links} aria-label={t.menu}>
          <a {...to('/dla-lokali')}>{t.nav.venues}</a>
          <a {...to('/pomoc')}>{t.nav.help}</a>
          <a {...to('/pobierz')}>{t.nav.download}</a>
        </nav>
        <nav className={`${s.links} ${s.languages}`} aria-label={t.language}>
          {LOCALES.map((other) => (
            <a key={other} href={localePath(other, path)} hrefLang={other} lang={other} aria-label={LANGUAGE[other]} aria-current={other === locale ? 'true' : undefined}>
              {SHORT[other]}
            </a>
          ))}
        </nav>
      </header>
      {data.mode === 'demo' && (
        <aside className={s.sample} data-sample="">
          <p className={s.wrap}>{t.sample}</p>
        </aside>
      )}
      <main id="tresc" tabIndex={-1} className={`${s.wrap} ${s.main}`}>{children}</main>
      <footer className={s.footer}>
        <div className={`${s.wrap} ${s.stack}`}>
          <nav className={s.links} aria-label={t.footer.label}>
            <a {...to('/regulamin')}>{t.footer.terms}</a>
            <a {...to('/prywatnosc')}>{t.footer.privacy}</a>
            <a {...to('/umowa-dla-lokali')}>{t.footer.biz}</a>
            <a {...to('/kontakt')}>{t.footer.contact}</a>
            <a {...to('/usun-konto')}>{t.footer.remove}</a>
          </nav>
          <p className={`${s.muted} ${s.small}`}>{t.footer.cookies}</p>
        </div>
      </footer>
    </>
  );
}
