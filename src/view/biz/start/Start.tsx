import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { cleanCode, parseLink, type Id, type VenueContact, type VenueKind } from '../../api/contract';
import { data, describeError, isApiError, requireSession, useAsk, useMutation, useProblem, useQuery, useSession } from '../../api';
import { CITY, TEXT, VENUE_KINDS } from '../../config/business';
import { getPhoto, location } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { Area, Block, feel, Field, Line, say, Screen, Stack, Text, toneFor, Wait, Word } from '../../kit';
import { CONSENTS, DOC_NAMES, type ConsentId } from '../../legal';
import { CityMap, type CityMapHandle } from '../../map';
import { look } from '../../theme';
import { router, sheets, useBlock, worlds } from '../../shell/app';
import { useFullScreen } from '../../shell/bar';
import type { ScreenProps } from '../../shell/routes';
import { Alert, Trouble } from '../dzis/venue';
import { copy } from './copy';
import { emptyDraft, keepDraft, loadDraft, type Draft, type StepName } from './draft';
import { BigType } from './BigType';
import { WEEKDAYS, WeekBlocks } from './Week';
import './start.css';

const BACK: Record<StepName, StepName | null> = { find: null, code: 'find', kind: 'find', address: 'kind', pin: 'address', already: 'pin', hours: 'pin', contact: 'hours', terms: 'contact' };
const WAY: Partial<Record<StepName, number>> = { kind: 1, address: 2, pin: 3, already: 3, hours: 4, contact: 5, terms: 6 };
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
  /** One step back inside the questions: true when there was one. From the first one the screen itself goes back. */
  const back = useCallback((): boolean => {
    const { step: at, venueId, claim } = step.current;
    // What the server already has is not asked again from the start.
    const to = venueId && at === 'hours' ? null : venueId && at === 'address' ? null : claim && at === 'contact' ? 'find' : BACK[at];
    if (leaving.current || !to) return false;
    put({ step: to });
    return true;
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
  const props: StepProps = { draft, put, back: () => { if (!back()) leave(); }, leave, done };
  const way = draft.claim ? undefined : WAY[draft.step];
  const frame = (body: ReactNode, left: string) => (
    <Screen left={left} onClose={leave}>
      {way ? <div className="st-bar" data-tone="block" aria-hidden="true"><i style={{ transform: `scaleX(${way / 6})` }} /></div> : null}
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
    case 'hours': return frame(<Hours {...props} />, t('askHours'));
    case 'contact': return frame(<Contact {...props} />, draft.claim ? draft.name : t('askContact'));
    case 'terms': return frame(<Terms {...props} />, draft.name);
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
      <BigType ref={input} label={t('namePlace')} value={name} onChange={(next) => put({ name: next, claim: false })} grow={list.length ? 1 : 1.7} maxLength={TEXT.venueName} autoCapitalize="words" autoComplete="off" enterKeyHint="done" />
      {found.status === 'error' && typed ? <Alert>{describeError(found.error).title}</Alert> : null}
      {list.map((venue) => (
        <Block
          key={venue.id}
          tone={toneFor(venue.id)}
          grow={0.72}
          pad="12px 20px 14px"
          onPress={() => (venue.claimable ? put({ step: 'contact', claim: true, venueId: venue.id, name: venue.name }) : say(t('ownerHas')))}
        >
          <Word valign="middle">{venue.name}</Word>
          <Text kind="small" lines={1}>{venue.claimable ? venue.address : `${t('taken')}, ${venue.address}`}</Text>
        </Block>
      ))}
      {typed ? <Block tone="active" grow={0.62} onPress={() => { input.current?.blur(); put({ step: 'kind', name: name.trim(), venueId: null, claim: false }); }}><Word valign="middle" align="middle">{list.length ? t('addThis', { name: name.trim() }) : t('add')}</Word></Block>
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
  return (
    <Stack>
      <label className="st-code">
        {Array.from({ length: 8 }, (_, i) => (
          <span key={i} data-tone={code[i] ? 'card' : i === code.length ? 'active' : 'block'} data-on={code[i] ? '' : undefined}>{code[i] ? <Word align="middle" valign="middle" tall>{code[i]}</Word> : null}</span>
        ))}
        <input data-autofocus="" autoFocus value={code} aria-label={t('code')} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} onChange={(event) => type(event.target.value)} />
      </label>
      {team ? (
        <>
          <Block tone={toneFor(team.venue.id)} grow={1.4}><Text>{t('joinTo')}</Text><Word valign="middle">{team.venue.name}</Word></Block>
          <Block
            tone="action"
            grow={0.6}
            disabled={join.busy}
            onPress={() => void join.run({ code }).then((result) => {
              if (!result.ok) return;
              feel('zgoda');
              done(result.value.id);
            })}
          >
            <Word align="middle" valign="middle">{t('join')}</Word>
          </Block>
        </>
      ) : null}
      {error ? (
        <Block tone="active" grow={1}>
          <Word valign="middle">{isApiError(error, 'expired') ? t('oldCode') : isApiError(error, 'not_found') ? t('wrongCode') : (problem?.title ?? '')}</Word>
          <Text read>{isApiError(error, 'expired') || isApiError(error, 'not_found') ? t('oldCodeText') : problem?.body}</Text>
        </Block>
      ) : null}
      {team || error ? null : <div style={{ flexGrow: 0.7 }} />}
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
      <BigType label={t('street')} value={address} onChange={(value) => { setWarned(false); put({ address: value }); }} onEnter={() => ready && void next()} grow={2} maxLength={TEXT.address} autoComplete="street-address" enterKeyHint="next" />
      {warned ? <Alert>{t('noNumber')}</Alert> : null}
      <Block tone="active" grow={0.7} disabled={!ready || save.busy} onPress={() => void next()}><Word align="middle" valign="middle">{t('next')}</Word></Block>
    </Stack>
  );
}

/** What the two blocks take from the map: the pin stands in the middle of what is left, the credits above them. */
const ROOM = { top: 76, bottom: 234 };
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
          padding={ROOM}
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
      {venue?.claimable ? <Block tone="active" onPress={() => put({ step: 'contact', claim: true, venueId: venue.id, name: venue.name })}><Word align="middle" valign="middle">{t('itIsThis')}</Word></Block> : null}
      <Block grow={0.6} disabled={create.busy} onPress={() => void other()}><Word align="middle" valign="middle">{t('another')}</Word></Block>
    </Stack>
  );
}

function Hours({ draft, put }: StepProps) {
  const t = useT(copy);
  const save = useMutation('biz.hours.save', { onError: (error) => say(describeError(error).title, { urgent: true }) });
  const any = WEEKDAYS.some((day) => draft.week[day].length);
  const next = async () => {
    if (!draft.venueId) return put({ step: 'pin' });
    const saved = await save.run({ venueId: draft.venueId, week: draft.week, exceptions: [] });
    if (saved.ok) put({ step: 'contact' });
  };
  return (
    <Stack>
      <WeekBlocks fill week={draft.week} onChange={(week) => put({ week })} />
      <Block tone="active" grow={0.9} disabled={!any || save.busy} onPress={() => void next()}><Word align="middle" valign="middle">{t(any ? 'next' : 'noHours')}</Word></Block>
    </Stack>
  );
}

const digits = (phone: string): number => phone.replace(/\D/g, '').length;
/** "600700800" → "600 700 800"; anything else stays as it was typed. */
const grouped = (phone: string): string => (/^\d{4,9}$/.test(phone) ? phone.replace(/(\d{3})(?=\d)/g, '$1 ') : phone);

/** How the person who checks reaches this one. */
function Contact({ draft, put }: StepProps) {
  const t = useT(copy);
  const [more, setMore] = useState(draft.claim || draft.message !== '');
  const [adding, setAdding] = useState(false);
  const { phone, message, claim, proof } = draft;
  const addProof = async () => {
    const photo = await getPhoto({ from: 'library' }).catch(() => null);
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
  const ready = digits(phone) >= 9;
  return (
    <Stack>
      <BigType label={t('phone')} type="tel" inputMode="tel" autoComplete="tel" value={phone} shown={grouped(phone)} onChange={(value) => put({ phone: value.replace(/[^\d+ ]/g, '') })} grow={1.5} maxLength={20} />
      {more ? <Area label={t(claim ? 'message' : 'messageNew')} tone="card" rows={3} value={message} onChange={(value) => put({ message: value })} max={TEXT.report} />
        : <Block tone="card" grow={0.5} onPress={() => setMore(true)}><Word align="middle" valign="middle">{t('messageNew')}</Word></Block>}
      <Block grow={0.5} disabled={adding} onPress={() => (proof ? put({ proof: null }) : void addProof())}><Word align="middle" valign="middle">{proof ? `${t('documentIn')}. ${t('remove')}` : t('document')}</Word></Block>
      <Block tone="active" grow={0.8} disabled={!ready} onPress={() => put({ step: 'terms' })}><Word align="middle" valign="middle">{t(ready ? 'next' : 'needPhone')}</Word></Block>
    </Stack>
  );
}

/** The two sentences. Nothing is ticked for anybody. */
function Terms({ draft, put, done }: StepProps) {
  const t = useT(copy);
  const session = useSession();
  const [ticks, setTicks] = useState<readonly ConsentId[]>([]);
  const submit = useMutation('biz.venues.submit');
  const ask = useMutation('biz.venues.claim');
  const error = draft.claim ? ask.error : submit.error;
  const busy = submit.busy || ask.busy;
  const problem = useProblem(error, data.serverNow());
  const ready = ticks.length === 2;
  const tick = (id: ConsentId) => {
    feel('zatrzask');
    setTicks((now) => (now.includes(id) ? now.filter((one) => one !== id) : [...now, id]));
  };
  const send = async () => {
    if (!draft.venueId || !session || !ready) return;
    const form = { venueId: draft.venueId, termsVersion: session.terms.biz, phone: draft.phone.trim(), message: draft.message.trim(), ...(draft.proof && { document: draft.proof }) };
    const sent = draft.claim ? await ask.run(form) : await submit.run(form);
    if (sent.ok) {
      feel('zgoda');
      done(draft.venueId);
    } else if (sent.error && isApiError(sent.error, 'invalid') && sent.error.details.fields.phone) {
      say(describeError(sent.error).fields.phone ?? describeError(sent.error).title);
      put({ step: 'contact' });
    }
  };
  return (
    <Stack>
      <Tick id="biz_terms" on={ticks.includes('biz_terms')} onTick={tick} />
      <Tick id="biz_authority" on={ticks.includes('biz_authority')} onTick={tick} />
      {error ? <Alert>{`${problem?.title ?? ''}. ${problem?.body ?? ''}`}</Alert> : null}
      <Block tone={ready ? 'action' : 'active'} grow={0.95} disabled={!ready || busy} onPress={() => void send()}><Word align="middle" valign="middle">{t(ready ? 'askSend' : 'needTerms')}</Word></Block>
    </Stack>
  );
}

function Tick({ id, on, onTick }: { id: ConsentId; on: boolean; onTick(id: ConsentId): void }) {
  const t = useT(copy);
  const f = useFormat();
  const consent = CONSENTS[id];
  const label = f.pick(consent.label).replace('{doc}', consent.doc ? f.pick(DOC_NAMES[consent.doc]) : '');
  return (
    <Line grow={1.3}>
      <Block role="checkbox" checked={on} tone={on ? 'yes' : 'card'} grow={3} label={label} onPress={() => onTick(id)}>
        <span className="st-tick" aria-hidden="true">{on ? <b>✓</b> : null}</span>
        <Word valign="bottom" style={{ marginTop: 14 }}>{label}</Word>
      </Block>
      {consent.doc ? <Block pad="14px 12px" onPress={() => sheets.open('legal', { doc: 'biz' })}><Word align="middle" valign="middle">{t('read')}</Word></Block> : null}
    </Line>
  );
}
