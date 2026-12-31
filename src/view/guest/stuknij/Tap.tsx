import { useEffect, useRef, useState } from 'react';
import { data } from '../../api';
import { parseLink, type VenueRef } from '../../api/contract';
import { boot, camera, open, type Permission } from '../../feel/bridge';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { feel, Icon, say, ScanFrame } from '../../kit';
import { preloadMap } from '../../map';
import { router, sheets } from '../../shell/app';
import { preload, type ParamsOf, type ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import { Night } from './Night';

const OURS = ['https://tapi.app/s/', 'https://www.tapi.app/s/', 'tapi://s/'];
interface Sample { code: string; venue: VenueRef }

export default function Tap({ active }: ScreenProps<'guest.tap'>) {
  const t = useT(copy);
  const words = glossary[useLocale()];
  const busy = useRef(false);
  const scanning = useRef(false);
  /** Back from a stamp the camera stays shut: that person has just been served. */
  const served = useRef(false);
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
    // This tab is the camera: nothing to press on the way to it.
    if (boot.can.camera && !served.current) void once(scan);
    served.current = false;
    let gone = false;
    data.engine.demo?.stands().then((all) => !gone && setSamples(all.slice(0, 12)), () => {});
    return () => void (gone = true);
  }, [active]);

  const arrive = (code: string, via: ParamsOf<'guest.stamp'>['via']) => {
    served.current = true;
    router.push('guest.stamp', { code, via });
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
      const found = await camera.scan({ title: t('scanTitle'), hint: t('scanHint'), wrong: t('scanWrong'), accept: OURS, manual: true });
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
  return (
    <Night className="tap-home">
      <div className="tap-top"><p className="k-eyebrow">{t('scan')}</p></div>
      <button type="button" className="tap-frame" data-press="" aria-label={`${nfc ? t('near') : t('scan')}. ${why}`} onPointerDown={() => feel('ugiecie')} onClick={() => void once(scan)}>
        <ScanFrame still={!active}><span className="tap-go"><Icon name={nfc ? 'tap' : 'camera'} size={26} weight={1.8} /></span></ScanFrame>
      </button>
      <div className="tap-says">
        <h1>{nfc ? t('nearBig') : t('scanBig')}</h1>
        <p role={trouble ? 'alert' : undefined}>{why}</p>
      </div>
      <div className="tap-ways">
        {samples.length ? (
          <section aria-label={t('samples')}>
            <p className="k-eyebrow">{t('samples')}</p>
            <div className="tap-reel" data-own-drag="">
              {samples.map(({ code, venue }) => (
                <button key={code} type="button" data-press="" aria-label={t('sampleTap', { name: venue.name })} onClick={() => void once(async () => (feel('klocek'), arrive(code, 'camera')))}>{venue.name}</button>
              ))}
            </div>
          </section>
        ) : null}
        <div className="tap-pills">
          <button type="button" data-press="" onClick={() => (feel('dotyk'), void once(type))}>{t('typeIt')}</button>
          {trouble === 'off' ? <button type="button" data-press="" data-main="" onClick={() => void open.settings()}>{t('settings')}</button> : null}
        </div>
      </div>
    </Night>
  );
}
