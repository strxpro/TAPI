import { useState } from 'react';
import { data, useMutation, useProblem, useQuery } from '../../api';
import { makeLink } from '../../api/contract';
import { copyText, shareImage } from '../../feel/bridge';
import { useT } from '../../i18n/core';
import { Button, feel, Hold, Line, Qr, say, Segments, SheetHead, Wait } from '../../kit';
import { useVenueId } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { Trouble } from '../wyniki/Trouble';
import { copy } from './copy';
import './stojak.css';
import { printOf, type Paper } from './print';

export default function Code({ params: { standId } }: SheetProps<'stand-code'>) {
  const t = useT(copy);
  const venueId = useVenueId() ?? '';
  const on = { enabled: venueId !== '' };
  const list = useQuery('biz.stands.list', { venueId }, on);
  const venue = useQuery('biz.venue.get', { venueId }, on);
  const [drawing, setDrawing] = useState(false);
  const [paper, setPaper] = useState<Paper>('a6');
  const replace = useMutation('biz.stands.replaceCode', {
    onSuccess: () => {
      feel('zgoda');
      say(t('replaced'), { tone: 'yes' });
    },
  });
  const problem = useProblem(replace.error, data.serverNow());
  if (list.status === 'error') return <Trouble error={list.error} onAgain={list.refetch} />;
  if (!list.data) return <Wait blocks={[3, 0.6]} />;
  const stand = list.data.stands.find(({ id }) => id === standId);
  if (!stand) return <SheetHead title={t('gone')} />;

  const link = makeLink('stand', stand.code);
  const send = async () => {
    if (drawing) return;
    setDrawing(true);
    try {
      await shareImage(await printOf({ venue: venue.data?.name ?? 'TAPI', link, code: stand.code, hint: t('printHint'), paper }), `TAPI-${stand.code}-${paper.toUpperCase()}`, venue.data?.name);
      feel('zatrzask');
    } catch {
      say(t('picture'), { urgent: true });
    }
    setDrawing(false);
  };
  const copyIt = async () => {
    try {
      await copyText(link);
      say(t('copied'));
    } catch {
      say(link);
    }
  };

  return (
    <div className="b-form">
      <SheetHead title={t(stand.type === 'qr' ? 'yours' : stand.type === 'sticker' ? 'stickers' : 'ours')} />
      <figure className="bs-print">
        <Qr value={link} size={232} />
        <figcaption key={stand.code} aria-label={stand.code.split('').join(' ')} className="k-quick">{stand.code}</figcaption>
      </figure>
      <Segments label={t('paper')} value={paper} onChange={setPaper} options={[{ id: 'a6', name: t('a6') }, { id: 'a5', name: t('a5') }]} />
      <Button icon="download" busy={drawing} label={t('shareSay')} onPress={() => void send()}>{t('share')}</Button>
      <Line><Button look="quiet" icon="share" onPress={() => void copyIt()}>{t('copyLink')}</Button></Line>
      {stand.type === 'qr' ? (
        <div className="bs-replace">
          <Hold tone="card" height={56} pad="0 20px" label={t('replaceSay')} busy={replace.busy} onDone={() => void replace.run({ venueId, standId })}><span className="b-hold">{t('replace')}</span></Hold>
          <p className="b-hint b-mid">{t('replaceHold')}</p>
        </div>
      ) : <p className="b-hint">{t('fixed')}</p>}
      {problem ? <p className="b-wrong" role="alert">{problem.title}. {problem.body}</p> : null}
    </div>
  );
}
