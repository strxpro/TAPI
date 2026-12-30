import { useEffect, useMemo, useRef, useState } from 'react';
import { data, useQuery, useSession } from '../../api';
import type { LatLng, VenueKind, VenuePin } from '../../api/contract';
import { CITY } from '../../config/business';
import { location, open } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { Block, Button, Choice, feel, Item, Line, List, say, Screen, Stack, Text, TextButton, toneFor, Word } from '../../kit';
import { CityMap, distanceM, type CityMapHandle, type MapPin } from '../../map';
import { router, useNav } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { look, onTheme, pairOf } from '../../theme';
import { VENUE_KINDS } from '../../config/business';
import { Card } from './Card';
import { copy } from './copy';
import './mapa.css';

type Category = 'all' | 'coffee' | 'food' | 'bars' | 'other';
const KINDS: Record<Exclude<Category, 'all'>, readonly VenueKind[]> = {
  coffee: ['cafe', 'sweets'],
  food: ['restaurant'],
  bars: ['bar', 'club'],
  other: ['culture', 'shop', 'beauty', 'stay', 'other'],
};
const [SOUTH, WEST, NORTH, EAST] = CITY.bounds;
const inCity = ({ lat, lng }: LatLng): boolean => lat >= SOUTH && lat <= NORTH && lng >= WEST && lng <= EAST;
/** One broken row must not take the whole map away. */
const drawable = (pin: VenuePin): boolean => Number.isFinite(pin.lat) && Number.isFinite(pin.lng) && inCity(pin);

type Me = LatLng & { accuracyM: number };
type Where = 'idle' | 'asking' | 'busy' | 'found' | 'off';

export default function Map({ params, entryKey, active }: ScreenProps<'guest.map'>) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const signedIn = Boolean(useSession()?.me);
  const query = useQuery('venues.pins');
  const fog = useQuery('tap.fog', {}, { enabled: signedIn }).data;
  const map = useRef<CityMapHandle>(null);
  const [theme, setTheme] = useState(look);
  const [category, setCategory] = useState<Category>('all');
  const [chosen, setChosen] = useState<string | null>(null);
  /** Shown as a list: all of them, or the ones that stand in one building. */
  const [listed, setListed] = useState<'all' | readonly string[] | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [where, setWhere] = useState<Where>('idle');
  // Building the map takes a few frames: they belong to the movement that brings the screen, so it waits for the end.
  const still = useNav().transition === null;
  const [settled, setSettled] = useState(still);
  useEffect(() => {
    if (still) setSettled(true);
  }, [still]);
  const view = useRef<(LatLng & { zoom?: number }) | undefined>(undefined);
  useEffect(() => onTheme(() => setTheme(look())), []);

  const all = useMemo(() => (query.data ?? []).filter(drawable), [query.data]);
  const shown = useMemo(() => (category === 'all' ? all : all.filter((pin) => KINDS[category].includes(pin.kind))), [all, category]);
  const seen = all.filter((pin) => pin.visited).length;
  const pins = useMemo(
    () =>
      shown.map((pin): MapPin => {
        const pair = pairOf(toneFor(pin.id), theme);
        const [field, ink] = theme === 'dark' ? [pair[1], pair[0]] : pair;
        return { id: pin.id, lat: pin.lat, lng: pin.lng, label: pin.name, tone: { field, ink }, state: pin.visited ? 'visited' : pin.open ? 'open' : 'closed', offer: pin.offer, sponsored: pin.sponsored };
      }),
    [shown, theme],
  );
  /** Whoever goes on without answering is not asked again. */
  const calmDown = () => setWhere((now) => (now === 'asking' || now === 'off' ? 'idle' : now));
  const venue = shown.find((pin) => pin.id === chosen) ?? null;

  const choose = (id: string | null) => {
    setChosen(id);
    calmDown();
    const pin = all.find((one) => one.id === id);
    if (pin) void map.current?.flyTo(pin, { zoom: Math.max(15, map.current.zoom()) });
  };
  useEffect(() => {
    const { venueId } = params;
    if (!venueId || !all.some((pin) => pin.id === venueId)) return;
    setCategory('all');
    setListed(null);
    choose(venueId);
    router.setParams<'guest.map'>(entryKey, {});
  }, [params, all]);
  useEffect(() => {
    if (chosen && !venue) setChosen(null);
  }, [chosen, venue]);

  /** The sentence that says why stands on the block first; the phone asks after the second touch. */
  const locate = async () => {
    if (where === 'busy') return;
    if (where === 'found' && me) return void map.current?.flyTo(me, { zoom: 15.5 });
    const allowed = await location.permission();
    if (allowed === 'blocked') {
      if (where === 'off') return void open.settings();
      return setWhere('off');
    }
    if (allowed !== 'granted' && where !== 'asking') return setWhere('asking');
    setWhere('busy');
    const found = await location.get({ precise: true, maxAgeMs: 60_000, timeoutMs: 12_000 }).catch(() => ({ status: 'timeout' }) as const);
    if (found.status === 'ok') {
      if (!inCity(found)) {
        setWhere('idle');
        return say(t('away'));
      }
      setMe({ lat: found.lat, lng: found.lng, accuracyM: found.accuracyM });
      setWhere('found');
      setListed(null);
      feel('klocek');
      return void map.current?.flyTo(found, { zoom: 15.5 });
    }
    feel('opor');
    if (found.status === 'timeout') {
      setWhere('idle');
      return say(t('noSignal'));
    }
    setWhere('off');
  };

  const near = useMemo(() => (venue ? [...shown].sort((a, b) => a.lng - b.lng) : []), [shown, venue]);
  const step = (by: 1 | -1) => {
    const at = near.findIndex((pin) => pin.id === chosen);
    const next = near[(at + by + near.length) % near.length];
    if (next) choose(next.id);
  };
  const rows = listed === null ? null : listed === 'all' ? shown : shown.filter((pin) => listed.includes(pin.id));
  const talks = where === 'asking' || where === 'off';
  // On a short phone the map would be left with nothing.
  const short = window.innerHeight < 700;
  const lost = query.status === 'error';

  return (
    <Screen left={CITY.name} right={<TextButton onPress={() => (setChosen(null), setListed(listed ? null : 'all'))}>{listed ? t('map') : t('list')}</TextButton>}>
      <Stack>
        {short && venue && !listed ? null : <Line height={short ? 78 : 104}>
          <Block tone="active" grow={talks ? 0.62 : 2.2} tempo="choose" className={query.status === 'loading' ? 'k-breathe' : ''} pad="14px 18px 12px" label={query.data ? `${t('scoreLabel', { seen, all: all.length })}. ${seen ? '' : t('none')}` : lost ? t('lost') : t('map')} onPress={(press) => lost ? query.refetch() : (seen ? router.push('guest.visits', {}, press) : router.select('guest.tap'))}>
            {query.data ? <Word valign="middle" lines={1} style={{ marginBottom: 7 }}>{t('score', { seen, all: all.length })}</Word> : lost ? <Word valign="middle" lines={1}>{t('lostBig')}</Word> : null}
            {talks || !query.data ? null : <Text kind="note">{seen || short ? t('seen') : t('none')}</Text>}
          </Block>
          <Block grow={talks ? 2.2 : 1} tempo="choose" tone={where === 'found' ? 'sky' : 'block'} pad="14px 16px" className={where === 'busy' ? 'k-breathe' : ''} label={where === 'asking' ? `${t('whereWhy')} ${t('show')}` : where === 'off' ? t('off') : t('show')} onPress={() => void locate()}>
            {talks ? <><Text kind="note">{where === 'off' ? t('off') : t('whereWhy')}</Text><Word style={{ marginTop: 5 }}>{where === 'off' ? t('settings') : t('show')}</Word></> : <Word align="middle" valign="middle" lines={2}>{where === 'found' ? t('here') : t('where')}</Word>}
          </Block>
        </Line>}

        <Block pad={0} role="group" label={t('map2')} data={{ 'data-own-drag': '' }}>
          {rows ? (
            <div className="map-list">
              <List scroll title={t('places')} aside={rows.length}>
                {rows.map((pin) => (
                  <Item key={pin.id} morph={`venue-${pin.id}`} start={<i className="map-dot" style={{ background: pairOf(pin.visited ? 'action' : toneFor(pin.id), 'light')[0] }} />}
                    sub={[f.pick(VENUE_KINDS[pin.kind]), pin.open ? t('open') : t('closed'), pin.visited ? t('visited') : '', pin.sponsored ? t('ad') : ''].filter(Boolean).join(' · ')}
                    onPress={(press) => router.push('guest.venue', { venueId: pin.id }, press)}>{pin.name}</Item>
                ))}
              </List>
            </div>
          ) : (
            <CityMap ref={map} className="map-room" theme={theme} locale={locale} pins={pins} selectedId={chosen} fog={fog ?? null} user={me} paused={!active || !settled} fogOpacity={0.88} padding={{ top: 12, bottom: 12, left: 12, right: 12 }}
              {...(view.current && { start: view.current })}
              onMove={({ center, zoom }) => void (view.current = { ...center, zoom })}
              onPin={(pin) => (feel('klocek'), choose(pin.id))} onGroup={(group) => setListed(group.map((pin) => pin.id))} onTap={() => choose(null)}
              onReady={(ready) => {
                if (!view.current && !chosen) void ready.fit(shown, { zoom: 15, ms: 0, margin: short ? { top: 28, right: 30, bottom: 50, left: 30 } : { top: 34, right: 36, bottom: 74, left: 36 } });
              }}
              onStatus={(status) => status === 'none' && setListed('all')} onLink={(url) => void open.url(url, true)} />
          )}
        </Block>

        {lost ? (
          <Button tone="active" busy={query.refreshing} onPress={query.refetch}>{t('retry')}</Button>
        ) : venue && !listed ? (
          <Card key="card" pin={venue} distance={me ? distanceM(me, venue) : null} now={data.serverNow()} onClose={() => choose(null)} onStep={near.length > 1 ? step : null} />
        ) : (
          <Choice label={t('category')} value={category} onChange={(next) => (setCategory(next), calmDown())} height={64}
            options={(['all', 'coffee', 'food', 'bars', 'other'] as const).map((id) => ({ id, name: t(id) }))} />
        )}
      </Stack>
    </Screen>
  );
}
