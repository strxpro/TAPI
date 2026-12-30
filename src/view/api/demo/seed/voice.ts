/** The sample recording: a neighbour practising the piano behind the wall. It is played by this file, so it weighs nothing in the app. */
import type { Voice } from '../../contract';

const REF = 'sample/voice-pianino';
const RATE = 8_000;
const SECONDS = 9;
/** Note, beginning in seconds: a little tune of our own that stumbles once and starts again. */
const TUNE: readonly [semitone: number, at: number][] = [
  [0, 0.3], [4, 0.75], [7, 1.2], [9, 1.65], [7, 2.1], [4, 2.55], [5, 3], [2, 3.45], [3, 4.1],
  [0, 5], [4, 5.4], [7, 5.8], [9, 6.2], [12, 6.6], [7, 7], [4, 7.4], [0, 7.8],
];

function play(): Float32Array {
  const sound = new Float32Array(RATE * SECONDS);
  for (const [semitone, at] of TUNE) {
    const pitch = 261.63 * 2 ** (semitone / 12);
    for (let i = Math.round(at * RATE), n = 0; i < sound.length && n < RATE * 1.6; i++, n++) {
      const t = n / RATE;
      // Struck fast, fading slowly; the wall takes the high tones.
      const loud = Math.min(1, t * 120) * Math.exp(-3 * t) * 0.34;
      sound[i] = (sound[i] ?? 0) + loud * (Math.sin(2 * Math.PI * pitch * t) + 0.35 * Math.sin(4 * Math.PI * pitch * t) * Math.exp(-3 * t));
    }
  }
  return sound;
}

const bytesOf = (value: number, count: number): string => Array.from({ length: count }, (_, i) => String.fromCharCode((value >> (8 * i)) & 255)).join('');

/** WAV, 8 bits, one channel. */
export function sampleVoiceUrl(ref: string): string | null {
  if (ref !== REF) return null;
  const sound = play();
  let data = '';
  for (const value of sound) data += String.fromCharCode(Math.round(Math.max(-1, Math.min(1, value)) * 127) + 128);
  const head = `RIFF${bytesOf(36 + data.length, 4)}WAVEfmt ${bytesOf(16, 4)}${bytesOf(1, 2)}${bytesOf(1, 2)}${bytesOf(RATE, 4)}${bytesOf(RATE, 4)}${bytesOf(1, 2)}${bytesOf(8, 2)}data${bytesOf(data.length, 4)}`;
  return `data:audio/wav;base64,${btoa(head + data)}`;
}

/** With the wave this very sound has: a test compares the two. */
export const SAMPLE_VOICE: Voice = {
  ref: REF, seconds: SECONDS,
  wave: [
    0, 77, 61, 31, 94, 52, 89, 67, 92, 84, 42, 92, 56, 97, 73, 39, 92, 48, 91, 66, 34, 78, 77, 42, 22, 13, 78, 64, 95, 88, 92, 89, 48, 98, 52, 100, 59, 97, 66, 98, 75, 92, 72, 39,
    22, 13, 8, 5,
  ],
};
