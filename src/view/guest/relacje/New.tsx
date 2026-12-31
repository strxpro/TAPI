/** A new story: a photo, or a colour with words as big as the screen allows. Then where I am and who does not get to see it. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { data, isApiError, useMutation, useQuery } from '../../api';
import type { Id, TalkTheme, VenueRef } from '../../api/contract';
import { MOMENT, TALK_THEMES, TEXT } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Button, feel, Icon, IconButton, Screen, useAct, ZnakLokalu } from '../../kit';
import { router, sheets } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { takeCard } from '../pocztowka/hand';
import { THEME_HUE } from '../rozmowa/look';
import { Odmowa } from '../rozmowa/parts';
import { copy } from './copy';
import { useShot, type Shot } from './photo';
import './relacje.css';
import './kartka.css';

const THEMES = Object.keys(TALK_THEMES) as TalkTheme[];
/** The fewer words, the bigger they are. */
const sizeOf = (text: string): number => (text.length <= 14 ? 5 : text.length <= 34 ? 4 : text.length <= 70 ? 3 : text.length <= 110 ? 2 : 1);

export default function New({ params, entryKey }: ScreenProps<'guest.moment-new'>) {
  const t = useT(copy);
  const f = useFormat();
  const [theme, setTheme] = useState<TalkTheme>('coral');
  const [text, setText] = useState('');
  const [shot, setShot] = useState<Shot | null>(null);
  // The postcard of the day is a whole picture with its sentence in it: nothing is written over it. `card`: the colour of its table.
  const [card, setCard] = useState<number | null>(null);
  useLayoutEffect(() => {
    const given = takeCard('story');
    if (given) { setShot(given.shot); setCard(given.hue); }
  }, []);
  const [venue, setVenue] = useState<VenueRef | null>(null);
  const [hidden, setHidden] = useState<readonly Id[]>([]);
  const words = useRef<HTMLTextAreaElement>(null);
  const given = useQuery('venues.get', { venueId: params.venueId ?? '' }, { enabled: params.venueId !== undefined }).data;
  useEffect(() => { if (given) setVenue(given); }, [given]);
  const left = useQuery('moments.circles').data?.left ?? MOMENT.perDay;
  const hue = card ?? THEME_HUE[theme];
  useLight(entryKey, hue);
  const photo = useShot((next) => { feel('klocek'); setCard(null); setShot(next); });
  const url = useMemo(() => (shot ? URL.createObjectURL(shot.file) : null), [shot]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  // The field is as tall as its words, so that they stand in the middle of the colour.
  useEffect(() => {
    const el = words.current;
    if (!el) return;
    el.style.height = '0';
    el.style.height = `${el.scrollHeight}px`;
  }, [text, shot]);

  const add = useMutation('moments.add', { reason: 'crew' });
  const said = text.trim();
  const empty = !shot && !said;
  const [trouble, setTrouble] = useState<Parameters<typeof Odmowa>[0]['error']>(null);
  const send = useAct(async () => {
    if (empty) { words.current?.focus(); return false; }
    setTrouble(null);
    const file = shot ? await data.engine.media.upload(shot.file, 'moment') : null;
    const done = await add.run({ ...(file ? { photo: file, ...(said && { text: said }) } : { theme, text: said }), ...(venue && { venueId: venue.id }), ...(hidden.length && { hideFrom: [...hidden] }) });
    if (!done.ok) { setTrouble(done.error); return done; }
    feel('poszlo');
    const me = data.session()?.me?.id;
    if (me) router.replace('guest.moment', { personId: me, momentId: done.value.id });
    else void router.back();
    return done;
  }, { busy: t('adding') });
  return (
    <div className="re-new" data-photo={shot && card === null ? '' : undefined} data-theme={card === null ? undefined : 'light'} {...barwa(hue)}>
      <Screen ground="full" nav={false}>
        {url && card === null ? <img className="re-shot" src={url} alt={t('photo')} /> : null}
        <header className="re-top">
          <IconButton icon="close" look="ink" label={t('close')} onPress={() => { feel('cofnij'); void router.back(); }} />
          <button type="button" className="re-chip" data-press="" aria-label={venue ? `${venue.name}, ${t('change')}` : t('addPlace')} onClick={async () => { feel('dotyk'); const chosen = await sheets.ask('moment-place', {}); if (chosen) setVenue(chosen.venue); }}>
            {venue ? <ZnakLokalu venue={venue} size={30} /> : <Icon name="pin" size={20} weight={2.5} />}<span>{venue?.name ?? t('addPlace')}</span>
          </button>
          {venue ? <button type="button" className="re-chipx" data-press="" aria-label={t('noPlace')} onClick={() => { feel('cofnij'); setVenue(null); }}><Icon name="close" size={16} weight={3} /></button> : null}
        </header>
        {url && card !== null ? <div className="re-card"><img src={url} alt={t('photo')} /></div> : (
        <div className="re-page" onClick={() => words.current?.focus()}>
          <textarea ref={words} rows={1} value={text} maxLength={TEXT.moment} data-size={shot ? 1 : sizeOf(said || t('hint'))} placeholder={shot ? t('caption') : t('hint')} aria-label={shot ? t('caption') : t('wordsLabel')} onChange={(event) => setText(event.target.value.replace(/\n{3,}/g, '\n\n'))} />
        </div>
        )}
        <footer className="re-tools">
          {said.length > TEXT.moment - 30 ? <small className="re-count" role="status">{TEXT.moment - said.length}</small> : null}
          {shot ? null : (
            <div className="re-colours" role="radiogroup" aria-label={t('colour')}>
              {THEMES.map((one) => <button key={one} type="button" role="radio" aria-checked={theme === one} data-press="" aria-label={f.pick(TALK_THEMES[one])} {...barwa(THEME_HUE[one])} onClick={() => { feel('wybor'); setTheme(one); }} />)}
            </div>
          )}
          <div className="re-with">
            <button type="button" data-press="" disabled={photo.busy} onClick={() => { feel('dotyk'); void photo.take('camera'); }}><Icon name="camera" size={21} weight={2.3} />{t('camera')}</button>
            <button type="button" data-press="" disabled={photo.busy} onClick={() => { feel('dotyk'); void photo.take('library'); }}><Icon name="image" size={21} weight={2.3} />{t(shot ? 'other' : 'library')}</button>
            {shot ? <button type="button" data-press="" aria-label={t('noPhoto')} onClick={() => { feel('cofnij'); setCard(null); setShot(null); }}><Icon name="trash" size={20} weight={2.3} /></button> : null}
          </div>
          <button type="button" className="re-seen" data-press="" onClick={async () => { feel('dotyk'); const chosen = await sheets.ask('moment-hide', { personIds: hidden }); if (chosen) setHidden(chosen.personIds); }}>
            <Icon name="eye" size={20} weight={2.3} /><span>{hidden.length ? t('hiddenN', { count: hidden.length }) : t('friendsSee')}</span><b>{t('change')}</b>
          </button>
          {isApiError(trouble, 'offline') ? null : <Odmowa error={trouble} />}
          <Button act={send} disabled={empty || left < 1}>{left < 1 ? t('noneLeft') : empty ? t('writeOrPhoto') : t('publish')}</Button>
        </footer>
      </Screen>
    </div>
  );
}
