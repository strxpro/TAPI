import { useEffect, useRef, useState } from 'react';
import { data } from '../../api';
import { parseLink, type VenueRef } from '../../api/contract';
import { boot, camera, open, type Permission } from '../../feel/bridge';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, feel, Line, say, Screen, Stack, Text, toneFor, Word, type BlockHandle } from '../../kit';
import { preloadMap } from '../../map';
import { router, sheets } from '../../shell/app';
import { preload, type ParamsOf, type ScreenProps } from '../../shell/routes';
import { ACTION } from '../../theme';
import { lettering } from '../ustawienia/parts';
import { copy } from './copy';
import { Scene } from './Scene';

const OURS = ['https://tapi.app/s/', 'https://www.tapi.app/s/', 'tapi://s/'];
interface Sample { code: string; venue: VenueRef }

export default function Tap({ active }: ScreenProps<'guest.tap'>) {
  const t = useT(copy);
  const words = glossary[useLocale()];
  const stage = useRef<BlockHandle>(null);
  const busy = useRef(false);
  const scanning = useRef(false);
  const [trouble, setTrouble] = useState<null | 'off' | 'broken'>(null);
  const [samples, setSamples] = useState<Sample[]>([]);
  const nfc = boot.can.nfc === 'system';

  useEffect(() => {
    if (!active) {
      if (scanning.current) camera.close();
      return;
    }
    preloadMap();
    void preload('guest.stamp');
    let gone = false;
    data.engine.demo?.stands().then((all) => !gone && setSamples(all.slice(0, 12)), () => {});
    return () => void (gone = true);
  }, [active]);

  const arrive = (code: string, via: ParamsOf<'guest.stamp'>['via']) => {
    const rect = stage.current?.rect();
    router.push('guest.stamp', { code, via }, rect ? { morph: { id: 'tap-stage', rect } } : {});
  };
  const once = async (action: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await action();
    } finally {
      busy.current = false;
    }
  };
  const type = async () => {
    const typed = await sheets.ask('type-code', {});
    if (typed) arrive(typed.code, 'typed');
  };
  const scan = async () => {
    scanning.current = true;
    try {
      const found = await camera.scan({ title: t('scanTitle'), hint: t('scanHint'), wrong: t('scanWrong'), accept: OURS, accent: ACTION[0], manual: true });
      setTrouble(null);
      if (found.status === 'manual') return await type();
      if (found.status === 'cancelled') {
        const allowed: Permission = await camera.permission();
        return setTrouble(allowed === 'denied' || allowed === 'blocked' ? 'off' : null);
      }
      const link = parseLink(found.text);
      if (link?.kind === 'stand') return arrive(link.code, 'camera');
      feel('odmowa');
      say(t('scanWrong'), { at: 'top' });
    } catch {
      setTrouble('broken');
    } finally {
      scanning.current = false;
    }
  };

  const why = trouble === 'off' ? words.permissions.cameraTap.off : trouble === 'broken' ? t('noCamera') : nfc ? t('nearWhy') : t('scanWhy');
  // Half a letter would look broken: on a short phone only the edge of the other phone shows.
  const short = window.innerHeight / lettering() < 640;
  const camOnly = nfc ? t('scan') : null;
  return (
    <Screen className="tap-home">
      <Stack>
        <Block ref={stage} tone="action" grow={1} pad={0} morph="tap-stage" label={`${nfc ? t('near') : t('scan')}. ${why}`} onPress={() => void once(scan)}>
          <Scene near={false} stand={0.26} peek={short ? 0.13 : 0.25}>
            <Word heading={1} align="middle" valign="middle">{nfc ? t('near') : t('scan')}</Word>
            <Text kind="small" align="middle">{why}</Text>
          </Scene>
        </Block>
        <Line height={64} className="tap-ways">
          {camOnly ? <Block pad="14px 18px" onPress={() => void once(scan)}><Word align="middle" valign="middle">{camOnly}</Word></Block> : null}
          <Block pad="14px 18px" onPress={() => void once(type)}><Word align="middle" valign="middle" max={110}>{t('typeIt')}</Word></Block>
          {trouble === 'off' ? <Block tone="active" pad="14px 18px" onPress={() => void open.settings()}><Word align="middle" valign="middle" max={110}>{t('settings')}</Word></Block> : null}
        </Line>
        {samples.length ? (
          <section data-hug="" className="tap-samples" aria-label={t('samples')}>
            <h2 className="k-text k-note">{t('samples')}</h2>
            <div className="tap-reel" data-own-drag="">
              {samples.map(({ code, venue }) => (
                <Block key={code} tone={toneFor(venue.id)} radius={28} pad="12px 16px" style={{ flex: 'none', width: Math.min(196, 74 + venue.name.length * 8) }} label={t('sampleTap', { name: venue.name })} onPress={() => void once(async () => arrive(code, 'camera'))}>
                  <Word align="middle" valign="middle">{venue.name}</Word>
                </Block>
              ))}
            </div>
          </section>
        ) : null}
      </Stack>
    </Screen>
  );
}
