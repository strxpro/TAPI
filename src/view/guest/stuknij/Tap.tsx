/**
 * The tab is the camera: it opens by itself. This is what lies under it, for somebody who has closed the camera, has
 * not allowed it or holds a phone that feels the sign: the pin opens it again, the code can be typed right here.
 */
import { useEffect, useRef, useState } from 'react';
import { data, useSession } from '../../api';
import { parseLink, type VenueRef } from '../../api/contract';
import { boot, camera, open, type Permission } from '../../feel/bridge';
import { useT } from '../../i18n/core';
import { Button, feel, Icon, PageHead, pressOf, Screen, useElastic, ZnakLokalu } from '../../kit';
import { preloadMap } from '../../map';
import { calm } from '../../motion';
import { router, useAccess, worlds } from '../../shell/app';
import { Mark } from '../../shell/Logo';
import { preload, type ParamsOf, type ScreenProps } from '../../shell/routes';
import { barwa, tones } from '../../theme';
import { PinDots } from '../nagrody/PinDots';
import { CodeField, LENGTH } from './CodeField';
import { copy } from './copy';
import { Black, SCAN_HUE, sizes } from './Stage';

const OURS = ['https://tapi.app/s/', 'https://www.tapi.app/s/', 'tapi://s/'];
interface Sample { code: string; venue: VenueRef }

export default function Tap({ active }: ScreenProps<'guest.tap'>) {
  const t = useT(copy);
  const busy = useRef(false);
  const scanning = useRef(false);
  /** Back from a stamp the camera stays shut: that person has just been served. */
  const served = useRef(false);
  const field = useRef<HTMLDivElement>(null);
  const skin = useRef<HTMLSpanElement>(null);
  const [trouble, setTrouble] = useState<null | 'off' | 'broken'>(null);
  const [samples, setSamples] = useState<Sample[]>([]);
  const [typed, setTyped] = useState(0);
  const [asking, setAsking] = useState(false);
  const [{ pin }] = useState(sizes);
  const signedIn = Boolean(useSession()?.me);
  const staff = useAccess('biz') === 'open' && signedIn;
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
    // The door of the menu is touched again: that is asking for the camera.
    const off = router.onReselect((tab) => tab === 'guest.tap' && boot.can.camera && void once(scan));
    return () => {
      gone = true;
      off();
    };
  }, [active]);

  const [wrong, setWrong] = useState(false);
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
  const type = () => field.current?.querySelector('input')?.focus();
  const scan = async () => {
    scanning.current = true;
    try {
      const found = await camera.scan({ title: t('scanTitle'), hint: t('scanHint'), wrong: t('scanWrong'), accept: OURS, manual: true, accent: tones(SCAN_HUE).full });
      setTrouble(null);
      setWrong(false);
      if (found.status === 'manual') return type();
      if (found.status === 'cancelled') {
        const allowed: Permission = await camera.permission();
        return setTrouble(allowed === 'denied' || allowed === 'blocked' ? 'off' : null);
      }
      const link = parseLink(found.text);
      if (link?.kind === 'stand') return arrive(link.code, 'camera');
      feel('odmowa');
      // Said where the other way in stands: the code can be typed right there.
      setWrong(true);
      field.current?.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
    } catch {
      setTrouble('broken');
    } finally {
      scanning.current = false;
    }
  };
  const elastic = useElastic(skin, { onDown: () => feel('ugiecie') });
  const word = trouble === 'off' ? t('cameraOff') : trouble === 'broken' ? t('cameraDead') : t('openCamera');
  /** A small pin has no room for its word: there it stands under it. */
  const roomy = pin >= 120;
  const why = trouble ? t('noCamera') : nfc ? t('nearWhy') : null;
  return (
    <div className="sk sk-home" {...barwa(SCAN_HUE)}>
      <Screen ground="full">
        <PageHead title={nfc ? t('nearBig') : t('scanBig')} small={t('orType')} />
        <div className="sk-door">
          <button type="button" className="sk-pin" aria-label={word} {...elastic} onClick={() => void once(scan)}>
            <span ref={skin} className="sk-skin">
              <PinDots size={pin} part={typed / LENGTH} count={32} busy={asking}>
                <Black size={pin}>
                  <span data-art="" className="sk-mark">{trouble ? <Icon name="camera" size={pin * 0.26} weight={1.7} /> : <Mark size={pin * 0.4} />}</span>
                  {roomy ? <b>{word}</b> : null}
                </Black>
              </PinDots>
            </span>
            {roomy ? null : <b className="sk-under">{word}</b>}
          </button>
          {why ? <p role={trouble ? 'alert' : undefined}>{why}</p> : null}
        </div>
        <section ref={field} className="sk-type" aria-label={t('orType')}>
          <h2>{t('orType')}</h2>
          <CodeField onFound={(code) => arrive(code, 'typed')} onCount={(count) => { setTyped(count); if (count) setWrong(false); }} onBusy={setAsking} />
          {wrong ? <p className="sk-wrong" role="alert"><Icon name="close" size={18} weight={2.8} />{t('scanWrong')}</p> : null}
          {trouble === 'off' ? <div className="sk-set"><Button look="soft" onPress={() => void open.settings()}>{t('settings')}</Button></div> : null}
        </section>
        {samples.length ? (
          <section aria-label={t('samples')}>
            <div className="sk-row-head"><h2>{t('samples')}</h2><small>{t('samplesWhy')}</small></div>
            <div className="sk-stands no-bar" data-own-drag="">
              {samples.map(({ code, venue }) => (
                <button key={code} type="button" aria-label={t('sampleTap', { name: venue.name })} onPointerDown={() => feel('dotyk')} onClick={() => void once(async () => (feel('klocek'), arrive(code, 'camera')))}>
                  <ZnakLokalu venue={venue} size={62} />
                  <span>{venue.name}</span>
                </button>
              ))}
            </div>
          </section>
        ) : null}
        {staff ? (
          <button type="button" className="sk-staff" onPointerDown={() => feel('dotyk')} onClick={(event) => {
            const { point } = pressOf(event, event.currentTarget);
            void worlds.open({ name: 'biz.redeem', params: {} }, { tab: 'biz.redeem', origin: point });
          }}>
            <Icon name="ticket" size={24} />
            <span><b>{t('guestCoupon')}</b><small>{t('guestCouponWhy')}</small></span>
            <Icon name="next" size={20} />
          </button>
        ) : null}
        <p className="sk-hours">{t('hours')}</p>
      </Screen>
    </div>
  );
}
