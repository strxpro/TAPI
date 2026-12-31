/** The sign of the venue: pick a picture, set it in the square with a finger, and see it at once in every place it will stand. */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { data, describeError, useMutation } from '../../api';
import { backdropOf } from '../../api/picture';
import { getPhoto, open } from '../../feel/bridge';
import { useT } from '../../i18n/core';
import { Button, feel, Icon, PinShape, say, SheetHead, TextButton, Wait, ZnakLokalu } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { barwa } from '../../theme';
import { profil } from './profil';
import { Refused, useBiz, useWords } from './common';
import { Range, Under } from './Frame';
import './venue.css';

/** The side of the picture that is sent, px. */
const SIDE = 512;
const MOST = 5;

interface Pic { url: string; image: HTMLImageElement; back: string }
/** The picture and the colour behind it: a sign on one colour goes on in that colour, a photograph has none. */
async function read(file: Blob): Promise<Pic & { photo: boolean }> {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  await image.decode();
  const small = document.createElement('canvas');
  small.width = small.height = 32;
  const brush = small.getContext('2d', { willReadFrequently: true });
  if (!brush) return { url, image, back: 'transparent', photo: true };
  brush.drawImage(image, 0, 0, 32, 32);
  const back = backdropOf(brush.getImageData(0, 0, 32, 32));
  return { url, image, back: back ?? 'transparent', photo: back === null };
}

export default function LogoSheet({ close }: SheetProps<'venue-logo'>) {
  const t = useT(profil);
  const w = useWords();
  const { venue, venueId } = useBiz();
  const [pic, setPic] = useState<Pic | null>(null);
  const [at, setAt] = useState({ x: 0, y: 0, zoom: 1 });
  const [sending, setSending] = useState(false);
  const [denied, setDenied] = useState(false);
  const [failed, setFailed] = useState<unknown>(null);
  const set = useMutation('biz.logo.set');
  const box = useRef<HTMLDivElement>(null);
  const url = pic?.url;
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  // At zoom 1 the whole picture stands in the square.
  const ratio = pic ? pic.image.naturalWidth / pic.image.naturalHeight : 1;
  const size = { w: Math.min(1, ratio) * at.zoom, h: Math.min(1, 1 / ratio) * at.zoom };
  const look = useMemo((): CSSProperties | undefined => pic ? {
    '--logo': `url("${pic.url}")`, '--back': pic.back === 'transparent' ? 'var(--sheen)' : pic.back,
    '--lw': `${size.w * 100}%`, '--lh': `${size.h * 100}%`, '--lx': `${(0.5 + at.x) * 100}%`, '--ly': `${(0.5 + at.y) * 100}%`,
  } as CSSProperties : undefined, [pic, size.w, size.h, at.x, at.y]);
  if (!venue) return <Wait blocks={[2, 1]} />;

  const pick = async () => {
    const got = await getPhoto({ from: 'library', cut: true, maxEdge: 1600 }).catch(() => null);
    if (got?.status === 'denied') return setDenied(true);
    if (got?.status !== 'photo') return;
    try {
      const next = await read(got.file);
      const wide = Math.max(next.image.naturalWidth / next.image.naturalHeight, next.image.naturalHeight / next.image.naturalWidth);
      setFailed(null);
      setPic(next);
      // A photograph fills the square, a sign gets air around it.
      setAt({ x: 0, y: 0, zoom: next.photo ? wide : 0.82 });
      feel('zatrzask');
    } catch (error) {
      say(describeError(error).title, { urgent: true });
    }
  };
  const move = (dx: number, dy: number, closer: number) => {
    const side = box.current?.offsetWidth || 1;
    setAt((now) => {
      const zoom = Math.max(0.4, Math.min(MOST, now.zoom * closer));
      const most = 0.5 + zoom / 2 - 0.12;
      const hold = (value: number) => Math.max(-most, Math.min(most, value));
      return { zoom, x: hold(now.x * (zoom / now.zoom) + dx / side), y: hold(now.y * (zoom / now.zoom) + dy / side) };
    });
  };
  const send = async () => {
    if (!pic || sending) return;
    setSending(true);
    setFailed(null);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = SIDE;
      const brush = canvas.getContext('2d');
      if (!brush) throw new Error('no 2d canvas');
      if (pic.back !== 'transparent') {
        brush.fillStyle = pic.back;
        brush.fillRect(0, 0, SIDE, SIDE);
      }
      brush.imageSmoothingQuality = 'high';
      brush.drawImage(pic.image, (0.5 + at.x - size.w / 2) * SIDE, (0.5 + at.y - size.h / 2) * SIDE, size.w * SIDE, size.h * SIDE);
      const blob = await new Promise<Blob>((done, no) => canvas.toBlob((made) => (made ? done(made) : no(new Error('empty picture'))), 'image/png'));
      const logo = await data.engine.media.upload(blob, 'logo');
      const saved = await set.run({ venueId, logo });
      if (saved.ok) {
        feel('stempel');
        say(t('logoDone'), { tone: 'yes' });
        close();
      } else setFailed(saved.error);
    } catch (error) {
      feel('odmowa');
      setFailed(error);
    } finally {
      setSending(false);
    }
  };
  const drop = async () => {
    const saved = await set.run({ venueId, logo: null });
    if (!saved.ok) return setFailed(saved.error);
    feel('cofnij');
    say(t('logoGone'));
    close();
  };
  /** The new sign where there is one, the one that works now where there is none. */
  const sign = (side: number, rim = false) => pic ? <span className="bv-sign" data-rim={rim || undefined} style={{ ...look, width: side, height: side }} /> : <ZnakLokalu venue={venue} size={side} rim={rim} />;

  return (
    <div className="bv-sheet" {...barwa(venue)}>
      <SheetHead title={t(venue.logo || pic ? 'logo' : 'logoEmpty')} />
      <div ref={box} className="bv-square">
        {pic ? <Under label={t('drag')} onMove={({ x, y, zoom }) => move(x, y, zoom)}><span className="bv-sign" style={look} /></Under>
          : <button type="button" data-press="" aria-label={t('pickLogo')} onPointerDown={() => feel('dotyk')} onClick={() => void pick()}><ZnakLokalu venue={venue} size={96} /><i aria-hidden="true"><Icon name="plus" size={26} weight={2.8} /></i></button>}
      </div>
      {pic ? <Range label={t('closer')} value={at.zoom} min={0.4} max={MOST} step={0.02} onChange={(zoom) => move(0, 0, zoom / at.zoom)} /> : venue.logo ? null : <p className="su-text">{t('logoText')}</p>}
      <div className="bv-sizes" aria-hidden="true">
        <span className="bv-size-map"><PinShape size={74} />{sign(34)}</span>
        <span className="bv-size-row">{sign(44)}<b>{venue.name}</b></span>
        <span className="bv-size-small">{sign(28)}</span>
      </div>
      {denied ? <div className="bv-say"><p>{w.permissions.photos.off}</p><Button size="small" onPress={() => void open.settings()}>{w.buttons.openSettings}</Button></div> : null}
      {failed ? <Refused error={failed} /> : null}
      {pic ? <Button icon="check" busy={sending} onPress={() => void send()}>{t('use')}</Button> : null}
      <Button look={pic ? 'soft' : 'main'} icon="image" disabled={sending} onPress={() => void pick()}>{t(pic || venue.logo ? 'another' : 'pickLogo')}</Button>
      {venue.logo && !pic ? <TextButton disabled={set.busy} onPress={() => void drop()}>{t('drop')}</TextButton> : null}
    </div>
  );
}
