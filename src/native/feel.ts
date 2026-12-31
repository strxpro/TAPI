import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import {
  androidTap,
  forAndroid,
  iosTap,
  isTooLate,
  PatternPlayer,
  readPattern,
  type HapticStep,
  type SoundName,
  type SoundStep,
} from '../bridge/pattern';
import { getPrefs, setPrefs } from './store';

/** The silent switch silences our sounds, and they never stop the music the guest is listening to. */
export const FEEL_MODE = { playsInSilentMode: false, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false } as const;

/** What repeats has a few faces, played in turn (VARIANTS in src/bridge/synth.ts). */
const FILES: Record<SoundName, readonly number[]> = {
  tick: [
    require('../../assets/sounds/tick.wav') as number,
    require('../../assets/sounds/tick-2.wav') as number,
    require('../../assets/sounds/tick-3.wav') as number,
  ],
  tap: [
    require('../../assets/sounds/tap.wav') as number,
    require('../../assets/sounds/tap-2.wav') as number,
    require('../../assets/sounds/tap-3.wav') as number,
  ],
  pop: [
    require('../../assets/sounds/pop.wav') as number,
    require('../../assets/sounds/pop-2.wav') as number,
    require('../../assets/sounds/pop-3.wav') as number,
  ],
  swoosh: [require('../../assets/sounds/swoosh.wav') as number],
  stamp: [require('../../assets/sounds/stamp.wav') as number],
  coin: [require('../../assets/sounds/coin.wav') as number],
  success: [require('../../assets/sounds/success.wav') as number],
  error: [require('../../assets/sounds/error.wav') as number],
  reveal: [require('../../assets/sounds/reveal.wav') as number],
  charge: [require('../../assets/sounds/charge.wav') as number],
  sent: [require('../../assets/sounds/sent.wav') as number],
  drop: [
    require('../../assets/sounds/drop.wav') as number,
    require('../../assets/sounds/drop-2.wav') as number,
  ],
  bubble: [
    require('../../assets/sounds/bubble.wav') as number,
    require('../../assets/sounds/bubble-2.wav') as number,
  ],
  boom: [require('../../assets/sounds/boom.wav') as number],
  confetti: [require('../../assets/sounds/confetti.wav') as number],
  stick: [require('../../assets/sounds/stick.wav') as number],
  ice: [require('../../assets/sounds/ice.wav') as number],
  crack: [require('../../assets/sounds/crack.wav') as number],
};
/** These repeat faster than their players can rewind: this many for each of their faces. */
const VOICES: Partial<Record<SoundName, number>> = { tick: 2, coin: 2, ice: 2, crack: 3 };

const SDK = Platform.OS === 'android' ? Platform.Version : 0;

/* ── touch ── */

const STYLES = {
  light: Haptics.ImpactFeedbackStyle.Light,
  medium: Haptics.ImpactFeedbackStyle.Medium,
  heavy: Haptics.ImpactFeedbackStyle.Heavy,
  soft: Haptics.ImpactFeedbackStyle.Soft,
  rigid: Haptics.ImpactFeedbackStyle.Rigid,
} as const;
const NOTICES = {
  success: Haptics.NotificationFeedbackType.Success,
  warning: Haptics.NotificationFeedbackType.Warning,
  error: Haptics.NotificationFeedbackType.Error,
} as const;
const TAPS = {
  'clock-tick': Haptics.AndroidHaptics.Clock_Tick,
  'context-click': Haptics.AndroidHaptics.Context_Click,
  'virtual-key': Haptics.AndroidHaptics.Virtual_Key,
  'long-press': Haptics.AndroidHaptics.Long_Press,
  reject: Haptics.AndroidHaptics.Reject,
} as const;

function touch(step: HapticStep): Promise<void> {
  if (Platform.OS === 'android') return Haptics.performAndroidHapticsAsync(TAPS[androidTap(step, SDK)]);
  const tap = iosTap(step);
  if (tap.call === 'selection') return Haptics.selectionAsync();
  return tap.call === 'impact' ? Haptics.impactAsync(STYLES[tap.style]) : Haptics.notificationAsync(NOTICES[tap.type]);
}

/* ── sound ── */

interface Voice {
  player: AudioPlayer;
  /** Stands at the beginning and can start without waiting. */
  ready: boolean;
}
const voices = new Map<SoundName, Voice[]>();

/** Rewound right after it ends, so the next tap does not wait for it. */
function rewind(voice: Voice): Promise<void> {
  return voice.player.seekTo(0).then(() => {
    voice.ready = true;
  });
}

function addVoice(name: SoundName, face = 0): Voice {
  const player = createAudioPlayer(FILES[name][face] ?? FILES[name][0] ?? 0, { keepAudioSessionActive: true });
  const voice: Voice = { player, ready: true };
  player.addListener('playbackStatusUpdate', (status) => {
    if (status.didJustFinish) void rewind(voice).catch(() => {});
  });
  const all = voices.get(name) ?? [];
  all.push(voice);
  voices.set(name, all);
  return voice;
}

function ring({ sound, volume = 1 }: SoundStep): void {
  const all = voices.get(sound) ?? [addVoice(sound)];
  const voice = all.find((v) => v.ready) ?? all[0];
  if (!voice) return;
  // The one just used goes to the back of the queue.
  voices.set(sound, [...all.filter((v) => v !== voice), voice]);
  const { player } = voice;
  player.volume = volume;
  if (voice.ready) player.play();
  else void player.seekTo(0).then(() => player.play(), () => {});
  voice.ready = false;
}

/** While a voice is being recorded: our own sounds would be in it. Touch stays, the finger is still there. */
let hushed = false;
export const hushFeel = (on: boolean): void => {
  hushed = on;
};

const player = new PatternPlayer({
  now: () => performance.now(),
  wait(ms, then) {
    const timer = setTimeout(then, ms);
    return () => clearTimeout(timer);
  },
  // Rejected when the phone has no motor or an old Android lacks this kind of tap. Nothing to do about it.
  haptic: (step) => {
    if (getPrefs().feel.haptics) void touch(step).catch(() => {});
  },
  sound: (step) => {
    if (hushed || !getPrefs().feel.sounds) return;
    try {
      ring(step);
    } catch {
      // No free audio device, e.g. during a phone call. The touch must go on.
    }
  },
  cut: (names) => {
    for (const name of names) {
      for (const voice of voices.get(name) ?? []) {
        if (!voice.player.playing) continue;
        voice.player.pause();
        void rewind(voice).catch(() => {});
      }
    }
  },
});

/** `false`: the pattern makes no sense, a bug in the view. `at`: when the view sent it; both sides read the same clock. */
export function playPattern(value: unknown, id?: string, at?: number): boolean {
  const steps = readPattern(value);
  if (!steps) return false;
  // The bridge was busy and the finger is somewhere else by now: a queue of old teeth would be a rattle.
  if (id === undefined && at !== undefined && isTooLate(steps, Date.now() - at)) return true;
  player.play(Platform.OS === 'android' ? forAndroid(steps, SDK) : steps, id);
  return true;
}

export const stopPattern = (id?: string): void => player.stop(id);

/** Loads the sounds before anyone needs them. */
export async function warmUpFeel(): Promise<void> {
  if (!getPrefs().feel.sounds || voices.size) return;
  if (!hushed) await setAudioModeAsync(FEEL_MODE);
  for (const name of Object.keys(FILES) as SoundName[]) {
    // One of each face, then again: taken from the front of the queue, no face follows itself.
    for (let i = 0; i < (VOICES[name] ?? 1); i++) FILES[name].forEach((_, face) => addVoice(name, face));
  }
}

export async function changeFeel(change: { haptics?: boolean; sounds?: boolean }): Promise<{ haptics: boolean; sounds: boolean }> {
  const feel = { ...getPrefs().feel, ...change };
  await setPrefs({ feel });
  if (feel.sounds) await warmUpFeel();
  return feel;
}
