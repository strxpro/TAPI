/** All my time capsules on one shelf. */
import { useRef } from 'react';
import { useT } from '../../i18n/core';
import { Screen } from '../../kit';
import { useScroll } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { Shelf } from '../kapsula/Shelf';
import { Bar } from '../miasto/Bar';
import { useLook } from '../miasto/known';
import { KIND } from './part';
import { words } from './words';
import '../miasto/miasto.css';
import '../rozmowa/talk.css';
import './ekipa.css';

export default function Capsules({ entryKey }: ScreenProps<'guest.capsules'>) {
  const t = useT(words);
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  useLight(entryKey, KIND.capsule);
  return (
    <div className="zn" {...barwa(KIND.capsule)}>
      <Screen scroll scrollRef={box} ground={useLook() === 'dark' ? 'glow' : 'full'}><Bar title={t('capsules')} /><Shelf /></Screen>
    </div>
  );
}
