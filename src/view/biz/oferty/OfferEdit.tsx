/** The coupon in its full size is the form: write on it, drag its numbers, hold to publish. */
import { useEffect, useRef, useState } from 'react';
import { data, isApiError, useMutation, useProblem, useQuery, venueToday } from '../../api';
import type { BizOffer, BizVenue, Locale, PlanState, Weekday } from '../../api/contract';
import { findAlcohol, OFFER, TEXT } from '../../config/business';
import { storage } from '../../feel/bridge';
import { LOCALES, useFormat, useLocale, useT } from '../../i18n/core';
import { Area, Block, Button, Chips, Choice, feel, Field, Hold, Line, Photo, say, Screen, Text, TextButton, toneFor, Wait, Word } from '../../kit';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { LeaveAsk, PhotoSource, Refused, Trouble, useBiz, useLeave, usePhoto, useWords, Write } from '../lokal/common';
import { DragNumber } from '../lokal/DragNumber';
import { OwnerOnly } from '../wyniki/Trouble';
import { copy } from './copy';
import { check, dateIn, draftKey, formOf, inputOf, type OfferForm, type Wrong } from './state';
import './oferty.css';

const WEEK = [1, 2, 3, 4, 5, 6, 7] as const satisfies readonly Weekday[];

export default function OfferEdit(props: ScreenProps<'biz.offer-edit'>) {
  const t = useT(copy);
  const { venueId, venue, owner, error, again } = useBiz();
  const list = useQuery('biz.offers.list', { venueId }, { enabled: venueId !== '' });
  const plan = useQuery('biz.plan.get', { venueId }, { enabled: owner });
  const back = () => router.back();
  const id = props.params.offerId;
  if (error || list.status === 'error') return <Screen left={t('title')} onClose={back}><Trouble error={error ?? list.error} onAgain={() => (again(), void list.refetch())} /></Screen>;
  if (!venue || !list.data) return <Screen left={t('title')} onClose={back} tone={toneFor(venueId)}><Wait tone="tint" blocks={[1.4, 1.6, 1]} /></Screen>;
  const offer = id === undefined ? null : list.data.find((one) => one.id === id);
  if (!owner && !offer) return <Screen left={t('title')} onClose={back}><OwnerOnly /></Screen>;
  if (offer === undefined) return <Screen left={t('title')} onClose={back}><div style={{ padding: 14 }}><Word height={170} heading={1}>{t('gone')}</Word></div></Screen>;
  return <Editor {...props} venue={venue} offer={offer} offers={list.data} plan={plan.data} owner={owner} />;
}

interface EditorProps extends ScreenProps<'biz.offer-edit'> { venue: BizVenue; offer: BizOffer | null; offers: BizOffer[]; plan: PlanState | undefined; owner: boolean }

function Editor({ venue, offer, offers, plan, owner, entryKey }: EditorProps) {
  const t = useT(copy);
  const f = useFormat();
  const w = useWords();
  const locale = useLocale();
  const comma = locale === 'en' ? '.' : ',';
  const tone = toneFor(venue.id);
  const today = venueToday(data.serverNow(), venue.timezone);
  const [start] = useState(() => formOf(offer, today, venue.timezone, comma));
  const [kept] = useState(() => (offer || !owner ? null : read(venue.id)));
  const [form, setForm] = useState<OfferForm>(() => ({ ...start, ...kept }));
  const [language, setLanguage] = useState<Locale>('pl');
  const [more, setMore] = useState(false);
  const [wrong, setWrong] = useState<Wrong>({});
  /** A hold that was refused here starts from the beginning. */
  const [tries, setTries] = useState(0);
  const [noPhoto, setNoPhoto] = useState(false);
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
      setTries((n) => n + 1);
      leave.stay();
      if (bad.title) setLanguage('pl');
      box.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const done = await save.run({
      venueId: venue.id, ...(offer && { offerId: offer.id }), publish,
      offer: { ...inputOf(form, offer, today, venue.timezone), ...(picked.photo ? { photo: picked.photo } : noPhoto ? { photo: null } : {}) },
    });
    if (!done.ok) {
      feel('odmowa');
      leave.stay();
      return;
    }
    storage.set(draftKey(venue.id), null);
    feel(publish && !published ? 'oferta' : 'zgoda');
    leave.go();
    if (publish && !published) say(venue.status === 'verified' ? t('live') : t('notYet'));
    else if (!publish) say(t('drafted'));
  };
  const makeRoom = async () => {
    if (!other) return;
    const done = await pause.run({ venueId: venue.id, offerId: other.id, paused: true });
    if (done.ok) feel('klocek');
  };
  const drop = async () => {
    if (!offer) return;
    const done = await remove.run({ venueId: venue.id, offerId: offer.id });
    if (done.ok) leave.go();
  };
  const field = (name: string): string | undefined => problem?.fields[name];
  const known = Object.keys(problem?.fields ?? {}).some((name) => /^(title|terms|reward|window|stock)/.test(name));

  if (!owner && offer) {
    return (
      <Screen tone={tone} left={w.offer[offer.status]} onClose={() => router.back()}>
        <div className="b-offer"><Word heading={1} valign="middle">{f.pick(offer.title)}</Word><Text>{offer.cost ? f.points(offer.cost) : t('free')}</Text><Text kind="small">{f.pick(offer.terms)}</Text></div>
      </Screen>
    );
  }

  const [ideaA = '', ideaB = '', ideaC = '', ideaD = ''] = t('ideas').split('|');
  const footer = leave.asking ? <LeaveAsk busy={save.busy} onDrop={() => (storage.set(draftKey(venue.id), null), leave.go())} onSave={() => void send(published)} />
    : published ? (dirty ? <Button tone="flip" busy={save.busy || picked.busy} disabled={spirits.length > 0} onPress={() => void send(true)}>{t('save')}</Button> : undefined)
      : full ? <Button tone="flip" busy={save.busy || picked.busy} onPress={() => void send(false)}>{t('draft')}</Button>
        : <Hold key={tries} height={96} pad="16px 22px" busy={save.busy} disabled={picked.busy || spirits.length > 0} label={t('publishLabel', { title: form.title.pl })} onDone={() => void send(true)}><Word align="middle" valign="middle">{t('publishHold')}</Word></Hold>;

  return (
    <Screen scroll scrollRef={box} tone={tone} left={offer ? w.offer[offer.status] : t('newOffer')} onClose={() => router.back()} footer={footer}>
      <div className="b-own">
      {kept ? <Text kind="note" className="b-note">{t('draftBack')}</Text> : null}
      <div style={{ padding: '0 14px' }}>
        <Write heading={1} height={146} label={t('word')} value={form.title[language]} max={TEXT.offerTitle} onChange={(text) => put('title', { ...form.title, [language]: text })} error={(wrong.title && t(wrong.title)) ?? field(`title.${language}`)} />
      </div>
      {spirits.length ? (
        <Block tone="flip" grow={0} pad="16px 20px">
          <div className="b-hug" role="alert" data-test="alcohol">
            <Text>{t('alcohol')}</Text>
            <Text kind="small">{t('alcoholText', { word: spirits[0] ?? '' })}</Text>
            <div className="b-ideas">
              {[ideaA, ideaB, ideaC, ideaD].map((idea) => <Button key={idea} size="small" tone="tint" onPress={() => { feel('klocek'); setForm((now) => ({ ...now, title: { pl: '', en: '', it: '', [language]: idea, ...(language !== 'pl' && { pl: idea }) }, terms: findAlcohol(Object.values(now.terms).join(' . ')).length ? { pl: '', en: '', it: '' } : now.terms })); }}>{idea}</Button>)}
            </div>
          </div>
        </Block>
      ) : null}
      <div className="b-wide"><DragNumber height={204} label={t('cost')} value={form.cost} min={OFFER.minCost} max={OFFER.maxCost} step={OFFER.costStep} major={5} px={12} onChange={(value) => put('cost', value ?? 0)} text={(value) => (value ? f.points(value) : t('free'))} read={(text) => { const value = Number(text.replace(/\s/g, '')); return Number.isFinite(value) ? Math.round(value / OFFER.costStep) * OFFER.costStep : undefined; }} /></div>
      <Line height={138}>
        <Block tone="tint" pad="10px 12px 8px">
          <DragNumber bare label={t('stock')} value={form.stock} none="end" min={Math.max(1, offer?.claimed ?? 1)} max={OFFER.maxStock} step={1} major={10} px={9} onChange={(value) => put('stock', value)} text={(value) => (value === null ? t('noStock') : `${f.number(value)} ×`)} read={(text) => (text.trim() === '' ? null : /^\d+$/.test(text.trim()) ? Number(text) : undefined)} />
        </Block>
        <Block tone="tint" pad="10px 12px 8px">
          <DragNumber bare label={t('until')} value={form.days} none="end" min={0} max={180} step={1} major={7} px={12} onChange={(value) => put('days', value)} text={(value) => (value === null ? t('noEnd') : value === 0 ? t('today') : t('to', { date: f.date(dateIn(today, value), 'short') }))} />
        </Block>
      </Line>
      <Choice label={t('kind')} height={72} tone="tint" activeTone="flip" value={form.type} onChange={(type) => put('type', type)} options={[{ id: 'gift', name: t('gift') }, { id: 'price', name: t('price') }, { id: 'percent', name: t('percent') }]} />
      {form.type === 'price' ? (
        <>
          <Field label={t('now')} tone="tint" inputMode="decimal" value={form.price} onChange={(text) => put('price', text)} error={(wrong.price && t(wrong.price)) ?? field('reward.priceGrosze')} />
          <Field label={t('regular')} tone="tint" inputMode="decimal" value={form.regular} onChange={(text) => put('regular', text)} error={(wrong.regular && t(wrong.regular)) ?? field('reward.regularGrosze')} />
          <Field label={t('lowest')} tone="tint" inputMode="decimal" value={form.lowest} onChange={(text) => put('lowest', text)} hint={t('lowNote')} error={(wrong.lowest && t(wrong.lowest)) ?? field('reward.lowest30Grosze')} />
        </>
      ) : form.type === 'percent' ? (
        <div className="b-wide"><DragNumber height={150} label={t('percentWhat')} value={form.percent} min={5} max={OFFER.maxPercent} step={5} major={2} px={26} onChange={(value) => put('percent', value ?? 5)} text={(value) => `−${value ?? 0} %`} /></div>
      ) : null}
      {more ? (
        <>
          <Choice label={t('language')} height={56} tone="tint" activeTone="flip" value={language} onChange={setLanguage} options={LOCALES.map((id) => ({ id, name: id.toUpperCase() }))} />
          <Area label={t('terms')} tone="tint" rows={2} max={TEXT.offerTerms} value={form.terms[language]} onChange={(text) => put('terms', { ...form.terms, [language]: text })} error={field(`terms.${language}`)} />
          <div className="b-wide"><DragNumber height={120} label={t('perGuest')} value={form.perGuest} none="end" min={1} max={10} step={1} major={5} px={26} onChange={(value) => put('perGuest', value)} text={(value) => (value === null ? t('always') : value === 1 ? t('once') : t('perTimes', { count: value }))} /></div>
          <Choice label={t('when')} height={64} tone="tint" activeTone="flip" value={form.timed ? 'some' : 'all'} onChange={(id) => put('timed', id === 'some')} options={[{ id: 'all', name: t('allTime') }, { id: 'some', name: t('someTime') }]} />
          {form.timed ? (
            <>
              <Chips label={t('when')} value={form.weekdays.map(String)} onChange={(next) => next.length && put('weekdays', next.map(Number) as Weekday[])} options={WEEK.map((day) => ({ id: String(day), name: f.weekday(day, 'short') }))} />
              <Line height={128}>
                {(['from', 'to'] as const).map((end) => (
                  <Block key={end} tone="tint" pad="10px 12px 8px">
                    <DragNumber bare label={end === 'from' ? t('from') : t('until2')} value={Number(form[end].slice(0, 2)) * 60 + Number(form[end].slice(3))} min={0} max={1425} step={15} major={4} px={9}
                      onChange={(value) => put(end, `${String(Math.floor((value ?? 0) / 60)).padStart(2, '0')}:${String((value ?? 0) % 60).padStart(2, '0')}`)} text={() => f.time(form[end])} />
                  </Block>
                ))}
              </Line>
            </>
          ) : null}
          {picked.preview ? <img className="b-pic" src={picked.preview} alt="" /> : offer?.photo && !noPhoto ? <Photo photo={offer.photo} height={170} radius={28} /> : null}
          <PhotoSource picked={picked} height={72} quiet onPhoto={() => setNoPhoto(false)} />
        </>
      ) : null}
      <div className="b-dish-row k-text k-small" style={{ padding: '0 14px' }}>
        <TextButton onPress={() => setMore(!more)}><u>{more ? t('less') : t('more')}</u></TextButton>
        {form.title.pl.trim() && !Object.keys(check(form)).length ? <TextButton onPress={() => sheets.open('biz-offer-look', { venueId: venue.id, offer: inputOf(form, offer, today, venue.timezone) })}><u>{t('look')}</u></TextButton> : null}
      </div>
      {full && max !== undefined && plan ? (
        <Block tone="tint" grow={0} pad="18px 20px">
          <div className="b-hug" data-test="limit">
            <Text>{t('limit', { count: max, plan: w.plan[plan.plan].name })}</Text>
            <Text kind="small">{t('limitText')}</Text>
            {other ? <Button size="small" tone="flip" busy={pause.busy} onPress={() => void makeRoom()}>{t('pauseOther', { name: f.pick(other.title) })}</Button> : null}
            <TextButton onPress={() => router.push('biz.plan')}><u>{t('plans')}</u></TextButton>
          </div>
        </Block>
      ) : null}
      {pause.error ? <Refused error={pause.error} /> : null}
      {save.error && !known && !isApiError(save.error, 'alcohol') ? <Refused error={save.error} /> : null}
      {offer ? (
        <>
          <div style={{ height: 18 }} />
          <Hold tone="tint" height={76} pad="14px 20px" busy={remove.busy} label={w.ask.removeOffer.title} onDone={() => void drop()}><Word align="middle" valign="middle">{t('removeHold')}</Word></Hold>
          <Text kind="note" align="middle">{t('keepTaken')}</Text>
          {remove.error ? <Refused error={remove.error} /> : null}
        </>
      ) : null}
      </div>
    </Screen>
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
