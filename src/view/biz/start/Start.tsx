import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Id, VenueContact, VenueKind } from '../../api/contract';
import { data, describeError, isApiError, requireSession, useAsk, useMutation, useProblem, useQuery, useSession } from '../../api';
import { CITY, TEXT, VENUE_KINDS } from '../../config/business';
import { getPhoto, location } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { Area, Block, Button, Digits, feel, Field, Line, say, Screen, Stack, Text, toneFor, Wait, Word } from '../../kit';
import { CONSENTS, DOC_NAMES, type ConsentId } from '../../legal';
import { CityMap, type CityMapHandle } from '../../map';
import { look } from '../../theme';
import { router, useBlock, worlds } from '../../shell/app';
import { useFullScreen } from '../../shell/bar';
import type { ScreenProps } from '../../shell/routes';
import { Alert, Trouble } from '../dzis/venue';
import { copy } from './copy';
import { emptyDraft, keepDraft, loadDraft, type Draft, type StepName } from './draft';
import { WEEKDAYS, WeekBlocks } from './Week';
import './start.css';

const BACK: Record<StepName, StepName | null> = { find: null, code: 'find', kind: 'find', address: 'kind', pin: 'address', already: 'pin', hours: 'pin', send: 'hours', claim: 'find' };
const WAY: Partial<Record<StepName, number>> = { kind: 1, address: 2, pin: 3, already: 3, hours: 4, send: 5 };
const KINDS = Object.keys(VENUE_KINDS) as VenueKind[];

export default function Start({ entryKey }: ScreenProps<'biz.start'>) {
  const session = useSession();
  const me = session?.me?.id;
  const asked = useRef(false);
  // An account first: the venue belongs to somebody. Whoever closes that sheet goes back to the city.
  useEffect(() => {
    if (!session || me || asked.current) return;
    asked.current = true;
    void requireSession(() => true).then((ok) => {
      asked.current = false;
      if (!ok) void worlds.enter('guest');
    });
  }, [session, me]);
  if (!me) return <Screen><Wait blocks={[1.6, 1, 0.4]} /></Screen>;
  return <Flow key={me} me={me} entryKey={entryKey} />;
}

function Flow({ me, entryKey }: { me: Id; entryKey: string }) {
  const [draft, setDraft] = useState<Draft>(() => loadDraft(me));
  const put = useCallback((patch: Partial<Draft>) => setDraft((now) => ({ ...now, ...patch })), []);
  useFullScreen(entryKey);
  useEffect(() => {
    if (draft.name || draft.step !== 'find') keepDraft(draft);
  }, [draft]);

  const leaving = useRef(false);
  const step = useRef(draft);
  step.current = draft;
  /** One step back inside the questions; from the first one the screen itself goes back. */
  const back = useCallback((): boolean => {
    const { step: at, venueId } = step.current;
    // What the server already has is not asked again from the start.
    const to = venueId && at === 'hours' ? null : venueId && at === 'address' ? null : BACK[at];
    if (leaving.current || !to) return true;
    put({ step: to });
    return false;
  }, [put]);
  useBlock(entryKey, draft.step !== 'find', back);

  /** Out at any moment. The draft stays. */
  const leave = () => {
    leaving.current = true;
    keepDraft(step.current.name ? step.current : null);
    if (router.back()) return;
    void worlds.enter('guest');
  };
  /** The server has it: show where it stands. */
  const done = (venueId: Id) => {
    leaving.current = true;
    keepDraft(null);
    worlds.setVenue(venueId);
    setDraft(emptyDraft(me));
    router.select('biz.today');
  };
  const props: StepProps = { draft, put, back: () => { if (back()) leave(); }, leave, done };
  const way = WAY[draft.step];
  const frame = (body: ReactNode, left: string, scroll = false) => (
    <Screen left={left} onClose={leave} scroll={scroll}>
      {way ? <div className="st-bar" data-tone="block" aria-hidden="true"><i style={{ transform: `scaleX(${way / 5})` }} /></div> : null}
      {body}
    </Screen>
  );
  const t = useT(copy);
  switch (draft.step) {
    case 'find': return frame(<Find {...props} />, t('askName'));
    case 'code': return frame(<JoinTeam {...props} />, t('code'));
    case 'kind': return frame(<Kind {...props} />, t('askKind'));
    case 'address': return frame(<Address {...props} />, t('askAddress'));
    case 'pin': return <Pin {...props} />;
    case 'already': return frame(<Already {...props} />, t('already'));
    case 'hours': return frame(<Hours {...props} />, t('askHours'), true);
    case 'send': return frame(<Send {...props} />, draft.name, true);
    case 'claim': return frame(<Send {...props} claim />, draft.name, true);
  }
}

interface StepProps {
  draft: Draft;
  put(patch: Partial<Draft>): void;
  back(): void;
  leave(): void;
  done(venueId: Id): void;
}

function Find({ draft, put }: StepProps) {
  const t = useT(copy);
  const input = useRef<HTMLInputElement>(null);
  const { name } = draft;
  const [asked, setAsked] = useState(name.trim());
  useEffect(() => {
    const timer = setTimeout(() => setAsked(name.trim()), 220);
    return () => clearTimeout(timer);
  }, [name]);
  const found = useQuery('biz.venues.search', { q: asked }, { enabled: asked.length >= 2, keepPrevious: true });
  const list = asked.length >= 2 ? (found.data ?? []).slice(0, 3) : [];
  const typed = name.trim().length >= 2;
  return (
    <Stack>
      <Block tone="number" grow={list.length ? 1 : 1.7}>
        <label className="st-name" data-empty={name ? undefined : ''}>
          <Word valign="middle" className="st-word">{name || t('namePlace')}</Word>
          <input ref={input} data-autofocus autoFocus value={name} maxLength={TEXT.venueName} aria-label={t('namePlace')} autoCapitalize="words" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" onChange={(event) => put({ name: event.target.value })} onKeyDown={(event) => event.key === 'Enter' && input.current?.blur()} />
          {name ? null : <i className="st-caret" aria-hidden="true" />}
        </label>
      </Block>
      {found.status === 'error' && typed ? <Alert>{describeError(found.error).title}</Alert> : null}
      {list.map((venue) => (
        <Block
          key={venue.id}
          tone={toneFor(venue.id)}
          grow={0.72}
          pad="12px 20px 14px"
          onPress={() => (venue.claimable ? put({ step: 'claim', venueId: venue.id, name: venue.name }) : say(t('ownerHas')))}
        >
          <Word valign="middle">{venue.name}</Word>
          <Text kind="small" lines={1}>{venue.claimable ? venue.address : `${t('taken')}, ${venue.address}`}</Text>
        </Block>
      ))}
      {typed ? <Block tone="active" grow={0.62} onPress={() => { input.current?.blur(); put({ step: 'kind', name: name.trim(), venueId: null }); }}><Word valign="middle" align="middle">{list.length ? t('addThis', { name: name.trim() }) : t('add')}</Word></Block>
        : <Block grow={0.42} onPress={() => put({ step: 'code' })}><Word valign="middle" align="middle">{t('haveCode')}</Word></Block>}
    </Stack>
  );
}

function JoinTeam({ done }: StepProps) {
  const t = useT(copy);
  const [code, setCode] = useState('');
  const look = useAsk('invites.preview');
  const join = useMutation('biz.team.join');
  const error = look.error ?? join.error;
  const problem = useProblem(error, data.serverNow());
  const team = look.data?.kind === 'team' ? look.data : null;
  const type = (next: string) => {
    setCode(next);
    look.reset();
    join.reset();
    if (next.length === 8) void look.run({ kind: 'team', code: next });
  };
  return (
    <Stack>
      <Digits letters length={8} label={t('code')} value={code} onChange={type} autoFocus />
      {team ? (
        <>
          <Block tone={toneFor(team.venue.id)} grow={1.4}><Text>{t('joinTo')}</Text><Word valign="middle">{team.venue.name}</Word></Block>
          <Button
            busy={join.busy}
            onPress={() => void join.run({ code }).then((result) => {
              if (!result.ok) return;
              feel('zgoda');
              done(result.value.id);
            })}
          >
            {t('join')}
          </Button>
        </>
      ) : null}
      {error ? (
        <Block tone="active" grow={1}>
          <Word valign="middle">{isApiError(error, 'expired') ? t('oldCode') : isApiError(error, 'not_found') ? t('wrongCode') : (problem?.title ?? '')}</Word>
          <Text read>{isApiError(error, 'expired') || isApiError(error, 'not_found') ? t('oldCodeText') : problem?.body}</Text>
        </Block>
      ) : null}
    </Stack>
  );
}

function Kind({ draft, put }: StepProps) {
  const f = useFormat();
  const [picked, setPicked] = useState<VenueKind | null>(null);
  const pick = (kind: VenueKind) => {
    if (picked) return;
    setPicked(kind);
    feel('zatrzask');
    setTimeout(() => put({ kind, step: 'address' }), 240);
  };
  return (
    <div className="st-kinds">
      {KINDS.map((kind) => (
        <Block key={kind} tone={(picked ?? draft.kind) === kind ? 'active' : 'block'} radius={30} pad="14px 16px" pressed={(picked ?? draft.kind) === kind} onPress={() => pick(kind)}>
          <Word valign="middle">{f.pick(VENUE_KINDS[kind])}</Word>
        </Block>
      ))}
    </div>
  );
}

function Address({ draft, put }: StepProps) {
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
  return (
    <Stack>
      {venueId ? <Field label={t('namePlace')} tone="card" value={draft.name} maxLength={TEXT.venueName} onChange={(name) => put({ name })} /> : null}
      <Field look="word" tone="card" label={t('street')} value={address} onChange={(value) => { setWarned(false); put({ address: value }); }} maxLength={TEXT.address} autoComplete="street-address" enterKeyHint="next" autoFocus data-autofocus="" onKeyDown={(event) => event.key === 'Enter' && ready && void next()} />
      {warned ? <Alert>{t('noNumber')}</Alert> : null}
      <Button busy={save.busy} disabled={!ready} onPress={() => void next()}>{t('next')}</Button>
      <div style={{ flex: '1 1 0' }} />
    </Stack>
  );
}

const inCity = ({ lat, lng }: { lat: number; lng: number }): boolean => {
  const [south, west, north, east] = CITY.bounds;
  return lat >= south && lat <= north && lng >= west && lng <= east;
};

function Pin({ draft, put, back }: StepProps) {
  const t = useT(copy);
  const locale = useLocale();
  const map = useRef<CityMapHandle>(null);
  const at = useRef(draft.at ?? { ...CITY.center });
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
    if (!inCity(pin)) return;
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
    <Screen style={{ padding: 0 }}>
      <div className="st-map" data-own-drag="">
        <CityMap
          ref={map}
          theme={look()}
          locale={locale}
          start={{ ...at.current, zoom: draft.at ? 18 : 15 }}
          picker={{ onPick: (point) => { at.current = point; setOutside(!inCity(point)); } }}
          style={{ position: 'absolute', inset: 0 }}
        />
      </div>
      <div className="st-pin">
        <Line height={64}>
          <Block tone="card" grow={2.4} radius={30} pad="8px 20px"><Text className="k-mid" lines={2}>{draft.address}</Text></Block>
          <Block tone="card" radius={30} pad="8px 12px" onPress={back}><Text align="middle" className="k-mid">{'←'}</Text></Block>
        </Line>
        <Stack height={188}>
          <Block tone="card" grow={0.62} radius={34} pad="10px 18px" disabled={looking} onPress={() => void here()}><Word align="middle" valign="middle">{t('nearMe')}</Word></Block>
          <Block tone={outside ? 'active' : 'action'} disabled={outside || create.busy || update.busy} onPress={() => void place()}><Word align="middle" valign="middle">{t(outside ? 'outside' : 'askPin')}</Word></Block>
        </Stack>
      </div>
    </Screen>
  );
}

/** The same name stands here already. */
function Already({ draft, put }: StepProps) {
  const t = useT(copy);
  const found = useQuery('biz.venues.search', { q: draft.name });
  const create = useMutation('biz.venues.create', { onError: (error) => say(describeError(error).title, { urgent: true }) });
  if (found.status === 'loading') return <Wait blocks={[2, 1, 0.6]} />;
  if (found.status === 'error') return <Trouble error={found.error} onAgain={found.refetch} />;
  const far = (venue: VenueContact) => Math.hypot(venue.lat - (draft.at?.lat ?? 0), (venue.lng - (draft.at?.lng ?? 0)) * 0.64);
  const venue = [...found.data].sort((a, b) => far(a) - far(b))[0];
  const other = async () => {
    if (!draft.kind || !draft.at) return put({ step: 'pin' });
    const made = await create.run({ name: draft.name, kind: draft.kind, address: draft.address, ...draft.at, notDuplicate: true });
    if (made.ok) put({ venueId: made.value.id, step: 'hours' });
  };
  return (
    <Stack>
      {venue ? (
        <Block tone={toneFor(venue.id)} grow={2}>
          <Word valign="middle" heading={1}>{venue.name}</Word>
          <Text>{venue.address}</Text>
          {venue.claimable ? null : <Text kind="small" read>{t('ownerHas')}</Text>}
        </Block>
      ) : null}
      {venue?.claimable ? <Block tone="active" onPress={() => put({ step: 'claim', venueId: venue.id, name: venue.name })}><Word align="middle" valign="middle">{t('itIsThis')}</Word></Block> : null}
      <Block grow={0.6} disabled={create.busy} onPress={() => void other()}><Word align="middle" valign="middle">{t('another')}</Word></Block>
    </Stack>
  );
}

function Hours({ draft, put }: StepProps) {
  const t = useT(copy);
  const save = useMutation('biz.hours.save', { onError: (error) => say(describeError(error).title, { urgent: true }) });
  const any = WEEKDAYS.some((day) => draft.week[day].length);
  return (
    <>
      <WeekBlocks week={draft.week} onChange={(week) => put({ week })} />
      <Button
        busy={save.busy}
        disabled={!any}
        onPress={() => draft.venueId && void save.run({ venueId: draft.venueId, week: draft.week, exceptions: [] }).then((saved) => saved.ok && put({ step: 'send' }))}
      >
        {t(any ? 'next' : 'noHours')}
      </Button>
    </>
  );
}

/** Who asks, and the two sentences. Nothing is ticked for anybody. */
function Send({ draft, put, done, claim = false }: StepProps & { claim?: boolean }) {
  const t = useT(copy);
  const session = useSession();
  const [ticks, setTicks] = useState<readonly ConsentId[]>([]);
  const [proof, setProof] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const submit = useMutation('biz.venues.submit');
  const ask = useMutation('biz.venues.claim');
  const error = claim ? ask.error : submit.error;
  const busy = submit.busy || ask.busy;
  const problem = useProblem(error, data.serverNow());
  const phone = draft.phone.trim();
  const lacks = phone.replace(/\D/g, '').length < 9 ? 'needPhone' : ticks.length < 2 ? 'needTerms' : null;
  const tick = (id: ConsentId) => {
    feel('zatrzask');
    setTicks((now) => (now.includes(id) ? now.filter((one) => one !== id) : [...now, id]));
  };
  const addProof = async () => {
    const photo = await getPhoto({ from: 'library' }).catch(() => null);
    if (photo?.status !== 'photo') return;
    setAdding(true);
    try {
      setProof((await data.engine.media.upload(photo.file, 'document')).ref);
    } catch (cause) {
      say(describeError(cause).title);
    } finally {
      setAdding(false);
    }
  };
  const send = async () => {
    if (!draft.venueId || !session || lacks) return;
    const form = { venueId: draft.venueId, termsVersion: session.terms.biz, phone, message: draft.message.trim(), ...(proof && { document: proof }) };
    const sent = claim ? await ask.run(form) : await submit.run(form);
    if (!sent.ok) return;
    feel('zgoda');
    done(draft.venueId);
  };
  return (
    <>
      <Block tone="number" height={150} pad="14px 20px"><Word valign="middle" heading={1}>{t(claim ? 'askClaim' : 'askSend')}</Word></Block>
      <Field label={t('phone')} tone="card" type="tel" inputMode="tel" autoComplete="tel" value={draft.phone} onChange={(value) => put({ phone: value })} error={problem?.fields.phone} />
      <Area label={t(claim ? 'message' : 'messageNew')} tone="card" rows={claim ? 3 : 1} value={draft.message} onChange={(message) => put({ message })} max={TEXT.report} error={problem?.fields.message} />
      <Block height={64} radius={30} pad="8px 20px" disabled={adding} onPress={() => (proof ? setProof(null) : void addProof())}>
        <Line height={48} style={{ alignItems: 'center', justifyContent: 'space-between' }}><Text>{t(proof ? 'documentIn' : 'document')}</Text>{proof ? <Text kind="small">{t('remove')}</Text> : null}</Line>
      </Block>
      <Tick id="biz_terms" on={ticks.includes('biz_terms')} onTick={tick} />
      <Tick id="biz_authority" on={ticks.includes('biz_authority')} onTick={tick} />
      {error && !problem?.fields.phone ? <Alert>{`${problem?.title ?? ''}. ${problem?.body ?? ''}`}</Alert> : null}
      <Button busy={busy} disabled={lacks !== null} onPress={() => void send()}>{t(lacks ?? 'askSend')}</Button>
    </>
  );
}

function Tick({ id, on, onTick }: { id: ConsentId; on: boolean; onTick(id: ConsentId): void }) {
  const t = useT(copy);
  const f = useFormat();
  const consent = CONSENTS[id];
  const label = f.pick(consent.label).replace('{doc}', consent.doc ? f.pick(DOC_NAMES[consent.doc]) : '');
  return (
    <Line height={92}>
      <Block role="checkbox" checked={on} tone={on ? 'active' : 'block'} grow={3} radius={30} pad="10px 18px" label={label} onPress={() => onTick(id)}>
        <div className="st-consent k-mid"><span className="st-tick" aria-hidden="true">{on ? '✓' : ''}</span><Text>{label}</Text></div>
      </Block>
      {consent.doc ? <Block radius={30} pad="14px 10px" onPress={(press) => router.push('guest.legal', { doc: 'biz' }, press)}><Text align="middle" className="k-mid">{t('read')}</Text></Block> : null}
    </Line>
  );
}
