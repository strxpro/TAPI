/**
 * MapPiece in a page that scrolls, for tests/e2e/map-piece.spec.mjs: names above, the strip, a long page below, and a list on the full map
 * with a handle that pulls it shut. ?town=pl-skoczow&theme=dark&pins=0&soft=1
 */
import { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { DATA } from '../../../src/view/assets/mapy/pl-skoczow';
import { cityOf, MapPiece, type MapPin, type PieceHandle, type PieceStage, type Tone } from '../../../src/view/map';
import { calm } from '../../../src/view/motion';
import { barwa, setLook, setWorld } from '../../../src/view/theme';

const query = new URLSearchParams(location.search);
const town = { id: query.get('town') ?? 'pl-skoczow', lat: 0, lng: 0 };
const { center } = cityOf(town);
const TONES: Tone[] = [['#FF9CCB', '#4A0A22'], ['#FFB21A', '#3D1800'], ['#2C36F0', '#FFD9EC'], ['#00573C', '#B4F5A0'], ['#F7DF3E', '#362B00']].map(([field, ink]) => ({ field: field!, ink: ink! }));
const AWAY = [[0, 0], [0.0011, 0.0016], [-0.0014, 0.0021], [0.0019, -0.0018], [-0.0024, -0.0026], [0.0032, 0.0034]] as const;
const count = Number(query.get('pins') ?? AWAY.length);
const pins: MapPin[] = AWAY.slice(0, count).map(([lat, lng], i) => ({ id: `p${i}`, label: i === 2 ? 'Restauracja i Winiarnia Pod Złotym Jeleniem nad Potokiem' : `Lokal testowy ${i + 1}`, text: '4,7', tone: TONES[i % TONES.length], lat: center.lat + lat, lng: center.lng + lng }));

declare global {
  interface Window {
    piece: { handle: () => PieceHandle | null; log: [string, unknown][]; names: number; calm: () => boolean };
  }
}
const log: [string, unknown][] = [];

function Page() {
  const piece = useRef<PieceHandle>(null);
  const [at, setAt] = useState(pins[0]?.id ?? null);
  const [stage, setStage] = useState<PieceStage>('shut');
  window.piece = { handle: () => piece.current, log, names: DATA.names?.length ?? 0, calm };
  const go = (step: number) => {
    const i = pins.findIndex(({ id }) => id === at);
    const next = pins[Math.max(0, Math.min(pins.length - 1, i + step))];
    if (next) setAt(next.id);
  };
  return (
    <div {...barwa(230)} style={{ position: 'fixed', inset: 0, background: 'var(--surf)', color: 'var(--ink)', font: '16px/1.4 system-ui' }}>
      <div id="scroll" style={{ height: '100%', overflowY: 'auto', overflowX: 'hidden', position: 'relative' }}>
        <div style={{ height: 380, padding: '80px 18px 0', background: 'var(--glow)' }}>
          <h1 id="name">{pins.find(({ id }) => id === at)?.label ?? 'Pusto'}</h1>
          <button id="back" style={{ minHeight: 44, minWidth: 90 }} onClick={() => go(-1)}>Wstecz</button>
          <button id="next" style={{ minHeight: 44, minWidth: 90 }} onClick={() => go(1)}>Dalej</button>
        </div>
        <MapPiece
          ref={piece}
          town={town}
          height={180}
          soft={query.has('soft')}
          theme={query.get('theme') === 'dark' ? 'dark' : 'light'}
          pins={pins}
          selectedId={at}
          onPin={({ id }) => (log.push(['pin', id]), setAt(id))}
          onTap={(where) => log.push(['tap', where])}
          onMove={(view) => log.push(['move', view])}
          onStage={(now) => (log.push(['stage', now]), setStage(now))}
          full={{ top: 70, bottom: 300 }}
        >
          {({ grip }) => (
            <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 290, zIndex: 3, borderRadius: '28px 28px 0 0', background: 'var(--surf)', padding: 16 }}>
              <div id="grip" {...grip} style={{ ...grip.style, height: 52, fontWeight: 750 }}>W pobliżu</div>
              {pins.map(({ id, label }) => <p key={id} style={{ margin: '6px 0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</p>)}
            </div>
          )}
        </MapPiece>
        {Array.from({ length: 8 }, (_, i) => <div key={i} style={{ height: 180, padding: 18, background: i % 2 ? 'var(--mist)' : 'var(--pale)' }}>Piętro {i + 1}</div>)}
      </div>
      <div style={{ position: 'absolute', zIndex: 9, top: 8, left: 14, right: 14, height: 48, borderRadius: 24, background: 'var(--surf)', boxShadow: '0 1px 0 var(--cast)', padding: '12px 18px' }}>Skoczów · {stage}</div>
    </div>
  );
}

setWorld('guest');
setLook(query.get('theme') === 'dark' ? 'dark' : 'light');
const root = document.getElementById('root');
if (root) createRoot(root).render(<Page />);
