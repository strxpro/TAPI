import { useRef } from 'react';
import { useQuery } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { Button, Empty, Icon, Item, List, Photo, Screen, Wait } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Trouble } from '../ludzie/shared';
import { Title } from '../parts';
import { copy } from './copy';
import './tresci.css';

export default function Spots({ entryKey }: ScreenProps<'admin.spots'>) {
  const t = useT(copy);
  const f = useFormat();
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const spots = useQuery('admin.spots.list');
  const back = () => router.back();
  const rows = spots.data ?? [];
  const active = rows.filter((spot) => spot.active).length;
  return (
    <Screen scroll scrollRef={box} onClose={back} footer={<Button icon="plus" morph="spot-new" onPress={(press) => router.push('admin.spot-edit', {}, press)}>{t('add')}</Button>}>
      <Title sub={rows.length ? `${f.number(active)} ${t('active')}` : undefined}>{t('spots')}</Title>
      {spots.status === 'loading' ? <Wait rows={5} /> : spots.status === 'error' ? <Trouble error={spots.error} onAgain={spots.refetch} height={330} />
        : rows.length === 0 ? <Empty title={t('noSpots')}>{t('noSpotsText')}</Empty> : (
          <List label={t('spots')}>
            {rows.map((spot) => (
              <Item key={spot.id} morph={`spot-${spot.id}`} start={spot.cover ? <Photo photo={spot.cover} shape="soft" size={52} radius={14} /> : <span className="tr-none"><Icon name="pin" size={20} /></span>} sub={f.pick(spot.note)} end={spot.active ? f.duration(spot.stayMin) : <span className="k-tag">{t('hiddenOne')}</span>} onPress={(press) => router.push('admin.spot-edit', { spotId: spot.id }, press)}>
                {f.pick(spot.name)}
              </Item>
            ))}
          </List>
        )}
    </Screen>
  );
}
