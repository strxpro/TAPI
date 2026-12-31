/** Writing. On its own, so that a key does not draw the conversation again. The round button at the right is a microphone until there is something to send. */
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type Ref } from 'react';
import type { Permission } from '../../../bridge/protocol';
import type { Person, Talk, TalkEffect, TalkMention, TalkMessage } from '../../api/contract';
import { useOnline, useTalkDraft, wordsOf, type LocalDraft, type SendMore } from '../../api';
import { TALK, TALK_EFFECTS, TEXT } from '../../config/business';
import { boot, call, onBack, open } from '../../feel/bridge';
import { useRecorder, voiceWords, type VoiceEnd } from '../../feel/voice';
import { useFormat, useT } from '../../i18n/core';
import { feel, Icon, say } from '../../kit';
import { barwa } from '../../theme';
import { copy } from './copy';
import { EFFECT_GLYPH, Glyph } from './glyphs';
import { firstName, lengthOf, serverNow, Twarz } from './parts';
import type { AddStep } from './index';

const HOLD_MS = 320;
/** Let go after a pull this long and the recording is gone; up this far and the finger may rest. */
const AWAY = 78;
const FREE = 60;
const LIVE_BARS = 26;
const EFFECTS = Object.keys(TALK_EFFECTS) as TalkEffect[];
const EFFECT_HUE: Record<TalkEffect, number> = { loud: 92, whisper: 293, confetti: 156, hearts: 355, rain: 232 };
const COMING = [5, 15, 30] as const;

/** Whose names stand after an @ in this text. */
export function mentionsOf(text: string, people: readonly Person[]): TalkMention[] {
  const found = new Map<string, TalkMention>();
  for (const { id, name } of people) for (const word of [name, firstName(name)]) if (!found.has(id) && new RegExp(`(^|\\s)@${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'u').test(text)) found.set(id, { personId: id, name: word });
  return [...found.values()].slice(0, TALK.mentions);
}

export interface ComposerHandle {
  focus(): void;
}
export interface ComposerProps {
  ref?: Ref<ComposerHandle>;
  talk: Talk;
  reply: TalkMessage | null;
  edit: TalkMessage | null;
  /** The last word belongs to somebody else: a ready answer fits. */
  answerable: boolean;
  onPlain(): void;
  onSend(draft: LocalDraft, more?: SendMore): void;
  onEdit(message: TalkMessage, text: string, mentions: TalkMention[]): void;
  onAdd(step?: AddStep): void;
  onRecording(on: boolean): void;
}

export function Composer({ ref, talk, reply, edit, answerable, onPlain, onSend, onEdit, onAdd, onRecording }: ComposerProps) {
  const t = useT(copy);
  const f = useFormat();
  const online = useOnline();
  const [draft, writeDraft] = useTalkDraft(talk.id);
  const [fixed, setFixed] = useState('');
  const [caret, setCaret] = useState(0);
  const [fan, setFan] = useState(false);
  const [coming, setComing] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const text = edit ? fixed : draft;
  const write = edit ? setFixed : writeDraft;
  const others = talk.people.filter(({ me }) => !me);

  useLayoutEffect(() => {
    if (edit) setFixed(edit.content.type === 'text' ? edit.content.text : edit.content.type === 'photo' ? (edit.content.text ?? '') : '');
  }, [edit]);
  useEffect(() => {
    if (reply || edit) field.current?.focus();
  }, [reply, edit]);
  useImperativeHandle(ref, () => ({ focus: () => field.current?.focus() }), []);
  // As tall as the words, up to five lines.
  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = '0';
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);

  /* ─── a name after @ ─── */
  const typed = /(?:^|\s)@([\p{L}\d]*)$/u.exec(text.slice(0, caret))?.[1];
  const names = typed === undefined || talk.kind === 'pair' ? [] : others.filter(({ name }) => name.toLocaleLowerCase().split(/\s+/).some((word) => word.startsWith(typed.toLocaleLowerCase()))).slice(0, 8);
  const name = (words: string[]) => {
    const from = caret - (typed?.length ?? 0) - 1;
    const put = `${words.map((word) => `@${word}`).join(' ')} `;
    write(`${text.slice(0, from)}${put}${text.slice(caret)}`.slice(0, TEXT.message));
    feel('wybor');
    const at = from + put.length;
    requestAnimationFrame(() => {
      field.current?.focus();
      field.current?.setSelectionRange(at, at);
      setCaret(at);
    });
  };

  const words = text.trim();
  const send = (effect?: TalkEffect) => {
    setFan(false);
    if (!words) return;
    const mentions = mentionsOf(words, others);
    if (edit) {
      onEdit(edit, words, mentions);
      setFixed('');
      return;
    }
    onSend({ type: 'text', text: words }, { ...(effect && { effect }), ...(mentions.length && { mentions }) });
    writeDraft('');
    setCaret(0);
  };

  /* ─── hold „send”: how loud should it be ─── */
  const press = useRef<{ timer: ReturnType<typeof setTimeout> | undefined; held: boolean }>({ timer: undefined, held: false });
  const holdSend = (event: ReactPointerEvent<HTMLButtonElement>) => {
    // The keyboard stays: the field never loses the caret to a button.
    event.preventDefault();
    if (edit || !words) return;
    press.current.held = false;
    press.current.timer = setTimeout(() => {
      press.current.held = true;
      feel('zatrzask');
      setFan(true);
    }, HOLD_MS);
    const up = (end: PointerEvent) => {
      clearTimeout(press.current.timer);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      const on = press.current.held && document.elementFromPoint(end.clientX, end.clientY)?.closest<HTMLElement>('[data-effect-key]');
      if (on && on.dataset.effectKey) send(on.dataset.effectKey as TalkEffect);
    };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };
  useEffect(() => (fan ? onBack(() => setFan(false)) : undefined), [fan]);

  /* ─── voice ─── */
  const [take, setTake] = useState<'hold' | 'free' | null>(null);
  const [cut, setCut] = useState<Extract<VoiceEnd, { status: 'recorded' }> | null>(null);
  const [why, setWhy] = useState(false);
  const [allowed, setAllowed] = useState<Permission | null>(null);
  const [far, setFar] = useState(false);
  const live = useRef<HTMLSpanElement>(null);
  const clock = useRef<HTMLOutputElement>(null);
  const slide = useRef<HTMLDivElement>(null);
  const tapped = useRef(false);
  const levels = useRef<number[]>([]);
  useEffect(() => {
    if (boot.can.voice) void call('voice.permission', {}).then(setAllowed, () => {});
  }, []);
  const recorder = useRecorder({
    onMoment: ({ level, seconds }) => {
      levels.current = [...levels.current, level].slice(-LIVE_BARS);
      const bars = live.current?.children;
      if (bars) for (let i = 0; i < bars.length; i += 1) (bars[i] as HTMLElement).style.transform = `scaleY(${(0.1 + 0.9 * ((levels.current[levels.current.length - bars.length + i] ?? 0) / 100)).toFixed(2)})`;
      if (clock.current) clock.current.textContent = lengthOf(Math.floor(seconds));
    },
    onEnd: (end) => {
      setTake(null);
      setFar(false);
      onRecording(false);
      void call('voice.permission', {}).then(setAllowed, () => {});
      if (end.status === 'recorded') {
        if (end.ending === 'interrupted') return setCut(end);
        return sendVoice(end);
      }
      const said = voiceWords(end);
      if (said) say(said.text, said.settings ? { action: t('settings'), undo: () => void open.settings() } : {});
      feel(end.status === 'cancelled' ? 'cofnij' : 'opor');
    },
  });
  const sendVoice = ({ file, seconds, wave }: Extract<VoiceEnd, { status: 'recorded' }>) => {
    setCut(null);
    onSend({ type: 'voice', file, seconds, wave });
  };
  const record = (mode: 'hold' | 'free') => {
    levels.current = [];
    setWhy(false);
    setCut(null);
    setTake(mode);
    onRecording(true);
    feel('zatrzask');
    recorder.start();
  };
  const micDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    if (allowed !== 'granted' || take) return;
    const from = { x: event.clientX, y: event.clientY, at: event.timeStamp };
    let gone = false;
    record('hold');
    const move = (now: PointerEvent) => {
      const dx = Math.min(0, now.clientX - from.x);
      if (slide.current) slide.current.style.transform = `translateX(${(dx * 0.6).toFixed(1)}px)`;
      if (dx < -AWAY !== gone) {
        gone = !gone;
        setFar(gone);
        feel(gone ? 'opor' : 'przeskok');
      }
      if (now.clientY - from.y < -FREE && !gone) {
        off();
        feel('klocek');
        setTake('free');
      }
    };
    const up = (now: PointerEvent) => {
      off();
      if (gone || now.type === 'pointercancel') return recorder.cancel();
      // A touch and not a hold: the hands are free, the button sends.
      if (now.timeStamp - from.at < HOLD_MS) {
        // The click of the same touch comes in a moment and is not „send”.
        tapped.current = true;
        setTimeout(() => (tapped.current = false), 350);
        return setTake('free');
      }
      recorder.stop();
    };
    const off = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (slide.current) slide.current.style.transform = '';
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  const eta = (minutes: number) => {
    setComing(false);
    onSend({ type: 'eta', arriveAt: new Date(serverNow() + minutes * 60_000).toISOString() });
  };
  const left = TEXT.message - text.length;
  const strip: ReactNode = edit || reply ? (
    <div className="t-strip" {...barwa(edit || reply?.me ? hueOfMe(talk) : { id: reply?.author.id ?? '' })}>
      <span><b>{edit ? t('editing') : t('replying', { name: reply?.me ? t('you') : firstName(reply?.author.name || t('someone')) })}</b><span>{(edit ?? reply) && (wordsOf((edit ?? reply as TalkMessage).content, f.locale) ?? t('photo'))}</span></span>
      <button type="button" data-press="" aria-label={t('cancel')} onPointerDown={(event) => event.preventDefault()} onClick={() => { feel('dotyk'); setFixed(''); onPlain(); }}><Icon name="close" size={18} weight={2.4} /></button>
    </div>
  ) : null;

  // The microphone stays the same element while somebody talks: a finger must not lose what it holds.
  return (
    <div className="t-foot-in" data-take={take ?? undefined} data-far={far || undefined}>
      {take ? <p className="t-hint" aria-live="polite">{recorder.state !== 'recording' ? t('opening') : far ? t('letGo') : take === 'hold' ? t('slideAway') : t('recording')}</p> : null}
      {fan ? <button type="button" className="t-fan-off" tabIndex={-1} aria-label={t('close')} onPointerDown={(event) => event.preventDefault()} onClick={() => setFan(false)} /> : null}
      {take ? null : why ? (
        <div className="t-ask" role="group">
          <p>{t('micWhy')}</p>
          <span><button type="button" data-press="" onClick={() => { feel('dotyk'); setWhy(false); }}>{t('cancel')}</button><button type="button" data-press="" data-main="" onClick={() => record('free')}>{t('micStart')}</button></span>
        </div>
      ) : cut ? (
        <div className="t-ask" role="alert">
          <p>{t('keepVoice', { length: lengthOf(cut.seconds) })}</p>
          <span><button type="button" data-press="" onClick={() => { feel('cofnij'); setCut(null); }}>{t('drop')}</button><button type="button" data-press="" data-main="" onClick={() => sendVoice(cut)}>{t('send')}</button></span>
        </div>
      ) : names.length ? (
        <div className="t-quick" data-noswipe="" role="group" aria-label={t('people')}>
          {names.map((one) => <button key={one.id} type="button" data-press="" data-who="" onPointerDown={(event) => event.preventDefault()} onClick={() => name([firstName(one.name)])}><Twarz who={one} size={24} />{firstName(one.name)}</button>)}
          {!typed && others.length > 1 && others.length <= TALK.mentions ? <button type="button" data-press="" onPointerDown={(event) => event.preventDefault()} onClick={() => name(others.map((one) => firstName(one.name)))}><Icon name="people" size={18} />{t('mentionAll')}</button> : null}
        </div>
      ) : !text && !strip ? (
        <div className="t-quick" data-noswipe="" data-more="" role="group" aria-label={t('reply')}>
          {coming ? (
            <>
              {COMING.map((minutes) => <button key={minutes} type="button" data-press="" onClick={() => eta(minutes)}>{t('inMinutes', { count: minutes })}</button>)}
              <button type="button" data-press="" onClick={() => { feel('dotyk'); setComing(false); onAdd('eta'); }}><Icon name="clock" size={18} />{t('otherHour')}</button>
              <button type="button" data-press="" aria-label={t('close')} onClick={() => { feel('dotyk'); setComing(false); }}><Icon name="close" size={18} weight={2.3} /></button>
            </>
          ) : (
            <>
              <button type="button" data-press="" onClick={() => { feel('przeskok'); setComing(true); }}><Icon name="clock" size={18} weight={2.2} />{t('beThere')}</button>
              <button type="button" data-press="" onClick={() => { feel('dotyk'); onAdd('here'); }}><Icon name="pin" size={18} weight={2.2} />{t('iAmHere')}</button>
              <button type="button" data-press="" onClick={() => { feel('dotyk'); onAdd('draw'); }}><Glyph name="dice" size={18} />{t('drawIt')}</button>
              {answerable ? <button type="button" data-press="" onClick={() => onSend({ type: 'text', text: t('soundsGood') })}>{t('soundsGood')}</button> : null}
            </>
          )}
        </div>
      ) : null}
      {take ? null : strip}
      {take ? null : !online ? <p className="t-hint">{t('offlineNow')}</p> : left < 100 ? <p className="t-hint" role="status">{t('left', { count: Math.max(0, left) })}</p> : null}
      <div className="t-write">
        {take ? <button key="drop" type="button" className="t-side" data-press="" aria-label={t('dropVoice')} onClick={() => recorder.cancel()}><Icon name="trash" size={22} /></button>
          : edit ? null : <button key="plus" type="button" className="t-side" data-press="" aria-label={t('plus')} onClick={() => { feel('dotyk'); onAdd(); }}><Icon name="plus" size={24} weight={2.3} /></button>}
        {take ? (
          <div key="live" className="t-live" ref={slide}>
            <output ref={clock}>0:00</output>
            <span ref={live} aria-hidden="true">{Array.from({ length: LIVE_BARS }, (_, i) => <i key={i} />)}</span>
          </div>
        ) : (
        <div key="field" className="t-field">
          <textarea
            ref={field} rows={1} value={text} maxLength={TEXT.message} placeholder={t('write')} aria-label={t('message')} autoCapitalize="sentences" enterKeyHint="enter"
            onChange={(event) => { write(event.target.value); setCaret(event.target.selectionStart); }} onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && (reply || edit)) return onPlain();
              // On a phone Enter makes a new line and the button sends; at a desk Enter sends.
              if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || matchMedia('(pointer: coarse)').matches) return;
              event.preventDefault();
              send();
            }}
          />
          {edit ? null : <button type="button" data-press="" aria-label={t('stickers')} onClick={() => { feel('dotyk'); onAdd('stickers'); }}><Glyph name="sticker" size={23} /></button>}
        </div>
        )}
        {!take && (words || edit || !boot.can.voice) ? (
          <span key="sender" className="t-sender">
            {fan ? (
              <span className="t-fan" role="group" aria-label={t('effectHint')}>
                {EFFECTS.map((key, i) => <button key={key} type="button" data-effect-key={key} data-press="" {...barwa(EFFECT_HUE[key])} style={{ animationDelay: `${i * 26}ms` }} onPointerDown={(event) => event.preventDefault()} onClick={() => send(key)}><b>{f.pick(TALK_EFFECTS[key])}</b><span><Glyph name={EFFECT_GLYPH[key]} size={22} weight={2.4} /></span></button>)}
              </span>
            ) : null}
            <button
              type="button" className="t-main" data-press="" disabled={!words} aria-label={edit ? t('saveEdit') : t('sendHold')} aria-expanded={fan}
              onPointerDown={holdSend} onContextMenu={(event) => event.preventDefault()}
              onClick={() => { if (press.current.held) { press.current.held = false; return; } send(); }}
              onKeyDown={(event) => { if (event.key === 'ArrowUp' && words && !edit) { event.preventDefault(); setFan(true); } }}
            >
              {edit ? <Icon name="check" size={24} weight={2.6} /> : <Glyph name="send" size={24} />}
            </button>
          </span>
        ) : (
          <button key="mic" type="button" className="t-main" data-press="" data-take={take ?? undefined} aria-label={take === 'free' ? t('sendVoice') : t('mic')} onContextMenu={(event) => event.preventDefault()} onPointerDown={micDown} onClick={(event) => {
            if (tapped.current) return void (tapped.current = false);
            if (take === 'free') return recorder.stop();
            // With permission the finger has already started it; a keyboard has no finger.
            if (allowed !== 'granted') { feel('dotyk'); setWhy(true); } else if (event.detail === 0 && !take) record('free');
          }}><Glyph name={take === 'free' ? 'send' : 'mic'} size={24} /></button>
        )}
      </div>
    </div>
  );
}
const hueOfMe = (talk: Talk): { id: string } => ({ id: talk.people.find(({ me }) => me)?.id ?? '' });
