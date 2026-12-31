/** Small things every screen and sheet of the conversation uses. */
import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { makeLink, type Id, type Person as Somebody, type Talk, type TalkCard, type TalkKind, type TalkSign, type TalkTheme } from '../../api/contract';
import { data, isApiError, requireSession, useProblem, useSession, type ApiError } from '../../api';
import { copyText, share } from '../../feel/bridge';
import { useLocale, useT } from '../../i18n/core';
import { glossary, type Glossary } from '../../i18n/glossary';
import { feel, Offline, Person, Photo, PIN, pinPath, Problem, say } from '../../kit';
import { barwa } from '../../theme';
import { copy } from './copy';
import { Glyph, SIGN_GLYPH } from './glyphs';
import { THEME_HUE } from './look';

export const useWords = (): Glossary => glossary[useLocale()];
export const firstName = (name: string): string => name.trim().split(/\s+/)[0] || name;
export const serverNow = (): number => data.serverNow();
/** „0:12” */
export const lengthOf = (seconds: number): string => `${Math.floor(Math.round(seconds) / 60)}:${String(Math.round(seconds) % 60).padStart(2, '0')}`;
export const useMyId = (): Id => useSession()?.me?.id ?? '';

const NOBODY: Somebody = { id: '', name: '', avatar: null };
export function useMeAsPerson(): Somebody {
  const me = useSession()?.me;
  return useMemo(() => (me ? { id: me.id, name: me.name, avatar: me.avatar } : NOBODY), [me]);
}

/** A person is a pin, like everything that stands somewhere. */
export function Twarz({ who, size = 32, rim = false, style }: { who: Pick<Somebody, 'id' | 'name' | 'avatar'>; size?: number; rim?: boolean; style?: CSSProperties }) {
  return (
    <span className="t-pin" data-rim={rim || undefined} style={{ width: size, height: size * PIN, ...style }}>
      {rim ? <i style={{ width: size + 5, height: (size + 5) * PIN, clipPath: `path('${pinPath(size + 5)}')` }} /> : null}
      <span style={{ clipPath: `path('${pinPath(size)}')` }}><Person name={who.name} id={who.id} avatar={who.avatar} size={Math.ceil(size * PIN)} silent /></span>
    </span>
  );
}
/** Faces one over another: too small for two letters, so everybody gets one. The rim is `--rim`, the colour they lie on. */
export const Twarze = ({ people, size = 22, max = 4 }: { people: readonly Pick<Somebody, 'id' | 'name' | 'avatar'>[]; size?: number; max?: number }) => (
  <span className="t-faces" aria-hidden="true" style={{ '--face': `${size}px` } as CSSProperties}>{people.slice(0, max).map((one) => <Twarz key={one.id} who={size < 40 ? { ...one, name: firstName(one.name) } : one} size={size} rim />)}</span>
);

type OfTalk = Pick<TalkCard, 'kind' | 'theme' | 'name'> & { picture?: TalkCard['picture']; sign?: TalkSign | null; faces?: readonly Somebody[] };
/** The sign of a conversation: a photo, the face of the other person, or a drawing on its colour. */
export function ZnakRozmowy({ talk, size = 46 }: { talk: OfTalk; size?: number }) {
  const inside: ReactNode = talk.picture ? <Photo photo={talk.picture} radius={0} style={{ width: '100%', height: '100%' }} />
    : talk.kind === 'pair' && talk.faces?.[0] ? <Person name={talk.name} id={talk.faces[0].id} avatar={talk.faces[0].avatar} size={Math.ceil(size * PIN)} silent />
      : <span className="t-sign"><Glyph name={SIGN_GLYPH[talk.sign ?? (talk.kind === 'evening' ? 'moon' : 'cup')]} size={size * 0.5} weight={2.2} /></span>;
  return (
    <span className="t-pin" data-rim="" aria-hidden="true" {...barwa(THEME_HUE[talk.theme])} style={{ width: size, height: size * PIN }}>
      <span style={{ clipPath: `path('${pinPath(size)}')` }}>{inside}</span>
    </span>
  );
}
export const kindName = (kind: TalkKind): 'crew' | 'evening' | 'pair' => kind;
export const hueOf = (theme: TalkTheme): number => THEME_HUE[theme];

/** The first answer did not come: offline and broken look different, and both have a way on. */
export function Trouble({ error, onAgain }: { error: ApiError | null; onAgain(): void }) {
  const problem = useProblem(error);
  const words = useWords();
  const account = isApiError(error, 'not_signed_in') || (isApiError(error, 'not_allowed') && error.details.reason === 'terms');
  if (isApiError(error, 'offline')) return <Offline onAgain={onAgain} />;
  if (account) return <Problem title={problem?.title ?? ''} next={{ name: words.buttons.signIn, onPress: () => void requireSession(async () => onAgain(), 'crew') }}>{problem?.body}</Problem>;
  return <Problem onAgain={onAgain} {...(problem && { title: problem.title })}>{problem?.body}</Problem>;
}

/** Why it did not go through, under the thing that tried. */
export function Odmowa({ error }: { error: ApiError | null }) {
  const problem = useProblem(error, serverNow());
  return problem ? <p className="t-refusal" role="alert"><b>{problem.title}</b> {problem.body}</p> : null;
}

/** The share sheet of the phone; where there is none the link lands on the clipboard and we say so. */
export function useShare(): (text: string, url: string) => Promise<void> {
  const t = useT(copy);
  return async (text, url) => {
    try {
      const { shared } = await share({ text, url });
      if (shared) feel('zgoda');
    } catch {
      await copyIt(url, t('copied'));
    }
  };
}
export async function copyIt(text: string, copied: string): Promise<boolean> {
  try {
    await copyText(text);
    feel('klocek');
    say(copied);
    return true;
  } catch {
    feel('opor');
    return false;
  }
}

/** The body of a sheet: one column, one distance. */
export const Lista = ({ children, className = '' }: { children: ReactNode; className?: string }) => <div className={`t-leaf ${className}`}>{children}</div>;

/** The link into a conversation that has one. */
export const makeLinkOf = ({ kind, code }: Pick<Talk, 'kind' | 'code'>): string => (code ? makeLink(kind === 'evening' ? 'room' : 'crew', code) : '');
