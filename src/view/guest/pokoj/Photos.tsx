import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Room, RoomPhoto } from '../../api/contract';
import { data, isApiError, useMutation, useQuery, type ApiError } from '../../api';
import { asApiError } from '../../api/client';
import { getPhoto, open, storage } from '../../feel/bridge';
import { useFormat, useT } from '../../i18n/core';
import { Button, Empty, feel, Icon, Photo, say, TextButton, Wait } from '../../kit';
import { calm, onDraw, Spring, SPRINGS } from '../../motion';
import { sheets } from '../../shell/app';
import { cap, firstName, Refusal, serverNow, Trouble, useWords } from '../ekipa/parts';
import { copy } from './copy';

const openedKey = (roomId: string) => `tapi.room.opened.${roomId}`;

/** Sealed until the morning after. The server keeps the files; here is only the lid and the clock on it. */
export function Photos({ room, left }: { room: Room; left: number }) {
  const album = useQuery('rooms.photos', { roomId: room.id }, { pollMs: left <= 0 ? false : 20_000 });
  const photos = album.data ?? [];
  // The clock on the phone may be a moment ahead of the server: ask until the lid is really off.
  const late = left <= 0 && photos.some(({ photo }) => photo === null);
  const { refetch } = album;
  const { refetch: refetchRoom } = useQuery('rooms.get', { roomId: room.id });
  useEffect(() => {
    if (!late) return;
    const ask = () => {
      void refetch();
      void refetchRoom();
    };
    ask();
    const timer = setInterval(ask, 3000);
    return () => clearInterval(timer);
  }, [late, refetch, refetchRoom]);

  if (album.status === 'loading') return <Wait blocks={[2, 0.5]} />;
  if (album.status === 'error') return <Trouble error={album.error} onAgain={() => void album.refetch()} />;
  if (left > 0 || late) return <Sealed room={room} left={left} photos={photos} />;
  return <Opened roomId={room.id} photos={photos} />;
}

function clockOf(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const two = (n: number) => String(n).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}

function Sealed({ room, left, photos }: { room: Room; left: number; photos: readonly RoomPhoto[] }) {
  const t = useT(copy);
  const f = useFormat();
  const words = useWords();
  const [step, setStep] = useState<'idle' | 'busy' | ApiError>('idle');
  const add = useMutation('rooms.addPhoto', { reason: 'crew' });
  const remove = useMutation('rooms.removePhoto', { onSuccess: () => say(words.done.removed) });
  const mine = photos.filter((photo) => photo.mine).at(-1);

  const take = async (from: 'camera' | 'library') => {
    if (step === 'busy') return;
    setStep('busy');
    try {
      const shot = await getPhoto({ from });
      if (shot.status === 'denied') {
        const { off } = from === 'camera' ? words.permissions.cameraPhoto : words.permissions.photos;
        say(off, { action: t('settings'), undo: () => void open.settings() });
      }
      if (shot.status !== 'photo') return setStep('idle');
      const photo = await data.engine.media.upload(shot.file, 'room');
      const done = await add.run({ roomId: room.id, photo });
      if (done.ok) feel('klocek');
      setStep('idle');
    } catch (error) {
      setStep(asApiError(error));
    }
  };
  const days = Math.floor(left / 86_400_000);
  const when = t('opens', { when: f.moment(room.revealAt, { now: serverNow() }) });
  return (
    <>
      <section className="room-sealed k-rise" data-sealed="">
        <span className="room-lock"><Icon name="lock" size={22} /></span>
        <output aria-label={when}>{days >= 2 ? t('days', { count: days }) : clockOf(left)}</output>
        <p>{when}</p>
        {photos.length ? <div className="lids" aria-hidden="true">{photos.slice(0, 10).map((photo) => <span key={photo.id} className="k-quick" data-mine={photo.mine || undefined} />)}</div> : null}
        <small>{photos.length ? t('sealed', { count: photos.length }) : t('none')}</small>
      </section>
      <Button icon="camera" busy={step === 'busy'} {...(step === 'busy' && { label: t('uploading') })} onPress={() => void take('camera')}>{t('take')}</Button>
      <Button look="quiet" icon="image" disabled={step === 'busy'} onPress={() => void take('library')}>{t('pick')}</Button>
      {mine ? <div className="room-mid"><TextButton disabled={remove.busy} onPress={() => void remove.run({ roomId: room.id, photoId: mine.id })}>{t('removeSealed')}</TextButton></div> : null}
      {typeof step === 'object' && isApiError(step, 'invalid') ? <p className="room-note" role="alert">{t('badPhoto')}</p> : <Refusal error={typeof step === 'object' ? step : add.error} />}
    </>
  );
}

/** The first look at them is a small event: the lid presses in, opens and the photos come from under it. */
function Opened({ roomId, photos }: { roomId: string; photos: readonly RoomPhoto[] }) {
  const t = useT(copy);
  const under = useRef<HTMLDivElement>(null);
  const lid = useRef<HTMLDivElement>(null);
  const [closed, setClosed] = useState(() => photos.length > 0 && storage.get(openedKey(roomId)) === null);
  useEffect(() => {
    if (!closed) return;
    storage.set(openedKey(roomId), '1');
    if (calm()) return setClosed(false);
    const part = new Spring(0, SPRINGS.tap);
    const off = onDraw(() => {
      if (under.current) under.current.style.clipPath = part.p > 0.995 ? '' : `circle(${(part.p * 125).toFixed(1)}% at 50% 50%)`;
    });
    if (under.current) under.current.style.clipPath = 'circle(0% at 50% 50%)';
    feel('narasta');
    lid.current?.animate([{ transform: 'none' }, { transform: 'scale(0.94)', offset: 0.75 }, { transform: 'scale(1.03)' }], { duration: 620, easing: 'ease-in-out', fill: 'forwards' });
    const crack = setTimeout(() => {
      feel('pekniecie');
      lid.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, fill: 'forwards' });
      part.to(1);
    }, 620);
    const end = setTimeout(() => setClosed(false), 1700);
    return () => {
      clearTimeout(crack);
      clearTimeout(end);
      off();
      part.stop();
    };
    // Plays once for this opening.
  }, []);
  if (!photos[0]) return <Empty title={t('noPhotos')}>{t('noPhotosText')}</Empty>;
  return (
    <div className="album">
      {closed ? <div ref={lid} className="album-lid" aria-hidden="true"><Icon name="lock" size={34} /></div> : null}
      <div ref={under} className="album-photos">
        {photos.map((one, i) => {
          const name = firstName(one.author.name || t('someone'));
          return (
            <button key={one.id} type="button" data-press="" className="k-rise" style={{ '--turn': Math.min(i, 6) } as CSSProperties} aria-label={t('photoBy', { name })} onClick={() => sheets.open('room-photo', { roomId, photoId: one.id })}>
              <Photo photo={one.photo} />
              <span className="photo-by">{cap(name)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
