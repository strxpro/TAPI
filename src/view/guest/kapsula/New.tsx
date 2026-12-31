/** A new capsule in three questions, one on a screen: with whom, when it opens, what it is called. Then it is there and takes things in. */
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { data, useMutation, usePages, useQuery, type ApiError } from '../../api';
import type { DateKey, Id, TalkTheme, VenueRef } from '../../api/contract';
import { CAPSULE, TALK_THEMES, TEXT } from '../../config/business';
import { dateKey, useFormat, useT } from '../../i18n/core';
import { Button, feel, Field, Icon, IconButton, Nazwa, Screen, SearchField, useAct, Wait, ZnakLokalu } from '../../kit';
import { Spring, SPRINGS } from '../../motion';
import { router, sheets } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { bare } from '../ekipa/go';
import { THEME_HUE } from '../rozmowa/look';
import { Odmowa, Twarz, ZnakRozmowy } from '../rozmowa/parts';
import { copy } from './copy';
import { Shell } from './Shell';
import './kapsula.css';

type Who = { of: 'solo' } | { of: 'pair'; id: Id } | { of: 'crew'; id: Id };
const THEMES = Object.keys(TALK_THEMES) as TalkTheme[];
const same = (a: Who, b: Who): boolean => a.of === b.of && (a.of === 'solo' || (b.of !== 'solo' && a.id === b.id));

/** The same day some months from now; the last day of a shorter month. */
function later(from: DateKey, months: number): DateKey {
  const [y, m, d] = from.split('-').map(Number) as [number, number, number];
  const end = new Date(Date.UTC(y, m - 1 + months + 1, 0));
  return new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), Math.min(d, end.getUTCDate()))).toISOString().slice(0, 10);
}

export default function New({ params, entryKey }: ScreenProps<'guest.capsule-new'>) {
  const t = useT(copy);
  const f = useFormat();
  const [step, setStep] = useState<0 | 1 | 2>(params.personId || params.talkId ? 1 : 0);
  const [who, setWho] = useState<Who>(params.personId ? { of: 'pair', id: params.personId } : params.talkId ? { of: 'crew', id: params.talkId } : { of: 'solo' });
  const [typed, setTyped] = useState('');
  const today = dateKey(data.serverNow());
  const tomorrow = new Date(Date.parse(`${today}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const last = later(today, CAPSULE.years * 12);
  const [day, setDay] = useState<DateKey | null>(null);
  const given = useQuery('venues.get', { venueId: params.venueId ?? '' }, { enabled: params.venueId !== undefined }).data;
  const [picked, setPicked] = useState<VenueRef | null>(null);
  const place = picked ?? given ?? null;
  const [there, setThere] = useState(params.venueId !== undefined);
  const [name, setName] = useState<string | null>(null);
  const [theme, setTheme] = useState<TalkTheme>('rose');
  const [part] = useState(() => new Spring(0.5, SPRINGS.gum));
  const hue = step === 0 ? 293 : step === 1 ? 232 : THEME_HUE[theme];
  useLight(entryKey, hue);
  const friends = useQuery('friends.list');
  const crews = (usePages('talks.list').data?.items ?? []).filter(({ kind }) => kind === 'crew');
  const make = useMutation('capsules.create', { reason: 'crew' });
  const [error, setError] = useState<ApiError | null>(null);

  const near = useMemo(() => [1, 6, 12, 36].map((months) => ({ months, date: later(today, months) })), [today]);
  // It becomes a name somebody edits: no unbreakable spaces in it.
  const auto = (who.of === 'pair' ? t('autoPair', { name: friends.data?.find(({ id }) => id === who.id)?.name.split(' ')[0] ?? '' }) : who.of === 'crew' ? crews.find(({ id }) => id === who.id)?.name ?? t('autoSolo') : t('autoSolo')).replace(/\u00a0/g, ' ');
  const go = (next: 0 | 1 | 2) => { feel('przeskok'); part.kick(next > step ? 6 : -6); setStep(next); };
  const back = () => {
    if (step === 0 || (step === 1 && (params.personId || params.talkId))) { feel('cofnij'); return void router.back(); }
    go((step - 1) as 0 | 1);
  };
  const ready = there ? place !== null : day !== null;
  const send = useAct(async () => {
    setError(null);
    const done = await make.run({
      name: (name?.trim() || auto).slice(0, TEXT.capsuleName), theme,
      ...(who.of === 'pair' ? { personId: who.id } : who.of === 'crew' ? { talkId: who.id } : {}),
      ...(place && { venueId: place.id }), ...(there ? { onReturn: true } : day ? { opensOn: day } : {}),
    });
    if (!done.ok) { setError(done.error); return done; }
    feel('klocek');
    router.replace('guest.capsule', { capsuleId: done.value.id });
    return done;
  });
  const word = bare(typed);
  const some = (friends.data ?? []).filter((one) => bare(one.name).includes(word));
  const choice = (one: Who, art: ReactNode, title: string, key: string) => (
    <button key={key} type="button" className="ka-who" role="radio" aria-checked={same(who, one)} data-press="" onClick={() => { feel('wybor'); setWho(one); }}>{art}<b>{title}</b></button>
  );
  const pickPlace = async () => {
    feel('dotyk');
    const chosen = await sheets.ask('moment-place', {});
    if (chosen) { setPicked(chosen.venue); setThere(true); }
  };
  return (
    <div className="ka" {...barwa(hue)}>
      <Screen scroll ground="full" nav={false} footer={step === 0 ? <Button arrow onPress={() => go(1)}>{t('next')}</Button>
        : step === 1 ? <Button arrow disabled={!ready} onPress={() => go(2)}>{ready ? t('next') : t('pickWhen')}</Button> : <Button act={send}>{t('create')}</Button>}>
        <header className="ka-top"><IconButton icon={step === 0 ? 'close' : 'back'} look="ink" label={t(step === 0 ? 'close' : 'back')} onPress={back} /><ol aria-label={t('stepOf', { step: step + 1 })}>{[0, 1, 2].map((i) => <li key={i} data-on={i <= step || undefined} />)}</ol><Shell size={46} part={part} /></header>
        <div key={step} className="ka-step k-rise">
          <Nazwa as="h1" max={54} lines={3}>{t(step === 0 ? 'q1' : step === 1 ? 'q2' : 'q3')}</Nazwa>
          {step === 0 ? (
            <>
              {(friends.data?.length ?? 0) > 9 ? <SearchField label={t('findFriend')} clearLabel={t('clear')} value={typed} onChange={setTyped} autoComplete="off" /> : null}
              {friends.status === 'loading' ? <Wait blocks={[1.6]} /> : (
                <div className="ka-people" role="radiogroup" aria-label={t('q1')}>
                  {word ? null : choice({ of: 'solo' }, <i className="ka-solo"><Icon name="user" size={28} weight={2.2} /></i>, t('solo'), 'solo')}
                  {crews.filter((one) => bare(one.name).includes(word)).map((one) => choice({ of: 'crew', id: one.id }, <ZnakRozmowy talk={one} size={62} />, one.name, one.id))}
                  {some.map((one) => choice({ of: 'pair', id: one.id }, <Twarz who={one} size={62} rim />, one.name.split(' ')[0] ?? one.name, one.id))}
                </div>
              )}
            </>
          ) : step === 1 ? (
            <>
              <div className="ka-when" role="radiogroup" aria-label={t('q2')}>
                {near.map(({ months, date }, i) => (
                  <button key={months} type="button" role="radio" aria-checked={!there && day === date} data-press="" className="k-rise" style={{ '--turn': i } as CSSProperties} onClick={() => { feel('wybor'); setThere(false); setDay(date); }}><b>{t(`in${months as 1 | 6 | 12 | 36}`)}</b><small>{f.date(date)}</small></button>
                ))}
              </div>
              <label className="ka-own" data-on={(!there && day !== null && !near.some(({ date }) => date === day)) || undefined}>
                <Icon name="calendar" size={24} weight={2.2} /><span><b>{t('ownDay')}</b><small>{!there && day ? f.date(day) : t('upTo', { count: CAPSULE.years })}</small></span>
                <input type="date" min={tomorrow} max={last} value={there ? '' : day ?? ''} aria-label={t('ownDay')} onChange={({ target }) => { if (target.value >= tomorrow && target.value <= last) { feel('wybor'); setThere(false); setDay(target.value); } else if (target.value) feel('odmowa'); }} />
              </label>
              <button type="button" className="ka-own" aria-pressed={there && place !== null} data-on={(there && place !== null) || undefined} data-press="" {...(there && place && barwa(place))} onClick={() => void pickPlace()}>
                {place && there ? <ZnakLokalu venue={place} size={42} rim /> : <Icon name="pin" size={24} weight={2.2} />}<span><b>{place && there ? place.name : t('onReturn')}</b><small>{t('onReturnText')}</small></span><Icon name="next" size={18} weight={2.6} />
              </button>
            </>
          ) : (
            <>
              <div className="ka-preview"><Shell size={132} part={part} /></div>
              <Field label={t('name')} value={name ?? auto} maxLength={TEXT.capsuleName} onChange={setName} autoComplete="off" enterKeyHint="done" />
              <div className="re-colours" role="radiogroup" aria-label={t('colour')}>{THEMES.map((one) => <button key={one} type="button" role="radio" aria-checked={theme === one} data-press="" aria-label={f.pick(TALK_THEMES[one])} {...barwa(THEME_HUE[one])} onClick={() => { feel('wybor'); part.kick(5); setTheme(one); }} />)}</div>
              <button type="button" className="ka-own" data-press="" onClick={async () => { feel('dotyk'); const chosen = await sheets.ask('moment-place', {}); if (chosen) setPicked(chosen.venue); }}>
                {place ? <ZnakLokalu venue={place} size={42} rim /> : <Icon name="pin" size={24} weight={2.2} />}<span><b>{place?.name ?? t('about')}</b><small>{place ? t('aboutThis') : t('aboutText')}</small></span><Icon name="next" size={18} weight={2.6} />
              </button>
              <Odmowa error={error} />
            </>
          )}
        </div>
      </Screen>
    </div>
  );
}
