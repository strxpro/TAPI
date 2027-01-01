/** The plus of a conversation. One sheet: first what, then which, and it is sent. Every step can go back to the first one. */
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { DateKey, Id, LatLng, Person as Somebody, TalkPollTopic, VenueRef } from '../../api/contract';
import { toUtc, usePages, useQuery, useTalk, useTown, type LocalDraft, type LocalOption } from '../../api';
import { POLL_QUESTIONS, STICKERS, TALK, TEXT } from '../../config/business';
import { getPhoto, open } from '../../feel/bridge';
import { dateKey, useFormat, useT } from '../../i18n/core';
import { Button, Empty, feel, Field, Icon, Pasek, Photo, PodpisLokalu, say, SheetHead, SwitchRow, Wait, type IconName } from '../../kit';
import { router } from '../../shell/app';
import type { RouteName } from '../../shell/routes';
import type { SheetProps } from '../../shell/sheets';
import { barwa } from '../../theme';
import { Sticker } from './cards';
import { copy } from './copy';
import { Glyph, type GlyphName } from './glyphs';
import type { AddStep } from './index';
import { STICKER_ART } from './look';
import { firstName, Lista, serverNow, Trouble, Twarz } from './parts';
import { DayPick, PlaceRow, Places, Zegar } from './Pick';
import './talk.css';

const MapPick = lazy(() => import('./MapPick'));

type Send = (draft: LocalDraft) => void;

interface Tile { id: AddStep; hue: number; icon?: IconName; glyph?: GlyphName }
/** „Będę za…”, „Jestem tu” and „Losuj” stand above the keyboard all the time, so they are not here again. */
const TILES: readonly Tile[] = [
  { id: 'camera', hue: 232, icon: 'camera' }, { id: 'library', hue: 195, icon: 'image' }, { id: 'stickers', hue: 92, glyph: 'sticker' },
  { id: 'place', hue: 37, icon: 'pin' }, { id: 'plan', hue: 355, icon: 'route' }, { id: 'poll', hue: 293, glyph: 'poll' },
];
const MORE: readonly Tile[] = [{ id: 'event', hue: 325, icon: 'calendar' }, { id: 'offer', hue: 76, icon: 'tag' }, { id: 'booking', hue: 172, icon: 'fork' }];

export default function Tray({ params: { talkId, step: first }, close }: SheetProps<'talk-add'>) {
  const t = useT(copy);
  const [step, setStep] = useState<AddStep | null>(first ?? null);
  const [shot, setShot] = useState<{ file: Blob; width: number; height: number } | null>(null);
  const [looking, setLooking] = useState(false);
  const [more, setMore] = useState(false);
  const send: Send = (draft) => close(draft);
  const back = () => {
    feel('dotyk');
    setShot(null);
    setStep(null);
  };

  const photo = async (from: 'camera' | 'library') => {
    if (looking) return;
    setLooking(true);
    try {
      const got = await getPhoto({ from });
      if (got.status === 'denied') say(t(from === 'camera' ? 'cameraOff' : 'libraryOff'), { action: t('settings'), undo: () => void open.settings() });
      if (got.status === 'photo') {
        setShot(got);
        setStep(from);
      }
    } catch {
      say(t('photoBroken'), { urgent: true });
    } finally {
      setLooking(false);
    }
  };
  // Came here for a photo at once.
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current || (first !== 'camera' && first !== 'library')) return;
    asked.current = true;
    setStep(null);
    void photo(first);
  }, []);

  if (!step || ((step === 'camera' || step === 'library') && !shot)) {
    return (
      <Lista>
        <SheetHead title={t('trayTitle')} onClose={() => close()} />
        <div className="t-tiles">
          {[...TILES, ...(more ? MORE : [])].map(({ id, hue, icon, glyph }) => (
            <button key={id} type="button" data-press="" data-step={id} {...barwa(hue)} onClick={() => {
              feel('wybor');
              if (id === 'camera' || id === 'library') void photo(id);
              else setStep(id);
            }}>
              {icon ? <Icon name={icon} size={27} weight={2.1} /> : glyph ? <Glyph name={glyph} size={27} /> : null}<b>{t(id)}</b>
            </button>
          ))}
        </div>
        {more ? null : <Button look="soft" onPress={() => { feel('rosnie'); setMore(true); }}>{t('more')}</Button>}
      </Lista>
    );
  }
  const titles: Record<AddStep, string> = { camera: t('photo'), library: t('photo'), place: t('placeTitle'), plan: t('planTitle'), event: t('eventTitle'), offer: t('offerTitle'), booking: t('bookingTitle'), poll: t('pollTitle'), draw: t('drawTitle'), eta: t('etaTitle'), here: t('hereTitle'), stickers: t('stickerTitle') };
  const steps: Record<AddStep, () => ReactNode> = {
    camera: () => shot && <Shot shot={shot} onSend={send} onOther={() => void photo('camera')} />,
    library: () => shot && <Shot shot={shot} onSend={send} onOther={() => void photo('library')} />,
    place: () => <Places onPick={(venue) => send({ type: 'venue', venue })} />,
    plan: () => <Plans onSend={send} onLeave={() => close()} />,
    event: () => <Events onSend={send} />,
    offer: () => <Offers onSend={send} />,
    booking: () => <Bookings onSend={send} onLeave={() => close()} />,
    poll: () => <PollMaker onSend={send} />,
    draw: () => <DrawMaker talkId={talkId} onSend={send} />,
    eta: () => <EtaMaker onSend={send} />,
    here: () => <HereMaker onSend={send} />,
    stickers: () => <Stickers onSend={send} />,
  };
  return (
    <Lista>
      {/* Opened straight at one thing: there is nothing behind it to go back to. */}
      {step === first ? <SheetHead title={titles[step]} onClose={() => close()} />
        : <div className="t-stephead"><button type="button" className="t-circle" data-press="" aria-label={t('back')} onClick={back}><Icon name="back" size={20} weight={2.5} /></button><h1>{titles[step]}</h1></div>}
      {steps[step]()}
    </Lista>
  );
}

/* ───────────────────────────────────────────────────────────── a photo ── */

function Shot({ shot, onSend, onOther }: { shot: { file: Blob; width: number; height: number }; onSend: Send; onOther(): void }) {
  const t = useT(copy);
  const [text, setText] = useState('');
  const url = useMemo(() => URL.createObjectURL(shot.file), [shot.file]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return (
    <>
      <span className="t-shot"><img src={url} alt="" style={{ aspectRatio: `${shot.width} / ${shot.height}` }} /></span>
      <Field label={t('addCaption')} value={text} maxLength={TEXT.caption} onChange={setText} />
      <div className="sheet-foot t-pairbtn"><Button look="soft" onPress={onOther}>{t('otherPhoto')}</Button><Button grow={1.4} onPress={() => onSend({ type: 'photo', ...shot, ...(text.trim() && { text: text.trim() }) })}>{t('sendPhoto')}</Button></div>
    </>
  );
}

/* ───────────────────────────────────────────── things I have in the city ── */

const go = (to: RouteName, onLeave: () => void) => {
  onLeave();
  router.push(to as 'guest.planner');
};

function Plans({ onSend, onLeave }: { onSend: Send; onLeave(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const plans = usePages('plans.mine');
  if (plans.status === 'loading') return <Wait rows={3} />;
  if (plans.status === 'error') return <Trouble error={plans.error} onAgain={() => void plans.refetch()} />;
  if (!plans.data.items.length) return <Empty icon="route" title={t('noPlans')} next={{ name: t('makePlan'), onPress: () => go('guest.planner', onLeave) }}>{t('noPlansText')}</Empty>;
  return (
    <div className="t-rows">
      {plans.data.items.map((plan) => <Row key={plan.id} photo={plan.cover} icon="route" title={plan.name} note={`${f.day(plan.date, { now: serverNow() })}, ${t('stops', { count: plan.stops })}`} onPress={() => onSend({ type: 'plan', plan })} />)}
    </div>
  );
}
function Row({ photo, icon, title, note, venue, onPress }: { photo: Parameters<typeof Photo>[0]['photo']; icon: IconName; title: string; note: string; venue?: VenueRef | null; onPress(): void }) {
  return (
    <button type="button" className="t-pick" data-press="" {...(venue && barwa(venue))} onClick={() => { feel('wybor'); onPress(); }}>
      <span className="t-thumb">{photo ? <Photo photo={photo} radius={0} style={{ width: '100%', height: '100%' }} /> : <Icon name={icon} size={22} />}</span>
      <span className="t-pick-main"><b>{title}</b><small>{note}</small></span>
      <span className="t-tick"><Icon name="next" size={16} weight={2.4} /></span>
    </button>
  );
}
function Events({ onSend }: { onSend: Send }) {
  const t = useT(copy);
  const f = useFormat();
  const { town } = useTown();
  const events = usePages('events.list', { town: town.id });
  if (events.status === 'loading') return <Wait rows={4} />;
  if (events.status === 'error') return <Trouble error={events.error} onAgain={() => void events.refetch()} />;
  const ahead = events.data.items.filter(({ cancelled }) => !cancelled);
  if (!ahead.length) return <Empty icon="calendar" title={t('noEvents')}>{t('noEventsText')}</Empty>;
  return (
    <div className="t-rows">
      {ahead.map(({ id, title, startsAt, endsAt, place, venue, cover, cancelled }) => <Row key={id} photo={cover} icon="calendar" venue={venue} title={f.pick(title)} note={`${f.moment(startsAt, { now: serverNow() })}, ${place.name}`} onPress={() => onSend({ type: 'event', event: { id, title, startsAt, endsAt, place: place.name, venue, cover, cancelled, gone: false } })} />)}
    </div>
  );
}
function Offers({ onSend }: { onSend: Send }) {
  const t = useT(copy);
  const f = useFormat();
  const { town } = useTown();
  const offers = usePages('coupons.list', { town: town.id });
  if (offers.status === 'loading') return <Wait rows={4} />;
  if (offers.status === 'error') return <Trouble error={offers.error} onAgain={() => void offers.refetch()} />;
  if (!offers.data.items.length) return <Empty icon="tag" title={t('noOffers')}>{t('noOffersText')}</Empty>;
  return (
    <div className="t-rows">
      {offers.data.items.map(({ id, title, venue, photo, reward, cost, validTo }) => <Row key={id} photo={photo ?? venue.cover} icon="tag" venue={venue} title={f.pick(title)} note={`${venue.name}, ${cost ? f.points(cost) : t('free')}`} onPress={() => onSend({ type: 'offer', offer: { id, title, venue, photo, reward, cost, validTo, live: true } })} />)}
    </div>
  );
}
function Bookings({ onSend, onLeave }: { onSend: Send; onLeave(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const mine = usePages('bookings.mine', { when: 'upcoming' });
  if (mine.status === 'loading') return <Wait rows={2} />;
  if (mine.status === 'error') return <Trouble error={mine.error} onAgain={() => void mine.refetch()} />;
  const ahead = mine.data.items.filter(({ status }) => status === 'confirmed' || status === 'pending');
  if (!ahead.length) return <Empty icon="fork" title={t('noBookings')} next={{ name: t('findPlaces'), onPress: () => go('guest.places' as RouteName, onLeave) }}>{t('noBookingsText')}</Empty>;
  return (
    <div className="t-rows">
      {ahead.map(({ id, venue, startsAt, date, time, party, status }) => <PlaceRow key={id} venue={venue} note={`${f.day(date, { now: serverNow() })}, ${f.time(time)}, ${t('party', { count: party })}`} onPress={() => onSend({ type: 'booking', booking: { id, venue, startsAt, date, time, party, state: status === 'confirmed' ? 'on' : 'waiting' } })} />)}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────── a poll ── */

function PollMaker({ onSend }: { onSend: Send }) {
  const t = useT(copy);
  const f = useFormat();
  const [topic, setTopic] = useState<TalkPollTopic>('where');
  const [many, setMany] = useState(true);
  const [places, setPlaces] = useState<VenueRef[]>([]);
  const [times, setTimes] = useState<string[]>([]);
  const [question, setQuestion] = useState('');
  const [words, setWords] = useState(['', '']);
  const [adding, setAdding] = useState(false);
  const [day, setDay] = useState<DateKey>(() => dateKey(serverNow()));
  const [minutes, setMinutes] = useState(19 * 60);
  const [least, most] = TALK.pollOptions;
  const said = [...new Set(words.map((word) => word.trim()).filter(Boolean))];
  const options: LocalOption[] = topic === 'where' ? places.map((venue) => ({ venue })) : topic === 'when' ? [...times].sort().map((at) => ({ at })) : said.map((text) => ({ text }));
  const ready = options.length >= least && (topic !== 'own' || Boolean(question.trim()));
  const at = toUtc(day, `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`);
  const past = Date.parse(at) < serverNow();

  if (adding) return <Places chosen={places.map(({ id }) => id)} onPick={(venue) => { setPlaces((now) => (now.some(({ id }) => id === venue.id) ? now.filter(({ id }) => id !== venue.id) : [...now, venue].slice(0, most))); setAdding(false); }} />;
  return (
    <>
      <Pasek label={t('pollTitle')} value={topic} onChange={setTopic} options={[{ id: 'where', name: t('pollWhere'), icon: 'pin' }, { id: 'when', name: t('pollWhen'), icon: 'clock' }, { id: 'own', name: t('pollOwn'), icon: 'edit' }]} />
      {topic === 'own' ? <Field label={t('question')} value={question} maxLength={TEXT.pollQuestion} onChange={setQuestion} /> : <p className="t-big">{f.pick(POLL_QUESTIONS[topic])}</p>}
      {topic === 'where' ? (
        <div className="t-rows">
          {places.map((venue) => (
            <span key={venue.id} className="t-pick" {...barwa(venue)}><PodpisLokalu venue={venue} size={42} /><button type="button" className="t-off" data-press="" aria-label={t('takeOff', { name: venue.name })} onClick={() => { feel('cofnij'); setPlaces(places.filter(({ id }) => id !== venue.id)); }}><Icon name="close" size={17} weight={2.4} /></button></span>
          ))}
          {places.length < most ? <button type="button" className="t-addrow" data-press="" onClick={() => { feel('dotyk'); setAdding(true); }}><Icon name="plus" size={20} weight={2.4} />{t('addPlace')}</button> : null}
        </div>
      ) : topic === 'when' ? (
        <>
          {times.length ? <div className="t-chips">{[...times].sort().map((one) => <button key={one} type="button" data-press="" aria-label={t('takeOff', { name: f.moment(one, { now: serverNow() }) })} onClick={() => { feel('cofnij'); setTimes(times.filter((time) => time !== one)); }}>{f.moment(one, { now: serverNow() })}<Icon name="close" size={14} weight={2.6} /></button>)}</div> : null}
          <DayPick value={day} onChange={setDay} />
          <Zegar minutes={minutes} step={30} onChange={(next) => setMinutes((next + 1440) % 1440)} />
          <button type="button" className="t-addrow" data-press="" disabled={past || times.includes(at) || times.length >= most} onClick={() => { feel('klocek'); setTimes([...times, at]); }}><Icon name="plus" size={20} weight={2.4} />{t('addTime')}</button>
        </>
      ) : (
        <div className="t-rows">
          {words.map((word, i) => <Field key={i} label={t('answer', { count: i + 1 })} value={word} maxLength={TEXT.pollOption} onChange={(next) => setWords(words.map((one, j) => (j === i ? next : one)))} />)}
          {words.length < most ? <button type="button" className="t-addrow" data-press="" onClick={() => { feel('dotyk'); setWords([...words, '']); }}><Icon name="plus" size={20} weight={2.4} />{t('addAnswer')}</button> : null}
        </div>
      )}
      <SwitchRow value={many} onChange={setMany}>{t('allowMany')}</SwitchRow>
      <div className="sheet-foot"><Button disabled={!ready} onPress={() => onSend({ type: 'poll', topic, many, options, ...(topic === 'own' && { question: question.trim() }) })}>{ready ? t('sendPoll') : t('pollNeeds')}</Button></div>
    </>
  );
}

/* ─────────────────────────────────────────────────────────────── a draw ── */

function DrawMaker({ talkId, onSend }: { talkId: Id; onSend: Send }) {
  const t = useT(copy);
  const { talk } = useTalk(talkId, { active: false });
  const saved = useQuery('saves.list');
  const [what, setWhat] = useState<'venues' | 'people'>('venues');
  const [places, setPlaces] = useState<VenueRef[]>([]);
  const [out, setOut] = useState<ReadonlySet<Id>>(new Set());
  const [adding, setAdding] = useState(false);
  const [least, most] = TALK.drawEntries;
  // Everybody and the saved places are in the hat from the start: one touch is enough.
  const offered = useMemo(() => (saved.data?.venues ?? []).slice(0, 6), [saved.data]);
  const pool = [...offered.filter(({ id }) => !places.some((one) => one.id === id)), ...places];
  const venues = pool.filter(({ id }) => !out.has(id)).slice(0, most);
  const people = (talk?.people ?? []).filter(({ id }) => !out.has(id)).slice(0, most);
  const toggle = (id: Id) => {
    const next = new Set(out);
    if (!next.delete(id)) next.add(id);
    setOut(next);
  };
  if (adding) return <Places chosen={venues.map(({ id }) => id)} onPick={(venue) => { if (out.has(venue.id)) toggle(venue.id); if (!pool.some(({ id }) => id === venue.id)) setPlaces([...places, venue]); setAdding(false); }} />;
  const count = what === 'venues' ? venues.length : people.length;
  const ready = count >= least;
  return (
    <>
      <Pasek label={t('drawWhat')} value={what} onChange={setWhat} options={[{ id: 'venues', name: t('ofPlaces'), icon: 'pin' }, { id: 'people', name: t('ofPeople'), icon: 'people' }]} />
      {what === 'venues' ? (
        <div className="t-rows">
          {pool.map((venue) => <PlaceRow key={venue.id} venue={venue} on={!out.has(venue.id)} onPress={() => toggle(venue.id)} />)}
          <button type="button" className="t-addrow" data-press="" onClick={() => { feel('dotyk'); setAdding(true); }}><Icon name="plus" size={20} weight={2.4} />{t('addPlace')}</button>
        </div>
      ) : <Heads people={talk?.people ?? []} on={(id) => !out.has(id)} onToggle={toggle} />}
      <div className="sheet-foot"><Button disabled={!ready} onPress={() => onSend(what === 'venues' ? { type: 'draw', venues } : { type: 'draw', people: people.map(({ id, name, avatar }) => ({ id, name, avatar })) })}>{ready ? `${t('drawGo')}: ${t('chosen', { count })}` : t(what === 'venues' ? 'drawNeedsPlaces' : 'drawNeeds')}</Button></div>
    </>
  );
}

/** Faces to choose from. Two people of one name are told apart by their nicks. `first`: what stands before them. */
export function Heads({ people, on, onToggle, first }: { people: readonly (Somebody & { handle?: string | null })[]; on(id: Id): boolean; onToggle(id: Id): void; first?: ReactNode }) {
  const twin = (one: Somebody) => people.some(({ id, name }) => id !== one.id && firstName(name) === firstName(one.name));
  return (
    <div className="t-heads" role="group">
      {first}
      {people.map((one) => (
        <button key={one.id} type="button" data-press="" aria-pressed={on(one.id)} {...barwa({ id: one.id })} onClick={() => { feel(on(one.id) ? 'dotyk' : 'wybor'); onToggle(one.id); }}>
          <span><Twarz who={one} size={54} rim />{on(one.id) ? <i className="k-pop"><Icon name="check" size={13} weight={3.2} /></i> : null}</span><b>{firstName(one.name)}</b>{twin(one) ? <small>{one.handle ? `@${one.handle}` : one.name}</small> : null}
        </button>
      ))}
    </div>
  );
}

/* ─────────────────────────────────────────── when and where somebody is ── */

function EtaMaker({ onSend }: { onSend: Send }) {
  const t = useT(copy);
  const f = useFormat();
  const [now] = useState(() => {
    const [h = 0, m = 0] = new Date(serverNow()).toLocaleTimeString('en-GB', { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit' }).split(':').map(Number);
    return h * 60 + m;
  });
  const first = Math.ceil((now + 5) / 5) * 5;
  const [at, setAt] = useState(first + 15);
  const [venue, setVenue] = useState<VenueRef | null>(null);
  const [adding, setAdding] = useState(false);
  if (adding) return <Places onPick={(one) => { setVenue(one); setAdding(false); }} />;
  const arriveAt = new Date(Math.floor(serverNow() / 60_000) * 60_000 + (at - now) * 60_000).toISOString();
  return (
    <>
      <Zegar minutes={at} step={5} least={first} most={now + TALK.etaMaxMin} onChange={setAt} note={t('etaIn', { count: at - now })} />
      {venue ? <span className="t-pick" {...barwa(venue)}><PodpisLokalu venue={venue} size={42} /><button type="button" className="t-off" data-press="" aria-label={t('takeOff', { name: venue.name })} onClick={() => { feel('cofnij'); setVenue(null); }}><Icon name="close" size={17} weight={2.4} /></button></span>
        : <button type="button" className="t-addrow" data-press="" onClick={() => { feel('dotyk'); setAdding(true); }}><Icon name="pin" size={20} weight={2.2} />{t('etaWhere')}</button>}
      <div className="sheet-foot"><Button onPress={() => onSend({ type: 'eta', arriveAt, ...(venue && { venue }) })}>{t('etaSend', { time: f.time(arriveAt) })}</Button></div>
    </>
  );
}

function HereMaker({ onSend }: { onSend: Send }) {
  const t = useT(copy);
  const f = useFormat();
  const visits = usePages('tap.history');
  const [point, setPoint] = useState<LatLng | null>(null);
  const last = visits.data?.items[0];
  const fresh = last && serverNow() - Date.parse(last.at) < TALK.hereAfterTapMin * 60_000 ? last : null;
  return (
    <>
      {fresh ? <><h2 className="t-h">{t('hereTap')}</h2><PlaceRow venue={fresh.venue} note={f.relative(fresh.at, { now: serverNow() })} onPress={() => onSend({ type: 'here', venue: fresh.venue })} /></> : null}
      <h2 className="t-h">{t('herePick')}</h2>
      <Suspense fallback={<Wait blocks={[1.6]} />}><MapPick onPick={setPoint} /></Suspense>
      <p className="t-note">{t('hereNote', { count: TALK.hereKeepHours })}</p>
      <div className="sheet-foot"><Button icon="pin" disabled={!point} onPress={() => point && onSend({ type: 'here', point })}>{t('hereSend')}</Button></div>
    </>
  );
}

/* ─────────────────────────────────────────────────────────────── stickers ── */

function Stickers({ onSend }: { onSend: Send }) {
  const t = useT(copy);
  const f = useFormat();
  const places = useQuery('talks.stickers');
  return (
    <>
      <div className="t-stickers">
        {(Object.keys(STICKER_ART) as (keyof typeof STICKER_ART)[]).map((key) => <button key={key} type="button" data-press="" aria-label={f.pick(STICKERS[key])} onClick={() => { feel('naklejka'); onSend({ type: 'sticker', key }); }}><Sticker sticker={{ key, venue: null }} size={92} /></button>)}
      </div>
      <h2 className="t-h">{t('stickerPlaces')}</h2>
      {places.status === 'loading' ? <Wait blocks={[0.8]} /> : places.data?.length ? (
        <div className="t-stickers">{places.data.map((venue) => <button key={venue.id} type="button" data-press="" aria-label={venue.name} onClick={() => { feel('naklejka'); onSend({ type: 'sticker', venue }); }}><Sticker sticker={{ key: null, venue }} size={92} /></button>)}</div>
      ) : <p className="t-note">{t(places.status === 'error' ? 'stickerSoon' : 'noPlaceStickers')}</p>}
    </>
  );
}
