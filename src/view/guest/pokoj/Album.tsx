/** Photos of the evening. Sealed until the morning after: the server keeps the files, here is only the lid and the clock on it. */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { Id, Room, RoomPhoto, TalkPhoto } from '../../api/contract';
import { data, isApiError, useCountdown, useMutation, useQuery, type ApiError } from '../../api';
import { asApiError } from '../../api/client';
import { ROOM } from '../../config/business';
import { getPhoto, open, storage } from '../../feel/bridge';
import { useFormat, useT } from '../../i18n/core';
import { Button, Empty, feel, Icon, Photo, say, Wait } from '../../kit';
import { calm, onDraw, Spring, SPRINGS } from '../../motion';
import { sheets } from '../../shell/app';
import { firstName, Odmowa, serverNow, Trouble, Twarz, useWords } from '../rozmowa/parts';
import { Viewer } from '../rozmowa/Viewer';
import { copy } from './copy';
import './pokoj.css';

const openedKey = (roomId: string) => `tapi.room.opened.${roomId}`;

export default function Album({ roomId, entryKey }: { roomId: Id; entryKey: string; active: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const room = useQuery('rooms.get', { roomId });
  const left = useCountdown(room.data?.revealAt ?? null);
  const album = useQuery('rooms.photos', { roomId }, { pollMs: left <= 0 ? false : 20_000 });
  const photos = album.data ?? [];
  // The clock on the phone may be a moment ahead of the server: ask until the lid is really off.
  const late = Boolean(room.data) && left <= 0 && photos.some(({ photo }) => photo === null);
  const { refetch } = album;
  const { refetch: refetchRoom } = room;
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

  if (album.status === 'loading' || room.status === 'loading') return <Wait blocks={[2, 0.5]} />;
  if (room.status === 'error') return <Trouble error={room.error} onAgain={() => void room.refetch()} />;
  if (album.status === 'error') return <Trouble error={album.error} onAgain={() => void album.refetch()} />;
  if (left > 0 || late) return <Sealed room={room.data} left={left} photos={photos} />;
  const last = new Date(Date.parse(room.data.revealAt) + ROOM.keepDays * 86_400_000).toISOString();
  return <div className="e-scroll e-album" data-scroller=""><Opened roomId={roomId} entryKey={entryKey} photos={photos} /><p className="t-note">{t('keep', { date: f.date(last) })}</p></div>;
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
  const remove = useMutation('rooms.removePhoto', { onSuccess: () => { feel('cofnij'); say(words.done.removed); } });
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
    <div className="e-sealed">
      <section data-sealed="">
        <div className="e-lids" aria-hidden="true">{(photos.length ? photos.slice(-9) : [null, null, null]).map((photo, i) => <span key={photo?.id ?? i} data-none={photo ? undefined : ''} data-mine={photo?.mine || undefined} style={{ '--i': i, '--of': Math.min(9, photos.length || 3) } as CSSProperties}><Icon name="lock" size={20} weight={2.4} /></span>)}</div>
        <output aria-label={when}>{days >= 2 ? t('days', { count: days }) : clockOf(left)}</output>
        <p>{when}</p>
        <small>{photos.length ? t('sealed', { count: photos.length }) : t('none')}</small>
      </section>
      {typeof step === 'object' && isApiError(step, 'invalid') ? <p className="t-refusal" role="alert">{t('badPhoto')}</p> : <Odmowa error={typeof step === 'object' ? step : (add.error ?? remove.error)} />}
      {mine ? <button type="button" className="t-morebtn" data-press="" disabled={remove.busy} onClick={() => void remove.run({ roomId: room.id, photoId: mine.id })}>{t('removeSealed')}</button> : null}
      <div className="t-pairbtn"><Button look="soft" icon="image" disabled={step === 'busy'} onPress={() => void take('library')}>{t('pick')}</Button><Button icon="camera" grow={1.3} busy={step === 'busy'} {...(step === 'busy' && { label: t('uploading') })} onPress={() => void take('camera')}>{t('take')}</Button></div>
    </div>
  );
}

/** The first look at them is a small event: the lid presses in, opens and the photos come from under it. */
function Opened({ roomId, entryKey, photos }: { roomId: string; entryKey: string; photos: readonly RoomPhoto[] }) {
  const t = useT(copy);
  const words = useWords();
  const under = useRef<HTMLDivElement>(null);
  const lid = useRef<HTMLDivElement>(null);
  const [closed, setClosed] = useState(() => photos.length > 0 && storage.get(openedKey(roomId)) === null);
  const [shown, setShown] = useState<Id | null>(null);
  const remove = useMutation('rooms.removePhoto', { onSuccess: () => { feel('cofnij'); say(words.done.removed); } });
  const all = useMemo<TalkPhoto[]>(() => photos.flatMap(({ id, at, author, mine, photo }, i) => (photo ? [{ messageId: id, no: i, at, author, me: mine, photo, text: null }] : [])), [photos]);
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
  if (!all.length) return <Empty icon="camera" title={t('noPhotos')}>{t('noPhotosText')}</Empty>;
  return (
    <div className="album">
      {closed ? <div ref={lid} className="album-lid" aria-hidden="true"><Icon name="lock" size={34} /></div> : null}
      <div ref={under} className="album-photos">
        {all.map((one, i) => {
          const name = one.me ? t('you') : firstName(one.author.name || t('someone'));
          return (
            <button key={one.messageId} type="button" data-press="" data-big={i % 5 === 0 || undefined} aria-label={t('photoBy', { name })} onClick={() => { feel('rosnie'); setShown(one.messageId); }}>
              <Photo photo={one.photo} radius={0} style={{ width: '100%', height: '100%' }} />
              <span className="photo-by"><Twarz who={one.author} size={24} rim /></span>
            </button>
          );
        })}
      </div>
      {shown ? (
        <Viewer entryKey={entryKey} photos={all} start={shown} onClose={() => setShown(null)} tools={(one) => (one.me
          ? <button type="button" data-press="" disabled={remove.busy} onClick={() => void remove.run({ roomId, photoId: one.messageId }).then(({ ok }) => { if (ok && all.length < 2) setShown(null); })}><Icon name="trash" size={18} />{t('drop')}</button>
          : <button type="button" data-press="" onClick={() => { feel('dotyk'); sheets.open('report', { target: 'room_photo', targetId: one.messageId }); }}><Icon name="flag" size={18} />{words.buttons.report}</button>)}
        />
      ) : null}
    </div>
  );
}
