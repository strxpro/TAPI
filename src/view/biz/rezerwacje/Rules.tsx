import { useEffect, useRef, useState } from 'react';
import type { BookingSettings, Id, WeekHours } from '../../api/contract';
import { describeError, useMutation, useProblem, useQuery } from '../../api';
import { BOOKING } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Block, Button, Choice, feel, Line, Pair, say, Screen, Stepper, Text, Wait, Word } from '../../kit';
import { router, useBlock, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { BigToggle } from '../dzis/BigToggle';
import { Trouble, useHere } from '../dzis/venue';
import { WeekBlocks } from '../start/Week';
import { useRoom } from '../wyniki/room';
import { copy } from './copy';
import './rezerwacje.css';

const SLOTS = ['15', '30', '60'] as const;
const { bounds } = BOOKING;

export default function Rules({ entryKey }: ScreenProps<'biz.booking-settings'>) {
  const t = useT(copy);
  const room = useRoom();
  const { id, owner, venue } = useHere();
  const rules = useQuery('biz.bookings.settings', { venueId: id ?? '' }, { enabled: id !== null });
  const card = useQuery('biz.venue.get', { venueId: id ?? '' }, { enabled: id !== null });
  return (
    <Screen scroll left={t('rulesTitle')} onClose={() => router.back()}>
      {rules.status === 'error' ? <Trouble error={rules.error} onAgain={rules.refetch} height={room(690)} />
        : rules.status === 'loading' || !id ? <Wait blocks={[0.6, 1.4, 1, 1]} height={520} />
          : <Form key={id} venueId={id} entryKey={entryKey} saved={rules.data} week={card.data?.week ?? null} owner={owner} base={venue?.plan === 'base'} />}
    </Screen>
  );
}

function Form({ venueId, entryKey, saved, week, owner, base }: { venueId: Id; entryKey: string; saved: BookingSettings; week: WeekHours | null; owner: boolean; base: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const [draft, setDraft] = useState(saved);
  const [told, setTold] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const box = useRef<HTMLDivElement>(null);
  const save = useMutation('biz.bookings.saveSettings', { onError: (error) => say(describeError(error).title, { urgent: true }) });
  const problem = useProblem(save.error);
  const change = (patch: Partial<BookingSettings>) => {
    setTold(false);
    if (save.error) save.reset();
    setDraft((now) => ({ ...now, ...patch }));
  };
  useScroll(entryKey, box);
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
    <Block tone="number" height={236} pad="14px 14px 10px">
      <Line height={176}>
        {owner ? <Step sign="−" label={t('seatsWord', { count: 2 })} disabled={draft.seats <= bounds.seats[0]} onPress={() => change({ seats: Math.max(bounds.seats[0], draft.seats - 1) })} /> : null}
        <Word grow={3} align="middle" valign="middle">{draft.seats}</Word>
        {owner ? <Step sign="+" label={t('seatsWord', { count: 2 })} disabled={draft.seats >= bounds.seats[1]} onPress={() => change({ seats: Math.min(bounds.seats[1], draft.seats + 1) })} /> : null}
      </Line>
      <Text align="middle" style={{ marginTop: 6 }}>{t('seatsWord', { count: draft.seats })}</Text>
    </Block>
  );

  if (!owner) {
    return (
      <>
        <Text kind="note" style={{ padding: '4px 16px 10px' }}>{t('onlyOwner')}</Text>
        {seats}
        <Fact name={t('stay')} value={f.duration(draft.stayMin)} />
        <Fact name={t('maxParty')} value={t('people', { count: draft.maxParty })} />
        <Fact name={t('lead')} value={draft.leadMin ? f.duration(draft.leadMin) : t('leadNone')} />
        <Fact name={t('auto')} value={draft.autoConfirmUpTo ? t('people', { count: draft.autoConfirmUpTo }) : t('autoNone')} />
      </>
    );
  }
  return (
    <>
      {base ? <Block tone="card" height={132} onPress={(press) => router.push('biz.plan', {}, press)}><Word>{t('noPlan')}</Word><Text kind="small">{t('noPlanText')}</Text></Block> : null}
      {base ? null : <BigToggle height={96} label={t('taking')} value={draft.enabled} onChange={(enabled) => change({ enabled })} on={[t('onNow'), t('onElse')]} off={[t('offElse'), t('offNow')]} />}
      {seats}
      <Rule name={t('auto')} error={problem?.fields.autoConfirmUpTo}>
        <Stepper label={t('auto')} value={draft.autoConfirmUpTo} min={0} max={draft.maxParty} onChange={(autoConfirmUpTo) => change({ autoConfirmUpTo })} text={draft.autoConfirmUpTo ? t('people', { count: draft.autoConfirmUpTo }) : t('autoNone')} />
      </Rule>
      <Rule name={t('maxParty')} error={problem?.fields.maxParty}>
        <Stepper label={t('maxParty')} value={draft.maxParty} min={bounds.maxParty[0]} max={Math.min(bounds.maxParty[1], draft.seats)} onChange={(maxParty) => change({ maxParty, autoConfirmUpTo: Math.min(maxParty, draft.autoConfirmUpTo) })} text={t('people', { count: draft.maxParty })} />
      </Rule>
      <Rule name={t('stay')} error={problem?.fields.stayMin}>
        <Stepper label={t('stay')} value={draft.stayMin} min={bounds.stayMin[0]} max={bounds.stayMin[1]} step={15} onChange={(stayMin) => change({ stayMin })} text={f.duration(draft.stayMin)} />
      </Rule>
      <Rule name={t('lead')} error={problem?.fields.leadMin}>
        <Stepper label={t('lead')} value={draft.leadMin} min={bounds.leadMin[0]} max={bounds.leadMin[1]} step={draft.leadMin >= 180 ? 60 : 30} onChange={(leadMin) => change({ leadMin })} text={draft.leadMin ? f.duration(draft.leadMin) : t('leadNone')} />
      </Rule>
      <Text kind="small" style={{ padding: '14px 16px 4px' }}>{t('slot')}</Text>
      <Choice
        label={t('slot')}
        height={92}
        value={SLOTS.find((one) => Number(one) === draft.slotMin) ?? null}
        options={SLOTS.map((id) => ({ id, name: id }))}
        onChange={(id) => change({ slotMin: Number(id) as BookingSettings['slotMin'] })}
      />
      <Text kind="small" style={{ padding: '14px 16px 4px' }}>{t('hours')}</Text>
      <Choice
        label={t('hours')}
        height={84}
        value={draft.hours ? 'own' : 'venue'}
        options={[{ id: 'venue', name: t('asVenue') }, { id: 'own', name: t('own') }]}
        onChange={(id) => change({ hours: id === 'own' ? (week ?? saved.hours) : null })}
      />
      {draft.hours ? <WeekBlocks week={draft.hours} onChange={(hours) => change({ hours })} /> : null}
      {dirty ? (
        <div className="rz-save">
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
        </div>
      ) : null}
    </>
  );
}

function Step({ sign, label, disabled, onPress }: { sign: string; label: string; disabled: boolean; onPress(): void }) {
  return (
    <Block tone="deep" radius={30} pad={0} label={`${sign} ${label}`} disabled={disabled} onPress={() => { feel('przeskok'); onPress(); }}>
      <Word align="middle" valign="middle" maxSize={64}>{sign}</Word>
    </Block>
  );
}
function Rule({ name, error, children }: { name: string; error?: string | undefined; children: React.ReactNode }) {
  return (
    <Block grow={0} radius={34} pad="12px 16px 14px">
      <Text kind="small">{name}</Text>
      {children}
      {error ? <Text kind="note">{error}</Text> : null}
    </Block>
  );
}
const Fact = ({ name, value }: { name: string; value: string }) => <Block grow={0} radius={30} pad="14px 18px"><Pair kind="small"><span>{name}</span><span>{value}</span></Pair></Block>;
