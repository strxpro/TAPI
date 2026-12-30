/** How to get there. The minutes are not ours to give: the maps of the phone count them with the traffic and the trams. */
import { boot, open } from '../../feel/bridge';
import { feel, Icon, SheetHead, type IconName } from '../../kit';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import './mapa.css';

type Mode = 'walk' | 'car' | 'bike' | 'tram';
const MODES: readonly (readonly [Mode, IconName])[] = [['walk', 'walk'], ['car', 'car'], ['bike', 'bike'], ['tram', 'bus']];
const GOOGLE: Record<Mode, string> = { walk: 'walking', car: 'driving', bike: 'bicycling', tram: 'transit' };

export default function Way({ params: { lat, lng, name, distanceM }, close }: SheetProps<'way'>) {
  const t = useT(copy);
  const f = useFormat();
  const beside = glossary[useLocale()].beside;
  const go = (mode: Mode) => {
    feel('zatrzask');
    close();
    if (mode === 'walk') return void open.maps(lat, lng);
    const point = `${lat.toFixed(6)},${lng.toFixed(6)}`;
    // The maps of the iPhone have no sign for a bike in a link.
    const apple = boot.platform === 'ios' && mode !== 'bike';
    void open.url(apple ? `https://maps.apple.com/?daddr=${point}&dirflg=${mode === 'car' ? 'd' : 'r'}` : `https://www.google.com/maps/dir/?api=1&destination=${point}&travelmode=${GOOGLE[mode]}`);
  };
  return (
    <>
      <SheetHead title={t('way')} sub={distanceM === null ? name : `${name} · ${f.distance(distanceM)} ${beside.straightLine}`} />
      <div className="way">
        {MODES.map(([mode, icon]) => (
          <button key={mode} type="button" data-press="" aria-label={t('wayBy', { mode: t(mode) })} onPointerDown={() => feel('ugiecie')} onClick={() => go(mode)}>
            <Icon name={icon} size={26} weight={1.8} />{t(mode)}
          </button>
        ))}
      </div>
      <p className="way-note">{t('wayNote')}</p>
    </>
  );
}
