/** The switches used every day, under the thumb: night, language, town, the bell, the firm, and the way to all the rest. */
import { useEffect, useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from 'react';
import { useTown } from '../../api';
import type { Locale, Session } from '../../api/contract';
import { open as phone } from '../../feel/bridge';
import { setLocale, useFormat, useLocale, useT } from '../../i18n/core';
import { feel, Icon, pressOf, say } from '../../kit';
import { walk } from '../../kit/Pasek';
import { gate, pointOf, router, sheets, worlds } from '../../shell/app';
import { chooseCard } from '../../shell/cards';
import { look, onTheme } from '../../theme';
import { usePush } from '../powiadomienia/push';
import { LANGUAGE_NAMES } from '../ustawienia/copy';
import { useKeepLocale } from '../ustawienia/locale';
import { chooseLook } from '../ustawienia/look';
import { copy } from './copy';
import { enterWorld } from './enter';

const LOCALES: readonly Locale[] = ['pl', 'en', 'it'];
const IDLE_MS = 6_000;

function Pstryk({ name, label, on, role, expanded, onPress, children, room }: { name: string; label: string; on?: boolean; role?: 'switch'; expanded?: boolean; room?: string; onPress(event: MouseEvent<HTMLButtonElement>): void; children: ReactNode }) {
  return (
    <button type="button" className="ty-switch" data-press="" aria-label={label} data-on={on || undefined} {...(role && { role, 'aria-checked': on ?? false })} {...(expanded !== undefined && { 'aria-expanded': expanded })} onClick={onPress}>
      <span {...(room && { 'data-room': room })}>{children}</span><small>{name}</small>
    </button>
  );
}

export function Pstryczki({ session, active, own }: { session: Session; active: boolean; own: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const { town } = useTown();
  const [speaks, setSpeaks] = useState(false);
  const night = useSyncExternalStore(onTheme, look) === 'dark';
  const push = usePush(active, own);
  const rings = own && (push.state === 'ready' || push.state === 'no_push');
  const swings = useRef(0);
  useKeepLocale();
  // The languages stand over the switches: a touch beside them, or nothing for a while, and the switches are back.
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!speaks) return;
    const over = () => setSpeaks(false);
    let timer = setTimeout(over, IDLE_MS);
    const touch = (event: PointerEvent) => {
      clearTimeout(timer);
      if (event.target instanceof Node && row.current?.contains(event.target)) timer = setTimeout(over, IDLE_MS);
      else over();
    };
    const keys = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.stopPropagation(); over(); } };
    document.addEventListener('pointerdown', touch, true);
    window.addEventListener('keydown', keys, true);
    return () => { clearTimeout(timer); document.removeEventListener('pointerdown', touch, true); window.removeEventListener('keydown', keys, true); };
  }, [speaks]);

  const bell = async (event: MouseEvent<HTMLButtonElement>) => {
    const press = pressOf(event, event.currentTarget);
    if (!own) return void gate.ask('account');
    if (push.state === 'ask' || push.state === 'unsent') {
      const answer = await push.ask();
      if (answer === 'unknown') return;
      swings.current += 1;
      feel(answer === 'ready' ? 'zgoda' : 'odmowa');
      return say(t(answer === 'ready' ? 'bellOn' : answer === 'blocked' ? 'bellBlocked' : 'bellOff'));
    }
    feel('dotyk');
    if (push.state === 'blocked') return void phone.settings();
    router.push('guest.notifications', {}, press);
  };
  const firm = async (event: MouseEvent<HTMLButtonElement>) => {
    feel('dotyk');
    const press = pressOf(event, event.currentTarget);
    if (!session.hasVenues) return void enterWorld('biz', press);
    if ((await worlds.open({ name: 'biz.today', params: {} }, { origin: press.point })) !== 'refused') return;
    feel('odmowa');
    say(t('closed'));
  };
  const pick = (id: Locale) => {
    feel(id === locale ? 'dotyk' : 'zatrzask');
    setLocale(id);
    setSpeaks(false);
  };

  return (
    <div className="ty-switches" data-speaks={speaks || undefined}>
      <div className="ty-usual" inert={speaks}>
        <Pstryk role="switch" name={t('sNight')} label={t('sNight')} on={night} onPress={(event) => { feel('zatrzask'); chooseLook(night ? 'light' : 'dark', pointOf(event)); }}>
          <i className="ty-sun" aria-hidden="true"><i /><i /></i>
        </Pstryk>
        <Pstryk name={t('sLanguage')} label={`${t('sLanguage')}: ${LANGUAGE_NAMES[locale]}`} expanded={speaks} onPress={() => { feel('rozped'); setSpeaks(true); }}>
          <b key={locale} className="k-pop">{locale.toUpperCase()}</b>
        </Pstryk>
        <Pstryk name={f.pick(town.name)} label={`${t('sTown')}: ${f.pick(town.name)}`} onPress={() => { feel('dotyk'); void sheets.open('town', {}); }}>
          <Icon key={town.id} name="pin" size={24} weight={2.3} className="ty-hop" />
        </Pstryk>
        <Pstryk name={t('sBell')} label={`${t('sBell')}: ${t(rings ? 'on' : 'off')}`} on={rings} onPress={(event) => void bell(event)}>
          <Icon key={`${rings} ${swings.current}`} name="bell" size={24} weight={2.3} {...(rings && { className: 'ty-ring' })} />
        </Pstryk>
        {session.hasVenues || session.flags.biz_signup ? (
          <Pstryk name={t('sFirm')} label={session.hasVenues ? t('myVenue') : t('haveVenue')} onPress={(event) => void firm(event)}><Icon name="shop" size={24} weight={2.3} /></Pstryk>
        ) : null}
        <Pstryk room="settings" name={t('sMore')} label={`${t('sMore')}: ${t('rSettings')}`} onPress={() => { feel('klocek'); chooseCard('settings'); }}><Icon name="gear" size={24} weight={2.3} /></Pstryk>
      </div>
      <div ref={row} className="ty-speaks" inert={!speaks} role="radiogroup" aria-label={t('sLanguage')} onKeyDown={walk}>
        {LOCALES.map((id) => (
          <button key={id} type="button" role="radio" aria-checked={id === locale} tabIndex={id === locale ? 0 : -1} data-press="" lang={id} onClick={() => pick(id)}>{LANGUAGE_NAMES[id]}</button>
        ))}
      </div>
    </div>
  );
}
