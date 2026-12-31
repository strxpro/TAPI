/** The filters of a menu: big things to touch and a price to pull. Only what this venue has really said about its dishes. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { MenuItem } from '../../api/contract';
import { useT } from '../../i18n/core';
import { Arkusz, Button, feel, Icon, pinPath, Segments, TextButton } from '../../kit';
import { watchSize } from '../../kit/okno/watch';
import { clamp, onDraw, Spring, SPRINGS } from '../../motion';
import type { Barwa } from '../../theme';
import { SIGNS } from './Dish';
import { Thing, type ThingName } from './menu-art';
import { menuCopy } from './menu-copy';
import { ANY, howMany, type Offer, type Want } from './menu-want';

export interface FilterProps {
  open: boolean;
  offer: Offer;
  dishes: readonly MenuItem[];
  want: Want;
  hue: Barwa;
  price(grosze: number): string;
  countOf(want: Want): number;
  /** Closed: this is what they want now. */
  onDone(want: Want): void;
}
export function Filter({ open, onDone, want, hue, ...rest }: FilterProps) {
  const m = useT(menuCopy);
  const [draft, setDraft] = useState(want);
  const was = useRef(open);
  if (open !== was.current) {
    was.current = open;
    if (open) setDraft(want);
  }
  return <Arkusz open={open} onClose={() => onDone(draft)} hue={hue} title={m('filters')}><Inside {...rest} draft={draft} onDraft={setDraft} onDone={onDone} /></Arkusz>;
}

const Key = ({ thing, name, on, onPress }: { thing: ThingName; name: string; on: boolean; onPress(): void }) => (
  <button type="button" className="m-key" data-press="" aria-pressed={on} onClick={() => { feel(on ? 'cofnij' : 'wybor'); onPress(); }}>
    <i /><b>{name}</b><span><Thing name={thing} /></span><em><Icon name="check" size={16} weight={3} /></em>
  </button>
);

function Inside({ offer, dishes, draft, price, countOf, onDraft, onDone }: Omit<FilterProps, 'open' | 'want' | 'hue'> & { draft: Want; onDraft(want: Want): void }) {
  const m = useT(menuCopy);
  const count = countOf(draft);
  const keys = [
    ...offer.diets.map((diet) => {
      const on = draft.diets.includes(diet);
      return <Key key={diet} thing={SIGNS[diet]} name={m(`diet_${diet}`)} on={on} onPress={() => onDraft({ ...draft, diets: on ? draft.diets.filter((one) => one !== diet) : [...draft.diets, diet] })} />;
    }),
    ...(offer.photo ? [<Key key="photo" thing="snapshot" name={m('photo')} on={draft.photo} onPress={() => onDraft({ ...draft, photo: !draft.photo })} />] : []),
    ...(offer.here ? [<Key key="here" thing="plate" name={m('here')} on={draft.here} onPress={() => onDraft({ ...draft, here: !draft.here })} />] : []),
  ];
  const priced = offer.prices.length > 1;
  return (
    <div className="m-filter">
      {keys.length ? <div className="m-keys" data-n={keys.length} role="group" aria-label={m('filters')}>{keys}</div> : null}
      {priced ? (
        <>
          <UpTo prices={offer.prices} dishes={dishes} value={draft.upTo} say={price} onChange={(upTo) => onDraft({ ...draft, upTo })} />
          <Segments label={m('order')} options={[{ id: 'card', name: m('card') }, { id: 'cheap', name: m('cheap') }]} value={draft.cheap ? 'cheap' : 'card'} onChange={(id) => onDraft({ ...draft, cheap: id === 'cheap' })} />
        </>
      ) : null}
      <div className="m-done">
        <Button disabled={!count} onPress={() => count && onDone(draft)}>{count ? m('show', { count }) : m('none')}</Button>
        <TextButton onPress={() => { feel('cofnij'); onDraft(ANY); }} disabled={!howMany(draft)}>{m('clear')}</TextButton>
      </div>
    </div>
  );
}

const PIN_W = 44;
const BARS = 26;

/** The highest price: a pin on the prices of this very menu. Under the finger it goes where the finger is, let go it falls on the nearest price. */
function UpTo({ prices, dishes, value, say, onChange }: { prices: readonly number[]; dishes: readonly MenuItem[]; value: number | null; say(grosze: number): string; onChange(value: number | null): void }) {
  const m = useT(menuCopy);
  /** The place after the dearest dish: any price at all. */
  const last = prices.length;
  const step = value === null ? last : prices.indexOf(value);
  const track = useRef<HTMLDivElement>(null);
  const pin = useRef<HTMLSpanElement>(null);
  const over = useRef<HTMLSpanElement>(null);
  const [at] = useState(() => new Spring(step / last, SPRINGS.pop));
  const [lean] = useState(() => new Spring(0, SPRINGS.gum));
  const width = useRef(0);
  const held = useRef<{ off: number; x: number; time: number } | null>(null);
  const now = useRef(step);
  const bars = useMemo(() => {
    const n = Math.min(BARS, last);
    const sums = Array.from({ length: n }, () => 0);
    for (const { priceGrosze } of dishes) if (priceGrosze !== null) sums[Math.floor((prices.indexOf(priceGrosze) / last) * n)]! += 1;
    const most = Math.max(...sums);
    return sums.map((sum) => (sum ? 0.2 + 0.8 * (sum / most) : 0.08));
  }, [prices, dishes, last]);
  useLayoutEffect(() => {
    const draw = () => {
      const part = clamp(at.p, -0.03, 1.03);
      if (pin.current) pin.current.style.transform = `translateX(${(part * width.current).toFixed(2)}px) rotate(${lean.p.toFixed(2)}deg)`;
      if (over.current) over.current.style.clipPath = `inset(0 ${(100 - clamp(part, 0, 1) * 100).toFixed(2)}% 0 0)`;
    };
    const off = onDraw(draw);
    const size = (w: number) => { width.current = w; draw(); };
    size(track.current?.clientWidth ?? 0);
    const stop = watchSize(track.current!, ({ w }) => size(w));
    return () => { off(); stop(); };
  }, [at, lean]);
  useEffect(() => {
    if (held.current || step === now.current) return;
    now.current = step;
    at.to(step / last);
  }, [at, step, last]);
  const choose = (next: number) => {
    if (next === now.current) return;
    now.current = next;
    feel('przeskok');
    onChange(next >= last ? null : prices[next]!);
  };
  const place = (event: PointerEvent) => clamp((event.clientX - track.current!.getBoundingClientRect().left) / width.current, 0, 1);
  const move = (event: PointerEvent, first = false) => {
    const grip = held.current;
    if (!grip) return;
    const part = clamp(place(event) - grip.off, 0, 1);
    if (first) at.to(part);
    else {
      at.set(part);
      const ms = Math.max(1, event.timeStamp - grip.time);
      lean.to(clamp(((event.clientX - grip.x) / ms) * -16, -24, 24));
    }
    Object.assign(grip, { x: event.clientX, time: event.timeStamp });
    choose(Math.round(part * last));
  };
  const drop = () => {
    if (!held.current) return;
    held.current = null;
    at.to(now.current / last);
    lean.to(0);
    feel('zatrzask');
  };
  const keys = (event: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5, Home: -last, End: last }[event.key];
    if (!by) return;
    event.preventDefault();
    const next = clamp(now.current + by, 0, last);
    choose(next);
    at.to(next / last);
  };
  const words = value === null ? m('anyPrice') : m('upTo', { price: say(value) });
  return (
    <div className="m-upto">
      <strong>{words}</strong>
      <div
        ref={track} className="m-track" data-own="" role="slider" tabIndex={0} aria-label={m('price')} aria-valuemin={0} aria-valuemax={last} aria-valuenow={step} aria-valuetext={words} onKeyDown={keys}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          // Taken by the pin itself it does not jump under the finger.
          const off = place(event) - at.p;
          const near = Math.abs(off) * width.current < PIN_W * 0.6;
          held.current = { off: near ? off : 0, x: event.clientX, time: event.timeStamp };
          move(event, !near);
        }}
        onPointerMove={(event) => move(event)} onPointerUp={drop} onPointerCancel={drop}
      >
        {[null, over].map((ref, i) => <span key={i} ref={ref} className="m-bars" data-on={ref ? '' : undefined}>{bars.map((h, j) => <i key={j} style={{ transform: `scaleY(${h})` }} />)}</span>)}
        <span ref={pin} className="m-pin"><svg viewBox={`0 0 ${PIN_W} 48`} aria-hidden="true"><path d={pinPath(PIN_W, 48)} /><circle cx={PIN_W / 2} cy="20" r="7" /></svg></span>
      </div>
    </div>
  );
}
