/** The filters: what is wanted said in one sentence, six things to touch, and one stage that shows the hour, the kinds, the order … one at a time. */
import { useEffect, useMemo, useRef, useState, type JSX, type MouseEvent } from 'react';
import { data, requireSession, useQuery, useTown } from '../../api';
import type { TownId, VenueCard } from '../../api/contract';
import { Button, feel, Icon, TextButton, type IconName } from '../../kit';
import { shake } from '../../kit/Button';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { calm } from '../../motion';
import { router } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { useAskNear } from '../miasto/askNear';
import { openAt } from '../miasto/moment';
import { useNear } from '../miasto/near';
import { copy } from './copy';
import { useParts, useSentence } from './parts';
import { HourStage, KindStage, PriceStage, SortStage, WhereStage, type StageProps } from './Stages';
import { argsOf, CLOSE, howMany, listUnder, NOTHING, useHourOf, useWanted, want, type Wanted } from './store';
import { Tile } from './Tile';
import { SHOWN } from './things';
import './szukaj.css';

const STAGES = ['hour', 'kind', 'sort', 'price', 'district'] as const;
type Stage = (typeof STAGES)[number];
const TAB = { hour: 'tabHour', kind: 'tabKind', sort: 'tabSort', price: 'tabPrice', district: 'tabWhere' } as const;
const ICON: Record<Stage, IconName> = { hour: 'clock', kind: 'fork', sort: 'swap', price: 'star', district: 'pin' };
const isOn = (stage: Stage, w: Wanted): boolean =>
  ({ hour: w.at !== null, kind: w.kinds.length + w.moods.length + w.traits.length > 0, sort: w.sort !== 'smart', price: w.price !== null || w.rating !== null, district: w.district !== null || w.within !== null })[stage];
const VIEW: Record<Stage, (props: StageProps) => JSX.Element> = { hour: HourStage, kind: KindStage, sort: SortStage, price: PriceStage, district: WhereStage };
/** As many as one answer may hold: enough to count a town by the hour. */
const MOST = 50;

/** This much of a stage may lie under the button before the page moves for it. */
const NEARLY = 24;

const searching = () => router.nav.sheets.some(({ sheet }) => sheet === 'search');

export default function Filters({ close }: SheetProps<'filters'>) {
  const t = useT(copy);
  const w = glossary[useLocale()];
  const { town } = useTown();
  const wanted = useWanted();
  const near = useNear();
  const askNear = useAskNear();
  const at = near.status === 'on' ? near.at : undefined;
  const here: { town: TownId } = { town: town.id };
  const all = useQuery('venues.list', { ...argsOf(NOTHING, at), ...here, limit: MOST }, { keepPrevious: true });
  const found = useQuery('venues.list', { ...argsOf({ ...wanted, open: wanted.open && !wanted.at }, at), ...here, limit: MOST }, { keepPrevious: true });
  const [stage, setStage] = useState<Stage>('hour');
  const [asking, setAsking] = useState(false);
  const go = useRef<HTMLDivElement>(null);
  const floor = useRef<HTMLDivElement>(null);
  const changed = useRef(0);
  const pressed = useRef(1);
  const venues = useMemo<readonly VenueCard[]>(() => all.data?.items ?? [], [all.data]);

  const [list] = useState(listUnder);
  useHourOf(list);
  const known = useRef(false);
  useEffect(() => {
    if (known.current && list) router.setParams<'guest.places'>(list.key, wanted.at ? { at: wanted.at } : {});
    known.current = true;
  }, [wanted.at, list]);

  const now = data.serverNow();
  const whole = found.data ? (found.data.total ?? found.data.items.length) : null;
  const { at: hour } = wanted;
  // By the hour the view counts itself, so only when it has seen every one of them.
  const count = !found.data || whole === null ? null
    : !hour ? whole
      : whole > found.data.items.length ? null
        : found.data.items.filter((venue) => openAt(venue, Date.parse(hour), now) === true).length;
  const parts = useParts(wanted);
  const sentence = useSentence(parts, wanted.q);
  const any = howMany(wanted) > 0 || hour !== null || wanted.q !== '';

  const nearby = async () => {
    if (wanted.within) return want({ within: null });
    if (near.status === 'on' || (await askNear())) want({ within: CLOSE });
  };
  const followed = async () => {
    if (wanted.followed) return want({ followed: false });
    setAsking(true);
    await requireSession(() => want({ followed: true }), 'venue').finally(() => setAsking(false));
  };
  const tiles = [
    { id: 'open', name: t('open'), on: wanted.open, press: () => want({ open: !wanted.open, at: null }) },
    { id: 'booking', name: t('booking'), on: wanted.booking, press: () => want({ booking: !wanted.booking }) },
    { id: 'offer', name: t('offer'), on: wanted.offer, press: () => want({ offer: !wanted.offer }) },
    { id: 'near', name: t('near'), note: t('nearMin', { count: wanted.within ?? CLOSE }), on: wanted.within !== null, busy: near.status === 'asking', press: () => void nearby() },
    { id: 'event', name: t('event'), on: wanted.event, press: () => want({ event: !wanted.event }) },
    { id: 'followed', name: t('followed'), on: wanted.followed, busy: asking, press: () => void followed() },
  ] as const;

  const show = () => {
    // Opened over anything else than a list, it leads to one.
    const away = !list && !searching();
    close();
    if (away) router.push('guest.places', hour ? { at: hour } : {});
  };
  /** On a low phone the stage lies under the button: it comes up with the touch that asked for it. */
  const choose = (id: Stage) => {
    if (id !== stage) feel('zatrzask');
    changed.current = performance.now();
    setStage(id);
    requestAnimationFrame(() => {
      const end = floor.current?.lastElementChild?.getBoundingClientRect().bottom ?? 0;
      if (go.current && end > go.current.getBoundingClientRect().top + NEARLY) floor.current?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
    });
  };
  /** The click of the same touch comes after the stage has changed its height, and lands on whatever has moved under the finger. */
  const late = (event: MouseEvent) => {
    if (event.detail && pressed.current < changed.current) event.stopPropagation();
  };
  const View = VIEW[stage];
  return (
    <div className="f" onPointerDownCapture={() => { pressed.current = performance.now(); }} onClickCapture={late}>
      <header className="q-bar">
        <button type="button" className="q-round" data-press="" aria-label={w.buttons.close} onClick={() => { feel('dotyk'); close(); }}><Icon name="close" size={21} weight={2.6} /></button>
        <h2>{t('filters')}</h2>
        {any ? <TextButton onPress={() => { feel('cofnij'); want(NOTHING); }}>{t('clear')}</TextButton> : null}
      </header>
      <p className="f-say" aria-live="polite" data-long={sentence.length > 90 || undefined}>{sentence}</p>
      <div className="f-tiles">
        {tiles.map((tile) => <Tile key={tile.id} {...SHOWN[tile.id]} name={tile.name} note={'note' in tile ? tile.note : undefined} on={tile.on} busy={'busy' in tile && tile.busy} onPress={tile.press} />)}
      </div>
      <div className="f-tabs" role="radiogroup" aria-label={t('more_filters')}>
        {STAGES.map((id) => (
          <button key={id} type="button" role="radio" data-press="" data-set={isOn(id, wanted) || undefined} aria-checked={id === stage} aria-label={id === 'price' ? t('priceRating') : undefined} onClick={() => choose(id)}>
            <Icon name={ICON[id]} size={19} weight={2.2} /><b>{t(TAB[id])}</b>
          </button>
        ))}
      </div>
      <div ref={floor} className="f-stage" role="group" aria-label={t(TAB[stage])}><View key={stage} wanted={wanted} venues={venues} whole={all.data?.total ?? venues.length} now={now} zone={town.timezone} /></div>
      <div ref={go} className="sheet-foot f-go" onClick={() => { if (count === 0) shake(go.current); }}>
        <Button disabled={count === 0} busy={found.status === 'loading'} onPress={show}>{found.status === 'loading' ? t('counting') : count === null ? t('showMore') : count ? t('show', { count }) : t('showNone')}</Button>
      </div>
    </div>
  );
}
