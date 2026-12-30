import type { CSSProperties, ReactNode } from 'react';
import { fit, LINE, type Fitted } from '@/lib/letters';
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

function Lines({ small, wide = small, dot, className }: { small: Fitted; wide?: Fitted; dot?: 'i' | '.'; className?: string }) {
  const { lines } = small;
  const dotted = dot === 'i' ? lines.findIndex((line) => line.text.includes('i')) : dot ? lines.length - 1 : -1;
  return (
    <span className={`${w.lines} ${className ?? ''}`} style={{ '--fs': `${small.size.toFixed(2)}cqw`, '--fw': `${wide.size.toFixed(2)}cqw` } as CSSProperties}>
      {lines.map((line, i) => (
        <span
          key={i} className={w.line}
          style={{ '--h': `${(line.up + line.down).toFixed(3)}em`, '--t': `${(line.up - LINE.baseline).toFixed(3)}em`, '--st': `${line.stretch.toFixed(1)}%`, '--sw': `${(wide.lines[i] ?? line).stretch.toFixed(1)}%` } as CSSProperties}
        >
          <span>{i === dotted && dot ? <Dotted text={line.text} dot={dot} /> : line.text}{i < lines.length - 1 && ' '}</span>
        </span>
      ))}
    </span>
  );
}
const cutOf = ({ lines }: Fitted): string => lines.map((line) => line.text).join('\n');

/** A word as wide as its block. Sized on the server, no script and no jump. */
export function Word({ children, ratio, wide = ratio, lines, wideLines = lines, max, dot }: Props) {
  const text = children.trim();
  const small = fit(text, { ratio, lines, max });
  const big = fit(text, { ratio: wide, lines: wideLines, max });
  // Usually the same lines in two sizes. Only words cut in another way on a wide screen are written twice.
  const two = cutOf(small) !== cutOf(big);
  // Words cut into lines are read and copied as one sentence.
  const picture = two || Boolean(dot) || small.lines.length > 1;
  return (
    <span className={w.word}>
      {picture && <span className={w.say}>{text.replace(/\n/g, ' ')}</span>}
      <span aria-hidden={picture || undefined} className={w.show}>
        {two ? <><Lines small={small} dot={dot} className={w.small} /><Lines small={big} dot={dot} className={w.big} /></> : <Lines small={small} wide={big} dot={dot} />}
      </span>
    </span>
  );
}
