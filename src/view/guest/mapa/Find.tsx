/** The search on the map: places by name at once, then kinds, districts, features and events, as the server knows them. */
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { highlight, useQuery } from '../../api';
import type { Suggestion, VenuePin } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Icon, KIND_ICON, type IconName } from '../../kit';
import { barwa, type Barwa } from '../../theme';
import { copy } from './copy';

const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').toLowerCase();
export type Hit = { type: 'venue'; id: string } | Exclude<Suggestion, { type: 'venue' }>;
interface Row {
  key: string;
  hit: Hit;
  name: string;
  sub: string;
  icon: IconName;
  hue: Barwa;
}
const WAIT_MS = 180;

export function Found({ q, pins, onHit }: { q: string; pins: readonly VenuePin[]; onHit(hit: Hit): void }) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const words = plain(q.trim());
  const [asked, setAsked] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setAsked(q.trim()), WAIT_MS);
    return () => clearTimeout(timer);
  }, [q]);
  const more = useQuery('search.suggest', { q: asked }, { enabled: asked.length > 1, keepPrevious: true }).data;
  const rows = useDeferredValue(useMemo((): Row[] => {
    const byName = (pin: VenuePin) => (plain(pin.name).startsWith(words) ? 0 : plain(pin.name).includes(words) ? 1 : 2);
    const venues = pins
      .filter((pin) => plain(`${pin.name} ${pin.district ?? ''} ${w.venueKinds[pin.kind]}`).includes(words))
      .sort((a, b) => byName(a) - byName(b)).slice(0, 5)
      .map((pin): Row => ({ key: pin.id, hit: { type: 'venue', id: pin.id }, name: pin.name, sub: [w.venueKinds[pin.kind], pin.district].filter(Boolean).join(' · '), icon: KIND_ICON[pin.kind], hue: pin.kind }));
    const others = (more ?? []).flatMap((one): Row[] => {
      switch (one.type) {
        case 'kind': return [{ key: `k-${one.kind}`, hit: one, name: w.venueKinds[one.kind], sub: t('suggestVenues', { count: one.count }), icon: KIND_ICON[one.kind], hue: one.kind }];
        case 'trait': return [{ key: `t-${one.trait}`, hit: one, name: w.traits[one.trait], sub: t('suggestVenues', { count: one.count }), icon: 'spark', hue: 'other' }];
        case 'district': return [{ key: `d-${one.district}`, hit: one, name: one.district, sub: t('suggestVenues', { count: one.count }), icon: 'map', hue: 'guest' }];
        case 'event': return [{ key: `e-${one.id}`, hit: one, name: f.pick(one.title), sub: `${f.day(one.startsAt)} · ${one.place}`, icon: 'calendar', hue: 'culture' }];
        default: return [];
      }
    });
    // What narrows the map first, when the words are its name.
    return [...others.filter(({ hit }) => hit.type !== 'event').slice(0, 2), ...venues, ...others.filter(({ hit }) => hit.type === 'event').slice(0, 2)].slice(0, 7);
  }, [pins, words, more, w, f, t]));
  return (
    <div className="map-found" role="list" aria-label={t('search')}>
      {rows.map(({ key, hit, name, sub, icon, hue }) => (
        <div key={key} role="listitem">
          <button type="button" onClick={() => onHit(hit)}>
            <i {...barwa(hue)}><Icon name={icon} size={18} weight={2} /></i>
            <span><b>{highlight(name, q).map((part, i) => (part.hit ? <mark key={i}>{part.text}</mark> : part.text))}</b><small>{sub}</small></span>
          </button>
        </div>
      ))}
      {rows.length ? null : <p>{t('nothing')}</p>}
    </div>
  );
}
