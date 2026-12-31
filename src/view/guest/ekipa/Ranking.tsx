import { useRef } from 'react';
import { useT } from '../../i18n/core';
import { Screen } from '../../kit';
import { useScroll } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { Bar } from '../miasto/Bar';
import { useLook } from '../miasto/known';
import '../miasto/miasto.css';
import { Ranks } from './Ranks';
import { words } from './words';
import './ekipa.css';

const HUE = 92;
export default function Ranking({ entryKey }: ScreenProps<'guest.ranking'>) {
  const t = useT(words);
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  useLight(entryKey, HUE);
  return (
    <div className="zn" {...barwa(HUE)}>
      <Screen scroll scrollRef={box} ground={useLook() === 'dark' ? 'glow' : 'full'}><Bar title={t('ranking')} /><Ranks /></Screen>
    </div>
  );
}
