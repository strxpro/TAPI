/** The wall of photos. The first one is the biggest, here and at the guest's. Hold one and move it. */
import { useRef, useState } from 'react';
import { useMutation, useQuery } from '../../api';
import type { BizVenue, Id, NewPhoto, Photo as PhotoData } from '../../api/contract';
import { PLANS } from '../../config/business';
import { useT } from '../../i18n/core';
import { Button, feel, Icon, IconButton, Okno, Photo, Wait } from '../../kit';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Big, Sun } from '../dzis/Sun';
import { copy } from './copy';
import { profil } from './profil';
import { PhotoSource, Refused, Trouble, useBiz, usePhoto } from './common';
import { useGoing } from './useGoing';
import { useOrder } from './useOrder';
import './photos.css';

export default function Photos(props: ScreenProps<'biz.photos'>) {
  const t = useT(copy);
  const { venue, error, again } = useBiz();
  const head = { name: t('photosTitle'), help: 'biz.photos', onClose: () => router.back() } as const;
  if (error) return <Sun {...head} top={<Trouble error={error} onAgain={again} />} />;
  if (!venue) return <Sun {...head} top={<Wait blocks={[2, [1, 1], [1, 1]]} />} />;
  return <Wall key={venue.id} venue={venue} {...props} />;
}

function Wall({ venue, entryKey }: ScreenProps<'biz.photos'> & { venue: BizVenue }) {
  const t = useT(copy);
  const p = useT(profil);
  const owner = venue.role === 'owner';
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const plan = useQuery('biz.plan.get', { venueId: venue.id }, { enabled: owner });
  const max = plan.data?.limits.photos ?? PLANS[venue.plan].photos;
  const add = useMutation('biz.photos.add');
  const arrange = useMutation('biz.photos.arrange', {
    optimistic: (change, { venueId, photoIds }) =>
      change('biz.venue.get', (one) => (one.id === venueId ? { ...one, photos: photoIds.flatMap((id) => one.photos.find((photo) => photo.id === id) ?? []) } : one)),
  });
  const picked = usePhoto('venue');
  const [chosen, setChosen] = useState<Id | null>(null);
  const { going, remove: takeAway, commit } = useGoing((id) => arrange.run({ venueId: venue.id, photoIds: idsNow.current.filter((one) => one !== id) }));
  const photos = venue.photos.filter(({ id }) => id !== going);
  const byId = new Map(photos.map((photo) => [photo.id, photo]));
  const idsNow = useRef<Id[]>([]);
  idsNow.current = venue.photos.map(({ id }) => id);

  const { order, bind, move } = useOrder(photos.map(({ id }) => id), (photoIds) => {
    commit();
    void arrange.run({ venueId: venue.id, photoIds });
  }, !owner || photos.length < 2);

  const remove = (photo: PhotoData) => {
    setChosen(null);
    takeAway(photo.id, t('removing'));
  };
  const attach = async (photo: NewPhoto) => {
    const done = await add.run({ venueId: venue.id, photo });
    if (!done.ok) return;
    feel('zgoda');
    picked.clear();
  };

  const full = photos.length >= max;
  const one = chosen === null ? null : byId.get(chosen);
  const at = chosen === null ? -1 : order.indexOf(chosen);

  return (
    <Sun
      hue={venue.hue ?? 'biz'}
      name={t('photosTitle')}
      help="biz.photos"
      scrollRef={box}
      onClose={() => router.back()}
      footer={one ? (
        <div className="b-photo-do k-rise">
          <Button icon="edit" onPress={() => void sheets.ask('photo-look', { photoId: one.id }).then(() => setChosen(null))}>{p('looks')}</Button>
          <div>
            <IconButton size={56} icon="back" label={t('earlier')} disabled={at === 0} onPress={() => move(one.id, -1)} />
            <IconButton size={56} icon="next" label={t('later')} disabled={at === order.length - 1} onPress={() => move(one.id, 1)} />
            {at > 0 ? <Button look="soft" onPress={() => move(one.id, -at)}>{t('makeCover')}</Button> : null}
            <IconButton size={56} icon="trash" label={t('remove')} onPress={() => remove(one)} />
          </div>
        </div>
      ) : undefined}
      top={
        <>
          {photos.length ? (
            <div className="b-photo-top">
              <Big value={photos.length} unit={p('ofMax', { count: photos.length, max })} share={0.42} />
              <button type="button" data-press="" disabled={!owner} aria-label={p('look')} onPointerDown={() => feel('dotyk')} onClick={() => { const [first] = order; if (first) sheets.open('photo-look', { photoId: first }); }}><Okno photo={byId.get(order[0] ?? '') ?? null} kind={venue.kind} hue={venue} size={132} tall={1.14} /></button>
            </div>
          ) : <div className="b-photo-none"><h2>{t('noPhotos')}</h2><p>{t('noPhotosText')}</p></div>}
          {!owner ? <p className="su-note">{t('ownerOnly')}</p> : full ? null : <PhotoSource quiet={photos.length > 0} picked={picked} onPhoto={(photo) => void attach(photo)} />}
        </>
      }
    >
      {photos.length > 1 && owner ? <p className="su-text">{t('moveHint')}</p> : null}
      <div className="b-wall">
        {order.map((id, i) => {
          const photo = byId.get(id);
          if (!photo) return null;
          return (
            <button
              key={id}
              type="button"
              className="b-tile"
              data-press=""
              data-big={i === 0 || undefined}
              data-chosen={chosen === id || undefined}
              aria-pressed={chosen === id}
              aria-label={`${t('photoNo', { n: i + 1, all: order.length })}${i === 0 ? `, ${t('cover')}` : ''}`}
              disabled={!owner}
              onClick={() => (feel('ugiecie'), setChosen(chosen === id ? null : id))}
              {...(owner ? bind(id) : {})}
            >
              <Photo photo={photo} radius={i === 0 ? 28 : 22} />
              {i === 0 ? <span className="b-tile-word">{t('cover')}</span> : null}
            </button>
          );
        })}
        {picked.preview ? (
          <span className="b-tile" data-big={photos.length === 0 || undefined}>
            <span className="k-photo" style={{ borderRadius: 22 }}><img className="b-sending k-pulse" src={picked.preview} alt="" data-shown="" /></span>
            <span className="b-tile-word" role="status">{picked.failed || add.error ? '!' : t('sending')}</span>
          </span>
        ) : null}
      </div>
      {arrange.error ? <Refused error={arrange.error} /> : null}
      {add.error ? (
        <Refused error={add.error}>
          {picked.photo ? <Button size="small" busy={add.busy} onPress={() => picked.photo && void attach(picked.photo)}>{t('saveIt')}</Button> : null}
        </Refused>
      ) : null}
      {!owner ? null : full ? (
        <div className="b-refused">
          <span className="k-square"><Icon name="image" size={16} /></span>
          <div><b>{t('full')}</b><p>{t('fullText', { max })}</p><Button size="small" look="soft" onPress={() => router.push('biz.plan')}>{t('plans')}</Button></div>
        </div>
      ) : null}
    </Sun>
  );
}
