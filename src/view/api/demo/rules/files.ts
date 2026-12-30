import type { MediaRef, NewPhoto, Photo, UploadPurpose } from '../../contract';
import { invalid, newId, type UserCtx } from '../context';

/** Attaches a file only when the same person sent it for this purpose and nothing uses it yet. */
export function attach(ctx: UserCtx, field: string, ref: MediaRef, purpose: UploadPurpose): Photo {
  const upload = ctx.db.get('uploads', ref);
  if (!upload || upload.personId !== ctx.me.id || upload.purpose !== purpose || upload.used) return invalid(field, 'unknown');
  ctx.db.patch('uploads', ref, { used: true });
  return { id: newId(ctx), ...upload.photo };
}

/** The sizes and the colour come from the upload; from the caller only the point that must stay in view. */
export function attachPhoto(ctx: UserCtx, field: string, photo: NewPhoto, purpose: UploadPurpose): Photo {
  const file = attach(ctx, `${field}.ref`, photo?.ref, purpose);
  const inside = (value: unknown): value is number => typeof value === 'number' && value >= 0 && value <= 1;
  return inside(photo.focal?.x) && inside(photo.focal?.y) ? { ...file, focal: { x: photo.focal.x, y: photo.focal.y } } : file;
}
