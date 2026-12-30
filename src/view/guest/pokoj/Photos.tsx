import { useEffect, useRef, useState } from 'react';
import type { Room, RoomPhoto } from '../../api/contract';
import { data, isApiError, useMutation, useQuery, type ApiError } from '../../api';
import { asApiError } from '../../api/client';
import { getPhoto, open, storage } from '../../feel/bridge';
import { useFormat, useT } from '../../i18n/core';
import { Block, Button, Empty, feel, Line, Photo, say, Stack, Text, Wait, Word, type BlockHandle } from '../../kit';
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

  if (album.status === 'loading') return <Block grow={3.6}><Wait blocks={[2, 1]} tone="tint" /></Block>;
  if (album.status === 'error') return <Trouble grow={3.6} error={album.error} onAgain={() => void album.refetch()} />;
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
  const lid = useRef<BlockHandle>(null);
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
      if (done.ok) {
        feel('klocek');
        lid.current?.hit(140, 60, 140, 60);
      }
      setStep('idle');
    } catch (error) {
      setStep(asApiError(error));
    }
  };
  const days = Math.floor(left / 86_400_000);
  return (
    <Stack grow={3.6}>
      <Block ref={lid} tone="indigo" grow={3} pad="20px 22px" data={{ 'data-sealed': '' }}>
        <Text>{photos.length ? t('sealed', { count: photos.length }) : t('photos')}</Text>
        <Word align="middle" valign="middle" label={t('opens', { when: f.moment(room.revealAt, { now: serverNow() }) })}>{days >= 2 ? t('days', { count: days }) : clockOf(left)}</Word>
        {photos.length ? (
          <div className="lids" aria-hidden="true">{photos.slice(0, 10).map((photo) => <span key={photo.id} data-tone={photo.mine ? 'flip' : 'deep'} />)}</div>
        ) : null}
        <Text kind="small">{photos.length ? t('opens', { when: f.moment(room.revealAt, { now: serverNow() }) }) : t('none')}</Text>
      </Block>
      <Line grow={0.95}>
        <Block tone="active" grow={1.5} pad="12px 18px" className={step === 'busy' ? 'k-breathe' : ''} disabled={step === 'busy'} onPress={() => void take('camera')}><Word align="middle" valign="middle">{step === 'busy' ? t('uploading') : t('take')}</Word></Block>
        <Block pad="12px 16px" disabled={step === 'busy'} onPress={() => void take('library')}><Word align="middle" valign="middle">{t('pick')}</Word></Block>
      </Line>
      {mine ? <div style={{ flex: 'none' }}><Button size="small" tone="block" busy={remove.busy} onPress={() => void remove.run({ roomId: room.id, photoId: mine.id })}>{t('removeSealed')}</Button></div> : null}
      {add.error || typeof step === 'object' ? <div style={{ flex: 'none' }}>{typeof step === 'object' && isApiError(step, 'invalid') ? <Text kind="small" style={{ padding: '6px 14px' }}><span role="alert">{t('badPhoto')}</span></Text> : <Refusal error={typeof step === 'object' ? step : add.error} />}</div> : null}
    </Stack>
  );
}

/** The first look at them is a small event: the lid bends, cracks and the photos come from under it. */
function Opened({ roomId, photos }: { roomId: string; photos: readonly RoomPhoto[] }) {
  const t = useT(copy);
  const under = useRef<HTMLDivElement>(null);
  const lid = useRef<BlockHandle>(null);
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
    lid.current?.scale(1.08, SPRINGS.press);
    const crack = setTimeout(() => {
      feel('pekniecie');
      lid.current?.hit(220, 220, 220, 220);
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
  if (!photos[0]) return <Empty grow={3.6} title={t('noPhotos')}>{t('noPhotosText')}</Empty>;
  const rest = photos.slice(1);
  const pairs = rest.flatMap((photo, i) => (i % 2 ? [] : [rest.slice(i, i + 2)]));
  /** A few of them fill the room there is; more scroll. */
  const few = photos.length <= 3;
  const tile = (one: RoomPhoto, height?: number) => (
    <Block key={one.id} pad={0} {...(height !== undefined && { height })} label={t('photoBy', { name: firstName(one.author.name || t('someone')) })} onPress={() => sheets.open('room-photo', { roomId, photoId: one.id })}>
      <Photo photo={one.photo} />
      <span className="photo-by k-text k-small" data-tone="active">{cap(firstName(one.author.name || t('someone')))}</span>
    </Block>
  );
  return (
    <div className="album" style={{ '--grow': 3.6 } as React.CSSProperties}>
      {closed ? <div className="album-lid"><Block ref={lid} tone="indigo"><Word align="middle" valign="middle">0:00</Word></Block></div> : null}
      <div ref={under} className="room-scroll album-photos">
        {few ? (
          <Stack style={{ flex: '1 1 0px' }}>{tile(photos[0])}{rest.length ? <Line grow={0.7}>{rest.map((one) => tile(one))}</Line> : null}</Stack>
        ) : (
          <>{tile(photos[0], 262)}{pairs.map((pair) => <Line key={pair[0]?.id} height={188}>{pair.map((one) => tile(one))}</Line>)}</>
        )}
      </div>
    </div>
  );
}
