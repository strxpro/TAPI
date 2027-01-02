import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { onBack } from '../feel/bridge';
import { feel } from '../feel/feel';
import type { Box } from '../motion/body';
import { move } from '../motion/lift';
import { calm, clamp, lerp, onDraw, Spring, SPRINGS } from '../motion/spring';
import { Stretch } from '../motion/stretch';
import { barwa, type Barwa } from '../theme/tokens';
import { CloseButton } from './Button';
import { InsideContext, ScrollContext } from './context';
import { watchSize } from './okno/watch';

/** What was touched last: a sheet comes out of it without a word from the one who opens it. */
let touched: { el: Element; at: number } | null = null;
if (typeof document !== 'undefined')
  document.addEventListener('click', (event) => {
    const el = event.target instanceof Element ? event.target.closest('button, a, [data-press]') : null;
    if (el) touched = { el, at: performance.now() };
  }, true);
/** A slow server may answer after this long and the sheet still comes out of the button that asked. */
const FRESH_MS = 6000;

export interface ArkuszProps {
  open: boolean;
  /** Asked for by the cross, a pull down, a touch beside it, Escape and the back button of the phone. */
  onClose(): void;
  /** The heading. Without it give a `label`. */
  title?: string;
  label?: string;
  children: ReactNode;
  /** The thing it comes out of. By itself: what was touched last. */
  from?: Element | null;
  /** The colour of the place inside. */
  hue?: Barwa;
}

const CORNER = 30;
/** The eye sees the sheet first and its words a moment later. */
const words = (lead: number) => clamp((lead - 0.35) / 0.55, 0, 1);
/** The second tap of an eager double tap falls on the shade: not a wish to close. */
const EAGER_MS = 260;
const PULL = { px: 90, speed: 0.6 } as const;

/** A sheet for one small thing. It is pulled like rubber out of what was touched, stands over the bar and goes back the same way. */
export function Arkusz(props: ArkuszProps) {
  const [here, setHere] = useState(props.open);
  if (props.open && !here) setHere(true);
  const [host, setHost] = useState<Element | null>(null);
  const place = useCallback((el: HTMLElement | null) => {
    if (el) setHost(el.closest('.frame') ?? document.body);
  }, []);
  if (!here) return null;
  return host ? createPortal(<Sheet {...props} onGone={() => setHere(false)} />, host) : <i ref={place} hidden />;
}

function Sheet({ open, onClose, onGone, title, label, children, from, hue }: ArkuszProps & { onGone(): void }) {
  const root = useRef<HTMLDivElement>(null);
  const skin = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLElement>(null);
  const pane = useRef<HTMLElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const head = useId();
  const [pull] = useState(() => new Spring(0, SPRINGS.page));
  const rubber = useRef<Stretch | null>(null);
  const opened = useRef(performance.now());
  // What it showed stays while it goes away, even if the page has already forgotten it.
  const kept = useRef(children);
  if (open) kept.current = children;
  const close = useRef(onClose);
  close.current = onClose;
  const gone = useRef(onGone);
  gone.current = onGone;

  useLayoutEffect(() => {
    const [r, s, p, sheet] = [root.current, skin.current, pane.current, paper.current];
    if (!r || !s || !p || !sheet) return;
    const source = from ?? (touched && performance.now() - touched.at < FRESH_MS ? touched.el : null);
    let last: Box = { x: r.clientWidth / 2 - 22, y: r.clientHeight - 150, w: 44, h: 46 };
    const box = (): Box => {
      const rect = source?.isConnected ? source.getBoundingClientRect() : null;
      if (!rect?.width) return last;
      const frame = r.getBoundingClientRect();
      return (last = { x: rect.x - frame.x, y: rect.y - frame.y, w: rect.width, h: rect.height });
    };
    let goal = { box: { x: 10, y: 0, w: 10, h: 10 }, corner: CORNER };
    const size = () => {
      goal = { box: { x: p.offsetLeft, y: p.offsetTop, w: p.offsetWidth, h: p.offsetHeight }, corner: CORNER };
    };
    size();
    const start = box();
    p.style.opacity = '0';
    const skinned: Stretch = new Stretch(sheet, {
      from: (): Box => (skinned.isOpen ? start : box()),
      to: () => goal,
      each(lead) {
        const k = words(lead);
        p.style.opacity = k.toFixed(3);
        move(p, k < 1 ? `translateY(${lerp(26, 0, k).toFixed(1)}px)` : 'none');
      },
      stands(still) {
        if (!still) size();
        p.toggleAttribute('data-stands', still);
      },
    });
    rubber.current = skinned;
    const offSize = watchSize(p, () => {
      size();
      skinned.stir();
    });
    const offPull = onDraw(() => {
      move(s, pull.p ? `translateY(${pull.p.toFixed(1)}px)` : 'none');
    });
    const offBack = onBack(() => close.current());
    // What is said now stands at the top: at the bottom it would cover the button of the sheet.
    const page = document.documentElement;
    page.dataset.arkusz = String(Number(page.dataset.arkusz ?? 0) + 1);
    const before = document.activeElement;
    return () => {
      offSize();
      offPull();
      offBack();
      pull.stop();
      skinned.end();
      const left = Number(page.dataset.arkusz) - 1;
      if (left > 0) page.dataset.arkusz = String(left);
      else delete page.dataset.arkusz;
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    };
    // The thing it came out of is read once, when it opens.
  }, [pull]);

  useLayoutEffect(() => {
    const skinned = rubber.current;
    if (!skinned) return;
    let alive = true;
    if (open) {
      opened.current = performance.now();
      feel('rosnie');
      void skinned.open(calm());
      const p = pane.current;
      if (p && !p.contains(document.activeElement)) {
        (p.querySelector<HTMLElement>('[data-autofocus]') ?? p).focus({ preventScroll: true });
      }
    } else {
      feel('zatrzask');
      pull.tune(SPRINGS.page).to(0);
      void skinned.close().then((done) => done && alive && gone.current());
    }
    return () => void (alive = false);
  }, [open, pull]);

  /** A pull down closes it, but only from the top of what it holds. */
  useEffect(() => {
    const el = skin.current;
    const list = inner.current;
    if (!el || !list) return;
    let on = false;
    let locked = false;
    let at = { x: 0, y: 0, last: 0, time: 0, v: 0 };
    const start = (e: TouchEvent) => {
      const touch = e.touches[0];
      const target = e.target as Element;
      on = Boolean(touch) && e.touches.length === 1 && list.scrollTop <= 0 && !target.closest('textarea, input, [data-own], [role=slider]');
      locked = false;
      if (touch) at = { x: touch.clientX, y: touch.clientY, last: touch.clientY, time: e.timeStamp, v: 0 };
    };
    const drag = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (!on || !touch) return;
      const down = touch.clientY - at.y;
      const aside = Math.abs(touch.clientX - at.x);
      if (!locked) {
        if (Math.abs(down) < 6 && aside < 6) return;
        if (down < 0 || aside > down) return void (on = false);
        locked = true;
      }
      if (e.cancelable) e.preventDefault();
      at.v = (touch.clientY - at.last) / Math.max(1, e.timeStamp - at.time);
      at.last = touch.clientY;
      at.time = e.timeStamp;
      pull.set(Math.max(0, down));
    };
    const end = () => {
      if (!on) return;
      on = false;
      if (!locked) return;
      if (pull.p > PULL.px || at.v > PULL.speed) close.current();
      else pull.tune(SPRINGS.pop).to(0);
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', drag, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', drag);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
    };
  }, [pull]);

  return (
    <div
      ref={root}
      className="arkusz"
      data-open={open || undefined}
      {...(hue !== undefined && barwa(hue))}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Escape') return onClose();
        if (event.key !== 'Tab' || !pane.current) return;
        // The focus goes round inside.
        const all = [...pane.current.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input, textarea, [tabindex="0"]')].filter((el) => el.offsetParent && el.tabIndex >= 0);
        const [first, last] = [all[0], all.at(-1)];
        const now = document.activeElement;
        if (event.shiftKey ? now === first || now === pane.current : now === last) {
          event.preventDefault();
          (event.shiftKey ? last : first)?.focus();
        }
      }}
    >
      <div className="arkusz-shade" aria-hidden="true" onClick={() => performance.now() - opened.current > EAGER_MS && onClose()} />
      <div ref={skin} className="arkusz-skin">
        <i ref={paper} className="arkusz-paper" aria-hidden="true" />
        <section ref={pane} className="arkusz-pane" role="dialog" aria-modal="true" aria-label={title ? undefined : label} aria-labelledby={title ? head : undefined} tabIndex={-1} inert={!open}>
          <div ref={inner} className="arkusz-in">
            {title ? <h2 id={head}>{title}</h2> : null}
            <ScrollContext value>
              <InsideContext value={false}>{kept.current}</InsideContext>
            </ScrollContext>
          </div>
          <CloseButton onPress={onClose} />
        </section>
      </div>
    </div>
  );
}
