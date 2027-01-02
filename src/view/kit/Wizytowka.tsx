import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react';
import type { VenueKind } from '../api/contract';
import { feel } from '../feel/feel';
import { useT } from '../i18n/core';
import { useDrag } from '../motion/gestures';
import { move } from '../motion/lift';
import { calm, clamp, onDraw, Spring, SPRINGS } from '../motion/spring';
import { barwa, hueFor, type Barwa } from '../theme/tokens';
import { IconButton } from './Button';
import { copy } from './copy';
import { Icon, type IconName } from './icons';
import type { OfPlace } from './znak/znak';
import { ZnakLokalu } from './znak/ZnakLokalu';
import { fitName } from './okno/measure';
import type { Picture } from './okno/picture';
import { watchSize } from './okno/watch';
import { pressOf, type Press } from './press';
import { Rzecz } from './Rzecz';
import { useAct } from './act';
import { shake } from './Button';

export interface Karta {
  id: string;
  name: string;
  /** "Pizzeria" */
  what: string;
  /** "ul. Józefa 17" */
  street: string;
  picture?: Picture;
  /** Its logo is on both sides; without one it is the first letter of the name. */
  logo?: OfPlace['logo'];
  kind?: VenueKind;
  hue: Barwa;
  /** As it is written: "12 345 67 89". Without it the back shows the address in its place. */
  phone?: string | null;
}
export interface KartaAct {
  id: string;
  icon: IconName;
  /** One word: "Trasa", "Strona", "Wejdź". Only what really works for this place. */
  name: string;
  onPress(press: Press): void;
}
export interface WizytowkaActs {
  onCall?(card: Karta): void;
  /** Up to three. */
  acts?(card: Karta): readonly KartaAct[];
  /** Hands the contact to the phone. */
  onSave?(card: Karta): unknown;
}

/** Width of the name on the front, px; its letters fill it. */
const NAME = 190;
/** The sign stands in the strip that looks out of the box, so the cards behind show it too. */
const SIGN = 32;
const signOf = ({ id, name, kind, hue, logo }: Karta): OfPlace => ({ id, name, hue: hueFor(hue), ...(kind && { kind }), ...(logo && { logo }) });

function Front({ card, high }: { card: Karta; high: number }) {
  const lines = fitName(card.name, NAME, { max: high < 200 ? 29 : 33, lines: 2 });
  const last = lines.length - 1;
  return (
    <div className="karta-front">
      <h3 aria-label={card.name}>{lines.map(({ text, size }, i) => <span key={i} aria-hidden="true" style={{ fontSize: size }}>{i < last ? `${text} ` : text}</span>)}</h3>
      <p>{card.what}<br />{card.street}</p>
      <span className="karta-sign"><ZnakLokalu venue={signOf(card)} size={SIGN} /></span>
      <span className="karta-thing"><Rzecz picture={card.picture ?? null} {...(card.kind && { kind: card.kind })} size={Math.min(170, high - SIGN - 30)} /></span>
    </div>
  );
}

function Back({ card, onCall, acts, onSave }: { card: Karta } & WizytowkaActs) {
  const t = useT(copy);
  const save = useAct(() => onSave?.(card), { net: false, done: t('savedContact'), busy: t('saveContact') });
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (save.state === 'fail') shake(button.current);
  }, [save.state]);
  return (
    <div className="karta-back">
      <span className="karta-sign"><ZnakLokalu venue={signOf(card)} size={SIGN} /></span>
      {card.phone ? (
        <button type="button" className="karta-phone" data-press="" data-real="" onClick={() => {
          feel('dotyk');
          onCall?.(card);
        }}>{card.phone}</button>
      ) : <p className="karta-phone" data-street="">{card.street}</p>}
      <div className="karta-acts">
        {acts?.(card).slice(0, 3).map(({ id, icon, name, onPress }) => (
          <button key={id} type="button" data-press="" data-real="" onClick={(event) => {
            feel('dotyk');
            onPress(pressOf(event, event.currentTarget));
          }}>
            <Icon name={icon} size={23} weight={2.1} />
            <b>{name}</b>
          </button>
        ))}
      </div>
      {onSave ? (
        <button ref={button} type="button" className="karta-save" data-press="" data-real="" data-s={save.state === 'idle' ? undefined : save.state} {...(save.state === 'done' && barwa(156))} onClick={() => void save.run()}>
          <Icon name={save.state === 'done' ? 'check' : save.state === 'fail' ? 'undo' : 'plus'} size={20} weight={2.6} />
          <span aria-live="polite">{save.words ?? t('saveContact')}</span>
        </button>
      ) : null}
    </div>
  );
}

export interface TaliaHandle {
  /** Turns the top card to its back. */
  turn(): void;
}
export interface TaliaProps extends WizytowkaActs {
  cards: readonly Karta[];
  label: string;
  /** Under the deck, between the two arrows: "Firmy podają te dane same". */
  note?: ReactNode;
  /** How much of the three cards behind looks out, px each. */
  peek?: number;
  /** Which card lies on top. */
  onTop?(id: string): void;
  ref?: Ref<TaliaHandle>;
}

const SHAPE = 0.645;
const LEAST = 178;
/** A throw has let go of the card by then, and the next one is on top. */
const THROW_MS = 240;

/** A box of business cards. A tap turns the top one over, a throw puts it at the back; those behind it can be tapped too. */
export function Talia({ cards, label, note, peek = 46, onTop, onCall, acts, onSave, ref }: TaliaProps) {
  const t = useT(copy);
  const n = cards.length;
  const deck = useRef<HTMLDivElement>(null);
  const nodes = useRef(new Map<string, HTMLElement>());
  const [top, setTop] = useState(0);
  const [back, setBack] = useState(false);
  const [wide, setWide] = useState(350);
  const high = Math.max(LEAST, Math.round(wide * SHAPE));
  const [springs] = useState(() => ({ flip: new Spring(0, SPRINGS.soft), go: new Spring(0, SPRINGS.swipe), x: new Spring(0, SPRINGS.swipe), hint: new Spring(0, SPRINGS.hop) }));
  const under = Math.min(3, n - 1);
  const at = clamp(top, 0, Math.max(0, n - 1));
  const latest = useRef({ at, n, wide, peek, under, cards });
  latest.current = { at, n, wide, peek, under, cards };
  const was = useRef('');
  const draw = useCallback(() => {
    const { at: now, n: all, wide: w, peek: step, under: behind, cards: list } = latest.current;
    const { flip, go, x, hint } = springs;
    const key = [now, all, w, step, flip.p.toFixed(4), go.p.toFixed(4), x.p.toFixed(2), hint.p.toFixed(3)].join();
    if (key === was.current) return;
    was.current = key;
    const g = clamp(go.p, 0, 1);
    const turn = flip.p * 180 + hint.p;
    list.forEach(({ id }, i) => {
      const node = nodes.current.get(id);
      if (!node) return;
      const place = (i - now + all) % all;
      const seen = place <= behind + 1 && place < 5;
      node.style.visibility = seen ? 'visible' : 'hidden';
      if (!seen) return;
      node.style.zIndex = String(20 - place);
      if (!place) {
        move(node, `translate(${x.p.toFixed(2)}px, ${(behind * step + Math.abs(x.p) * 0.06).toFixed(2)}px) rotate(${(x.p * 0.045).toFixed(2)}deg) rotateX(${(Math.sin(flip.p * Math.PI) * 9).toFixed(2)}deg) rotateY(${turn.toFixed(2)}deg)`);
        node.style.opacity = '1';
      } else {
        const q = Math.max(0, place - g);
        move(node, `translate(0px, ${((behind - Math.min(behind, q)) * step).toFixed(2)}px) scale(${(1 - 0.035 * q).toFixed(4)})`);
        node.style.opacity = place === behind + 1 ? g.toFixed(3) : '1';
      }
    });
  }, [springs]);
  useLayoutEffect(() => {
    const off = onDraw(draw);
    const el = deck.current;
    if (el) setWide(el.clientWidth);
    const offSize = el ? watchSize(el, ({ w }) => setWide(w)) : undefined;
    return () => {
      off();
      offSize?.();
      Object.values(springs).forEach((spring) => spring.stop());
    };
  }, [draw, springs]);
  useLayoutEffect(() => {
    was.current = '';
    draw();
  });
  const told = useRef(onTop);
  told.current = onTop;
  const topId = cards[at]?.id;
  useEffect(() => {
    if (topId) told.current?.(topId);
  }, [topId]);

  const turnTo = useCallback((next: boolean) => {
    setBack(next);
    springs.flip.tune(SPRINGS.soft).to(next ? 1 : 0);
  }, [springs]);
  useImperativeHandle(ref, () => ({ turn: () => turnTo(true) }), [turnTo]);
  // The first time it is seen the top card lifts one side: it can be turned.
  useEffect(() => {
    const el = deck.current;
    if (!el || calm()) return;
    let timer = 0;
    const eye = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      eye.disconnect();
      timer = window.setTimeout(() => springs.hint.to(0, 260), 350);
    }, { threshold: 0.7 });
    eye.observe(el);
    return () => {
      eye.disconnect();
      clearTimeout(timer);
    };
  }, [springs]);

  const moving = useRef(false);
  const step = useCallback((dir: 1 | -1, velocity = 0) => {
    if (latest.current.n < 2 || moving.current) return;
    const { flip, go, x } = springs;
    feel('zatrzask');
    setBack(false);
    flip.tune(SPRINGS.page).to(0);
    const { n: all, wide: w } = latest.current;
    if (dir < 0) {
      x.set(-w * 1.25);
      go.set(1);
      setTop((now) => (now - 1 + all) % all);
      x.tune(SPRINGS.swipe).to(0);
      return void go.tune(SPRINGS.swipe).to(0);
    }
    moving.current = true;
    go.tune(SPRINGS.swipe).to(1);
    x.tune(SPRINGS.swipe).to((x.p > 0 ? 1 : -1) * w * 1.35, velocity);
    window.setTimeout(() => {
      moving.current = false;
      x.set(0);
      go.set(0);
      flip.set(0);
      setTop((now) => (now + 1) % all);
    }, calm() ? 30 : THROW_MS);
  }, [springs]);
  const from = useRef(0);
  const drag = useDrag({
    axis: 'x',
    slop: 8,
    disabled: n < 2,
    onStart: () => (moving.current ? false : void (from.current = springs.x.p)),
    onMove({ dx }) {
      const x = from.current + dx;
      springs.x.set(x);
      springs.go.set(clamp(Math.abs(x) / wide, 0, 1));
    },
    onEnd({ vx, cancelled }) {
      if (!cancelled && (Math.abs(springs.x.p) > wide * 0.3 || Math.abs(vx) > 500)) return step(1, vx);
      springs.x.tune(SPRINGS.pop).to(0);
      springs.go.tune(SPRINGS.swipe).to(0);
    },
  });
  const flipTop = () => {
    feel('wybor');
    turnTo(!back);
  };
  /** The card behind comes to the top: those over it fly away one after another. */
  const bring = (place: number) => {
    let left = place;
    const next = () => {
      if (left-- <= 0) return;
      step(1);
      window.setTimeout(next, THROW_MS + 30);
    };
    next();
  };
  const keys = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    step(event.key === 'ArrowRight' ? 1 : -1);
  };
  if (!n) return null;
  return (
    <div className="talia" role="group" aria-label={label} onKeyDown={keys}>
      <div ref={deck} className="talia-deck" style={{ height: under * peek + high, ...drag.style }} onPointerDown={drag.onPointerDown}>
        {cards.map((card, i) => {
          const place = (i - at + n) % n;
          // Far ones are only names in the box: nothing of them is drawn.
          if (place > 4 && place < n - 1) return null;
          const first = place === 0;
          return (
            <article
              key={card.id}
              ref={(el) => void (el ? nodes.current.set(card.id, el) : nodes.current.delete(card.id))}
              className="karta"
              {...barwa(card.hue)}
              style={{ height: high }}
              aria-label={card.name}
              aria-hidden={!first || undefined}
              data-far={place > 1 || undefined}
              onClick={(event) => {
                if ((event.target as Element).closest('[data-real]')) return;
                if (first) flipTop();
                else bring(place);
              }}
            >
              <div inert={first ? back : undefined}><Front card={card} high={high} /></div>
              <div inert={!first || !back}>{place < 2 || place === n - 1 ? <Back card={card} {...(onCall && { onCall })} {...(acts && { acts })} {...(onSave && { onSave })} /> : null}</div>
            </article>
          );
        })}
      </div>
      <div className="talia-foot">
        <IconButton icon="back" label={t('earlier')} onPress={() => step(-1)} disabled={n < 2} />
        <button type="button" className="talia-turn" data-press="" onClick={flipTop}>
          <b aria-live="polite">{t('ofAll', { n: at + 1, all: n })}</b>
          <small>{note ?? t('turn')}</small>
        </button>
        <IconButton icon="next" label={t('later')} onPress={() => step(1)} disabled={n < 2} />
      </div>
    </div>
  );
}
