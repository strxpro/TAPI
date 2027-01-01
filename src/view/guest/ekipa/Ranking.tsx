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
import { KIND } from './part';
import { Ranks } from './Ranks';
import { words } from './words';
import './ekipa.css';

export default function Ranking({ entryKey }: ScreenProps<'guest.ranking'>) {
  const t = useT(words);
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  useLight(entryKey, KIND.ranking);
  return (
    <div className="zn" {...barwa(KIND.ranking)}>
      <Screen scroll scrollRef={box} ground={useLook() === 'dark' ? 'glow' : 'full'}><Bar title={t('ranking')} /><Ranks /></Screen>
    </div>
  );
}
