/** „Wydarzenia”: the day that is chosen takes the width, the event that is chosen takes the height. */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '../../api';
import type { EventCard, Town } from '../../api/contract';
import { Button, feel, Pasek, Pietro, Rzecz, type Press } from '../../kit';
import { clamp, shareOut, Strip } from '../../motion';
import { dateKey, useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { router } from '../../shell/app';
import { barwa } from '../../theme';
import type { City } from './data';
import { dyeOf, openEvent } from './known';
import { useToPlan } from './plans';
import { eventPrice, isOn, useSave } from './rows';
import { words } from './words';

const DAYS = 4;
/** More of one day stand in the calendar. */
const A_DAY = 4;
const GAP = 6;
const PIC = 108;

export const EventsFloor = memo(function EventsFloor({ city, hue }: { city: City; hue: number }) {
  const t = useT(words);
  const f = useFormat();
  const { events, now, today, town } = city;
  const days = useMemo(() => {
    const all = new Map<string, EventCard[]>();
    for (const event of events) {
      const day = [dateKey(event.startsAt, event.timezone ?? town.timezone), today].sort()[1]!;
      all.set(day, [...(all.get(day) ?? []), event]);
    }
    return [...all].sort(([a], [b]) => (a < b ? -1 : 1)).slice(0, DAYS);
  }, [events, today, town.timezone]);
  const [chosen, setChosen] = useState<string | null>(null);
  const day = days.find(([key]) => key === chosen) ?? days[0];
  const whole = (press: Press) => router.push('guest.events', {}, press);
  // Nobody there has a way to announce anything yet, so there is nothing to say either.
  if (!day && city.listed) return null;
  if (!day) {
    return (
      <Pietro hue={hue} title={t('events')} full={false} id="events" edge="torn">
        <p className="od-lead">{city.eventsKnown ? t('noEventsText') : t('building')}</p>
      </Pietro>
    );
  }
  const more = day[1].length - A_DAY;
  return (
    <Pietro hue={hue} title={t('events')} full={false} id="events" edge="torn">
      {days.length > 1 ? (
        <Pasek label={t('day')} value={day[0]} onChange={setChosen} even={days.length > 3} options={days.map(([key]) => ({
          id: key, name: capital(f.day(key, { now })), short: key === today ? t('todayShort') : `${capital(new Intl.DateTimeFormat(f.locale, { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${key}T12:00:00Z`)).replace('.', ''))}\u00a0${key.slice(8)}.${key.slice(5, 7)}`, label: capital(f.date(key, 'long')),
        }))} />
      ) : null}
      <Fields key={day[0]} events={day[1].slice(0, A_DAY)} now={now} town={town} />
      <div className="od-do"><Button look="soft" icon="calendar" morph="events" onPress={whole}>{more > 0 ? t('wholeMore', { count: more }) : t('whole')}</Button></div>
    </Pietro>
  );
});
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

function Fields({ events, now, town }: { events: readonly EventCard[]; now: number; town: Town }) {
  const box = useRef<HTMLDivElement>(null);
  const cards = useRef<(HTMLElement | null)[]>([]);
  const [picked, setPicked] = useState(0);
  const [sizes, setSizes] = useState({ least: 86, open: 260 });
  const alone = events.length === 1;
  const height = alone ? sizes.open : Math.max(events.length * (sizes.least + GAP) + 24, sizes.open + (events.length - 1) * (sizes.least + GAP) + GAP);
  const live = useRef({ sizes, height });
  live.current = { sizes, height };

  const strip = useRef<Strip | null>(null);
  const draw = useCallback((y: number[], h: number[]) => {
    const { sizes: { least, open }, height: all } = live.current;
    cards.current.forEach((el, i) => {
      if (!el) return;
      const [top, high] = [y[i] ?? 0, Math.max(0, (h[i] ?? 0) - GAP)];
      el.style.transform = `translateY(${top.toFixed(2)}px)`;
      el.style.clipPath = `inset(0 0 ${Math.max(0, all - high).toFixed(2)}px 0 round 24px)`;
      const part = clamp((high - least) / Math.max(1, open - least), 0, 1);
      const [pic, more] = [el.querySelector<HTMLElement>('.od-ev-pic'), el.querySelector<HTMLElement>('.od-ev-more')];
      if (pic) pic.style.transform = `translateY(${((least - PIC) / 2 * (1 - part) + 10 * part).toFixed(1)}px) rotate(${(-5 + part * 10).toFixed(1)}deg) scale(${(0.68 + 0.32 * part).toFixed(3)})`;
      if (more) more.style.opacity = clamp((part - 0.35) / 0.5, 0, 1).toFixed(3);
    });
  }, []);
  // The room for a field is what its own words need, measured once they are there.
  const measure = useCallback(() => {
    const heads = cards.current.map((el) => el?.querySelector<HTMLElement>('.od-ev-head')?.offsetHeight ?? 0);
    const more = cards.current.map((el) => el?.querySelector<HTMLElement>('.od-ev-more')?.offsetHeight ?? 0);
    const next = { least: Math.max(74, ...heads), open: Math.max(...heads.map((head, i) => head + (more[i] ?? 0))) };
    setSizes((was) => (was.least === next.least && was.open === next.open ? was : next));
  }, []);
  useLayoutEffect(() => {
    measure();
    const watch = new ResizeObserver(measure);
    cards.current.forEach((el) => el?.querySelectorAll('.od-ev-head, .od-ev-more').forEach((part) => watch.observe(part)));
    return () => watch.disconnect();
  }, [measure]);
  const first = useRef(true);
  useLayoutEffect(() => {
    strip.current ??= new Strip(draw);
    strip.current.to(shareOut({ total: height + GAP, wish: events.map(() => 1), least: events.map(() => sizes.least + GAP), at: picked, big: sizes.open + GAP }), first.current);
    first.current = false;
    strip.current.again();
  }, [draw, events, height, picked, sizes]);
  useEffect(() => () => {
    strip.current?.to([], true);
  }, []);

  return (
    <div ref={box} className="od-evs" style={{ height }}>
      {events.map((event, i) => (
        <Field key={event.id} event={event} now={now} town={town} hue={dyeOf(event.id)} height={height} open={picked === i} alone={alone} host={(el) => void (cards.current[i] = el)}
          onPick={() => {
            feel('rosnie');
            setPicked(i);
          }} />
      ))}
    </div>
  );
}

function Field({ event, now, town, hue, height, open, alone, host, onPick }: { event: EventCard; now: number; town: Town; hue: number; height: number; open: boolean; alone: boolean; host(el: HTMLElement | null): void; onPick(): void }) {
  const t = useT(words);
  const f = useFormat();
  const w = glossary[useLocale()];
  // The words of an event come when somebody opens it.
  const about = useQuery('events.get', { eventId: event.id }, { enabled: open });
  const save = useSave('event', event);
  const plan = useToPlan(event, town, { name: t('plan'), done: t('inPlan') });
  const title = f.pick(event.title);
  const on = isOn(event, now);
  const time = on && event.endsAt ? t('goesTill', { time: Date.parse(event.endsAt) - now > 86_400_000 ? f.date(event.endsAt, 'short') : f.time(event.endsAt) }) : f.time(event.startsAt);
  const place = [event.venue?.name ?? event.place.name, eventPrice(f, event, t('free'))?.replaceAll(' ', '\u00a0')].filter(Boolean).join(', ');
  const done = plan.act.state === 'done';
  return (
    <article ref={host} className="od-ev" {...barwa(hue)} style={{ height }} data-open={open || undefined}>
      <button type="button" className="od-ev-head" aria-expanded={alone ? undefined : open} onClick={(press) => (open ? openEvent(event)({ point: { x: press.clientX, y: press.clientY }, rect: press.currentTarget.getBoundingClientRect() }) : onPick())}>
        <b>{time}</b><span>{title}{event.isNew ? <i>{t('fresh')}</i> : null}</span>
      </button>
      <div className="od-ev-pic" aria-hidden="true"><Rzecz picture={event.cover ?? event.venue?.cover ?? null} {...(event.venue && { kind: event.venue.kind })} size={PIC} /></div>
      <div className="od-ev-more" inert={!open}>
        <small>{place}</small>
        <p>{about.data ? f.pick(about.data.about) : about.status === 'error' ? place : ' '}</p>
        <div>
          <Button size="small" {...(done ? { icon: 'check' as const, onPress: plan.open } : { act: plan.act })}>{t(done ? 'inPlan' : 'toPlan')}</Button>
          <Button size="small" look="soft" busy={save.busy} icon="bookmark" label={t(event.saved ? 'rememberedNamed' : 'rememberNamed', { name: title })} onPress={save.toggle}>{t(event.saved ? 'remembered' : 'remember')}</Button>
          <Button size="small" look="soft" onPress={openEvent(event)}>{t('about')}</Button>
        </div>
        {event.saved && event.remindAt ? <small>{t('dayBefore')}</small> : null}
      </div>
      <span className="od-hidden">{w.terms.event}</span>
    </article>
  );
}
