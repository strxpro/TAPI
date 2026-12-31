-- Rozmowy: we dwoje, ekipa i wieczór w tych samych tabelach.
--
-- Wieczór to dotychczasowy pokój, więc nic się nie przenosi: `rooms` dostaje rodzaj, a `room_messages` nowe treści.
-- Zasady są w docs/KONTRAKT.md, „Rozmowa”. Metody w 0020, zmiany w tym, co już było, w 0021, pliki w 0022.
--
-- Numer zmiany (`change_no`) rośnie osobno w każdej rozmowie i nadaje go wyzwalacz, pod blokadą wiersza `rooms`.
-- Kto trzyma ten wiersz, ten pisze, więc numery wchodzą do bazy po kolei i telefon żadnego nie przeoczy.
-- Blokady: osoby (po numerze) → plan → rozmowa → moje miejsce w rozmowie → powiadomienia.

/** Zamknięte listy, których nie ma w `app_config`. Te same co w contract.ts. */
create function private.talk_keys(what text) returns text[]
language sql immutable parallel safe set search_path = '' as $$
  select case what
    when 'theme' then array['mint', 'sky', 'lilac', 'rose', 'peach', 'lemon', 'sand', 'coral']
    when 'sign' then array['cup', 'pizza', 'note', 'star', 'moon', 'sun', 'bike', 'dice', 'plant', 'cat', 'key', 'flag']
    when 'effect' then array['loud', 'whisper', 'confetti', 'hearts', 'rain']
    when 'reaction' then array['heart', 'haha', 'wow', 'sad', 'clap', 'fire', 'yes', 'no']
    when 'sticker' then array['hello', 'coming', 'hungry', 'coffee', 'dance', 'goodnight', 'thanks', 'where'] end;
$$;
revoke all on function private.talk_keys(text) from public, anon, authenticated;

/* ─────────────────────────────────────────────────────────────── rozmowa ── */

alter table public.rooms
  add column kind      text not null default 'evening' check (kind in ('pair', 'crew', 'evening')),
  -- Dwie osoby mają jedną rozmowę: mniejszy numer w `pair_a`. Konto znika, znika i ona.
  add column pair_a    uuid references public.profiles on delete cascade,
  add column pair_b    uuid references public.profiles on delete cascade,
  add column theme     text not null default 'lilac' check (theme = any (private.talk_keys('theme'))),
  add column sign      text check (sign = any (private.talk_keys('sign'))),
  add column picture   jsonb check (picture is null or private.is_photo(picture)),
  add column pin_id    uuid references public.room_messages on delete set null,
  -- ostatni numer zmiany i numer ostatniej zmiany samej rozmowy: nazwy, koloru, ludzi, przypiętej
  add column change_no bigint not null default 0,
  add column talk_no   bigint not null default 0,
  alter column code drop not null,
  alter column starts_at drop not null,
  alter column reveal_at drop not null,
  add constraint rooms_shape check (case kind
    when 'evening' then code is not null and starts_at is not null and reveal_at is not null and pair_a is null and pair_b is null
    when 'crew' then code is not null and starts_at is null and reveal_at is null and pair_a is null and pair_b is null
    else code is null and starts_at is null and reveal_at is null and coalesce(pair_a < pair_b, false) end);
-- Wiersz zmienia się przy każdej wiadomości: miejsce obok niego oszczędza przepisywania indeksów.
alter table public.rooms set (fillfactor = 70);

create unique index rooms_pair on public.rooms (pair_a, pair_b) where kind = 'pair';
create index rooms_pair_b on public.rooms (pair_b) where kind = 'pair';
create index rooms_pin on public.rooms (pin_id) where pin_id is not null;
create index rooms_picture on public.rooms ((picture ->> 'ref')) where picture is not null;

alter table public.room_members
  -- widzi tylko to, co ma numer większy: wejście do ekipy, wyczyszczona rozmowa we dwoje
  add column from_no       bigint not null default 0,
  -- numer ostatniej własnej wiadomości: kto pisał ostatni, ten pierwszy na liście
  add column wrote_no      bigint not null default 0,
  add column muted         boolean not null default false,
  add column muted_until   timestamptz,
  add column pinned        boolean not null default false,
  add column receipts      boolean not null default true,
  add column mentions_ring boolean not null default false,
  -- rośnie, gdy telefon ma wyrzucić wszystko, co pamięta: po blokadzie, odblokowaniu, czyszczeniu
  add column epoch         integer not null default 0,
  add column prefs_no      integer not null default 0,
  -- kiedy ostatnio pytał o tę rozmowę i co w niej robi
  add column seen_at       timestamptz,
  add column doing         text check (doing in ('typing', 'recording')),
  add column doing_at      timestamptz;
alter table public.room_members set (fillfactor = 70);

/** Kto wyszedł i jak. Kto sam, wraca tylko linkiem; kogo usunął założyciel, tego dodaje tylko on. */
create table public.talk_left (
  room_id uuid not null references public.rooms on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  by      text not null check (by in ('self', 'owner')),
  at      timestamptz not null default now(),
  -- epoka sprzed wyjścia: kto wraca, dostaje następną, więc kursor z poprzedniego pobytu już nie działa
  epoch   integer not null default 0,
  primary key (room_id, user_id)
);
create index talk_left_user on public.talk_left (user_id);

/* ───────────────────────────────────────────────────────────── wiadomość ── */

alter table public.room_messages
  drop constraint room_messages_type_check,
  drop constraint room_messages_info_check,
  add constraint room_messages_type_check check (type in ('text', 'photo', 'voice', 'venue', 'plan', 'poll', 'eta', 'here', 'sticker', 'draw', 'info')),
  add constraint room_messages_info_check check (info in ('created', 'joined', 'added', 'left', 'removed', 'renamed', 'picture', 'theme', 'pinned', 'voted', 'photo')),
  /*
   * To, czego nie ma w kolumnach, zależnie od rodzaju:
   *   photo    całe zdjęcie · voice {seconds, wave} · draw {what, pool: [{id, name}], winner} · sticker {key}
   *   poll     {topic, many, options: [{id, text | venueId + name | at}], closedAt}, własne pytanie w `text`
   *   eta      {arriveAt, moved, arrivedAt} · here {until, point}
   */
  add column data       jsonb,
  -- adres zdjęcia albo głosówki; po nim magazyn sprawdza, czy ktoś może otworzyć plik
  add column file       text,
  -- o kim mówi linia `info`, gdy nie o autorze
  add column person_id  uuid references public.profiles on delete set null,
  add column reply_id   uuid references public.room_messages on delete set null,
  add column effect     text check (effect = any (private.talk_keys('effect'))),
  -- [{personId, name}]
  add column mentions   jsonb,
  -- kogo woła: wspomniani i autor wiadomości, na którą odpowiada
  add column calls      uuid[],
  add column edited_at  timestamptz,
  -- puste przy `removed_at` = usunął admin i treść czeka jeszcze na „Cofnij”
  add column removed_by text check (removed_by in ('author', 'tapi')),
  add column change_no  bigint not null default 0;

update public.room_messages m set removed_by = 'author' where m.removed_at is not null and m.text is null and m.venue_id is null and m.plan_id is null;
update public.room_messages m set change_no = x.n
  from (select y.id, row_number() over (partition by y.room_id order by y.no) as n from public.room_messages y) x where x.id = m.id;
update public.rooms r set change_no = (select count(*) from public.room_messages m where m.room_id = r.id);
update public.room_members x
   set wrote_no = coalesce((select max(m.no) from public.room_messages m where m.room_id = x.room_id and m.user_id = x.user_id and m.type <> 'info'), 0);

create index room_messages_change on public.room_messages (room_id, change_no);
create index room_messages_calls on public.room_messages (room_id, no) where calls is not null;
create unique index room_messages_file on public.room_messages (file) where file is not null;
-- „czy ta wiadomość już doszła”, gdy telefon wraca z nią po dniach
create index room_messages_key on public.room_messages (user_id, key) where key is not null;
create index room_messages_reply on public.room_messages (reply_id) where reply_id is not null;
create index room_messages_plan on public.room_messages (plan_id) where plan_id is not null;
create index room_messages_venue on public.room_messages (venue_id) where venue_id is not null;
create index room_messages_person on public.room_messages (person_id) where person_id is not null;
create index room_messages_at on public.room_messages (at);
create index room_messages_points on public.room_messages (at) where type = 'here' and data ? 'point';
create index room_messages_undone on public.room_messages (removed_at) where removed_at is not null and removed_by is null;

create table public.talk_reactions (
  message_id uuid not null references public.room_messages on delete cascade,
  user_id    uuid not null references public.profiles on delete cascade,
  key        text not null check (key = any (private.talk_keys('reaction'))),
  at         timestamptz not null default clock_timestamp(),
  primary key (message_id, user_id)
);
create index talk_reactions_user on public.talk_reactions (user_id);

create table public.talk_votes (
  message_id uuid not null references public.room_messages on delete cascade,
  user_id    uuid not null references public.profiles on delete cascade,
  option_id  text not null,
  at         timestamptz not null default clock_timestamp(),
  primary key (message_id, user_id, option_id)
);
create index talk_votes_user on public.talk_votes (user_id);

/* ────────────────────────────────────────────────────────── powiadomienia ── */

-- Godziny ciszy {on, from, to}. Puste = domyślne z `app_config`, więc zmiana domyślnych dotyczy też starych kont.
alter table public.profiles add column talk_night jsonb;

alter table public.notifications
  -- wiadomość, o której mówi wpis: znika razem z nią
  add column message_id uuid references public.room_messages on delete cascade,
  -- czy ten wpis już raz zadzwonił, odkąd ktoś do niego zajrzał
  add column rang       boolean not null default false;
update public.notifications n set rang = true where n.kind = 'room_message' and n.read_at is null;
drop index public.notifications_room;
-- jeden wpis na rozmowę, przesuwany w górę
create unique index notifications_talk on public.notifications (user_id, room_id)
  where kind in ('room_message', 'pair_message', 'crew_message', 'talk_mention');
create index notifications_of_room on public.notifications (room_id) where room_id is not null;
create index notifications_message on public.notifications (message_id) where message_id is not null;

alter table public.push_outbox add column silent boolean not null default false;

/* ───────────────────────────────────────────────────────────── wyzwalacze ── */

/** Każdy zapis wiadomości, z którejkolwiek funkcji, dostaje następny numer. `change_no = 0` w `update` znaczy „tylko odśwież”. */
create function private.talk_number() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.rooms r
     set change_no = r.change_no + 1, talk_no = case when r.pin_id = new.id then r.change_no + 1 else r.talk_no end
   where r.id = new.room_id returning r.change_no into new.change_no;
  -- rozmowa właśnie znika razem z wiadomościami
  new.change_no := coalesce(new.change_no, 0);
  if tg_op = 'INSERT' and new.at = now() then
    -- now() to początek zapisu, a zapisy czekają tu na siebie: bez tego późniejsza wiadomość miałaby wcześniejszą godzinę
    new.at := clock_timestamp();
  end if;
  return new;
end $$;
create trigger room_messages_number before insert or update on public.room_messages
  for each row execute function private.talk_number();

/** Usunięta wiadomość nie zostaje w niczyjej skrzynce ani w kolejce na telefon. */
create function private.talk_gone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.notifications n where n.message_id = new.id;
  return null;
end $$;
create trigger room_messages_gone after update of removed_at on public.room_messages
  for each row when (old.removed_at is null and new.removed_at is not null) execute function private.talk_gone();

/** Kilka rozmów naraz: zawsze po numerze, więc dwie takie zmiany nie zablokują się nawzajem. */
create function private.talk_lock(ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.rooms r where r.id = any (ids) order by r.id for no key update;
end $$;

/** Zmieniła się sama rozmowa. */
create function private.talk_changed(ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.talk_lock(ids);
  update public.rooms r set change_no = r.change_no + 1, talk_no = r.change_no + 1 where r.id = any (ids);
end $$;

create function private.talk_person_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.talk_changed(array(select m.room_id from public.room_members m where m.user_id = new.id));
  return null;
end $$;
create trigger profiles_talks after update of name, avatar on public.profiles
  for each row when (old.name is distinct from new.name or old.avatar is distinct from new.avatar) execute function private.talk_person_changed();

/** Koniec znajomości zamyka rozmowę we dwoje, ponowna znajomość ją otwiera. */
create function private.talk_friends_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare f public.friends := case tg_op when 'DELETE' then old else new end;
begin
  perform private.talk_changed(array(select r.id from public.rooms r where r.kind = 'pair' and r.pair_a = f.a and r.pair_b = f.b));
  return null;
end $$;
create trigger friends_talks after insert or delete on public.friends for each row execute function private.talk_friends_changed();

/** Rozmowy osoby `me`, w których jest albo coś zostawiła osoba `who`. */
create function private.talk_between(me uuid, who uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select array(select m.room_id from public.room_members m where m.user_id = $1 and (
         exists (select 1 from public.room_members o where o.room_id = m.room_id and o.user_id = $2)
      or exists (select 1 from public.room_messages o where o.room_id = m.room_id and o.user_id = $2)
      or exists (select 1 from public.talk_reactions o join public.room_messages x on x.id = o.message_id where o.user_id = $2 and x.room_id = m.room_id)));
$$;

/** Po blokadzie i odblokowaniu telefon tej osoby zaczyna od nowa: ma zapomnieć albo dostać z powrotem całe wiadomości. */
create function private.talk_block_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  b public.friend_blocks := case tg_op when 'DELETE' then old else new end;
  ids uuid[] := private.talk_between(b.user_id, b.blocked_id);
begin
  -- Wiadomość wysłana w tej samej chwili albo już stoi i jej wpis zaraz zniknie, albo poczeka i zobaczy blokadę.
  perform private.talk_lock(ids);
  update public.room_members m set epoch = m.epoch + 1 where m.user_id = b.user_id and m.room_id = any (ids);
  if tg_op = 'INSERT' then
    -- rozmowa we dwoje znika u obu osób, więc wpis w skrzynce prowadziłby donikąd; w grupie znikają słowa zablokowanego
    delete from public.notifications n using public.rooms r
     where r.kind = 'pair' and r.pair_a = least(b.user_id, b.blocked_id) and r.pair_b = greatest(b.user_id, b.blocked_id) and n.room_id = r.id;
    delete from public.notifications n using public.room_messages m where n.user_id = b.user_id and m.id = n.message_id and m.user_id = b.blocked_id;
  end if;
  return null;
end $$;
create trigger friend_blocks_talks after insert or delete on public.friend_blocks for each row execute function private.talk_block_changed();

/** Plan wysłany do rozmowy pokazuje się taki, jaki jest teraz. */
create function private.talk_plan_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.rooms r where r.id in (select m.room_id from public.room_messages m where m.plan_id = old.id) order by r.id for no key update;
  if tg_op = 'DELETE' then
    -- resztę zrobi klucz obcy: wiadomości zostają bez planu i to też jest zmiana z numerem
    return old;
  end if;
  update public.room_messages m set change_no = 0 where m.plan_id = new.id;
  return null;
end $$;
create trigger plans_talks_gone before delete on public.plans for each row execute function private.talk_plan_changed();
create trigger plans_talks after update of name, date, stops, share_code on public.plans
  for each row when (old.name is distinct from new.name or old.date is distinct from new.date or old.stops is distinct from new.stops
    or old.share_code is distinct from new.share_code) execute function private.talk_plan_changed();

/* ──────────────────────────────────────────────────────── zamek na nowym ── */

do $$
declare t text;
begin
  foreach t in array array['talk_left', 'talk_reactions', 'talk_votes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
  end loop;
  foreach t in array array['talk_number()', 'talk_gone()', 'talk_lock(uuid[])', 'talk_changed(uuid[])', 'talk_between(uuid, uuid)', 'talk_person_changed()', 'talk_friends_changed()', 'talk_block_changed()', 'talk_plan_changed()'] loop
    execute format('revoke all on function private.%s from public, anon, authenticated', t);
  end loop;
end $$;
