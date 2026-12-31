/**
 * The engine under every conversation: asks what changed while the conversation is open, sends what was written one after
 * another, also after a connection comes back or the app starts again, and shows a change before the server agrees.
 * The rules without a clock are in `talk.ts`, React is in `useTalk.ts`.
 */
import type { DataClient, Outcome } from './client';
import { asApiError, isHiccup, share } from './client';
import {
  ApiError, METHODS, isApiError,
  type ArgsOf, type Id, type Iso, type Person, type ReactionKey, type ResultOf, type Talk, type TalkDoing, type TalkMention, type TalkMessage, type WriteName,
} from './contract';
import { LIMITS, TALK, TALK_PACE } from '../config/business';
import { lackIn, reasonFor, uuid } from './session';
import { NOTE, readNote } from './storage';
import {
  NOTHING, closing, draftOf, itemsOf, moving, quoteOf, reacting, removing, rewriting, take, takeOlder, voting,
  type Change, type LocalDraft, type Outgoing, type SendMore, type TalkEvent, type TalkItem, type TalkState,
} from './talk';

const USUAL_MS = METHODS['talks.sync'].pollMs;
const RETRY_MS = [2_000, 4_000, 8_000, 15_000, 30_000] as const;
const delayFor = (tries: number): number => RETRY_MS[Math.min(tries, RETRY_MS.length) - 1] ?? 2_000;
/** A server that breaks this many times on one message will not take it. Without a connection it waits as long as it has to. */
const MAX_BREAKS = 5;
/** A limit that ends sooner than this ends by itself: whoever wrote a lot without a connection only waits. */
const SOON_MS = 90_000;
/** Nobody pressed a key for this long: no longer typing. */
const TYPING_MS = 4_000;
/** The server forgets the key of a call after a day. Then nobody can tell whether it arrived, so a person decides. */
const SURE_MS = (LIMITS.onceHours - 1) * 3_600_000;
const MAX_LINES = 12;
const MAX_PAGES_TO_FIND = 10;
const MAX_DRAFTS = 20;
/** Away for this long: what came in the meantime is „nowe”, not a row of buzzes. */
const AWAY_MS = 30_000;
/** Too many questions from one place: nothing about this conversation or this message, so it is asked again. */
const isCrowd = (error: ApiError): boolean => isApiError(error, 'limit') && error.details.what === 'requests';
const NOT_SIGNED_IN = new ApiError('not_signed_in', {});
const OFFLINE = new ApiError('offline', {});

/** What the screen draws. The same object until something in it changes. */
export interface TalkView {
  status: 'loading' | 'error' | 'ready';
  /** For `error`, or why the last refresh of a `ready` one failed. */
  error: ApiError | null;
  /** The connection is gone: say so, writing still works. */
  old: boolean;
  /** `null` only while loading or after an error. */
  talk: Talk | null;
  /** Oldest first, my own unsent ones at the end. */
  items: readonly TalkItem[];
  /** Who is writing or recording now. */
  doing: readonly { person: Person; what: TalkDoing }[];
  /** For `readersOf`. */
  reads: TalkState['reads'];
  hasOlder: boolean;
  loadingOlder: boolean;
  olderError: ApiError | null;
}
const LOADING: TalkView = { status: 'loading', error: null, old: false, talk: null, items: [], doing: [], reads: [], hasOlder: false, loadingOlder: false, olderError: null };

/** Methods that change the conversation itself and answer with it. */
export type TalkChange = { [M in WriteName]: ResultOf<M> extends Talk ? (ArgsOf<M> extends { talkId: Id } ? M : never) : never }[WriteName];

interface Layer {
  messageId: Id;
  change: Change;
  /** Confirmed: it goes when the question with this number has been answered, because that one left after the change. */
  until: number | null;
}

/* ═══════════════════════════════════════════════════════════════════ all of them ═══ */

export class Talks {
  #lines = new Map<Id, TalkLine>();
  #out = new Map<Id, readonly Outgoing[]>();
  #drafts = new Map<Id, string>();
  #sending = new Set<Id>();
  #timers = new Map<Id, ReturnType<typeof setTimeout>>();
  #breaks = new Map<string, number>();
  /** Keys of messages a person has just sent or tried again: only these may open a sheet. */
  #byHand = new Set<string>();
  #person: Id | null = null;
  /** Answers to calls made for the last person are thrown away. */
  #era = 0;
  #saving: ReturnType<typeof setTimeout> | undefined;
  #listeners = new Set<() => void>();

  constructor(readonly client: DataClient) {
    client.subscribe(() => this.#look());
    this.#look();
  }

  /** The person, the connection or the state of the app changed. */
  #look(): void {
    if (this.client.person !== this.#person) this.#become(this.client.person);
    if (this.client.active && this.client.online) for (const talkId of this.#out.keys()) void this.#run(talkId);
    if (!this.client.active) this.#save();
    for (const line of this.#lines.values()) line.wake();
  }

  #become(person: Id | null): void {
    const before = this.#person;
    this.#person = person;
    this.#era++;
    for (const line of this.#lines.values()) line.reset();
    for (const timer of this.#timers.values()) clearTimeout(timer);
    clearTimeout(this.#saving);
    this.#saving = undefined;
    for (const one of [...this.#out.values()].flat()) forgetFile(one.file);
    this.#timers.clear();
    this.#sending.clear();
    this.#breaks.clear();
    this.#byHand.clear();
    this.#out.clear();
    this.#drafts.clear();
    if (before !== null) this.#write(null);
    else if (person !== null) this.#restore(person);
    this.#tell();
  }

  line(talkId: Id): TalkLine {
    const known = this.#lines.get(talkId);
    const line = known ?? new TalkLine(this, talkId);
    // The one opened last stands at the end, so the first ones are the oldest.
    this.#lines.delete(talkId);
    this.#lines.set(talkId, line);
    for (const [id, one] of this.#lines) {
      if (this.#lines.size <= MAX_LINES) break;
      if (one !== line && !one.watched) {
        one.reset();
        this.#lines.delete(id);
      }
    }
    return line;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  };
  #tell(): void {
    for (const listener of [...this.#listeners]) listener();
  }

  /* ─── half-written ─── */

  draft = (talkId: Id): string => this.#drafts.get(talkId) ?? '';
  setDraft(talkId: Id, text: string): void {
    this.#drafts.delete(talkId);
    if (text.trim()) this.#drafts.set(talkId, text.slice(0, 4_000));
    const [oldest] = this.#drafts.keys();
    if (this.#drafts.size > MAX_DRAFTS && oldest !== undefined) this.#drafts.delete(oldest);
    this.#saveSoon();
  }

  /* ─── written ─── */

  outgoing = (talkId: Id): readonly Outgoing[] => this.#out.get(talkId) ?? NO_OUT;
  /** For the list of conversations: something is still here. */
  unsent = (talkId: Id): 'waiting' | 'failed' | null => {
    const left = this.outgoing(talkId).filter(({ message }) => !message);
    return left.some(({ state }) => state === 'failed') ? 'failed' : left.length ? 'waiting' : null;
  };

  send(talkId: Id, draft: LocalDraft, { replyTo = null, effect = null, mentions = [] }: SendMore = {}): string {
    const out: Outgoing = {
      key: uuid(), talkId, at: new Date(this.client.serverNow()).toISOString(), draft, reply: replyTo && quoteOf(replyTo), effect, mentions,
      state: 'waiting', error: null, photo: null, voice: null, message: null, file: 'file' in draft ? URL.createObjectURL(draft.file) : null,
    };
    this.#byHand.add(out.key);
    this.#put(talkId, [...this.outgoing(talkId), out]);
    // The phone may kill the app the very next moment.
    this.#save();
    void this.#run(talkId);
    return out.key;
  }

  /** „Spróbuj ponownie”: the same key, so a message that did arrive is not sent twice. */
  again(talkId: Id, key: string): void {
    this.#breaks.delete(key);
    this.#byHand.add(key);
    this.#change(talkId, key, { state: 'waiting', error: null });
    void this.#run(talkId);
  }

  /** „Usuń” on something that was not sent. `false` = it is on its way, too late. */
  drop(talkId: Id, key: string): boolean {
    const one = this.outgoing(talkId).find((out) => out.key === key);
    if (!one || one.message || (one.state === 'waiting' && this.#sending.has(talkId))) return false;
    forgetFile(one.file);
    this.#put(talkId, this.outgoing(talkId).filter((out) => out !== one));
    return true;
  }

  /** The list has these: whatever we were still sending has arrived. `known` were confirmed before the list was asked for, so it says all there is to say about them. */
  settle(talkId: Id, messages: readonly TalkMessage[], known: ReadonlySet<string>): readonly Outgoing[] {
    const list = this.outgoing(talkId);
    if (!list.length) return NO_OUT;
    const there = new Set(messages.flatMap(({ id, key }) => (key ? [id, key] : [id])));
    const done = list.filter(({ key, message }) => known.has(key) || there.has(key) || (message && there.has(message.id)));
    if (done.length) this.#put(talkId, list.filter((one) => !done.includes(one)));
    return done;
  }

  #put(talkId: Id, list: readonly Outgoing[]): void {
    if (list.length) this.#out.set(talkId, list);
    else this.#out.delete(talkId);
    this.#saveSoon();
    this.#lines.get(talkId)?.draw();
    this.#tell();
  }
  #change(talkId: Id, key: string, next: Partial<Outgoing>): void {
    this.#put(talkId, this.outgoing(talkId).map((one) => (one.key === key ? { ...one, ...next } : one)));
  }

  /** One after another: the order on the other phones is the order of writing. */
  async #run(talkId: Id): Promise<void> {
    if (this.#sending.has(talkId)) return;
    clearTimeout(this.#timers.get(talkId));
    this.#timers.delete(talkId);
    this.#sending.add(talkId);
    const era = this.#era;
    const mine = () => era === this.#era;
    // The list may be faster than the answer. Then it has said „sent” already, whatever the answer is.
    const settled = (key: string) => !this.outgoing(talkId).some((one) => one.key === key);
    const fail = (key: string, error: ApiError | null) => {
      this.#change(talkId, key, { state: 'failed', error });
      this.#lines.get(talkId)?.failed(key, error);
    };
    try {
      while (mine() && this.client.online) {
        const next = this.outgoing(talkId).find(({ state, message }) => state === 'waiting' && !message);
        if (!next) return;
        const { key } = next;
        try {
          const deliver = () => this.#deliver(talkId, key, mine);
          const message = this.#byHand.delete(key) ? await this.client.gate.run(deliver, reasonFor('talks.send')) : await deliver();
          if (!mine()) return;
          this.#breaks.delete(key);
          if (settled(key)) continue;
          if (!message) fail(key, null);
          else {
            this.#change(talkId, key, { message });
            this.#lines.get(talkId)?.sent(message);
          }
        } catch (thrown) {
          const error = asApiError(thrown);
          if (!mine()) return;
          if (settled(key)) continue;
          // What it answers was taken back while this one waited. The words still count, and trying again would never help.
          if (isApiError(error, 'not_found') && this.outgoing(talkId).some((one) => one.key === key && one.reply)) {
            this.#change(talkId, key, { reply: null });
            continue;
          }
          const soon = isApiError(error, 'limit') && error.details.retryAt ? Date.parse(error.details.retryAt) - this.client.serverNow() : Infinity;
          if (soon < SOON_MS) {
            this.#timers.set(talkId, setTimeout(() => void this.#run(talkId), Math.max(soon, 0) + 1_000));
            return;
          }
          const breaks = (this.#breaks.get(key) ?? 0) + 1;
          this.#breaks.set(key, breaks);
          if ((isHiccup(error) || isCrowd(error)) && (error.code === 'offline' || breaks < MAX_BREAKS)) {
            this.#timers.set(talkId, setTimeout(() => void this.#run(talkId), delayFor(breaks)));
            return;
          }
          fail(key, error);
        }
      }
    } finally {
      if (mine()) this.#sending.delete(talkId);
    }
  }

  async #deliver(talkId: Id, key: string, mine: () => boolean): Promise<TalkMessage | undefined> {
    const { client } = this;
    const out = this.outgoing(talkId).find((one) => one.key === key);
    if (!out) return undefined;
    const { draft, reply, effect, mentions } = out;
    let { photo, voice } = out;
    // The file goes once, however often the message is tried.
    if (draft.type === 'photo' && !photo) photo = await client.engine.media.upload(draft.file, 'talk');
    if (draft.type === 'voice' && !voice) voice = await client.engine.media.uploadVoice(draft.file, { seconds: draft.seconds, wave: draft.wave });
    if (!mine()) return undefined;
    if (photo !== out.photo || voice !== out.voice) this.#change(talkId, key, { photo, voice });
    const content = draftOf({ draft, photo, voice });
    if (!content) return undefined;
    return client.call('talks.send', {
      talkId, content, ...(reply ? { replyTo: reply.id } : {}), ...(effect ? { effect } : {}), ...(mentions.length ? { mentions } : {}),
    }, { onceKey: key });
  }

  /* ─── the next start of the app ─── */

  #saveSoon(): void {
    this.#saving ??= setTimeout(() => this.#save(), 500);
  }
  #save(): void {
    if (this.#saving === undefined) return;
    clearTimeout(this.#saving);
    this.#saving = undefined;
    // A picture or a recording that has not gone lives only as long as the app does. What others wrote is not kept at all.
    const list = [...this.#out.values()].flat().filter((out) => !out.message && draftOf(out) !== null)
      .map(({ file: _, error: __, reply, ...out }) => ({
        ...out, reply: reply && { ...reply, text: null, photo: null }, draft: 'file' in out.draft ? { ...out.draft, file: null } : out.draft,
      }));
    this.#write(list.length || this.#drafts.size ? JSON.stringify({ person: this.#person, list, drafts: [...this.#drafts] }) : null);
  }
  #write(text: string | null): void {
    // The demo sends nothing, so it has nothing to finish.
    if (this.client.notes && this.client.engine.mode === 'live') void this.client.notes.set(NOTE.outbox, text);
  }
  #restore(person: Id): void {
    if (!this.client.notes || this.client.engine.mode !== 'live') return;
    const file = readNote(this.client.notes, NOTE.outbox) as { person: Id; list: (Omit<Outgoing, 'file' | 'error'> | null)[]; drafts: ([Id, string] | null)[] } | null;
    if (!file) return;
    if (file.person !== person || !Array.isArray(file.list) || !Array.isArray(file.drafts)) return this.#write(null);
    for (const one of file.drafts) if (one?.[0] && one[1]) this.#drafts.set(one[0], one[1]);
    for (const one of file.list) {
      // One spoiled row may not stop the app at every start.
      if (!one?.key || !one.talkId || !one.draft) continue;
      const tooOld = this.client.serverNow() - Date.parse(one.at) > SURE_MS;
      this.#out.set(one.talkId, [...this.outgoing(one.talkId), { ...one, file: null, error: null, ...(tooOld ? { state: 'failed' as const } : {}) }]);
    }
  }

  /** Tests and hot reload: no timer survives. */
  stop(): void {
    // Neither does an answer still on its way: it would write its own empty outbox over the one of whoever starts next.
    this.#era++;
    for (const line of this.#lines.values()) line.reset();
    for (const timer of this.#timers.values()) clearTimeout(timer);
    clearTimeout(this.#saving);
    this.#saving = undefined;
    this.#lines.clear();
    this.#out.clear();
  }
}

const NO_OUT: readonly Outgoing[] = [];
const forgetFile = (file: string | null): void => {
  if (file) URL.revokeObjectURL(file);
};

/* ══════════════════════════════════════════════════════════════════ one of them ═══ */

export class TalkLine {
  #state: TalkState = NOTHING;
  /** The conversation as my own change left it, until an answer that surely knows of it. */
  #head: { talk: Talk; until: number } | null = null;
  #error: ApiError | null = null;
  /** A clear "no": nothing to show and nothing to ask again. */
  #refused = false;
  #layers: Layer[] = [];
  #lanes = new Map<Id, Promise<unknown>>();
  #files = new Map<string, string>();
  #rows = new Map<string, TalkItem>();
  #view: TalkView = LOADING;
  #watchers = new Set<() => void>();
  #hearers = new Set<(event: TalkEvent) => void>();
  /** How many screens show it right now. */
  #open = 0;
  /** The next answer is the first one since the person came. */
  #opening = false;
  /** Nobody has told the server yet that I am reading. */
  #greeting = false;
  /** Could ask the last time somebody looked, and when it last got an answer. */
  #could = false;
  #answeredAt = 0;
  #newAfter: number | null = null;
  /** The furthest message that was on the screen. */
  #seen = 0;
  #doing: { what: TalkDoing; until: number } | null = null;
  /** Numbers of the questions, so that a change knows which answer already contains it. */
  #asked = 0;
  #asking = false;
  #askAgain = false;
  #tries = 0;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #lastNews = 0;
  #loadingOlder: Promise<void> | null = null;
  #olderError: ApiError | null = null;
  /** Answers to questions asked before `reset` belong to somebody else. */
  #era = 0;

  constructor(private readonly talks: Talks, readonly talkId: Id) {}

  get watched(): boolean {
    return this.#watchers.size > 0 || this.#open > 0;
  }
  view = (): TalkView => this.#view;
  subscribe = (listener: () => void): (() => void) => {
    this.#watchers.add(listener);
    return () => void this.#watchers.delete(listener);
  };
  onEvent(listener: (event: TalkEvent) => void): () => void {
    this.#hearers.add(listener);
    return () => void this.#hearers.delete(listener);
  }
  #emit(events: readonly TalkEvent[]): void {
    for (const event of events) for (const hearer of [...this.#hearers]) hearer(event);
  }

  /* ─── on the screen ─── */

  /** The conversation is visible. The returned function says it is not any more: from then on it asks nothing. */
  show(): () => void {
    this.#open++;
    if (this.#open === 1) {
      if (this.#refused) this.reset();
      this.#opening = this.#greeting = true;
      this.#could = this.#mayAsk();
      this.#lastNews = this.#now();
      void this.poke();
    }
    let here = true;
    return () => {
      if (!here) return;
      here = false;
      this.#open--;
      if (this.#open) return;
      clearTimeout(this.#timer);
      this.#doing = null;
      // Whoever reads and leaves at once has read it all the same.
      if (this.#seen > this.#state.readTo) void this.poke();
    };
  }

  /** The app came back, the connection came back, or either went away. */
  wake(): void {
    const could = this.#could;
    this.#could = this.#mayAsk();
    if (!this.#could) clearTimeout(this.#timer);
    // Signed in, or accepted the terms: the "no" was about that.
    else if (this.#open && this.#refused && lackIn(this.#error) && this.talks.client.lack() === null) return this.retry();
    else if (this.#open && !could) {
      if (this.#now() - this.#answeredAt > AWAY_MS) this.#opening = true;
      if (!this.#asking) void this.poke();
    }
    this.draw();
  }

  /** Forgets everything: another person, or room for another conversation. */
  reset(): void {
    this.#era++;
    clearTimeout(this.#timer);
    for (const file of this.#files.values()) forgetFile(file);
    this.#state = NOTHING;
    this.#head = null;
    this.#error = null;
    this.#refused = false;
    this.#layers = [];
    this.#lanes.clear();
    this.#files.clear();
    this.#rows.clear();
    this.#newAfter = null;
    this.#seen = 0;
    this.#doing = null;
    this.#asking = this.#askAgain = false;
    this.#tries = 0;
    this.#loadingOlder = null;
    this.#olderError = null;
    this.draw();
  }

  #now = (): number => this.talks.client.serverNow();
  #mayAsk = (): boolean => this.talks.client.active && this.talks.client.online && this.talks.client.person !== null;

  /* ─── asking what changed ─── */

  /** Asks now. Also for whoever learns from elsewhere that something happened. */
  async poke(): Promise<void> {
    if (this.#refused) return;
    if (this.#asking) {
      this.#askAgain = true;
      return;
    }
    clearTimeout(this.#timer);
    if (!this.#mayAsk()) return this.draw();
    const { client } = this.talks;
    const era = this.#era;
    const number = ++this.#asked;
    const opening = this.#opening;
    const seen = this.#seen;
    const known = new Set(this.talks.outgoing(this.talkId).flatMap(({ key, message }) => (message ? [key] : [])));
    this.#asking = true;
    this.#askAgain = false;
    if (this.#doing && this.#doing.until <= this.#now()) this.#doing = null;
    let refused: ApiError | null = null;
    try {
      const sync = await client.call('talks.sync', {
        talkId: this.talkId,
        ...(this.#state.cursor === null ? {} : { since: this.#state.cursor }),
        ...(seen > this.#state.readTo ? { readTo: seen } : {}),
        ...(this.#doing ? { doing: this.#doing.what } : {}),
      });
      if (era !== this.#era) return;
      const told = seen > this.#state.readTo;
      const { state, events } = take(this.#state, sync, opening);
      this.#answeredAt = this.#now();
      this.#state = told ? { ...state, readTo: Math.max(state.readTo, seen) } : state;
      this.#error = null;
      this.#tries = 0;
      if (opening) {
        this.#opening = false;
        this.#newAfter = state.messages.some(({ me, no }) => !me && no > sync.readTo) ? sync.readTo : null;
      }
      if (sync.messages.length || sync.talk || sync.doing.length) this.#lastNews = this.#now();
      this.#layers = this.#layers.filter(({ until }) => until === null || until > number);
      if (this.#head && this.#head.until <= number) this.#head = null;
      for (const { key, file, message } of this.talks.settle(this.talkId, [...state.messages, ...state.aside], known)) {
        if (file) this.#files.set(key, file);
        // Nobody has said it yet: the answer to `talks.send` got lost.
        const mine = message ? undefined : state.messages.find((one) => one.key === key);
        if (mine) events.push(...onServer(mine));
      }
      this.draw();
      this.#emit(events);
      if (told) {
        client.invalidate(this.#greeting ? ['talks.list', 'rooms.mine', 'inbox.list', 'session.get'] : ['talks.list', 'rooms.mine']);
        this.#greeting = false;
      }
    } catch (thrown) {
      if (era !== this.#era) return;
      const error = asApiError(thrown);
      if (isHiccup(error) || isCrowd(error)) {
        this.#error = error;
        this.#tries++;
      } else refused = error;
    } finally {
      if (era === this.#era) this.#asking = false;
    }
    if (refused) return this.#refuse(refused);
    this.draw();
    if (this.#askAgain) void this.poke();
    else this.#plan();
  }

  #refuse(error: ApiError): void {
    const had = this.#state.talk !== null;
    this.#state = NOTHING;
    this.#head = null;
    this.#layers = [];
    this.#rows.clear();
    this.#error = error;
    this.#refused = true;
    this.draw();
    if (had && isApiError(error, 'not_found')) {
      this.#emit([{ type: 'gone' }]);
      this.talks.client.invalidate(['talks.list', 'rooms.mine']);
    }
  }

  #plan(): void {
    clearTimeout(this.#timer);
    if (!this.#open || !this.#mayAsk()) return;
    const calm = this.#now() - this.#lastNews > TALK_PACE.calmAfterMs;
    this.#timer = setTimeout(() => void this.poke(), this.#tries ? delayFor(this.#tries) : calm ? TALK_PACE.calmMs : USUAL_MS);
  }

  /** After an error: the button „Spróbuj ponownie”. */
  retry(): void {
    if (this.#refused) this.reset();
    void this.poke();
  }

  async loadOlder(): Promise<void> {
    const { older } = this.#state;
    if (older === null) return;
    this.#loadingOlder ??= (async () => {
      const era = this.#era;
      this.#olderError = null;
      try {
        const page = await this.talks.client.call('talks.messages', { talkId: this.talkId, cursor: older, limit: TALK.page });
        if (era === this.#era) this.#state = takeOlder(this.#state, page, older);
      } catch (error) {
        if (era === this.#era) this.#olderError = asApiError(error);
      }
      if (era !== this.#era) return;
      this.#loadingOlder = null;
      this.draw();
    })();
    this.draw();
    return this.#loadingOlder;
  }

  /** The key of the row with this message, reading older pages until it is there. `null` = too far back, or gone. */
  async find(messageId: Id): Promise<string | null> {
    for (let pages = 0; ; pages++) {
      const row = this.#view.items.find(({ message }) => message.id === messageId);
      if (row) return row.key;
      if (this.#state.older === null || pages === MAX_PAGES_TO_FIND) return null;
      await this.loadOlder();
      if (this.#olderError) return null;
    }
  }

  /* ─── about me ─── */

  /** The last message that was on the screen. Goes with the next question. */
  seen(no: number): void {
    if (no < Number.MAX_SAFE_INTEGER) this.#seen = Math.max(this.#seen, no);
  }

  /** Call it on every key: it ends by itself. A recording lasts until `null`. */
  doing(what: TalkDoing | null): void {
    const before = this.#doing?.what ?? null;
    this.#doing = what && { what, until: what === 'typing' ? this.#now() + TYPING_MS : Infinity };
    this.#lastNews = this.#now();
    if (what && what !== before) void this.poke();
  }

  /* ─── writing ─── */

  /** The key of the new row, `null` for a text of spaces only. */
  send(given: LocalDraft, more: SendMore = {}): string | null {
    const draft: LocalDraft = given.type === 'text' ? { type: 'text', text: given.text.trim() } : given;
    if (draft.type === 'text' && !draft.text) return null;
    this.#doing = null;
    this.#newAfter = null;
    this.#lastNews = this.#now();
    const key = this.talks.send(this.talkId, draft, more);
    const item = this.#view.items.find((one) => one.key === key);
    // At once, under the finger. For the others it comes with the message.
    if (more.effect && item) this.#emit([{ type: 'effect', effect: more.effect, message: item.message }]);
    return key;
  }
  sent(message: TalkMessage): void {
    this.#emit(onServer(message));
    if (this.#open) void this.poke();
  }
  failed(key: string, error: ApiError | null): void {
    this.#emit([{ type: 'failed', key, error }]);
  }

  react = (messageId: Id, key: ReactionKey | null) => this.#act('talks.react', { talkId: this.talkId, messageId, key }, reacting(this.me(), key));
  edit = (messageId: Id, text: string, mentions: TalkMention[] = []) =>
    this.#act('talks.edit', { talkId: this.talkId, messageId, text, ...(mentions.length ? { mentions } : {}) }, rewriting(text.trim(), mentions, this.#iso()));
  remove = (messageId: Id) => this.#act('talks.removeMessage', { talkId: this.talkId, messageId }, removing);
  vote = (messageId: Id, optionIds: Id[]) => this.#act('talks.votePoll', { talkId: this.talkId, messageId, optionIds }, voting(this.me(), optionIds));
  closePoll = (messageId: Id) => this.#act('talks.closePoll', { talkId: this.talkId, messageId }, closing(this.#iso()));
  /** `null` = „jestem”. */
  setEta = (messageId: Id, arriveAt: Iso | null) => this.#act('talks.setEta', { talkId: this.talkId, messageId, arriveAt }, moving(arriveAt, this.#iso()));

  #iso = (): Iso => new Date(this.#now()).toISOString();

  async #act<M extends 'talks.react' | 'talks.edit' | 'talks.removeMessage' | 'talks.votePoll' | 'talks.closePoll' | 'talks.setEta'>(
    method: M, args: ArgsOf<M>, change: Change,
  ): Promise<Outcome<ResultOf<M>>> {
    const { messageId } = args;
    const era = this.#era;
    const layer: Layer = { messageId, change, until: null };
    this.#layers = [...this.#layers, layer];
    this.#lastNews = this.#now();
    this.draw();
    // A heart put on, taken off and put on again: three calls in this order, so the last one wins.
    const work = (this.#lanes.get(messageId) ?? Promise.resolve()).then(() => this.talks.client.write(method, args));
    this.#lanes.set(messageId, work);
    const outcome = await work;
    if (era !== this.#era) return outcome;
    if (this.#lanes.get(messageId) === work) this.#lanes.delete(messageId);
    if (outcome.ok) {
      const { value } = outcome;
      if ('content' in value) layer.change = () => value;
      layer.until = this.#asked + 1;
      void this.poke();
    } else this.#layers = this.#layers.filter((one) => one !== layer);
    this.draw();
    return outcome;
  }

  /** Everything that changes the conversation itself: its name, people, colour, pin, my switches. */
  async change<M extends TalkChange>(method: M, args: Omit<ArgsOf<M>, 'talkId'>): Promise<Outcome<ResultOf<M>>> {
    const era = this.#era;
    const outcome = await this.talks.client.write(method, { ...args, talkId: this.talkId } as unknown as ArgsOf<M>);
    if (outcome.ok && era === this.#era && this.#state.talk) {
      this.#head = { talk: outcome.value as Talk, until: this.#asked + 1 };
      this.draw();
      void this.poke();
    }
    return outcome;
  }

  me(): Person {
    const me = this.talks.client.session()?.me ?? this.#state.talk?.people.find((one) => one.me);
    return { id: me?.id ?? this.talks.client.person ?? '', name: me?.name ?? '', avatar: me?.avatar ?? null };
  }

  /* ─── what the screen sees ─── */

  draw(): void {
    const state = this.#state;
    const changes = new Map<Id, Change[]>();
    for (const { messageId, change } of this.#layers) changes.set(messageId, [...(changes.get(messageId) ?? []), change]);
    const drawn = state.cursor === null ? [] : itemsOf({
      state, changes, out: this.talks.outgoing(this.talkId), me: this.me(), newAfter: this.#newAfter, files: this.#files, togetherMs: TALK_PACE.togetherMs,
    });
    const before = this.#view;
    const rows = new Map<string, TalkItem>();
    for (const item of drawn) rows.set(item.key, sameRow(this.#rows.get(item.key), item));
    this.#rows = rows;
    const items = [...rows.values()];
    const talk = this.#head?.talk ?? state.talk;
    const people = talk?.people ?? [];
    const missing = this.talks.client.person === null ? NOT_SIGNED_IN : !this.talks.client.online ? OFFLINE : this.#refused || this.#tries > 2 ? this.#error : null;
    const next: TalkView = {
      status: state.cursor !== null ? 'ready' : missing ? 'error' : 'loading',
      error: state.cursor !== null ? this.#error : missing,
      old: state.cursor !== null && !this.talks.client.online,
      talk: share(before.talk, talk),
      items: items.length === before.items.length && items.every((item, i) => item === before.items[i]) ? before.items : items,
      doing: share(before.doing, state.doing.flatMap(({ personId, what }) => {
        const person = people.find(({ id }) => id === personId);
        return person ? [{ person: { id: person.id, name: person.name, avatar: person.avatar }, what }] : [];
      })),
      reads: share(before.reads, state.reads),
      hasOlder: state.older !== null,
      loadingOlder: this.#loadingOlder !== null,
      olderError: this.#olderError,
    };
    if ((Object.keys(next) as (keyof TalkView)[]).every((key) => Object.is(next[key], before[key]))) return;
    this.#view = next;
    for (const watcher of [...this.#watchers]) watcher();
  }
}

const onServer = (message: TalkMessage): TalkEvent[] => [{ type: 'sent', message }, ...(message.content.type === 'draw' ? [{ type: 'draw', message } as const] : [])];

/** The old row when nothing in it changed, so that React skips it. */
function sameRow(before: TalkItem | undefined, now: TalkItem): TalkItem {
  if (!before) return now;
  const next = { ...now, message: share(before.message, now.message), readBy: share(before.readBy, now.readBy) };
  return (Object.keys(next) as (keyof TalkItem)[]).every((key) => Object.is(next[key], before[key])) ? before : next;
}
