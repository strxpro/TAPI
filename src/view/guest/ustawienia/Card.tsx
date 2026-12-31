/** „Ustawienia”: how the app looks and speaks, what may come to the phone, who sees what, and the way out. */
import { useEffect, useRef, useState } from 'react';
import { engineInfo, useTown } from '../../api';
import type { Locale } from '../../api/contract';
import { boot, feel as bridge, location, open as phone, type Theme } from '../../feel/bridge';
import { pickLocale, setLocale, useFormat, useLocale, useT } from '../../i18n/core';
import { Button, feel, Icon, Pasek, Person, pinPath, say, SwitchRow } from '../../kit';
import { walk } from '../../kit/Pasek';
import { gate, pointOf, router, sheets, useAccess } from '../../shell/app';
import { ACCENT_NAMES, useAccent } from '../../shell/accent';
import type { CardProps } from '../../shell/cards';
import { Logo } from '../../shell/Logo';
import type { Point } from '../../shell/router';
import { showSteps, showWelcome } from '../../shell/Welcome';
import { ACCENT_HUE, barwa } from '../../theme';
import { Going, Outside } from '../ja/parts';
import { copy, LANGUAGE_NAMES } from './copy';
import { Firm } from './Firm';
import { chooseLetters, LETTERS, useLetters, type Letters } from './letters';
import { useKeepLocale } from './locale';
import { chooseLook, useChosenLook, wearAccentFrom } from './look';
import { NotifyRows } from './Notify';
import { DANGER, Group, Row, useStanding } from './parts';

const SWATCH = { clipPath: `path('${pinPath(52)}')` };
const SIZES = [['normal', 'lettersNormal'], ['big', 'lettersBig'], ['huge', 'lettersHuge']] as const satisfies readonly (readonly [Letters, string])[];

export default function Settings({ session, active, close }: CardProps) {
  const t = useT(copy);
  const { me } = session;
  const standing = useStanding();
  const touch = useTouch();
  const manyWorlds = [useAccess('biz'), useAccess('admin')].some((access) => access === 'open') || engineInfo().mode === 'demo';
  const ready = standing === 'ready';
  return (
    <div className="me-card">
      {me?.deletion ? <Going deletion={me.deletion} /> : null}
      {ready && me ? (
        <Row start={<Person name={me.name} id={me.id} avatar={me.avatar} size={52} silent />} sub={me.handle ? `@${me.handle}, ${me.email}` : me.email} label={`${t('yours')}: ${me.name}`} onPress={() => sheets.open('profile')}>{me.name}</Row>
      ) : me ? <Outside session={session} /> : <Button arrow onPress={() => void gate.ask('account')}>{t('signIn')}</Button>}
      {session.hasVenues ? <Firm /> : null}
      <Looks />
      <Speaks />
      {ready ? <NotifyRows active={active} title={t('notify')} /> : null}
      <Group title={t('privacy')}>
        <Row icon="eye" hue={293} sub={t('privacyText')} onPress={(press) => router.push('guest.privacy', {}, press)}>{t('whoSees')}</Row>
        <Here active={active} />
        {me ? <Row icon="lock" hue={195} sub={t('accountRowText')} onPress={(press) => router.push('guest.account', {}, press)}>{t('accountRow')}</Row> : null}
      </Group>
      <Group title={t('feel')}>
        <SwitchRow value={touch.on.haptics && boot.can.haptics} disabled={!boot.can.haptics} onChange={(haptics) => touch.change({ haptics })} {...(!boot.can.haptics && { sub: t('noHaptics') })}>{t('haptics')}</SwitchRow>
        <SwitchRow value={touch.on.sounds} onChange={(sounds) => touch.change({ sounds })}>{t('sounds')}</SwitchRow>
        <Row icon="spark" hue={318} onPress={(press) => router.push('guest.feel', {}, press)}>{t('playground')}</Row>
      </Group>
      <Group title={t('help')}>
        <Row icon="info" hue={172} sub={t('helpText')} onPress={(press) => router.push('guest.help', {}, press)}>{t('help')}</Row>
        <Row icon="spark" hue={37} sub={t('helloText')} onPress={() => { close(); showWelcome(); }}>{t('hello')}</Row>
        <Row icon="pin" hue={92} sub={t('firstStepsText')} onPress={() => { close(); showSteps(); }}>{t('firstSteps')}</Row>
        {ready ? <Row icon="people" hue={293} sub={t('inviteText')} onPress={() => sheets.open('crew-invite', { kind: 'friend' })}>{t('invite')}</Row> : null}
        {manyWorlds ? <Row icon="swap" hue={78} sub={t('worldsText')} onPress={() => sheets.open('worlds')}>{t('worlds')}</Row> : null}
        <Row icon="doc" hue={250} onPress={() => sheets.open('legal', { doc: 'terms' })}>{t('terms')}</Row>
        <Row icon="doc" hue={250} onPress={() => sheets.open('legal', { doc: 'privacy' })}>{t('policy')}</Row>
      </Group>
      <div className="u-end">
        {me ? <End /> : null}
        <Version />
      </div>
    </div>
  );
}

function Looks() {
  const t = useT(copy);
  const chosen = useChosenLook();
  const letters = useLetters();
  const accent = useAccent();
  // The field that was touched is not known to the strip, and the new look opens from there.
  const at = useRef<Point>({ x: 0, y: 0 });
  return (
    <Group title={t('looks')}>
      <div className="u-box" onClickCapture={(event) => void (at.current = pointOf(event))}>
        <Pasek<Theme> label={t('look')} value={chosen} onChange={(next) => chooseLook(next, at.current)} height={54}
          options={[{ id: 'light', name: t('light'), icon: 'sun', hue: 78 }, { id: 'dark', name: t('dark'), icon: 'moon' }, { id: 'system', name: t('phone'), icon: 'phone', hue: 172 }]} />
      </div>
      <div className="u-box">
        <b>{t('letters')}</b>
        <div className="u-sizes" role="radiogroup" aria-label={t('letters')} onKeyDown={walk} {...barwa(78)}>
          {SIZES.map(([size, name]) => (
            <button key={size} type="button" role="radio" aria-checked={size === letters} aria-label={t(name)} tabIndex={size === letters ? 0 : -1} data-press="" style={{ fontSize: `${(22 * LETTERS[size]) / 100}px` }}
              onClick={() => { feel('wybor'); chooseLetters(size); }}>Aa</button>
          ))}
        </div>
      </div>
      <div className="u-box">
        <b>{t('accent')}</b>
        <div className="u-inks" role="radiogroup" aria-label={t('accent')} onKeyDown={walk}>
          {ACCENT_NAMES.map((name) => (
            <button key={name} type="button" className="u-ink" role="radio" aria-checked={name === accent} tabIndex={name === accent ? 0 : -1} data-press="" {...barwa(ACCENT_HUE[name])}
              onClick={(event) => { if (name === accent) return; feel('zatrzask'); wearAccentFrom(name, pointOf(event)); }}>
              <span style={SWATCH}>{name === accent ? <Icon name="check" size={22} weight={3} className="k-pop" /> : null}</span>{t(name)}
            </button>
          ))}
        </div>
      </div>
    </Group>
  );
}

function Speaks() {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const { town } = useTown();
  useKeepLocale();
  const phoneSpeaks = pickLocale({ navigator: navigator.languages });
  const same = phoneSpeaks === locale;
  return (
    <Group title={t('language')}>
      <Pasek<Locale> label={t('language')} value={locale} height={54} onChange={(next) => setLocale(next)}
        options={(['pl', 'en', 'it'] as const).map((id) => ({ id, name: LANGUAGE_NAMES[id], hue: 172 }))} />
      <p className="u-note">{t(same ? 'byPhone' : 'byHand')}</p>
      {same ? null : <Row icon="phone" onPress={() => { feel('zatrzask'); setLocale(phoneSpeaks); }}>{t('likePhone', { language: LANGUAGE_NAMES[phoneSpeaks] })}</Row>}
      <Row icon="globe" hue={250} onPress={() => sheets.open('language')}>{t('missing')}</Row>
      <Row icon="pin" hue={37} value={f.pick(town.name)} label={`${t('town')}: ${f.pick(town.name)}`} onPress={() => void sheets.open('town', {})}>{t('town')}</Row>
    </Group>
  );
}

/** Whether the phone gives its place. Asked again each time the card comes back, because it changes outside the app. */
export function Here({ active }: { active: boolean }) {
  const t = useT(copy);
  const [state, setState] = useState<Awaited<ReturnType<typeof location.permission>> | null>(null);
  useEffect(() => {
    if (!active) return;
    let here = true;
    const look = () => void (document.visibilityState === 'visible' && location.permission().then((now) => here && setState(now), () => here && setState(null)));
    look();
    document.addEventListener('visibilitychange', look);
    return () => { here = false; document.removeEventListener('visibilitychange', look); };
  }, [active]);
  const ask = async () => {
    if (state === 'granted' || state === 'blocked' || state === 'denied') return void phone.settings().catch(() => say(t('hereNone')));
    const answer = await location.get().catch(() => null);
    if (answer?.status === 'ok') { feel('zgoda'); say(t('hereNow')); }
    setState(await location.permission().catch(() => null));
  };
  return <Row icon="near" hue={78} sub={t(state === 'granted' ? 'hereOn' : state === 'undetermined' || state === null ? 'hereAsk' : 'hereOff')} onPress={() => void ask()}>{t('here')}</Row>;
}

/** Vibrations and sound. The answer of the phone is the truth. */
export function useTouch() {
  const [on, setOn] = useState(bridge.settings);
  const change = (part: { haptics: boolean } | { sounds: boolean }) => {
    setOn((before) => ({ ...before, ...part }));
    // Turned on, it shows at once what it does.
    void bridge.set(part).then(() => {
      setOn(bridge.settings());
      if (Object.values(part)[0]) feel('klocek');
    });
  };
  return { on, change };
}

/** Out of the account: today, or for good. Both ask once more in a sheet. */
export function End() {
  const t = useT(copy);
  return (
    <>
      <button type="button" className="u-plain" data-press="" onClick={() => { feel('dotyk'); sheets.open('sign-out'); }}>{t('signOut')}</button>
      <button type="button" className="u-plain" {...barwa(DANGER)} data-press="" onClick={() => { feel('dotyk'); sheets.open('erase'); }}>{t('deleteAccount')}</button>
    </>
  );
}

export function Version() {
  const t = useT(copy);
  const f = useFormat();
  const { town } = useTown();
  return <p className="u-sign k-note"><Logo width={38} /><span>{t('version', { version: boot.appVersion })}, {f.pick(town.name)}{engineInfo().mode === 'demo' ? `, ${t('demo')}` : ''}</span></p>;
}
