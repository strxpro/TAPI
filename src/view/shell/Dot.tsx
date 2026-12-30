/** The ball under the thumb: the only thing in the app that is always vermilion, and the only one that is always round. */
import { useEffect, useRef, useState } from 'react';
import { feel } from '../feel/feel';
import { onDraw, Spring, type Feel } from '../motion/spring';

const DOWN: Feel = { k: 520, c: 24 };
const UP: Feel = { k: 520, c: 13 };

interface Props {
  word: string;
  on: boolean;
  bounce: number;
  onPress: () => void;
  onTouch: () => void;
}

export function Dot({ word, on, bounce, onPress, onTouch }: Props) {
  const button = useRef<HTMLButtonElement>(null);
  const [{ x, y }] = useState(() => ({ x: new Spring(1, UP), y: new Spring(1, UP) }));

  useEffect(
    () =>
      onDraw(() => {
        if (button.current) button.current.style.transform = x.still && y.still && x.p === 1 && y.p === 1 ? '' : `scale(${x.p},${y.p})`;
      }),
    [x, y],
  );
  useEffect(() => {
    if (!bounce) return;
    x.tune(UP).to(1).kick(3.1);
    y.tune(UP).to(1).kick(-4.4);
  }, [bounce, x, y]);

  const down = () => {
    feel('ugiecie', 1.6);
    onTouch();
    x.tune(DOWN).to(1.1);
    y.tune(DOWN).to(0.84);
  };
  const up = () => {
    x.tune(UP).to(1);
    y.tune(UP).to(1);
  };
  return (
    <button
      ref={button}
      type="button"
      className="dot"
      data-tone="action"
      aria-current={on ? 'page' : undefined}
      onPointerDown={down}
      onPointerUp={up}
      onPointerLeave={up}
      onPointerCancel={up}
      onClick={() => {
        feel('zatrzask');
        onPress();
      }}
    >
      {word}
    </button>
  );
}
