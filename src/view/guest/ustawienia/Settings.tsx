/** „Ustawienia”: what may come to the phone, how the app looks and speaks, how it feels. A part of „Profil” and a screen of its own. */
import { useRef, useState } from 'react';
import { engineInfo } from '../../api';
import { boot, feel as bridge, type Theme } from '../../feel/bridge';
import { useLocale, useT } from '../../i18n/core';
import { Button, feel, Icon, PageHead, Screen, Segments, SwitchRow } from '../../kit';
import { walk } from '../../kit/Segments';
import { gate, pointOf, router, sheets, useScroll } from '../../shell/app';
import { ACCENT_NAMES, useAccent } from '../../shell/accent';
import { Logo } from '../../shell/Logo';
import type { ScreenProps } from '../../shell/routes';
import type { Point } from '../../shell/router';
import type { Accent } from '../../theme';
import { copy, LANGUAGE_NAMES } from './copy';
import { chooseLook, useChosenLook, wearAccentFrom } from './look';
import { NotifyRows } from './Notify';
import { Group, Row, useInk, useStanding } from './parts';

function Look() {
  const t = useT(copy);
  const chosen = useChosenLook();
  // The part that was touched is not known to the switch, and the new look opens from there.
  const at = useRef<Point>({ x: 0, y: 0 });
  return (
    <div className="u-box" onClickCapture={(event) => void (at.current = pointOf(event))}>
      <b>{t('look')}</b>
      <Segments<Theme> label={t('look')} value={chosen} onChange={(next) => chooseLook(next, at.current)}
        options={[{ id: 'light', name: t('light') }, { id: 'dark', name: t('dark') }, { id: 'system', name: t('phone') }]} />
    </div>
  );
}

function Swatch({ name, on }: { name: Accent; on: boolean }) {
  const t = useT(copy);
  return (
    <button type="button" className="u-ink" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} data-press="" onClick={(event) => {
      if (on) return;
      feel('zatrzask');
      wearAccentFrom(name, pointOf(event));
    }}>
      <span {...useInk(name)}>{on ? <Icon name="check" size={17} weight={2.8} className="k-pop" /> : null}</span>
      {t(name)}
    </button>
  );
}

function Inks() {
  const t = useT(copy);
  const now = useAccent();
  return (
    <div className="u-box">
      <b>{t('accent')}</b>
      <div className="u-inks" role="radiogroup" aria-label={t('accent')} onKeyDown={walk}>{ACCENT_NAMES.map((name) => <Swatch key={name} name={name} on={name === now} />)}</div>
    </div>
  );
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

export function SettingsPart({ active }: { active: boolean }) {
  const t = useT(copy);
  const locale = useLocale();
  const standing = useStanding();
  const touch = useTouch();
  const known = standing !== 'stranger' && standing !== 'unknown';
  return (
    <>
      {standing === 'ready' ? <NotifyRows active={active} title={t('notify')} /> : null}
      <Group title={t('settings')}>
        <Row value={LANGUAGE_NAMES[locale]} label={`${t('language')}: ${LANGUAGE_NAMES[locale]}`} onPress={() => sheets.open('language')}>{t('language')}</Row>
        <Look />
        <Inks />
      </Group>
      <Group title={t('feel')}>
        <SwitchRow value={touch.on.haptics && boot.can.haptics} disabled={!boot.can.haptics} onChange={(haptics) => touch.change({ haptics })} {...(!boot.can.haptics && { sub: t('noHaptics') })}>{t('haptics')}</SwitchRow>
        <SwitchRow value={touch.on.sounds} onChange={(sounds) => touch.change({ sounds })}>{t('sounds')}</SwitchRow>
        <Row onPress={(press) => router.push('guest.feel', {}, press)}>{t('playground')}</Row>
      </Group>
      <Group title={t('more')}>
        <Row sub={t('privacyText')} onPress={(press) => router.push('guest.privacy', {}, press)}>{t('privacy')}</Row>
        <Row onPress={(press) => router.push('guest.help', {}, press)}>{t('help')}</Row>
        <Row onPress={() => sheets.open('legal', { doc: 'terms' })}>{t('terms')}</Row>
      </Group>
      <div className="u-end">
        {known ? <End /> : standing === 'stranger' ? <Button onPress={() => void gate.ask('account')}>{t('signIn')}</Button> : null}
        <p className="u-sign k-note"><Logo width={38} /><span>{t('version', { version: boot.appVersion })}{engineInfo().mode === 'demo' ? `, ${t('demo')}` : ''}</span></p>
      </div>
    </>
  );
}

/** Out of the account: today, or for good. Both ask once more in a sheet. */
export function End() {
  const t = useT(copy);
  const ink = useInk('glina');
  return (
    <>
      <button type="button" className="u-plain" data-press="" onClick={() => { feel('dotyk'); sheets.open('sign-out'); }}>{t('signOut')}</button>
      <button type="button" className="u-plain" {...ink} data-press="" onClick={() => { feel('dotyk'); sheets.open('erase'); }}>{t('deleteAccount')}</button>
    </>
  );
}

export default function Settings({ entryKey, active }: ScreenProps<'guest.settings'>) {
  const t = useT(copy);
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  return (
    <Screen scroll scrollRef={box} onClose={() => router.back()}>
      <PageHead bar={false} title={t('settings')} />
      <SettingsPart active={active} />
    </Screen>
  );
}
