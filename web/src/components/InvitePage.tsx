import type { ReactNode } from 'react';
import { cleanCode, type InvitePreview, type Locale } from '@tapi/api/contract';
import { CITY } from '@tapi/config/business';
import { links as copy } from '@/copy/links';
import { openInApp } from '@/lib/appLink';
import { attempt, data } from '@/lib/data';
import { dateTime } from '@/lib/format';
import { fill, localePath } from '@/lib/i18n';
import s from '@/styles/site.module.css';
import { Note } from './Note';

type Kind = InvitePreview['kind'];

function words(invite: InvitePreview, locale: Locale): { title: string; body: ReactNode } {
  const t = copy[locale];
  if (invite.kind === 'friend') return { title: fill(t.friend.title, { name: invite.name }), body: <p>{fill(t.friend.body, { name: invite.name })}</p> };
  if (invite.kind === 'team') {
    return {
      title: fill(t.team.title, { venue: invite.venue.name }),
      body: <><p>{t.team.role[invite.role]}</p><p>{t.team.body}</p></>,
    };
  }
  return {
    title: fill(t.room.title, { name: invite.host }),
    body: (
      <>
        <dl>
          <div><dt className={s.muted}>{t.room.what}</dt><dd>{invite.room}</dd></div>
          <div><dt className={s.muted}>{t.room.when}</dt><dd><time dateTime={invite.startsAt}>{dateTime(invite.startsAt, locale, CITY.timezone)}</time></dd></div>
          <div><dt className={s.muted}>{t.room.people}</dt><dd>{invite.members}</dd></div>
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
  const answer = await attempt(data.read('invites.preview', { kind, code }));
  if (!answer.ok) {
    const gone = answer.code === 'not_found' || answer.code === 'expired';
    const note = gone ? t.unknown : answer.code === 'limit' ? t.limit : t.failed;
    return <Note {...note}><a className={`${s.button} ${s.quiet}`} href={localePath(locale, '/')}>{t.home}</a></Note>;
  }
  const { title, body } = words(answer.value, locale);
  return (
    <div className={`${s.section} ${s.prose}`}>
      <h1>{title}</h1>
      <div className={s.stack}>{body}</div>
      <p className={s.row}>
        <a className={s.button} href={await openInApp(kind, code, locale)}>{t.open}</a>
        <a className={`${s.button} ${s.quiet}`} href={localePath(locale, '/pobierz')}>{t.get}</a>
      </p>
      <p>{fill(t.code, { code })}. <span className={s.muted}>{t.codeHelp}</span></p>
    </div>
  );
}
