import type { CSSProperties } from 'react';

const at = (wait: number, long?: number) => ({ '--wait': `${wait}s`, ...(long ? { '--long': `${long}s` } : {}) }) as CSSProperties;

/** The owner's drawing of a day: a dashed way from a dot, past a pin and a ticked box, to the end. */
export function Route() {
  return (
    <svg viewBox="8 20 204 82" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 96h194" pathLength="100" stroke="var(--hair)" strokeWidth="1.5" data-line="" style={at(0.1, 0.6)} />
      <path d="M26 78C58 78 52 40 84 40s26 34 58 34 30-40 54-40" stroke="var(--acct)" strokeWidth="1.8" strokeDasharray="6 7" opacity="0.5" data-rise="" style={at(0.3)} />
      <g data-pop="" style={at(0.35)}><circle cx="26" cy="78" r="7.5" fill="var(--acct)" /><circle cx="26" cy="78" r="14" stroke="var(--acct)" strokeWidth="1.2" opacity="0.35" /></g>
      <g data-drop="" style={at(0.75)}><path d="M84 53s9-7.6 9-13.4a9 9 0 10-18 0C75 45.4 84 53 84 53z" fill="var(--paper)" stroke="var(--ink)" strokeWidth="1.9" /><circle cx="84" cy="39" r="3" fill="var(--accl)" /></g>
      <g data-pop="" style={at(1.05)}><rect x="130" y="62" width="24" height="24" rx="7" fill="var(--paper)" stroke="var(--ink)" strokeWidth="1.8" /><path d="M136 74l4.4 4.4 8-8" stroke="var(--acct)" strokeWidth="2.2" /></g>
      <g data-pop="" style={at(1.3)}><circle cx="196" cy="34" r="13" fill="var(--soft)" /><path d="M190 34l4.6 4.6L203 30" stroke="var(--acct)" strokeWidth="2.4" /></g>
    </svg>
  );
}

const GROUND = 236;
const CASTLE = 'M-40 20V-12h13v32M-40 -12l6.5-14 6.5 14M-27 0h30v20M3 20V-20h12v40M3 -20c0-7 4-8 6-14 2 6 6 7 6 14M15 2h24v18M39 20V-8h-10v10M29 -8l5-9 5 9M-19 20v-8a4 4 0 018 0v8M21 9v4M27 9v4M-34 -4v5M9 -11v6';
const HALL = 'M-26 12V-4h52v16M-26 -4l5-7h42l5 7M-17 12V4a4 4 0 018 0v8M-4 12V4a4 4 0 018 0v8M9 12V4a4 4 0 018 0v8';
const CHURCH = 'M-13 22V-22h12v44M-13 -22l2-9h2l2-15 2 15h2l2 9M1 22V-12h11v34M1 -12c0-6 3-6 3-10h5c0 4 3 4 3 10M-1 4h2M-9 -14v5M-5 -14v5M6 -4v5';

/** The splash of the app grown to a horizon: Kraków in one line, the shop with a code in its window, the way to it. */
export function Skyline() {
  const thin = { vectorEffect: 'non-scaling-stroke' } as const;
  return (
    <svg viewBox="0 0 1440 240" fill="none" stroke="var(--ink)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" preserveAspectRatio="xMinYMax meet">
      <path d={`M-900 ${GROUND}H2600`} stroke="var(--ink)" opacity="0.28" pathLength="100" data-line="" style={at(0.1, 1.5)} />
      {/* Every landmark stands on the ground: the last number of its transform is its lowest line. */}
      <g data-rise="" style={at(0.35)} opacity="0.85">
        <path transform={`translate(150 ${GROUND - 20 * 3.1}) scale(3.1)`} d={CASTLE} style={thin} />
      </g>
      <g data-rise="" style={at(0.55)} opacity="0.85">
        <path transform={`translate(352 ${GROUND - 22 * 3.2}) scale(3.2)`} d={CHURCH} style={thin} />
        <path transform={`translate(488 ${GROUND - 12 * 2.7}) scale(2.7)`} d={HALL} style={thin} />
      </g>
      <g data-rise="" style={at(0.75)}><g transform={`translate(592 ${GROUND - 100 * 1.36}) scale(1.36)`}>
        <path d="M32 100V52h60v48M68 100V70h18v30" style={thin} />
        <path d="M25 52l9-15h56l9 15zM34 52V37M52 52V37M70 52V37M88 52V37" stroke="var(--acct)" style={thin} />
        <g fill="var(--acct)" stroke="none"><rect x="41.4" y="65.4" width="4.6" height="4.6" rx="1.1" /><rect x="49.2" y="65.4" width="4.6" height="4.6" rx="1.1" /><rect x="41.4" y="73.2" width="4.6" height="4.6" rx="1.1" /><rect x="49.6" y="73.6" width="3.2" height="3.2" rx="0.9" opacity="0.6" /></g>
        <rect x="38" y="62" width="19" height="19" rx="3.4" stroke="var(--acct)" style={thin} />
      </g></g>
      <path d="M735 190c34 0 26-74 62-82" stroke="var(--acct)" strokeDasharray="5 7" opacity="0.7" data-rise="" style={at(1)} />
      <g data-drop="" style={at(1.15)}>
        <path d="M812 128s21-17.6 21-31.200a21 21 0 10-42 0C791 110.400 812 128 812 128z" fill="var(--paper)" strokeWidth="1.8" /><circle cx="812" cy="95" r="7" fill="var(--acct)" stroke="none" />
      </g>
    </svg>
  );
}

/** The welcome drawing of the owner's „TAPI dla Firm”: a card that is scanned, a guest on the way, numbers that grow. */
export function Firm() {
  return (
    <svg viewBox="0 0 238 172" fill="none" aria-hidden="true">
      <g data-rise="" style={at(0.1)}>
        <rect x="26" y="26" width="86" height="112" rx="16" fill="var(--surf)" stroke="var(--acct)" strokeWidth="1.5" />
        <rect x="40" y="40" width="46" height="5" rx="2.5" fill="var(--acct)" opacity="0.3" /><rect x="40" y="51" width="28" height="5" rx="2.5" fill="var(--acct)" opacity="0.16" />
        <rect x="40" y="68" width="58" height="54" rx="10" stroke="var(--acct)" strokeWidth="1.3" strokeDasharray="5 5" opacity="0.55" />
        <g fill="var(--acct)"><rect x="48" y="76" width="9" height="9" rx="2" /><rect x="81" y="76" width="9" height="9" rx="2" /><rect x="48" y="105" width="9" height="9" rx="2" /><rect x="64" y="90" width="6" height="6" rx="1.5" opacity="0.55" /><rect x="76" y="99" width="6" height="6" rx="1.5" opacity="0.4" /><rect x="64" y="109" width="6" height="6" rx="1.5" opacity="0.7" /><rect x="42" y="94" width="54" height="2" rx="1" /></g>
      </g>
      <path d="M120 96C138 96 142 62 160 62" stroke="var(--acct)" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="4 7" opacity="0.6" data-rise="" style={at(0.45)} />
      <g data-pop="" style={at(0.6)}><circle cx="180" cy="52" r="21" fill="var(--soft)" /><circle cx="180" cy="52" r="12" fill="var(--surf)" stroke="var(--acct)" strokeWidth="1.4" /><circle cx="180" cy="52" r="4.5" fill="var(--acct)" /></g>
      <g fill="var(--acct)"><rect x="138" y="110" width="14" height="24" rx="5" opacity="0.32" data-pop="" style={at(0.75)} /><rect x="159" y="98" width="14" height="36" rx="5" opacity="0.58" data-pop="" style={at(0.87)} /><rect x="180" y="84" width="14" height="50" rx="5" data-pop="" style={at(1)} /></g>
      <path d="M136 138h62M8 160h116" stroke="var(--acct)" strokeWidth="1.2" opacity="0.3" strokeLinecap="round" />
    </svg>
  );
}
