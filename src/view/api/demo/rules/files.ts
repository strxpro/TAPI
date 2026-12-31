import type { CutPose, Film, MediaRef, NewPhoto, NewVoice, Photo, PhotoCut, UploadPurpose, Voice } from '../../contract';
import { Check, invalid, newId, type Ctx, type UserCtx } from '../context';
import type { UploadRow } from '../schema';

function claim(ctx: UserCtx, field: string, ref: MediaRef, purpose: UploadPurpose): UploadRow {
  const upload = ctx.db.get('uploads', ref);
  if (!upload || upload.personId !== ctx.me.id || upload.purpose !== purpose || upload.used) return invalid(field, 'unknown');
  return ctx.db.patch('uploads', ref, { used: true });
}

/** Attaches a file only when the same person sent it for this purpose and nothing uses it yet. */
export function attach(ctx: UserCtx, field: string, ref: MediaRef, purpose: UploadPurpose): Photo {
  const { photo } = claim(ctx, field, ref, purpose);
  return photo ? { id: newId(ctx), ...photo } : invalid(field, 'unknown');
}
/** The length and the wave were checked when the recording came in. */
export const attachVoice = (ctx: UserCtx, field: string, voice: NewVoice): Voice =>
  claim(ctx, `${field}.ref`, voice?.ref, 'talk').voice ?? invalid(`${field}.ref`, 'unknown');

/** The length and the size were checked when the film came in. */
export const attachFilm = (ctx: UserCtx, field: string, film: Film): Film => claim(ctx, `${field}.ref`, film?.ref, 'story').video ?? invalid(`${field}.ref`, 'unknown');

const isPart = (value: unknown, min: number, max: number): value is number => typeof value === 'number' && value >= min && value <= max;
const short = (value: number): number => Math.round(value * 10_000) / 10_000;

/** A thing without its background: where it stands comes from the caller, everything else from the file. */
function cutOf(ctx: UserCtx, check: Check, field: string, cut: PhotoCut, old: PhotoCut | null | undefined): PhotoCut {
  const { ref, at, behind, pose } = cut;
  const isPose = (value: CutPose | undefined) => Array.isArray(value) && value.length === 3 && isPart(value[0], -0.5, 1.5) && isPart(value[1], -0.5, 1.5) && isPart(value[2], 0.1, 3);
  if (at && !(isPart(at.x, 0, 1) && isPart(at.y, 0, 1) && isPart(at.w, 0.02, 1))) check.add(`${field}.at`, 'format');
  if (behind !== undefined && !isPart(behind, 0, 1)) check.add(`${field}.behind`, 'format');
  if (pose && !(isPose(pose.pin) && isPose(pose.full))) check.add(`${field}.pose`, 'format');
  check.done();
  const file = old?.ref === ref ? old : (claim(ctx, `${field}.ref`, ref, 'cut').photo ?? invalid(`${field}.ref`, 'unknown'));
  const three = ([x, y, w]: CutPose): CutPose => [short(x), short(y), short(w)];
  return {
    ref: file.ref, width: file.width, height: file.height,
    ...(at && { at: { x: short(at.x), y: short(at.y), w: short(at.w) } }),
    ...(behind !== undefined && { behind: short(behind) }),
    ...(pose && { pose: { pin: three(pose.pin), full: three(pose.full) } }),
  };
}

export type Look = Partial<Pick<Photo, 'focal' | 'zoom' | 'cut'>>;
/** How a photo lies in the window. What is left out stays; `field` stands before the names of what is wrong. */
export function withLook(ctx: UserCtx, photo: Photo, { focal, zoom, cut }: Look, field = ''): Photo {
  const check = new Check();
  if (focal !== undefined && !(isPart(focal?.x, 0, 1) && isPart(focal.y, 0, 1))) check.add(`${field}focal`, 'format');
  if (zoom !== undefined && !isPart(zoom, 1, 3)) check.add(`${field}zoom`, 'format');
  if (cut !== undefined && cut !== null && (typeof cut !== 'object' || typeof cut.ref !== 'string')) check.add(`${field}cut.ref`, 'required');
  check.done();
  return {
    ...photo,
    ...(focal && { focal: { x: short(focal.x), y: short(focal.y) } }),
    ...(zoom !== undefined && { zoom: short(zoom) }),
    ...(cut !== undefined && { cut: cut && cutOf(ctx, check, `${field}cut`, cut, photo.cut) }),
  };
}

/** Only what stands in a window has a thing in front of it. */
const IN_WINDOW: ReadonlySet<UploadPurpose> = new Set<UploadPurpose>(['venue', 'offer', 'event', 'menu', 'story']);

/** The sizes and the colours come from the upload; from the caller only how it lies in the window. */
export function attachPhoto(ctx: UserCtx, field: string, photo: NewPhoto, purpose: UploadPurpose): Photo {
  const file = attach(ctx, `${field}.ref`, photo?.ref, purpose);
  const inside = (value: unknown): value is number => typeof value === 'number' && value >= 0 && value <= 1;
  const { zoom, cut } = photo;
  return withLook(ctx, file, {
    ...(inside(photo.focal?.x) && inside(photo.focal?.y) && { focal: photo.focal }),
    ...(zoom !== undefined && { zoom }),
    ...(cut !== undefined && IN_WINDOW.has(purpose) && { cut }),
  }, `${field}.`);
}

const IN_TALKS: ReadonlySet<UploadPurpose> = new Set<UploadPurpose>(['talk', 'talk_picture', 'room', 'moment', 'capsule']);
/** Files of messages, pictures, stories, capsules and sealed photos that are not there any more. One the admin has just removed waits until it cannot be undone. */
export function sweepFiles(ctx: Ctx): void {
  // A film lives as long as its story: nobody opens it later, and it is the heaviest thing there is.
  for (const { video, removedAt, expiresAt } of ctx.db.all('stories')) if (video && (removedAt !== null || expiresAt <= ctx.at) && ctx.db.get('uploads', video.ref)) ctx.db.remove('uploads', video.ref);
  const used = ctx.db.all('uploads').filter((row) => row.used && IN_TALKS.has(row.purpose));
  if (!used.length) return;
  const needed = new Set<MediaRef>();
  for (const { content } of ctx.db.all('roomMessages')) {
    if (content.type === 'photo') needed.add(content.photo.ref);
    if (content.type === 'voice') needed.add(content.voice.ref);
  }
  for (const { picture } of ctx.db.all('talks')) if (picture) needed.add(picture.ref);
  for (const { photo } of ctx.db.all('roomPhotos')) needed.add(photo.ref);
  for (const { photo } of ctx.db.all('moments')) if (photo) needed.add(photo.ref);
  for (const { content } of ctx.db.all('capsuleThings')) if (content.type !== 'text') needed.add(content.type === 'photo' ? content.photo.ref : content.voice.ref);
  for (const { before } of ctx.db.by('decisions', 'settled', false)) for (const [ref] of JSON.stringify(before).matchAll(/private\/[\w./-]+/g)) needed.add(ref);
  for (const { id } of used) if (!needed.has(id)) ctx.db.remove('uploads', id);
}
