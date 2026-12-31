/** A recording as a wave: the played part is ink, a finger on it goes to that place, and the next touch of the number plays faster. */
import { useRef, type PointerEvent } from 'react';
import type { Voice } from '../../api/contract';
import { useMedia } from '../../api';
import { usePlayer } from '../../feel/voice';
import { useFormat, useT } from '../../i18n/core';
import { BusyPin, feel } from '../../kit';
import { copy } from './copy';
import { Glyph } from './glyphs';
import { lengthOf } from './parts';

/** Every other bar is drawn: 48 of them are thinner than a line on a small phone. */
const BARS = 32;
const barsOf = (wave: readonly number[]): number[] =>
  Array.from({ length: BARS }, (_, i) => {
    const [from, to] = [Math.floor((i * wave.length) / BARS), Math.max(Math.floor((i * wave.length) / BARS) + 1, Math.floor(((i + 1) * wave.length) / BARS))];
    return Math.max(0, ...wave.slice(from, to));
  });

export function Wave({ wave, height = 32 }: { wave: readonly number[]; height?: number }) {
  const d = barsOf(wave).map((level, i) => {
    const h = 3 + (level / 100) * (height - 6);
    return `M${i * 5 + 2} ${((height - h) / 2).toFixed(1)}v${h.toFixed(1)}`;
  }).join('');
  return <svg viewBox={`0 0 ${BARS * 5 - 1} ${height}`} preserveAspectRatio="none" aria-hidden="true"><path d={d} /></svg>;
}

export function VoiceBubble({ id, voice, file }: { id: string; voice: Voice; file: string | null }) {
  const t = useT(copy);
  const f = useFormat();
  const media = useMedia(file ? null : voice.ref);
  const url = file ?? media.url;
  const sound = usePlayer(id);
  const box = useRef<HTMLDivElement>(null);
  const on = sound.state !== 'idle';
  const part = on ? Math.min(1, sound.at / Math.max(1, voice.seconds)) : 0;
  const broken = sound.state === 'failed' || Boolean(media.error && !url);
  const go = (event: PointerEvent<HTMLElement>) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect || !on) return;
    sound.seek(Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)) * voice.seconds);
    feel('przeskok');
  };
  const step = (by: number) => {
    if (on) sound.seek(Math.max(0, Math.min(voice.seconds, sound.at + by)));
  };
  return (
    <div className="t-voice" data-on={on || undefined}>
      <button
        type="button" className="t-play" data-press="" aria-label={sound.state === 'playing' ? t('pause') : `${t('play')}. ${t('voiceOf', { length: lengthOf(voice.seconds) })}`}
        onClick={() => { if (!url) return feel('opor'); feel('dotyk'); sound.toggle(url); }}
      >
        {sound.state === 'loading' || (!url && !broken) ? <BusyPin size={16} /> : <Glyph name={sound.state === 'playing' ? 'pause' : 'play'} size={20} />}
      </button>
      <div
        ref={box} className="t-wave" role="slider" tabIndex={on ? 0 : -1} aria-label={t('seek')} aria-valuemin={0} aria-valuemax={voice.seconds} aria-valuenow={Math.round(sound.at)} aria-valuetext={lengthOf(sound.at)}
        onPointerUp={go} onKeyDown={(event) => { if (event.key === 'ArrowRight') step(2); if (event.key === 'ArrowLeft') step(-2); }}
      >
        <Wave wave={voice.wave} />
        <span style={{ clipPath: `inset(0 ${((1 - part) * 100).toFixed(1)}% 0 0)` }}><Wave wave={voice.wave} /></span>
      </div>
      {broken ? <small>{t('noSound')}</small> : on ? (
        <button type="button" className="t-rate" data-press="" aria-label={t('speed', { rate: f.number(sound.rate) })} onClick={() => { feel('przeskok'); sound.nextRate(); }}>{f.number(sound.rate)}×</button>
      ) : <small>{lengthOf(voice.seconds)}</small>}
    </div>
  );
}
