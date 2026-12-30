import { useState } from 'react';
import { data, useMutation, useProblem, useQuery } from '../../api';
import { makeLink } from '../../api/contract';
import { copyText, shareImage } from '../../feel/bridge';
import { useT } from '../../i18n/core';
import { Block, Button, feel, Hold, Qr, say, Text, TextButton, Wait, Word } from '../../kit';
import { useVenueId } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { Trouble } from '../wyniki/Trouble';
import { copy } from './copy';
import { printOf } from './print';

export default function Code({ params: { standId } }: SheetProps<'stand-code'>) {
  const t = useT(copy);
  const venueId = useVenueId() ?? '';
  const on = { enabled: venueId !== '' };
  const list = useQuery('biz.stands.list', { venueId }, on);
  const venue = useQuery('biz.venue.get', { venueId }, on);
  const [drawing, setDrawing] = useState(false);
  const replace = useMutation('biz.stands.replaceCode', {
    onSuccess: () => {
      feel('zgoda');
      say(t('replaced'), { tone: 'yes' });
    },
  });
  const problem = useProblem(replace.error, data.serverNow());
  if (list.status === 'error') return <Trouble error={list.error} height={360} onAgain={list.refetch} />;
  if (!list.data) return <Wait blocks={[1]} height={420} />;
  const stand = list.data.stands.find(({ id }) => id === standId);
  if (!stand) return <Text style={{ padding: '26px 80px 26px 18px' }} as="h2">{t('gone')}</Text>;

  const link = makeLink('stand', stand.code);
  const send = async () => {
    if (drawing) return;
    setDrawing(true);
    try {
      await shareImage(await printOf({ venue: venue.data?.name ?? 'TAPI', link, code: stand.code, hint: t('printHint') }), `TAPI-${stand.code}`, venue.data?.name);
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--gap)' }}>
      <Block tone="number" height={400} pad="18px 20px 18px">
        <Word key={stand.code} heading={2} lines={1} valign="middle" label={stand.code.split('').join(' ')} style={{ marginRight: 62 }}>{stand.code}</Word>
        <div style={{ flex: 'none', display: 'grid', placeItems: 'center', marginTop: 12 }}><Qr value={link} size={286} /></div>
      </Block>
      <Button tone="yes" busy={drawing} label={t('shareSay')} onPress={() => void send()}>{t('share')}</Button>
      <div className="k-text k-small" style={{ textAlign: 'center' }}><TextButton onPress={() => void copyIt()}>{t('copyLink')}</TextButton></div>
      {stand.type === 'qr' ? (
        <Hold tone="block" height={124} label={t('replaceSay')} busy={replace.busy} onDone={() => void replace.run({ venueId, standId })} pad="16px 22px 16px">
          <Word valign="middle" lines={1}>{t('replace')}</Word>
          <Text kind="small" style={{ marginTop: 8 }}>{t('replaceHold')}</Text>
        </Hold>
      ) : <Text kind="small" style={{ padding: '4px 16px 14px' }}>{t('fixed')}</Text>}
      {problem ? <div role="alert" style={{ padding: '6px 16px 12px' }}><Text kind="small">{problem.title}. {problem.body}</Text></div> : null}
    </div>
  );
}
