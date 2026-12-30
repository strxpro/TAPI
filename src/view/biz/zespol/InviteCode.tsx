import { makeLink } from '../../api/contract';
import { data, describeError, useMutation, useQuery } from '../../api';
import { copyText, share } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Empty, feel, Line, Qr, say, SheetHead, TextButton, Wait } from '../../kit';
import '../lokal/common.css';
import type { SheetProps } from '../../shell/sheets';
import { useHere } from '../dzis/venue';
import { copy } from './copy';
import './zespol.css';

/** The code as big as the phone lets it be: read across a bar, scanned, or sent. */
export default function InviteCode({ params, close }: SheetProps<'biz-invite'>) {
  const t = useT(copy);
  const f = useFormat();
  const words = glossary[useLocale()];
  const { id, venue } = useHere();
  const team = useQuery('biz.team.list', { venueId: id ?? '' }, { enabled: id !== null });
  const cancel = useMutation('biz.team.cancelInvite', { onError: (error) => say(describeError(error).title) });
  if (!id || team.status === 'loading') return <Wait blocks={[3, 0.6]} />;
  const invite = team.data?.invites.find((one) => one.id === params.inviteId);
  if (!invite) return <Empty title={t('goneCode')} next={{ name: words.buttons.close, onPress: () => close() }} />;
  const { code, role } = invite;
  const link = makeLink('team', code);
  const send = async () => {
    const sent = await share({ text: t('text', { venue: venue?.name ?? '', code }), url: link }).catch(() => null);
    if (sent?.shared) feel('zgoda');
  };
  return (
    <div className="b-form">
      <SheetHead eyebrow={words.role[role]} title={t('codeTitle')} sub={t('works', { date: f.date(invite.expiresAt, 'long', { now: data.serverNow() }) })} />
      <div className="zs-ticket">
        <Qr value={link} size={176} label={t('code', { code })} />
        <p className="zs-code" role="img" aria-label={t('code', { code: [...code].join(' ') })}>{code.replace(/(.{4})/, '$1 ')}</p>
      </div>
      <Line>
        <Button look="quiet" onPress={() => void copyText(link).then(() => { feel('zatrzask'); say(t('copied')); }, () => say(link))}>{t('copy')}</Button>
        <Button icon="share" grow={1.6} onPress={() => void send()}>{t('share')}</Button>
      </Line>
      <div className="b-center">
        <TextButton disabled={cancel.busy} onPress={() => void cancel.run({ venueId: id, inviteId: invite.id }).then(({ ok }) => {
          if (!ok) return;
          say(t('cancelled'));
          close();
        })}>{t('cancelCode')}</TextButton>
      </div>
    </div>
  );
}
