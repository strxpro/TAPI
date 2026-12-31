/** The real frame with small sample screens: a stack of blocks, a full screen that repeats the block, rows, a sheet. */
import { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Api, MethodName, Session } from '../../../src/view/api/contract';
import { data } from '../../../src/view/api/hooks';
import { memoryNotes } from '../../../src/view/api/storage';
import { Block, Line, Screen, Stack, Text, Word } from '../../../src/view/kit';
import { gate, router, sheets, startShell, useScroll, worlds } from '../../../src/view/shell/app';
import { dress, Frame } from '../../../src/view/shell/Frame';
import { defineFeature, type ScreenProps } from '../../../src/view/shell/routes';
import type { SheetProps } from '../../../src/view/shell/sheets';
import { Boot } from '../../../src/view/shell/Boot';
import { shellFeature } from '../../../src/view/shell/DemoBadge';
import { morphFrom, stage } from '../../../src/view/shell/Transitions';
import { feel } from '../../../src/view/feel/feel';
import type { PlaceTone } from '../../../src/view/theme/tokens';
import ramen from '../../../src/view/assets/photos/ramen-1.webp';
import kawa from '../../../src/view/assets/photos/kawiarnia-1.webp';

const PLACES: Record<string, { name: string; tone: PlaceTone; photo: string }> = {
  mlynek: { name: 'Młynek', tone: 'pink', photo: kawa },
  dymka: { name: 'Dymka', tone: 'amber', photo: ramen },
  rowek: { name: 'Rowek', tone: 'indigo', photo: kawa },
};
const photo = (src: string, radius: number, height: number | string) => (
  <img data-share="photo" src={src} alt="" style={{ width: '100%', height, objectFit: 'cover', borderRadius: radius }} />
);

function Place({ id, grow, tall }: { id: string; grow?: number; tall?: boolean }) {
  const place = PLACES[id];
  if (!place) return null;
  return (
    <Block tone={place.tone} grow={grow ?? 1} morph={`venue-${id}`} label={place.name} onPress={(press) => router.push('guest.venue', { venueId: id }, press)}>
      <Word height={tall ? 70 : 100}>{place.name}</Word>
      <div style={{ marginTop: 12 }}>{photo(place.photo, 24, tall ? 130 : 90)}</div>
    </Block>
  );
}
function City(_: ScreenProps<'guest.city'>) {
  return (
    <Screen left="Kraków" right="Szukaj">
      <Stack>
        <Place id="mlynek" grow={1.3} />
        <Line grow={1.4}>
          <Stack>
            <Place id="rowek" tall />
            <Block tone="block" grow={0.4} label="Znajomi" onPress={() => router.push('guest.ranking')}><Word>Lista</Word></Block>
          </Stack>
          <Place id="dymka" tall />
        </Line>
      </Stack>
    </Screen>
  );
}
function Venue({ params, entryKey }: ScreenProps<'guest.venue'>) {
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const place = PLACES['venueId' in params ? params.venueId : ''];
  if (!place) return null;
  return (
    <Screen left="do 22:00" tone={place.tone} scroll scrollRef={box} onClose={() => router.back()}>
      <div style={{ padding: '0 14px' }}><Word height={110} heading={1}>{place.name}</Word></div>
      <div style={{ padding: '12px 6px' }}>{photo(place.photo, 38, 260)}</div>
      {Array.from({ length: 6 }, (_, i) => <div key={i} style={{ height: 146 }}><Text>Karta {i + 1}</Text></div>)}
    </Screen>
  );
}
function List({ entryKey }: ScreenProps<'guest.ranking'>) {
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  return (
    <Screen left="Lista" scroll scrollRef={box} onClose={() => router.back()}>
      {Array.from({ length: 30 }, (_, i) => (
        <button key={i} data-morph={`row-${i}`} data-tone="block" style={{ display: 'block', width: '100%', height: 64, marginBottom: 6, borderRadius: 28, padding: '0 20px' }}
          onClick={(event) => router.push('guest.booking', { bookingId: `${i}` }, morphFrom(event))}>
          Wiersz {i}
        </button>
      ))}
    </Screen>
  );
}
function Booking({ params }: ScreenProps<'guest.booking'>) {
  return <Screen left="Szczegół" onClose={() => router.back()}><Stack><Block tone="lemon"><Word>{`Wiersz ${params.bookingId}`}</Word></Block></Stack></Screen>;
}
function Long({ entryKey }: ScreenProps<'guest.map'>) {
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  return <Screen left="Długa" scroll scrollRef={box}>{Array.from({ length: 12 }, (_, i) => <div key={i} style={{ height: 156 }}><Text>Karta {i}</Text></div>)}</Screen>;
}
/** What stands on the panel „Profil”. */
function Me() {
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', paddingTop: 140, paddingBottom: 'var(--bar-top)' }}>
      <Stack>
        <Block tone="amber" grow={1.5}><Word>1210</Word></Block>
        <Block tone="biz" label="Mój lokal" onPress={({ point }) => void worlds.enter('biz', { origin: point })}><Word>Mój lokal</Word></Block>
      </Stack>
    </div>
  );
}
function Today(_: ScreenProps<'biz.today'>) {
  return (
    <Screen left="Dziś">
      <Stack>
        <Block tone="number" grow={2}><Word>37</Word></Block>
        <Block tone="card" label="Miasto" onPress={({ point }) => void worlds.enter('guest', { origin: point })}><Word>Miasto</Word></Block>
      </Stack>
    </Screen>
  );
}
function Report({ close }: SheetProps<'report'>) {
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <Block tone="lemon" height={150}><Word heading={2}>Zgłoś</Word></Block>
      <input data-autofocus aria-label="Powód" style={{ height: 64, padding: '0 20px', background: 'var(--f)' }} data-tone="block" />
      <button type="button" data-tone="active" style={{ height: 72, borderRadius: 32, textAlign: 'center' }} onClick={() => close()}>Wyślij</button>
    </div>
  );
}

const session = {
  me: { id: 'ola', name: 'Ola', email: 'ola@example.com', termsAccepted: true, blocked: null, isAdmin: true },
  hasVenues: true, unread: 3, flags: { biz_signup: true },
} as unknown as Session;
/** Just enough of a server for what the frame itself asks about. */
const answers: Partial<Record<MethodName, unknown>> = {
  'session.get': session,
  'friends.badge': { talks: 2, asks: 1 },
  'points.get': { balance: 1210, level: { level: 2, earned: 1210, toNext: 1290 } },
};
const api = {
  mode: 'live', demo: null, media: {},
  call: async (method: MethodName) => {
    if (!(method in answers)) throw new Error(`no answer for ${method}`);
    return structuredClone(answers[method]);
  },
  auth: { onChange: (listener: (id: string | null) => void) => { queueMicrotask(() => listener('ola')); return () => {}; } },
} as unknown as Api;
const features = [
  defineFeature({
    routes: {
      'guest.city': async () => ({ default: City }),
      'guest.venue': async () => ({ default: Venue }),
      'guest.ranking': async () => ({ default: List }),
      'guest.booking': async () => ({ default: Booking }),
      'guest.map': async () => ({ default: Long }),
      'guest.help': async () => ({ default: () => { throw new Error('zepsuty ekran'); } }),
      'biz.today': async () => ({ default: Today }),
    },
    sheets: { report: async () => ({ default: Report }) },
    cards: { points: async () => ({ default: Me }) },
  }),
  shellFeature,
];
window.__feelLog = [];
Object.assign(window, { router, sheets, gate, worlds, stage, feel });
const root = document.getElementById('root');
if (root) {
  dress();
  const load = async () => {
    await data.use(api, memoryNotes());
    startShell({ api, features });
    const offline = location.search.includes('offline');
    const Page = () => {
      const [signedIn, setSignedIn] = useState(true);
      Object.assign(window, { endSession: () => setSignedIn(false) });
      return <Frame session={signedIn ? session : { ...session, me: null }} online={!offline} demo={!offline} queue={12} />;
    };
    return <Page />;
  };
  createRoot(root).render(<Boot intro={location.search.includes('intro')} load={load} />);
}
