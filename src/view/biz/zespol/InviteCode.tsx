import { makeLink } from '../../api/contract';
import { data, describeError, useMutation, useQuery } from '../../api';
import { copyText, share } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Empty, feel, Line, Qr, say, Stack, Text, Wait, Word } from '../../kit';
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
  if (!id || team.status === 'loading') return <Wait blocks={[1, 1.6]} height={420} />;
  const invite = team.data?.invites.find((one) => one.id === params.inviteId);
  if (!invite) return <Empty height={280} title={t('goneCode')} next={{ name: words.buttons.close, onPress: () => close() }} />;
  const { code, role } = invite;
  const link = makeLink('team', code);
  const send = async () => {
    const sent = await share({ text: t('text', { venue: venue?.name ?? '', code }), url: link }).catch(() => null);
    if (sent?.shared) feel('zgoda');
  };
  return (
    <Stack>
      <Text as="h2" style={{ padding: '18px 74px 10px 16px' }}>{words.role[role]}</Text>
      <div className="zs-code" role="img" aria-label={t('code', { code: [...code].join(' ') })}>
        {[...code].map((letter, i) => <span key={i} data-tone="card"><Word align="middle" valign="middle" tall>{letter}</Word></span>)}
      </div>
      <div style={{ alignSelf: 'center', padding: 8 }}><Qr value={link} size={176} label={t('code', { code })} /></div>
      <Text kind="small" align="middle">{t('works', { date: f.date(invite.expiresAt, 'long', { now: data.serverNow() }) })}</Text>
      <Line height={96}>
        <Block onPress={() => void copyText(link).then(() => { feel('zatrzask'); say(t('copied')); })}><Word align="middle" valign="middle">{t('copy')}</Word></Block>
        <Block tone="action" grow={1.4} onPress={() => void send()}><Word align="middle" valign="middle">{t('share')}</Word></Block>
      </Line>
      <Block
        height={64}
        radius={30}
        pad="12px 18px"
        disabled={cancel.busy}
        onPress={() => void cancel.run({ venueId: id, inviteId: invite.id }).then(({ ok }) => {
          if (!ok) return;
          say(t('cancelled'));
          close();
        })}
      >
        <Word align="middle" valign="middle">{t('cancelCode')}</Word>
      </Block>
    </Stack>
  );
}
