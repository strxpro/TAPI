import { useRef, type ReactNode } from 'react';
import { data, usePages, useQuery } from '../../api';
import type { AdminBusiness, AdminVenueRow, Id } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Block, Empty, Item, List, Pair, Screen, Wait, Word, type Tone } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { More, Trouble, useWords } from '../ludzie/shared';
import { CallButton } from './CallBlock';
import { copy } from './copy';
import type { VenueSet } from './index';

const LOOK = {
  paying: { title: 'listPaying', none: 'nonePaying', tone: 'yes' },
  trial: { title: 'listTrial', none: 'noneTrial', tone: 'open' },
  free: { title: 'listFree', none: 'noneFree', tone: 'block' },
  quiet: { title: 'listQuiet', none: 'noneQuiet', tone: 'card' },
} as const satisfies Record<VenueSet, { title: string; none: string; tone: Tone }>;

/** The venues behind one number of „Biznes”. */
export default function Venues({ params: { which }, entryKey }: ScreenProps<'admin.business-venues'>) {
  const t = useT(copy);
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const look = LOOK[which];
  return (
    <Screen scroll scrollRef={box} onClose={() => router.back()}>
      <div data-tone={look.tone} style={{ background: 'none', color: 'var(--ink)' }}><Word heading={1} height={104} style={{ margin: '0 12px 6px' }}>{t(look.title)}</Word></div>
      {which === 'trial' ? <TrialRows /> : which === 'quiet' ? <QuietRows /> : which === 'free' ? <FreeRows /> : <PayingRows />}
    </Screen>
  );
}

function Nobody({ which }: { which: VenueSet }) {
  const t = useT(copy);
  return <Empty height={330} title={t('none')} {...(which === 'paying' && { next: { name: t('seeTrials'), onPress: () => router.replace('admin.business-venues', { which: 'trial' as const }) } })}>{t(LOOK[which].none)}</Empty>;
}

function Rows({ rows, end }: { rows: readonly AdminVenueRow[]; end(row: AdminVenueRow): string }) {
  const t = useT(copy);
  const f = useFormat();
  return (
    <List tone="card">
      {rows.map((row) => (
        <Item key={row.id} morph={`venue-${row.id}`} sub={t('tapsMonth', { count: row.taps30 })} end={end(row)} onPress={(press) => router.push('admin.venue', { venueId: row.id }, press)} label={`${row.name}, ${end(row)}, ${f.number(row.taps30)}`}>{row.name}</Item>
      ))}
    </List>
  );
}

function PayingRows() {
  const words = useWords();
  const pro = usePages('admin.venues.list', { plan: 'pro', limit: 50 });
  const vip = usePages('admin.venues.list', { plan: 'vip', limit: 50 });
  const failed = pro.status === 'error' ? pro : vip.status === 'error' ? vip : null;
  if (failed) return <Trouble error={failed.error} onAgain={failed.refetch} height={330} />;
  if (pro.status === 'loading' || vip.status === 'loading') return <Wait rows={6} />;
  const rows = [...(vip.data?.items ?? []), ...(pro.data?.items ?? [])].filter(({ planBy }) => planBy === 'paid');
  return (
    <>
      {rows.length ? <Rows rows={rows} end={({ plan }) => words.plan[plan].name} /> : pro.hasMore ? null : <Nobody which="paying" />}
      <More pages={vip.hasMore ? vip : pro} />
    </>
  );
}

function FreeRows() {
  const words = useWords();
  const base = usePages('admin.venues.list', { plan: 'base', status: 'verified', limit: 50 });
  if (base.status === 'error') return <Trouble error={base.error} onAgain={base.refetch} height={330} />;
  if (base.status === 'loading') return <Wait rows={6} />;
  return (
    <>
      {base.data.items.length ? <Rows rows={base.data.items} end={({ hasOwner }) => (hasOwner ? words.role.owner : '')} /> : <Nobody which="free" />}
      <More pages={base} />
    </>
  );
}

/** The same numbers the first screen of „Biznes” has: nothing is asked for twice. */
function FromBusiness({ children }: { children(business: AdminBusiness): ReactNode }) {
  const business = useQuery('admin.business.get');
  if (business.status === 'error') return <Trouble error={business.error} onAgain={business.refetch} height={330} />;
  if (business.status === 'loading') return <Wait rows={4} />;
  return children(business.data);
}

function TrialRows() {
  const t = useT(copy);
  const f = useFormat();
  return (
    <FromBusiness>
      {({ trials }) => (trials.length ? trials.map((venue) => (
        <Calling key={venue.id} venue={venue} alone={trials.length === 1} says={t('until', { date: f.date(venue.until, 'short') })} aside={t('tapsMonth', { count: venue.taps30 })} />
      )) : <Nobody which="trial" />)}
    </FromBusiness>
  );
}

/** A venue that waits for a phone call: its name as big as the room allows, the reason, the button. */
function Calling({ venue, says, aside, alone }: { venue: { id: Id; name: string; phone: string | null }; says: string; aside?: string; alone: boolean }) {
  return (
    <Block tone="card" grow={0} pad="10px 10px 10px">
      <Block tone="block" height={alone ? Math.max(260, window.innerHeight - 430) : 128} radius={34} pad="16px 18px 12px" morph={`venue-${venue.id}`} label={`${venue.name}. ${says}`} onPress={(press) => router.push('admin.venue', { venueId: venue.id }, press)}>
        <Word valign="middle" style={{ marginBottom: 8 }}>{venue.name}</Word>
        <Pair kind="small"><span>{says}</span>{aside ? <span>{aside}</span> : null}</Pair>
      </Block>
      <div style={{ height: 10 }} />
      <CallButton phone={venue.phone} name={venue.name} />
    </Block>
  );
}

function QuietRows() {
  const t = useT(copy);
  const f = useFormat();
  return (
    <FromBusiness>
      {({ quietVenues }) => (quietVenues.length ? quietVenues.map((venue) => (
        <Calling key={venue.id} venue={venue} alone={quietVenues.length === 1} says={venue.lastTapAt ? t('lastTap', { when: f.relative(venue.lastTapAt, { now: data.serverNow() }) }) : t('silentAlways')} />
      )) : <Nobody which="quiet" />)}
    </FromBusiness>
  );
}
