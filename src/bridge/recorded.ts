import type { SoundName } from './pattern';

/** These are recordings (assets/sounds/recorded, made with ElevenLabs); every other sound is computed in synth.ts. */
export const RECORDED = ['ice', 'crack', 'stamp', 'coin', 'success', 'error', 'swoosh'] as const satisfies readonly SoundName[];
export type RecordedName = (typeof RECORDED)[number];
export const isRecorded = (name: SoundName): name is RecordedName => (RECORDED as readonly SoundName[]).includes(name);
