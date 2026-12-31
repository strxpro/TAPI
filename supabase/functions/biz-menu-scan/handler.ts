/**
 * `biz.menu.scan`: a photo of the menu card, or the whole card as a PDF → `MenuDraft`. Saves nothing, the owner accepts it first.
 *
 * The database checks everything about the person, the venue, the photo and the daily limit in one step
 * (`edge_menu_scan_begin`, called with the person's own token) and counts the try before it costs anything.
 */
import { MENU_SCAN, type MenuDraft, PHOTO_BYTES } from '../_shared/contract.ts';
import { asCaller, asService, broken, download, failure, isRecord, tokenOf } from '../_shared/db.ts';
import { ask } from '../_shared/gemini.ts';
import { forApp } from '../_shared/http.ts';
import { RULES, SCHEMA, toDraft } from './draft.ts';

/** A full card takes 20–30 seconds. The app should wait 70. */
const READ_MS = 55_000;
/** Enough for 300 items. */
const MAX_TOKENS = 32_000;

/** By the first bytes: a name or a header can say anything. */
export function fileType(bytes: Uint8Array): 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf' | null {
  const at = (from: number, ...expected: number[]) => expected.every((byte, i) => bytes[from + i] === byte);
  if (at(0, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp';
  if (at(0, 0x25, 0x50, 0x44, 0x46, 0x2d)) return 'application/pdf';
  return null;
}

/**
 * Pages of a PDF, as far as they can be counted without unpacking it. A file that packs them away gives 0: it is then
 * read, because the rules stop after `MENU_SCAN.pdfPages` anyway.
 */
export function pagesOf(pdf: Uint8Array): number {
  const words = new TextDecoder('latin1').decode(pdf);
  return words.match(/\/Type\s*\/Page(?![a-zA-Z])/g)?.length ?? 0;
}

function base64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 32_768) binary += String.fromCharCode(...bytes.subarray(i, i + 32_768));
  return btoa(binary);
}

/** How a try ended. `not_billed` gives it back to the daily limit. */
type Outcome = 'ok' | 'empty' | 'failed' | 'not_billed';

async function read(bucket: string, path: string, end: (outcome: Outcome) => void): Promise<MenuDraft> {
  // The name only says how much to read; what is inside is checked below.
  const named = path.endsWith('.pdf');
  const photo = await download(bucket, path, named ? MENU_SCAN.pdfBytes : PHOTO_BYTES);
  if (photo === null) throw failure('invalid', { fields: { photo: 'unknown' } });
  if (photo === 'too_big') throw failure('invalid', { fields: { photo: 'too_big' } });
  const mimeType = fileType(photo);
  if (!mimeType || (mimeType === 'application/pdf') !== named) {
    throw failure('invalid', { fields: { photo: 'format' } });
  }
  if (named && pagesOf(photo) > MENU_SCAN.pdfPages) throw failure('invalid', { fields: { photo: 'too_long' } });

  end('failed');
  const answer = await ask({
    rules: RULES,
    parts: [{ inlineData: { mimeType, data: base64(photo) } }, { text: 'Copy this menu card.' }],
    schema: SCHEMA,
    temperature: 0,
    maxOutputTokens: MAX_TOKENS,
    timeoutMs: READ_MS,
  });
  if (!answer.ok) {
    if (answer.why === 'off' || answer.why === 'refused') end('not_billed');
    if (answer.why === 'off') throw failure('not_allowed', { reason: 'off' });
    if (answer.why === 'blocked') throw failure('invalid', { fields: { photo: 'unknown' } });
    throw broken(`menu not read: ${answer.why}`);
  }
  const draft = toDraft(answer.value);
  if (!draft) throw broken('menu not read: wrong shape');
  end(draft.sections.length ? 'ok' : 'empty');
  return draft;
}

export default forApp(async (body, request) => {
  const token = tokenOf(request);
  if (!token) throw failure('not_signed_in', {});
  const { venueId, photo } = body;
  if (typeof venueId !== 'string' || !venueId) throw failure('invalid', { fields: { venueId: 'required' } });
  if (typeof photo !== 'string' || !/^private\/[\w./-]{1,200}$/.test(photo) || photo.includes('..')) {
    throw failure('invalid', { fields: { photo: photo ? 'format' : 'required' } });
  }

  const scan = await asCaller('edge_menu_scan_begin', { p: { venueId, photo } }, token);
  if (
    !isRecord(scan) || typeof scan.scanId !== 'string' || typeof scan.bucket !== 'string' || typeof scan.path !== 'string'
  ) throw broken('the database gave no scan');

  let outcome: Outcome = 'not_billed';
  try {
    return await read(scan.bucket, scan.path, (next) => (outcome = next));
  } finally {
    // The answer is worth more than the note about it.
    await asService('edge_menu_scan_end', { p: { scanId: scan.scanId, outcome } }).catch(() => {});
  }
});
