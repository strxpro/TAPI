import { useRef } from 'react';
import { data, usePages } from '../../api';
import type { AdminVenueRow } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Block, Empty, Item, List, Pair, Screen, Wait, Word, type Tone } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { More, Trouble, useWords } from '../ludzie/shared';
import { CallButton } from './CallBlock';
import { copy } from './copy';
import type { VenueSet } from './index';
import { useTrials } from './trials';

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

function TrialRows() {
  const t = useT(copy);
  const f = useFormat();
  const { rows, probes, loading, error, again } = useTrials();
  if (error) return <Trouble error={error} onAgain={again} height={330} />;
  if (loading) return <Wait rows={4} />;
  const ends = new Map(rows.map(({ venue, until }) => [venue.id, until]));
  return (
    <>
      {probes}
      {rows.length ? <Rows rows={rows.map(({ venue }) => venue)} end={({ id }) => { const until = ends.get(id); return until ? t('until', { date: f.date(until, 'short') }) : ''; }} /> : <Nobody which="trial" />}
    </>
  );
}

/** Not rows but blocks with a button: everything here is about picking up the phone. */
function QuietRows() {
  const t = useT(copy);
  const f = useFormat();
  const quiet = usePages('admin.venues.list', { quiet: true, limit: 50 });
  if (quiet.status === 'error') return <Trouble error={quiet.error} onAgain={quiet.refetch} height={330} />;
  if (quiet.status === 'loading') return <Wait rows={4} />;
  return (
    <>
      {quiet.data.items.length === 0 ? <Nobody which="quiet" /> : null}
      {quiet.data.items.map((row) => (
        <Block key={row.id} tone="card" grow={0} pad="18px 14px 14px">
          <div style={{ padding: '0 8px 12px' }}>
            <Word height={64} style={{ marginBottom: 6 }}>{row.name}</Word>
            <Pair kind="small"><span>{row.lastTapAt ? t('lastTap', { when: f.relative(row.lastTapAt, { now: data.serverNow() }) }) : t('silentAlways')}</span></Pair>
          </div>
          <CallButton venueId={row.id} name={row.name} />
        </Block>
      ))}
      <More pages={quiet} />
    </>
  );
}
