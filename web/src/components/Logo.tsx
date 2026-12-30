const SPRING = '0.62s';

/** The owner's logo: five strokes of one thick line and a pin for the dot. `drawn` = it writes itself. */
export function Logo({ drawn = false, start = 0 }: { drawn?: boolean; start?: number }) {
  const stroke = (at: number, long: number) => (drawn ? { 'data-line': '', style: { '--wait': `${(start + at).toFixed(2)}s`, '--long': `${long}s` } as React.CSSProperties } : {});
  return (
    <svg viewBox="4 -5 142 70" fill="none" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="9" strokeLinecap="round">
        <path pathLength="100" d="M20 8V38c0 7 4 10 10 10" {...stroke(0.06, 0.46)} />
        <path pathLength="100" d="M10 20H31" {...stroke(0.36, 0.28)} />
        <circle pathLength="100" cx="55" cy="37" r="11" {...stroke(0.26, 0.62)} />
        <path pathLength="100" d="M66 27V48" {...stroke(0.58, 0.3)} />
        <circle pathLength="100" cx="99" cy="37" r="11" {...stroke(0.48, 0.62)} />
        <path pathLength="100" d="M88 27V60" {...stroke(0.8, 0.34)} />
        <path pathLength="100" d="M133 30V48" {...stroke(0.92, 0.3)} />
      </g>
      <g {...(drawn ? { 'data-drop': '', style: { '--wait': `${start + 1.12}s`, animationDuration: SPRING } as React.CSSProperties } : {})}>
        <path d="M133 -1a11 11 0 0111 11c0 7.6-11 12-11 12s-11-4.4-11-12a11 11 0 0111-11z" fill="var(--acc)" />
        <circle cx="133" cy="10" r="4.6" fill="var(--paper)" />
      </g>
    </svg>
  );
}
