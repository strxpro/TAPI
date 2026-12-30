/**
 * The opening of the original app: a venue, a way to a pin, the mark, and "tapi" that writes itself. Data loads
 * behind it all the time; a touch skips to the end. Once per cold start, never longer than 1.2 s of drawing.
 */
import { useEffect, useRef, useState } from 'react';
import { app } from '../feel/bridge';
import { feel } from '../feel/feel';
import { defineCopy, useT } from '../i18n/core';
import { calm } from '../motion/spring';
import { accent } from './accent';
import { Logo, when } from './Logo';
import './intro.css';

const copy = defineCopy({
  pl: { label: 'Przewodnik po lokalach i wydarzeniach' },
  en: { label: 'A guide to venues and events' },
  it: { label: 'Guida a locali ed eventi' },
});

/** The pin has landed; from here the picture may go. */
const DRAWN_MS = 940;
const LEAVES_MS = 260;

interface Props {
  /** The picture goes: the bottom bar may come up. */
  onGo: () => void;
  onEnd: () => void;
  /** The screen underneath is there. */
  ready: boolean;
}

export function Intro({ onGo, onEnd, ready }: Props) {
  const t = useT(copy);
  const [drawn, setDrawn] = useState(false);
  const calls = useRef({ onGo, onEnd });
  calls.current = { onGo, onEnd };
  const leaving = drawn && ready;

  useEffect(() => {
    // The splash of the phone may go: the first picture is here, in the same colour.
    const frame = requestAnimationFrame(() => app.ready());
    const timer = setTimeout(() => setDrawn(true), calm() ? 500 : DRAWN_MS);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, []);
  useEffect(() => {
    if (!leaving) return;
    feel('klocek');
    calls.current.onGo();
    const timer = setTimeout(() => calls.current.onEnd(), LEAVES_MS);
    return () => clearTimeout(timer);
  }, [leaving]);

  return (
    <div className="intro" data-world="guest" data-accent={accent()} data-theme="dark" data-leaving={leaving || undefined} role="img" aria-label="TAPI" onPointerDown={() => setDrawn(true)}>
      <i className="intro-glow" />
      <svg className="intro-way" width="184" height="116" viewBox="0 0 184 116" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path className="intro-line" pathLength="1" style={when(0.05, 0.6)} d="M16 100h152" opacity="0.2" strokeWidth="1.6" />
        <path className="intro-line" pathLength="1" style={when(0.12, 0.85)} d="M32 100V52h60v48" strokeWidth="2" />
        <path className="intro-line intro-mint" pathLength="1" style={when(0.35, 0.7)} d="M25 52l9-15h56l9 15z" strokeWidth="2" />
        <path className="intro-line intro-mint" pathLength="1" style={when(0.58, 0.45)} d="M52 52V37M70 52V37" strokeWidth="1.2" opacity="0.5" />
        <path className="intro-line" pathLength="1" style={when(0.62, 0.5)} d="M68 100V70h18v30" strokeWidth="1.6" opacity="0.55" />
        <g className="intro-pop" style={{ ...when(0.8, 0.55), transformOrigin: '47px 71px' }}>
          <rect className="intro-mint" x="38" y="62" width="19" height="19" rx="3.4" strokeWidth="1.5" />
          <g className="intro-fill">
            <rect x="41.4" y="65.4" width="4.6" height="4.6" rx="1.1" />
            <rect x="49.2" y="65.4" width="4.6" height="4.6" rx="1.1" />
            <rect x="41.4" y="73.2" width="4.6" height="4.6" rx="1.1" />
            <rect x="49.6" y="73.6" width="3.2" height="3.2" rx="0.9" opacity="0.6" />
          </g>
        </g>
        <path className="intro-line intro-mint" pathLength="1" style={when(0.72, 0.5)} d="M100 82c15 0 11-28 27-32" strokeWidth="1.4" opacity="0.5" />
        <g className="intro-pop" style={{ ...when(1, 0.65), transformOrigin: '137px 62px' }}>
          <circle className="intro-fill" cx="137" cy="46" r="16" opacity="0.13" />
          <path d="M137 63s10.5-8.8 10.5-15.6a10.5 10.5 0 10-21 0C126.5 54.2 137 63 137 63z" strokeWidth="2" />
          <circle className="intro-fill" cx="137" cy="46" r="3.5" />
        </g>
        <path className="intro-pop intro-mint" style={{ ...when(1.15, 0.55), transformOrigin: '160px 32px' }} d="M160 25l1.9 5 5 1.9-5 1.9-1.9 5-1.9-5-5-1.9 5-1.9z" strokeWidth="1.3" />
      </svg>
      <svg className="intro-mark" width="72" height="72" viewBox="0 0 72 72" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="1.5" y="1.5" width="69" height="69" rx="22" strokeWidth="1.5" opacity="0.16" />
        <path className="intro-line" pathLength="1" style={when(0.18, 0.72)} d="M19 30l14 21L53 17" strokeWidth="5" />
        <circle className="intro-pop intro-fill" style={{ ...when(0.82, 0.7), transformOrigin: '53px 17px' }} cx="53" cy="17" r="6.5" />
        <circle className="intro-ring intro-mint" cx="53" cy="17" r="13" strokeWidth="1.3" />
      </svg>
      <div className="intro-logo"><Logo width={214} draw /></div>
      <p className="logo-motto">tap · take · go</p>
      <div className="intro-bar"><i /></div>
      <p className="intro-label">{t('label')}</p>
    </div>
  );
}
