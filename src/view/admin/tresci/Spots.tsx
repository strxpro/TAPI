import { useRef } from 'react';
import { useQuery } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { Block, Button, Count, Empty, Item, List, Photo, Screen, Text, Wait } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Trouble } from '../ludzie/shared';
import { copy } from './copy';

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
    <Screen scroll scrollRef={box} left={t('spots')} onClose={back} footer={<Button morph="spot-new" onPress={(press) => router.push('admin.spot-edit', {}, press)}>{t('add')}</Button>}>
      {spots.status === 'loading' ? <Wait blocks={[1.4, 0.6, 0.6]} height={420} /> : spots.status === 'error' ? <Trouble error={spots.error} onAgain={spots.refetch} height={330} />
        : rows.length === 0 ? <Empty height={330} title={t('noSpots')} next={{ name: t('add'), onPress: () => router.push('admin.spot-edit', {}) }}>{t('noSpotsText')}</Empty> : (
          <>
            <Block tone="number" height={230}>
              <Count value={active} align="middle" valign="middle" style={{ margin: '10px 0 8px' }} />
              <Text>{t('active', { count: active })}</Text>
            </Block>
            <List tone="card" label={t('spots')}>
              {rows.map((spot) => (
                <Item key={spot.id} morph={`spot-${spot.id}`} strong={!spot.active} start={<Photo photo={spot.cover} shape="round" size={48} />} sub={f.pick(spot.note)} end={spot.active ? f.duration(spot.stayMin) : t('hiddenOne')} onPress={(press) => router.push('admin.spot-edit', { spotId: spot.id }, press)}>
                  {f.pick(spot.name)}
                </Item>
              ))}
            </List>
          </>
        )}
    </Screen>
  );
}
