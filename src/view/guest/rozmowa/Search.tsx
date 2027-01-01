/** Words in one conversation. The server looks through all of it; a result takes you to its place. */
import { useEffect, useState } from 'react';
import { highlight, usePages, wordsOf } from '../../api';
import { TALK } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Empty, feel, Icon, SearchField, SheetHead, Wait } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { barwa } from '../../theme';
import { copy } from './copy';
import { firstName, Lista, serverNow, Trouble, Twarz } from './parts';
import './talk.css';

export default function Search({ params: { talkId }, close }: SheetProps<'talk-search'>) {
  const t = useT(copy);
  const f = useFormat();
  const [typed, setTyped] = useState('');
  const [text, setText] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setText(typed.trim()), 220);
    return () => clearTimeout(timer);
  }, [typed]);
  const ready = text.length >= TALK.searchMin;
  const found = usePages('talks.search', { talkId, text }, { enabled: ready, keepPrevious: true });
  const rows = ready ? (found.data?.items ?? []) : [];
  return (
    <Lista className="t-search">
      <SheetHead title={t('searchIn')} onClose={() => close()} />
      <SearchField autoFocus label={t('searchIn')} clearLabel={t('close')} value={typed} onChange={setTyped} enterKeyHint="search" autoComplete="off" />
      {!ready ? <p className="t-note">{t('searchHint')}</p>
        : found.status === 'loading' ? <Wait rows={4} />
          : found.status === 'error' ? <Trouble error={found.error} onAgain={() => void found.refetch()} />
            : rows.length ? (
              <div className="t-rows">
                {rows.map(({ id, author, me, at, content }) => (
                  <button key={id} type="button" className="t-found" data-press="" {...barwa({ id: author.id })} onClick={() => { feel('dotyk'); close({ messageId: id }); }}>
                    <Twarz who={author} size={38} />
                    <span><small><b>{me ? t('you') : firstName(author.name || t('someone'))}</b> {f.moment(at, { now: serverNow() })}</small><span>{highlight(wordsOf(content, f.locale) ?? t('photo'), text).map((part, i) => (part.hit ? <mark key={i}>{part.text}</mark> : part.text))}</span></span>
                  </button>
                ))}
              </div>
            ) : <Empty icon="search" title={t('noResults')}>{t('noResultsText')}</Empty>}
      {ready && found.hasMore ? <button type="button" className="t-morebtn" data-press="" disabled={found.loadingMore} onClick={() => { feel('dotyk'); void found.loadMore(); }}>{t('more')}<Icon name="down" size={16} weight={2.4} /></button> : null}
    </Lista>
  );
}
