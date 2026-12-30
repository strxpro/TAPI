import { engineInfo, useSession } from '../../api';
import { useT } from '../../i18n/core';
import { Block, Pair, Stack, Word, type Press } from '../../kit';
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
  const doors: { world: World; word: string; tone: 'block' | 'biz' | 'admin' }[] = [
    { world: 'guest', word: t('city'), tone: 'block' },
    ...(biz === 'open' ? [{ world: 'biz' as const, word: t('myVenue'), tone: 'biz' as const }] : biz === 'start' || (biz === 'account' && signup) ? [{ world: 'biz' as const, word: t('haveVenue'), tone: 'biz' as const }] : []),
    ...(admin === 'open' ? [{ world: 'admin' as const, word: t('panel'), tone: 'admin' as const }] : []),
  ];
  const go = (to: World, press: Press) => {
    close();
    if (to !== world) void enterWorld(to, press);
  };
  return (
    <>
      <h2 className="k-text k-small" style={{ padding: '18px 80px 14px 18px' }}>{t('worlds')}</h2>
      <Stack height={doors.length * 132 + (engineInfo().mode === 'demo' ? 76 : 0)}>
        {doors.map((door) => (
          <Block key={door.world} tone={door.tone} pad="14px 20px" onPress={(press) => go(door.world, press)}>
            <Word valign="middle">{door.word}</Word>
            {door.world === world && <div style={{ marginTop: 8 }}><Pair kind="note"><span>{t('here')}</span></Pair></div>}
          </Block>
        ))}
        {engineInfo().mode === 'demo' && <Block grow={0.55} pad="12px 20px" onPress={() => sheets.replace('demo')}><Word valign="middle">{t('person')}</Word></Block>}
      </Stack>
    </>
  );
}
