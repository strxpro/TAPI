/** Pictures taken out of a film: the first one for those who do not play it, a few small ones for the strip. */

/** A phone that will not show the film in this time will not show it at all. */
const PATIENCE_MS = 6_000;

const heard = (video: HTMLVideoElement, what: 'loadeddata' | 'seeked') =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('film: silence')), PATIENCE_MS);
    const done = (go: () => void) => () => (clearTimeout(timer), go());
    video.addEventListener(what, done(resolve), { once: true });
    video.addEventListener('error', done(() => reject(new Error('film: does not play'))), { once: true });
  });

export interface Stills {
  at(second: number, edge: number, quality?: number): Promise<Blob>;
  close(): void;
}

/** Rejects when this phone cannot play the film. */
export async function stillsOf(url: string): Promise<Stills> {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  const ready = heard(video, 'loadeddata');
  video.src = url;
  video.load();
  await ready;
  return {
    async at(second, edge, quality = 0.8) {
      const goal = Math.min(Math.max(0.001, second), Math.max(0.001, video.duration - 0.05));
      if (Math.abs(video.currentTime - goal) > 0.0005) {
        const there = heard(video, 'seeked');
        video.currentTime = goal;
        await there;
      }
      const scale = Math.min(1, edge / Math.max(video.videoWidth, video.videoHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
      canvas.getContext('2d', { alpha: false })?.drawImage(video, 0, 0, canvas.width, canvas.height);
      return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('film: no picture'))), 'image/jpeg', quality));
    },
    close() {
      video.removeAttribute('src');
      video.load();
    },
  };
}
