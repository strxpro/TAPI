/** The way to the ratings and photographs of Google. Never beside ours: another block, another name, no number of theirs in our lists. */
import { useEffect, useRef } from 'react';
import type { VenueDetail } from '../../api/contract';
import { open as phone } from '../../feel/bridge';
import { useT } from '../../i18n/core';
import { feel, Icon, PinShape, say, type IconName } from '../../kit';
import { googlePage } from './maps-link';
import { googleCopy } from './google-copy';
import './google.css';

const SIGNS: readonly IconName[] = ['camera', 'star', 'chat'];

export function Google({ venue }: { venue: VenueDetail }) {
  const t = useT(googleCopy);
  const page = googlePage(venue);
  const box = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const seen = new IntersectionObserver((entries) => {
      if (!entries.some((one) => one.isIntersecting)) return;
      el.dataset.here = '';
      seen.disconnect();
    }, { threshold: 0.4 });
    seen.observe(el);
    return () => seen.disconnect();
  }, [page]);
  if (!page) return null;
  const go = () => {
    feel('klocek');
    phone.url(page).catch(() => say(t('failed'), { urgent: true }));
  };
  return (
    <section className="l-part" data-part="google">
      <button ref={box} type="button" className="l-google" data-press="" onClick={go}>
        <strong role="heading" aria-level={2}>{t('title')}</strong>
        <span className="l-google-pins" aria-hidden="true">{SIGNS.map((name) => <i key={name}><PinShape size={86} /><Icon name={name} size={32} weight={2.2} /></i>)}</span>
        <small translate="no">{t('opens')}<Icon name="out" size={18} weight={2.4} /></small>
      </button>
    </section>
  );
}
