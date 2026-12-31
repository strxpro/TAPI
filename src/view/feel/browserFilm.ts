/** Films in a plain browser: the page keeps the file and hands it over in pieces, the way the phone does. */
import { BridgeError, type FilmRequest, type FilmResult, type PhotoResult } from '../../bridge/protocol';

type Encode = (file: Blob) => Promise<Extract<PhotoResult, { status: 'photo' }>>;

let held: { id: string; file: Blob } | null = null;
let count = 0;

const pick = ({ from }: FilmRequest) =>
  new Promise<File | undefined>((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = from === 'camera' ? 'video/*' : 'image/*,video/*';
    if (from === 'camera') input.setAttribute('capture', 'environment');
    input.onchange = () => resolve(input.files?.[0]);
    input.addEventListener('cancel', () => resolve(undefined));
    input.click();
  });

export async function get(request: FilmRequest, encode: Encode): Promise<FilmResult> {
  const file = await pick(request);
  if (!file) return { status: 'cancelled' };
  if (file.type.startsWith('image/')) return encode(file);
  if (file.size > request.sourceBytes) return { status: 'too_big' };
  held = { id: `film-${++count}`, file };
  return { status: 'film', id: held.id, bytes: file.size, mime: file.type || 'video/mp4' };
}

export async function part(id: string, at: number, length: number): Promise<{ base64: string }> {
  if (held?.id !== id) throw new BridgeError('failed', 'no such film');
  const piece = held.file.slice(at, at + length);
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new BridgeError('failed', 'the film cannot be read'));
    reader.readAsDataURL(piece);
  });
  return { base64: url.slice(url.indexOf(',') + 1) };
}

export function drop(id: string): null {
  if (held?.id === id) held = null;
  return null;
}
