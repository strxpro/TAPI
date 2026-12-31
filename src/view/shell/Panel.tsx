/**
 * What the face in the corner is pulled out into: the points on top, four fields, one card. The cards come from the
 * profile (`cards`, see cards.ts); until they are there the panel holds its screen `guest.me` as it is.
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { useSession } from '../api';
import { LEVELS } from '../config/business';
import { feel } from '../feel/feel';
import { defineCopy, useFormat, useT } from '../i18n/core';
import { glossary } from '../i18n/glossary';
import { useLocale } from '../i18n/core';
import { Icon } from '../kit/icons';
import { Pasek } from '../kit/Pasek';
import { barwa } from '../theme';
import { gate, router, sheets } from './app';
import { Face, levelShare, usePoints } from './Corner';
import { CARDS, chooseCard, useCard, type Card } from './cards';
import { PANEL_TAB } from './router';
import { cardOf, screenOf } from './routes';
import type { SheetProps } from './sheets';

const copy = defineCopy({
  pl: {
    points: 'Punkty', saved: 'Zapisane', news: 'Nowości', settings: 'Ustawienia', cards: 'Karty panelu', unread: 'Nowości, są nieprzeczytane', edit: 'Zmień imię i zdjęcie', signIn: 'Zaloguj się',
    total: { one: '{count} punkt', few: '{count} punkty', many: '{count} punktów' },
    level: '{level}, do poziomu {next} brakuje {left}', top: '{level}, wyżej już nic nie ma', stranger: 'Twój panel', strangerText: 'Zaloguj się, a punkty zaczną się zbierać',
  },
  en: {
    points: 'Points', saved: 'Saved', news: 'News', settings: 'Settings', cards: 'Cards of the panel', unread: 'News, some of it unread', edit: 'Change your name and photo', signIn: 'Sign in',
    total: { one: '{count} point', other: '{count} points' },
    level: '{level}, {left} to go until {next}', top: '{level}, the very top', stranger: 'Your panel', strangerText: 'Sign in and your points start to add up',
  },
  it: {
    points: 'Punti', saved: 'Salvati', news: 'Novità', settings: 'Impostazioni', cards: 'Schede del pannello', unread: 'Novità, alcune da leggere', edit: 'Cambia nome e foto', signIn: 'Accedi',
    total: { one: '{count} punto', other: '{count} punti' },
    level: '{level}, al livello {next} mancano {left}', top: '{level}, più in alto non si va', stranger: 'Il tuo pannello', strangerText: 'Accedi e i punti inizieranno ad accumularsi',
  },
});
const MINT = 172;
const NEW = 37;

export default function Panel({ entryKey, active, close }: SheetProps<'me'>) {
  const words = glossary[useLocale()];
  const Whole = cardOf('points') ? null : screenOf(PANEL_TAB);
  const x = (
    <button type="button" className="pan-x" aria-label={words.buttons.close} onClick={() => { feel('dotyk'); close(); }}>
      <Icon name="close" size={20} weight={2.4} />
    </button>
  );
  if (Whole) return <div className="pan" data-screen={PANEL_TAB}><Whole params={{}} entryKey={entryKey} active={active} />{x}</div>;
  return <Cards active={active} close={() => close()}>{x}</Cards>;
}

function Cards({ active, close, children }: { active: boolean; close(): void; children: ReactNode }) {
  const t = useT(copy);
  const f = useFormat();
  const session = useSession();
  const points = usePoints(session);
  const card = useCard();
  const page = useRef<HTMLDivElement>(null);
  // „Profil” touched again: the first card, from its beginning.
  useEffect(() => router.onReselect((tab) => tab === PANEL_TAB && chooseCard(CARDS[0])), []);
  const me = session?.me;
  const level = points && LEVELS.find((one) => one.level === points.level.level);
  const next = points && LEVELS.find((one) => one.level === points.level.level + 1);
  const Content = cardOf(card);
  const choose = (to: Card) => {
    chooseCard(to);
    if (page.current) page.current.scrollTop = 0;
  };
  return (
    <div className="pan" data-world="guest">
      <header className="pan-top">
        <button type="button" className="pan-face" aria-label={me ? t('edit') : t('signIn')} onClick={() => { feel('dotyk'); if (me) sheets.open('profile'); else void gate.ask('account'); }}>
          <Face session={session} share={points ? levelShare(points.level) : 0} />
        </button>
        <div>
          <h2>{points ? t('total', { count: points.balance }) : me?.name || t('stranger')}</h2>
          {level && points ? <p>{next && points.level.toNext !== null ? t('level', { level: f.pick(level.name), next: f.pick(next.name), left: f.number(points.level.toNext) }) : t('top', { level: f.pick(level.name) })}</p> : me ? null : <p>{t('strangerText')}</p>}
        </div>
        {children}
      </header>
      <Pasek<Card>
        label={t('cards')} value={card} onChange={choose}
        options={CARDS.map((id) => ({
          id, name: t(id), hue: MINT,
          ...(id === 'news' && session?.unread ? { label: t('unread'), art: <i className="pan-new" {...barwa(NEW)} /> } : {}),
        }))}
      />
      <div ref={page} className="pan-page" key={card}>{session && Content ? <Content session={session} active={active} close={close} /> : null}</div>
    </div>
  );
}
