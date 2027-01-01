/** Who has seen a story of mine and with what sign they answered. Below: whom I keep it from. They never learn it. */
import { useMutation, useQuery } from '../../api';
import { REACTIONS } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Button, feel, Person, SheetHead, Wait } from '../../kit';
import { router, sheets } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { barwa } from '../../theme';
import { Glyph, REACTION_GLYPH } from '../rozmowa/glyphs';
import { REACTION_HUE } from '../rozmowa/look';
import { Odmowa, Trouble } from '../rozmowa/parts';
import { copy } from './copy';
import './relacje.css';

export default function Views({ params: { momentId }, close }: SheetProps<'moment-views'>) {
  const t = useT(copy);
  const f = useFormat();
  const views = useQuery('moments.seenBy', { momentId });
  const hide = useMutation('moments.hideFrom');
  if (views.status === 'loading') return <Wait rows={4} height={300} />;
  if (views.status === 'error') return <Trouble error={views.error} onAgain={() => void views.refetch()} />;
  const { people, hiddenFrom } = views.data;
  const choose = async () => {
    const chosen = await sheets.ask('moment-hide', { personIds: hiddenFrom.map(({ id }) => id) });
    if (!chosen) return;
    const done = await hide.run({ momentId, personIds: chosen.personIds });
    if (done.ok) feel('klocek');
  };
  return (
    <div className="re-sheet">
      <SheetHead title={people.length ? t('views', { count: people.length }) : t('noViews')} onClose={() => close()} />
      {people.length ? <ul>{people.map(({ person, at, reaction }) => (
        <li key={person.id}><button type="button" data-press="" onClick={() => { feel('rosnie'); close(); router.push('guest.friend', { personId: person.id }); }}>
          <Person name={person.name} id={person.id} avatar={person.avatar} size={46} silent /><span><b>{person.name}</b><small>{f.time(at)}</small></span>
          {reaction ? <i {...barwa(REACTION_HUE[reaction])} role="img" aria-label={f.pick(REACTIONS[reaction])}><Glyph name={REACTION_GLYPH[reaction]} size={20} weight={2.5} /></i> : null}
        </button></li>
      ))}</ul> : <p>{t('noViewsText')}</p>}
      <section><h2>{t('hiddenFrom')}</h2><p>{hiddenFrom.length ? hiddenFrom.map(({ name }) => name).join(', ') : t('nobodyHidden')}</p></section>
      <Odmowa error={hide.error} />
      <Button look="soft" icon="eye" busy={hide.busy} onPress={() => void choose()}>{t('hideFrom')}</Button>
    </div>
  );
}
