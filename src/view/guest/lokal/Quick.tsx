/** What can be done with a held venue without going in: save it, find the way, send it to friends. The finger slides on to one and lets go. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { data, useQuery } from '../../api';
import { onBack } from '../../feel/bridge';
import { defineCopy, useT } from '../../i18n/core';
import { feel, Icon, pinPath, say, Wachlarz, type WachlarzChoice } from '../../kit';
import { sheets } from '../../shell/app';
import type { Caught } from '../../shell/Held';
import { useSave } from '../miasto/rows';
import './quick.css';

const copy = defineCopy({
  pl: { all: 'Co zrobić z tym miejscem', save: 'Zapisz', saved: 'Usuń z zapisanych', off: 'Usuń', way: 'Trasa', send: 'Wyślij znajomym', sendWord: 'Wyślij', close: 'Zamknij', failed: 'Nie udało się wczytać tego miejsca. Spróbuj jeszcze raz.' },
  en: { all: 'What to do with this place', save: 'Save', saved: 'Remove from saved', off: 'Remove', way: 'Directions', send: 'Send to friends', sendWord: 'Send', close: 'Close', failed: 'This place didn’t load. Try again.' },
  it: { all: 'Cosa fare con questo posto', save: 'Salva', saved: 'Togli dai salvati', off: 'Togli', way: 'Percorso', send: 'Invia agli amici', sendWord: 'Invia', close: 'Chiudi', failed: 'Non è stato possibile caricare questo posto. Riprova.' },
});
type Deed = 'save' | 'way' | 'send';
/** A little air round what was held. */
const RIM = 6;
/** The frame never touches the edge of the glass, px. */
const SIDE = 12;

export default function Quick({ caught, room, onClose }: { caught: Caught; room: HTMLElement; onClose(): void }) {
  const t = useT(copy);
  const { venueId } = caught;
  const venue = useQuery('venues.get', { venueId }).data;
  const save = useSave('venue', { id: venueId, saved: venue?.saved ?? false });
  const [leaves, setLeaves] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef(onClose);
  latest.current = onClose;

  const spot = useMemo(() => {
    const all = room.getBoundingClientRect();
    const zoom = all.width / room.offsetWidth || 1;
    const px = (one: number, from: number) => (one - from) / zoom;
    const { box: rect } = caught;
    // What lies under the bottom bar stays dark.
    const bar = room.querySelector('.nav:not([inert])')?.getBoundingClientRect().top ?? all.bottom;
    const [top, low] = [Math.max(rect.top, all.top), Math.min(rect.bottom, Math.max(bar - RIM, caught.y))];
    const over = { x: px(rect.left, all.left), y: px(top, all.top), w: rect.width / zoom, h: (low - top) / zoom };
    // Cut off by the edge or by the bar it is no longer a pin.
    const pin = caught.pin === true && top === rect.top && low === rect.bottom;
    return { pin, over, at: { x: px(caught.x, all.left), y: px(caught.y, all.top) }, w: room.offsetWidth, h: room.offsetHeight };
  }, [caught, room]);
  const { over, at, w, h, pin } = spot;

  useEffect(() => {
    const back = document.activeElement;
    if (caught.finger === null) box.current?.querySelector<HTMLElement>('.k-fan button')?.focus({ preventScroll: true });
    const keys = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      latest.current();
    };
    window.addEventListener('keydown', keys, true);
    const off = onBack(() => latest.current());
    return () => {
      window.removeEventListener('keydown', keys, true);
      off();
      if (caught.finger === null && back instanceof HTMLElement) back.focus({ preventScroll: true });
    };
  }, [caught]);

  const go = async (deed: Deed) => {
    if (deed === 'send') return void sheets.open('talk-to', { what: 'venue', id: venueId });
    if (deed === 'save' && venue) return save.toggle();
    // The finger was quicker than the data.
    const found = venue ? null : await data.ask('venues.get', { venueId });
    const card = venue ?? (found?.ok ? found.value : null);
    if (!card) {
      feel('odmowa');
      return void say(t('failed'), { urgent: true });
    }
    if (deed === 'save') save.toggle();
    else sheets.open('way', { lat: card.lat, lng: card.lng, name: card.name, distanceM: card.distanceM });
  };
  const choices: WachlarzChoice<Deed>[] = [
    { key: 'save', name: t(venue?.saved ? 'saved' : 'save'), word: t(venue?.saved ? 'off' : 'save'), sign: <Icon name="bookmark" size={25} weight={2.5} />, hue: 37 },
    { key: 'way', name: t('way'), word: t('way'), sign: <Icon name="route" size={25} weight={2.5} />, hue: 232 },
    { key: 'send', name: t('send'), word: t('sendWord'), sign: <Icon name="share" size={24} weight={2.5} />, hue: 325 },
  ];
  // The hole keeps the held one in its own light.
  // A strip from edge to edge has its frame inside the glass.
  const x = pin ? over.x - RIM : Math.max(SIDE, over.x - RIM);
  const a = pin ? over.w + RIM * 2 : Math.min(w - SIDE, over.x + over.w + RIM) - x;
  const [y, b] = [over.y - RIM, over.h + RIM * 2];
  const r = Math.max(0, Math.min(26, a / 2, b / 2));
  const shape = pin ? pinPath(a, b, x, y) : `M${x + r} ${y}h${a - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${b - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - a}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - b}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
  const hole = `path(evenodd, 'M0 0H${w}V${h}H0Z${shape}')`;
  return (
    <div ref={box} className="quick" role="dialog" aria-modal="true" aria-label={t('all')} data-own-drag="" data-leaves={leaves || undefined}>
      <button type="button" className="quick-dim" aria-label={t('close')} tabIndex={-1} onClick={onClose} style={{ clipPath: hole }} />
      <svg className="quick-rim" aria-hidden="true"><path d={shape} /></svg>
      {/* The choices stand right over the thumb, also when it lies in the middle of a tall card. */}
      <Wachlarz label={t('all')} choices={choices} value={venue?.saved ? 'save' : null} at={at} finger={caught.finger} room={room} over={{ ...over, y: at.y, h: Math.max(0, over.y + over.h - at.y) }} roof={16} floor={h - 24}
        onPick={(deed) => void go(deed)} onLeave={() => setLeaves(true)} onClose={onClose} />
    </div>
  );
}
