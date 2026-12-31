/** The map moves under a pin that stands in the middle. Nothing is said about where somebody is until they press the button. */
import { useEffect, useRef, useState } from 'react';
import type { LatLng } from '../../api/contract';
import { useTown } from '../../api';
import { location } from '../../feel/bridge';
import { useLocale, useT } from '../../i18n/core';
import { feel, Icon } from '../../kit';
import { CityMap, type CityMapHandle } from '../../map';
import { look, onTheme } from '../../theme';
import { copy } from './copy';
import { Twarz, useMeAsPerson } from './parts';

export default function MapPick({ onPick }: { onPick(at: LatLng): void }) {
  const t = useT(copy);
  const locale = useLocale();
  const me = useMeAsPerson();
  const { town } = useTown();
  const map = useRef<CityMapHandle>(null);
  const [theme, setTheme] = useState(look);
  const [busy, setBusy] = useState(false);
  const [off, setOff] = useState(false);
  useEffect(() => onTheme(() => setTheme(look())), []);
  const find = async () => {
    if (busy) return;
    setBusy(true);
    feel('dotyk');
    const got = await location.get({ precise: true }).catch(() => null);
    setBusy(false);
    if (got?.status !== 'ok') return setOff(true);
    setOff(false);
    map.current?.flyTo({ lat: got.lat, lng: got.lng }, { zoom: 16 });
    onPick({ lat: got.lat, lng: got.lng });
  };
  return (
    <div className="t-mappick" data-own-drag="">
      <CityMap
        ref={map} town={town} start={{ lat: town.lat, lng: town.lng, zoom: 14.6 }} theme={theme} locale={locale} style={{ position: 'absolute', inset: 0 }}
        picker={{ onPick, render: (lifted) => <span className="t-drop" data-lifted={lifted || undefined}><Twarz who={me} size={46} rim /></span> }}
      />
      <button type="button" className="t-mine" data-press="" aria-busy={busy} onClick={() => void find()}><Icon name="near" size={18} weight={2.2} />{t('hereMine')}</button>
      {off ? <p role="status">{t('noHere')}</p> : null}
    </div>
  );
}
