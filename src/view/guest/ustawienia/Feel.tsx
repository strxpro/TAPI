import { useRef, useState } from 'react';
import { boot, feel as bridge } from '../../feel/bridge';
import { useT } from '../../i18n/core';
import { Block, feel, Line, Text, Word, type BlockHandle, type FeelName, type PlaceTone } from '../../kit';
import { router } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import { Flip, Room } from './parts';

/** From the lightest to the heaviest: the block is as big as what it does to the hand. */
const STEPS = [
  { word: 'f1', name: 'przeskok', grow: 0.62, hit: 15, tone: 'sky' },
  { word: 'f2', name: 'dotyk', grow: 0.8, hit: 35, tone: 'lime' },
  { word: 'f3', name: 'klocek', grow: 1.05, hit: 70, tone: 'lemon' },
  { word: 'f4', name: 'stempel', grow: 1.45, hit: 120, tone: 'amber' },
  { word: 'f5', name: 'bum', grow: 2.1, hit: 200, tone: 'pink' },
] as const satisfies readonly { word: string; name: FeelName; grow: number; hit: number; tone: PlaceTone }[];

export default function Feel(_: ScreenProps<'guest.feel'>) {
  const t = useT(copy);
  const [on, setOn] = useState(bridge.settings);
  const blocks = useRef<(BlockHandle | null)[]>([]);
  const any = on.haptics || on.sounds;

  const change = (part: { haptics: boolean } | { sounds: boolean }) => {
    setOn((before) => ({ ...before, ...part }));
    // The answer of the phone is the truth. Turned on, it shows at once what it does.
    void bridge.set(part).then(() => {
      setOn(bridge.settings());
      if (Object.values(part)[0]) feel('klocek');
    });
  };
  const strike = (at: number) => {
    const step = STEPS[at];
    if (!step) return;
    feel(step.name);
    // The hit goes through the pile: the neighbours bend less and less.
    blocks.current.forEach((block, i) => {
      const force = (any ? step.hit : 8) / (1 + Math.abs(i - at) * 1.4);
      block?.hit(i <= at ? force : -force, force / 2, i >= at ? force : -force, force / 2);
    });
  };
  return (
    <Room min={690} left={t('feel')} onClose={() => router.back()}>
      {STEPS.map(({ word, tone, grow }, i) => (
        <Block key={word} ref={(block) => void (blocks.current[i] = block)} tone={any ? tone : 'block'} grow={grow} pad="10px 20px" onPress={() => strike(i)}>
          <Word valign="middle">{t(word)}</Word>
        </Block>
      ))}
      {(!boot.can.haptics || !any) && (
        <Text kind="small" style={{ flex: 'none', padding: '4px 16px' }}>{any ? t('noHaptics') : t('silent')}</Text>
      )}
      <Line grow={1.15}>
        <Flip name={t('haptics')} value={on.haptics && boot.can.haptics} disabled={!boot.can.haptics} onChange={(haptics) => change({ haptics })} />
        <Flip name={t('sounds')} value={on.sounds} onChange={(sounds) => change({ sounds })} />
      </Line>
    </Room>
  );
}
