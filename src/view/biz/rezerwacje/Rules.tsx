import { useEffect, useRef, useState, type Ref } from 'react';
import type { BookingSettings, Id, WeekHours } from '../../api/contract';
import { describeError, useMutation, useProblem, useQuery } from '../../api';
import { BOOKING } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Button, feel, say, Segments, SwitchRow, Wait, Word } from '../../kit';
import { router, useBlock, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { HUE, Part, Sun, Way } from '../dzis/Sun';
import { Trouble, useHere } from '../dzis/venue';
import { WeekBlocks } from '../start/Week';
import { copy } from './copy';
import { Dial, Step } from './Dial';
import './rezerwacje.css';

const SLOTS = ['15', '30', '60'] as const;
const { bounds } = BOOKING;

export default function Rules({ entryKey }: ScreenProps<'biz.booking-settings'>) {
  const t = useT(copy);
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const { id, owner, venue } = useHere();
  const rules = useQuery('biz.bookings.settings', { venueId: id ?? '' }, { enabled: id !== null });
  const card = useQuery('biz.venue.get', { venueId: id ?? '' }, { enabled: id !== null });
  if (rules.status === 'ready' && id) return <Form key={id} venueId={id} entryKey={entryKey} saved={rules.data} week={card.data?.week ?? null} owner={owner} base={venue?.plan === 'base'} scrollRef={box} />;
  return <Sun name={t('rulesTitle')} onClose={() => router.back()} scrollRef={box} top={rules.status === 'error' ? <Trouble error={rules.error} onAgain={rules.refetch} /> : <Wait blocks={[0.6, 1.6, 2]} />} />;
}

function Form({ venueId, entryKey, saved, week, owner, base, scrollRef }: { venueId: Id; entryKey: string; saved: BookingSettings; week: WeekHours | null; owner: boolean; base: boolean; scrollRef: Ref<HTMLDivElement> }) {
  const t = useT(copy);
  const f = useFormat();
  const [draft, setDraft] = useState(saved);
  const [told, setTold] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const save = useMutation('biz.bookings.saveSettings', { onError: (error) => say(describeError(error).title, { urgent: true }) });
  const problem = useProblem(save.error);
  const change = (patch: Partial<BookingSettings>) => {
    setTold(false);
    if (save.error) save.reset();
    setDraft((now) => ({ ...now, ...patch }));
  };
  // A change nobody saved is not lost by one careless swipe: the first try says it, the second leaves.
  const ask = useRef<() => boolean>(() => false);
  useEffect(() => {
    ask.current = () => {
      if (told) return false;
      setTold(true);
      feel('opor');
      return true;
    };
  }, [told]);
  const [stable] = useState(() => () => ask.current());
  useBlock(entryKey, dirty && !told, stable);

  const seats = (
    <div className="rz-seats" role="group" aria-label={`${draft.seats} ${t('seatsWord', { count: draft.seats })}`}>
      {owner ? <Step sign="−" label={`− ${t('seatsWord', { count: 2 })}`} disabled={draft.seats <= bounds.seats[0]} onPress={() => change({ seats: Math.max(bounds.seats[0], draft.seats - 1) })} /> : null}
      <div><Word align="middle">{draft.seats}</Word><small>{t('seatsWord', { count: draft.seats })}</small></div>
      {owner ? <Step sign="+" label={`+ ${t('seatsWord', { count: 2 })}`} disabled={draft.seats >= bounds.seats[1]} onPress={() => change({ seats: Math.min(bounds.seats[1], draft.seats + 1) })} /> : null}
    </div>
  );
  const autoText = draft.autoConfirmUpTo ? t('people', { count: draft.autoConfirmUpTo }) : t('autoNone');
  const leadText = draft.leadMin ? f.duration(draft.leadMin) : t('leadNone');

  const frame = { name: t('rulesTitle'), help: 'biz.booking-settings', onClose: () => router.back(), scrollRef } as const;

  if (!owner) {
    return (
      <Sun {...frame} top={seats}>
        <p className="su-text">{t('onlyOwner')}</p>
        <div className="rz-dials">
          <Fact name={t('auto')} value={autoText} />
          <Fact name={t('maxParty')} value={t('people', { count: draft.maxParty })} />
          <Fact name={t('stay')} value={f.duration(draft.stayMin)} />
          <Fact name={t('lead')} value={leadText} />
        </div>
      </Sun>
    );
  }
  const keep = dirty ? (
    <Button
      busy={save.busy}
      onPress={() => void save.run({ venueId, settings: draft }).then((done) => {
        if (!done.ok) return;
        feel('zatrzask');
        say(t('rulesSaved'));
        setDraft(done.value);
      })}
    >
      {told ? t('unsaved') : t('saveRules')}
    </Button>
  ) : undefined;
  return (
    <Sun
      {...frame}
      {...(keep && { footer: keep })}
      top={
        <>
          {seats}
          <div className="su-card">
            {base ? <Way card icon="crown" hue={HUE.stories} sub={t('noPlanText')} onPress={(press) => router.push('biz.plan', {}, press)}>{t('noPlan')}</Way>
              : <SwitchRow value={draft.enabled} onChange={(enabled) => change({ enabled })} sub={draft.enabled ? t('onNow') : t('offNow')}>{t('taking')}</SwitchRow>}
          </div>
        </>
      }
    >
      <div className="rz-dials">
        <Dial name={t('auto')} value={draft.autoConfirmUpTo} min={0} max={draft.maxParty} onChange={(autoConfirmUpTo) => change({ autoConfirmUpTo })} text={autoText} />
        <Dial name={t('maxParty')} value={draft.maxParty} min={bounds.maxParty[0]} max={Math.min(bounds.maxParty[1], draft.seats)} onChange={(maxParty) => change({ maxParty, autoConfirmUpTo: Math.min(maxParty, draft.autoConfirmUpTo) })} text={t('people', { count: draft.maxParty })} />
        <Wrong error={problem?.fields.autoConfirmUpTo ?? problem?.fields.maxParty} />
        <Dial name={t('stay')} value={draft.stayMin} min={bounds.stayMin[0]} max={bounds.stayMin[1]} step={15} onChange={(stayMin) => change({ stayMin })} text={f.duration(draft.stayMin)} />
        <Dial name={t('lead')} value={draft.leadMin} min={bounds.leadMin[0]} max={bounds.leadMin[1]} step={draft.leadMin >= 180 ? 60 : 30} onChange={(leadMin) => change({ leadMin })} text={leadText} />
        <Wrong error={problem?.fields.stayMin ?? problem?.fields.leadMin} />
      </div>
      <Part title={t('slot')}>
        <Segments
          label={t('slot')}
          value={SLOTS.find((one) => Number(one) === draft.slotMin) ?? null}
          options={SLOTS.map((id) => ({ id, name: t('slotText', { count: Number(id) }) }))}
          onChange={(id) => change({ slotMin: Number(id) as BookingSettings['slotMin'] })}
        />
      </Part>
      <Part title={t('hours')}>
        <Segments
          label={t('hours')}
          value={draft.hours ? 'own' : 'venue'}
          options={[{ id: 'venue', name: t('asVenue') }, { id: 'own', name: t('own') }]}
          onChange={(id) => change({ hours: id === 'own' ? (week ?? saved.hours) : null })}
        />
        {draft.hours ? <WeekBlocks week={draft.hours} onChange={(hours) => change({ hours })} /> : null}
      </Part>
    </Sun>
  );
}

const Wrong = ({ error }: { error: string | undefined }) => error ? <p role="alert" className="k-text k-note" style={{ padding: '4px 0 12px' }}>{error}</p> : null;
const Fact = ({ name, value }: { name: string; value: string }) => <div className="rz-fact"><span>{name}</span><b>{value}</b></div>;
