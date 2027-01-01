/** One line of the conversation. The engine gives the same `item` until something in it changes, so only that one is drawn again. */
import { memo, useState, type ComponentProps, type CSSProperties, type ReactNode } from 'react';
import type { TalkContent, TalkMessage, TalkQuote } from '../../api/contract';
import { mentionsIn, tally, useMedia, useProblem, wordsOf, type TalkItem } from '../../api';
import { REACTIONS } from '../../config/business';
import { open } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { feel, Icon, Photo } from '../../kit';
import { barwa } from '../../theme';
import { useActs } from './acts';
import { BookingTile, EtaCard, EventTile, HereCard, OfferTile, PlanTile, Sticker, VenueCard } from './cards';
import { copy } from './copy';
import { Glyph, REACTION_GLYPH } from './glyphs';
import { REACTION_HUE } from './look';
import { firstName, lengthOf, serverNow, Twarz, Twarze, useWords } from './parts';
import { DrawCard, PollCard } from './poll';
import { VoiceBubble } from './voice';

/** These stand on the ground of the conversation by themselves, without a bubble around them. */
const BARE = new Set<TalkContent['type']>(['venue', 'plan', 'event', 'offer', 'booking', 'sticker', 'photo']);

export interface BubbleProps {
  item: TalkItem;
  /** Drawn after the screen had been opened: it comes in. */
  fresh: boolean;
}

export const Bubble = memo(function Bubble({ item, fresh }: BubbleProps) {
  const t = useT(copy);
  const f = useFormat();
  const acts = useActs();
  const { message, state, above, below } = item;
  const { author, me, content, reactions } = message;
  const day = item.day ? <p className="t-day"><span>{f.day(item.day, { now: serverNow() })}</span></p> : null;
  const line = item.firstNew ? <p className="t-new"><span>{t('new')}</span></p> : null;
  if (content.type === 'info') return <li className="t-row" data-key={item.key} data-no={message.no} data-info="">{day}{line}<Info message={message} content={content} /></li>;
  const name = firstName(author.name || t('someone'));
  const readers = item.readBy.flatMap((id) => acts.people.get(id) ?? []);
  const bare = BARE.has(content.type);
  const jumbo = content.type === 'text' && /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\u200d|\ufe0f|\s){1,8}$/u.test(content.text);
  const said = wordsOf(content, f.locale) ?? t('photo');
  return (
    <li className="t-row" data-key={item.key} data-no={message.no} data-id={state === 'sent' ? message.id : undefined} data-me={me || undefined} data-above={above || undefined} data-below={below || undefined} data-state={state} data-fresh={fresh || undefined} data-some={reactions.length ? '' : undefined}>
      {day}{line}
      <div className="t-line">
        {me || acts.pair ? null : <span className="t-face">{below ? null : <Twarz who={author} size={30} />}</span>}
        <div className="t-body" {...barwa(me ? acts.mine : { id: author.id })}>
          {!me && !acts.pair && !above ? <b className="t-name">{name}</b> : null}
          {message.forwarded ? <small className="t-fwd"><Glyph name="forward" size={14} />{t('forwarded')}</small> : null}
          <div
            className="t-bubble" data-bubble="" data-type={content.type} data-bare={bare || jumbo || undefined} data-jumbo={jumbo || undefined} data-effect={message.effect ?? undefined} tabIndex={0} role="group"
            aria-label={`${me ? t('you') : name}: ${said}`}
          >
            {message.reply ? <Quote quote={message.reply} /> : null}
            <Content item={item} />
          </div>
          {reactions.length ? (
            <button type="button" className="t-reacts" data-press="" aria-label={tally(reactions).map(({ key, count, names }) => `${f.pick(REACTIONS[key])}: ${count}. ${names.join(', ')}`).join('; ')} onClick={() => { feel('dotyk'); acts.who(message); }}>
              {tally(reactions).map(({ key, count, mine }) => <span key={key} data-mine={mine || undefined} {...barwa(REACTION_HUE[key])}><Glyph name={REACTION_GLYPH[key]} size={15} weight={2.6} />{count > 1 ? <b>{count}</b> : null}</span>)}
            </button>
          ) : null}
        </div>
        <i className="t-back" aria-hidden="true"><Glyph name="reply" size={19} /></i>
      </div>
      {state === 'failed' ? <Failed item={item} /> : !below || state === 'waiting' || message.editedAt ? (
        <div className="t-low">
          <small className="t-meta">{[state === 'waiting' ? null : f.time(message.at), message.editedAt ? t('edited') : null].filter(Boolean).join(', ')}{state === 'waiting' ? <><Icon name="clock" size={12} weight={2.4} />{t('sending')}</> : null}</small>
          <Readers people={readers} />
        </div>
      ) : <Readers people={readers} />}
    </li>
  );
});

/** In the middle of a group they stand beside the bubble and take no room: somebody reads on and nothing moves. */
function Readers({ people }: { people: ComponentProps<typeof Twarze>['people'] }) {
  const t = useT(copy);
  return people.length ? <span className="t-read" role="img" aria-label={t('readBy', { names: people.map((one) => firstName(one.name)).join(', ') })}><Twarze people={people} size={20} max={3} /></span> : null;
}

function Failed({ item }: { item: TalkItem }) {
  const t = useT(copy);
  const acts = useActs();
  const problem = useProblem(item.error, serverNow());
  return (
    <div className="t-failed" role="alert">
      <small><Icon name="warning" size={14} weight={2.4} />{problem?.title ?? t('failed')}</small>
      <button type="button" data-press="" onClick={() => { feel('dotyk'); acts.again(item.key); }}>{t('again')}</button>
      <button type="button" data-press="" onClick={() => { feel('cofnij'); acts.drop(item.key); }}>{t('drop')}</button>
    </div>
  );
}

export function Quote({ quote, onPress }: { quote: TalkQuote; onPress?: () => void }) {
  const t = useT(copy);
  const acts = useActs();
  const words = useWords();
  const text = quote.type === 'removed' ? t('removed') : (quote.text ?? (quote.photo ? t('photo') : words.done.removed));
  return (
    <button type="button" className="t-quote" data-press="" {...barwa(quote.author.id === acts.me ? acts.mine : { id: quote.author.id })} onClick={() => { feel('dotyk'); if (onPress) onPress(); else acts.jump(quote.id); }}>
      <span><b>{quote.author.id === acts.me ? t('you') : firstName(quote.author.name || t('someone'))}</b><span>{text}</span></span>
      {quote.photo ? <Photo photo={quote.photo} size={38} radius={8} /> : null}
    </button>
  );
}

function Content({ item }: { item: TalkItem }): ReactNode {
  const t = useT(copy);
  const { message, state } = item;
  const { content, author, me } = message;
  switch (content.type) {
    case 'text':
      return message.effect === 'whisper' && !me ? <Whisper key={message.id}><Words message={message} text={content.text} /></Whisper> : <p><Words message={message} text={content.text} /></p>;
    case 'photo':
      return <PhotoBubble item={item} photo={content.photo} text={content.text} />;
    case 'voice':
      return <VoiceBubble id={item.key} voice={content.voice} file={item.file} />;
    case 'venue':
      return <VenueCard venue={content.venue} />;
    case 'plan':
      return <PlanTile plan={content.plan} />;
    case 'event':
      return <EventTile event={content.event} />;
    case 'offer':
      return <OfferTile offer={content.offer} />;
    case 'booking':
      return <BookingTile booking={content.booking} />;
    case 'poll':
      return <PollCard id={message.id} poll={content.poll} />;
    case 'draw':
      return <DrawCard id={message.id} draw={content.draw} />;
    case 'eta':
      return <EtaCard messageId={message.id} at={message.at} eta={content.eta} author={author} me={me && state === 'sent'} />;
    case 'here':
      return <HereCard here={content.here} author={author} me={me} />;
    case 'sticker':
      return <Sticker sticker={content.sticker} />;
    case 'moment':
      return <MomentBubble content={content} />;
    case 'removed':
      return <p className="t-gone">{t(content.by === 'tapi' ? 'removedTapi' : 'removed')}</p>;
    default:
      return <p className="t-gone">{t('unknown')}</p>;
  }
}

const LINK = /(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]])/;
/** The words with the names of people and with addresses that open. */
export function Words({ message, text }: { message: Pick<TalkMessage, 'mentions'>; text: string }) {
  const acts = useActs();
  return mentionsIn(text, message.mentions).map((part, i) => part.personId ? <b key={i} className="t-at" data-mine={part.personId === acts.me || undefined}>{part.text}</b>
    : part.text.split(LINK).map((bit, j) => (j % 2 ? <button key={`${i}.${j}`} type="button" className="t-link" onClick={() => { feel('dotyk'); void open.url(bit, true); }}>{bit.replace(/^https?:\/\/(www\.)?/, '')}</button> : bit)));
}

/** Whispered: the words lie under a mist until somebody touches it. */
function Whisper({ children }: { children: ReactNode }) {
  const t = useT(copy);
  const [read, setRead] = useState(false);
  return (
    <button type="button" className="t-whisper" data-read={read || undefined} aria-label={read ? undefined : t('reveal')} aria-expanded={read} onClick={() => { if (!read) feel('mgla'); setRead(true); }}>
      <span aria-hidden={!read || undefined}>{children}</span>{read ? null : <i aria-hidden="true"><Glyph name="whisper" size={24} /></i>}
    </button>
  );
}

function PhotoBubble({ item, photo, text }: { item: TalkItem; photo: Extract<TalkContent, { type: 'photo' }>['photo']; text: string | null }) {
  const t = useT(copy);
  const acts = useActs();
  const media = useMedia(item.file ? null : photo.ref);
  const url = item.file ?? media.url;
  const shape = Math.min(1.7, Math.max(0.72, photo.width / Math.max(1, photo.height)));
  return (
    <span className="t-photo" style={{ '--shape': shape, '--dye': photo.color } as CSSProperties}>
      <button type="button" data-press="" aria-label={t('openPhoto')} disabled={item.state !== 'sent'} onClick={() => { feel('rosnie'); acts.look(item.message.id); }}>
        {url ? <img src={url} alt={text ?? ''} decoding="async" draggable={false} /> : media.error ? <small>{t('noPhotoLoad')}</small> : null}
      </button>
      {text ? <span className="t-caption"><Words message={item.message} text={text} /></span> : null}
    </span>
  );
}

function MomentBubble({ content }: { content: Extract<TalkContent, { type: 'moment' }> }) {
  const t = useT(copy);
  const f = useFormat();
  const { moment, text, reaction } = content;
  return (
    <div className="t-moment">
      <span className="t-moment-pic">
        {moment.photo ? <Photo photo={moment.photo} radius={0} style={{ width: '100%', height: '100%' }} /> : <span>{moment.text}</span>}
        {reaction ? <i {...barwa(REACTION_HUE[reaction])}><Glyph name={REACTION_GLYPH[reaction]} size={18} weight={2.6} /></i> : null}
      </span>
      <span><small>{moment.gone ? t('storyGone') : t(reaction ? 'storyReact' : 'storyReply')}</small>{text ? <p>{text}</p> : reaction ? <p>{f.pick(REACTIONS[reaction])}</p> : null}</span>
    </div>
  );
}

function Info({ message: { author, me }, content }: { message: TalkMessage; content: Extract<TalkContent, { type: 'info' }> }) {
  const t = useT(copy);
  const { crew } = useActs();
  useLocale();
  const name = firstName(author.name || t('someone'));
  const person = firstName(content.person?.name || t('someone'));
  const venue = content.venue?.name ?? '';
  const text = content.text ?? '';
  const said: Record<typeof content.info, string> = {
    created: crew ? (me ? t('iFounded') : t('founded', { name })) : me ? t('iCreated') : t('created', { name }), joined: me ? t('iJoined') : t('joined', { name }), added: me ? t('iAdded', { person }) : t('added', { name, person }), left: me ? t('iLeft') : t('infoLeft', { name }),
    removed: me ? t('iTookOut', { person }) : t('tookOut', { name, person }), renamed: me ? t('iRenamed', { text }) : t('renamed', { name, text }), picture: me ? t('iNewPicture') : t('newPicture', { name }), theme: me ? t('iNewTheme') : t('newTheme', { name }),
    pinned: me ? t('iPinnedInfo') : t('pinnedInfo', { name }), voted: me ? t('iVotedInfo', { venue }) : t('votedInfo', { name, venue }), photo: me ? t('iPhotoInfo') : t('photoInfo', { name }),
  };
  return <p className="t-info">{said[content.info] ?? t('unknown')}</p>;
}
export { lengthOf };
