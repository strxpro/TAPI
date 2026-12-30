/**
 * The face in the top right corner with the ring of points around it, and the quick panel that grows out of it.
 * It stands in the header, in the room every tab keeps free (`--avatar-room`), gets smaller with the header and
 * leaves together with the bottom bar when a screen has a way out of its own.
 */
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { useQuery } from '../api';
import { useMedia } from '../api/hooks';
import type { LevelProgress, Session } from '../api/contract';
import { LEVELS } from '../config/business';
import { onBack } from '../feel/bridge';
import { feel } from '../feel/feel';
import { chooseLook } from '../guest/ustawienia/look';
import { defineCopy, useFormat, useLocale, useT } from '../i18n/core';
import { glossary } from '../i18n/glossary';
import { Icon, type IconName } from '../kit/icons';
import { calm } from '../motion/spring';
import { look, onTheme } from '../theme';
import { gate, pointOf, router, sheets, useAccess, worlds } from './app';
import type { World } from './routes';
import type { Point } from './router';
import './avatar.css';

const copy = defineCopy({
  pl: {
    open: 'Twoje konto i skróty', unread: 'Masz nowe powiadomienia', guest: 'Gość', signIn: 'Zaloguj się, aby zapisywać miejsca',
    points: 'Twoje punkty', ready: { one: '{count} gotowa', few: '{count} gotowe', many: '{count} gotowych' }, toNext: 'Do poziomu {level}: {points}', top: 'Najwyższy poziom',
    saved: 'Zapisane', savedText: 'Miejsca i wydarzenia', notify: 'Powiadomienia', notifyText: 'Co nowego u Ciebie', notifyNew: { one: '{count} nowe', few: '{count} nowe', many: '{count} nowych' },
    account: 'Konto', accountText: 'Dane i logowanie', accountOut: 'Zaloguj się e-mailem', rewards: 'Nagrody', rewardsText: 'Punkty i poziom',
    settings: 'Ustawienia', settingsText: 'Język, motyw, alerty', venueSettings: 'Ustawienia lokalu',
    city: 'Miasto', cityText: 'Wróć do przeglądania', biz: 'Panel firmy', bizText: 'Twój lokal', admin: 'Panel TAPI', adminText: 'Zgłoszenia i lokale',
    dark: 'Ciemny', light: 'Jasny', language: 'Język', close: 'Zamknij',
  },
  en: {
    open: 'Your account and shortcuts', unread: 'You have new notifications', guest: 'Guest', signIn: 'Sign in to save places',
    points: 'Your points', ready: { one: '{count} ready', other: '{count} ready' }, toNext: 'To level {level}: {points}', top: 'The highest level',
    saved: 'Saved', savedText: 'Places and events', notify: 'Notifications', notifyText: 'What is new for you', notifyNew: { one: '{count} new', other: '{count} new' },
    account: 'Account', accountText: 'Details and sign-in', accountOut: 'Sign in with e-mail', rewards: 'Rewards', rewardsText: 'Points and level',
    settings: 'Settings', settingsText: 'Language, theme, alerts', venueSettings: 'Venue settings',
    city: 'The city', cityText: 'Back to browsing', biz: 'Business panel', bizText: 'Your venue', admin: 'TAPI desk', adminText: 'Requests and venues',
    dark: 'Dark', light: 'Light', language: 'Language', close: 'Close',
  },
  it: {
    open: 'Il tuo account e le scorciatoie', unread: 'Hai nuove notifiche', guest: 'Ospite', signIn: 'Accedi per salvare i locali',
    points: 'I tuoi punti', ready: { one: '{count} pronto', other: '{count} pronti' }, toNext: 'Al livello {level}: {points}', top: 'Il livello più alto',
    saved: 'Salvati', savedText: 'Locali ed eventi', notify: 'Notifiche', notifyText: 'Le tue novità', notifyNew: { one: '{count} nuova', other: '{count} nuove' },
    account: 'Account', accountText: 'Dati e accesso', accountOut: 'Accedi con e-mail', rewards: 'Premi', rewardsText: 'Punti e livello',
    settings: 'Impostazioni', settingsText: 'Lingua, tema, avvisi', venueSettings: 'Impostazioni del locale',
    city: 'La città', cityText: 'Torna a esplorare', biz: 'Pannello del locale', bizText: 'Il tuo locale', admin: 'Pannello TAPI', adminText: 'Richieste e locali',
    dark: 'Scuro', light: 'Chiaro', language: 'Lingua', close: 'Chiudi',
  },
});

/** How far between two levels, 0 to 1. */
export function levelShare({ level, earned, toNext }: LevelProgress): number {
  if (toNext === null) return 1;
  const from = LEVELS.find((one) => one.level === level)?.from ?? 0;
  const done = Math.max(0, earned - from);
  return done + toNext > 0 ? done / (done + toNext) : 0;
}

const RING = 2 * Math.PI * 23;

function Face({ session, big = false }: { session: Session | undefined; big?: boolean }) {
  const t = useT(copy);
  const me = session?.me;
  const { url, error } = useMedia(me?.avatar ?? null);
  const letter = (me?.name || me?.email || t('guest')).trim().charAt(0).toUpperCase();
  return <span className={big ? 'ava-face ava-face-big' : 'ava-face'}>{url && !error ? <img src={url} alt="" draggable={false} /> : letter}</span>;
}

interface Props {
  session: Session | undefined;
  world: World;
  frameRef: (element: HTMLElement | null) => void;
  /** Hidden: the panel has nothing to stand on. */
  stands: boolean;
  /** The screen asked for its corner back (`useNoAvatar`) while the bar stays. Everything else is the stage's work. */
  away: boolean;
}

export const Avatar = memo(function Avatar({ session, world, frameRef, stands, away }: Props) {
  const t = useT(copy);
  const me = session?.me;
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const points = useQuery('points.get', {}, { enabled: Boolean(me?.termsAccepted) && world === 'guest' }).data;
  const share = points ? levelShare(points.level) : 0;
  const unread = session?.unread ?? 0;
  const close = useCallback(() => setOpen(false), []);
  useEffect(() => {
    if (!stands) setOpen(false);
  }, [stands]);
  return (
    <>
      <div ref={frameRef} className="ava" data-open={open || undefined} data-off={away || undefined}>
        <button ref={button} type="button" className="ava-hand" aria-haspopup="dialog" aria-expanded={open} aria-label={unread ? `${t('open')}. ${t('unread')}` : t('open')}
          onClick={() => {
            feel('dotyk');
            setOpen(true);
          }}
        >
          <Face session={session} />
          <svg className="ava-ring" width="56" height="56" viewBox="0 0 56 56" fill="none" aria-hidden="true">
            <circle cx="28" cy="28" r="23" />
            {share > 0 && <circle className="ava-ring-on" cx="28" cy="28" r="23" strokeDasharray={`${share * RING} ${RING}`} transform="rotate(-90 28 28)" />}
          </svg>
          {unread > 0 && <i className="ava-dot" />}
        </button>
      </div>
      {open && <Quick session={session} world={world} onClose={close} back={button} points={points ? { value: points.balance, level: points.level } : null} />}
    </>
  );
});

interface QuickProps {
  session: Session | undefined;
  world: World;
  points: { value: number; level: LevelProgress } | null;
  onClose: () => void;
  back: { current: HTMLButtonElement | null };
}

function Quick({ session, world, points, onClose, back }: QuickProps) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const words = glossary[locale];
  const me = session?.me;
  const panel = useRef<HTMLDivElement>(null);
  const [leaving, setLeaving] = useState(false);
  const [dark, setDark] = useState(look() === 'dark');
  useEffect(() => onTheme(() => setDark(look() === 'dark')), []);
  const ready = useQuery('coupons.list', { claimable: true }, { enabled: points !== null }).data;
  const biz = useAccess('biz') === 'open';
  const admin = useAccess('admin') === 'open';

  const leave = useCallback(() => {
    setLeaving(true);
    setTimeout(onClose, calm() ? 0 : 170);
  }, [onClose]);
  useEffect(() => onBack(leave), [leave]);
  useLayoutEffect(() => {
    panel.current?.focus({ preventScroll: true });
    const button = back.current;
    return () => {
      if (document.activeElement === document.body || panel.current?.contains(document.activeElement)) button?.focus({ preventScroll: true });
    };
  }, [back]);

  /** The panel goes first, so what opens is never seen through it. */
  const go = (then: (point: Point) => void) => (event: MouseEvent) => {
    const point = pointOf(event);
    feel('dotyk');
    setLeaving(true);
    onClose();
    then(point);
  };
  const row = (icon: IconName, name: string, text: string, then: (point: Point) => void, end?: ReactNode) => (
    <button type="button" className="quick-row" onClick={go(then)}>
      <span className="quick-icon"><Icon name={icon} size={16} /></span>
      <span className="quick-words"><b>{name}</b><small>{text}</small></span>
      {end}
      <Icon name="next" size={14} weight={2.2} className="quick-next" />
    </button>
  );
  const unread = session?.unread ?? 0;
  const notify = me && row('bell', t('notify'), unread ? t('notifyNew', { count: unread }) : t('notifyText'), () => void sheets.open('notifications'), unread > 0 && <i className="quick-dot" />);
  const door = (to: World, icon: IconName, name: string, text: string) => row(icon, name, text, (origin) => void worlds.enter(to, { origin }));
  const next = points && LEVELS.find(({ level }) => level === points.level.level + 1);
  const count = ready?.items.length ?? 0;

  return (
    <div className="quick-room" data-leaving={leaving || undefined}>
      <div className="quick-scrim" onClick={leave} aria-hidden="true" />
      <div ref={panel} className="quick" role="dialog" aria-modal="true" aria-label={t('open')} tabIndex={-1} onKeyDown={(event) => event.key === 'Escape' && leave()}>
        <button type="button" className="quick-who" onClick={go(() => (me ? router.push('guest.account') : void gate.ask('account')))} disabled={world !== 'guest'}>
          <Face session={session} big />
          <span className="quick-words"><b>{me ? me.name || me.email : t('guest')}</b><small>{me ? me.email : t('signIn')}</small></span>
        </button>
        {points && (
          <button type="button" className="quick-points" onClick={go(() => router.push('guest.points'))}>
            <span className="quick-line"><span className="quick-kicker">{t('points')}</span>{count > 0 && <em>{t('ready', { count })}</em>}</span>
            <span className="quick-value"><b>{f.number(points.value)}</b> {words.terms.pointsShort}</span>
            <span className="quick-bar"><i style={{ transform: `scaleX(${levelShare(points.level)})` }} /></span>
            <small>{next && points.level.toNext !== null ? t('toNext', { level: next.level, points: f.points(points.level.toNext) }) : t('top')}</small>
          </button>
        )}
        {world === 'guest' && row('bookmark', t('saved'), t('savedText'), () => (me ? router.push('guest.saved') : void gate.run('save', () => router.push('guest.saved'))))}
        {notify}
        {world === 'guest' && (
          <>
            {row('user', t('account'), me ? t('accountText') : t('accountOut'), () => (me ? router.push('guest.account') : void gate.ask('account')))}
            {row('star', t('rewards'), t('rewardsText'), () => router.push('guest.points'))}
            {row('gear', t('settings'), t('settingsText'), () => router.push('guest.settings'))}
          </>
        )}
        {world === 'biz' && row('gear', t('settings'), t('venueSettings'), () => router.push('biz.settings'))}
        {world !== 'guest' && door('guest', 'pin', t('city'), t('cityText'))}
        {biz && world !== 'biz' && door('biz', 'shop', t('biz'), t('bizText'))}
        {admin && world !== 'admin' && door('admin', 'eye', t('admin'), t('adminText'))}
        <div className="quick-end">
          <button type="button" onClick={(event) => {
            feel('zatrzask');
            chooseLook(dark ? 'light' : 'dark', pointOf(event));
          }}
          >
            <Icon name={dark ? 'sun' : 'moon'} size={15} />{t(dark ? 'light' : 'dark')}
          </button>
          <button type="button" aria-label={`${t('language')}: ${locale.toUpperCase()}`} onClick={go(() => void sheets.open('language'))}>
            <Icon name="globe" size={15} />{locale.toUpperCase()}
          </button>
        </div>
      </div>
    </div>
  );
}
