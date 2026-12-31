/** A sheet that is one field of colour from edge to edge, with one thing in the middle of it. Shared with the sheets of a venue. */
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { paint, type Barwa } from '../../theme';
import './pole.css';

export function Pole({ hue, className, children }: { hue: Barwa; className?: string; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  // The paper of a sheet belongs to the shell: it only takes the colour of what lies on it.
  useLayoutEffect(() => {
    const lift = root.current?.closest<HTMLElement>('.sheet-lift');
    if (!lift) return;
    paint(lift, hue);
    return () => void delete lift.dataset.hue;
  }, [hue]);
  return <div ref={root} className={`pole ${className ?? ''}`}>{children}</div>;
}

/** Letters written straight on the colour. The field grows with them and says its name only to a screen reader. */
export function Written({ label, value, onChange, example, max, wrong, id, ...rest }: {
  label: string; value: string; onChange(value: string): void; example?: string; max: number; wrong?: string | undefined; id?: string;
  autoComplete?: string; autoCapitalize?: string; autoFocus?: boolean; name?: string; enterKeyHint?: 'done' | 'next'; disabled?: boolean;
}) {
  const long = (value || example || '').length;
  return (
    <span className="pole-word" data-long={long > 26 ? 2 : long > 13 ? 1 : 0} data-wrong={wrong ? '' : undefined}>
      <i aria-hidden="true">{value || example || '\u200b'}</i>
      <textarea {...rest} id={id} aria-label={label} aria-invalid={wrong ? true : undefined} rows={1} value={value} placeholder={example} maxLength={max}
        onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); } }}
        onChange={(event) => onChange(event.target.value.replace(/\n/g, ' '))} />
    </span>
  );
}
