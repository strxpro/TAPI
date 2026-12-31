/** The sign of a place: every sample logo, places without one, every size, on every ground, with a name of every length. */
import type { VenueKind } from '../api/contract';
import { barwa } from '../theme';
import { Photo, PodpisLokalu, Screen, SectionHead, ZnakLokalu, type OfPlace } from './index';
import { SAMPLE_LOGOS, sampleLogo } from './znak/samples';

const BARE: readonly [name: string, kind: VenueKind, hue?: number][] = [
  ['Żabka Zosi', 'shop', 156], ['Łukasz strzyże', 'beauty'], ['„Szewc”', 'restaurant'], ['5 Smaków', 'cafe'], ['Ósemka', 'bar'], ['Kino Pod Baranami', 'culture'], ['È Buono', 'sweets'], ['...', 'other'],
];
const named = (name: string, key: string | null, kind: VenueKind): OfPlace => ({ id: name, name, kind, logo: key ? sampleLogo(key) : null });
const NAMES: readonly [OfPlace, string][] = [
  [named('Mlask', 'mlask', 'restaurant'), 'Burgery, do 1:00'],
  [named('Podwórko u Ciotki Hortensji', 'hortensja', 'cafe'), 'Kawiarnia, do 23:30'],
  [named('Konstantynopolitańczykowianeczka i Synowie', null, 'beauty'), 'Uroda, do 17:00'],
];

export function Signs() {
  return (
    <Screen scroll>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 10, justifyItems: 'center' }}>
        {SAMPLE_LOGOS.map((key) => <ZnakLokalu key={key} venue={{ name: key, logo: sampleLogo(key) }} size={48} alt={key} />)}
        {BARE.map(([name, kind, hue]) => <ZnakLokalu key={name} venue={{ name, kind, hue: hue ?? null }} size={48} alt={name} />)}
      </div>
      <div style={{ display: 'flex', alignItems: 'end', gap: 8 }}>{[24, 32, 40, 56, 72, 96].map((size) => <ZnakLokalu key={size} venue={NAMES[0]![0]} size={size} />)}</div>
      <div style={{ display: 'flex', alignItems: 'end', gap: 8 }}>{[24, 32, 40, 56, 72, 96].map((size) => <ZnakLokalu key={size} venue={NAMES[2]![0]} size={size} />)}</div>
      <SectionHead>Z nazwą</SectionHead>
      {NAMES.map(([venue, note]) => <PodpisLokalu key={venue.name} venue={venue} note={note} size={44} end={<b>6 min</b>} />)}
      <div {...barwa('cafe')} style={{ background: 'var(--full)', color: 'var(--onfull)', padding: 14, borderRadius: 'var(--r-card)', display: 'grid', gap: 12 }}>
        {NAMES.map(([venue, note]) => <PodpisLokalu key={venue.name} venue={venue} note={note} size={36} />)}
      </div>
      <div style={{ position: 'relative', height: 200, borderRadius: 'var(--r-card)', overflow: 'hidden' }}>
        <Photo photo="ogrod-1" height={200} />
        <PodpisLokalu venue={NAMES[1]![0]} note={NAMES[1]![1]} size={44} plate style={{ position: 'absolute', left: 10, bottom: 10, maxWidth: 'calc(100% - 20px)' }} />
        <ZnakLokalu venue={NAMES[1]![0]} size={52} rim style={{ position: 'absolute', right: 12, top: 12 }} />
      </div>
    </Screen>
  );
}
