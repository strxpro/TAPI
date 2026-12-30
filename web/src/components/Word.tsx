import type { CSSProperties, ReactNode } from 'react';
import { fit, LINE, type FitBox } from '@/lib/letters';
import w from '@/styles/word.module.css';

interface Props {
  children: string;
  /** Shape of the place on a phone: width divided by height. */
  ratio: number;
  /** The same from 768 px up, when the block has another shape there. */
  wide?: number;
  lines?: number;
  wideLines?: number;
  max?: number;
  /** The vermilion dot rests here: over the first "i" of the word, or instead of its last full stop. */
  dot?: 'i' | '.';
}

function Dotted({ text, dot }: { text: string; dot: 'i' | '.' }): ReactNode {
  const at = dot === 'i' ? text.search(/i/) : text.lastIndexOf('.');
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <span className={dot === 'i' ? w.stem : w.stop}>{dot === 'i' ? 'ı' : ''}<span data-seat="" /></span>
      {text.slice(at + 1)}
    </>
  );
}

function Lines({ text, box, dot, className }: { text: string; box: FitBox; dot?: 'i' | '.'; className?: string }) {
  const { size, lines } = fit(text, box);
  const dotted = dot === 'i' ? lines.findIndex((line) => line.text.includes('i')) : dot ? lines.length - 1 : -1;
  return (
    <span className={`${w.lines} ${className ?? ''}`} style={{ '--fs': `${size.toFixed(2)}cqw` } as CSSProperties}>
      {lines.map((line, i) => (
        <span key={i} className={w.line} style={{ '--h': `${(line.up + line.down).toFixed(3)}em`, '--t': `${(line.up - LINE.baseline).toFixed(3)}em`, '--st': `${line.stretch.toFixed(1)}%` } as CSSProperties}>
          <span>{i === dotted && dot ? <Dotted text={line.text} dot={dot} /> : line.text}{i < lines.length - 1 && ' '}</span>
        </span>
      ))}
    </span>
  );
}

/** A word as wide as its block. Sized on the server, no script and no jump. */
export function Word({ children, ratio, wide, lines, wideLines, max, dot }: Props) {
  const text = children.trim();
  const two = wide !== undefined && (wide !== ratio || wideLines !== lines);
  const plain = text.replace(/\n/g, ' ');
  const hidden = Boolean(dot) || two;
  return (
    <span className={w.word}>
      {hidden && <span className={w.say}>{plain}</span>}
      <span aria-hidden={hidden || undefined} className={w.show}>
        <Lines text={text} box={{ ratio, lines, max }} dot={dot} className={two ? w.small : undefined} />
        {two && <Lines text={text} box={{ ratio: wide, lines: wideLines ?? lines, max }} dot={dot} className={w.big} />}
      </span>
    </span>
  );
}
