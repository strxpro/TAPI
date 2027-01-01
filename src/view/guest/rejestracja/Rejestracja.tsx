/**
 * Everything after „this is really me”: only the questions this person has not answered yet, one on a screen. One black
 * ball, the dot of the logo, goes through all of them: a step rolls up into it, the ball jumps, the next colour spills
 * from under it and the next thing grows out of it. The way there is a number from 0 to 1, so it can be turned back
 * at any moment.
 *
 *   const Rejestracja = lazy(() => import('../rejestracja/Rejestracja'));
 *   <Rejestracja onDone={({ name }) => …} onLeave={…} />      fills its parent, which has a position of its own
 */
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { data, describeError, isApiError, signOut, suggestedName, suggestedSurname, useMutation, useProblem, useQuery, useTown, useTownSearch } from '../../api';
import type { ArgsOf, HeardFrom, Me, Session, Town } from '../../api/contract';
import { cleanHandle, isHandle, LIMITS, oldEnough, TEXT } from '../../config/business';
import { onBack as onPhoneBack } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { Button, feel, IconButton, Nazwa, PIN, pathOf, pinPath, pinPts, boxPts, mixPts, Problem, say, shake, TextButton, Wait, windowPath, zoom } from '../../kit';
import { watchSize } from '../../kit/okno/watch';
import type { DocId } from '../../legal';
import { calm, clamp, lerp, onDraw, onTick, smooth, Spring, SPRINGS } from '../../motion';
import { barwa } from '../../theme';
import { steps as shared } from '../wejscie/start/copy';
import { copy } from './copy';
import { Buzia, Miasto, Skad, Twarz, Words, Zgody } from './Kroki';
import { lacking, type Draft, type StepId } from './braki';
import { forget, keep, started } from './pamiec';
import { Kule, type KuleHandle } from './Kule';
import { Lata } from './Lata';
import { Thing } from './rzeczy';
import { middle, pop, span, type Part, type Spot } from './stage';
import './rejestracja.css';

const Doc = lazy(() => import('../wejscie/Doc').then(({ Doc: found }) => ({ default: found })));

export interface RejestracjaProps {
  /** All answers are saved. With `iris` the screen has already opened into a pin and what lies under it is seen. */
  onDone(how: { name: string }): void;
  /**
   * Out of it before the end: nothing has gone to the account. Too young: signed out. „Dokończę później” (×, there only
   * with this handler): still signed in, and the answers wait on this phone for the next time.
   */
  onLeave?(): void;
  /** The app under it opens through a growing pin. `false` = whoever holds this screen does the ending itself. */
  iris?: boolean;
  /** The last button, when something else than the app waits behind it. */
  go?: string;
}
const HUE: Record<StepId, number> = { name: 92, surname: 22, year: 293, likes: 232, town: 355, heard: 62, face: 203, ticks: 325, hello: 92 };
/** One step into another, seconds. The next one comes while the last one is still leaving: nine of them never drag. */
const WAY_S = 0.42;
/** Free room between the flying ball and the words above it, px. */
const CLEAR = 12;
/** The ball is painted at this width and scaled. */
const BALL = 232;
const CORNERS = [0, 0.25, 0.5, 0.75, 1].map((form) => pathOf(mixPts(boxPts({ x: 0, y: 0, w: BALL, h: BALL }, BALL / 2), pinPts({ x: 0, y: 0, w: BALL, h: BALL * PIN }), form)));

const neat = (text: string): string => text.trim().replace(/\s+/g, ' ');

export default function Rejestracja(props: RejestracjaProps) {
  const session = useQuery('session.get');
  const problem = useProblem(session.error);
  // The first full answer decides about the steps; later ones (a saved answer comes back) change nothing here.
  const now = session.data;
  const [first, setFirst] = useState<Session | null>(() => (now?.me ? now : null));
  useEffect(() => {
    if (!first && now?.me) setFirst(now);
  }, [first, now]);
  if (!first?.me) return <div className="rj" {...barwa(HUE.name)}><div className="rj-paint" /><div className="rj-wait">{session.status === 'error' ? <Problem height={300} onAgain={session.refetch}>{problem?.body}</Problem> : <Wait blocks={[1, 1, 1]} height={260} />}</div></div>;
  return <Way {...props} session={now?.me ? now : first} start={first.me} />;
}

function Way({ session, start, onDone, onLeave, iris = true, go: goSays }: RejestracjaProps & { session: Session; start: Me }) {
  const t = useT(copy);
  const s = useT(shared);
  const f = useFormat();
  const locale = useLocale();
  const { town, source, set: setTown } = useTown();
  // Closed in the middle, it opens again on the question where it stopped, with everything said before.
  const [before] = useState(() => started(start.id));
  const [draft, setDraft] = useState<Draft>(() => before?.draft ?? {
    name: start.name || suggestedName(), surname: start.surname ?? suggestedSurname(), year: start.birthYear ?? null, sure: false, likes: start.interests, heard: start.heardFrom ?? null, photo: null, nick: '', offers: start.offersConsent ?? false,
  });
  const put = useCallback((more: Partial<Draft>) => setDraft((old) => ({ ...old, ...more })), []);
  const [list] = useState(() => before?.list ?? lacking(start, { name: suggestedName(), surname: suggestedSurname() }, source !== 'default'));
  const [pair, setPair] = useState<{ a: StepId; b: StepId | null; at: StepId }>(() => ({ a: before?.at ?? list[0]!, b: null, at: before?.at ?? list[0]! }));
  const at = pair.at;
  useEffect(() => {
    if (at !== 'hello') keep({ id: start.id, at, list, draft });
  }, [start.id, at, list, draft]);
  const index = list.indexOf(at);
  const thisYear = new Date(data.serverNow()).getFullYear();

  const [typedTown, setTypedTown] = useState('');
  const { towns } = useTownSearch(typedTown);
  const [free, setFree] = useState(false);
  const [terms, setTerms] = useState(false);
  const [wrong, setWrong] = useState<{ step: StepId; text: string } | null>(null);
  const [asking, setAsking] = useState(false);
  const [young, setYoung] = useState<'year' | 'birthday' | null>(null);
  const [doc, setDoc] = useState<DocId | null>(null);
  const [saving, setSaving] = useState(false);

  /* ─────────────────────────────────────────────────────── the movement ── */
  const box = useRef<HTMLDivElement>(null);
  const ball = useRef<HTMLDivElement>(null);
  const layers = useRef(new Map<StepId, HTMLElement>());
  const parts = useRef(new Map<StepId, { current: Part | null }>());
  const partOf = (step: StepId) => {
    const known = parts.current.get(step) ?? { current: null };
    parts.current.set(step, known);
    return known;
  };
  const way = useRef({ p: 0, to: 0 as 0 | 1, stop: null as (() => void) | null, from: null as Spot | null, till: null as Spot | null, landed: false, fresh: false, roof: 0 });
  /** At rest the ball follows its place when the keyboard or the letters move it. */
  const [rest] = useState(() => ({ x: new Spring(0, SPRINGS.snap), y: new Spring(0, SPRINGS.snap), s: new Spring(0, SPRINGS.snap), hop: new Spring(0, { k: 330, c: 13 }) }));
  const now = useRef(pair);
  now.current = pair;

  const drawBall = useCallback((x: number, y: number, size: number, form: number, squash = 0, lean = 0) => {
    const el = ball.current;
    if (!el) return;
    if (size < 1) return void (el.style.visibility = 'hidden');
    el.style.visibility = 'visible';
    const k = size / BALL;
    const high = BALL * lerp(1, PIN, form);
    el.style.transform = `translate3d(${(x - BALL / 2).toFixed(2)}px,${(y - high / 2).toFixed(2)}px,0) rotate(${lean.toFixed(1)}deg) scale(${(k * (1 + squash * 0.5)).toFixed(4)},${(k * (1 - squash)).toFixed(4)})`;
    const shape = CORNERS[Math.round(form * 4)]!;
    if (el.style.clipPath !== `path("${shape}")`) el.style.clipPath = `path('${shape}')`;
  }, []);
  const paintStep = (step: StepId, shown: number, leaving: boolean) => {
    parts.current.get(step)?.current?.draw(shown, leaving);
    const ask = layers.current.get(step)?.querySelector<HTMLElement>('.rj-ask');
    if (!ask) return;
    const n = smooth(shown, 0.3, 1);
    ask.style.opacity = shown >= 1 ? '' : n.toFixed(3);
    ask.style.transform = shown >= 1 ? '' : `translateY(${((1 - n) * -26).toFixed(1)}px)`;
  };
  const atRest = useCallback(() => {
    drawBall(rest.x.p, rest.y.p - Math.abs(rest.hop.p), rest.s.p, now.current.at === 'likes' ? 0 : 1, clamp(-rest.hop.v / 4200, -0.1, 0.16));
  }, [drawBall, rest]);
  const placeBall = useCallback((quick: boolean) => {
    const spot = parts.current.get(now.current.at)?.current?.spot();
    if (!spot || way.current.stop) return;
    for (const [spring, goal] of [[rest.x, spot.x], [rest.y, spot.y], [rest.s, spot.stay ? spot.s : 0]] as const) quick ? spring.set(goal) : spring.to(goal);
  }, [rest]);

  /** Reads where the ball starts and where it lands, with both steps standing as they will stand. */
  const measure = useCallback(() => {
    const own = way.current;
    const { a, b } = now.current;
    if (!b) return;
    own.roof = 0;
    for (const step of [a, b]) {
      const layer = layers.current.get(step);
      layer?.style.removeProperty('clip-path');
      paintStep(step, 1, step === a);
      const { y, h } = middle(layer?.querySelector('.rj-ask > div'));
      own.roof = Math.max(own.roof, y + h / 2);
    }
    own.from = parts.current.get(a)?.current?.spot() ?? null;
    own.till = parts.current.get(b)?.current?.spot() ?? null;
  }, []);
  const frame = useCallback(() => {
    const { a, b } = now.current;
    const own = way.current;
    const { p, from, till } = own;
    if (!b || !from || !till) return;
    paintStep(a, 1 - smooth(p, 0, 0.5), true);
    paintStep(b, span(p, 0.3, 1), false);
    const room = box.current;
    const layer = layers.current.get(b);
    if (!room || !layer) return;
    const [w, h] = [room.clientWidth, room.clientHeight];
    // The next colour spills out from under the ball where it lands.
    // Never `visibility`: a hidden field cannot take the cursor, and the keyboard would go down between two names.
    const spill = smooth(p, 0.2, 0.74);
    const reach = Math.hypot(Math.max(till.x, w - till.x), Math.max(till.y, h - till.y)) + 4;
    layer.style.clipPath = spill >= 1 ? '' : `circle(${(spill * reach).toFixed(1)}px at ${till.x.toFixed(1)}px ${till.y.toFixed(1)}px)`;
    const fly = smooth(p, 0.06, 0.56);
    const far = Math.hypot(till.x - from.x, till.y - from.y);
    const flight = 46 + Math.sin(span(p, 0.06, 0.6) * Math.PI) * 26;
    // It jumps, but never over the question that is being read: the words are its ceiling.
    const high = lerp(from.y, till.y, fly);
    const up = Math.min(Math.sin(fly * Math.PI) * clamp(far * 0.42, 46, 120), Math.max(0, high - own.roof - flight / 2 - CLEAR));
    const grown = from.stay ? lerp(from.s, flight, smooth(p, 0.02, 0.28)) : flight * pop(span(p, 0.08, 0.32));
    const landing = till.stay ? lerp(flight, till.s, pop(span(p, 0.5, 0.92))) : flight * (1 - smooth(p, 0.5, 0.72));
    const form = p < 0.4 ? from.form * (1 - smooth(p, 0.04, 0.26)) : till.form * smooth(p, 0.5, 0.74);
    const flat = Math.sin(span(p, 0.47, 0.68) * Math.PI) * 0.3 - Math.sin(span(p, 0.18, 0.45) * Math.PI) * 0.16;
    drawBall(lerp(from.x, till.x, fly), high - up, p < 0.45 ? grown : landing, form, flat);
  }, [drawBall]);

  /** Runs to one of the ends. Asked again on the way, it turns around where it is. */
  const run = useCallback((first: 0 | 1) => {
    const own = way.current;
    own.to = first;
    const end = () => {
      // Not `first`: it may have been turned around since.
      const goal = own.to;
      own.stop?.();
      own.stop = null;
      own.p = goal;
      frame();
      const { a, b } = now.current;
      const stays = goal === 1 && b ? b : a;
      const layer = layers.current.get(stays);
      if (layer) layer.style.clipPath = '';
      paintStep(stays, 1, false);
      // The ball at rest takes over from the flying one on the same spot, before anything else is painted.
      const spot = goal === 1 ? own.till : own.from;
      if (spot) {
        rest.x.set(spot.x);
        rest.y.set(spot.y);
        rest.s.set(spot.stay ? spot.s : 0);
      }
      own.from = own.till = null;
      setPair({ a: stays, b: null, at: stays });
    };
    if (calm()) return end();
    if (own.stop) return;
    own.landed = first === 0;
    own.fresh = true;
    own.stop = onTick((dt) => {
      // A word that has just been fitted moved what stands under it: the end is read again before the ball sets off.
      if (own.fresh) measure();
      own.fresh = false;
      own.p = clamp(own.p + (own.to ? dt : -dt) / WAY_S, 0, 1);
      if (own.to && !own.landed && own.p > 0.5) {
        own.landed = true;
        feel('laduje');
      }
      frame();
      if (own.p === own.to) {
        end();
        return false;
      }
    });
  }, [frame, measure, rest]);
  /** Whatever is still on its way is there at once. */
  const settle = useCallback(() => {
    const own = way.current;
    if (!own.stop) return;
    own.stop();
    own.stop = null;
    const { a, b } = now.current;
    const stays = own.to === 1 && b ? b : a;
    now.current = { a: stays, b: null, at: stays };
    own.from = own.till = null;
    layers.current.get(stays)?.style.removeProperty('clip-path');
    paintStep(stays, 1, false);
  }, []);
  const go = useCallback((to: StepId) => {
    const own = way.current;
    const { a, b, at: here } = now.current;
    if (to === here) return;
    // Back to where it has just come from.
    if (own.stop && (to === a || to === b)) {
      setPair((old) => ({ ...old, at: to }));
      own.to = to === b ? 1 : 0;
      return;
    }
    settle();
    const forward = list.indexOf(to) > list.indexOf(here);
    own.p = forward ? 0 : 1;
    setPair(forward ? { a: here, b: to, at: to } : { a: to, b: here, at: to });
  }, [list, settle]);

  // Both ends stand there: read them, put everything where the movement starts, and let it go before anything is painted.
  const stood = useRef(false);
  useLayoutEffect(() => {
    const { a, b, at: goal } = pair;
    if (!b) {
      paintStep(a, 1, false);
      placeBall(!stood.current);
      stood.current = true;
      return;
    }
    if (way.current.stop) return;
    measure();
    frame();
    run(goal === b ? 1 : 0);
  }, [pair, frame, measure, run, placeBall]);
  useEffect(() => {
    const off = onDraw(() => {
      if (!way.current.stop) atRest();
    });
    const own = way.current;
    return () => {
      off();
      own.stop?.();
      Object.values(rest).forEach((spring) => spring.stop());
    };
  }, [atRest, rest]);
  useEffect(() => {
    const again = () => placeBall(false);
    window.addEventListener('resize', again);
    return () => window.removeEventListener('resize', again);
  }, [placeBall]);
  // A step without a field: the question is read out.
  useEffect(() => {
    const layer = layers.current.get(at);
    if (layer && !layer.contains(document.activeElement)) (layer.querySelector<HTMLElement>('[data-autofocus]') ?? layer.querySelector<HTMLElement>('.rj-ask'))?.focus({ preventScroll: true });
  }, [at]);

  /* ─────────────────────────────────────────────────────────── the answers ── */
  const accept = useMutation('profile.acceptTerms');
  const update = useMutation('profile.update');
  const trouble = useProblem(accept.error ?? update.error);
  const photoRef = useRef<{ file: Blob; ref: ArgsOf<'profile.update'>['avatar'] } | null>(null);
  const refuse = (step: StepId, text: string) => {
    feel('odmowa');
    setWrong({ step, text });
    if (step !== at) go(step);
    return false;
  };
  /** Nothing is saved before the terms are accepted; then all of it at once. */
  const save = async (): Promise<boolean> => {
    const name = neat(draft.name);
    if (!session.me?.termsAccepted) {
      const done = await accept.run({ version: session.terms.guest, ...(!start.name && { name }), ...(draft.year !== null && { birthYear: draft.year }), age16: true, offersConsent: draft.offers, locale });
      if (!done.ok) {
        feel('odmowa');
        if (isApiError(done.error, 'conflict')) setTerms(false);
        return false;
      }
      // Until the app has read it back it would ask for the terms again, over this very screen.
      for (let i = 0; i < 2 && data.lack() === 'terms'; i++) await data.refetch('session.get', {});
    }
    const change: ArgsOf<'profile.update'> = {};
    const surname = neat(draft.surname);
    if (surname && surname !== start.surname) change.surname = surname;
    if (draft.year !== null && draft.year !== start.birthYear && session.me?.termsAccepted) change.birthYear = draft.year;
    if (draft.likes.length && list.includes('likes')) change.interests = draft.likes;
    if (draft.heard) change.heardFrom = draft.heard;
    const nick = cleanHandle(draft.nick);
    if (isHandle(nick) && nick !== start.handle) change.handle = nick;
    if (draft.photo) {
      try {
        if (photoRef.current?.file !== draft.photo.file) photoRef.current = { file: draft.photo.file, ref: (await data.engine.media.upload(draft.photo.file, 'avatar')).ref };
        change.avatar = photoRef.current.ref;
      } catch (failed) {
        // Without a connection the rest would not go either: say so and let it be tried again. Otherwise go on without it.
        if (isApiError(failed, 'offline')) {
          const why = describeError(failed, undefined, data.serverNow());
          return refuse(at, `${why.title}. ${why.body}`);
        }
        say(t('photoLost'), { at: 'top' });
      }
    }
    if (!Object.keys(change).length) return true;
    const done = await update.run(change);
    if (done.ok) {
      // What „Odkrywaj” shows first depends on what one likes.
      if (change.interests) data.refreshAll();
      return true;
    }
    if (isApiError(done.error, 'conflict') && list.includes('face')) return refuse('face', s('nickTaken'));
    feel('odmowa');
    return false;
  };
  const busy = useRef(false);
  const next = async (more: Partial<Draft> = {}) => {
    if (busy.current) return;
    setWrong(null);
    const after = list[list.indexOf(at) + 1];
    if (!after) return;
    if (after !== 'hello') {
      if (Object.keys(more).length) put(more);
      return go(after);
    }
    busy.current = true;
    setSaving(true);
    const saved = await save();
    busy.current = false;
    setSaving(false);
    if (saved) {
      forget();
      feel('zgoda');
      go('hello');
    }
  };
  const back = () => {
    if (saving) return;
    if (doc) return setDoc(null);
    if (young) return setYoung(null);
    if (asking) return setAsking(false);
    // Everything is saved: the phone's „back” means the same as the button.
    if (at === 'hello') return leave();
    const last = list[index - 1];
    if (!last) return quit();
    feel('cofnij');
    setWrong(null);
    go(last);
  };
  const latestBack = useRef(back);
  latestBack.current = back;
  useEffect(() => onPhoneBack(() => latestBack.current()), []);

  const pickTown = (one: Town | null) => {
    if (one) {
      feel('zatrzask');
      void setTown(one);
    } else if (source === 'default') void setTown(town);
    setTypedTown('');
    void next();
  };
  const toYear = () => {
    const { year } = draft;
    if (year === null) {
      feel('odmowa');
      return shake(layers.current.get('year')?.querySelector('.rj-lata-wheel')?.parentElement ?? null);
    }
    const old = oldEnough(year, thisYear, LIMITS.minAge);
    if (old === 'no') {
      feel('cofnij');
      return setYoung('year');
    }
    if (old === 'ask' && !draft.sure) return setAsking(true);
    void next();
  };
  const submit: Record<StepId, () => void> = {
    name() {
      const name = neat(draft.name);
      if (!name || name.length > TEXT.personName) return void refuse('name', t('nameWrong', { max: TEXT.personName }));
      void next({ name });
    },
    surname() {
      const surname = neat(draft.surname);
      if (surname.length > TEXT.personName) return void refuse('surname', t('surnameWrong', { max: TEXT.personName }));
      void next({ surname });
    },
    year: toYear,
    likes: () => void next(),
    town() {
      if (typedTown.trim() && !towns?.[0]) return feel('odmowa');
      pickTown(typedTown.trim() ? towns![0]! : null);
    },
    heard: () => void next(),
    face() {
      if (draft.nick && !free) return feel('odmowa');
      void next();
    },
    ticks: () => (terms ? void next() : feel('odmowa')),
    hello: () => leave(),
  };
  const heardNow = useRef(false);
  const pickHeard = (heard: HeardFrom) => {
    if (heardNow.current) return;
    heardNow.current = true;
    feel('klocek');
    put({ heard });
    // Long enough to see which one it was.
    setTimeout(() => {
      heardNow.current = false;
      if (now.current.at === 'heard') void next();
    }, calm() ? 200 : 260);
  };
  const lookAround = async () => {
    await signOut();
    forget();
    onLeave?.();
  };

  /* ───────────────────────────────────────────────────────────── the end ── */
  const leaving = useRef(false);
  const leave = () => {
    const el = box.current;
    if (!el || leaving.current) return;
    leaving.current = true;
    const how = { name: neat(draft.name) || start.name };
    if (!iris || calm()) return onDone(how);
    feel('rosnie');
    const { x, y, s: size } = parts.current.get('hello')?.current?.spot() ?? { x: el.clientWidth / 2, y: el.clientHeight / 2, s: 120 };
    const [w, h] = [el.clientWidth, el.clientHeight];
    const last = Math.hypot(w, h) * 1.5;
    const hole = new Spring(size * 0.2, { k: 62, c: 15 });
    const off = onDraw(() => {
      const wide = hole.p;
      el.style.clipPath = `path(evenodd, 'M0 0H${w}V${h}H0Z${pinPath(wide, wide * PIN, x - wide / 2, y - (wide * PIN) / 2)}')`;
      if (wide < last * 0.9) return;
      off();
      hole.stop();
      onDone(how);
    });
    hole.to(last);
  };

  /** Not now. The whole screen goes back into the × that was touched, and there is what the person was doing. */
  const quit = () => {
    const el = box.current;
    if (!el || !onLeave || leaving.current || busy.current) return;
    leaving.current = true;
    feel('cofnij');
    const end = () => {
      if (index > 0) say(t('waits'));
      onLeave();
    };
    if (!iris || calm()) return end();
    const { x, y } = middle(el.querySelector('.rj-out'));
    const [w, h] = [el.clientWidth, el.clientHeight];
    const size = 44;
    const left = new Spring(1, SPRINGS.shrink);
    const off = onDraw(() => {
      const p = left.p;
      if (p > 0.012) return void (el.style.clipPath = `path('${windowPath({ x: lerp(x - size / 2, 0, p), y: lerp(y - size / 2, 0, p), w: lerp(size, w, p), h: lerp(size * PIN, h, p) }, smooth(p, 0.4, 0.97), 0)}')`);
      off();
      left.stop();
      el.style.visibility = 'hidden';
      end();
    });
    left.to(0);
  };

  const typing = typedTown.trim().length > 0;
  const nickOk = Boolean(draft.nick) && free;
  const label: Record<StepId, string> = {
    name: t('next'),
    surname: neat(draft.surname) ? t('next') : t('skip'),
    year: t('next'),
    likes: draft.likes.length ? t('likesTake', { count: draft.likes.length }) : t('skip'),
    town: typing && towns?.[0] ? f.pick(towns[0].name) : t('townStay', { town: f.pick(town.name) }),
    heard: draft.heard ? t('next') : t('skip'),
    face: draft.photo || draft.nick ? t('next') : t('skip'),
    ticks: t('enter'),
    hello: goSays ?? t('open'),
  };
  const off = { name: !neat(draft.name), year: draft.year === null, town: typing && !towns?.[0], face: Boolean(draft.nick) && !nickOk, ticks: !terms }[at as 'name'] ?? false;
  const ask: Record<StepId, string> = {
    name: t('nameAsk'), surname: t('surnameAsk'), year: asking ? t('ageAsk', { age: LIMITS.minAge }) : t('yearAsk'), likes: t('likesAsk'), town: t('townAsk'), heard: t('heardAsk'), face: t('faceAsk'), ticks: t('ticksAsk'),
    hello: t('hello', { name: neat(draft.name) || start.name }),
  };
  const errorOf = (step: StepId) => (wrong?.step === step ? wrong.text : undefined);
  const body = (step: StepId): ReactNode => {
    const part = partOf(step);
    const here = step === at && !pair.b;
    switch (step) {
      case 'name':
        return <Words part={part} label={t('name')} sample={t('nameSample')} value={draft.name} onChange={(name) => { put({ name }); setWrong(null); }} focus={here || step === at ? 'now' : undefined} room="clamp(92px, calc((100vh - var(--kb, 0px)) * 0.3), 214px)" most={190} maxLength={TEXT.personName}
          autoComplete="given-name" autoCapitalize="words" autoCorrect="off" enterKeyHint="next" error={errorOf('name')} />;
      case 'surname':
        return <Words part={part} first={neat(draft.name) || start.name} label={t('surname')} sample={t('surnameSample')} value={draft.surname} onChange={(surname) => { put({ surname }); setWrong(null); }} focus={step === at ? 'now' : undefined} room="clamp(66px, calc((100vh - var(--kb, 0px)) * 0.26 - 24px), 180px)" most={170} maxLength={TEXT.personName + 1}
          autoComplete="family-name" autoCapitalize="words" autoCorrect="off" enterKeyHint="next" hint={t('surnameHint')} error={errorOf('surname')} />;
      case 'year':
        return <Lata part={part} value={draft.year} start={2000} from={thisYear - 100} to={thisYear} onChange={(year) => { put({ year, sure: false }); setAsking(false); }} onEnter={toYear} onMoved={() => placeBall(true)} />;
      case 'likes':
        return <Likes part={part} label={t('likesAsk')} value={draft.likes} onChange={(likes) => put({ likes })} />;
      case 'town':
        return <Miasto part={part} typed={typedTown} onType={setTypedTown} onPick={pickTown} onHop={() => rest.hop.kick(520)} onMoved={() => placeBall(false)} />;
      case 'heard':
        return <Skad part={part} value={draft.heard} onPick={pickHeard} />;
      case 'face':
        return <Twarz part={part} me={start} name={neat(draft.name) || start.name} nick={draft.nick} onNick={(nick) => { put({ nick }); setWrong(null); }} onPhoto={(photo) => { put({ photo }); rest.hop.kick(700); }} onFree={setFree} error={errorOf('face')} onMoved={() => placeBall(false)} />;
      case 'ticks':
        return <Zgody part={part} terms={terms} onTerms={setTerms} offers={draft.offers} onOffers={(offers) => put({ offers })} onDoc={setDoc} />;
      case 'hello':
        return <Hello part={part} />;
    }
  };
  const shown = pair.b ? [pair.a, pair.b] : [pair.a];
  const faced = at === 'face' || at === 'ticks' || at === 'hello';
  const note = trouble && !wrong ? `${trouble.title}. ${trouble.body}` : wrong && wrong.step === at && at === 'ticks' ? wrong.text : null;
  return (
    <div ref={box} className="rj" role="dialog" aria-modal="true" aria-label={t('all')} {...barwa(HUE[at])}>
      {shown.map((step) => (
        <section key={step} ref={(el) => { if (el) layers.current.set(step, el); else layers.current.delete(step); }} className="rj-step" data-step={step} {...barwa(HUE[step])} inert={step !== at || doc !== null || young !== null}>
          <div className="rj-paint" />
          <div className="rj-head-room" />
          <div tabIndex={-1} className="rj-ask"><div><Nazwa as="h1" lines={step === 'hello' ? 3 : 2} max={(step === 'hello' ? 92 : 54) / zoom()}>{ask[step]}</Nazwa></div>{step === 'town' ? <i className="rj-pin-place" /> : null}</div>
          <form className="rj-body" noValidate onSubmit={(event) => { event.preventDefault(); submit[step](); }}>
            {body(step)}
            <button type="submit" hidden tabIndex={-1} aria-hidden="true" />
          </form>
          <div className="rj-foot-room" />
        </section>
      ))}
      <div ref={ball} className="rj-ball" data-step={at} data-faced={faced || undefined} aria-hidden="true">
        <i />
        <span>{faced ? <Buzia me={start} name={neat(draft.name)} url={draft.photo?.url ?? null} /> : null}</span>
      </div>
      <header className="rj-head" inert={young !== null}>
        {index > 0 && at !== 'hello' ? <IconButton icon="back" label={t('back')} look="soft" onPress={back} /> : <span />}
        {list.length > 1 ? <p className="rj-rail" aria-label={t('step', { at: index + 1, of: list.length })} role="img">{list.map((step, i) => <i key={step} data-is={i < index ? 'done' : i === index ? 'now' : undefined} />)}</p> : <span />}
        {onLeave && at !== 'hello' ? <IconButton className="rj-out" icon="close" label={t('finishLater')} look="soft" disabled={saving} onPress={quit} /> : <span />}
      </header>
      <footer className="rj-foot" inert={young !== null}>
        {note ? <p className="we-note" role="alert">{note}</p> : null}
        {asking && at === 'year' ? (
          <div className="rj-two">
            <Button look="soft" onPress={() => { feel('cofnij'); setAsking(false); setYoung('birthday'); }}>{t('ageNo')}</Button>
            <Button onPress={() => { put({ sure: true }); setAsking(false); void next(); }}>{t('ageYes')}</Button>
          </div>
        ) : <Button arrow={!saving && at !== 'ticks'} busy={saving} disabled={off} onPress={() => submit[at]()}>{saving ? t('saveWait') : note && trouble ? t('saveAgain') : label[at]}</Button>}
      </footer>
      {young ? (
        <div className="rj-young" {...barwa(355)}>
          <div className="rj-paint" />
          <Cake />
          <Nazwa as="h1" lines={3} max={(innerHeight < 720 ? 58 : 84) / zoom()}>{t('youngTitle')}</Nazwa>
          <p>{young === 'year' ? t('youngText', { age: LIMITS.minAge, year: (draft.year ?? thisYear) + LIMITS.minAge }) : t('youngSoon', { age: LIMITS.minAge })}</p>
          <Button onPress={() => void lookAround()}>{t('youngLook')}</Button>
          <TextButton onPress={() => setYoung(null)}>{t('youngFix')}</TextButton>
        </div>
      ) : null}
      {doc ? <div className="rj-doc"><Suspense fallback={<Wait rows={6} />}><Doc id={doc} onBack={() => setDoc(null)} /></Suspense></div> : null}
    </div>
  );
}

/** The ball of balls as a step. */
/** The cake is as big as the words under it leave it, and never lies under them. */
function Cake() {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(0);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = ({ w, h }: { w: number; h: number }) => setSize(Math.floor(Math.min(330, w * 0.94, (h - 20) / 0.78)));
    measure({ w: el.clientWidth, h: el.clientHeight });
    return watchSize(el, measure);
  }, []);
  return <div ref={box} className="rj-young-cake">{size > 72 ? <Thing thing={{ cut: ['rzecz-tort', 440, 299] }} size={size} edge /> : null}</div>;
}

function Likes({ part, ...props }: { part: { current: Part | null }; label: string; value: Draft['likes']; onChange(next: Draft['likes']): void }) {
  const box = useRef<HTMLDivElement>(null);
  const kule = useRef<KuleHandle>(null);
  useLayoutEffect(() => {
    part.current = {
      spot() {
        const { x, y } = middle(box.current);
        return { x, y, s: 44, form: 0, stay: false };
      },
      draw: (shown, leaving) => kule.current?.draw(shown, leaving),
    };
    return () => void (part.current = null);
  }, [part]);
  return <div ref={box} className="rj-likes"><Kule ref={kule} {...props} /></div>;
}

function Hello({ part }: { part: { current: Part | null } }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    part.current = {
      spot() {
        const { x, y, w, h } = middle(box.current);
        return { x, y, s: Math.max(96, Math.min(BALL, w * 0.6, h * 0.86)), form: 1, stay: true };
      },
      draw() {},
    };
    return () => void (part.current = null);
  }, [part]);
  return <div ref={box} className="rj-hello" />;
}
