/**
 * Another world, calmly: a sheet of the same paper covers the old one, the sign of the new one stands on it for a
 * moment, and the new world is already behind. It is built while it is covered, so its first render costs no frame
 * that anybody can see.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { feel } from '../feel/feel';
import { useLocale } from '../i18n/core';
import { glossary } from '../i18n/glossary';
import { Icon, type IconName } from '../kit/icons';
import { calm } from '../motion/spring';
import { look } from '../theme';
import type { World } from './routes';
import type { Point } from './router';

export interface FloodOrder {
  id: number;
  world: World;
  /** The touched point: the sign comes from there. `null`: nobody touched anything. */
  origin: Point | null;
}
interface Props {
  order: FloodOrder | null;
  /** Nothing of the old world is visible any more. */
  onCovered: (id: number) => void;
}

const SIGNS: Readonly<Record<World, IconName>> = { guest: 'pin', biz: 'shop', admin: 'eye' };
const COVERS_MS = 200;
/** Long enough to read one or two words. */
const STANDS_MS = 420;
const LEAVES_MS = 260;

export function Flood({ order, onCovered }: Props) {
  const words = glossary[useLocale()];
  const [shown, setShown] = useState<FloodOrder | null>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const covered = useRef(onCovered);
  covered.current = onCovered;

  useLayoutEffect(() => {
    if (!order) return;
    if (calm()) covered.current(order.id);
    else setShown(order);
  }, [order]);

  useEffect(() => {
    const element = sheet.current;
    if (!shown || !element) return;
    let over = false;
    const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
    void (async () => {
      feel('swiat');
      await element.animate([{ opacity: 0 }, { opacity: 1 }], { duration: COVERS_MS, easing: 'ease-out', fill: 'forwards' }).finished;
      if (over) return;
      covered.current(shown.id);
      await wait(STANDS_MS);
      if (over) return;
      await element.animate([{ opacity: 1 }, { opacity: 0 }], { duration: LEAVES_MS, easing: 'ease', fill: 'forwards' }).finished;
      if (!over) setShown(null);
    })().catch(() => {});
    return () => void (over = true);
  }, [shown]);

  if (!shown) return null;
  return (
    <div key={shown.id} ref={sheet} className="flood" data-world={shown.world} data-theme={look()} aria-hidden="true">
      <span className="flood-sign"><Icon name={SIGNS[shown.world]} size={32} /></span>
      <b>{words.worlds[shown.world].name}</b>
    </div>
  );
}
