/** The microphone of the browser version: MediaRecorder for the file, an analyser for how loud it is. Loaded with the first recording. */
import { BridgeError, type Permission } from '../../bridge/protocol';
import { Booth, VOICE, type Microphone } from '../../bridge/voice';

/** m4a first: an older iPhone cannot play webm. Chrome's plain "audio/mp4" may hold Opus, so it comes after webm. */
const TYPES = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'];

async function askForStream(permission: () => Promise<Permission>): Promise<MediaStream | Permission> {
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch (error) {
    const name = error instanceof DOMException ? error.name : '';
    // Closing the question without an answer is a refusal too, but the browser will ask again.
    if (name === 'NotAllowedError' || name === 'SecurityError') return (await permission()) === 'blocked' ? 'blocked' : 'denied';
    if (name === 'NotFoundError' || name === 'OverconstrainedError') throw new BridgeError('unavailable', 'no microphone');
    throw new BridgeError('failed', String(error));
  }
}

function toBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(',')[1] ?? '');
    reader.onerror = () => reject(new BridgeError('failed', 'the recording cannot be read'));
    reader.readAsDataURL(file);
  });
}

export const booth = (permission: () => Promise<Permission>): Booth =>
  new Booth(async (interrupt): Promise<Microphone | Permission> => {
    const type = TYPES.find((one) => MediaRecorder.isTypeSupported(one));
    if (!type) throw new BridgeError('unavailable', 'no audio format');
    const given = await askForStream(permission);
    if (typeof given === 'string') return given;
    const stream = given;

    const recorder = new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: VOICE.bitRate });
    const pieces: Blob[] = [];
    recorder.ondataavailable = ({ data }) => pieces.push(data);
    const stopped = new Promise<void>((resolve) => recorder.addEventListener('stop', () => resolve()));

    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    context.createMediaStreamSource(stream).connect(analyser);
    void context.resume().catch(() => {});
    const samples = new Float32Array(analyser.fftSize);

    // A phone's browser goes silent in the background without a word.
    const hidden = () => {
      if (document.hidden) interrupt();
    };
    document.addEventListener('visibilitychange', hidden);
    recorder.start();
    const startedAt = performance.now();

    async function close(): Promise<void> {
      document.removeEventListener('visibilitychange', hidden);
      if (recorder.state !== 'inactive') recorder.stop();
      await stopped;
      // Only now the red dot on the tab goes out.
      stream.getTracks().forEach((track) => track.stop());
      void context.close().catch(() => {});
    }
    return {
      read() {
        analyser.getFloatTimeDomainData(samples);
        const power = samples.reduce((sum, v) => sum + v * v, 0) / samples.length;
        return { running: recorder.state === 'recording', ms: performance.now() - startedAt, db: 10 * Math.log10(power) };
      },
      async finish() {
        await close();
        return { base64: await toBase64(new Blob(pieces)), mime: type.startsWith('audio/mp4') ? 'audio/mp4' : 'audio/webm' };
      },
      discard: close,
    };
  });
