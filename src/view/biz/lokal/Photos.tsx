/** The wall of photos. The first one is the biggest, here and at the guest's. Hold one and move it. */
import { useRef, useState } from 'react';
import { useMutation, useQuery } from '../../api';
import type { BizVenue, Id, NewPhoto, Photo as PhotoData } from '../../api/contract';
import { PLANS } from '../../config/business';
import { useT } from '../../i18n/core';
import { Block, Button, feel, Line, Photo, Screen, Text, toneFor, Wait, Word } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import { PhotoSource, Refused, Trouble, useBiz, usePhoto } from './common';
import { useGoing } from './useGoing';
import { useOrder } from './useOrder';
import './photos.css';

export default function Photos(props: ScreenProps<'biz.photos'>) {
  const t = useT(copy);
  const { venue, error, again } = useBiz();
  const back = () => router.back();
  if (error) return <Screen left={t('photosTitle')} onClose={back}><Trouble error={error} onAgain={again} /></Screen>;
  if (!venue) return <Screen left={t('photosTitle')} onClose={back}><Wait blocks={[2, [1, 1], [1, 1]]} /></Screen>;
  return <Wall key={venue.id} venue={venue} {...props} />;
}

function Wall({ venue, entryKey }: ScreenProps<'biz.photos'> & { venue: BizVenue }) {
  const t = useT(copy);
  const owner = venue.role === 'owner';
  const tone = toneFor(venue.id);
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
    <Screen
      scroll
      scrollRef={box}
      tone={tone}
      left={owner ? t('room', { used: photos.length, max }) : t('ownerOnly')}
      onClose={() => router.back()}
      footer={one ? (
        <div className="b-hug" style={{ gap: 6 }}>
          <Line height={64}>
            <Block tone="tint" pad="12px 14px" disabled={at === 0} onPress={() => move(one.id, -1)}><Word align="middle" valign="middle">{t('earlier')}</Word></Block>
            <Block tone="tint" pad="12px 14px" disabled={at === order.length - 1} onPress={() => move(one.id, 1)}><Word align="middle" valign="middle">{t('later')}</Word></Block>
          </Line>
          <Line height={76}>
            <Block tone="tint" pad="14px 16px" onPress={() => remove(one)}><Word align="middle" valign="middle">{t('remove')}</Word></Block>
            {at > 0 ? <Block tone="flip" grow={1.6} pad="14px 16px" onPress={() => move(one.id, -at)}><Word align="middle" valign="middle">{t('makeCover')}</Word></Block> : null}
          </Line>
        </div>
      ) : undefined}
    >
      {photos.length === 0 && !picked.preview ? (
        <div style={{ padding: '0 14px' }}>
          <Word heading={1} height={150}>{t('noPhotos')}</Word>
          <Text>{t('noPhotosText')}</Text>
        </div>
      ) : null}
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
              <Photo photo={photo} radius={i === 0 ? 38 : 28} />
              {i === 0 ? <span className="b-tile-word k-text k-small" data-tone={tone}>{t('cover')}</span> : null}
            </button>
          );
        })}
        {picked.preview ? (
          <span className="b-tile" data-big={photos.length === 0 || undefined}>
            <span className="k-photo" style={{ borderRadius: 28 }}><img className="b-sending k-pulse" src={picked.preview} alt="" data-shown="" /></span>
            <span className="b-tile-word k-text k-small" data-tone={tone} role="status">{picked.failed || add.error ? '!' : t('sending')}</span>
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
        <Block tone="tint" grow={0} pad="18px 20px">
          <div className="b-hug">
            <Text>{t('full')}</Text>
            <Text kind="small">{t('fullText', { max })}</Text>
            <Button size="small" tone="flip" onPress={() => router.push('biz.plan')}>{t('plans')}</Button>
          </div>
        </Block>
      ) : (
        <PhotoSource picked={picked} height={photos.length ? 132 : 300} onPhoto={(photo) => void attach(photo)} />
      )}
    </Screen>
  );
}
