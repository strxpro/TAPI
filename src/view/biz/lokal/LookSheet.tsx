/** One photo in its window: the finger moves it, the slider brings it closer, and a thing without its background can step out in front. */
import { useState } from 'react';
import { data, describeError, isApiError, useMutation } from '../../api';
import type { PhotoCut } from '../../api/contract';
import { getPhoto } from '../../feel/bridge';
import { useT } from '../../i18n/core';
import { Button, feel, Okno, say, SheetHead, Wait } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { barwa } from '../../theme';
import { profil } from './profil';
import { Refused, useBiz } from './common';
import { Range, Under } from './Frame';
import './venue.css';

const WIDE = 196;
const TALL = 1.14;
const hold = (value: number) => Math.max(0, Math.min(1, value));

export default function LookSheet({ params: { photoId }, close }: SheetProps<'photo-look'>) {
  const t = useT(profil);
  const { venue, venueId } = useBiz();
  const photo = venue?.photos.find(({ id }) => id === photoId);
  const [look, setLook] = useState<{ x: number; y: number; zoom: number } | null>(null);
  const [cut, setCut] = useState<PhotoCut | null | undefined>(undefined);
  const [adding, setAdding] = useState(false);
  const save = useMutation('biz.photos.setLook');
  if (!venue || !photo) return <Wait blocks={[3]} />;
  const now = look ?? { ...photo.focal, zoom: photo.zoom ?? 1 };
  const shown = { ...photo, focal: { x: now.x, y: now.y }, zoom: now.zoom, cut: cut === undefined ? photo.cut ?? null : cut };
  const dirty = look !== null || cut !== undefined;

  const move = (dx: number, dy: number, closer: number) => {
    const zoom = Math.max(1, Math.min(3, now.zoom * closer));
    // How big the photo is drawn: it covers the window and is as many times closer as `zoom`.
    const ratio = photo.width / photo.height;
    const wide = Math.max(WIDE, WIDE * TALL * ratio) * zoom;
    setLook({ zoom, x: hold(now.x - dx / wide), y: hold(now.y - dy / (wide / ratio)) });
  };
  const add = async (from: 'library' | 'clipboard' = 'library') => {
    const got = await getPhoto({ from, cut: true }).catch(() => null);
    if (got?.status !== 'photo') return void (got?.status === 'empty' && say(t('cutText'), { at: 'top' }));
    setAdding(true);
    try {
      const { ref, width, height } = await data.engine.media.upload(got.file, 'cut');
      setCut({ ref, width, height });
      feel('zatrzask');
    } catch (error) {
      feel('opor');
      say(isApiError(error, 'invalid') ? t('cutBad') : describeError(error).title, { urgent: true });
    } finally {
      setAdding(false);
    }
  };
  const send = async () => {
    if (!dirty) return close();
    const done = await save.run({ venueId, photoId, ...(look && { focal: { x: look.x, y: look.y }, zoom: look.zoom }), ...(cut !== undefined && { cut }) });
    if (!done.ok) return;
    feel('zgoda');
    close();
  };
  return (
    <div className="bv-sheet" {...barwa(venue)}>
      <SheetHead title={t('look')} />
      <div className="bv-stage">
        <Under label={t('lookHow')} onMove={({ x, y, zoom }) => move(x, y, zoom)}><Okno photo={shown} kind={venue.kind} hue={venue} size={WIDE} tall={TALL} /></Under>
      </div>
      <Range label={t('closer')} value={now.zoom} min={1} max={3} step={0.02} onChange={(zoom) => move(0, 0, zoom / now.zoom)} />
      <div className="bv-cut">
        <span><b>{t('cut')}</b>{shown.cut ? null : <p>{t('cutText')}</p>}</span>
        <Button size="small" look="soft" icon={shown.cut ? 'trash' : 'plus'} busy={adding} onPress={() => (shown.cut ? (feel('cofnij'), setCut(null)) : void add())}>{t(shown.cut ? 'cutGone' : 'cutAdd')}</Button>
      </div>
      {save.error ? <Refused error={save.error} /> : null}
      <Button busy={save.busy} disabled={adding} onPress={() => void send()}>{t('keep')}</Button>
    </div>
  );
}
