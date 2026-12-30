/**
 * Voice messages: the microphone and the player. The same in the app and in a browser.
 *
 *   const recorder = useRecorder({
 *     onMoment: ({ level, seconds }) => …,        12 times a second: write it to a ref, not to state
 *     onEnd: (end) => end.status === 'recorded' ? talk.send({ type: 'voice', ...end }) : say(voiceWords(end)),
 *   });
 *   recorder.start() · recorder.stop() · recorder.cancel() · recorder.state
 *
 *   const sound = usePlayer(item.key);
 *   sound.toggle(url) · sound.seek(12.5) · sound.nextRate() · sound.state, sound.at, sound.rate
 *
 * `boot.can.voice` is false when there is nothing to record with: do not draw the microphone then.
 * The first `start()` brings the system's question. Say on the screen what the microphone is for before that.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { BridgeError, type Events, type Permission } from '../../bridge/protocol';
import { secondsOf, voiceMime, waveOf, type VoiceEnding } from '../../bridge/voice';
import { tOf } from '../i18n/core';
import { boot, call, on, send, storage } from './bridge';
import { copy } from './copy';

/* ─────────────────────────────────────────────────────────────── recording ── */

export type VoiceMoment = Events['voice'];
export type VoiceEnd =
  /** Goes straight into `talk.send({ type: 'voice', … })`. When `ending` is 'interrupted', ask before sending: the person did not finish. */
  | { status: 'recorded'; file: Blob; seconds: number; wave: number[]; ending: VoiceEnding }
  | { status: 'short' }
  | { status: 'cancelled' }
  | { status: 'denied'; permission: Permission }
  /** Nothing to record with. */
  | { status: 'unavailable' }
  /** The system did not give the microphone, usually because of a phone call. */
  | { status: 'failed' };

export interface VoiceTake {
  /** Settles once, however the recording ended. Never rejects. */
  done: Promise<VoiceEnd>;
  /** Both work at any moment, also before the microphone is ready. */
  stop(): void;
  cancel(): void;
}

/** The first `onMoment` (0 seconds) says that the microphone is on. */
export function recordVoice(onMoment?: (moment: VoiceMoment) => void): VoiceTake {
  player.pause();
  let levels: number[] | null = null;
  let over = false;
  const off = on('voice', (moment) => {
    // Anything before the zero belongs to the recording that is just being closed.
    if (moment.seconds === 0) levels = [];
    else levels?.push(moment.level);
    if (levels) onMoment?.(moment);
  });

  async function run(): Promise<VoiceEnd> {
    try {
      const started = await call('voice.start', {});
      if (started.status === 'denied') return started;
      const result = await call('voice.result', {});
      if (result.status !== 'recorded') return result;
      const bytes = Uint8Array.from(atob(result.base64), (c) => c.charCodeAt(0));
      const type = voiceMime(bytes);
      if (!type) return { status: 'failed' };
      return { status: 'recorded', file: new Blob([bytes], { type }), seconds: secondsOf(result.ms), wave: waveOf(levels ?? []), ending: result.ending };
    } catch (error) {
      return { status: error instanceof BridgeError && error.code === 'unavailable' ? 'unavailable' : 'failed' };
    } finally {
      over = true;
      off();
    }
  }
  return {
    done: run(),
    stop: () => void (over || send('voice.stop', {})),
    cancel: () => void (over || send('voice.cancel', {})),
  };
}

/** One sentence for a recording that did not happen, in the chosen language. `settings`: a button to `open.settings()` helps. `null`: nothing to say. */
export function voiceWords(end: VoiceEnd): { text: string; settings: boolean } | null {
  const t = tOf(copy);
  switch (end.status) {
    case 'cancelled':
      return null;
    case 'recorded':
      return end.ending === 'interrupted' ? { text: t('interrupted'), settings: false } : null;
    case 'denied':
      if (end.permission !== 'blocked') return { text: t('denied'), settings: false };
      return boot.platform === 'web' ? { text: t('blockedHere'), settings: false } : { text: t('blocked'), settings: true };
    default:
      return { text: t(end.status), settings: false };
  }
}

export interface Recorder {
  /** 'starting': the system may be asking. Only 'recording' means that it hears. */
  state: 'idle' | 'starting' | 'recording';
  start(): void;
  stop(): void;
  cancel(): void;
}

/** One recording at a time. Leaving the screen throws it away. */
export function useRecorder(told: { onMoment?: (moment: VoiceMoment) => void; onEnd: (end: VoiceEnd) => void }): Recorder {
  const [state, setState] = useState<Recorder['state']>('idle');
  const take = useRef<VoiceTake | null>(null);
  const latest = useRef(told);
  useLayoutEffect(() => {
    latest.current = told;
  });
  useEffect(() => () => {
    const left = take.current;
    take.current = null;
    left?.cancel();
  }, []);

  const start = useCallback(() => {
    if (take.current) return;
    setState('starting');
    // At once, not in an effect: a finger can lift before the next picture, and then `stop` has to find it.
    const mine = recordVoice((moment) => {
      if (take.current !== mine) return;
      if (moment.seconds === 0) setState('recording');
      latest.current.onMoment?.(moment);
    });
    take.current = mine;
    void mine.done.then((end) => {
      if (take.current !== mine) return;
      take.current = null;
      setState('idle');
      latest.current.onEnd(end);
    });
  }, []);
  return useMemo(() => ({ state, start, stop: () => take.current?.stop(), cancel: () => take.current?.cancel() }), [state, start]);
}

/* ───────────────────────────────────────────────────────────────── playing ── */

export const RATES = [1, 1.5, 2] as const;
export type Rate = (typeof RATES)[number];
const RATE_KEY = 'voice.rate';
/** How often a playing message says where it is. */
const TICK_MS = 100;

export interface PlayerView {
  /** Whose recording is in the player: the key of a message. */
  key: string | null;
  state: 'idle' | 'loading' | 'playing' | 'paused' | 'failed';
  /** Seconds from the beginning. */
  at: number;
  rate: Rate;
}

/**
 * One player for the whole app: starting a recording stops the one before. The sound comes from the page in the app too:
 * it plays what the phones record and, unlike the iPhone's own player, also webm from a browser.
 */
class Player {
  #audio: HTMLAudioElement | null = null;
  #view: PlayerView = { key: null, state: 'idle', at: 0, rate: RATES.find((rate) => String(rate) === storage.get(RATE_KEY)) ?? 1 };
  #timer: ReturnType<typeof setInterval> | undefined;
  #listeners = new Set<() => void>();
  #enders = new Set<(key: string) => void>();

  view = (): PlayerView => this.#view;
  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  };
  /** Played to the end by itself: the moment to start the next one. */
  onEnd(listener: (key: string) => void): () => void {
    this.#enders.add(listener);
    return () => void this.#enders.delete(listener);
  }

  #show(change: Partial<PlayerView>): void {
    this.#view = { ...this.#view, ...change };
    clearInterval(this.#timer);
    if (this.#view.state === 'playing') this.#timer = setInterval(() => this.#look(), TICK_MS);
    for (const listener of [...this.#listeners]) listener();
  }
  #look(): void {
    if (this.#audio && this.#audio.currentTime !== this.#view.at) this.#show({ at: this.#audio.currentTime });
  }

  #element(): HTMLAudioElement {
    if (this.#audio) return this.#audio;
    const audio = new Audio();
    audio.preload = 'auto';
    audio.addEventListener('playing', () => this.#show({ state: 'playing' }));
    // Also when the system does it: a call, headphones pulled out.
    audio.addEventListener('pause', () => {
      if (this.#view.state === 'playing' && !audio.ended) this.#show({ state: 'paused', at: audio.currentTime });
    });
    audio.addEventListener('ended', () => {
      const { key } = this.#view;
      this.#show({ key: null, state: 'idle', at: 0 });
      if (key !== null) for (const listener of [...this.#enders]) listener(key);
    });
    audio.addEventListener('error', () => {
      if (this.#view.key !== null) this.#show({ state: 'failed' });
    });
    on('active', ({ active }) => {
      if (!active) this.pause();
    });
    this.#audio = audio;
    return audio;
  }

  /** `source`: the address from `useMedia`, or of a file still in this phone. The same key again goes on from where it stopped. */
  play(key: string, source: string, at?: number): void {
    const audio = this.#element();
    if (key !== this.#view.key || this.#view.state === 'failed') {
      this.#show({ key, state: 'loading', at: at ?? 0 });
      audio.src = source;
    }
    // Loading a new file forgets the speed.
    audio.playbackRate = this.#view.rate;
    if (at !== undefined) audio.currentTime = at;
    audio.play().catch((error: unknown) => {
      if (this.#view.key !== key) return;
      const name = error instanceof DOMException ? error.name : '';
      if (name === 'NotAllowedError') this.#show({ state: 'paused' });
      else if (name !== 'AbortError') this.#show({ state: 'failed' });
    });
  }
  pause(): void {
    if (this.#view.state === 'loading') this.#show({ state: 'paused' });
    this.#audio?.pause();
  }
  toggle(key: string, source: string): void {
    const { key: now, state } = this.#view;
    if (key === now && (state === 'playing' || state === 'loading')) this.pause();
    else this.play(key, source);
  }
  /** Only the recording that is in the player. */
  seek(at: number): void {
    if (!this.#audio || this.#view.key === null) return;
    this.#audio.currentTime = Math.max(0, at);
    this.#show({ at: Math.max(0, at) });
  }
  setRate(rate: Rate): void {
    if (this.#audio) this.#audio.playbackRate = rate;
    this.#show({ rate });
    void storage.set(RATE_KEY, String(rate)).catch(() => {});
  }
  /** Leaves the conversation, or its message was removed. */
  stop(): void {
    if (this.#view.key === null) return;
    this.#show({ key: null, state: 'idle', at: 0 });
    this.#audio?.pause();
    this.#audio?.removeAttribute('src');
  }
}
export const player = new Player();

export interface Sound extends PlayerView {
  toggle(source: string): void;
  seek(at: number): void;
  /** 1 → 1.5 → 2 → 1. Remembered, also for the next recordings. */
  nextRate(): void;
}

/** One message in the player. While another one plays, this one is `idle` and does not draw again. */
export function usePlayer(key: string): Sound {
  const mine = useRef<PlayerView | null>(null);
  const read = (): PlayerView => {
    const now = player.view();
    const next = now.key === key ? now : { key: null, state: 'idle' as const, at: 0, rate: now.rate };
    const before = mine.current;
    if (before && next !== now && before.key === null && before.rate === next.rate) return before;
    mine.current = next;
    return next;
  };
  const view = useSyncExternalStore(player.subscribe, read, read);
  return useMemo(() => ({
    ...view,
    toggle: (source: string) => player.toggle(key, source),
    seek: (at: number) => player.seek(at),
    nextRate: () => player.setRate(RATES[(RATES.indexOf(view.rate) + 1) % RATES.length] ?? 1),
  }), [view, key]);
}
