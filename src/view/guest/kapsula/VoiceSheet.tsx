/** A recording for later: one touch begins, the next one ends, then it can be heard before it goes in. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRecorder, usePlayer, voiceWords, type VoiceEnd } from '../../feel/voice';
import { open } from '../../feel/bridge';
import { useT } from '../../i18n/core';
import { Button, feel, PIN, pinPath, say, SheetHead } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { barwa } from '../../theme';
import { Glyph } from '../rozmowa/glyphs';
import { lengthOf } from '../rozmowa/parts';
import { Wave } from '../rozmowa/voice';
import { copy } from './copy';
import './kapsula.css';

const BARS = 40;

export default function VoiceSheet({ close }: SheetProps<'capsule-voice'>) {
  const t = useT(copy);
  const [seconds, setSeconds] = useState(0);
  const [levels, setLevels] = useState<readonly number[]>([]);
  const [take, setTake] = useState<Extract<VoiceEnd, { status: 'recorded' }> | null>(null);
  const recorder = useRecorder({
    onMoment: ({ seconds: at, level }) => { setSeconds(at); setLevels((before) => [...before, level].slice(-BARS)); },
    onEnd: (end) => {
      const words = voiceWords(end);
      if (words) say(words.text, words.settings ? { action: t('settings'), undo: () => void open.settings() } : {});
      if (end.status === 'recorded') { feel('klocek'); setTake(end); }
    },
  });
  const url = useMemo(() => (take ? URL.createObjectURL(take.file) : null), [take]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const key = useRef(`capsule-${Math.random()}`).current;
  const sound = usePlayer(key);
  const on = recorder.state !== 'idle';
  const wave = take ? take.wave : Array.from({ length: BARS }, (_, i) => levels[levels.length - BARS + i] ?? 0);
  return (
    <>
      <SheetHead title={t('voiceTitle')} onClose={() => close()} />
      <div className="ka-voice" {...barwa(355)}>
        <output aria-live="off">{lengthOf(take ? take.seconds : seconds)}</output>
        <Wave wave={wave} height={64} />
        <button type="button" className="ka-mic" data-on={on || undefined} data-press="" style={{ width: 104, height: 104 * PIN, clipPath: `path('${pinPath(104)}')` }} aria-label={take ? t(sound.state === 'playing' ? 'pause' : 'hear') : t(on ? 'stop' : 'record')}
          onClick={() => {
            feel('dotyk');
            if (take && url) return sound.toggle(url);
            if (on) return recorder.stop();
            setLevels([]); setSeconds(0); recorder.start();
          }}><Glyph name={take ? (sound.state === 'playing' ? 'pause' : 'play') : on ? 'pause' : 'mic'} size={42} weight={2.2} /></button>
      </div>
      <div className="sheet-foot">{take ? (
        <div className="zn-two"><Button look="soft" icon="refresh" onPress={() => { setTake(null); setLevels([]); setSeconds(0); }}>{t('again')}</Button><Button onPress={() => close({ file: take.file, seconds: take.seconds, wave: take.wave })}>{t('putIn')}</Button></div>
      ) : <p className="ka-hint">{t(on ? 'speak' : 'touchToSpeak')}</p>}</div>
    </>
  );
}
