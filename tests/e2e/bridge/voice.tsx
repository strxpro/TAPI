/** The smallest screen that records and plays: how the hooks of src/view/feel/voice.ts are meant to be used. No looks. */
import { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import * as bridge from '../../../src/view/feel/bridge';
import * as voice from '../../../src/view/feel/voice';

interface Row {
  key: string;
  url: string;
  seconds: number;
  wave: number[];
}

function Message({ row }: { row: Row }) {
  const sound = voice.usePlayer(row.key);
  const drawn = useRef(0);
  drawn.current++;
  return (
    <li data-key={row.key} data-state={sound.state} data-at={sound.at.toFixed(1)} data-drawn={drawn.current}>
      <button type="button" onClick={() => sound.toggle(row.url)}>{sound.state === 'playing' ? 'Pauza' : 'Odtwórz'}</button>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, height: 40 }}>
        {row.wave.map((height, i) => (
          <i key={i} style={{ width: 3, height: `${Math.max(6, height)}%`, background: 'currentColor', opacity: i / row.wave.length < sound.at / row.seconds ? 1 : 0.35 }} />
        ))}
      </span>
      <button type="button" onClick={sound.nextRate}>{`${sound.rate}×`}</button>
      <small>{row.seconds} s</small>
    </li>
  );
}

function Screen() {
  const [rows, setRows] = useState<Row[]>([]);
  const [words, setWords] = useState('');
  const meter = useRef<HTMLOutputElement>(null);
  const recorder = voice.useRecorder({
    onMoment({ level, seconds }) {
      if (meter.current) meter.current.value = `${seconds.toFixed(1)} s, ${level}`;
    },
    onEnd(end) {
      const said = voice.voiceWords(end);
      setWords(said?.text ?? '');
      (window as unknown as { ends: unknown[] }).ends.push(end.status === 'recorded' ? { ...end, file: end.file.type } : end);
      if (end.status === 'recorded') setRows((before) => [...before, { key: `row-${before.length}`, url: URL.createObjectURL(end.file), seconds: end.seconds, wave: end.wave }]);
    },
  });
  return (
    <main style={{ padding: 24 }}>
      {bridge.boot.can.voice && (
        <button type="button" id="mic" data-state={recorder.state} style={{ minHeight: 56, width: '100%' }} onPointerDown={recorder.start} onPointerUp={recorder.stop}>Przytrzymaj i mów</button>
      )}
      <button type="button" id="cancel" onClick={recorder.cancel}>Wyrzuć</button>
      <output ref={meter} />
      <p>{words}</p>
      <ul>{rows.map((row) => <Message key={row.key} row={row} />)}</ul>
    </main>
  );
}

const root = document.getElementById('root');
if (root) {
  const screen = createRoot(root);
  screen.render(<Screen />);
  Object.assign(window, { bridge, voice, ends: [], leave: () => screen.unmount() });
}
