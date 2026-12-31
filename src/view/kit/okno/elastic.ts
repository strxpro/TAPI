/**
 * Things here are made of something soft: pressed they give way towards the finger, pulled sideways they stretch, let
 * go they swing back. Springs exist only while something is moving, so a grid of forty costs nothing at rest.
 */
import { useEffect, useMemo, useRef, type PointerEvent, type RefObject } from 'react';
import { calm, clamp, onDraw, rubber, Spring, SPRINGS } from '../../motion/spring';

interface Body {
  press: Spring;
  pull: Spring;
  lift: Spring;
  off(): void;
}
export interface ElasticOptions {
  disabled?: boolean;
  /** Where the finger went down, 0–1 of the element. */
  onDown?(at: { x: number; y: number }): void;
}
/** How far a thing can be pulled, px. */
const REACH = 26;

/**
 * Spread `props` on what is touched; `skin` is what bends, `art` what lies on it and lags behind (both optional
 * children of it). Scrolling stays with the browser: a finger that moves up or down lets go.
 */
export function useElastic<T extends HTMLElement>(skin: RefObject<T | null>, { disabled = false, onDown }: ElasticOptions = {}) {
  const body = useRef<Body | null>(null);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  useEffect(() => () => body.current?.off(), []);
  return useMemo(() => {
    const wakeUp = (el: T, x: number): Body => {
      if (body.current) return body.current;
      const press = new Spring(0, SPRINGS.press);
      const pull = new Spring(0, SPRINGS.release);
      const lift = new Spring(0, SPRINGS.release);
      const { offsetWidth: w } = el;
      const art = el.querySelector<HTMLElement>('[data-art]');
      const off = onDraw(() => {
        const long = Math.abs(pull.p) / w;
        const scale = 1 - 0.032 * press.p;
        // Pulled to the right it grows to the right: the far edge stays where it is.
        el.style.transform = `translate(${(pull.p / 2).toFixed(2)}px,${lift.p.toFixed(2)}px) scale(${(scale * (1 + long)).toFixed(5)},${(scale * (1 - long * 0.45)).toFixed(5)})`;
        if (art) art.style.transform = `translate(${(pull.p * 0.42).toFixed(2)}px,${(lift.p * 0.5 - press.p * 3).toFixed(2)}px) scale(${(1 + press.p * 0.045).toFixed(4)})`;
        if (!start.current && press.still && pull.still && lift.still) body.current?.off();
      });
      el.style.transformOrigin = `${x}px 60%`;
      body.current = {
        press, pull, lift,
        off() {
          off();
          [press, pull, lift].forEach((spring) => spring.stop());
          el.style.transform = '';
          if (art) art.style.transform = '';
          body.current = null;
        },
      };
      return body.current;
    };
    const drop = (event: PointerEvent) => {
      if (start.current?.id !== event.pointerId) return;
      start.current = null;
      const now = body.current;
      if (!now) return;
      now.press.tune(SPRINGS.release).to(0);
      now.pull.to(0);
      now.lift.to(0);
    };
    return {
      onPointerDown(event: PointerEvent) {
        const el = skin.current;
        if (disabled || calm() || !el || !event.isPrimary || event.button) return;
        const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
        const at = { x: clamp((event.clientX - left) / width, 0, 1), y: clamp((event.clientY - top) / height, 0, 1) };
        start.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
        const now = wakeUp(el, at.x * width);
        now.press.tune(SPRINGS.press).to(1);
        onDown?.(at);
      },
      onPointerMove(event: PointerEvent) {
        const from = start.current;
        if (!from || from.id !== event.pointerId || !body.current) return;
        body.current.pull.set(rubber(event.clientX - from.x, REACH));
        body.current.lift.set(rubber(event.clientY - from.y, REACH * 0.4));
      },
      onPointerUp: drop,
      onPointerCancel: drop,
      onPointerLeave: drop,
    };
  }, [skin, disabled, onDown]);
}
