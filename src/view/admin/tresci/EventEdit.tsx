import { useEffect, useRef, useState } from 'react';
import { data, toUtc, toVenueTime, useMutation, useProblem, useQuery, venueToday } from '../../api';
import type { EventDetail, EventKind, Id, L10n, LatLng, Locale, NewPhoto } from '../../api/contract';
import { LIMITS, TEXT } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { Area, Block, Button, Chips, Days, Empty, feel, Field, Line, say, Screen, Stack, Stepper, Text, TextButton, Wait, Word } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Refused, Trouble, useWords } from '../ludzie/shared';
import { copy } from './copy';
import { Cover, DraftNote, groszeOf, Languages, NO_TEXT, PinBlock, priceText, SecondThought, showWrong, useDraft, wrongLanguage } from './form';

interface EventForm {
  title: L10n;
  about: L10n;
  kind: EventKind;
  date: string;
  from: string;
  /** "" = nobody knows when it ends. */
  to: string;
  days: number;
  place: string;
  address: string;
  pin: LatLng | null;
  price: string;
  ticket: string;
  cover: NewPhoto | null;
}

const DAY = 86_400_000;
const addDays = (date: string, days: number): string => new Date(Date.parse(`${date}T12:00:00Z`) + days * DAY).toISOString().slice(0, 10);

function formOf(event: EventDetail | null): EventForm {
  if (!event) {
    return { title: NO_TEXT, about: NO_TEXT, kind: 'music', date: addDays(venueToday(data.serverNow()), 1), from: '18:00', to: '', days: 1, place: '', address: '', pin: null, price: '', ticket: '', cover: null };
  }
  const start = toVenueTime(event.startsAt);
  const end = event.endsAt ? toVenueTime(event.endsAt) : null;
  const nights = end ? Math.round((Date.parse(end.date) - Date.parse(start.date)) / DAY) : 0;
  const { id: _id, ...cover } = event.cover ?? { id: '', ref: '', width: 0, height: 0, color: '', focal: { x: 0, y: 0 } };
  return {
    title: event.title, about: event.about, kind: event.kind, date: start.date, from: start.time, to: end?.time ?? '',
    // Over midnight is still one evening.
    days: end && nights > 0 ? (nights === 1 && end.time <= start.time ? 1 : nights + 1) : 1,
    place: event.place.name, address: event.place.address, pin: { lat: event.place.lat, lng: event.place.lng }, price: priceText(event.priceGrosze), ticket: event.ticketUrl ?? '', cover: event.cover ? cover : null,
  };
}

export default function EventEdit({ params: { eventId }, ...props }: ScreenProps<'admin.event-edit'>) {
  const t = useT(copy);
  const words = useWords();
  const query = useQuery('events.get', { eventId: eventId ?? '' }, { enabled: eventId !== undefined });
  const back = () => router.back();
  if (eventId === undefined) return <Editor event={null} {...props} />;
  if (query.status === 'loading') return <Screen onClose={back}><Wait blocks={[1.6, 0.6, 1, 0.6]} /></Screen>;
  if (query.status === 'error') {
    return <Screen onClose={back}>{query.error.code === 'not_found' ? <Stack><Empty title={t('gone')} next={{ name: words.buttons.back, onPress: back }}>{t('goneText')}</Empty></Stack> : <Trouble error={query.error} onAgain={query.refetch} />}</Screen>;
  }
  const event = query.data;
  const over = Date.parse(event.endsAt ?? event.startsAt) + (event.endsAt ? 0 : 3 * 3_600_000) < data.serverNow();
  if (event.venue || event.cancelled || over) return <Closed event={event} />;
  return <Editor key={event.id} event={event} {...props} />;
}

/** Nothing to edit here: it belongs to a venue, is called off or is over. */
function Closed({ event }: { event: EventDetail }) {
  const t = useT(copy);
  const f = useFormat();
  const { venue } = event;
  return (
    <Screen left={t('events')} onClose={() => router.back()}>
      <Block tone={event.cancelled ? 'no' : 'card'} morph={`event-${event.id}`}>
        <Text>{f.moment(event.startsAt, { now: data.serverNow() })}</Text>
        <Word heading={1} valign="middle" lines={3}>{f.pick(event.title)}</Word>
        <Text>{event.cancelled ? `${t('cancelled')}. ${t('cancelledText')}` : venue ? t('venueEvent', { name: venue.name }) : t('over')}</Text>
      </Block>
      {venue ? <Button onPress={() => router.push('admin.venue', { venueId: venue.id })}>{t('goVenue')}</Button> : null}
    </Screen>
  );
}

function Editor({ event, entryKey }: { event: EventDetail | null; entryKey: string }) {
  const t = useT(copy);
  const f = useFormat();
  const words = useWords();
  const id: Id | undefined = event?.id;
  const { form, set, dirty, found, drop } = useDraft<EventForm>(`admin.draft.event.${id ?? 'new'}`, formOf(event));
  const own = useLocale();
  const [locale, setLocale] = useState<Locale>(event ? own : 'pl');
  const [ahead, setAhead] = useState(60);
  const [wrong, setWrong] = useState<Record<string, string>>({});
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const save = useMutation('admin.events.save');
  const problem = useProblem(save.error);
  const cancel = useMutation('admin.events.cancel', { onSuccess: () => { say(t('cancelledDone')); } });
  const errors: Record<string, string | undefined> = { ...problem?.fields, ...wrong };
  useEffect(() => {
    const other = problem && wrongLanguage(problem.fields, locale);
    if (other) setLocale(other);
    if (problem) showWrong();
    // Once for every answer of the server, not when the person changes the language back.
  }, [save.error]);

  const today = venueToday(data.serverNow());
  const strip = Array.from({ length: Math.min(ahead, LIMITS.eventDaysAhead) }, (_, i) => ({ date: addDays(today, i) }));
  if (!strip.some(({ date }) => date === form.date)) {
    if (form.date < today) strip.unshift({ date: form.date });
    else strip.push({ date: form.date });
  }
  const overnight = Boolean(form.to) && form.days === 1 && form.to <= form.from;

  const change = (next: Partial<EventForm>) => {
    set(next);
    if (Object.keys(wrong).length) setWrong({});
  };
  const send = async () => {
    const price = groszeOf(form.price);
    const missing: Record<string, string> = {};
    if (!form.pin) missing['pin'] = t('pinMissing');
    if (Number.isNaN(price)) missing['priceGrosze'] = words.fields.format;
    if (!form.title.pl.trim()) missing['title.pl'] = words.fields.required;
    if (!form.place.trim()) missing['place.name'] = words.fields.required;
    if (!form.address.trim()) missing['place.address'] = words.fields.required;
    setWrong(missing);
    if (Object.keys(missing).length || !form.pin) {
      if (missing['title.pl']) setLocale('pl');
      feel('odmowa');
      return showWrong();
    }
    const done = await save.run({
      ...(id && { eventId: id }),
      event: {
        title: form.title, about: form.about, kind: form.kind, startsAt: toUtc(form.date, form.from), endsAt: form.to ? toUtc(addDays(form.date, overnight ? 1 : form.days - 1), form.to) : null,
        priceGrosze: price, ticketUrl: form.ticket.trim() || null, cover: form.cover, place: { name: form.place, address: form.address, ...form.pin },
      },
    });
    if (!done.ok) return;
    feel('zgoda');
    drop();
    say(words.done.saved);
    router.back();
  };

  return (
    <Screen scroll scrollRef={box} left={event ? t('events') : t('newEvent')} onClose={() => router.back()} footer={<Button tone="yes" busy={save.busy} disabled={!dirty} onPress={() => void send()}>{t('save')}</Button>}>
      {found && dirty ? <DraftNote onDrop={drop} /> : null}
      <Block tone="number" grow={0} pad="10px 6px 14px" morph={event ? `event-${event.id}` : 'event-new'}>
        <Field look="word" tone="number" label={t('name')} value={form.title[locale]} onChange={(text) => change({ title: { ...form.title, [locale]: text } })} maxLength={TEXT.eventTitle} error={errors[`title.${locale}`]} autoComplete="off" />
      </Block>
      <Languages value={locale} onChange={setLocale} texts={[form.title, form.about]} />
      <Area label={t('about')} value={form.about[locale]} onChange={(text) => change({ about: { ...form.about, [locale]: text } })} max={TEXT.eventAbout} rows={3} error={errors[`about.${locale}`]} />
      <Cover photo={form.cover} onChange={(cover) => change({ cover })} purpose="event" title={form.title.pl} />

      <Block grow={0} pad="18px 14px 16px" tone="card">
        <div style={{ display: 'grid', gap: 12 }}>
          <div className="k-pair k-text k-body" style={{ padding: '0 8px' }}><span>{f.date(form.date, 'weekday')}</span></div>
          <Days label={t('when')} today={today} days={strip} value={form.date} onChange={(date) => change({ date })} />
          {ahead < LIMITS.eventDaysAhead ? <Text kind="small" style={{ padding: '0 8px' }}><TextButton onPress={() => setAhead(ahead + 60)}>{t('moreDays')}</TextButton></Text> : null}
          <Line>
            <Field type="time" label={t('from')} value={form.from} onChange={(from) => from && change({ from })} error={errors['startsAt']} />
            {form.to ? <Field type="time" label={t('to')} value={form.to} onChange={(to) => change({ to })} error={errors['endsAt']} />
              : <Block radius={28} height={72} pad="8px 12px" onPress={() => change({ to: addHours(form.from, 2) })}><Text kind="small" align="middle" className="k-mid">{t('addEnd')}</Text></Block>}
          </Line>
          {form.to ? (
            <div style={{ padding: '0 8px' }}>
              <Stepper label={t('days')} value={form.days} min={1} max={60} onChange={(days) => change({ days })} text={t('daysCount', { count: form.days })} />
              <div className="k-pair k-text k-small" style={{ marginTop: 8 }}><span>{overnight ? t('nextDay') : ''}</span><TextButton onPress={() => change({ to: '', days: 1 })}>{t('noEnd')}</TextButton></div>
            </div>
          ) : null}
        </div>
      </Block>

      <Chips<EventKind> label={t('kind')} value={[form.kind]} onChange={(next) => { const kind = next.at(-1); if (kind) change({ kind }); }} options={(Object.keys(words.eventKinds) as EventKind[]).map((one) => ({ id: one, name: words.eventKinds[one] }))} />

      <Field label={t('place')} value={form.place} onChange={(place) => change({ place })} maxLength={TEXT.venueName} error={errors['place.name']} autoComplete="off" />
      <Field label={t('address')} value={form.address} onChange={(address) => change({ address })} maxLength={TEXT.address} error={errors['place.address']} autoComplete="street-address" />
      <PinBlock at={form.pin} name={form.place} onChange={(pin) => change({ pin })} error={errors['pin'] ?? errors['lat'] ?? errors['lng']} />
      <Field label={t('price')} value={form.price} onChange={(price) => change({ price })} inputMode="decimal" end="zł" hint={t('priceHint')} error={errors['priceGrosze']} />
      <Field label={t('ticket')} value={form.ticket} onChange={(ticket) => change({ ticket })} type="url" inputMode="url" autoCapitalize="off" hint={t('ticketHint')} error={errors['ticketUrl']} />
      <Refused error={save.error} />
      {event ? (
        <>
          <Refused error={cancel.error} />
          <SecondThought name={t('cancelEvent')} effect={t('cancelEffect')} leaving={(count) => t('cancelling', { count })} busy={cancel.busy} onGo={() => { drop(); void cancel.run({ eventId: event.id }); }} />
        </>
      ) : null}
    </Screen>
  );
}

function addHours(time: string, hours: number): string {
  const [h = 0, m = 0] = time.split(':').map(Number);
  return `${String((h + hours) % 24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
