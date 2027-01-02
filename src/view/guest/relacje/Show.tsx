/**
 * The frame of a story, of a place and of a friend: the picture from edge to edge, whose it is above, big words and what to do with
 * it below. The picture is a window that a finger moves: sideways the next place comes as a pin on a wave of its own colour and
 * spills over the screen; up it shrinks into a pin that flies to the door on the map of „Jak tam dotrzesz?”, and the story itself
 * stays where it was. Down belongs to the shell, which closes it.
 * One number says where each of them is, so everything can be caught and turned back half-way.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode, type Ref } from 'react';
import { createPortal } from 'react-dom';
import type { LatLng, Photo as PhotoData } from '../../api/contract';
import { feel, Icon, Nazwa, Photo } from '../../kit';
import { boxPts, mixPts, PIN, pinPts, windowPath, type Box } from '../../kit/okno/shape';
import { candyOf } from '../../kit/otoczka-path';
import { tie, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { calm, clamp, lerp, onDraw, rubber, smooth, Spring, SPRINGS } from '../../motion';
import { Speed } from '../../motion/gestures';
import { PullFeel } from '../../feel/pull';
import { router } from '../../shell/app';
import { preloadSheet } from '../../shell/routes';
import { elementOf } from '../../shell/source';
import { barwa, hueFor, look, paint, tones, type Barwa } from '../../theme';
import { copy } from '../miasto/copy';
import { Arrow } from './Look';
import { pointsOf, RingCanvas } from './ring';
import { copy as own } from './show-copy';
import './show.css';

/** One picture of a story. */
export interface Pic {
  /** Of the story: the same picture is never loaded twice. */
  id: string;
  hue: Barwa;
  photo: PhotoData | null;
  text: string;
}
/** The first picture of whoever comes when it is pulled aside. */
export interface Beside extends Pic {
  /** Whose: chooses the colours of the pieces. */
  of: string;
  /** One for each story: has it been seen? */
  seen: readonly boolean[];
  at: number;
}
export interface Spot extends LatLng {
  name: string;
}

export interface ShowProps extends Pic {
  /** Whose: chooses the colours of the pieces. */
  who?: string;
  at: number;
  of: number;
  /** Which of them had been seen before. */
  seen?: readonly boolean[];
  /** The line of the present story, for whoever counts its time. Without it the line is simply full. */
  line?: Ref<HTMLElement>;
  head: ReactNode;
  /** More round buttons beside the ×. */
  extra?: ReactNode;
  /** A film lies over the photograph and travels with it. */
  film?: ReactNode;
  held?: boolean;
  /** The time stands: the button lets it go on. */
  stopped?: boolean;
  onStop?(): void;
  onHold?(event: PointerEvent<HTMLElement>): void;
  onStep(by: 1 | -1): void;
  onClose(): void;
  /** The screen it lies on: the ring of the place grows with the picture while that one opens. */
  entryKey?: string;
  /** What comes after this picture in the same story: it is ready before anybody asks. */
  soon?: Pic | null;
  next?: Beside | null;
  back?: Beside | null;
  /** Whoever came from the side has filled the screen. */
  onSide?(by: 1 | -1): void;
  /** Who should come by itself, without a finger. Every new object once. */
  turn?: { by: 1 | -1 } | null;
  /** Where the place stands: pulled up, the story asks for the way there. */
  spot?: Spot | null;
  /** „Jak tam dotrzesz?” over the story, until the promise is over. */
  onWay?(spot: Spot): Promise<unknown>;
  /** Something moves or lies over it: the time stands. */
  onMoving?(on: boolean): void;
  /** Under the words. */
  children: ReactNode;
}

/** From here on letting go changes the place, in widths; the same for the map, in its way. */
const ENOUGH = 0.33;
const FALLS = 0.42;
/** Where a throw would come to rest, s. */
const THROW = 0.16;
/** The edge of the screen is the way back. */
const EDGE = 28;
const SLOP = 8;
/** Closer than this on the wheel two colours are one. */
const ALIKE = 30;
/** The pin, px, and how high a finger carries its point, part of the screen. */
const PIN_W = 92;
const TIP = 0.2;
/** Then the sheet has covered it, ms. */
const COVERED = 240;

const tipOf = (h: number): number => Math.round(h * TIP);

/** The door on the map of the sheet, there where the sheet will stand once it is up. */
function doorIn(frame: Element | null | undefined): { x: number; y: number } | null {
  const sheet = frame?.querySelector<HTMLElement>('[data-sheet=way]');
  if (!frame || !sheet) return null;
  const [all, own] = [frame.getBoundingClientRect(), sheet.getBoundingClientRect()];
  const door = sheet.querySelector('.dj-goal')?.getBoundingClientRect();
  const top = own.top - all.top - new DOMMatrix(getComputedStyle(sheet).transform).f;
  return door ? { x: door.left - all.left, y: top + door.top - own.top } : { x: all.width / 2, y: top + PIN_W * 2 };
}

/** A layer as big as the room shows itself in this window; the picture stays whole and as big as the window needs. */
function cut(el: HTMLElement, box: Box, room: { w: number; h: number }, part: number, corner: number): void {
  const s = Math.max(box.w / room.w, box.h / room.h, 0.01);
  const x = box.x + box.w / 2 - (s * room.w) / 2;
  const y = box.y + box.h / 2 - (s * room.h) / 2;
  el.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) scale(${s.toFixed(4)})`;
  el.style.clipPath = `path('${windowPath({ x: (box.x - x) / s, y: (box.y - y) / s, w: box.w / s, h: box.h / s }, part, corner / s)}')`;
}

export function Show(props: ShowProps) {
  const { hue, id, photo, text, who = '', at, of, seen, line, head, extra, film, held, stopped, onStop, onHold, onStep, onClose, entryKey, soon, next, back, spot, turn, children } = props;
  const t = useT(copy);
  const n = useT(own);
  const w = glossary[useLocale()];
  const root = useRef<HTMLDivElement>(null);
  const room = useRef<HTMLDivElement>(null);
  const dye = useRef<HTMLElement>(null);
  const top = useRef<HTMLElement>(null);
  const low = useRef<HTMLElement>(null);
  const dim = useRef<HTMLElement>(null);
  const sheet = useRef<HTMLCanvasElement>(null);
  const halo = useRef<RingCanvas | null>(null);
  const haloNow = () => (halo.current ??= sheet.current && new RingCanvas(sheet.current));
  const latest = useRef(props);
  latest.current = props;
  /** −1 … 1: who comes from the left, from the right. */
  const side = useMemo(() => new Spring(0, SPRINGS.swipe), []);
  /** 0 the story, 1 a pin. */
  const fall = useMemo(() => new Spring(0, SPRINGS.pop), []);
  /** From where the finger let it go to the door on the map. */
  const aim = useMemo(() => new Spring(0, SPRINGS.page), []);
  /** How high the finger is on the wave. */
  const crest = useMemo(() => new Spring(0, SPRINGS.gum), []);
  const landed = useRef(false);
  const goes = useRef(false);
  /** The sheet lies over the pin: nobody sees it any more. */
  const gone = useRef(false);
  const dragged = useRef(false);
  /** It has been pulled up at least once: the same picture lies under the one that flies. */
  const [stays, setStays] = useState(false);
  const mayGo = spot !== null && spot !== undefined;
  useEffect(() => {
    if (mayGo) void preloadSheet('way').catch(() => {});
  }, [mayGo]);

  // The picture before stays under the new one while that one comes in.
  const before = useRef<{ now: Pic; was: Pic | null; cut?: 'next' | 'back' }>({ now: { id, hue, photo, text }, was: null });
  const stepped = useRef<1 | -1>(1);
  if (before.current.now.id !== id) before.current = { now: { id, hue, photo, text }, was: before.current.now, ...(!landed.current && { cut: stepped.current > 0 ? 'next' : 'back' }) };
  const { was, cut: comes } = before.current;
  const panes: (Pic & { at: 'was' | 'soon' | 'back' | 'next' | 'now' })[] = [];
  const add = (pic: Pic | null | undefined, at: (typeof panes)[number]['at']) => {
    if (pic && !panes.some((one) => one.id === pic.id)) panes.push({ ...pic, at });
  };
  add({ id, hue, photo, text }, 'now');
  add(back, 'back');
  add(next, 'next');
  add(was, 'was');
  add(soon, 'soon');
  // The order in the document never changes for a picture that stays: what lies above says the stylesheet.
  panes.sort((a, b) => (a.id < b.id ? -1 : 1));

  const size = () => ({ w: root.current?.clientWidth ?? 390, h: root.current?.clientHeight ?? 844 });
  const paneOf = (what: string) => room.current?.querySelector<HTMLElement>(`:scope > .s-pane[data-at="${what}"]`) ?? null;
  const coloursOf = (whose: string, ground: Barwa, many: number): string[] => {
    const candy = candyOf(hueFor(ground), whose);
    return Array.from({ length: many }, (_, i) => tones(candy[i % candy.length]!, look()).full);
  };

  /* ── everything that a finger moves ── */

  useEffect(() => {
    const ring = haloNow();
    let last = '';
    const clean = () => {
      for (const el of room.current?.querySelectorAll<HTMLElement>(':scope > .s-pane') ?? []) el.style.transform = el.style.clipPath = '';
      for (const el of [top.current, low.current]) if (el) el.style.opacity = '';
      if (dye.current) dye.current.style.clipPath = '';
      delete root.current?.dataset.flies;
      ring?.clear();
    };
    const off = onDraw(() => {
      const [q, f, y] = [side.p, fall.p, crest.p];
      const key = `${q} ${f} ${y} ${aim.p}`;
      if (key === last || !root.current || gone.current) return;
      last = key;
      const now = latest.current;
      const { w: W, h: H } = size();
      if (Math.abs(q) < 0.0005 && f < 0.0005) return clean();
      root.current.dataset.flies = f > 0.0005 ? 'map' : 'side';
      const mine = paneOf('now');
      const away = 1 - Math.max(smooth(Math.abs(q), 0.02, 0.34), smooth(f, 0.02, 0.3));
      for (const el of [top.current, low.current]) if (el) el.style.opacity = away.toFixed(3);

      if (f > 0.0005 && mine) {
        // The lower edge goes with the finger; let go, it flies to the door while the sheet comes up over it.
        const door = goes.current ? doorIn(root.current.closest('.frame')) : null;
        if (door && aim.t === 0) aim.to(1);
        const tip = lerp(tipOf(H), door?.y ?? tipOf(H), aim.p);
        const high = PIN_W * PIN * 1.12;
        const k = clamp(f, 0, 1);
        const width = lerp(W, PIN_W, smooth(k, 0, 0.92));
        const low = lerp(H, tip, k);
        const height = lerp(H, high, k);
        const box = { x: lerp(W / 2, lerp(W / 2, door?.x ?? W / 2, aim.p), k) - width / 2, y: low - height, w: width, h: height };
        const part = 1 - smooth(k, 0.1, 0.62);
        const corner = 30 * smooth(k, 0, 0.12);
        cut(mine, box, { w: W, h: H }, part, corner);
        if (dim.current) dim.current.style.opacity = (0.6 * smooth(k, 0, 0.4)).toFixed(3);
        ring?.draw({ window: mixPts(pinPts(box), boxPts(box, corner), part), alpha: smooth(k, 0.5, 0.8), colours: coloursOf(now.who ?? '', now.hue, now.of), seen: Array.from({ length: now.of }, (_, i) => i <= now.at || Boolean(now.seen?.[i])) });
        return;
      }

      const way = q > 0 ? 1 : -1;
      const a = Math.min(1, Math.abs(q));
      const beside = way > 0 ? now.next : now.back;
      if (mine) mine.style.transform = `translateX(${(-way * W * (beside ? 0.26 * a : Math.abs(q))).toFixed(2)}px)`;
      const pane = beside ? paneOf(way > 0 ? 'next' : 'back') : null;
      if (!pane || !beside || !dye.current) return;
      if (dye.current.dataset.of !== beside.id) {
        dye.current.dataset.of = beside.id;
        // Two of one colour in a row would be no wave at all.
        const [here, there] = [hueFor(now.hue), hueFor(beside.hue)];
        paint(dye.current, Math.abs(((there - here + 540) % 360) - 180) > ALIKE ? there : candyOf(here, beside.of)[0]!);
      }
      // A wave in the colour of the place, highest where the finger is.
      const edge = W * (1 - a);
      const wave = 72 * Math.sin(Math.PI * Math.min(1, a * 1.1));
      const X = (x: number) => (way > 0 ? x : W - x).toFixed(1);
      dye.current.style.clipPath = `path('M${X(W + 90)} 0L${X(edge)} 0C${X(edge)} ${(y - 190).toFixed(1)} ${X(edge - wave)} ${(y - 120).toFixed(1)} ${X(edge - wave)} ${y.toFixed(1)}C${X(edge - wave)} ${(y + 120).toFixed(1)} ${X(edge)} ${(y + 190).toFixed(1)} ${X(edge)} ${H}L${X(W + 90)} ${H}Z')`;
      // On it stands the place as a pin; past a third of the way it spills over the screen.
      const grown = smooth(a, 0.26, 1);
      const small = { w: Math.min(176, W * 0.44), h: Math.min(176, W * 0.44) * 1.3 };
      const cx = lerp(edge + 34 + small.w / 2, W / 2, grown);
      const cy = lerp(H * 0.42 + (y - H * 0.42) * 0.3, H / 2, grown);
      const [bw, bh] = [lerp(small.w, W, grown), lerp(small.h, H, grown)];
      const box = { x: (way > 0 ? cx : W - cx) - bw / 2, y: cy - bh / 2, w: bw, h: bh };
      const part = smooth(grown, 0.12, 0.9);
      const corner = 36 * (1 - smooth(grown, 0.9, 1));
      cut(pane, box, { w: W, h: H }, part, corner);
      ring?.draw({ window: mixPts(pinPts(box), boxPts(box, corner), part), alpha: 1 - smooth(grown, 0.15, 0.5), colours: coloursOf(beside.of, beside.hue, beside.seen.length), seen: beside.seen });
      // It has filled the screen: from now on it is the story.
      if (Math.abs(side.t) === 1 && a > 0.996 && Math.sign(side.t) === way && !landed.current) {
        landed.current = true;
        feel('klocek');
        queueMicrotask(() => latest.current.onSide?.(way));
      }
    });
    return () => {
      off();
      ring?.clear();
    };
  }, [side, fall, crest, aim]);

  // The one from the side is the one in the middle now.
  useLayoutEffect(() => {
    if (!landed.current) return;
    landed.current = false;
    side.set(0);
    for (const el of room.current?.querySelectorAll<HTMLElement>(':scope > .s-pane') ?? []) el.style.transform = el.style.clipPath = '';
    if (dye.current) dye.current.style.clipPath = '';
    latest.current.onMoving?.(false);
  }, [id, side]);

  // Its time is over, or a tap on the last one: the same way, without a finger.
  const turned = useRef(turn);
  useEffect(() => {
    if (!turn || turned.current === turn) return;
    turned.current = turn;
    latest.current.onMoving?.(true);
    crest.set(size().h * 0.5);
    side.tune(SPRINGS.page).to(turn.by);
  }, [turn, side, crest]);

  /* ── the finger ── */

  const finger = useRef<{ id: number; x: number; y: number; way: 'side' | 'up' | null; from: number; speed: Speed } | null>(null);
  const pull = useRef(new PullFeel());
  const far = useRef(false);

  const drop = async (velocity = 0) => {
    const to = latest.current.spot;
    if (!to || goes.current) return;
    latest.current.onMoving?.(true);
    goes.current = true;
    const asked = latest.current.onWay?.(to);
    if (calm()) rise();
    else {
      setStays(true);
      aim.set(0);
      fall.tune({ k: 190, c: 24 }).to(1, velocity);
      const off = onDraw(() => {
        if (fall.t !== 1) return off();
        if (fall.p < 0.97) return;
        off();
        gone.current = true;
        root.current?.setAttribute('data-flies', 'gone');
        for (const el of [top.current, low.current, dim.current]) if (el) el.style.opacity = '';
        haloNow()?.clear();
        setTimeout(() => {
          gone.current = false;
          if (fall.t === 1) fall.set(0);
        }, COVERED);
      });
    }
    await asked;
    goes.current = false;
    if (fall.t === 1 && !gone.current) rise();
    else if (fall.p === 0 || gone.current) latest.current.onMoving?.(false);
  };
  /** Back into the whole picture, e.g. let go too early. */
  const rise = () => {
    if (fall.t === 0 && fall.p === 0) return;
    fall.tune(SPRINGS.regrow).to(0);
    const off = onDraw(() => {
      if (fall.t !== 0) return off();
      if (fall.p > 0.002) return;
      off();
      fall.set(0);
      if (!goes.current) latest.current.onMoving?.(false);
    });
  };

  const start = (event: PointerEvent<HTMLElement>) => {
    if (event.button || finger.current) return;
    dragged.current = false;
    if (landed.current) return;
    const speed = new Speed();
    speed.add(event.clientX, event.clientY, event.timeStamp);
    const caught = side.p !== 0 && side.t !== side.p;
    finger.current = { id: event.pointerId, x: event.clientX, y: event.clientY, way: caught ? 'side' : null, from: caught ? side.p : 0, speed };
    if (caught) {
      side.set(side.p);
      dragged.current = true;
      pull.current.begin();
    } else onHold?.(event);
  };
  useEffect(() => {
    const el = room.current;
    if (!el) return;
    const move = (event: globalThis.PointerEvent) => {
      const f = finger.current;
      if (!f || f.id !== event.pointerId) return;
      f.speed.add(event.clientX, event.clientY, event.timeStamp);
      const [dx, dy] = [event.clientX - f.x, event.clientY - f.y];
      const { w: W, h: H } = size();
      const { next: right, back: left, spot: place } = latest.current;
      if (!f.way) {
        if (Math.hypot(dx, dy) < SLOP) return;
        const across = Math.abs(dx) > Math.abs(dy);
        const inside = f.x - el.getBoundingClientRect().left;
        // Back from the edge and down are the ways out, they belong to the shell.
        if ((across && inside < EDGE && dx > 0) || (!across && (dy > 0 || !place)) || (across && !latest.current.onSide) || router.snapshot().transition) return void (finger.current = null);
        f.way = across ? 'side' : 'up';
        dragged.current = true;
        far.current = false;
        latest.current.onMoving?.(true);
        window.dispatchEvent(new globalThis.PointerEvent('pointercancel', { pointerId: -1 }));
        if (across) {
          pull.current.begin();
          crest.set(event.clientY - el.getBoundingClientRect().top);
        } else {
          feel('ugiecie');
          setStays(true);
          aim.set(0);
        }
      }
      if (f.way === 'side') {
        const raw = f.from - dx / W;
        const end = raw > 0 ? !right : !left;
        side.set(end ? rubber(raw * W, 90) / W : clamp(raw, -1, 1));
        crest.tune(SPRINGS.gum).to(event.clientY - el.getBoundingClientRect().top);
        pull.current.move(raw, ENOUGH, end && Math.abs(raw) > 0.05);
      } else {
        const part = clamp(-dy / (H - tipOf(H)), 0, 1);
        fall.set(part);
        if (part > FALLS !== far.current) {
          far.current = !far.current;
          feel(far.current ? 'prog' : 'przeskok');
        }
      }
    };
    const up = (event: globalThis.PointerEvent) => {
      const f = finger.current;
      if (!f || f.id !== event.pointerId) return;
      finger.current = null;
      if (!f.way) return;
      const { w: W, h: H } = size();
      const v = event.type === 'pointercancel' ? { vx: 0, vy: 0 } : f.speed.read(event.timeStamp);
      if (f.way === 'side') {
        const q = side.p;
        const will = q - (v.vx * THROW) / W;
        const to = Math.abs(will) > ENOUGH && Math.sign(will) === Math.sign(q || will) ? Math.sign(will) : 0;
        const may = to > 0 ? latest.current.next : to < 0 ? latest.current.back : null;
        side.tune(SPRINGS.swipe).to(may ? to : 0, -v.vx / W);
        if (!may) settle();
      } else {
        const way = H - tipOf(H);
        if (fall.p - (v.vy * THROW) / way > FALLS) void drop(-v.vy / way);
        else rise();
      }
    };
    const settle = () => {
      const off = onDraw(() => {
        if (side.t !== 0) return off();
        if (Math.abs(side.p) > 0.002) return;
        off();
        side.set(0);
        latest.current.onMoving?.(false);
      });
    };
    // Up and sideways nothing scrolls here: the browser must not take the finger away.
    const touch = (event: TouchEvent) => {
      if (finger.current?.way && event.cancelable) event.preventDefault();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    el.addEventListener('touchmove', touch, { passive: false });
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      el.removeEventListener('touchmove', touch);
    };
  }, [side, fall, crest, aim]);

  /* ── the ring grows with the picture, as one whole, and is gone early; on the way back it waits until the picture sits in it ── */

  useEffect(() => {
    const canvas = haloNow();
    if (!entryKey || !canvas || calm()) return;
    const layer = root.current?.closest<HTMLElement>('.layer');
    let ring: HTMLElement | null = null;
    let worn: string[] | null = null;
    const rest = () => {
      canvas.clear();
      if (ring) {
        const back = ring;
        back.style.visibility = '';
        back.dataset.back = '';
        setTimeout(() => void delete back.dataset.back, 400);
      }
      ring = worn = null;
    };
    const follow = () => {
      const { transition } = router.snapshot();
      if (!transition || transition.motion.kind !== 'morph' || ![transition.from.key, transition.to.key].includes(entryKey)) return rest();
      const window = layer ? pointsOf(layer.style.clipPath) : null;
      const now = latest.current;
      if (!window || !root.current || side.p !== 0 || fall.p !== 0) return;
      if (!worn) {
        // The ring it left behind lends its colours, and is not there meanwhile.
        const holder = elementOf(transition.motion.id, document.querySelector('.layers'));
        ring = holder?.parentElement?.querySelector<HTMLElement>('.otoczka') ?? null;
        const own = ring ? [...ring.querySelectorAll('[data-piece]:not([data-seen])')].map((piece) => getComputedStyle(piece).stroke) : [];
        worn = own.length === now.of ? own : coloursOf(now.who ?? '', now.hue, now.of);
        if (ring) ring.style.visibility = 'hidden';
      }
      const opening = transition.to.key === entryKey;
      canvas.draw({ window, alpha: opening ? 1 - smooth(router.progress(), 0.05, 0.33) : 0, colours: worn, seen: now.seen ?? [] });
    };
    follow();
    const offs = [router.onProgress(follow), router.subscribe(follow)];
    return () => {
      for (const off of offs) off();
      rest();
    };
  }, [entryKey, side, fall]);

  // With a keyboard: the arrows step, the space bar stops the time.
  const free = Boolean(onStop);
  useEffect(() => {
    if (!free) return;
    const key = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLElement && event.target.matches('input, textarea')) return;
      if (root.current?.closest('[inert]') || router.snapshot().nav.sheets.length) return;
      const now = latest.current;
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') now.onStep((stepped.current = event.key === 'ArrowRight' ? 1 : -1));
      else if (event.key === ' ' && !(event.target instanceof HTMLButtonElement)) now.onStop?.();
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [free]);

  const step = (by: 1 | -1) => {
    if (dragged.current || side.p !== 0 || fall.p !== 0) return void (dragged.current = false);
    stepped.current = by;
    onStep(by);
  };
  const frame = typeof document === 'undefined' ? null : document.querySelector('.frame');
  return (
    <div ref={root} className="s-show" data-held={held || undefined} data-plain={photo ? undefined : ''} {...barwa(hue)}>
      {stays ? <div className="s-stays" aria-hidden="true">{photo ? <Photo photo={photo} alt="" radius={0} /> : null}<i ref={dim} /></div> : null}
      <div ref={room} className="s-room" data-cut={comes} onPointerDown={start} onContextMenu={(event) => event.preventDefault()}>
        {panes.map((one) => (
          <div key={one.id} className="s-pane" data-at={one.at} data-plain={one.photo ? undefined : ''} aria-hidden={one.at === 'now' ? undefined : true} {...barwa(one.hue)}>
            {one.photo ? <Photo photo={one.photo} alt={one.at === 'now' ? one.text : ''} radius={0} /> : <div className="s-plain"><Nazwa as="h2" max={64} lines={6}>{one.text}</Nazwa></div>}
            {one.at === 'now' ? film : null}
          </div>
        ))}
        <i ref={dye} className="s-dye" />
        <button type="button" className="s-tap" data-side="back" aria-label={t('storyBack')} onClick={() => step(-1)} />
        <button type="button" className="s-tap" data-side="next" aria-label={t('storyNext')} onClick={() => step(1)} />
      </div>
      <header ref={top} className="s-head">
        <div className="s-bars" role="img" aria-label={t('storyPlace', { index: at + 1, count: of })}>
          {Array.from({ length: of }, (_, i) => <i key={i}><b key={i === at ? id : 'other'} ref={i === at ? line : undefined} style={{ transform: `scaleX(${i < at || (i === at && !line) ? 1 : 0})` }} /></i>)}
        </div>
        <div>
          {head}
          <span className="s-round">
            {extra}
            {onStop ? <button type="button" className="s-close" data-press="" aria-pressed={stopped} aria-label={n(stopped ? 'play' : 'stop')} onClick={onStop}><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d={stopped ? 'M5 2.6v12.8L15.4 9z' : 'M4.4 3h3v12h-3zM10.6 3h3v12h-3z'} fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg></button> : null}
            <button type="button" className="s-close" data-press="" aria-label={w.buttons.close} onClick={() => { feel('cofnij'); onClose(); }}><Icon name="close" size={20} weight={2.6} /></button>
          </span>
        </div>
      </header>
      <footer ref={low} className="s-low">
        {photo && text ? <p className="s-text">{tie(text)}</p> : null}
        {children}
        {spot ? <button type="button" className="s-way" data-press="" aria-label={n('wayTo', { name: spot.name })} onClick={() => { feel('rosnie'); void drop(); }}><Arrow />{n('way')}</button> : null}
      </footer>
      {frame ? createPortal(<canvas ref={sheet} className="s-ring" aria-hidden="true" />, frame) : null}
    </div>
  );
}
