import {
  AudioModule,
  AudioQuality,
  getRecordingPermissionsAsync,
  IOSOutputFormat,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  setIsAudioActiveAsync,
  type AudioRecorder,
} from 'expo-audio';
import { File } from 'expo-file-system';
import type { Permission } from '../bridge/protocol';
import { Booth, VOICE, type Microphone } from '../bridge/voice';
import { FEEL_MODE, hushFeel } from './feel';
import { permission, PLATFORM } from './phone';

/**
 * AAC in an m4a: every phone and every browser plays it. Written flat, the way the recorder reads it on each
 * system; the hook of expo-audio does the same with its nested options, and there is no component here to use it in.
 */
const FORMAT = {
  extension: '.m4a',
  sampleRate: VOICE.sampleRate,
  numberOfChannels: 1,
  bitRate: VOICE.bitRate,
  isMeteringEnabled: true,
  ...(PLATFORM === 'ios' ? { outputFormat: IOSOutputFormat.MPEG4AAC, audioQuality: AudioQuality.HIGH } : { outputFormat: 'mpeg4', audioEncoder: 'aac' }),
};

export const voicePermission = async (): Promise<Permission> => permission(await getRecordingPermissionsAsync());

/** The microphone goes back, the music that was playing comes back, and the app is quiet again on a silenced phone. */
async function giveBack(): Promise<void> {
  // One of these may fail during a call. The next one still has to run, or the app would stay without sound.
  await setIsAudioActiveAsync(false).catch(() => {});
  await setAudioModeAsync(FEEL_MODE).catch(() => {});
  await setIsAudioActiveAsync(true).catch(() => {});
  hushFeel(false);
}

async function close(recorder: AudioRecorder): Promise<File | null> {
  try {
    await recorder.stop();
    return recorder.uri ? new File(recorder.uri) : null;
  } finally {
    await giveBack();
  }
}

const remove = (file: File | null): void => {
  if (file?.exists) file.delete();
};

async function openMicrophone(interrupt: () => void): Promise<Microphone | Permission> {
  let allowed = await voicePermission();
  if (allowed !== 'granted' && allowed !== 'blocked') allowed = permission(await requestRecordingPermissionsAsync());
  if (allowed !== 'granted') return allowed;

  hushFeel(true);
  let started: AudioRecorder | null = null;
  try {
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true, interruptionMode: 'doNotMix', shouldPlayInBackground: false });
    started = new AudioModule.AudioRecorder(FORMAT);
    await started.prepareToRecordAsync();
    started.record();
    if (!started.getStatus().isRecording) throw new Error('the recorder did not start');
  } catch (error) {
    if (started?.uri) remove(new File(started.uri));
    started?.release();
    await giveBack();
    throw error;
  }
  const recorder = started;
  recorder.addListener('recordingStatusUpdate', ({ hasError }) => {
    if (hasError) interrupt();
  });
  return {
    read() {
      const { isRecording, mediaServicesDidReset, durationMillis, metering } = recorder.getStatus();
      return { running: isRecording && !mediaServicesDidReset, ms: durationMillis, db: metering ?? -160 };
    },
    async finish() {
      const file = await close(recorder);
      try {
        if (!file?.size) throw new Error('the recorder left no file');
        return { base64: await file.base64(), mime: 'audio/mp4' };
      } finally {
        remove(file);
        recorder.release();
      }
    },
    async discard() {
      // Android refuses to close a recording of a few milliseconds. There is nothing to keep anyway.
      const file = await close(recorder).catch(() => (recorder.uri ? new File(recorder.uri) : null));
      remove(file);
      recorder.release();
    },
  };
}

/** One microphone, so one booth. The system's question comes with the first recording, never earlier. */
export const voice = new Booth(openMicrophone);
