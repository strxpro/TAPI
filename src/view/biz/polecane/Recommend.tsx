/** Venues that recommend each other. Every one is a window with its own colour; hold one and move it to change the order. */
import { useRef } from 'react';
import { describeError, useMutation, useQuery } from '../../api';
import type { Id, Recommendation, Recommendations } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Button, feel, Icon, Okno, say, TextButton, Wait, ZnakLokalu } from '../../kit';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { Big, HUE, Part, Sun } from '../dzis/Sun';
import { Trouble, useBiz, useWords } from '../lokal/common';
import { useOrder } from '../lokal/useOrder';
import { copy } from './copy';
import './polecane.css';

export default function Recommend({ entryKey }: ScreenProps<'biz.recommend'>) {
  const t = useT(copy);
  const { venueId, error, again, owner } = useBiz();
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const list = useQuery('biz.recommend.list', { venueId }, { enabled: venueId !== '' });
  const frame = { hue: HUE.stories, name: t('title'), help: 'biz.recommend', onClose: () => router.back(), scrollRef: box } as const;
  if (error) return <Sun {...frame} top={<Trouble error={error} onAgain={again} />} />;
  if (list.status === 'error') return <Sun {...frame} top={<Trouble error={list.error} onAgain={list.refetch} />} />;
  if (list.status === 'loading') return <Sun {...frame} top={<Wait blocks={[1.6, [1, 1], [1, 1]]} />} />;
  return <Both frame={frame} venueId={venueId} owner={owner} all={list.data} />;
}

function Both({ frame, venueId, owner, all }: { frame: { hue: number; name: string; help: 'biz.recommend'; onClose(): void; scrollRef: React.RefObject<HTMLDivElement | null> }; venueId: Id; owner: boolean; all: Recommendations }) {
  const t = useT(copy);
  const { mine, theirs, max } = all;
  const set = useMutation('biz.recommend.set');
  const arrange = useMutation('biz.recommend.arrange', {
    optimistic: (change, { otherIds }) => change('biz.recommend.list', (now) => ({ ...now, mine: otherIds.flatMap((id) => now.mine.find(({ venue }) => venue.id === id) ?? []) })),
    onError: (error) => say(describeError(error).title, { urgent: true }),
  });
  const ids = mine.map(({ venue }) => venue.id);
  const { order, bind } = useOrder(ids, (otherIds) => void arrange.run({ venueId, otherIds }), !owner || mine.length < 2);

  const put = async (otherId: Id, on: boolean): Promise<Recommendations | null> => {
    const done = await set.run({ venueId, otherId, on });
    if (done.ok) return done.value;
    feel('odmowa');
    say(describeError(done.error).title, { urgent: true });
    return null;
  };
  const add = async (otherId?: Id) => {
    const id = otherId ?? await sheets.ask('recommend-pick', { venueId, except: ids });
    if (!id) return;
    const now = await put(id, true);
    const name = now?.mine.find(({ venue }) => venue.id === id)?.venue.name;
    if (!name) return;
    feel('zatrzask');
    say(t('added', { name }), { tone: 'yes' });
  };
  const remove = async ({ venue }: Recommendation) => {
    if (!(await put(venue.id, false))) return;
    feel('cofnij');
    say(t('removed', { name: venue.name }), { undo: () => void put(venue.id, true).then((now) => now && arrange.run({ venueId, otherIds: ids.filter((id) => now.mine.some(({ venue: one }) => one.id === id)) })) });
  };

  return (
    <Sun
      {...frame}
      top={
        <>
          {mine.length ? <Big value={mine.length} unit={t('count', { count: mine.length })} share={0.5} /> : <div className="po-none"><h2>{t('none')}</h2><p>{t('noneText')}</p></div>}
          {!owner ? <p className="su-note">{t('ownerOnly')}</p> : mine.length < max ? <Button icon="plus" busy={set.busy} onPress={() => void add()}>{t('add')}</Button> : <p className="su-note">{t('full', { max })}</p>}
        </>
      }
    >
      {mine.length ? (
        <Part title={t('yours')} {...(mine.length > 1 && owner && { aside: <span className="po-hint">{t('order')}</span> })}>
          <div className="po-wall">
            {order.map((id) => {
              const one = mine.find(({ venue }) => venue.id === id);
              return one ? <Tile key={id} one={one} bind={owner ? bind(id) : {}} {...(owner && { onRemove: () => void remove(one) })} /> : null;
            })}
          </div>
        </Part>
      ) : null}
      <Part title={t('theirs')}>
        {theirs.length ? theirs.map((one) => <Their key={one.venue.id} one={one} venueId={venueId} owner={owner} busy={set.busy} full={mine.length >= max} onBack={() => void add(one.venue.id)} />) : <p className="su-text"><b>{t('nobody')}.</b> {t('nobodyText')}</p>}
      </Part>
    </Sun>
  );
}

function Tile({ one, bind, onRemove }: { one: Recommendation; bind: object; onRemove?(): void }) {
  const t = useT(copy);
  const w = useWords();
  const { venue, mutual, refused, shown, district } = one;
  return (
    <div className="po-tile" {...barwa(venue)} {...bind}>
      <span className="po-window" aria-hidden="true"><Okno photo={venue.cover} kind={venue.kind} hue={venue} size={104} tall={1.14} /></span>
      <b>{venue.name}</b>
      <small>{refused ? t('refusedByThem') : !shown ? t('hidden') : mutual ? t('mutual') : district ?? w.venueKinds[venue.kind]}</small>
      {onRemove ? <button type="button" className="po-off" data-press="" aria-label={`${t('remove')}: ${venue.name}`} onPointerDown={(event) => event.stopPropagation()} onClick={onRemove}><Icon name="close" size={17} weight={2.6} /></button> : null}
    </div>
  );
}

function Their({ one, venueId, owner, busy, full, onBack }: { one: Recommendation; venueId: Id; owner: boolean; busy: boolean; full: boolean; onBack(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const refuse = useMutation('biz.recommend.refuse', { onError: (error) => say(describeError(error).title, { urgent: true }) });
  const { venue, mutual, refused, since } = one;
  const turn = async (next: boolean) => {
    const done = await refuse.run({ venueId, otherId: venue.id, refused: next });
    if (!done.ok) return;
    feel(next ? 'cofnij' : 'zgoda');
    if (next) say(t('noDone'), { undo: () => void refuse.run({ venueId, otherId: venue.id, refused: false }) });
  };
  return (
    <div className="po-their" {...barwa(venue)}>
      <div><ZnakLokalu venue={venue} size={52} /><span><b>{venue.name}</b><small>{mutual ? t('mutual') : t('since', { date: f.date(since, 'short') })}</small></span></div>
      {owner ? (
        <div>
          {!mutual && !refused && !full ? <Button size="small" busy={busy} onPress={onBack}>{t('back')}</Button> : null}
          <TextButton disabled={refuse.busy} onPress={() => void turn(!refused)}>{t(refused ? 'yes' : 'no')}</TextButton>
        </div>
      ) : null}
    </div>
  );
}
