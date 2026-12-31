/**
 * An unfinished registration, kept on this phone after every answer: the app may be closed in the middle of it, and then
 * it opens on the very same question. Nothing of it goes to the server before the terms are accepted.
 */
import type { Id } from '../../api/contract';
import { storage } from '../../feel/bridge';
import { STEPS, type Draft, type StepId } from './braki';

const KEY = 'guest.join';

export interface Started {
  /** Whose it is: another person on this phone starts clean. */
  id: Id;
  at: StepId;
  /** The questions as they were counted at the start, so „3 z 9” stays „3 z 9”. */
  list: StepId[];
  draft: Draft;
}
type Written = Omit<Started, 'draft'> & { draft: Omit<Draft, 'photo'> & { photo: string | null } };

/** With the photo as it was picked. Only while the app is open. */
let now: Started | null = null;
/** The photo as text for the storage; made once for a file. */
let pictured: { file: Blob; text: string } | null = null;

const isStep = (step: unknown): step is StepId => STEPS.includes(step as StepId);

function photoFrom(text: string | null): Draft['photo'] {
  const [head, body] = text?.split(',') ?? [];
  const type = head?.match(/^data:(image\/[\w.+-]+);base64$/)?.[1];
  if (!text || !type || !body) return null;
  try {
    const file = new Blob([Uint8Array.from(atob(body), (sign) => sign.charCodeAt(0))], { type });
    pictured = { file, text };
    return { file, url: URL.createObjectURL(file) };
  } catch {
    return null;
  }
}

export function started(id: Id): Started | null {
  if (now) return now.id === id ? now : null;
  try {
    const kept = JSON.parse(storage.get(KEY) ?? 'null') as Written | null;
    if (!kept || kept.id !== id || !isStep(kept.at) || !kept.list?.length || !kept.list.every(isStep) || !kept.list.includes(kept.at)) return null;
    now = { ...kept, draft: { ...kept.draft, photo: photoFrom(kept.draft.photo) } };
    return now;
  } catch {
    // An older shape: start clean.
    return null;
  }
}

export function keep(next: Started): void {
  now = next;
  const { photo, ...said } = next.draft;
  const write = (text: string | null): void => void storage.set(KEY, JSON.stringify({ ...next, draft: { ...said, photo: text } } satisfies Written)).catch(() => undefined);
  if (!photo) return write(null);
  if (pictured?.file === photo.file) return write(pictured.text);
  write(null);
  const reader = new FileReader();
  reader.onload = () => {
    pictured = { file: photo.file, text: String(reader.result) };
    // An answer given meanwhile is written with the photo too.
    if (now?.draft.photo?.file === photo.file) keep(now);
  };
  reader.readAsDataURL(photo.file);
}

export function forget(): void {
  now = null;
  pictured = null;
  if (storage.get(KEY) !== null) void storage.set(KEY, null).catch(() => undefined);
}
