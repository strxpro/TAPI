import { useSyncExternalStore } from 'react';

const subscribe = (changed: () => void) => {
  window.addEventListener('resize', changed);
  return () => window.removeEventListener('resize', changed);
};
/** 844 px is the phone the screens were drawn on. */
const measure = () => Math.round(Math.min(1.08, Math.max(0.74, window.innerHeight / 844)) * 50) / 50;

/** For screens that scroll: heights in px that still fill a small phone without pushing the first answer off it. */
export function useRoom(): (px: number) => number {
  const share = useSyncExternalStore(subscribe, measure, () => 1);
  return (px) => Math.round(px * share);
}
