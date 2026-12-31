import { useRef, useState, type CSSProperties } from 'react';
import { boot } from '../../feel/bridge';
import { useT } from '../../i18n/core';
import { feel, PageHead, Screen, SwitchRow, type FeelName } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { copy } from './copy';
import { Group } from './parts';
import { useTouch } from './Card';

/** From the lightest to the heaviest: the dot is as big as what it does to the hand. */
const STEPS = [
  { hue: 172, word: 'f1', text: 'f1Text', name: 'przeskok', big: 9 },
  { hue: 195, word: 'f2', text: 'f2Text', name: 'dotyk', big: 15 },
  { hue: 293, word: 'f3', text: 'f3Text', name: 'klocek', big: 22 },
  { hue: 78, word: 'f4', text: 'f4Text', name: 'stempel', big: 31 },
  { hue: 37, word: 'f5', text: 'f5Text', name: 'bum', big: 42 },
] as const satisfies readonly { hue: number; word: string; text: string; name: FeelName; big: number }[];

export default function Feel({ entryKey }: ScreenProps<'guest.feel'>) {
  const t = useT(copy);
  const { on, change } = useTouch();
  const [hit, setHit] = useState<Record<string, number>>({});
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const haptics = on.haptics && boot.can.haptics;
  const any = haptics || on.sounds;
  return (
    <Screen scroll scrollRef={box} onClose={() => router.back()}>
      <PageHead bar={false} title={t('feel')} sub={t('feelText')} />
      <Group>
        <SwitchRow value={haptics} disabled={!boot.can.haptics} onChange={(next) => change({ haptics: next })} {...(!boot.can.haptics && { sub: t('noHaptics') })}>{t('haptics')}</SwitchRow>
        <SwitchRow value={on.sounds} onChange={(sounds) => change({ sounds })}>{t('sounds')}</SwitchRow>
      </Group>
      <Group title={t('playground')} {...(!any && { note: <span role="status">{t('silent')}</span> })}>
        <div className="u-hits" data-quiet={!any || undefined}>
          {STEPS.map(({ word, text, name, big, hue }) => (
            <button key={word} type="button" className="u-hit" data-press="" {...barwa(hue)} aria-label={`${t(word)}. ${t(text)}`} style={{ '--big': big, '--far': (big + 30) / big } as CSSProperties} onClick={() => {
              feel(name);
              setHit((all) => ({ ...all, [word]: (all[word] ?? 0) + 1 }));
            }}>
              <span aria-hidden="true"><i />{hit[word] ? <i key={hit[word]} /> : null}</span>
              <span><b>{t(word)}</b><small>{t(text)}</small></span>
            </button>
          ))}
        </div>
      </Group>
    </Screen>
  );
}
