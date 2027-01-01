import { useEffect, useRef, useState } from 'react';
import { usePages, useQuery } from '../../api';
import type { AdminVenueRow, PlanId, VenueStatus } from '../../api/contract';
import { Key } from '../../biz/dzis/Sun';
import { PLAN_HUE } from '../../biz/plan/left';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Chips, feel, Icon, KIND_ICON, SearchField, VenueRow, Wait, type Press } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { More, Trouble, useSlow } from '../ludzie/shared';
import { calm } from '../../motion';
import { barwa } from '../../theme';
import { Desk, Figure, Glance } from '../parts';
import { PlanMark, usePlanWords, type PlanLine } from '../PlanMark';
import { copy } from './copy';
import { None } from './None';

type Which = VenueStatus | 'quiet';
const PLANS_OF: readonly PlanId[] = ['base', 'pro', 'vip'];
const lineOf = ({ plan, planBy, planUntil, planRenew }: AdminVenueRow): PlanLine => ({ plan, by: planBy, until: planUntil ?? null, ...(planRenew !== undefined && { renew: planRenew }) });
const FILTERS = ['verified', 'quiet', 'pending', 'rejected', 'suspended', 'draft'] as const;

export default function Venues({ entryKey }: ScreenProps<'admin.venues'>) {
  const t = useT(copy);
  const words = glossary[useLocale()];
  const [typed, setTyped] = useState('');
  const [which, setWhich] = useState<Which | null>(null);
  const [plan, setPlan] = useState<PlanId | null>(null);
  const [ending, setEnding] = useState(false);
  const ends = usePlanWords();
  const q = useSlow(typed.trim());
  const business = useQuery('admin.business.get');
  const venues = usePages('admin.venues.list', { ...(q && { q }), ...(which === 'quiet' ? { quiet: true } : which && { status: which }), ...(plan && { plan }), ...(ending && { ending: true }), limit: 30 }, { keepPrevious: true });
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);

  const open = (venue: AdminVenueRow) => (press: Press) => router.push('admin.venue', { venueId: venue.id }, press);
  /** What makes it different from the rest: the state first, then the taps. */
  const state = (venue: AdminVenueRow) =>
    venue.status === 'suspended' ? t('isSuspended') : venue.status !== 'verified' ? words.venue[venue.status].title : venue.hidden ? t('hidden') : t('taps', { count: venue.taps30 });
  const about = (venue: AdminVenueRow) => venue.hasOwner ? words.venueKinds[venue.kind] : `${words.venueKinds[venue.kind]}, ${t('noOwner')}`;
  const items = venues.data?.items ?? [];
  const quiet = business.data?.quietVenues.length ?? 0;

  const find = business.data;
  /** On a small phone the list begins under the edge: after a pick the page moves up to where the answer is seen, and once more when it has come, because its height is known only then. */
  const picked = useRef(false);
  const show = () => requestAnimationFrame(() => {
    const [page, find, list] = [box.current, box.current?.querySelector('.ap-find'), box.current?.querySelector('.ap-venues')];
    if (!page || !find || !list || list.getBoundingClientRect().top < page.clientHeight * 0.6) return;
    page.scrollTo({ top: page.scrollTop + find.getBoundingClientRect().top - Number.parseFloat(getComputedStyle(find).scrollMarginTop), behavior: calm() ? 'auto' : 'smooth' });
  });
  const reveal = () => {
    picked.current = true;
    show();
  };
  useEffect(() => {
    if (!picked.current || venues.status !== 'ready') return;
    picked.current = false;
    show();
  }, [venues.data, venues.status]);
  const only = (id: Which | null) => {
    setWhich(id);
    setPlan(null);
    setEnding(false);
    setTyped('');
    reveal();
  };
  /** A name is looked for among all the venues, so what was picked before steps aside; and a pick starts from all of them again. */
  const look = (text: string) => {
    if (text.trim()) only(null);
    setTyped(text);
  };
  const byPlan = (id: PlanId | null) => {
    setPlan(id);
    setEnding(false);
    setTyped('');
    reveal();
  };
  const nameOf = (id: Which): string => t(id === 'quiet' ? 'quietOnes' : id);
  return (
    <Desk
      name={t('list')}
      scrollRef={box}
      top={
        <>
          <div className="ap-now">
            <Figure value={find?.venues.public} unit={t('onMap')} />
            <Glance label={t('glance')} lines={[
              [{ icon: 'doc' }, t('catalog'), (press) => router.push('admin.catalog', {}, press)],
              [find && quiet, t('quietShort', { count: quiet }), () => only('quiet')],
              [find?.trials.length, t('trials', { count: find?.trials.length ?? 0 }), () => router.select('admin.business')],
            ]} />
          </div>
          <div className="ap-find">
            <SearchField label={t('search')} placeholder={t('searchHint')} value={typed} onChange={look} clearLabel={t('clear')} inputMode="search" enterKeyHint="search" autoComplete="off" autoCapitalize="off" />
            <Key icon="plus" word={t('add')} onPress={(press) => router.push('admin.venue-new', {}, press)} />
          </div>
        </>
      }
    >
      <div className="pm-pick" role="group" aria-label={t('byPlan')}>
        {PLANS_OF.map((id) => <button key={id} type="button" data-press="" aria-pressed={plan === id} {...barwa(PLAN_HUE[id])} onClick={() => { feel('zatrzask'); byPlan(plan === id ? null : id); }}>{id.toUpperCase()}</button>)}
        <button type="button" className="pm-ending" data-press="" aria-pressed={ending} aria-label={t('ending')} onClick={() => { feel('zatrzask'); only(null); setEnding(!ending); }}><Icon name="clock" size={20} weight={2.4} /><span>{t('endingShort')}</span></button>
      </div>
      <Chips<Which> line label={t('filter')} value={which ? [which] : []} onChange={(next) => { setWhich(next.at(-1) ?? null); setEnding(false); setTyped(''); reveal(); }} options={FILTERS.map((id) => ({ id, name: nameOf(id) }))} />
      <div className="ap-venues">
        {venues.status === 'loading' ? <Wait rows={5} /> : venues.status === 'error' ? <Trouble error={venues.error} onAgain={venues.refetch} height={330} /> : items.length === 0 ? (
          <None picked={[q && `„${q}”`, plan?.toUpperCase(), ending && t('ending'), which && nameOf(which)]} onAll={() => only(null)} />
        ) : items.map((venue, turn) => (
          <div key={venue.id} className="pm-row">
            <VenueRow id={venue.id} turn={turn} morph={`venue-${venue.id}`} name={venue.name} photo={venue.cover} icon={KIND_ICON[venue.kind]} kind={about(venue)} place={ends(lineOf(venue)) || undefined}
              open={{ text: state(venue), now: venue.status === 'verified' && !venue.hidden && venue.taps30 > 0 }} label={[venue.name, state(venue), venue.plan.toUpperCase(), ends(lineOf(venue))].filter(Boolean).join(', ')} onPress={open(venue)} />
            <PlanMark line={lineOf(venue)} />
          </div>
        ))}
        {venues.status === 'ready' ? <More pages={venues} /> : null}
      </div>
    </Desk>
  );
}
