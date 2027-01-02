import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { cleanCode, parseLink, type Id, type VenueContact, type VenueKind, type VenueProof } from '../../api/contract';
import { data, describeError, isApiError, requireSession, venueToday, useAsk, useMutation, useProblem, useQuery, useSession } from '../../api';
import { useTown } from '../../api/towns/useTown';
import { COUNTRIES, PRICES, TEXT, TRIAL, VENUE_KINDS } from '../../config/business';
import { getPhoto, location } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Area, Button, CloseButton, feel, Field, Icon, IconButton, Item, KIND_ICON, List, Nazwa, Okno, OptionCard, PinShape, say, Screen, SearchField, Steps, TextButton, Wait, type IconName } from '../../kit';
import { CONSENTS, DOC_NAMES, type ConsentId } from '../../legal';
import { CityMap, type CityMapHandle } from '../../map';
import { barwa, look, type Barwa } from '../../theme';
import { router, sheets, useBlock, worlds } from '../../shell/app';
import { useFullScreen } from '../../shell/bar';
import type { ScreenProps } from '../../shell/routes';
import { HUE, Way } from '../dzis/Sun';
import { Alert, Trouble } from '../dzis/venue';
import { goodNip } from '../plan/price';
import { weekdayOf } from '../rezerwacje/day';
import { copy } from './copy';
import { emptyDraft, keepDraft, loadDraft, type Draft, type StepName } from './draft';
import { Drawing } from './Drawing';
import { WEEKDAYS, WeekBlocks } from './Week';
import './start.css';

const BACK: Record<StepName, StepName | null> = { intro: null, find: 'intro', code: 'find', kind: 'find', address: 'kind', pin: 'address', already: 'pin', hours: 'pin', contact: 'hours', proof: 'contact', terms: 'proof' };
/** Which of the four parts of the way a question belongs to: the venue, the place, the details, the preview. */
const WAY: Partial<Record<StepName, number>> = { find: 1, kind: 1, address: 2, pin: 2, already: 2, hours: 3, contact: 3, proof: 3, terms: 4 };
/** Every question has the whole screen and a colour of its own. */
const COLOUR: Record<StepName, Barwa> = { intro: 'biz', find: HUE.guests, code: HUE.bookings, kind: HUE.coupons, address: HUE.scans, pin: HUE.scans, already: HUE.points, hours: HUE.points, contact: HUE.reviews, proof: HUE.stories, terms: 'biz' };
const PARTS = 4;
const turn = (at: number) => ({ '--turn': at }) as CSSProperties;
const KINDS = Object.keys(VENUE_KINDS) as VenueKind[];

export default function Start({ entryKey }: ScreenProps<'biz.start'>) {
  const session = useSession();
  if (!session) return <Screen><Wait blocks={[1.6, 1, 0.4]} /></Screen>;
  return <Flow me={session.me?.termsAccepted ? session.me.id : null} entryKey={entryKey} />;
}

/** `me` is `null` before an account: what it gives, what it costs and the name of the venue need none. A venue belongs to somebody, so the account comes with the name. */
function Flow({ me, entryKey }: { me: Id | null; entryKey: string }) {
  const [draft, setDraft] = useState<Draft>(() => (me ? loadDraft(me) : emptyDraft('')));
  const put = useCallback((patch: Partial<Draft>) => setDraft((now) => ({ ...now, ...patch })), []);
  useFullScreen(entryKey);
  useEffect(() => {
    if (me && (draft.name || (draft.step !== 'find' && draft.step !== 'intro'))) keepDraft({ ...draft, me });
  }, [draft, me]);

  const leaving = useRef(false);
  const step = useRef(draft);
  step.current = draft;
  /** One step back inside the questions: true when there was one. From the first one the screen itself goes back. */
  const back = useCallback((): boolean => {
    const { step: at, venueId, claim } = step.current;
    // What the server already has is not asked again from the start.
    const to = venueId && at === 'address' ? null : claim && at === 'contact' ? 'find' : BACK[at];
    if (leaving.current || !to) return false;
    put({ step: to });
    return true;
  }, [put]);
  useBlock(entryKey, draft.step !== 'intro', back);

  /** Out at any moment. The draft stays. */
  const leave = () => {
    leaving.current = true;
    if (me) keepDraft(step.current.name ? { ...step.current, me } : null);
    if (router.back()) return;
    void worlds.enter('guest');
  };
  /** The server has it: show where it stands. */
  const done = async (venueId: Id) => {
    if (leaving.current) return;
    leaving.current = true;
    keepDraft(null);
    worlds.setVenue(venueId);
    // The session that knows about the venue is still on its way: without it the business world would send them back to the city.
    await worlds.whenOpen('biz');
    setDraft(emptyDraft(me ?? ''));
    router.select('biz.today');
  };
  /** „Mam już konto”: whoever runs a venue here goes to its desk, a draft opens where it was left. */
  const signIn = async () => {
    if (!(await requireSession(() => true, 'account')) || !data.person) return;
    if (worlds.access('biz') === 'open') return router.select('biz.today');
    const kept = loadDraft(data.person);
    setDraft(kept.step === 'intro' ? { ...kept, step: 'find' } : kept);
  };
  /** Holding the arrow says where else it can go. */
  const ways = async () => {
    const to = await sheets.ask('start-back', { first: step.current.step === 'intro' });
    if (to === 'step') { if (!back()) leave(); } else if (to === 'clear') {
      keepDraft(null);
      setDraft({ ...emptyDraft(me ?? ''), step: 'find' });
    } else if (to === 'out') leave();
  };
  const props: StepProps = { me, draft, put, signIn: () => void signIn(), back: () => { if (!back()) leave(); }, leave, done };
  const t = useT(copy);
  const { step: at } = draft;
  // The colour of the last question stays under the new one until that has covered it.
  const ground = useRef({ at, under: at, back: false });
  if (ground.current.at !== at) ground.current = { at, under: ground.current.at, back: BACK[ground.current.at] === at };
  const way = WAY[at];
  const Step = at === 'pin' ? null : STEPS[at];
  const held = useHeld(() => void ways());
  return (
    <div className="st-ground" {...barwa(COLOUR[ground.current.under])}>
      {Step === null ? <Pin key="pin" {...props} /> : (
        <Step
          key={at}
          {...props}
          frame={(body, footer) => (
            <div className="su st" data-step={at} data-from={ground.current.back ? 'back' : 'next'} {...barwa(COLOUR[at])}>
              <Screen
                ground="full"
                nav={false}
                scroll
                left={<span className="st-brand"><span {...held}><IconButton icon="back" label={t('back')} onPress={props.back} size={44} /></span>{way ? <Steps at={way} of={PARTS} label={t('stepOf', { at: way, of: PARTS })} /> : <b>{t('brand')}</b>}</span>}
                right={at === 'intro' ? '' : <CloseButton label={t('cancel')} onPress={leave} />}
                footer={footer}
              >
                <div className="su-top st-top">{body}</div>
              </Screen>
            </div>
          )}
        />
      )}
    </div>
  );
}

/** A finger that stays half a second. The tap that would follow it is swallowed. */
function useHeld(onHold: () => void) {
  const timer = useRef(0);
  const held = useRef(false);
  const stop = () => window.clearTimeout(timer.current);
  useEffect(() => stop, []);
  return {
    onPointerDown: () => {
      held.current = false;
      stop();
      timer.current = window.setTimeout(() => { held.current = true; feel('zatrzask'); onHold(); }, 500);
    },
    onPointerUp: stop, onPointerCancel: stop, onPointerLeave: stop,
    onClickCapture: (event: { stopPropagation(): void; preventDefault(): void }) => { if (held.current) { event.stopPropagation(); event.preventDefault(); } },
    onContextMenu: (event: { preventDefault(): void }) => event.preventDefault(),
  };
}

/** The question, as big as the words allow. */
const Ask = ({ children, sub }: { children: string; sub?: string }) => <div className="st-ask"><h1>{children}</h1>{sub ? <p>{sub}</p> : null}</div>;

interface StepProps {
  me: Id | null;
  draft: Draft;
  put(patch: Partial<Draft>): void;
  signIn(): void;
  back(): void;
  leave(): void;
  done(venueId: Id): Promise<void>;
}
interface FramedProps extends StepProps {
  /** The head with the way back, the four parts, the body, and what stands under the thumb. */
  frame(body: ReactNode, footer?: ReactNode): ReactNode;
}

/** What it gives before it asks for anything. */
function Intro({ me, put, signIn, frame }: FramedProps) {
  const t = useT(copy);
  return frame(<Gives />, <><Price /><Button arrow onPress={() => put({ step: 'find' })}>{t('begin')}</Button><p className="st-note">{me ? t('introNote') : <TextButton onPress={signIn}>{t('haveAccount')}</TextButton>}</p></>);
}

/** What it costs, right at the button: nobody has to look for it. */
function Price() {
  const t = useT(copy);
  const f = useFormat();
  return <p className="st-price"><b>{t('price', { count: TRIAL.days })}</b> {t('priceThen', { money: f.money(PRICES.pro.month) })}</p>;
}

/** Three things it gives. */
function Gives() {
  const t = useT(copy);
  const points: readonly [IconName, Barwa, 'point1' | 'point2' | 'point3', 'point1Text' | 'point2Text' | 'point3Text'][] = [
    ['calendar', HUE.bookings, 'point1', 'point1Text'], ['ticket', HUE.coupons, 'point2', 'point2Text'], ['camera', HUE.stories, 'point3', 'point3Text'],
  ];
  return (
    <>
      <Drawing />
      <Ask>{t('intro')}</Ask>
      <ul className="st-points">
        {points.map(([icon, hue, title, body], i) => (
          <li key={icon} className="k-rise" style={turn(i + 1)}><span className="su-way-pin" aria-hidden="true" {...barwa(hue)}><PinShape size={46} /><Icon name={icon} size={21} weight={2.1} /></span><span><b>{t(title)}</b><small>{t(body)}</small></span></li>
        ))}
      </ul>
    </>
  );
}

/** The letters that were typed stand out in the names that were found. */
function Hit({ text, part }: { text: string; part: string }) {
  const at = text.toLocaleLowerCase().indexOf(part.toLocaleLowerCase());
  return at < 0 || !part ? text : <>{text.slice(0, at)}<b className="k-acc">{text.slice(at, at + part.length)}</b>{text.slice(at + part.length)}</>;
}

/** What is found before an account comes from the map, and a place there says nothing about its owner. */
interface Found { id: Id; name: string; kind: VenueKind; address: string; claimable: boolean }
function useFound(q: string, me: Id | null) {
  const on = q.length >= 2;
  const known = useQuery('biz.venues.search', { q }, { enabled: on && me !== null, keepPrevious: true });
  const shown = useQuery('venues.list', { q, limit: MOST }, { enabled: on && me === null, keepPrevious: true });
  if (me !== null) return { status: known.status, error: known.error, rows: known.data as readonly Found[] | undefined };
  // The map is searched by streets and districts too; here somebody types a name.
  const far = (name: string): number => [name.toLocaleLowerCase().startsWith(q.toLocaleLowerCase()), name.toLocaleLowerCase().includes(q.toLocaleLowerCase()), true].indexOf(true);
  return { status: shown.status, error: shown.error, rows: shown.data?.items.map((venue): Found => ({ ...venue, claimable: true })).sort((a, b) => far(a.name) - far(b.name)) };
}
const MOST = 5;

function Find({ me, draft, put, done, frame }: FramedProps) {
  const t = useT(copy);
  const input = useRef<HTMLInputElement>(null);
  const { name } = draft;
  const [asked, setAsked] = useState(name.trim());
  useEffect(() => {
    const timer = setTimeout(() => setAsked(name.trim()), 220);
    return () => clearTimeout(timer);
  }, [name]);
  const found = useFound(asked, me);
  const typed = name.trim().length >= 2;
  const list = typed && asked.length >= 2 ? (found.rows ?? []).slice(0, MOST) : [];
  const add = async () => {
    input.current?.blur();
    if (await requireSession(() => true, 'venue')) put({ step: 'kind', name: name.trim(), venueId: null, claim: false });
  };
  /** Before an account the list did not know whose it is: that is read again, now with a name. */
  const take = async (venue: Found) => {
    input.current?.blur();
    let free = venue.claimable;
    if (!me) {
      try {
        const read = await requireSession(async () => ({ mine: await data.engine.call('biz.venues.mine'), all: await data.engine.call('biz.venues.search', { q: venue.name }) }), 'venue');
        if (!read) return;
        if (read.mine.some(({ id }) => id === venue.id)) return void done(venue.id);
        free = Boolean(read.all.find(({ id }) => id === venue.id)?.claimable);
      } catch (error) {
        return say(describeError(error).title);
      }
    }
    if (free) put({ step: 'contact', claim: true, venueId: venue.id, name: venue.name });
    else say(t('ownerHas'));
  };
  return frame(
    <>
      <Ask>{t('askName')}</Ask>
      <div className="st-search"><SearchField ref={input} label={t('namePlace')} placeholder={t('nameHint')} clearLabel={t('clear')} value={name} onChange={(next) => put({ name: next, claim: false })} maxLength={TEXT.venueName} autoCapitalize="words" autoComplete="off" enterKeyHint="search" /></div>
      {found.status === 'error' && typed ? <Alert>{describeError(found.error).title}</Alert> : null}
      {typed && !found.rows && found.status === 'loading' ? <Wait rows={3} /> : null}
      {typed && asked === name.trim() && found.status === 'ready' && !list.length ? <p className="st-none" role="status">{t('noMatch')}</p> : null}
      {list.length ? (
        <List label={t('found')}>
          {list.map((venue) => (
            <Item
              key={venue.id}
              icon={KIND_ICON[venue.kind]}
              sub={venue.claimable ? venue.address : `${t('taken')}, ${venue.address}`}
              arrow={venue.claimable}
              onPress={() => void take(venue)}
            >
              <Hit text={venue.name} part={name.trim()} />
            </Item>
          ))}
        </List>
      ) : null}
      {typed ? null : <p className="st-none">{t('startTyping')}</p>}
      {typed ? null : <Button look="quiet" icon="people" onPress={() => put({ step: 'code' })}>{t('haveCode')}</Button>}
      {list.length ? <Way card icon="plus" hue={HUE.guests} sub={t('notHere')} onPress={() => void add()}>{t('addThis', { name: name.trim() })}</Way> : null}
    </>,
    typed && !list.length ? <Button arrow onPress={() => void add()}>{t('add')}</Button> : null,
  );
}

function JoinTeam({ done, frame }: FramedProps) {
  const t = useT(copy);
  const [code, setCode] = useState('');
  const look = useAsk('invites.preview');
  const join = useMutation('biz.team.join');
  const error = look.error ?? join.error;
  const problem = useProblem(error, data.serverNow());
  const team = look.data?.kind === 'team' ? look.data : null;
  const type = (text: string) => {
    // A pasted invitation is read too, not only the bare code.
    const link = /https?:\/\/\S+/.exec(text)?.[0];
    const next = (parseLink(link ?? '')?.code ?? cleanCode(text)).slice(0, 8);
    if (next === code) return;
    feel(next.length > code.length ? 'dotyk' : 'przeskok');
    setCode(next);
    look.reset();
    join.reset();
    if (next.length === 8) void look.run({ kind: 'team', code: next });
  };
  const old = isApiError(error, 'expired');
  const missing = isApiError(error, 'not_found');
  return frame(
    <>
      <Ask sub={t('codeText')}>{t('code')}</Ask>
      <label className="st-code">
        {Array.from({ length: 8 }, (_, i) => <span key={i} data-on={code[i] ? '' : undefined} data-next={i === code.length || undefined}>{code[i] ? <b>{code[i]}</b> : null}</span>)}
        <input data-autofocus="" autoFocus value={code} aria-label={t('code')} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} onChange={(event) => type(event.target.value)} />
      </label>
      {team ? <List><Item icon="people" sub={t('joinTo')}>{team.venue.name}</Item></List> : null}
      {error ? <Alert>{old || missing ? `${t(old ? 'oldCode' : 'wrongCode')}. ${t('oldCodeText')}` : `${problem?.title ?? ''}. ${problem?.body ?? ''}`}</Alert> : null}
    </>,
    team ? (
      <Button
        busy={join.busy}
        onPress={() => void join.run({ code }).then((result) => {
          if (!result.ok) return;
          feel('zgoda');
          void done(result.value.id);
        })}
      >
        {t('join')}
      </Button>
    ) : null,
  );
}

function Kind({ draft, put, frame }: FramedProps) {
  const t = useT(copy);
  const f = useFormat();
  const [picked, setPicked] = useState<VenueKind | null>(null);
  const pick = (kind: VenueKind) => {
    if (picked) return;
    setPicked(kind);
    feel('zatrzask');
    setTimeout(() => put({ kind, step: 'address' }), 240);
  };
  const chosen = picked ?? draft.kind;
  return frame(
    <>
      <Ask>{t('askKind')}</Ask>
      <div className="st-kinds">
        {KINDS.map((kind, i) => (
          <button key={kind} type="button" className="k-rise" style={turn(Math.floor(i / 2) + 1)} data-press="" aria-pressed={chosen === kind} onClick={() => pick(kind)}>
            <Icon name={KIND_ICON[kind]} size={30} weight={2.1} /><span>{f.pick(VENUE_KINDS[kind])}</span>
          </button>
        ))}
      </div>
    </>,
  );
}

function Address({ draft, put, frame }: FramedProps) {
  const t = useT(copy);
  const [warned, setWarned] = useState(false);
  const { address, venueId } = draft;
  const save = useMutation('biz.venue.update', { onError: (error) => say(describeError(error).title) });
  const ready = address.trim().length > 2;
  const next = async () => {
    if (!/\d/.test(address) && !warned) {
      feel('opor');
      return setWarned(true);
    }
    // Correcting a venue the server knows: the address is saved at once, the pin comes after it.
    if (venueId) {
      const saved = await save.run({ venueId, patch: { name: draft.name.trim(), address: address.trim() } });
      if (!saved.ok) return;
    }
    put({ step: 'pin', address: address.trim() });
  };
  return frame(
    <>
      <Ask>{t('askAddress')}</Ask>
      {venueId ? <Field label={t('namePlace')} value={draft.name} maxLength={TEXT.venueName} onChange={(name) => put({ name })} /> : null}
      <Field label={t('street')} value={address} onChange={(value) => { setWarned(false); put({ address: value }); }} onKeyDown={(event) => { if (event.key === 'Enter' && ready) void next(); }} autoFocus data-autofocus="" maxLength={TEXT.address} autoComplete="street-address" enterKeyHint="next" />
      {warned ? <Alert>{t('noNumber')}</Alert> : null}
    </>,
    <Button disabled={!ready} busy={save.busy} onPress={() => void next()}>{t('next')}</Button>,
  );
}

/** What lies on the map: the pin stands in the middle of what is left, the credits above the buttons. */
const ROOM = { top: 90, bottom: 190 };

/** Only what is surely too far. Whether there is a town of ours at the pin, the server says. */
const inReach = ({ lat, lng }: { lat: number; lng: number }): boolean =>
  Object.values(COUNTRIES).some(({ bounds: [south, west, north, east] }) => lat >= south && lat <= north && lng >= west && lng <= east);

function Pin({ draft, put, back }: StepProps) {
  const t = useT(copy);
  const locale = useLocale();
  const map = useRef<CityMapHandle>(null);
  // The town they look at in the app is most often the town of the venue. The server knows where TAPI works.
  const { town } = useTown();
  const at = useRef(draft.at ?? { lat: town.lat, lng: town.lng });
  const [outside, setOutside] = useState(false);
  const [looking, setLooking] = useState(false);
  const create = useMutation('biz.venues.create', { onError: (error) => !(isApiError(error, 'conflict')) && say(describeError(error).title, { urgent: true }) });
  const update = useMutation('biz.venue.update', { onError: (error) => say(describeError(error).title, { urgent: true }) });
  const here = async () => {
    setLooking(true);
    const found = await location.get({ precise: true }).catch(() => null);
    setLooking(false);
    if (found?.status === 'ok') void map.current?.flyTo(found, { zoom: 18 });
    else say(t('noPlace'), { at: 'top' });
  };
  const place = async () => {
    const pin = at.current;
    if (!inReach(pin)) return;
    if (draft.venueId) {
      const saved = await update.run({ venueId: draft.venueId, patch: { lat: pin.lat, lng: pin.lng } });
      if (saved.ok) put({ at: pin, step: 'hours' });
      return;
    }
    if (!draft.kind) return put({ step: 'kind' });
    put({ at: pin });
    const made = await create.run({ name: draft.name, kind: draft.kind, address: draft.address, lat: pin.lat, lng: pin.lng });
    if (made.ok) {
      feel('klocek');
      put({ venueId: made.value.id, step: 'hours' });
    } else if (made.error && isApiError(made.error, 'conflict') && made.error.details.reason === 'duplicate_venue') put({ step: 'already' });
  };
  return (
    <Screen nav={false} style={{ padding: 0 }}>
      <div className="st-map" data-own-drag="">
        <CityMap
          ref={map}
          theme={look()}
          locale={locale}
          padding={ROOM}
          start={{ ...at.current, zoom: draft.at ? 18 : 15 }}
          picker={{ onPick: (point) => { at.current = point; setOutside(!inReach(point)); } }}
          style={{ position: 'absolute', inset: 0 }}
        />
      </div>
      <div className="st-pin">
        <div className="st-pin-top">
          <span className="st-solid"><IconButton icon="back" label={t('back')} onPress={back} /></span>
          <p><b>{t('askPinTitle')}</b><span>{draft.address}</span></p>
        </div>
        <div className="st-pin-end">
          <span className="st-solid"><Button look="quiet" size="small" icon="near" busy={looking} onPress={() => void here()}>{t('nearMe')}</Button></span>
          <Button disabled={outside} busy={create.busy || update.busy} onPress={() => void place()}>{t(outside ? 'outside' : 'askPin')}</Button>
        </div>
      </div>
    </Screen>
  );
}

/** The same name stands here already. */
function Already({ draft, put, frame }: FramedProps) {
  const t = useT(copy);
  const found = useQuery('biz.venues.search', { q: draft.name });
  const create = useMutation('biz.venues.create', { onError: (error) => say(describeError(error).title, { urgent: true }) });
  if (found.status === 'loading') return frame(<Wait blocks={[1, 0.6]} />);
  if (found.status === 'error') return frame(<Trouble error={found.error} onAgain={found.refetch} />);
  const far = (venue: VenueContact) => Math.hypot(venue.lat - (draft.at?.lat ?? 0), (venue.lng - (draft.at?.lng ?? 0)) * 0.64);
  const venue = [...found.data].sort((a, b) => far(a) - far(b))[0];
  const other = async () => {
    if (!draft.kind || !draft.at) return put({ step: 'pin' });
    const made = await create.run({ name: draft.name, kind: draft.kind, address: draft.address, ...draft.at, notDuplicate: true });
    if (made.ok) put({ venueId: made.value.id, step: 'hours' });
  };
  return frame(
    <>
      <p className="st-none">{t('already')}</p>
      <Nazwa as="h1" max={92} lines={2}>{venue?.name ?? draft.name}</Nazwa>
      {venue ? <List><Item icon="pin" {...(!venue.claimable && { sub: t('ownerHas') })}>{venue.address}</Item></List> : null}
    </>,
    <div className="st-two">
      {venue?.claimable ? <Button onPress={() => put({ step: 'contact', claim: true, venueId: venue.id, name: venue.name })}>{t('itIsThis')}</Button> : null}
      <Button look="quiet" busy={create.busy} onPress={() => void other()}>{t('another')}</Button>
    </div>,
  );
}

function Hours({ draft, put, frame }: FramedProps) {
  const t = useT(copy);
  const save = useMutation('biz.hours.save', { onError: (error) => say(describeError(error).title, { urgent: true }) });
  const any = WEEKDAYS.some((day) => draft.week[day].length);
  const next = async () => {
    if (!draft.venueId) return put({ step: 'pin' });
    const saved = await save.run({ venueId: draft.venueId, week: draft.week, exceptions: [] });
    if (saved.ok) put({ step: 'contact' });
  };
  return frame(
    <>
      <Ask>{t('askHours')}</Ask>
      <WeekBlocks week={draft.week} onChange={(week) => put({ week })} />
    </>,
    <Button disabled={!any} busy={save.busy} onPress={() => void next()}>{t(any ? 'next' : 'noHours')}</Button>,
  );
}

const digits = (phone: string): number => phone.replace(/\D/g, '').length;
/** "600700800" → "600 700 800"; anything else stays as it was typed. */
const grouped = (phone: string): string => (/^\d{4,9}$/.test(phone) ? phone.replace(/(\d{3})(?=\d)/g, '$1 ') : phone);

/** How the person who checks reaches this one, and whose firm it is. */
function Contact({ draft, put, frame }: FramedProps) {
  const t = useT(copy);
  const { phone, nip, claim } = draft;
  const [left, setLeft] = useState(false);
  const ready = digits(phone) >= 9;
  const odd = nip.trim() !== '' && !goodNip(nip);
  return frame(
    <>
      <Ask {...(claim && { sub: draft.name })}>{t(claim ? 'askClaim' : 'askContact')}</Ask>
      <Field label={t('phone')} type="tel" inputMode="tel" autoComplete="tel" autoFocus data-autofocus="" value={grouped(phone.replace(/ /g, ''))} onChange={(value) => put({ phone: value.replace(/[^\d+ ]/g, '') })} maxLength={20} />
      <Field label={t('nip')} inputMode="numeric" value={nip} onChange={(value) => (setLeft(false), put({ nip: value.replace(/[^\d\sPLpl-]/g, '') }))} onBlur={() => setLeft(true)} maxLength={16} hint={t('nipText')} {...(odd && left && { error: t('nipOdd') })} />
    </>,
    <Button disabled={!ready} onPress={() => (odd ? (setLeft(true), feel('opor')) : put({ step: 'proof' }))}>{t(ready ? 'next' : 'needPhone')}</Button>,
  );
}

const PROOFS: readonly [VenueProof, IconName, 'byPhone' | 'byDocument' | 'byVisit', 'byPhoneText' | 'documentText' | 'byVisitText'][] = [
  ['phone', 'phone', 'byPhone', 'byPhoneText'], ['document', 'doc', 'byDocument', 'documentText'], ['visit', 'shop', 'byVisit', 'byVisitText'],
];
/** „Jak mamy cię sprawdzić?”: three ways, one of them always chosen. */
function Proof({ draft, put, frame }: FramedProps) {
  const t = useT(copy);
  const locale = useLocale();
  const [adding, setAdding] = useState(false);
  const { message, claim, proof, proofBy } = draft;
  const addProof = async (from: 'camera' | 'library') => {
    const photo = await getPhoto({ from, maxEdge: 2400 }).catch(() => null);
    if (photo?.status === 'denied') return say(glossary[locale].permissions[from === 'camera' ? 'cameraPhoto' : 'photos'].off, { urgent: true });
    if (photo?.status !== 'photo') return;
    setAdding(true);
    try {
      put({ proof: (await data.engine.media.upload(photo.file, 'document')).ref });
      feel('zatrzask');
    } catch (cause) {
      say(describeError(cause).title);
    } finally {
      setAdding(false);
    }
  };
  return frame(
    <>
      <Ask>{t('askProof')}</Ask>
      <div className="st-proofs" role="radiogroup" aria-label={t('askProof')}>
        {PROOFS.map(([id, icon, title, body]) => (
          <button key={id} type="button" role="radio" aria-checked={proofBy === id} data-press="" onClick={() => (feel('zatrzask'), put({ proofBy: id }))}>
            <Icon name={icon} size={28} weight={2.1} /><span><b>{t(title)}</b>{t(body)}</span>
          </button>
        ))}
      </div>
      {proofBy !== 'document' ? null : proof ? <Button look="quiet" icon="check" onPress={() => put({ proof: null })}>{`${t('documentIn')}. ${t('remove')}`}</Button> : (
        <div className="st-document" role="group" aria-label={t('document')}>
          <p>{t('document')}</p>
          <Button look="quiet" icon="camera" disabled={adding} onPress={() => void addProof('camera')}>{t('takePhoto')}</Button>
          <Button look="quiet" icon="image" busy={adding} onPress={() => void addProof('library')}>{t('gallery')}</Button>
        </div>
      )}
      <Area label={t(claim ? 'message' : 'messageNew')} rows={2} value={message} onChange={(value) => put({ message: value })} max={TEXT.report} />
    </>,
    <Button disabled={proofBy === 'document' && !proof} onPress={() => put({ step: 'terms' })}>{t(proofBy === 'document' && !proof ? 'needDocument' : 'next')}</Button>,
  );
}

/** How guests will see it, what was written, and the two sentences. Nothing is ticked for anybody. */
function Terms({ draft, put, done, frame }: FramedProps) {
  const t = useT(copy);
  const f = useFormat();
  const session = useSession();
  const [ticks, setTicks] = useState<readonly ConsentId[]>([]);
  const submit = useMutation('biz.venues.submit');
  const ask = useMutation('biz.venues.claim');
  const error = draft.claim ? ask.error : submit.error;
  const busy = submit.busy || ask.busy;
  const problem = useProblem(error, data.serverNow());
  const ready = ticks.length === 2;
  const tick = (id: ConsentId) => setTicks((now) => (now.includes(id) ? now.filter((one) => one !== id) : [...now, id]));
  const send = async () => {
    if (!draft.venueId || !session || !ready) return;
    const form = { venueId: draft.venueId, termsVersion: session.terms.biz, phone: draft.phone.trim(), message: draft.message.trim(), proofBy: draft.proofBy, ...(draft.nip.trim() && { nip: draft.nip.trim() }), ...(draft.proofBy === 'document' && draft.proof && { document: draft.proof }) };
    const sent = draft.claim ? await ask.run(form) : await submit.run(form);
    if (sent.ok) {
      feel('zgoda');
      void done(draft.venueId);
    } else if (sent.error && isApiError(sent.error, 'invalid') && (sent.error.details.fields.phone || sent.error.details.fields.nip)) {
      const { fields, title } = describeError(sent.error);
      say(fields.phone ?? fields.nip ?? title);
      put({ step: 'contact' });
    }
  };
  const { claim, name, kind, address, week } = draft;
  const card = useQuery('biz.venue.get', { venueId: draft.venueId ?? '' }, { enabled: !claim && draft.venueId !== null });
  const photos = card.data?.photos ?? [];
  /** Photos and the menu may be ready before anybody has checked the venue. The way back leads here. */
  const own = (to: 'biz.photos' | 'biz.menu') => {
    if (!draft.venueId) return;
    worlds.setVenue(draft.venueId);
    router.push(to);
  };
  const today = week[weekdayOf(venueToday(data.serverNow()))][0];
  const open = WEEKDAYS.filter((day) => week[day].length).length;
  const facts: readonly { name: string; value: string; step: StepName | null }[] = [
    ...(claim ? [{ name: t('namePlace'), value: name, step: null }] : [
      { name: t('address'), value: address, step: 'address' as const },
      { name: t('askHours'), value: `${t('openDays', { count: open })}${today ? `, ${t('todayTo', { time: today.close })}` : ''}`, step: 'hours' as const },
    ]),
    { name: t('phone'), value: grouped(draft.phone.trim()), step: 'contact' },
    { name: t('nipShort'), value: draft.nip.trim() || t('nipLater'), step: 'contact' },
    { name: t('check'), value: t(draft.proofBy === 'phone' ? 'byPhone' : draft.proofBy === 'visit' ? 'byVisit' : draft.proof ? 'documentIn' : 'byDocument'), step: 'proof' },
  ];
  return frame(
    <>
      <div className="st-preview">
        <p>{t(claim ? 'lastLook' : 'seen')}</p>
        <Nazwa as="h1" max={92} lines={2}>{name}</Nazwa>
        <p>{claim ? t('previewText') : [kind && f.pick(VENUE_KINDS[kind]), address].filter(Boolean).join(' · ')}</p>
        {claim ? null : <div className="st-window"><Okno photo={photos[0] ?? null} kind={kind ?? 'other'} hue="biz" home={({ w, h }) => { const side = Math.min(w * 0.8, h / 1.14); return { x: (w - side) / 2, y: 0, w: side, h: side * 1.14 }; }} />
          <span>{today ? `${t('openOn')} ${today.open}–${today.close}` : t('closedOn')}</span></div>}
      </div>
      {claim ? null : (
        <div className="st-more">
          <Way card icon="camera" hue={HUE.coupons} sub={photos.length ? t('photosIn', { count: photos.length }) : t('prepareText')} onPress={() => own('biz.photos')}>{t('prepare')}</Way>
          <Way card icon="menu" hue={HUE.points} sub={t('prepareText')} onPress={() => own('biz.menu')}>{t('prepareMenu')}</Way>
        </div>
      )}
      <ul className="st-facts k-rise" style={turn(2)}>
        {facts.map((fact) => (
          <li key={fact.name}>
            {fact.step ? <button type="button" data-press="" aria-label={`${fact.name}: ${fact.value}. ${t('change')}`} onClick={() => { feel('ugiecie'); put({ step: fact.step ?? 'terms' }); }}><span>{fact.name}</span><b>{fact.value}</b><Icon name="edit" size={15} /></button>
              : <div><span>{fact.name}</span><b>{fact.value}</b><Icon name="check" size={15} weight={2.6} /></div>}
          </li>
        ))}
      </ul>
      <div className="st-ticks k-rise" style={turn(3)}>
        <Tick id="biz_terms" on={ticks.includes('biz_terms')} onTick={tick} />
        <Tick id="biz_authority" on={ticks.includes('biz_authority')} onTick={tick} />
      </div>
      {error ? <Alert>{`${problem?.title ?? ''}. ${problem?.body ?? ''}`}</Alert> : null}
    </>,
    <Button disabled={!ready} busy={busy} onPress={() => void send()}>{t(ready ? 'askSend' : 'needTerms')}</Button>,
  );
}

function Tick({ id, on, onTick }: { id: ConsentId; on: boolean; onTick(id: ConsentId): void }) {
  const t = useT(copy);
  const f = useFormat();
  const consent = CONSENTS[id];
  return (
    <div>
      <OptionCard role="checkbox" value={on} onPress={() => onTick(id)}>{f.pick(consent.label).replace('{doc}', consent.doc ? f.pick(DOC_NAMES[consent.doc]) : '')}</OptionCard>
      {consent.doc ? <TextButton onPress={() => sheets.open('legal', { doc: 'biz' })}>{t('read')}</TextButton> : null}
    </div>
  );
}

const STEPS = { intro: Intro, find: Find, code: JoinTeam, kind: Kind, address: Address, already: Already, hours: Hours, contact: Contact, proof: Proof, terms: Terms };
