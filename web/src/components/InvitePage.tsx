import type { ReactNode } from 'react';
import { cleanCode, type InvitePreview, type Locale, type TalkPreview } from '@tapi/api/contract';
import { CITY } from '@tapi/config/business';
import { links as copy } from '@/copy/links';
import { openInApp } from '@/lib/appLink';
import { attempt, data } from '@/lib/data';
import { dateTime } from '@/lib/format';
import { fill, localePath } from '@/lib/i18n';
import s from '@/styles/site.module.css';
import { webApp } from '@/lib/env';
import { Lead, Note } from './Note';

type Invite = InvitePreview | ({ kind: 'crew' } & TalkPreview);
type Kind = Invite['kind'];

/** The link of a crew belongs to its conversation, the other three are invitations. */
const read = async (kind: Kind, code: string): Promise<Invite> =>
  kind === 'crew' ? { kind, ...(await data.read('talks.preview', { code })) } : data.read('invites.preview', { kind, code });

function words(invite: Invite, locale: Locale): { title: string; body: ReactNode } {
  const t = copy[locale];
  if (invite.kind === 'friend') return { title: fill(t.friend.title, { name: invite.name }), body: <p>{fill(t.friend.body, { name: invite.name })}</p> };
  if (invite.kind === 'team') {
    return {
      title: fill(t.team.title, { venue: invite.venue.name }),
      body: <><p>{t.team.role[invite.role]}</p><p>{t.team.body}</p></>,
    };
  }
  if (invite.kind === 'crew') {
    return {
      title: fill(t.crew.title, { name: invite.host, crew: invite.name }),
      body: (
        <>
          <dl className={s.facts}><div><dt>{t.room.people}</dt><dd>{invite.members}</dd></div></dl>
          <p>{t.crew.body}</p>
        </>
      ),
    };
  }
  return {
    title: fill(t.room.title, { name: invite.host }),
    body: (
      <>
        <dl className={s.facts}>
          <div><dt>{t.room.what}</dt><dd>{invite.room}</dd></div>
          <div><dt>{t.room.when}</dt><dd><time dateTime={invite.startsAt}>{dateTime(invite.startsAt, locale, CITY.timezone)}</time></dd></div>
          <div><dt>{t.room.people}</dt><dd>{invite.members}</dd></div>
        </dl>
        <p>{t.room.body}</p>
      </>
    ),
  };
}

/** A shared invitation on a phone without the app. It shows who invites and to what, joining happens in the app. */
export async function InvitePage({ kind, code: typed, locale }: { kind: Kind; code: string; locale: Locale }) {
  const t = copy[locale];
  const code = cleanCode(typed);
  const answer = await attempt(read(kind, code));
  if (!answer.ok) {
    const gone = answer.code === 'not_found' || answer.code === 'expired';
    const note = gone ? t.unknown : answer.code === 'limit' ? t.limit : t.failed;
    return <Note {...note}><a className={`${s.button} ${s.quiet}`} href={localePath(locale, '/')}>{t.home}</a></Note>;
  }
  const { title, body } = words(answer.value, locale);
  return (
    <div className={s.page}>
      <Lead title={title}>
        {body}
        <p className={s.row}>
          <a className={s.button} href={await openInApp(kind, code, locale)}>{t.open}</a>
          {!webApp && <a className={`${s.button} ${s.quiet}`} href={localePath(locale, '/pobierz')}>{t.get}</a>}
        </p>
        <p>{fill(t.code, { code })}. {t.codeHelp}</p>
      </Lead>
    </div>
  );
}
