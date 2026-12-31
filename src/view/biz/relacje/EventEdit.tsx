/** An event is a poster: the picture, its name, the day, the hour. */
import { useEffect, useRef, useState } from 'react';
import { data, toUtc, toVenueTime, useMutation, usePages, useProblem, venueToday } from '../../api';
import type { DateKey, EventDetail, EventKind, HHmm, L10n, Locale } from '../../api/contract';
import { EVENT_KINDS, findAlcohol, LIMITS, TEXT } from '../../config/business';
import { storage } from '../../feel/bridge';
import { LOCALES, useFormat, useLocale, useT } from '../../i18n/core';
import { Button, Chips, Days, Empty, feel, Hold, IconButton, Line, Photo, say, Segments, Wait } from '../../kit';
import { calm } from '../../motion';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { HUE, Part, Sun } from '../dzis/Sun';
import { Input, LeaveAsk, noText, PhotoSource, Refused, Trouble, useBiz, useLeave, usePhoto, useWords, type Biz } from '../lokal/common';
import { DragNumber } from '../lokal/DragNumber';
import { linkOf } from '../lokal/links';
import { readMoney, writeMoney } from '../lokal/money';
import { OwnerOnly } from '../wyniki/Trouble';
import { copy } from './copy';
import './relacje.css';

const DAY = 1440;
/** Two months to tap on; later days are rare. */
const DAYS = Math.min(90, LIMITS.eventDaysAhead);
const clock = (at: number): HHmm => `${String(Math.floor((at % DAY) / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`;
const minutes = (time: HHmm): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const later = (date: DateKey, days: number): DateKey => new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

interface Form {
  title: L10n;
  about: L10n;
  kind: EventKind;
  date: DateKey;
  from: number;
  /** Minutes from the midnight that starts `date`, so past midnight is more than 1440. */
  to: number | null;
  entry: 'free' | 'paid' | 'unknown';
  price: string;
  ticketUrl: string;
}

export default function EventEdit(props: ScreenProps<'biz.event-edit'>) {
  const t = useT(copy);
  const w = useWords();
  const biz = useBiz();
  const id = props.params.eventId;
  const list = usePages('biz.events.list', { venueId: biz.venueId, when: 'upcoming' }, { enabled: biz.venueId !== '' && id !== undefined });
  const head = { name: t(id === undefined ? 'newEvent' : 'event'), help: 'biz.event-edit', onClose: () => router.back() } as const;
  const event = id === undefined ? null : list.data?.items.find((one) => one.id === id);
  useEffect(() => {
    if (event === undefined && list.hasMore && !list.loadingMore) void list.loadMore();
  }, [event, list]);
  if (biz.error || list.status === 'error') return <Sun {...head} top={<Trouble error={biz.error ?? list.error} onAgain={() => (biz.again(), void list.refetch())} />} />;
  if (!biz.venue || (event === undefined && (list.status !== 'ready' || list.hasMore))) return <Sun {...head} top={<Wait blocks={[2, 1, 1]} />} />;
  // The server takes events from the owner only: better to say it before the writing than after.
  if (!biz.owner) return <Sun {...head} top={<OwnerOnly />} />;
  if (event === undefined) return <Sun {...head} top={<Empty title={t('eventGone')} next={{ name: w.buttons.back, onPress: () => router.back() }} />} />;
  return <Editor {...props} biz={biz} event={event} />;
}

function Editor({ biz, event, entryKey }: ScreenProps<'biz.event-edit'> & { biz: Biz; event: EventDetail | null }) {
  const t = useT(copy);
  const f = useFormat();
  const w = useWords();
  const locale = useLocale();
  const comma = locale === 'en' ? '.' : ',';
  const { venueId, zone } = biz;
  const now = toVenueTime(data.serverNow(), zone);
  const today = venueToday(data.serverNow(), zone);
  const [start] = useState<Form>(() => {
    const at = event ? toVenueTime(event.startsAt, zone) : null;
    const end = event?.endsAt ? toVenueTime(event.endsAt, zone) : null;
    const date = at?.date ?? later(today, 1);
    return {
      title: event?.title ?? noText(), about: event?.about ?? noText(), kind: event?.kind ?? 'music', date, from: at ? minutes(at.time) : 19 * 60,
      to: event ? (end ? minutes(end.time) + Math.round((Date.parse(end.date) - Date.parse(date)) / 86_400_000) * DAY : null) : 22 * 60,
      entry: !event || event.priceGrosze === 0 ? 'free' : event.priceGrosze === null ? 'unknown' : 'paid', price: writeMoney(event?.priceGrosze || null, comma), ticketUrl: event?.ticketUrl ?? '',
    };
  });
  const draft = `biz.event.${venueId}`;
  const [kept] = useState(() => (event ? null : read(draft, today)));
  const [form, setForm] = useState<Form>(() => ({ ...start, ...kept }));
  const [language, setLanguage] = useState<Locale>('pl');
  const [more, setMore] = useState(false);
  const [wrong, setWrong] = useState<{ title?: string; price?: string; ticketUrl?: string; startsAt?: string }>({});
  const picked = usePhoto('event');
  const save = useMutation('biz.events.save');
  const cancel = useMutation('biz.events.cancel');
  const problem = useProblem(save.error);
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const dirty = JSON.stringify(form) !== JSON.stringify(start) || Boolean(picked.preview);
  const leave = useLeave(entryKey, dirty);
  useEffect(() => {
    if (!event) storage.set(draft, dirty ? JSON.stringify(form) : null);
  }, [event, draft, dirty, form]);
  const put = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((before) => ({ ...before, [key]: value }));
    if (Object.keys(wrong).length) setWrong({});
  };
  const spirit = findAlcohol(`${Object.values(form.title).join(' . ')} . ${Object.values(form.about).join(' . ')}`)[0];
  const gone = form.date === today && form.from <= minutes(now.time) && (!event || form.from !== start.from || form.date !== start.date);

  const send = async () => {
    const price = readMoney(form.price);
    const ticketUrl = linkOf('website', form.ticketUrl);
    const bad = {
      ...(!form.title.pl.trim() && { title: t('title') }), ...(gone && { startsAt: t('past') }),
      ...(form.entry === 'paid' && !price && { price: t('badPrice') }), ...(ticketUrl === undefined && { ticketUrl: t('badLink') }),
    };
    setWrong(bad);
    if (Object.keys(bad).length || spirit) {
      feel('opor');
      leave.stay();
      if (bad.title) setLanguage('pl');
      if (bad.ticketUrl) setMore(true);
      box.current?.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
      return;
    }
    const at = (value: number) => toUtc(later(form.date, Math.floor(value / DAY)), clock(value), zone);
    const done = await save.run({
      venueId, ...(event && { eventId: event.id }),
      event: { title: form.title, about: form.about, kind: form.kind, startsAt: at(form.from), endsAt: form.to === null ? null : at(form.to), priceGrosze: form.entry === 'free' ? 0 : form.entry === 'paid' ? price ?? null : null, ticketUrl: ticketUrl ?? null, ...(picked.photo && { cover: picked.photo }) },
    });
    if (!done.ok) {
      feel('odmowa');
      leave.stay();
      return;
    }
    storage.set(draft, null);
    feel(event ? 'zgoda' : 'oferta');
    leave.go();
    if (!event) say(t('live'));
  };
  const drop = async () => {
    if (!event) return false;
    const done = await cancel.run({ venueId, eventId: event.id });
    if (!done.ok) return false;
    feel('klocek');
    leave.go();
    say(t('cancelledNow'));
    return true;
  };
  const field = (name: string): string | undefined => problem?.fields[name];
  const footer = leave.asking ? <LeaveAsk busy={save.busy} onDrop={() => (storage.set(draft, null), leave.go())} onSave={() => void send()} />
    : !event || dirty ? <Button busy={save.busy || picked.busy} disabled={Boolean(spirit)} onPress={() => void send()}>{event ? t('save') : t('publish')}</Button> : undefined;
  const late = wrong.startsAt ?? field('startsAt');

  return (
    <Sun
      name={t(event ? 'event' : 'newEvent')}
      help="biz.event-edit"
      onClose={() => router.back()}
      scrollRef={box}
      {...(footer && { footer })}
      top={
        <>
          {kept ? <p className="su-note">{t('back')}</p> : null}
          <div className="r-plakat su-raw" {...barwa(HUE.events)} data-photo={picked.preview || event?.cover ? '' : undefined}>
            {picked.preview ? <img src={picked.preview} alt="" data-sending={picked.busy || undefined} /> : event?.cover ? <Photo photo={event.cover} /> : null}
            {picked.preview ? <IconButton look="glass" icon="close" label={t('noPhoto')} onPress={picked.clear} /> : null}
            <div className="r-plakat-words">
              <span>{`${f.date(form.date, 'weekday', { now: data.serverNow() })}, ${f.time(clock(form.from))}`}</span>
              <Input bare label={t('title')} example={t('titleExample')} value={form.title[language]} max={TEXT.eventTitle} onChange={(text) => put('title', { ...form.title, [language]: text })} error={wrong.title ?? field(`title.${language}`) ?? (spirit ? t('alcohol', { word: spirit }) : undefined)} />
            </div>
          </div>
          {picked.preview && !picked.failed ? null : <PhotoSource picked={picked} quiet />}
        </>
      }
    >
      <Part title={t('when')}>
        <Days label={t('when')} today={today} value={form.date} onChange={(date) => put('date', date)} days={Array.from({ length: DAYS }, (_, i) => ({ date: later(today, i) }))} />
        {late ? <p className="b-wrong" role="alert">{late}</p> : null}
        <Line>
          <div className="b-card"><span className="k-eyebrow">{t('from')}</span><DragNumber bare label={t('from')} value={form.from} min={0} max={DAY - 15} step={15} major={4} px={9} text={(at) => f.time(clock(at ?? 0))}
            onChange={(from) => from !== null && setForm((now) => ({ ...now, from, to: now.to === null ? null : from + Math.max(15, Math.min(DAY, now.to - now.from)) }))} /></div>
          <div className="b-card"><span className="k-eyebrow">{t('to')}</span><DragNumber bare label={t('to')} value={form.to} none="end" min={form.from + 15} max={form.from + DAY} step={15} major={4} px={9} text={(at) => (at === null ? t('openEnd') : f.time(clock(at)))} onChange={(to) => put('to', to)} /></div>
        </Line>
        {form.to !== null && form.to >= DAY ? <p className="su-text">{t('midnight', { day: f.weekday(((new Date(`${later(form.date, 1)}T12:00:00Z`).getUTCDay() + 6) % 7 + 1) as 1) })}</p> : null}
      </Part>
      <Part title={t('price')}>
        <Segments label={t('price')} value={form.entry} onChange={(entry) => put('entry', entry)} options={[{ id: 'free', name: t('free') }, { id: 'paid', name: t('paid') }, { id: 'unknown', name: t('unknown') }]} />
        {form.entry === 'paid' ? <Input label={t('ticketPrice')} example="35" inputMode="decimal" value={form.price} onChange={(text) => put('price', text)} error={wrong.price ?? field('priceGrosze')} /> : null}
      </Part>
      <Part title={t('kind')}>
        <Chips label={t('kind')} value={[form.kind]} onChange={(next) => put('kind', next.find((id) => id !== form.kind) ?? form.kind)} options={(Object.keys(EVENT_KINDS) as EventKind[]).map((id) => ({ id, name: f.pick(EVENT_KINDS[id]) }))} />
      </Part>
      {more ? (
        <div className="b-form k-rise">
          <Segments label={t('language')} value={language} onChange={setLanguage} options={LOCALES.map((id) => ({ id, name: id.toUpperCase() }))} />
          <Input label={t('about')} example={t('aboutExample')} rows={4} max={TEXT.eventAbout} value={form.about[language]} onChange={(text) => put('about', { ...form.about, [language]: text })} error={field(`about.${language}`)} />
          <Input label={t('ticketUrl')} example="bilety.pl/koncert" inputMode="url" value={form.ticketUrl} onChange={(text) => put('ticketUrl', text)} error={wrong.ticketUrl ?? field('ticketUrl')} />
        </div>
      ) : null}
      <Button look="soft" onPress={() => setMore(!more)}>{more ? t('less') : t('more')}</Button>
      {save.error && !Object.keys(problem?.fields ?? {}).length ? <Refused error={save.error} /> : null}
      {event ? (
        <div className="b-hug">
          <Hold tone="card" busy={cancel.busy} label={w.ask.cancelEvent.title} onDone={drop}><b className="b-hold">{t('cancelHold')}</b></Hold>
          <p className="su-text">{t('cancelText')}</p>
          {cancel.error ? <Refused error={cancel.error} /> : null}
        </div>
      ) : null}
    </Sun>
  );
}
function read(key: string, today: DateKey): Partial<Form> | null {
  try {
    const text = storage.get(key);
    const found = text ? (JSON.parse(text) as Partial<Form>) : null;
    return found?.date && found.date < today ? { ...found, date: later(today, 1) } : found;
  } catch {
    return null;
  }
}
