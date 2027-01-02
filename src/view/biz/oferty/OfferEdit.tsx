/** A new coupon: the ticket itself is the first field, and it changes while the few questions under it are answered. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { data, isApiError, useMutation, useProblem, useQuery, venueToday } from '../../api';
import type { BizOffer, BizVenue, Locale, OfferAudience, PlanState, Weekday } from '../../api/contract';
import { COUPON, DAILY, findAlcohol, OFFER, TEXT } from '../../config/business';
import { storage } from '../../feel/bridge';
import { LOCALES, useFormat, useLocale, useT } from '../../i18n/core';
import { Button, Chip, Chips, Empty, feel, Hold, Icon, Line, Photo, say, Segments, SwitchRow, TextButton, Wait } from '../../kit';
import { calm } from '../../motion';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { HUE, Part, Sun } from '../dzis/Sun';
import { Input, LeaveAsk, PhotoSource, Picks, Refused, Trouble, useBiz, useLeave, usePhoto, useWords } from '../lokal/common';
import { DragNumber } from '../lokal/DragNumber';
import { Dial } from '../rezerwacje/Dial';
import { OwnerOnly } from '../wyniki/Trouble';
import { copy } from './copy';
import { REWARD_HUE, Sign, useWho } from './parts';
import { canSurprise, check, dateIn, draftKey, formOf, inputOf, type OfferForm, type Wrong } from './state';
import './oferty.css';

const STOCKS: readonly (number | null)[] = [null, 50, 100, 250];
const ENDS: readonly (number | null)[] = [0, 7, 30, null];
const WHO: readonly OfferAudience['type'][] = ['points', 'every_tap', 'first_tap', 'visits', 'crew'];
const WEEK = [1, 2, 3, 4, 5, 6, 7] as const satisfies readonly Weekday[];

export default function OfferEdit(props: ScreenProps<'biz.offer-edit'>) {
  const t = useT(copy);
  const { venueId, venue, owner, error, again } = useBiz();
  const list = useQuery('biz.offers.list', { venueId }, { enabled: venueId !== '' });
  const plan = useQuery('biz.plan.get', { venueId }, { enabled: owner });
  const w = useWords();
  const id = props.params.offerId;
  const head = { name: t(id === undefined ? 'newOffer' : 'offer'), onClose: () => router.back() };
  if (error || list.status === 'error') return <Sun {...head} top={<Trouble error={error ?? list.error} onAgain={() => (again(), void list.refetch())} />} />;
  if (!venue || !list.data) return <Sun {...head} top={<Wait blocks={[1, 1.6, 1]} />} />;
  const offer = id === undefined ? null : list.data.find((one) => one.id === id);
  if (!owner && !offer) return <Sun {...head} top={<OwnerOnly />} />;
  if (offer === undefined) return <Sun {...head} top={<Empty title={t('gone')} next={{ name: w.buttons.back, onPress: () => router.back() }} />} />;
  return <Editor {...props} venue={venue} offer={offer} offers={list.data} plan={plan.data} owner={owner} />;
}

interface EditorProps extends ScreenProps<'biz.offer-edit'> { venue: BizVenue; offer: BizOffer | null; offers: BizOffer[]; plan: PlanState | undefined; owner: boolean }

function Editor({ venue, offer, offers, plan, owner, entryKey }: EditorProps) {
  const t = useT(copy);
  const f = useFormat();
  const w = useWords();
  const locale = useLocale();
  const comma = locale === 'en' ? '.' : ',';
  const today = venueToday(data.serverNow(), venue.timezone);
  const [start] = useState(() => formOf(offer, today, venue.timezone, comma));
  const [kept] = useState(() => (offer || !owner ? null : read(venue.id)));
  const [form, setForm] = useState<OfferForm>(() => ({ ...start, ...kept }));
  const [language, setLanguage] = useState<Locale>('pl');
  const [more, setMore] = useState(false);
  const [wrong, setWrong] = useState<Wrong>({});
  const [noPhoto, setNoPhoto] = useState(false);
  const [own, setOwn] = useState({ stock: false, days: false });
  const who = useWho();
  const picked = usePhoto('offer');
  const save = useMutation('biz.offers.save');
  const pause = useMutation('biz.offers.setPaused');
  const remove = useMutation('biz.offers.remove');
  const problem = useProblem(save.error);
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);

  const dirty = owner && (JSON.stringify(form) !== JSON.stringify(start) || Boolean(picked.preview) || noPhoto);
  const leave = useLeave(entryKey, dirty);
  useEffect(() => {
    if (!offer && owner) storage.set(draftKey(venue.id), dirty ? JSON.stringify(form) : null);
  }, [offer, owner, venue.id, dirty, form]);

  const put = <K extends keyof OfferForm>(key: K, value: OfferForm[K]) => {
    setForm((before) => ({ ...before, [key]: value }));
    if (Object.keys(wrong).length) setWrong({});
  };
  const published = offer !== null && offer.status !== 'draft';
  const spirits = findAlcohol(`${Object.values(form.title).join(' . ')} . ${Object.values(form.terms).join(' . ')}`);
  const max = plan?.limits.activeOffers;
  const full = !published && plan !== undefined && max !== undefined && plan.used.activeOffers >= max;
  const other = full ? offers.find((one) => one.status === 'live') : undefined;

  const send = async (publish: boolean) => {
    const bad = check(form);
    setWrong(bad);
    if (Object.keys(bad).length || (publish && spirits.length)) {
      feel('opor');
      leave.stay();
      if (bad.title) setLanguage('pl');
      box.current?.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
      return false;
    }
    const done = await save.run({
      venueId: venue.id, ...(offer && { offerId: offer.id }), publish,
      offer: { ...inputOf(form, offer, today, venue.timezone), ...(picked.photo ? { photo: picked.photo } : noPhoto ? { photo: null } : {}) },
    });
    if (!done.ok) {
      feel('odmowa');
      leave.stay();
      return false;
    }
    storage.set(draftKey(venue.id), null);
    feel(publish && !published ? 'oferta' : 'zgoda');
    leave.go();
    if (publish && !published) say(venue.status === 'verified' ? t('live') : t('notYet'));
    else if (!publish) say(t('drafted'));
    return true;
  };
  const makeRoom = async () => {
    if (!other) return;
    const done = await pause.run({ venueId: venue.id, offerId: other.id, paused: true });
    if (done.ok) feel('klocek');
  };
  const drop = async () => {
    if (!offer) return false;
    const done = await remove.run({ venueId: venue.id, offerId: offer.id });
    if (done.ok) leave.go();
    return done.ok;
  };
  const field = (name: string): string | undefined => problem?.fields[name];
  const known = Object.keys(problem?.fields ?? {}).some((name) => /^(title|terms|reward|window|stock)/.test(name));

  const end = (value: number | null) => (value === null ? t('noEnd') : value === 0 ? t('today') : t('to', { date: f.date(dateIn(today, value), 'short') }));
  const input = inputOf(form, offer, today, venue.timezone);
  const look = !Object.keys(check(form)).length ? () => sheets.open('biz-offer-look', { venueId: venue.id, offer: input }) : null;
  const foot = <><span>{[who(input.audience ?? { type: 'points' }, form.cost), end(form.days)].join(' · ')}</span>{look ? <Icon name="eye" size={22} weight={2.2} /> : null}</>;
  const ticket = (words: ReactNode) => (
    <div className="of-ticket su-raw" {...barwa(REWARD_HUE[form.type])}>
      <div className="of-ticket-in"><Sign reward={input.reward} />{words}</div>
      {look ? <button type="button" className="of-foot" data-press="" aria-label={t('look')} onPointerDown={() => feel('dotyk')} onClick={look}>{foot}</button> : <p className="of-foot">{foot}</p>}
    </div>
  );

  if (!owner && offer) {
    return (
      <Sun name={t('offer')} help="biz.offer-edit" onClose={() => router.back()} top={ticket(<><b className="of-name">{f.pick(offer.title)}</b>{f.pick(offer.terms) ? <p className="of-who">{f.pick(offer.terms)}</p> : null}</>)}>
        <p className="su-text">{`${w.offer[offer.status]}. ${t('staffOnly')}`}</p>
      </Sun>
    );
  }

  const footer = leave.asking ? <LeaveAsk busy={save.busy} onDrop={() => (storage.set(draftKey(venue.id), null), leave.go())} onSave={() => void send(published)} />
    : published ? (dirty ? <Button busy={save.busy || picked.busy} disabled={spirits.length > 0} onPress={() => void send(true)}>{t('save')}</Button> : undefined)
      : full ? <Button busy={save.busy || picked.busy} onPress={() => void send(false)}>{t('draft')}</Button>
        : <Button busy={save.busy || picked.busy} disabled={spirits.length > 0} label={t('publishLabel', { title: form.title.pl })} onPress={() => void send(true)}>{t('publish')}</Button>;
  const idea = (text: string) => () => {
    feel('klocek');
    setWrong({});
    const percent = Number(/(\d+)\s?%/.exec(text)?.[1] ?? 0);
    setForm((now) => ({ ...now, ...(percent ? { type: 'percent' as const, percent } : now.type === 'percent' ? { type: 'gift' as const } : {}), title: { pl: '', en: '', it: '', [language]: text, ...(language !== 'pl' && { pl: text }) }, terms: findAlcohol(Object.values(now.terms).join(' . ')).length ? { pl: '', en: '', it: '' } : now.terms }));
  };
  const ideas = t('ideas').split('|');
  const place = (list: readonly (number | null)[], value: number | null, mine: boolean) => (mine || !list.includes(value) ? 'own' : String(value));

  return (
    <Sun
      name={t(offer ? 'offer' : 'newOffer')}
      help="biz.offer-edit"
      onClose={() => router.back()}
      scrollRef={box}
      {...(footer && { footer })}
      top={
        <div className="of-edit">
          {kept ? <p className="su-note">{t('draftBack')}</p> : offer ? <p className="su-note">{`${w.offer[offer.status]}. ${offer.stock === null ? t('takenFree', { count: offer.claimed }) : t('takenOf', { taken: f.number(offer.claimed), stock: f.number(offer.stock) })}, ${t('used', { count: offer.used })}.`}</p> : null}
          {ticket(<Input bare label={t('word')} example={t('wordExample')} value={form.title[language]} max={TEXT.offerTitle} onChange={(text) => put('title', { ...form.title, [language]: text })} error={(wrong.title && t(wrong.title)) ?? field(`title.${language}`)} />)}
          {spirits.length ? (
            <div className="b-refused k-rise" role="alert" data-test="alcohol">
              <span className="k-square"><Icon name="warning" size={16} /></span>
              <div><b>{t('alcohol')}</b><p>{t('alcoholText', { word: spirits[0] ?? '' })}</p></div>
            </div>
          ) : null}
          {spirits.length || !form.title[language].trim() ? <div className="b-ideas">{ideas.map((text) => <Chip key={text} onPress={idea(text)}>{text}</Chip>)}</div> : null}
        </div>
      }
    >
      <Part title={t('kind')}>
        <Segments label={t('kind')} value={form.type} onChange={(type) => put('type', type)} options={[{ id: 'gift', name: t('gift') }, { id: 'price', name: t('price') }, { id: 'percent', name: t('percent') }]} />
        {form.type === 'price' ? (
          <div className="b-hug k-rise">
            <Line>
              <Input label={t('now')} example="12,50" inputMode="decimal" value={form.price} onChange={(text) => put('price', text)} error={(wrong.price && t(wrong.price)) ?? field('reward.priceGrosze')} />
              <Input label={t('regular')} example="25" inputMode="decimal" value={form.regular} onChange={(text) => put('regular', text)} error={(wrong.regular && t(wrong.regular)) ?? field('reward.regularGrosze')} />
            </Line>
            <Input label={t('lowest')} example="22" inputMode="decimal" value={form.lowest} onChange={(text) => put('lowest', text)} hint={t('lowNote')} error={(wrong.lowest && t(wrong.lowest)) ?? field('reward.lowest30Grosze')} />
          </div>
        ) : form.type === 'percent' ? (
          <div className="b-card k-rise"><DragNumber label={t('percentWhat')} value={form.percent} min={5} max={OFFER.maxPercent} step={5} major={2} px={26} onChange={(value) => put('percent', value ?? 5)} text={(value) => `−${value ?? 0} %`} /></div>
        ) : null}
      </Part>

      <Part title={t('who')}>
        <div className="of-whom" role="radiogroup" aria-label={t('who')}>
          {WHO.map((type) => {
            const on = form.who === type;
            const name = type === 'points' ? t('forPoints') : who(type === 'visits' ? { type, from: form.visits } : type === 'crew' ? { type, people: form.crew } : { type }, 0);
            return (
              <div key={type} className="of-choice" data-on={on || undefined} {...barwa(HUE.coupons)}>
                <button type="button" role="radio" aria-checked={on} data-press="" onClick={() => on || (feel('zatrzask'), put('who', type))}><i aria-hidden="true">{on ? <Icon name="check" size={16} weight={3} /> : null}</i>{name}</button>
                {on && type === 'points' ? (
                  <div className="of-more k-rise"><div className="b-card">
                    <DragNumber label={t('cost')} value={form.cost} min={OFFER.costStep} max={OFFER.maxCost} step={OFFER.costStep} major={5} px={12} onChange={(value) => put('cost', value ?? OFFER.costStep)} text={(value) => f.points(value ?? 0)} read={(text) => { const value = Number(text.replace(/\s/g, '')); return Number.isFinite(value) ? Math.round(value / OFFER.costStep) * OFFER.costStep : undefined; }} />
                  </div></div>
                ) : on && type === 'visits' ? (
                  <div className="of-more k-rise"><div className="rz-dials"><Dial name={t('fromVisit')} value={form.visits} min={OFFER.visitsFrom[0]} max={OFFER.visitsFrom[1]} onChange={(value) => put('visits', value)} text={t('nth', { count: form.visits })} /></div></div>
                ) : on && type === 'crew' ? (
                  <div className="of-more k-rise"><div className="rz-dials"><Dial name={t('crewSize')} value={form.crew} min={OFFER.crew[0]} max={OFFER.crew[1]} onChange={(value) => put('crew', value)} text={t('persons', { count: form.crew })} /></div></div>
                ) : null}
              </div>
            );
          })}
        </div>
      </Part>

      {canSurprise(form) ? (
        <Part title={t('surprise')}>
          <div className="of-choice" data-on={form.daily !== null || undefined} {...barwa(HUE.coupons)}>
            <SwitchRow value={form.daily !== null} onChange={(on) => put('daily', on ? (offer?.daily ?? DAILY.suggestedPerDay) : null)} sub={t('surpriseText')}>{t('surpriseIn')}</SwitchRow>
            {form.daily !== null ? <div className="of-more k-rise"><div className="rz-dials"><Dial name={t('perDay')} value={form.daily} min={DAILY.perDay[0]} max={DAILY.perDay[1]} onChange={(value) => put('daily', value)} text={t('persons', { count: form.daily })} /></div></div> : null}
          </div>
          {offer?.dailyOut && (offer.daily || offer.dailyOut.given) ? <p className="su-text">{t('surpriseOut', { today: f.number(offer.dailyOut.today), given: f.number(offer.dailyOut.given), used: f.number(offer.dailyOut.used) })}</p> : null}
        </Part>
      ) : null}

      <Part title={t('keep')}>
        <Picks label={t('keep')} value={form.keep} onChange={(keep) => put('keep', keep)} options={[{ id: 'short', name: t('keepShort', { count: COUPON.minutes }) }, { id: 'today', name: t('keepToday') }, { id: 'week', name: t('keepWeek', { count: COUPON.weekDays }) }]} />
      </Part>

      <Part title={t('stock')}>
        <Picks label={t('stock')} value={place(STOCKS, form.stock, own.stock)} options={[...STOCKS.map((n) => ({ id: String(n), name: n === null ? t('noStock') : f.number(n), disabled: n !== null && n < (offer?.claimed ?? 0) })), { id: 'own', name: t('own') }]}
          onChange={(id) => (setOwn({ ...own, stock: id === 'own' }), id === 'own' ? put('stock', form.stock ?? Math.max(20, offer?.claimed ?? 0)) : put('stock', id === 'null' ? null : Number(id)))} />
        {place(STOCKS, form.stock, own.stock) === 'own' ? (
          <div className="b-card k-rise"><DragNumber label={t('stock')} value={form.stock} none="end" min={Math.max(1, offer?.claimed ?? 1)} max={OFFER.maxStock} step={1} major={10} px={9} onChange={(value) => put('stock', value)} text={(value) => (value === null ? t('noStock') : f.number(value))} read={(text) => (text.trim() === '' ? null : /^\d+$/.test(text.trim()) ? Number(text) : undefined)} /></div>
        ) : null}
      </Part>

      <Part title={t('until')} aside={form.days ? end(form.days) : undefined}>
        <Picks label={t('until')} value={place(ENDS, form.days, own.days)} options={[...ENDS.map((n) => ({ id: String(n), name: n === null ? t('noEnd') : n === 0 ? t('today') : t('inDays', { count: n }) })), { id: 'own', name: t('own') }]}
          onChange={(id) => (setOwn({ ...own, days: id === 'own' }), id === 'own' ? put('days', form.days ?? 14) : put('days', id === 'null' ? null : Number(id)))} />
        {place(ENDS, form.days, own.days) === 'own' ? (
          <div className="b-card k-rise"><DragNumber label={t('until')} value={form.days} none="end" min={0} max={180} step={1} major={7} px={12} onChange={(value) => put('days', value)} text={end} /></div>
        ) : null}
      </Part>

      {more ? (
        <div className="of-form k-rise">
          <Part title={t('terms')}>
            <Segments label={t('language')} value={language} onChange={setLanguage} options={LOCALES.map((id) => ({ id, name: id.toUpperCase() }))} />
            <Input bare label={t('terms')} example={t('termsExample')} rows={2} max={TEXT.offerTerms} value={form.terms[language]} onChange={(text) => put('terms', { ...form.terms, [language]: text })} error={field(`terms.${language}`)} />
          </Part>
          <Part title={t('perGuest')}>
            <Picks label={t('perGuest')} value={String(form.perGuest)} onChange={(id) => put('perGuest', id === 'null' ? null : Number(id))}
              options={[...new Set([1, 2, 3, form.perGuest ?? 1])].sort((a, b) => a - b).map((n) => ({ id: String(n), name: n === 1 ? t('onceShort') : t('perTimes', { count: n }) })).concat({ id: 'null', name: t('always') })} />
          </Part>
          <Part title={t('when')}>
            <Segments label={t('when')} value={form.timed ? 'some' : 'all'} onChange={(id) => put('timed', id === 'some')} options={[{ id: 'all', name: t('allTime') }, { id: 'some', name: t('someTime') }]} />
            {form.timed ? (
              <div className="b-hug k-rise">
                <Chips label={t('when')} value={form.weekdays.map(String)} onChange={(next) => next.length && put('weekdays', next.map(Number) as Weekday[])} options={WEEK.map((day) => ({ id: String(day), name: f.weekday(day, 'short') }))} />
                <Line>
                  {(['from', 'to'] as const).map((side) => (
                    <div key={side} className="b-card">
                      <span className="k-eyebrow">{side === 'from' ? t('from') : t('until2')}</span>
                      <DragNumber bare label={side === 'from' ? t('from') : t('until2')} value={Number(form[side].slice(0, 2)) * 60 + Number(form[side].slice(3))} min={0} max={1425} step={15} major={4} px={9}
                        onChange={(value) => put(side, `${String(Math.floor((value ?? 0) / 60)).padStart(2, '0')}:${String((value ?? 0) % 60).padStart(2, '0')}`)} text={() => f.time(form[side])} />
                    </div>
                  ))}
                </Line>
              </div>
            ) : null}
          </Part>
          <Part title={t('photo')}>
            {picked.preview ? <img className="b-pic" src={picked.preview} alt="" /> : offer?.photo && !noPhoto ? <Photo photo={offer.photo} height={170} radius={16} /> : null}
            <PhotoSource picked={picked} quiet onPhoto={() => setNoPhoto(false)} />
            {picked.preview || (offer?.photo && !noPhoto) ? <TextButton onPress={() => (picked.clear(), setNoPhoto(Boolean(offer?.photo)))}>{t('noPhoto')}</TextButton> : null}
          </Part>
        </div>
      ) : null}
      <Button look="soft" onPress={() => setMore(!more)}>{more ? t('less') : t('more')}</Button>

      {full && max !== undefined && plan ? (
        <div className="b-refused" data-test="limit">
          <span className="k-square"><Icon name="tag" size={16} /></span>
          <div>
            <b>{t('limit', { count: max, plan: w.plan[plan.plan].name })}</b>
            <p>{t('limitText')}</p>
            {other ? <Button size="small" look="soft" busy={pause.busy} onPress={() => void makeRoom()}>{t('pauseOther', { name: f.pick(other.title) })}</Button> : null}
            <TextButton onPress={() => router.push('biz.plan')}>{t('plans')}</TextButton>
          </div>
        </div>
      ) : null}
      {pause.error ? <Refused error={pause.error} /> : null}
      {save.error && !known && !isApiError(save.error, 'alcohol') ? <Refused error={save.error} /> : null}
      {offer ? (
        <div className="b-hug">
          <Hold tone="card" busy={remove.busy} label={w.ask.removeOffer.title} onDone={drop}><b className="b-hold">{t('removeHold')}</b></Hold>
          {offer.out?.count ? <p className="su-text">{t('keepTaken')}</p> : null}
          {remove.error ? <Refused error={remove.error} /> : null}
        </div>
      ) : null}
    </Sun>
  );
}

function read(venueId: string): Partial<OfferForm> | null {
  try {
    const text = storage.get(draftKey(venueId));
    return text ? (JSON.parse(text) as Partial<OfferForm>) : null;
  } catch {
    return null;
  }
}
