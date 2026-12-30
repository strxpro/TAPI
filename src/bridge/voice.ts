/**
 * A voice message as numbers: how loud, how long, what kind of file. The phone, the browser and the upload
 * share these rules, so a recording looks and ends the same wherever it was made. No microphone here.
 */
import { BridgeError, type Events, type Permission, type VoiceResult, type VoiceStart } from './protocol';

export const VOICE = {
  /** The first four are `TALK` in src/view/config/business.ts, which this folder cannot import. voice.test.ts compares them. */
  maxSeconds: 60,
  maxBytes: 1_500_000,
  bars: 48,
  /** Shorter than this is a finger that slipped, not a message. */
  minMs: 1000,
  /** Speech in one channel. A minute takes about half a megabyte. */
  bitRate: 64_000,
  sampleRate: 44_100,
  /** How often the recorder says how loud it is. */
  everyMs: 80,
} as const;

export type VoiceMime = 'audio/mp4' | 'audio/webm';
/** Why the recording is over: the person finished, a minute passed, or a call, a lock or another app cut it. */
export type VoiceEnding = 'stopped' | 'limit' | 'interrupted';

/** Below this a room is silent, above the second number somebody shouts into the phone. */
const QUIET_DB = -52;
const LOUD_DB = -8;

/** What a microphone measures (dBFS, 0 = as loud as it gets) as a height from 0 to 100. */
export function levelOf(db: number): number {
  if (!(db > QUIET_DB)) return 0;
  return Math.round(Math.min(1, (db - QUIET_DB) / (LOUD_DB - QUIET_DB)) * 100);
}

/** Quieter than this all the way through: nobody spoke, and stretching it would draw a voice out of a hum. */
const SPOKEN = 12;

/**
 * The picture of a whole recording: always `bars` whole numbers from 0 to 100, the loudest one 100.
 * iPhones measure an average and Androids a peak; after stretching both look alike.
 */
export function waveOf(levels: readonly number[], bars: number = VOICE.bars): number[] {
  const count = levels.length;
  if (!count) return Array<number>(bars).fill(0);
  const at = (index: number) => levels[Math.max(0, Math.min(count - 1, index))] ?? 0;
  const heights = Array.from({ length: bars }, (_, bar) => {
    if (count <= bars) {
      const place = ((bar + 0.5) * count) / bars - 0.5;
      const left = Math.floor(place);
      return at(left) + (at(left + 1) - at(left)) * (place - left);
    }
    const from = Math.floor((bar * count) / bars);
    const part = levels.slice(from, Math.max(from + 1, Math.floor(((bar + 1) * count) / bars)));
    return part.reduce((sum, level) => sum + level, 0) / part.length;
  });
  const loudest = Math.max(...heights);
  const stretch = loudest >= SPOKEN ? 100 / loudest : 1;
  return heights.map((height) => Math.round(Math.max(0, Math.min(100, height * stretch))));
}

/** What stands beside the wave: whole seconds, 1 to 60. */
export const secondsOf = (ms: number): number => Math.max(1, Math.min(VOICE.maxSeconds, Math.round(ms / 1000)));

/** By the first bytes, because a name and a type can say anything. `null` = not a recording we send. */
export function voiceMime(head: Uint8Array): VoiceMime | null {
  const starts = (at: number, ...bytes: number[]) => bytes.every((byte, i) => head[at + i] === byte);
  // "ftyp", the first box of every m4a.
  if (starts(4, 0x66, 0x74, 0x79, 0x70)) return 'audio/mp4';
  if (starts(0, 0x1a, 0x45, 0xdf, 0xa3)) return 'audio/webm';
  return null;
}
export const VOICE_ENDINGS: Record<VoiceMime, 'm4a' | 'webm'> = { 'audio/mp4': 'm4a', 'audio/webm': 'webm' };

/* ──────────────────────────────────────────────────────────── one recording ── */

/** A microphone that is already recording: expo-audio on the phone, MediaRecorder in a browser. */
export interface Microphone {
  /** `running: false`: the system has taken it away, e.g. for a call. */
  read(): { running: boolean; ms: number; db: number };
  /** Closes the file, reads it and leaves nothing behind. */
  finish(): Promise<{ base64: string; mime: VoiceMime }>;
  discard(): Promise<void>;
}

/** Calls back every `ms` until the returned function is called. */
type Every = (ms: number, then: () => void) => () => void;
type Tell = (moment: Events['voice']) => void;

const every: Every = (ms, then) => {
  const timer = setInterval(then, ms);
  return () => clearInterval(timer);
};

/** From the first sound to the one ending it has: the person, a minute, or the system. */
export class Take {
  readonly result: Promise<VoiceResult>;
  #settle: (result: VoiceResult | Promise<VoiceResult>) => void = () => {};
  #rest: () => void;
  #ms = 0;
  #over = false;

  constructor(private readonly mic: Microphone, private readonly tell: Tell, clock: Every = every) {
    this.result = new Promise((resolve) => {
      this.#settle = resolve;
    });
    // Nobody may be waiting any more when it fails.
    this.result.catch(() => {});
    this.#rest = clock(VOICE.everyMs, () => this.#look());
    tell({ level: 0, seconds: 0 });
  }

  stop(): void {
    this.#end('stopped');
  }
  /** A call, a locked phone, another app: what was said so far is kept, the person decides. */
  interrupt(): void {
    this.#end('interrupted');
  }
  cancel(): void {
    if (this.#close()) this.#settle(this.mic.discard().then(() => ({ status: 'cancelled' })));
  }

  #look(): void {
    const { running, ms, db } = this.mic.read();
    if (!running) return this.#end('interrupted');
    this.#ms = ms;
    this.tell({ level: levelOf(db), seconds: Math.min(ms / 1000, VOICE.maxSeconds) });
    if (ms >= VOICE.maxSeconds * 1000) this.#end('limit');
  }

  #close(): boolean {
    if (this.#over) return false;
    this.#over = true;
    this.#rest();
    return true;
  }

  #end(ending: VoiceEnding): void {
    if (this.#over) return;
    // The last look may be a moment old. A recorder that has stopped no longer knows how long it ran.
    const now = this.mic.read();
    if (now.running) this.#ms = now.ms;
    this.#close();
    const ms = this.#ms;
    this.#settle(
      ms < VOICE.minMs
        ? this.mic.discard().then(() => ({ status: 'short' }))
        : this.mic.finish().then((file) => ({ status: 'recorded', ...file, ms, ending })),
    );
  }
}

/** Lets in one recording at a time. The phone and the browser give it only the way to open their microphone. */
export class Booth {
  #take: Take | null = null;
  #starting = false;
  /** Ended before the microphone was ready: a short tap, or a view that has just died. */
  #early: 'stop' | 'cancel' | null = null;

  /** `open` gives a microphone that is already recording, or the permission that refused it. */
  constructor(private readonly open: (interrupt: () => void) => Promise<Microphone | Permission>) {}

  async start(tell: Tell): Promise<VoiceStart> {
    if (this.#starting) throw new BridgeError('failed', 'the microphone is already starting');
    this.#starting = true;
    try {
      // The one before gives the microphone back first.
      this.#take?.cancel();
      await this.#take?.result.catch(() => {});
      this.#take = null;
      const mic = await this.open(() => this.interrupt());
      if (typeof mic === 'string') return { status: 'denied', permission: mic };
      const take = new Take(mic, tell);
      this.#take = take;
      if (this.#early) take[this.#early]();
      return { status: 'recording' };
    } finally {
      this.#starting = false;
      this.#early = null;
    }
  }

  async result(): Promise<VoiceResult> {
    const take = this.#take;
    if (!take) throw new BridgeError('invalid', 'nothing is being recorded');
    try {
      return await take.result;
    } finally {
      if (this.#take === take) this.#take = null;
    }
  }

  stop(): void {
    if (this.#starting) this.#early ??= 'stop';
    this.#take?.stop();
  }
  cancel(): void {
    if (this.#starting) this.#early = 'cancel';
    this.#take?.cancel();
  }
  /** The system question itself sends an Android app to the background, so this does not count while starting. */
  interrupt(): void {
    this.#take?.interrupt();
  }
}
