/** Real places that are not in TAPI yet: the longest unchecked first, and everything that somebody has said about one of them. */
import { useRef, useState } from 'react';
import { data, usePages, useQuery } from '../../api';
import type { QueueItem } from '../../api/contract';
import { Big, Key, Part, Tile, Tiles, Way } from '../../biz/dzis/Sun';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { Chips, KIND_ICON, SearchField, VenueRow, Wait } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { showMatter } from '../kolejka/top';
import { More, Trouble, useSlow, useWords } from '../ludzie/shared';
import { Desk } from '../parts';
import { copy } from './copy';
import { None } from './None';
import './lokale.css';

/** After this many days a card is worth another look at its source. */
export const STALE_DAYS = 60;
const ASKS = [['claims', 330, 'user'], ['takesDown', 355, 'trash'], ['fixes', 92, 'edit']] as const;
type Ask = (typeof ASKS)[number][0];

const askOf = (item: QueueItem): Ask | null => {
  if (item.kind === 'venue_claim') return item.venue.listed ? 'claims' : null;
  if (item.kind !== 'report' || item.report.target !== 'venue' || !item.report.venue?.listed) return null;
  return item.report.reason === 'take_down' ? 'takesDown' : 'fixes';
};

export default function Catalog({ entryKey }: ScreenProps<'admin.catalog'>) {
  const t = useT(copy);
  const f = useFormat();
  const words = useWords();
  const locale = useLocale();
  const [typed, setTyped] = useState('');
  const [town, setTown] = useState<string | null>(null);
  const q = useSlow(typed.trim());
  const places = usePages('admin.venues.list', { listed: true, ...(q && { q }), limit: 100 }, { keepPrevious: true });
  const queue = useQuery('admin.queue.list', { kinds: ['venue_claim', 'report'], limit: 50 });
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);

  const all = places.data?.items ?? [];
  const towns = [...new Map(all.flatMap((one) => (one.town ? [[one.town.id, one.town.name[locale]] as const] : [])))];
  const shown = town ? all.filter((one) => one.town?.id === town) : all;
  const old = (day: string | null | undefined) => !day || f.daysAway(`${day}T12:00:00Z`, { now: data.serverNow() }) < -STALE_DAYS;
  const stale = all.filter(({ checkedOn }) => old(checkedOn)).length;
  const asks = (queue.data?.items ?? []).flatMap((item) => { const kind = askOf(item); return kind ? [{ item, kind }] : []; });
  return (
    <Desk
      name={t('catalog')}
      onClose={() => router.back()}
      scrollRef={box}
      top={places.data ? (
        <>
          <Big value={all.length} unit={t('catalogUnit', { count: all.length })} note={stale ? t('toCheck', { count: stale }) : t('allFresh')} share={0.6} />
          <div className="ap-find lo-find">
            <SearchField label={t('search')} placeholder={t('searchHint')} value={typed} onChange={(text) => { if (text.trim()) setTown(null); setTyped(text); }} clearLabel={t('clear')} inputMode="search" enterKeyHint="search" autoComplete="off" autoCapitalize="off" />
            <Key icon="plus" word={t('file')} onPress={(press) => router.push('admin.venue-file', {}, press)} />
          </div>
        </>
      ) : places.error ? <div className="su-card"><Trouble error={places.error} onAgain={places.refetch} height={330} /></div> : <Wait blocks={[2]} />}
    >
      {places.data ? (
        <>
          <Part title={t('asks')}>
            {asks.length ? <Tiles>
              {ASKS.map(([id, hue, icon]) => {
                const these = asks.filter(({ kind }) => kind === id);
                const first = these[0]?.item.id;
                return <Tile key={id} hue={hue} value={these.length} name={t(id)} icon={icon} wide={id === 'claims'} {...(first && { onPress: () => showMatter(first) })} />;
              })}
            </Tiles> : null}
            {asks.length ? (
              <div className="ap-rows">
                {asks.map(({ item, kind }) => (
                  <Way key={item.id} icon={ASKS.find(([id]) => id === kind)?.[2] ?? 'flag'} hue={ASKS.find(([id]) => id === kind)?.[1] ?? 92} sub={`${t(kind)} · ${f.relative(item.at, { now: data.serverNow() })}`} onPress={() => showMatter(item.id)}>
                    {(item.kind === 'report' ? item.report.venue?.name : item.kind === 'venue_claim' ? item.venue.name : null) ?? t('asks')}
                  </Way>
                ))}
              </div>
            ) : <p className="su-text">{t('asksNone')}</p>}
          </Part>
          <Part title={t('list')} aside={f.number(shown.length)}>
            {towns.length > 1 ? <Chips line label={t('towns')} value={town ? [town] : []} onChange={(next) => setTown(next.at(-1) ?? null)} options={towns.map(([id, name]) => ({ id, name }))} /> : null}
            <p className="su-text">{t('oldest')}</p>
            <div className="ap-venues">
              {shown.length ? shown.map((venue, turn) => {
                const day = venue.checkedOn ? t('freshest', { day: f.date(venue.checkedOn, 'short') }) : t('stale');
                return (
                  <VenueRow key={venue.id} id={venue.id} turn={turn} morph={`venue-${venue.id}`} name={venue.name} photo={venue.cover} icon={KIND_ICON[venue.kind]} kind={[words.venueKinds[venue.kind], venue.town?.name[locale]].filter(Boolean).join(', ')}
                    open={{ text: old(venue.checkedOn) ? `${day}, ${t('stale')}` : day, now: !old(venue.checkedOn) }} label={`${venue.name}, ${day}`} onPress={(press) => router.push('admin.venue', { venueId: venue.id }, press)} />
                );
              }) : <None picked={[q && `„${q}”`, towns.find(([id]) => id === town)?.[1]]} onAll={() => { setTyped(''); setTown(null); }} />}
              <More pages={places} />
            </div>
          </Part>
        </>
      ) : null}
    </Desk>
  );
}
