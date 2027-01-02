/**
 * „Nagrody” as a shop: my points, one thing in the window, the glass, the kinds, and everything that can be had in this town.
 * The same page is a room of „Profil” and the screen `guest.shop`.
 */
import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { data, FIRST_TOWN, requireSession, useCountdown, usePages, useQuery, useSession, useTown } from '../../api';
import type { Claim, Offer, Session, Town } from '../../api/contract';
import { dateKey, useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Count, Empty, feel, Nazwa, Offline, Problem, pressOf, Rzecz, Screen, SearchField, Switch, TextButton, Wait, ZnakLokalu } from '../../kit';
import { cutOf } from '../../kit/okno/picture';
import { router, sheets, useScroll } from '../../shell/app';
import type { CardProps } from '../../shell/cards';
import type { ScreenProps } from '../../shell/routes';
import { barwa, type Barwa } from '../../theme';
import { remember } from './known';
import { KINDS, kindsIn, shelfOf, windowOf, within, type Kind } from './shelf';
import { copy } from './sklepCopy';
import './sklep.css';

/** Cards drawn at once; the next ones come when the end is near. */
const FEW = 8;
const HOUR = 3_600_000;
const LOOKS: Record<Kind, { kind: Parameters<typeof Rzecz>[0]['kind']; hue: Barwa }> = {
  coffee: { kind: 'cafe', hue: 'cafe' }, sweet: { kind: 'sweets', hue: 'sweets' }, food: { kind: 'restaurant', hue: 'restaurant' }, evening: { kind: 'bar', hue: 'bar' },
  culture: { kind: 'culture', hue: 'culture' }, off: { kind: 'shop', hue: 5 }, more: { kind: 'other', hue: 'shop' },
};

const pictureOf = ({ photo, venue }: Offer) => photo ?? venue.cover;

/** `guest.shop`: the door from „Odkrywaj”, from the glass and from the card of the day. */
export function SklepScreen({ params, entryKey, active }: ScreenProps<'guest.shop'>) {
  const t = useT(copy);
  const session = useSession();
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  return (
    <Screen scroll ground="white" scrollRef={box} onClose={() => void router.back()} left={<Nazwa as="h1" max={40} lines={1} height={48}>{t('title')}</Nazwa>}>
      {session ? <Shop session={session} active={active} start={params.q ?? ''} /> : <Wait rows={4} />}
    </Screen>
  );
}

/** A room of „Profil”. */
export default function Sklep({ session, active }: CardProps) {
  return <Shop session={session} active={active} start="" />;
}

function Shop({ session, active, start }: { session: Session; active: boolean; start: string }) {
  const t = useT(copy);
  const { legal } = glossary[useLocale()];
  const { me } = session;
  const own = Boolean(me?.termsAccepted && !me.blocked);
  const here = useTown().town;
  /** Nothing in this town: the rewards of the one where there are some, without leaving it. */
  const [away, setAway] = useState(false);
  const town = away ? FIRST_TOWN : here;
  const points = useQuery('points.get', {}, { enabled: own });
  const list = usePages('coupons.list', { town: town.id, limit: 50 });
  const mine = useQuery('coupons.mine', { status: 'active' }, { enabled: own }).data?.items;
  const held = useMemo(() => (mine ?? []).filter((claim) => Date.parse(claim.expiresAt) > data.serverNow()), [mine]);
  // Everything there is: the glass and the kinds look through the whole town, not through the first page of it.
  const { hasMore, loadMore } = list;
  useEffect(() => { if (active && hasMore) void loadMore(); }, [active, hasMore, loadMore, list.data]);

  // The card of a reward grows at the first touch, not after it has been fetched.
  useEffect(() => { if (active) void import('./Nagroda'); }, [active]);

  const trouble = own && points.status === 'error' ? { ...points, title: t('pointsFailed') } : list.status === 'error' ? { ...list, title: t('failed') } : null;
  if (trouble) return trouble.error?.code === 'offline' ? <Offline onAgain={trouble.refetch} /> : <Problem title={trouble.title} onAgain={trouble.refetch}>{t('again')}</Problem>;
  if (list.status === 'loading' || (own && points.status === 'loading')) return <Wait blocks={[0.6, 1.5, 0.4, [1.6, 1.6], [1.6, 1.6]]} />;
  const offers = list.data?.items ?? [];
  const balance = own ? (points.data?.balance ?? 0) : 0;
  return (
    <div className="sh">
      <Top own={own} balance={balance} offers={offers} />
      {held.map((claim) => <Held key={claim.id} claim={claim} photo={offers.find(({ id }) => id === claim.offerId)?.photo ?? claim.venue.cover} />)}
      {offers.length ? <Shelves own={own} offers={offers} held={held} balance={balance} start={start} /> : <NoneHere town={town} onAway={() => setAway(true)} />}
      <p className="sh-law">{legal.noPointsForReviews} {legal.alcohol}</p>
    </div>
  );
}

function Top({ own, balance, offers }: { own: boolean; balance: number; offers: readonly Offer[] }) {
  const t = useT(copy);
  const f = useFormat();
  if (!own) return (
    <div className="sh-top" data-stranger="">
      <h2>{t('stranger')}</h2>
      <p>{t('strangerText')}</p>
      <Button size="small" onPress={() => void requireSession(() => undefined, 'coupon')}>{t('join')}</Button>
    </div>
  );
  const many = offers.filter((offer) => within(offer, balance)).length;
  const next = Math.min(...offers.filter(({ cost, my }) => cost > balance && my.why === 'points').map(({ cost }) => cost));
  return (
    <div className="sh-top">
      <p className="sh-have" data-punkty=""><b><Count value={balance} land="szept" /></b> {t('points', { count: balance })}</p>
      <p>{many ? t('afford', { count: many }) : Number.isFinite(next) ? t('saving', { points: f.points(next - balance) }) : null}</p>
      <TextButton onPress={() => router.push('guest.points', {})}>{t('earn')}</TextButton>
    </div>
  );
}

/** The coupon that is open now, with its code. */
function Held({ claim, photo }: { claim: Claim; photo: Offer['photo'] }) {
  const t = useT(copy);
  const f = useFormat();
  const left = useCountdown(claim.expiresAt);
  const morph = `claim-${claim.id}`;
  return (
    <button type="button" className="sh-held" data-press="" data-morph={morph} {...barwa(claim.venue)} onClick={(event) => { feel('rosnie'); router.push('guest.claim', { claimId: claim.id }, pressOf(event, event.currentTarget, morph)); }}>
      <Rzecz picture={photo} kind={claim.venue.kind} size={52} />
      <span><b>{f.pick(claim.title)}</b><small>{t('yours')}, {left < HOUR ? t('left', { time: f.countdown(left) }) : f.moment(claim.expiresAt, { now: data.serverNow() })}</small></span>
      {claim.code ? <em>{claim.code.slice(0, 3)} {claim.code.slice(3)}</em> : null}
    </button>
  );
}

interface ShelvesProps { own: boolean; offers: readonly Offer[]; held: readonly Claim[]; balance: number; start: string }
function Shelves({ own, offers, held, balance, start }: ShelvesProps) {
  const t = useT(copy);
  const f = useFormat();
  const [question, setQuestion] = useState(start);
  const [kind, setKind] = useState<Kind | null>(null);
  const [mine, setMine] = useState(false);
  const asked = useDeferredValue(question);
  const here = useMemo(() => kindsIn(offers), [offers]);
  const shelf = useMemo(() => shelfOf(offers, held, balance, { question: asked, kind: kind && here.includes(kind) ? kind : null, mine }), [offers, held, balance, asked, kind, mine, here]);
  const day = dateKey(data.serverNow());
  const today = useMemo(() => windowOf(offers, balance, day, (offer) => Boolean(cutOf(pictureOf(offer))) && !held.some(({ offerId }) => offerId === offer.id)), [offers, held, balance, day]);
  const quiet = !asked.trim() && !kind && !mine;
  const nearest = useMemo(() => offers.filter(({ cost, my }) => cost > balance && my.why === 'points').sort((a, b) => a.cost - b.cost)[0], [offers, balance]);
  const clear = () => { setQuestion(''); setKind(null); setMine(false); };
  return (
    <>
      <SearchField value={question} onChange={setQuestion} label={t('search')} clearLabel={t('clear')} enterKeyHint="search" maxLength={60} />
      {quiet && today ? <Window offer={today} /> : null}
      {here.length > 1 ? (
        <div className="sh-kinds" role="group" aria-label={t('kinds')}>
          <KindButton on={!kind} name={t('all')} onPress={() => setKind(null)}><b aria-hidden="true">{offers.length}</b></KindButton>
          {KINDS.filter((one) => here.includes(one)).map((one) => <KindButton key={one} on={kind === one} name={t(`kind.${one}`)} hue={LOOKS[one].hue} onPress={() => setKind(kind === one ? null : one)}>{one === 'off' ? <b aria-hidden="true">%</b> : <Rzecz picture={null} kind={LOOKS[one].kind} size={46} />}</KindButton>)}
        </div>
      ) : null}
      <div className="sh-head">
        <h2 aria-live="polite">{quiet ? t('every') : t('found', { count: shelf.length })}</h2>
        {own ? <label><span aria-hidden="true">{t('only')}</span><Switch value={mine} onChange={setMine} label={t('only')} /></label> : null}
      </div>
      {shelf.length ? <Grid key={`${kind}${mine}${asked}`} offers={shelf} held={held} balance={balance} own={own} />
        : mine && !asked.trim() && !kind && nearest ? <Empty icon="crown" title={t('nothingMine')} next={{ name: t('showAll'), onPress: clear }}>{t('nothingMineText', { title: f.pick(nearest.title), points: f.points(nearest.cost - balance) })}</Empty>
          : <Empty icon="search" title={t('nothing')} next={{ name: t('showAll'), onPress: clear }}>{t('nothingText')}</Empty>}
    </>
  );
}

function KindButton({ on, name, hue, onPress, children }: { on: boolean; name: string; hue?: Barwa; onPress(): void; children: ReactNode }) {
  return <button type="button" aria-pressed={on} data-press="" {...(hue !== undefined && barwa(hue))} onClick={() => { feel(on ? 'dotyk' : 'wybor'); onPress(); }}><i>{children}</i><span>{name}</span></button>;
}

const open = (offer: Offer, event: React.MouseEvent<HTMLElement>, morph: string) => {
  feel('rosnie');
  remember(offer);
  router.push('guest.reward', { offerId: offer.id, venueId: offer.venue.id }, pressOf(event, event.currentTarget, morph));
};

/** One thing in the window. Another one tomorrow, and nobody has paid for the place. */
function Window({ offer }: { offer: Offer }) {
  const t = useT(copy);
  const f = useFormat();
  const morph = `window-${offer.id}`;
  return (
    <button type="button" className="sh-window" data-press="" data-morph={morph} {...barwa(offer.venue)} onClick={(event) => open(offer, event, morph)}>
      <span className="sh-window-thing"><Rzecz picture={pictureOf(offer)} kind={offer.venue.kind} size={164} turn={-5} /></span>
      <small>{t('today')}</small>
      <Nazwa as="b" max={34} lines={3}>{f.pick(offer.title)}</Nazwa>
      <span className="sh-window-end"><em>{f.points(offer.cost)}</em>{offer.venue.name}</span>
    </button>
  );
}

function Grid({ offers, held, balance, own }: { offers: readonly Offer[]; held: readonly Claim[]; balance: number; own: boolean }) {
  const [many, setMany] = useState(FEW);
  const end = useRef<HTMLLIElement>(null);
  const more = many < offers.length;
  useEffect(() => {
    const el = end.current;
    if (!el || !more) return;
    const eye = new IntersectionObserver(([one]) => { if (one?.isIntersecting) setMany((n) => n + FEW); }, { rootMargin: '500px' });
    eye.observe(el);
    return () => eye.disconnect();
  }, [more, many]);
  return (
    <ul className="sh-grid">
      {offers.slice(0, many).map((offer) => <li key={offer.id}><Card offer={offer} balance={balance} own={own} held={held.some(({ offerId }) => offerId === offer.id)} /></li>)}
      {more ? <li ref={end} className="sh-more" aria-hidden="true" /> : null}
    </ul>
  );
}

function Card({ offer, balance, own, held }: { offer: Offer; balance: number; own: boolean; held: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const { venue, cost, left, my } = offer;
  const gone = left === 0 || my.why === 'sold_out';
  const lacks = own && cost > balance ? cost - balance : 0;
  const price = cost ? f.points(cost) : t(my.why === 'tap' || my.why === 'sign_in' ? 'forTap' : 'free');
  const title = f.pick(offer.title);
  const note = held ? t('yours') : gone ? t('gone') : lacks ? t('missing', { points: f.points(lacks) }) : null;
  const morph = `reward-${offer.id}`;
  return (
    <button type="button" className="sh-card" data-press="" data-morph={morph} data-gone={(gone && !held) || undefined} data-can={(held || (own && !gone && within(offer, balance))) || undefined} {...barwa(venue)} aria-label={[title, venue.name, price, note].filter(Boolean).join(', ')} onClick={(event) => open(offer, event, morph)}>
      <span className="sh-card-thing"><Rzecz picture={pictureOf(offer)} kind={venue.kind} size={104} /></span>
      <b>{title}</b>
      <small><ZnakLokalu venue={venue} size={24} /><span>{venue.name}</span></small>
      <span className="sh-card-end">
        {held || gone ? <em>{note}</em> : <em>{price}</em>}
        {lacks && !held && !gone ? <><i><i style={{ transform: `scaleX(${(balance / cost).toFixed(3)})` }} /></i><span>{note}</span></> : null}
      </span>
    </button>
  );
}

function NoneHere({ town, onAway }: { town: Town; onAway(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const there = useQuery('coupons.list', { town: FIRST_TOWN.id, limit: 50 }, { enabled: town.id !== FIRST_TOWN.id }).data?.items.length;
  return (
    <Empty icon="crown" title={t('noneHere')} next={there ? { name: t('there'), onPress: onAway } : { name: t('otherTown'), onPress: () => void sheets.open('town', {}) }}>{t('noneHereText', { town: f.pick(town.name) })}</Empty>
  );
}
