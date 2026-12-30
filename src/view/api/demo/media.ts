/** Files of the demo: sample photos built into the app, and what the person added, kept on the phone. */
import { LIMITS } from '../../config/business';
import { ApiError, type MediaClient, type NewPhoto, type UploadPurpose } from '../contract';
import { underConstruction } from '../building';
import { redraw } from '../picture';
import { fail, newId, overLimit, type Ctx } from './context';
import { faultFor } from './faults';
import { isRevealed, memberId } from './rules/rooms';
import type { UploadRow } from './schema';
import { sampleUrl } from './seed/photos';
import type { DemoStorage } from './store';

export const FILE_KEY = 'demo.file.';
const PRIVATE: ReadonlySet<UploadPurpose> = new Set<UploadPurpose>(['room', 'document', 'menu_scan', 'talk', 'talk_picture']);
/** The storage of a browser holds about 5 MB together, so the demo keeps smaller pictures than the server. */
const EDGE = 1_000;
const MAX_FILES = 40;

export type ShrinkPhoto = (file: Blob) => Promise<{ dataUrl: string; width: number; height: number; color: string }>;

const shrinkInBrowser: ShrinkPhoto = async (file) => {
  const { blob, color, ...size } = await redraw(file);
  const image = await createImageBitmap(blob);
  const scale = Math.min(1, EDGE / Math.max(size.width, size.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(size.width * scale));
  canvas.height = Math.max(1, Math.round(size.height * scale));
  const paint = canvas.getContext('2d');
  if (!paint) throw new ApiError('server', { ref: null });
  paint.imageSmoothingQuality = 'high';
  paint.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return { dataUrl: canvas.toDataURL('image/jpeg', 0.72), width: canvas.width, height: canvas.height, color };
};

interface Options {
  storage: DemoStorage;
  shrink: ShrinkPhoto | undefined;
  context: () => Ctx;
  transaction: <T>(work: () => T) => T;
}

/** Public files open for everybody. A photo of an evening: for those who are in the room, after it unlocks. */
function mayOpen(ctx: Ctx, upload: UploadRow): boolean {
  if (!upload.id.startsWith('private/')) return true;
  if (!ctx.me) return false;
  if (upload.purpose !== 'room') return ctx.me.isAdmin || upload.personId === ctx.me.id;
  const photo = ctx.db.all('roomPhotos').find((row) => row.photo.ref === upload.id);
  if (!photo) return upload.personId === ctx.me.id;
  const room = ctx.db.get('rooms', photo.roomId);
  return room !== undefined && isRevealed(ctx, room) && ctx.db.get('roomMembers', memberId(room.id, ctx.me.id)) !== undefined;
}

export function createDemoMedia({ storage, shrink = shrinkInBrowser, context, transaction }: Options): MediaClient {
  return {
    async upload(file, purpose) {
      await faultFor('media.upload');
      const { me } = context();
      if (!me) return fail('not_signed_in', {});
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return fail('invalid', { fields: { photo: 'format' } });
      const { dataUrl, ...size } = await shrink(file);
      if (dataUrl.length > LIMITS.photoBytes) return fail('invalid', { fields: { photo: 'too_big' } });
      const ctx = context();
      if (ctx.db.by('uploads', 'personId', me.id).length >= MAX_FILES) return overLimit('photos', MAX_FILES);
      const photo: NewPhoto = { ref: `${PRIVATE.has(purpose) ? 'private' : 'public'}/${purpose}/${newId(ctx)}.jpg`, ...size, focal: { x: 0.5, y: 0.5 } };
      try {
        await storage.set(FILE_KEY + photo.ref, dataUrl);
      } catch {
        // The phone has no more room.
        return overLimit('photos', ctx.db.by('uploads', 'personId', me.id).length);
      }
      transaction(() => ctx.db.put('uploads', { id: photo.ref, personId: me.id, purpose, at: ctx.at, bytes: dataUrl.length, used: false, photo }));
      return photo;
    },
    async uploadVoice() {
      throw underConstruction();
    },
    async url(ref) {
      const sample = sampleUrl(ref);
      if (sample !== null) return sample;
      const ctx = context();
      const upload = ctx.db.get('uploads', ref);
      const url = upload && mayOpen(ctx, upload) ? await storage.get(FILE_KEY + ref) : null;
      if (!url) return fail('not_found', {});
      return url;
    },
  };
}
