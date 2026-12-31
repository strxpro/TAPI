/** Everything about one dish, on a sheet that grows out of it: what is in it, into the plan, to a friend. */
import { useRef, useState } from 'react';
import { data, isApiError, useQuery, useSession } from '../../api';
import { makeLink, type Id, type L10n, type MenuItem, type Person as Somebody } from '../../api/contract';
import { ALLERGENS } from '../../config/business';
import { share } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Arkusz, Button, feel, Icon, Person, say } from '../../kit';
import { router } from '../../shell/app';
import { useCaption } from './album';
import { Credit } from './Credit';
import { useToPlan } from './Card';
import { copy } from './copy';
import { dietsOf, SIGNS, Thingy, usePrice, whole } from './Dish';
import type { Shown } from './Head';
import { InFrame } from './InFrame';
import { Thing } from './menu-art';
import { menuCopy } from './menu-copy';
import { capital } from './parts';

export interface Chosen { dish: MenuItem; section: L10n }

export function DishSheet({ venue, chosen, onClose }: { venue: Shown; chosen: Chosen | null; onClose(): void }) {
  const f = useFormat();
  return (
    <Arkusz open={chosen !== null} onClose={onClose} hue={venue} {...(chosen && { label: f.pick(chosen.dish.name) })}>
      {chosen ? <More venue={venue} {...chosen} onGone={onClose} /> : null}
    </Arkusz>
  );
}

function More({ venue, dish, section, onGone }: Chosen & { venue: Shown; onGone(): void }) {
  const t = useT(copy);
  const m = useT(menuCopy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const price = usePrice(venue);
  const caption = useCaption();
  const plan = useToPlan(venue);
  const thing = useRef<HTMLButtonElement>(null);
  const [sending, setSending] = useState(false);
  const signedIn = Boolean(useSession()?.me);
  const friends = useQuery('friends.list', {}, { enabled: signedIn }).data ?? [];
  const name = f.pick(dish.name);
  const note = f.pick(dish.note);
  const list = dish.allergens;
  const allergens = list === null ? w.legal.allergensUnknown : `${capital(list.length ? t('contains', { list: list.map((one) => f.pick(ALLERGENS[one])).join(', ') }) : t('noAllergens'))}. ${w.legal.allergensAsk}`;
  const words = dish.priceGrosze === null ? m('dishTextFree', { dish: name }) : m('dishText', { dish: name, price: price(dish.priceGrosze) });
  const under = dish.photo ? caption({ photo: dish.photo }) : m('drawing');
  const inPlan = plan.act.state === 'done';
  const outside = () => void share({ text: `${words} ${venue.name}`, url: makeLink('venue', venue.slug) }).catch(() => {});
  const poke = () => {
    const el = thing.current;
    if (!el) return;
    feel('klocek');
    el.removeAttribute('data-hop');
    void el.offsetWidth;
    el.setAttribute('data-hop', '');
  };
  return (
    <div className="m-more">
      {dish.photo ? <span className="m-big"><InFrame photo={dish.photo} corner={30} /></span>
        : <button ref={thing} type="button" className="m-draw" tabIndex={-1} aria-hidden="true" onClick={poke}><Thingy dish={dish} section={section} kind={venue.kind} /></button>}
      {under ? <p className="m-under">{under}</p> : null}
      <Credit photo={dish.photo} />
      <div className="m-name">
        <h2>{name}</h2>
        <i data-out={dish.available ? undefined : ''}>{!dish.available ? t('soldOut') : dish.priceGrosze === null ? null : price(dish.priceGrosze)}</i>
      </div>
      {note ? <p className="m-note">{capital(whole(note))}</p> : null}
      {dish.discount ? <p className="m-small">{t('discount', { regular: price(dish.discount.regularGrosze), lowest: price(dish.discount.lowest30Grosze) })}</p> : null}
      {dish.diet.length ? <ul className="m-diets">{dietsOf(dish).map((one) => <li key={one}><Thing name={SIGNS[one]} />{m(`diet_${one}`)}</li>)}</ul> : null}
      <p className="m-small">{allergens}{dish.priceGrosze === null ? ` ${t('askPrice')}` : ''}</p>
      <div className="l-do">
        <Button icon="share" onPress={() => { if (!friends.length) return outside(); feel('dotyk'); setSending(!sending); }}>{m('send')}</Button>
        <Button look="full" icon={inPlan ? 'check' : 'plus'} act={inPlan ? undefined : plan.act} onPress={inPlan ? () => { onGone(); plan.open(); } : undefined}>{m(inPlan ? 'inPlan' : 'toPlan')}</Button>
      </div>
      {sending ? <Send venue={venue} people={friends} words={words} onOther={outside} onGone={onGone} /> : null}
    </div>
  );
}

/** A face sends at once; the same face touched again opens the conversation. */
function Send({ venue, people, words, onOther, onGone }: { venue: Shown; people: readonly Somebody[]; words: string; onOther(): void; onGone(): void }) {
  const m = useT(menuCopy);
  const w = glossary[useLocale()];
  const [talks, setTalks] = useState<ReadonlyMap<Id, Id | null>>(new Map());
  const put = (person: Id, talk?: Id | null) => setTalks((now) => { const next = new Map(now); if (talk === undefined) next.delete(person); else next.set(person, talk); return next; });
  const give = async (one: Somebody) => {
    put(one.id, null);
    const talk = await data.write('talks.openPair', { personId: one.id }, { reason: 'crew' });
    const card = talk.ok ? await data.write('talks.send', { talkId: talk.value.id, content: { type: 'venue', venueId: venue.id } }) : talk;
    const line = talk.ok && card.ok ? await data.write('talks.send', { talkId: talk.value.id, content: { type: 'text', text: words } }) : card;
    if (talk.ok && line.ok) {
      feel('poszlo');
      return put(one.id, talk.value.id);
    }
    put(one.id);
    feel('odmowa');
    say(!line.ok && isApiError(line.error, 'offline') ? w.errors.offline.title : m('failed'), { urgent: true });
  };
  return (
    <div className="l-faces m-faces" role="group" aria-label={m('send')}>
      {people.map((one) => {
        const talk = talks.get(one.id);
        const first = one.name.trim().split(/\s+/)[0] ?? one.name;
        return (
          <button
            key={one.id} type="button" data-press="" aria-label={m(talk ? 'open' : 'sendTo', { name: one.name })} aria-busy={talk === null || undefined}
            onClick={() => {
              if (talk === null) return;
              if (!talk) { feel('dotyk'); return void give(one); }
              onGone();
              router.push('guest.talk', { talkId: talk });
            }}
          >
            <span><Person name={one.name} id={one.id} avatar={one.avatar} size={62} silent />{talk ? <i className="k-pop"><Icon name="check" size={15} weight={2.8} /></i> : null}</span>
            <b>{first}</b>
          </button>
        );
      })}
      <button type="button" data-press="" data-add="" onClick={() => { feel('dotyk'); onOther(); }}><span><Icon name="share" size={23} weight={2.1} /></span><b>{m('link')}</b></button>
    </div>
  );
}
