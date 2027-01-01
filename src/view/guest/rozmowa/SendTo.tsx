/** „Wyślij do…” from any place of the app. Up to five conversations; what is sent stands at the top, so nobody sends the wrong thing. */
import { useRef, useState } from 'react';
import type { Id, TalkDraft } from '../../api/contract';
import { data, isApiError, requireSession, usePages, useTalk, wordsOf, type ApiError } from '../../api';
import { asApiError } from '../../api/client';
import { TALK } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Button, Empty, feel, Icon, say, SearchField, SheetHead, Wait } from '../../kit';
import { sheets } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { barwa } from '../../theme';
import { copy } from './copy';
import type { Sent } from './index';
import { hueOf, Lista, Odmowa, Trouble, ZnakRozmowy } from './parts';
import { toggled } from './People';
import './talk.css';

const draftOf = (sent: Exclude<Sent, { what: 'forward' }>): TalkDraft => {
  if (sent.what === 'photo') return { type: 'photo', photo: sent.photo, ...(sent.text && { text: sent.text }) };
  if (sent.what === 'here') return { type: 'here', ...sent.here };
  const { what, id } = sent;
  return what === 'venue' ? { type: 'venue', venueId: id } : what === 'plan' ? { type: 'plan', planId: id } : what === 'event' ? { type: 'event', eventId: id } : what === 'offer' ? { type: 'offer', offerId: id } : { type: 'booking', bookingId: id };
};
const bare = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l').toLocaleLowerCase();

export default function SendTo({ params, close }: SheetProps<'talk-to'>) {
  const t = useT(copy);
  const list = usePages('talks.list');
  const [chosen, setChosen] = useState<ReadonlySet<Id>>(new Set());
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  // The same sheet sends to one conversation once, however many times somebody has to try again.
  const keys = useRef(new Map<string, string>());
  const keyOf = (what: string) => keys.current.get(what) ?? (keys.current.set(what, crypto.randomUUID()), keys.current.get(what)!);
  const [error, setError] = useState<ApiError | null>(null);
  const nobody = list.data?.items.length === 0;
  const outside = params.what === 'photo' && params.outside;
  const rows = (list.data?.items ?? []).filter(({ name }) => bare(name).includes(bare(typed.trim())));

  const pick = (id: Id) => {
    if (!chosen.has(id) && chosen.size >= TALK.forwardTo) return void feel('opor');
    feel(chosen.has(id) ? 'dotyk' : 'wybor');
    setChosen(toggled(chosen, id));
  };
  const go = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const to = [...chosen];
    try {
      const sent = await requireSession(async () => {
        if (params.what === 'forward') await data.call('talks.forward', { talkId: params.from, messageId: params.id, to }, { onceKey: keyOf(to.join()) });
        else for (const talkId of to) await data.call('talks.send', { talkId, content: draftOf(params) }, { onceKey: keyOf(talkId) });
        return true;
      }, 'crew');
      if (sent) {
        feel('poszlo');
        const names = to.map((id) => list.data?.items.find((one) => one.id === id)?.name);
        if (params.what !== 'photo' || !params.quiet) say(to.length === 1 && names[0] ? t('sentTo', { name: names[0] }) : t('sentMany', { count: to.length }));
        close({ talkIds: to });
      }
    } catch (why) {
      feel('odmowa');
      setError(asApiError(why));
    } finally {
      setBusy(false);
    }
  };
  const make = async () => {
    const made = await sheets.ask('talk-new', {});
    if (made) setChosen(new Set([...chosen, made.talkId].slice(0, TALK.forwardTo)));
  };
  return (
    <Lista>
      <SheetHead title={t('sendTo')} onClose={() => close()} />
      {params.what === 'forward' ? <What from={params.from} id={params.id} /> : null}
      {(list.data?.items.length ?? 0) > 7 ? <SearchField label={t('findTalk')} clearLabel={t('close')} value={typed} onChange={setTyped} autoComplete="off" /> : null}
      {list.status === 'loading' ? <Wait rows={5} /> : list.status === 'error' ? <Trouble error={list.error} onAgain={() => void list.refetch()} /> : nobody ? <Empty icon="chat" title={t('noTalks')}>{t(outside ? 'noTalksOutside' : 'noTalksText')}</Empty> : (
        <div className="t-rows">
          {rows.map((talk) => (
            <button key={talk.id} type="button" className="t-pick" data-press="" aria-pressed={chosen.has(talk.id)} {...barwa(hueOf(talk.theme))} onClick={() => pick(talk.id)}>
              <ZnakRozmowy talk={talk} size={40} /><span className="t-pick-main"><b>{talk.name}</b></span><span className="t-tick">{chosen.has(talk.id) ? <Icon name="check" size={14} weight={3.2} /> : null}</span>
            </button>
          ))}
          <button type="button" className="t-addrow" data-press="" onClick={() => { feel('dotyk'); void make(); }}><Icon name="plus" size={20} weight={2.4} />{t('newCrew')}</button>
        </div>
      )}
      {isApiError(error, 'not_found') ? <p className="t-refusal" role="alert">{t('nothingToSend')}</p> : <Odmowa error={error} />}
      <div className="sheet-foot">
        {nobody ? (
          <>
            {outside ? <Button icon="share" onPress={() => close({ talkIds: [], outside: true })}>{t('sendOutside')}</Button> : null}
            <Button look={outside ? 'soft' : 'main'} icon="people" onPress={() => void make()}>{t('create')}</Button>
          </>
        ) : <Button disabled={!chosen.size} busy={busy} onPress={() => void go()}>{chosen.size > 1 ? t('sendToMany', { count: chosen.size }) : chosen.size ? t('send') : t('pickTalk')}</Button>}
      </div>
    </Lista>
  );
}

function What({ from, id }: { from: Id; id: Id }) {
  const t = useT(copy);
  const f = useFormat();
  const { items } = useTalk(from, { active: false });
  const message = items.find((item) => item.message.id === id)?.message;
  return message ? <p className="t-what">{wordsOf(message.content, f.locale) ?? t('photo')}</p> : null;
}
