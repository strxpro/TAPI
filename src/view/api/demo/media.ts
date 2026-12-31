/** Files of the demo: sample photos built into the app, and what the person added, kept on the phone. */
import { VOICE_ENDINGS, voiceMime } from '../../../bridge/voice';
import { FILM, LIMITS, TALK } from '../../config/business';
import { fotoUrl } from '../../config/foto';
import { ApiError, type Film, type MediaClient, type NewPhoto, type UploadPurpose, type Voice } from '../contract';
import { endingOf, menuPdf, redraw } from '../picture';
import { fail, invalid, newId, overLimit, type Ctx } from './context';
import { faultFor } from './faults';
import { seesThing } from './rules/capsules';
import { seesMoment } from './rules/moments';
import { isRevealed, memberId } from './rules/rooms';
import { canSee, placeOf } from './rules/talks';
import type { UploadRow } from './schema';
import { listedUrl } from './seed/listed';
import { sampleUrl } from './seed/photos';
import { sampleVoiceUrl } from './seed/voice';
import type { DemoStorage } from './store';

export const FILE_KEY = 'demo.file.';
const PRIVATE: ReadonlySet<UploadPurpose> = new Set<UploadPurpose>(['room', 'document', 'menu_scan', 'talk', 'talk_picture', 'moment', 'capsule']);
/** The storage of a browser holds about 5 MB together, so the demo keeps smaller pictures than the server. */
const EDGE = 1_000;
const MAX_FILES = 40;

type Shrunk = Omit<NewPhoto, 'ref' | 'cut' | 'focal'> & Partial<Pick<NewPhoto, 'focal'>> & { dataUrl: string };
export type ShrinkPhoto = (file: Blob, purpose: UploadPurpose) => Promise<Shrunk>;

const shrinkInBrowser: ShrinkPhoto = async (file, purpose) => {
  const { blob, ...photo } = await redraw(file, { cut: purpose === 'cut', logo: purpose === 'logo', edge: EDGE, quality: [0.72] });
  return { dataUrl: await dataUrlOf(blob, blob.type), ...photo };
};

interface Options {
  storage: DemoStorage;
  shrink: ShrinkPhoto | undefined;
  context: () => Ctx;
  transaction: <T>(work: () => T) => T;
}

/** The same bytes as one address, 32 kB at a time: one call cannot take them all. */
async function dataUrlOf(file: Blob, type: string): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let text = '';
  for (let i = 0; i < bytes.length; i += 32_768) text += String.fromCharCode(...bytes.subarray(i, i + 32_768));
  return `data:${type};base64,${btoa(text)}`;
}

/** Nobody before the opening, whoever put it in as little as the others. */
function mayOpenCapsule(ctx: Ctx, me: string, isAdmin: boolean, ref: string): boolean {
  const thing = ctx.db.all('capsuleThings').find(({ content }) => (content.type === 'photo' ? content.photo.ref : content.type === 'voice' ? content.voice.ref : null) === ref);
  return thing !== undefined && (seesThing(ctx, me, thing) || (isAdmin && ctx.db.by('reports', 'targetId', thing.id).some(({ target }) => target === 'capsule_thing')));
}

/** A story: as long as this person sees it; the admin when somebody has reported it. */
function mayOpenMoment(ctx: Ctx, me: string, isAdmin: boolean, ref: string): boolean {
  const row = ctx.db.all('moments').find(({ photo }) => photo?.ref === ref);
  return row !== undefined && (seesMoment(ctx, me, row) || (isAdmin && ctx.db.by('reports', 'targetId', row.id).some(({ target }) => target === 'moment')));
}

/** What is in a conversation opens for those who see that message; also for the admin when somebody reported it. */
function mayOpenTalk(ctx: Ctx, me: string, isAdmin: boolean, { id, personId, used }: UploadRow): boolean {
  if (!used) return personId === me;
  const head = ctx.db.all('talks').find(({ picture }) => picture?.ref === id);
  if (head) return placeOf(ctx, head.id, me) !== null;
  const message = ctx.db.all('roomMessages').find(({ content }) => (content.type === 'photo' ? content.photo.ref : content.type === 'voice' ? content.voice.ref : null) === id);
  if (!message) return mayOpenCapsule(ctx, me, isAdmin, id);
  const place = placeOf(ctx, message.roomId, me);
  return (place !== null && canSee(ctx, place.mine, message)) || (isAdmin && ctx.db.by('reports', 'targetId', message.id).some(({ target }) => target === 'room_message'));
}

/** Public files open for everybody. A photo of an evening: for those who are in the room, after it unlocks. */
function mayOpen(ctx: Ctx, upload: UploadRow): boolean {
  if (!upload.id.startsWith('private/')) return true;
  if (!ctx.me) return false;
  if (upload.purpose === 'talk' || upload.purpose === 'talk_picture') return mayOpenTalk(ctx, ctx.me.id, ctx.me.isAdmin, upload);
  if (upload.purpose === 'moment' || upload.purpose === 'capsule') {
    if (!upload.used) return upload.personId === ctx.me.id;
    return (upload.purpose === 'moment' ? mayOpenMoment : mayOpenCapsule)(ctx, ctx.me.id, ctx.me.isAdmin, upload.id);
  }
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
      // The demo reads no menus, and ten megabytes would fill its whole storage: the file is checked and let go.
      const pdf = purpose === 'menu_scan' ? await menuPdf(file) : null;
      if (pdf) {
        const { blob: _, ...page } = pdf;
        return { ref: `private/menu_scan/${newId(context())}.pdf`, ...page };
      }
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return fail('invalid', { fields: { photo: 'format' } });
      const { dataUrl, ...size } = await shrink(file, purpose);
      if (dataUrl.length > LIMITS.photoBytes) return fail('invalid', { fields: { photo: 'too_big' } });
      const ctx = context();
      if (ctx.db.by('uploads', 'personId', me.id).length >= MAX_FILES) return overLimit('photos', MAX_FILES);
      const ending = endingOf(/^data:([\w/]+)/.exec(dataUrl)?.[1] ?? '');
      const photo: NewPhoto = { ref: `${PRIVATE.has(purpose) ? 'private' : 'public'}/${purpose}/${newId(ctx)}.${ending}`, focal: { x: 0.5, y: 0.5 }, ...size };
      try {
        await storage.set(FILE_KEY + photo.ref, dataUrl);
      } catch {
        // The phone has no more room.
        return overLimit('photos', ctx.db.by('uploads', 'personId', me.id).length);
      }
      transaction(() => ctx.db.put('uploads', { id: photo.ref, personId: me.id, purpose, at: ctx.at, bytes: dataUrl.length, used: false, photo }));
      return photo;
    },
    async uploadVoice(file, { seconds, wave }) {
      await faultFor('media.upload');
      // The same questions in the same order as in `live.ts`.
      const upTo = (max: number) => (value: number) => Number.isInteger(value) && value >= 0 && value <= max;
      if (!upTo(TALK.voiceSeconds)(seconds) || seconds < 1 || wave.length !== TALK.waveBars || !wave.every(upTo(100))) return invalid('voice', 'format');
      if (file.size > TALK.voiceBytes) return invalid('voice', 'too_big');
      const type = voiceMime(new Uint8Array(await file.slice(0, 16).arrayBuffer())) ?? invalid('voice', 'format');
      const { me } = context();
      if (!me) return fail('not_signed_in', {});
      const dataUrl = await dataUrlOf(file, type);
      const ctx = context();
      const kept = ctx.db.by('uploads', 'personId', me.id).length;
      if (kept >= MAX_FILES) return overLimit('messages', MAX_FILES);
      const voice: Voice = { ref: `private/talk/${newId(ctx)}.${VOICE_ENDINGS[type]}`, seconds, wave: [...wave] };
      try {
        await storage.set(FILE_KEY + voice.ref, dataUrl);
      } catch {
        return overLimit('messages', kept);
      }
      transaction(() => ctx.db.put('uploads', { id: voice.ref, personId: me.id, purpose: 'talk', at: ctx.at, bytes: dataUrl.length, used: false, photo: null, voice }));
      return voice;
    },
    async uploadFilm(file, { seconds, width, height, sound }, { onProgress, signal } = {}) {
      await faultFor('media.upload');
      if (!(seconds > 0 && seconds <= FILM.seconds + 0.5)) return invalid('video', seconds > 0 ? 'too_long' : 'format');
      if (file.size > FILM.bytes) return invalid('video', 'too_big');
      const { me } = context();
      if (!me) return fail('not_signed_in', {});
      const kept = context().db.by('uploads', 'personId', me.id).filter(({ video }) => video).length;
      if (kept >= FILM.perDay) return overLimit('films', FILM.perDay);
      const film: Film = { ref: `film/story/${newId(context())}.mp4`, seconds, width, height, sound };
      const { keepFilm, dropFilm } = await import('./films');
      await keepFilm(film.ref, file).catch(() => overLimit('films', kept));
      if (signal?.aborted) {
        await dropFilm(film.ref);
        throw new DOMException('stopped', 'AbortError');
      }
      onProgress?.(1);
      const ctx = context();
      transaction(() => ctx.db.put('uploads', { id: film.ref, personId: me.id, purpose: 'story', at: ctx.at, bytes: file.size, used: false, photo: null, video: film }));
      return film;
    },
    async url(ref) {
      const sample = sampleUrl(ref) ?? listedUrl(ref) ?? fotoUrl(ref) ?? sampleVoiceUrl(ref);
      if (sample !== null) return sample;
      const ctx = context();
      const upload = ctx.db.get('uploads', ref);
      if (upload?.video) return (await (await import('./films')).filmUrl(ref)) ?? fail('not_found', {});
      const url = upload && mayOpen(ctx, upload) ? await storage.get(FILE_KEY + ref) : null;
      if (!url) return fail('not_found', {});
      return url;
    },
  };
}
