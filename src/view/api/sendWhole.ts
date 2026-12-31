/**
 * Sends one file and says how much of it is gone. `fetch` cannot say that, so films do not go through the storage client.
 * Resolves with the status, `0` when the connection broke, and rejects only when it was stopped.
 */
export interface SendOptions {
  headers: Record<string, string>;
  onProgress?(part: number): void;
  signal?: AbortSignal;
}

/** Nothing has moved for this long: the lift doors have closed. A slow street is still moving. */
const SILENT_MS = 30_000;

export function sendWhole(url: string, file: Blob, { headers, onProgress, signal }: SendOptions): Promise<number> {
  return new Promise((resolve, reject) => {
    const stopped = () => new DOMException('stopped', 'AbortError');
    if (signal?.aborted) return reject(stopped());
    const request = new XMLHttpRequest();
    let silence: ReturnType<typeof setTimeout>;
    const listen = () => {
      clearTimeout(silence);
      silence = setTimeout(() => request.abort(), SILENT_MS);
    };
    const stop = () => request.abort();
    request.open('POST', url);
    for (const [name, value] of Object.entries(headers)) request.setRequestHeader(name, value);
    request.upload.onprogress = ({ loaded, total }) => {
      listen();
      if (total) onProgress?.(loaded / total);
    };
    request.onloadend = () => {
      clearTimeout(silence);
      signal?.removeEventListener('abort', stop);
      if (signal?.aborted) return reject(stopped());
      // The storage answers 400 and says the real number inside.
      let said = 0;
      try {
        said = Number((JSON.parse(request.responseText) as { statusCode?: unknown }).statusCode) || 0;
      } catch {
        // Not its words: a proxy, or nothing at all.
      }
      resolve(request.status === 200 ? 200 : request.status ? said || request.status : 0);
    };
    signal?.addEventListener('abort', stop);
    listen();
    request.send(file);
  });
}
