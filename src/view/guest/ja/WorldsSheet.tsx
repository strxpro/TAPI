import { engineInfo, useSession } from '../../api';
import { useT } from '../../i18n/core';
import { SheetHead, type IconName, type Press } from '../../kit';
import type { Accent } from '../../theme';
import { Group, Row } from '../ustawienia/parts';
import { sheets, useAccess, useNav } from '../../shell/app';
import type { World } from '../../shell/routes';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { enterWorld } from './enter';

export default function WorldsSheet({ close }: SheetProps<'worlds'>) {
  const t = useT(copy);
  const { world } = useNav().nav;
  const signup = useSession()?.flags.biz_signup ?? false;
  const biz = useAccess('biz');
  const admin = useAccess('admin');
  const doors: { world: World; word: string; sub: string; icon: IconName; ink: Accent }[] = [
    { world: 'guest', word: t('city'), sub: t('cityText'), icon: 'map', ink: 'las' },
    ...(biz === 'open' ? [{ world: 'biz' as const, word: t('myVenue'), sub: t('myVenueText'), icon: 'shop' as const, ink: 'kobalt' as const }] : biz === 'start' || (biz === 'account' && signup) ? [{ world: 'biz' as const, word: t('haveVenue'), sub: t('haveVenueText'), icon: 'shop' as const, ink: 'kobalt' as const }] : []),
    ...(admin === 'open' ? [{ world: 'admin' as const, word: t('panel'), sub: t('panelText'), icon: 'chart' as const, ink: 'sliwka' as const }] : []),
  ];
  const go = (to: World, press: Press) => {
    close();
    if (to !== world) void enterWorld(to, press);
  };
  return (
    <>
      <SheetHead title={t('worlds')} />
      <Group>
        {doors.map((door) => (
          <Row key={door.world} icon={door.icon} ink={door.ink} sub={door.world === world ? t('here') : door.sub} dot={door.world === world} onPress={(press) => go(door.world, press)}>{door.word}</Row>
        ))}
        {engineInfo().mode === 'demo' ? <Row icon="swap" onPress={() => sheets.replace('demo')}>{t('person')}</Row> : null}
      </Group>
    </>
  );
}
