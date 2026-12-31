/**
 * The gallery on the page: a pile of photographs on coloured paper. The one on top goes with the finger, leans from where it is held,
 * and thrown aside it flies away and comes back under the pile. A tap makes it as big as the screen. One button does the same.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { useFormat, useT } from '../../i18n/core';
import { feel, IconButton, Photo, PIN, pinPath, TextButton } from '../../kit';
import { watchSize } from '../../kit/okno/watch';
import { pressOf } from '../../kit/press';
import { clamp, lerp, onDraw, Spring, SPRINGS, useDrag, wake } from '../../motion';
import { router } from '../../shell/app';
import { isMood, useAlbum, type Shot } from './album';
import { copy } from './copy';
import { Floor, papersFor } from './Floor';
import type { Shown } from './Head';
import { plakatCopy } from './plakat-copy';

const MOST = 4;
/** How each lies in the pile, one after another: degrees, and parts of its width aside. */
const LIES = [[-2, 0], [7, 0.05], [-9, -0.05], [5, 0.07], [-5, -0.07], [10, 0.02]] as const;
/** So far aside it is thrown, px; a quick flick needs less. */
const FAR = 108;
const AHEAD = 0.16;

class Card {
  x: Spring;
  y = new Spring(0, SPRINGS.gum);
  turn = new Spring(0, SPRINGS.gum);
  /** 0 on top, 1 under it … */
  deep: Spring;
  constructor(deep: number, x = 0) {
    this.x = new Spring(x, SPRINGS.gum);
    this.deep = new Spring(deep, SPRINGS.pack);
  }
  stop(): void {
    for (const one of [this.x, this.y, this.turn, this.deep]) one.stop();
  }
}

type Shape = { w: number; h: number; pin?: true };
/** Tall, wide, square, and now and then a window in the shape of the pin: a pile, not a deck. */
function shapeOf({ photo }: Shot, at: number, wide: number, tall: number): Shape {
  const ratio = photo.width / photo.height;
  if (at % 4 === 3) return { w: Math.round(tall * 0.9 / PIN), h: Math.round(tall * 0.9), pin: true };
  if (ratio > 1.15) return { w: Math.min(330, wide - 58), h: Math.round(Math.min(330, wide - 58) * 0.74) };
  return ratio < 0.88 ? { w: Math.round(tall * 0.74), h: tall } : { w: Math.round(tall * 0.88), h: Math.round(tall * 0.88) };
}

export function Pile({ venue }: { venue: Shown }) {
  const album = useAlbum(venue);
  // The first one hangs at the top of the page already.
  return album.length > 1 ? <Heap venue={venue} album={album} /> : null;
}

function Heap({ venue, album }: { venue: Shown; album: readonly Shot[] }) {
  const t = useT(copy);
  const p = useT(plakatCopy);
  const f = useFormat();
  const n = album.length;
  const shown = Math.min(MOST, n);
  /** It never wraps: card `k` shows photograph `k mod n`, so what flies away and what comes are two different cards. */
  const [top, setTop] = useState(1);
  const stage = useRef<HTMLDivElement>(null);
  const cards = useRef(new Map<number, Card>());
  const nodes = useRef(new Map<number, HTMLElement>());
  const [fan] = useState(() => new Spring(0, SPRINGS.gum));
  const [room, setRoom] = useState(350);
  const tall = Math.round(clamp(window.innerHeight * 0.4, 230, 330));
  // Those that were thrown stay a while, so that they can finish their way or be brought back.
  const seqs = Array.from({ length: shown + 2 }, (_, i) => top - 2 + i).filter((k) => k >= top || cards.current.has(k));
  const cardOf = (k: number): Card => {
    let one = cards.current.get(k);
    if (!one) cards.current.set(k, (one = k < top ? new Card(0, -room * 1.4) : new Card(k - top + (k - top >= shown - 1 && top !== 1 ? 1 : 0))));
    return one;
  };

  useLayoutEffect(() => {
    if (!stage.current) return;
    setRoom(stage.current.clientWidth);
    return watchSize(stage.current, ({ w }) => setRoom(w));
  }, []);
  // Whatever was thrown or brought back, every card goes from where it is now to where it belongs.
  useLayoutEffect(() => {
    for (const [k, card] of cards.current) {
      if (k < top - 2 || k >= top + shown) {
        card.stop();
        cards.current.delete(k);
      } else if (k >= top) card.deep.to(k - top);
    }
    wake();
  }, [top, shown]);
  useEffect(() => {
    const draw = () => {
      const lifted = clamp(Math.abs(cards.current.get(top)?.x.p ?? 0) / 150, 0, 1);
      for (const [k, node] of nodes.current) {
        const card = cards.current.get(k);
        if (!card) continue;
        const d = Math.max(0, card.deep.p - (k > top ? lifted : 0));
        const [turn, aside] = LIES[((k % LIES.length) + LIES.length) % LIES.length]!;
        const lean = turn * fan.p * lerp(0.35, 1, Math.min(1, d));
        const x = card.x.p + aside * room * fan.p * Math.min(1, d);
        node.style.transform = `translate(${x.toFixed(1)}px, ${(card.y.p - d * 5).toFixed(1)}px) rotate(${(card.turn.p + lean).toFixed(2)}deg) scale(${(1 - Math.min(d, MOST) * 0.045).toFixed(4)})`;
        node.style.opacity = clamp(shown - d, 0, 1).toFixed(3);
        node.style.visibility = Math.abs(card.x.p) > room * 1.25 ? 'hidden' : '';
      }
    };
    draw();
    return onDraw(draw);
  }, [top, room, shown, fan]);
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const seen = new IntersectionObserver((entries) => {
      if (!entries.some((one) => one.isIntersecting)) return;
      fan.to(1, 3);
      seen.disconnect();
    }, { threshold: 0.4 });
    seen.observe(el);
    const all = cards.current;
    return () => {
      seen.disconnect();
      fan.stop();
      for (const card of all.values()) card.stop();
    };
  }, [fan]);

  const away = useCallback((side: 1 | -1, vx = side * 900, vy = -60) => {
    const card = cards.current.get(top);
    if (!card) return;
    feel('rozped');
    card.x.tune(SPRINGS.fling).to(side * room * 1.4, vx);
    card.y.tune(SPRINGS.soft).to(card.y.p + clamp(vy * 0.3, -220, 220), vy);
    card.turn.tune(SPRINGS.soft).to(card.turn.p + side * 24);
    setTop(top + 1);
  }, [top, room]);
  const back = () => {
    const card = cardOf(top - 1);
    feel('cofnij');
    card.deep.set(0);
    card.x.tune(SPRINGS.swipe).to(0);
    card.y.tune(SPRINGS.swipe).to(0);
    card.turn.tune(SPRINGS.swipe).to(0);
    setTop(top - 1);
  };

  const at = ((top % n) + n) % n;
  const shot = album[at]!;
  // Pictures of another place are said at once, also when there is only one among them.
  const drawn = album.find(({ photo }) => photo.source?.kind === 'render')?.photo.source;
  const moods = album.filter(({ photo }) => isMood(photo) && photo.source?.kind !== 'render').length;
  const given = moods ? t(moods === n ? 'illustrativeAll' : 'illustrativeSome') : drawn ? t('rendersAll') : null;
  return (
    <Floor part="photos" edge="wave" paint="full" hue={papersFor(venue).near}>
      <div className="l-wall-head">
        <h2>{t('photos')}<i aria-hidden="true">{f.number(n, 0)}</i></h2>
        <TextButton label={`${t('photos')}: ${t('seeAll')}`} onPress={() => router.push('guest.photos', { venueId: venue.id })}>{t('seeAll')}</TextButton>
      </div>
      <div
        ref={stage} className="l-pile" role="group" aria-label={p('pile')} style={{ height: tall + 26 }}
        onKeyDown={(event) => { if (event.key === 'ArrowRight') away(1); else if (event.key === 'ArrowLeft') back(); }}
      >
        {seqs.map((k) => {
          const i = ((k % n) + n) % n;
          return <Print key={k} k={k} card={cardOf(k)} shot={album[i]!} at={i} all={n} venueId={venue.id} on={k === top} shape={shapeOf(album[i]!, i, room, tall)} nodes={nodes.current} onAway={away} />;
        })}
      </div>
      <div className="l-pile-foot">
        <b aria-hidden="true">{at + 1}<small>/{n}</small></b>
        <p>{shot.dish ? f.pick(shot.dish) : given}{shot.dish && given ? <small>{given}</small> : null}</p>
        <IconButton icon="arrow" size={56} label={p('next')} onPress={() => away(-1)} />
      </div>
    </Floor>
  );
}

interface PrintProps {
  k: number;
  card: Card;
  shot: Shot;
  at: number;
  all: number;
  venueId: string;
  on: boolean;
  shape: Shape;
  nodes: Map<number, HTMLElement>;
  onAway(side: 1 | -1, vx: number, vy: number): void;
}
function Print({ k, card, shot: { photo, dish }, at, all, venueId, on, shape: { w, h, pin }, nodes, onAway }: PrintProps) {
  const t = useT(copy);
  const f = useFormat();
  const held = useRef({ x: 0, y: 0, lever: 1, over: false });
  const drag = useDrag({
    axis: 'x', slop: 7, disabled: !on,
    onStart: ({ y }) => {
      const box = nodes.get(k)?.getBoundingClientRect();
      // Held by its lower half it leans the other way, like a real sheet of paper.
      held.current = { x: card.x.p, y: card.y.p, lever: box ? clamp((box.top + box.height / 2 - y) / (box.height / 2), -1, 1) : 1, over: false };
      feel('szept');
    },
    onMove: ({ dx, dy }) => {
      const own = held.current;
      card.x.set(own.x + dx);
      card.y.set(own.y + dy * 0.8);
      card.turn.set((own.x + dx) * 0.06 * own.lever);
      const over = Math.abs(own.x + dx) > FAR;
      if (over !== own.over) feel(over ? 'prog' : 'szept');
      own.over = over;
    },
    onEnd: ({ vx, vy, cancelled }) => {
      const goal = card.x.p + vx * AHEAD;
      if (!cancelled && Math.abs(goal) > FAR) return onAway(goal > 0 ? 1 : -1, vx, vy);
      card.x.tune(SPRINGS.gum).to(0, vx);
      card.y.tune(SPRINGS.gum).to(0, vy);
      card.turn.tune(SPRINGS.gum).to(0);
      feel('klocek');
    },
  });
  const morph = `photo-${venueId}-${at}`;
  return (
    <button
      ref={(node) => { if (node) nodes.set(k, node); else nodes.delete(k); }} type="button" className="l-print" data-pin={pin} data-top={on || undefined} {...(on && { 'data-morph': morph })} {...drag}
      tabIndex={on ? 0 : -1} aria-hidden={!on} aria-label={[dish ? f.pick(dish) : null, t('photo', { at: at + 1, all })].filter(Boolean).join(', ')}
      style={{ ...drag.style, width: w, height: h, margin: `${-h / 2}px 0 0 ${-w / 2}px`, zIndex: 9000 - k, ...(pin && { clipPath: `path('${pinPath(w, h)}')` }) } as CSSProperties}
      onClick={(event) => on && router.push('guest.photos', { venueId, at }, pressOf(event, event.currentTarget, morph))}
    >
      <span {...(on && { 'data-share': 'photo' })}><Photo photo={photo} radius={0} style={{ width: '100%', height: '100%' }} /></span>
    </button>
  );
}
