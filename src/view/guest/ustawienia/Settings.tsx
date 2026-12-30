import type { CSSProperties, KeyboardEvent } from 'react';
import { useSession } from '../../api';
import type { Theme } from '../../feel/bridge';
import { useLocale, useT } from '../../i18n/core';
import { Block, feel, Line, Word, type PlaceTone, type Press } from '../../kit';
import { gate, router, sheets } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { pairOf } from '../../theme/tokens';
import { copy, LANGUAGE_NAMES } from './copy';
import { chooseLook, useChosenLook } from './look';
import { Room } from './parts';

const inks = ({ look, tone }: { look: 'light' | 'dark'; tone: PlaceTone }): CSSProperties => {
  const [field, letters] = pairOf(tone, look);
  return { '--f': field, '--i': letters } as CSSProperties;
};
/** Each block already wears the look it stands for, whatever the look of the app is. */
const LOOKS: readonly { id: Theme; word: 'light' | 'dark' | 'phone'; wears?: { look: 'light' | 'dark'; tone: PlaceTone } }[] = [
  { id: 'light', word: 'light', wears: { look: 'light', tone: 'lemon' } },
  { id: 'dark', word: 'dark', wears: { look: 'dark', tone: 'indigo' } },
  { id: 'system', word: 'phone' },
];

function Look() {
  const t = useT(copy);
  const chosen = useChosenLook();
  const choose = (next: Theme, press: Press) => {
    if (next === chosen) return;
    feel('zatrzask');
    chooseLook(next, press.point);
  };
  const keys = (event: KeyboardEvent<HTMLElement>) => {
    const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!by) return;
    event.preventDefault();
    const all = [...event.currentTarget.querySelectorAll<HTMLElement>('[role=radio]')];
    const next = all[(all.findIndex((one) => one === document.activeElement) + by + all.length) % all.length];
    next?.focus();
    next?.click();
  };
  return (
    <Line grow={1.9} role="radiogroup" aria-label={t('look')} onKeyDown={keys}>
      {LOOKS.map(({ id, word, wears }) => {
        const on = id === chosen;
        return (
          <Block key={id} role="radio" checked={on} label={t(word)} grow={on ? 1.9 : 1} tempo="choose" pad={0} tone="block" onPress={(press) => choose(id, press)}>
            <div data-tone="active" style={{ flex: 1, minWidth: 0, display: 'flex', padding: on ? '20px 22px' : '20px 12px', ...(wears && inks(wears)) }}>
              <Word align="middle" valign="middle" lines={1}>{t(word)}</Word>
            </div>
          </Block>
        );
      })}
    </Line>
  );
}

export default function Settings(_: ScreenProps<'guest.settings'>) {
  const t = useT(copy);
  const locale = useLocale();
  const session = useSession();
  return (
    <Room min={660} left={t('settings')} onClose={() => router.back()}>
      <Look />
      <Block grow={1.25} label={`${t('language')}: ${LANGUAGE_NAMES[locale]}`} tone="sky" onPress={() => sheets.open('language')}>
        <Word valign="middle">{LANGUAGE_NAMES[locale]}</Word>
      </Block>
      <Line grow={1.05}>
        <Block morph="set-feel" grow={0.8} onPress={(press) => router.push('guest.feel', {}, press)}><Word align="middle" valign="middle">{t('feel')}</Word></Block>
        <Block morph="set-notify" grow={1.3} onPress={(press) => router.push('guest.notifications', {}, press)}><Word align="middle" valign="middle" lines={1}>{t('notify')}</Word></Block>
      </Line>
      <Line grow={1.05}>
        <Block morph="set-privacy" grow={1.3} onPress={(press) => router.push('guest.privacy', {}, press)}><Word align="middle" valign="middle">{t('privacy')}</Word></Block>
        <Block morph="set-likes" grow={0.9} onPress={(press) => router.push('guest.interests', {}, press)}><Word align="middle" valign="middle">{t('likes')}</Word></Block>
      </Line>
      <Line grow={0.8}>
        <Block morph="set-help" onPress={(press) => router.push('guest.help', {}, press)}><Word align="middle" valign="middle">{t('help')}</Word></Block>
        {session?.me ? (
          <Block morph="set-account" onPress={(press) => router.push('guest.account', {}, press)}><Word align="middle" valign="middle">{t('account')}</Word></Block>
        ) : (
          <Block tone="active" onPress={() => void gate.ask('account')}><Word align="middle" valign="middle">{t('signIn')}</Word></Block>
        )}
      </Line>
    </Room>
  );
}
