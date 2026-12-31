-- Ja i znajomi: nick i prośby do ekipy, telefon, rok i miasto, własne listy miejsc, „brakuje mi”, urządzenia, nowy adres
-- do logowania, 30 dni na powrót, nowości w TAPI. Rozmowy (karty, szukanie, przekazywanie, „Jestem tu”) są w 0027.
--
-- Prywatność: wszystko tutaj należy do jednej osoby, znika z jej kontem (kaskada) i jest w jej paczce z danymi (`account.export`).

/**
 * Zgody, push, eksport i wysyłkę dzieli kilka części aplikacji. Zmieniamy w nich tylko swoje zdanie w tym, co akurat
 * jest w bazie, i zatrzymujemy migrację, gdy tego zdania nie ma.
 */
create function pg_temp.patch(f regprocedure, was text, becomes text) returns void
language plpgsql as $$
declare body text := pg_get_functiondef(f);
begin
  if length(body) - length(replace(body, was, '')) <> length(was) then
    raise exception 'W % nie ma dokładnie jednego: %', f, was;
  end if;
  execute replace(body, was, becomes);
end $$;

insert into public.app_config (key, value) values
  ('handle', $cfg${"min":3,"max":20,"changeDays":14,"holdDays":90,"reserved":["tapi","admin","administrator","moderator","support","pomoc","kontakt","help","info","official","oficjalny","system","root","null","undefined","krakow","policja","bot"]}$cfg$),
  ('collection', $cfg${"perPerson":50,"venues":100}$cfg$),
  ('wish', $cfg${"cities":5,"languages":5,"cityName":40,"languageCodes":["uk","de","es","fr","cs","sk","pt","nl","sv","no","da","fi","hu","ro","lt","lv","et","el","hr","bg","ru","be","tr","ka","he","ar","hi","vi","zh","ja","ko"]}$cfg$),
  ('cities', $cfg$["krakow"]$cfg$)
on conflict (key) do update set value = excluded.value, updated_at = now();
-- Te klucze mają też inne części aplikacji: dokładamy swoje pola, reszty nie ruszamy.
update public.app_config c set value = c.value || n.value::jsonb, updated_at = now()
  from (values
  ('friends', $cfg${"askDays":30,"asks":20,"findsPerHour":30,"invitedShown":50}$cfg$),
  ('limits', $cfg${"newsEveryDays":28}$cfg$),
  ('notifications', $cfg${"friend_ask":{"topic":"social","push":true,"to":"friends","title":{"pl":"{name} chce do Twojej ekipy","en":"{name} wants to join your crew","it":"{name} vuole unirsi a te"},"body":{"pl":"Zna Twój nick. Przyjmij albo odmów, o odmowie nikt się nie dowie.","en":"They know your nickname. Say yes or no: nobody is told about a no.","it":"Conosce il tuo nick. Accetta o rifiuta: di un no nessuno saprà nulla."}},"news":{"topic":"news","push":true,"to":"own","title":{"pl":"{title}","en":"{title}","it":"{title}"},"body":{"pl":"{body}","en":"{body}","it":"{body}"}},"email_changed":{"topic":"always","push":true,"to":"inbox","title":{"pl":"Masz nowy adres do logowania","en":"You have a new sign-in address","it":"Hai un nuovo indirizzo di accesso"},"body":{"pl":"Teraz logujesz się przez {text}. To nie Ty? Napisz do nas od razu.","en":"You now sign in with {text}. Not you? Write to us right away.","it":"Ora accedi con {text}. Non sei stato tu? Scrivici subito."}},"quarter_uncovered":{"topic":"points","push":false,"to":"points","title":{"pl":"Nowy kawałek miasta","en":"A new part of the city","it":"Un nuovo pezzo di città"},"body":{"pl":"{venue}: mgła zeszła z mapy dookoła. Odkryte kwartały: {text}.","en":"{venue}: the fog around it is gone. Parts of the city uncovered: {text}.","it":"{venue}: la nebbia intorno è sparita. Zone scoperte: {text}."}}}$cfg$)
  ) n (key, value) where n.key = c.key;

/* ─────────────────────────────────────────────────────────────── osoba ── */

alter table public.profiles
  add column handle       text check (handle ~ '^[a-z][a-z0-9]*(?:[._][a-z0-9]+)*$' and length(handle) <= 40),
  add column handle_at    timestamptz,
  -- Rok, miasto i telefon widzi tylko ta osoba.
  add column birth_year   smallint check (birth_year between 1900 and 2100),
  add column findable     boolean not null default true,
  add column notify_news  boolean not null default false,
  -- `chosen`: sama wybrała 30 dni na zmianę zdania. `venue`: ma lokal, najpierw zajmie się nim admin.
  add column deletion_why text check (deletion_why in ('chosen', 'venue'));
-- `phone` i `city` są od początku (0001), ale nikt ich jeszcze nie wpisywał: „Kraków” był wartością z automatu, nie wyborem.
alter table public.profiles alter column city drop default;
update public.profiles set city = null where city is not null;
create unique index profiles_handle on public.profiles (handle) where handle is not null;
create index profiles_news on public.profiles (id) where notify_news;
update public.profiles set deletion_why = 'venue' where deletion_at is not null;

/** Nick, z którego ktoś zrezygnował: przez jakiś czas nikt inny go nie dostanie i nikt się nie podszyje. */
create table public.handle_holds (
  handle  text primary key,
  user_id uuid not null references public.profiles on delete cascade,
  until   timestamptz not null
);
create index handle_holds_user on public.handle_holds (user_id);

/**
 * Prośby po nicku. Zamknięte zostają do końca terminu, żeby odmowy nie dało się poznać po niczym: cofnięcie odmówionej
 * (`refused_back`) wygląda jak cofnięcie czekającej, a wysłana znowu wygląda jak czekanie i nie wraca do tej drugiej osoby.
 */
create table public.friend_asks (
  id      uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  to_id   uuid not null references public.profiles on delete cascade,
  at      timestamptz not null default now(),
  state   text not null default 'waiting' check (state in ('waiting', 'refused', 'taken_back', 'refused_back')),
  unique (user_id, to_id),
  check (user_id <> to_id)
);
create index friend_asks_to on public.friend_asks (to_id, at);

/** Własne listy miejsc. Kolejność jest częścią listy, a lokal, którego nie widać, odpada przy czytaniu. */
create table public.collections (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles on delete cascade,
  name       text not null,
  venue_ids  text[] not null default '{}',
  updated_at timestamptz not null default now()
);
create index collections_user on public.collections (user_id, updated_at desc);

/** „Brakuje mojego miasta / języka”. Jedna osoba liczy się za jedną rzecz raz. */
create table public.wishes (
  user_id uuid not null references public.profiles on delete cascade,
  kind    text not null check (kind in ('city', 'language')),
  -- bez ogonków i wielkich liter: „Łódź” i „lodz” to jedno miasto
  key     text not null,
  value   text not null,
  at      timestamptz not null default now(),
  primary key (user_id, kind, key)
);
create index wishes_key on public.wishes (kind, key);

alter table public.push_tokens add column session_id uuid;
alter table public.broadcasts add column topic text not null default 'offers' check (topic in ('offers', 'news'));

do $$
declare t text;
begin
  foreach t in array array['handle_holds', 'friend_asks', 'collections', 'wishes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
  end loop;
  -- Lista urządzeń i wylogowanie innych czytają sesje Supabase. Bez tego prawa ma się zatrzymać instalacja, nie pierwsza osoba.
  perform 1 from auth.sessions limit 1;
end $$;

/* ─────────────────────────────────────────────────────────── kto pyta ── */

create function private.session_id() returns uuid
language sql stable set search_path = '' as $$
  select case when s <> '' then private.to_id(s) end from (select nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id' as s) x;
$$;

/** Token działa jeszcze do godziny po wylogowaniu. Skasowana sesja znaczy, że to urządzenie ma już nic nie zobaczyć. */
create or replace function private.viewer() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare s uuid := private.session_id();
begin
  if s is not null and not exists (select 1 from auth.sessions x where x.id = s and x.user_id = auth.uid()) then
    return null;
  end if;
  return (select p.id from public.profiles p where p.id = auth.uid());
end $$;

create or replace function private.me(always boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  who public.profiles;
begin
  select * into who from public.profiles p where p.id = private.viewer();
  if who.id is null then
    perform private.fail('not_signed_in');
  end if;
  if not always then
    if who.blocked_at is not null then
      perform private.not_allowed('blocked');
    elsif who.terms_version is distinct from private.cfg_text('terms', 'guest') then
      perform private.not_allowed('terms');
    end if;
  end if;
  return who.id;
end $$;

/** Wybrała 30 dni na zmianę zdania: do tego czasu nikt jej nie spotyka i nic do niej nie przychodzi. */
create function private.is_asleep(who uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = who and p.deletion_why = 'chosen');
$$;
create function private.skip_asleep() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  return case when private.is_asleep(new.user_id) then null else new end;
end $$;
create trigger notifications_asleep before insert on public.notifications for each row execute function private.skip_asleep();
create trigger push_tokens_asleep before insert on public.push_tokens for each row execute function private.skip_asleep();

/* ───────────────────────────────────────────────────────────── znajomi ── */

/** Konto, które czeka na usunięcie, nie jest niczyim znajomym, dopóki ktoś nie wróci. */
create or replace function private.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.friends f where f.a = least($1, $2) and f.b = greatest($1, $2))
    and not exists (select 1 from public.profiles p where p.id in ($1, $2) and p.deletion_why = 'chosen');
$$;

/** Skąd `a` zna `b`: wspólna rozmowa albo prośba od `b`. Tyle wystarcza, żeby zablokować albo zgłosić. */
create or replace function private.share_room(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.room_members x join public.room_members y on y.room_id = x.room_id
                  where x.user_id = $1 and y.user_id = $2)
      or exists (select 1 from public.friend_asks x where x.user_id = $2 and x.to_id = $1);
$$;

create or replace function private.friend_view(who uuid, since timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  last record;
  venue jsonb;
begin
  -- dzień, nigdy godzina, i tylko za zgodą tej osoby
  select t.venue_id, t.at into last from public.taps t join public.profiles p on p.id = t.user_id and p.friends_see_visits
   where t.user_id = who and not t.test order by t.at desc, t.id desc limit 1;
  if found then
    venue := private.venue_ref(last.venue_id);
  end if;
  return private.person(who) || jsonb_build_object(
    'handle', (select p.handle from public.profiles p where p.id = who),
    'since', private.iso(since),
    'level', private.level_for(private.earned(who)) -> 'level',
    'lastVisit', case when venue is not null then jsonb_build_object('venue', venue,
      'date', to_char(last.at at time zone private.cfg_text('city', 'timezone'), 'YYYY-MM-DD')) end);
end $$;

create or replace function private.friend_invite(c text, out host uuid, out state text, out expires_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare i public.friend_invites;
begin
  select * into i from public.friend_invites x where x.code = private.clean_code(c);
  host := i.user_id;
  expires_at := i.expires_at;
  state := case
    when i.code is null or (i.closed_at < i.expires_at and i.uses < private.cfg_int('friends', 'inviteUses')) or private.is_asleep(host) then 'gone'
    when i.closed_at is not null or i.expires_at <= now() or i.uses >= private.cfg_int('friends', 'inviteUses') then 'expired'
    else 'ok' end;
end $$;

create or replace function public.api_friends_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me();
begin
  return coalesce((
    select jsonb_agg(private.friend_view(x.id, x.since) order by x.name collate pg_catalog."pl-x-icu", x.id)
      from (select o.id, o.name, f.since from public.friends f
              join public.profiles o on o.id = case when f.a = me then f.b else f.a end
             where me in (f.a, f.b) and private.are_friends(f.a, f.b)) x), '[]');
end $$;

create function private.drop_asks(a uuid, b uuid) returns void
language sql volatile security definer set search_path = '' as $$
  delete from public.friend_asks x where (x.user_id = $1 and x.to_id = $2) or (x.user_id = $2 and x.to_id = $1);
$$;

/** Jedyne miejsce, w którym powstaje znajomość. `who` słyszy o niej. Woła się pod `lock_pair`. */
create function private.befriend(me uuid, who uuid, host uuid default null) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare most integer := private.cfg_int('friends', 'max');
begin
  if (select count(*) from public.friends f where me in (f.a, f.b)) >= most or (select count(*) from public.friends f where who in (f.a, f.b)) >= most then
    perform private.over_limit('friends', most);
  end if;
  insert into public.friends (a, b, since, invited_by) values (least(me, who), greatest(me, who), now(), host);
  perform private.drop_asks(me, who);
  perform private.notify(who, 'friend_joined', jsonb_build_object('name', private.stranger_name(me)), '{"to":"friends"}');
  return now();
end $$;

create or replace function public.api_friends_accept(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  out jsonb := private.once(me, 'friends.accept', p);
  i record;
  since timestamptz;
begin
  if out is not null then return out; end if;
  perform private.need_flag('friends');
  perform private.codes_left(me);
  select * into i from private.friend_invite(p ->> 'code');
  if i.host is not null then
    perform private.lock_pair(me, i.host);
    -- pod blokadą jeszcze raz: ktoś mógł właśnie odwołać zaproszenie albo mnie zablokować
    select * into i from private.friend_invite(p ->> 'code');
  end if;
  if i.host is null or i.state = 'gone' then
    return private.once_done(me, 'friends.accept', p, private.wrong_code(me));
  elsif i.host = me then
    perform private.conflict('already_member');
  end if;
  select f.since into since from public.friends f where f.a = least(me, i.host) and f.b = greatest(me, i.host);
  if since is null then
    if private.is_blocked(me, i.host) or exists (select 1 from public.profiles h where h.id = i.host and h.blocked_at is not null) then
      return private.once_done(me, 'friends.accept', p, private.wrong_code(me));
    elsif i.state = 'expired' then
      perform private.fail('expired', jsonb_build_object('at', private.iso(i.expires_at)));
    end if;
    since := private.befriend(me, i.host, i.host);
    update public.friend_invites x set uses = x.uses + 1 where x.code = private.clean_code(p ->> 'code');
  end if;
  return private.once_done(me, 'friends.accept', p, private.friend_view(i.host, since));
end $$;

/** Blokada kasuje też prośby w obie strony. Wyzwalacz, bo samą blokadę zakłada metoda z rozmów (0021). */
create function private.block_drops_asks() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.drop_asks(new.user_id, new.blocked_id);
  return null;
end $$;
create trigger friend_blocks_asks after insert on public.friend_blocks for each row execute function private.block_drops_asks();
-- Kto mnie prosi, tego też mogę zablokować. Bez tego odmowa wystarczałaby tylko do następnej prośby.
select pg_temp.patch('public.api_friends_block(jsonb)', 'elsif not private.are_friends(me, who) and not private.share_room(me, who) then',
  $new$elsif not private.are_friends(me, who) and not private.share_room(me, who)
    and not exists (select 1 from public.friend_asks x where x.user_id = who and x.to_id = me and x.state <> 'taken_back' and private.ask_open(x.at)) then$new$);

create function private.places_of(who uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(distinct t.venue_id)::integer from public.taps t where t.user_id = who and not t.test;
$$;

create or replace function public.api_friends_ranking(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  period text := private.a_enum(p, 'period', array['month', 'all']);
  tz text := private.cfg_text('city', 'timezone');
  since timestamptz;
begin
  perform private.ok();
  if period = 'month' then
    since := private.wall(date_trunc('month', now() at time zone tz)::date, '00:00', tz);
  end if;
  return jsonb_build_object('rows', (
    select jsonb_agg(jsonb_build_object('person', private.person(x.id), 'points', x.points, 'me', x.id = me,
               -- liczba miejsc od początku i tytuł, nigdy nazwy
               'places', private.places_of(x.id), 'level', private.level_for(private.earned(x.id)) -> 'level')
             order by x.points desc, x.name collate pg_catalog."pl-x-icu", x.id)
      from (select o.id, o.name, private.earned(o.id, since) as points from public.profiles o
             where o.id = me or (o.in_friends_ranking and private.are_friends(me, o.id))) x));
end $$;

create function public.api_friends_invited(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('person', private.person(x.id), 'since', private.iso(x.since),
      -- „był już gdzieś” i nic więcej
      'visited', exists (select 1 from public.taps t where t.user_id = x.id and not t.test)) order by x.since desc, x.id desc)
    from (select o.id, f.since from public.friends f join public.profiles o on o.id = case when f.a = me then f.b else f.a end
           where me in (f.a, f.b) and f.invited_by = me and private.are_friends(f.a, f.b)
           order by f.since desc, o.id desc limit private.cfg_int('friends', 'invitedShown')) x), '[]');
end $$;
select private.expose('friends.invited', 'user');

/* ──────────────────────────────────────────────────────── nick i prośby ── */

/** `cleanHandle` z business.ts: „@Ola.K ” → „ola.k”. */
create function private.clean_handle(t text) returns text
language sql immutable parallel safe set search_path = '' as $$ select lower(regexp_replace(btrim(left(t, 200), E' \n\t\r\u00a0'), '^@', '')); $$;
create function private.is_handle(h text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(length(h) between private.cfg_int('handle', 'min') and private.cfg_int('handle', 'max') and h ~ '^[a-z][a-z0-9]*(?:[._][a-z0-9]+)*$', false);
$$;
/** Słowo zastrzeżone (także z cyframi za sobą: „admin7” udaje tak samo), cudzy nick albo czyjś, z którego dopiero zrezygnował. */
create function private.handle_taken(h text, me uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.cfg('handle', 'reserved') ? regexp_replace(h, '[._]?\d*$', '')
      or exists (select 1 from public.profiles p where p.handle = h and p.id <> me)
      or exists (select 1 from public.handle_holds x where x.handle = h and x.user_id <> me and x.until > now());
$$;

create function private.set_handle(me uuid, h text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  x public.profiles;
  mine boolean;
  next_at timestamptz;
begin
  select * into x from public.profiles p where p.id = me;
  if h is not distinct from x.handle then
    return;
  end if;
  if h is not null then
    -- dwie osoby biorą ten sam nick w tej samej chwili: druga czeka i dostaje „zajęty”
    perform pg_advisory_xact_lock(hashtextextended('handle:' || h, 0));
    if private.handle_taken(h, me) then
      perform private.conflict('taken');
    end if;
    -- własny, z którego zrezygnowała, może wrócić od razu
    mine := exists (select 1 from public.handle_holds z where z.handle = h and z.user_id = me);
    next_at := x.handle_at + make_interval(days => private.cfg_int('handle', 'changeDays'));
    if not mine and next_at > now() then
      perform private.fail('too_soon', jsonb_build_object('nextAt', private.iso(next_at)));
    end if;
    delete from public.handle_holds z where z.handle = h;
  end if;
  if x.handle is not null then
    insert into public.handle_holds as z (handle, user_id, until) values (x.handle, me, now() + make_interval(days => private.cfg_int('handle', 'holdDays')))
    on conflict (handle) do update set user_id = excluded.user_id, until = excluded.until;
  end if;
  -- Sama rezygnacja nie liczy czasu od nowa, inaczej zmiana zdania kosztowałaby kolejne dwa tygodnie.
  update public.profiles p set handle = h, handle_at = case when h is null then p.handle_at else now() end where p.id = me;
end $$;

create function public.api_profile_check_handle(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  h text := private.clean_handle(p ->> 'handle');
begin
  return jsonb_build_object('state', case
    when not private.is_handle(h) then 'format'
    when exists (select 1 from public.profiles x where x.id = me and x.handle = h) then 'mine'
    when private.handle_taken(h, me) then 'taken' else 'free' end);
end $$;
select private.expose('profile.checkHandle', 'user');

create function private.ask_open(at timestamptz) returns boolean
language sql stable security definer set search_path = '' as $$ select at > now() - make_interval(days => private.cfg_int('friends', 'askDays')); $$;

create function private.friend_state(me uuid, who uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when who = me then 'me'
    when private.are_friends(me, who) then 'friend'
    when exists (select 1 from public.friend_asks x where x.user_id = who and x.to_id = me and x.state = 'waiting' and private.ask_open(x.at)) then 'asks'
    when exists (select 1 from public.friend_asks x where x.user_id = me and x.to_id = who and x.state in ('waiting', 'refused') and private.ask_open(x.at)) then 'asked'
    else 'stranger' end;
$$;

/** Tylko cały nick. null = nikogo takiego nie ma albo nie chce być znaleziony: tych dwóch rzeczy nie da się odróżnić. */
create function private.find_person(me uuid, typed text) returns uuid
language sql stable security definer set search_path = '' as $$
  select p.id from public.profiles p
   where p.handle = private.clean_handle(typed) and p.blocked_at is null and p.terms_version is not null and p.deletion_why is distinct from 'chosen'
     and not private.is_blocked(me, p.id)
     -- wyłączone znaczy: obcy mnie nie znajdą. Kogo znam albo kogo sama poprosiłam, ten tak.
     and (p.findable or private.friend_state(me, p.id) <> 'stranger');
$$;
create function private.found_view(me uuid, who uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare state text := private.friend_state(me, who);
begin
  return (select jsonb_build_object('person', case when state in ('friend', 'me') then private.person(who) else private.stranger(who) end, 'handle', p.handle, 'state', state)
    from public.profiles p where p.id = who);
end $$;
/** Osoba, której jeszcze nie znam: samo imię. */
create function private.stranger(who uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'name', private.stranger_name(p.id), 'avatar', p.avatar) from public.profiles p where p.id = who;
$$;

create function public.api_friends_find(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me();
begin
  perform private.need_flag('friends');
  perform private.rate_take('handle', me::text, private.cfg_int('friends', 'findsPerHour'), interval '1 hour', 'lookups');
  return private.found_view(me, private.find_person(me, p ->> 'handle'));
end $$;
select private.expose('friends.find', 'user');

/** Zły nick jest zwracany, nie zgłaszany (`counted`): odmowa cofnęłaby licznik i pytać dałoby się bez końca. */
create function public.api_friends_ask(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  most integer := private.cfg_int('friends', 'asks');
  who uuid;
  state text;
begin
  perform private.need_flag('friends');
  perform private.throttle(me);
  perform private.rate_take('handle', me::text, private.cfg_int('friends', 'findsPerHour'), interval '1 hour', 'lookups');
  who := private.find_person(me, p ->> 'handle');
  if who is not null and who <> me then
    perform private.lock_pair(me, who);
    who := private.find_person(me, p ->> 'handle');
  end if;
  if who is null or who = me then
    return '{"error":{"code":"not_found","details":{}}}';
  end if;
  state := private.friend_state(me, who);
  if state = 'asks' then
    perform private.befriend(me, who);
  elsif state = 'stranger' then
    if (select count(*) from public.friend_asks x where x.user_id = me and x.state in ('waiting', 'refused') and private.ask_open(x.at)) >= most then
      perform private.over_limit('friend_asks', most);
    end if;
    -- cofnięta i wysłana jeszcze raz: czeka jak przedtem i drugi raz nie dzwoni
    update public.friend_asks x set state = case x.state when 'refused_back' then 'refused' else 'waiting' end where x.user_id = me and x.to_id = who and private.ask_open(x.at);
    if not found then
      insert into public.friend_asks as x (user_id, to_id) values (me, who)
      on conflict (user_id, to_id) do update set id = gen_random_uuid(), at = now(), state = 'waiting';
      perform private.notify(who, 'friend_ask', jsonb_build_object('name', private.stranger_name(me)), '{"to":"friends"}');
    end if;
  end if;
  return private.found_view(me, who);
end $$;
select private.expose('friends.ask', 'user');

/** Prośby, na które mam odpowiedzieć. */
create function private.asks_to(me uuid) returns setof public.friend_asks
language sql stable security definer set search_path = '' as $$
  select x.* from public.friend_asks x join public.profiles p on p.id = x.user_id and p.blocked_at is null and p.deletion_why is distinct from 'chosen'
   where x.to_id = me and x.state = 'waiting' and private.ask_open(x.at);
$$;

create function public.api_friends_asks(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me();
begin
  return jsonb_build_object(
    'toMe', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'person', private.stranger(o.id), 'handle', o.handle, 'at', private.iso(x.at)) order by x.at desc, x.id desc)
      from private.asks_to(me) x join public.profiles o on o.id = x.user_id), '[]'),
    -- odmowa wygląda jak czekanie, także tutaj
    'mine', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'person', private.stranger(o.id), 'handle', o.handle, 'at', private.iso(x.at)) order by x.at desc, x.id desc)
      from public.friend_asks x join public.profiles o on o.id = x.to_id where x.user_id = me and x.state in ('waiting', 'refused') and private.ask_open(x.at)), '[]'));
end $$;
select private.expose('friends.asks', 'user');

create function public.api_friends_answer(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  done jsonb := private.once(me, 'friends.answer', p);
  ask uuid := private.a_id(p, 'askId');
  yes boolean := private.a_bool(p, 'accept', true);
  who uuid;
begin
  if done is not null then return done; end if;
  perform private.need_flag('friends');
  perform private.ok();
  select x.user_id into who from public.friend_asks x where x.id = ask and x.to_id = me;
  if who is not null then
    perform private.lock_pair(me, who);
    perform 1 from public.friend_asks x where x.id = ask and x.to_id = me and x.state in ('waiting', 'refused') and private.ask_open(x.at);
  end if;
  if who is null or not found then
    perform private.not_found();
  end if;
  if not yes then
    update public.friend_asks x set state = 'refused' where x.id = ask;
    return private.once_done(me, 'friends.answer', p, '{"friend":null}');
  end if;
  return private.once_done(me, 'friends.answer', p, jsonb_build_object('friend', private.friend_view(who, private.befriend(me, who))));
end $$;
select private.expose('friends.answer', 'user');

create function public.api_friends_cancel_ask(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  ask uuid := private.a_id(p, 'askId');
begin
  perform private.ok();
  perform private.throttle(me);
  update public.friend_asks x set state = case x.state when 'waiting' then 'taken_back' else 'refused_back' end where x.id = ask and x.user_id = me and x.state in ('waiting', 'refused');
  return '{"ok":true}';
end $$;
select private.expose('friends.cancelAsk', 'user');

/* ────────────────────────────────────────────────────────────── profil ── */

create or replace function private.me_view(who uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.person(p.id) || jsonb_build_object(
    'email', coalesce(p.email, ''), 'locale', p.locale, 'interests', to_jsonb(p.interests), 'createdAt', private.iso(p.created_at),
    'termsAccepted', p.terms_version is not distinct from private.cfg_text('terms', 'guest'), 'offersConsent', p.offers_consent,
    'privacy', jsonb_build_object('friendsSeeVisits', p.friends_see_visits, 'inFriendsRanking', p.in_friends_ranking, 'findableByHandle', p.findable),
    'isAdmin', private.is_admin(p.id),
    'blocked', case when p.blocked_at is not null then
      jsonb_build_object('reason', coalesce(p.blocked_reason, 'other'), 'text', coalesce(p.blocked_text, ''), 'at', private.iso(p.blocked_at)) end,
    'deletion', case when p.deletion_at is not null then
      jsonb_build_object('requestedAt', private.iso(p.deletion_at), 'dueAt', private.iso(p.deletion_due_at), 'why', coalesce(p.deletion_why, 'venue')) end,
    'handle', p.handle, 'phone', p.phone, 'city', p.city, 'birthYear', p.birth_year)
    from public.profiles p where p.id = who;
$$;

create function private.this_year() returns integer
language sql stable security definer set search_path = '' as $$ select extract(year from now() at time zone private.cfg_text('city', 'timezone'))::integer; $$;
/** `oldEnough` z business.ts: sam rok rozstrzyga wszystko poza jednym rokiem życia, w którym urodziny mogą być jeszcze przed nami. */
create function private.old_enough(born integer, age integer) returns text
language sql stable security definer set search_path = '' as $$
  select case when d > age then 'yes' when d = age then 'ask' when d < age then 'no' end from (select private.this_year() - born as d) x;
$$;

create or replace function public.api_profile_accept_terms(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me(true);
  lang text := private.a_enum(p, 'locale', array['pl', 'en', 'it']);
  offers boolean := private.a_bool(p, 'offersConsent', true);
  sixteen boolean := coalesce(p -> 'age16' = 'true', false);
  age_year integer := private.a_int(p, 'birthYear', 1900, private.this_year(), false);
  typed text;
  now_is text := private.cfg_text('terms', 'guest');
  old public.profiles;
begin
  perform private.throttle(me);
  select * into old from public.profiles x where x.id = me;
  -- Aplikacja sprzed roku urodzenia przysyła samo `age16`. Kto raz przyjął regulamin, ten już to powiedział.
  if p ->> 'birthYear' is null and old.terms_version is null and not sixteen then perform private.bad('birthYear', 'required'); end if;
  typed := private.a_line(p, 'name', private.cfg_int('text', 'personName'), coalesce(old.name, '') = '');
  perform private.ok();
  if age_year is not null then
    case private.old_enough(age_year, private.cfg_int('limits', 'minAge'))
      when 'no' then perform private.not_allowed('age');
      when 'ask' then if not sixteen then perform private.invalid('age16', 'required'); end if;
      else null;
    end case;
  end if;
  if p ->> 'version' is distinct from now_is then
    perform private.conflict('changed');
  end if;
  -- powtórka po zgubionej odpowiedzi nie dopisuje drugiej zgody
  insert into public.consents (user_id, kind, granted, version)
  select me, k.kind, k.yes, now_is from (values ('terms', true), ('age16', true), ('offers', offers)) k(kind, yes)
   where (old.terms_version is distinct from now_is and (k.kind <> 'age16' or sixteen or age_year is not null)) or (k.kind = 'offers' and old.offers_consent is distinct from offers);
  update public.profiles x set terms_version = now_is, terms_at = case when x.terms_version = now_is then x.terms_at else now() end,
    locale = lang, offers_consent = offers, name = coalesce(typed, x.name), birth_year = coalesce(age_year, x.birth_year) where x.id = me;
  return private.session_view(me);
end $$;

create or replace function public.api_profile_update(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  typed text;
  lang text;
  liked text[];
  secret jsonb := case when jsonb_typeof(p -> 'privacy') = 'object' then p -> 'privacy' else '{}' end;
  sees boolean := private.a_bool(secret, 'friendsSeeVisits', false, 'privacy.friendsSeeVisits');
  ranked boolean := private.a_bool(secret, 'inFriendsRanking', false, 'privacy.inFriendsRanking');
  found_by boolean := private.a_bool(secret, 'findableByHandle', false, 'privacy.findableByHandle');
  call_at text := private.a_phone(p, 'phone');
  town text := private.a_enum(p, 'city', array(select jsonb_array_elements_text(private.cfg('cities'))), false);
  age_year integer := private.a_int(p, 'birthYear', 1900, private.this_year(), false);
  nick text := case when jsonb_typeof(p -> 'handle') = 'string' then private.clean_handle(p ->> 'handle') end;
  old text;
begin
  perform private.throttle(me);
  if p ? 'name' then typed := private.a_line(p, 'name', private.cfg_int('text', 'personName'), true); end if;
  if p ? 'locale' then lang := private.a_enum(p, 'locale', array['pl', 'en', 'it']); end if;
  if p ? 'interests' then
    liked := private.a_enums(p, 'interests', array(select jsonb_object_keys(private.cfg('interests'))));
    if liked is null then perform private.bad('interests', 'unknown'); end if;
  end if;
  if private.old_enough(age_year, private.cfg_int('limits', 'minAge')) = 'no' then perform private.bad('birthYear', 'too_big'); end if;
  if nick is not null and not private.is_handle(nick) then perform private.bad('handle', 'format'); end if;
  perform private.ok();
  perform private.lock_person(me);
  select x.avatar into old from public.profiles x where x.id = me;
  -- to samo zdjęcie wysłane drugi raz nie jest nowe
  if p ->> 'avatar' is not null and p ->> 'avatar' is distinct from old and not coalesce(private.owns_file(p ->> 'avatar', 'avatar', me), false) then
    perform private.invalid('avatar', 'unknown');
  end if;
  update public.profiles x set name = coalesce(typed, x.name), locale = coalesce(lang, x.locale), interests = coalesce(liked, x.interests),
    friends_see_visits = coalesce(sees, x.friends_see_visits), in_friends_ranking = coalesce(ranked, x.in_friends_ranking), findable = coalesce(found_by, x.findable),
    phone = case when p ? 'phone' then call_at else x.phone end, city = case when p ? 'city' then town else x.city end,
    birth_year = case when p ? 'birthYear' then age_year else x.birth_year end,
    avatar = case when p ? 'avatar' then p ->> 'avatar' else x.avatar end where x.id = me;
  if p ? 'handle' then perform private.set_handle(me, nick); end if;
  return private.me_view(me);
end $$;

create function public.api_profile_counts(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me();
begin
  return jsonb_build_object(
    'savedVenues', (select count(*) from public.saved_venues s where s.user_id = me and private.is_public(s.venue_id)),
    'savedEvents', (select count(*) from public.saved_events s join public.events e on e.id = s.event_id
      where s.user_id = me and private.event_end(e.starts_at, e.ends_at) > now() and private.event_visible(e.id, me)),
    'collections', (select count(*) from public.collections c where c.user_id = me),
    'coupons', (select count(*) from public.claims c where c.user_id = me and c.status = 'active' and c.expires_at > now()),
    'plans', (select count(*) from public.plans l where l.user_id = me),
    'bookings', (select count(*) from public.bookings b where b.user_id = me and b.starts_at > now() and private.booking_status(b) in ('pending', 'confirmed')),
    'places', private.places_of(me),
    'friends', (select count(*) from public.friends f where me in (f.a, f.b) and private.are_friends(f.a, f.b)));
end $$;
select private.expose('profile.counts', 'user');

/* ────────────────────────────────────────────── czego komuś brakuje ── */

create function private.wishes_of(me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('kind', w.kind, 'value', w.value, 'at', private.iso(w.at)) order by w.at desc, w.kind desc, w.key desc), '[]')
    from public.wishes w where w.user_id = $1;
$$;
create function public.api_profile_wishes(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
begin return private.wishes_of(private.me()); end $$;
select private.expose('profile.wishes', 'user');

create function public.api_profile_wish(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  what text := private.a_enum(p, 'kind', array['city', 'language']);
  yes boolean := private.a_bool(p, 'wanted', true);
  said text := private.a_line(p, 'value', private.cfg_int('wish', 'cityName'), true);
  most integer;
begin
  perform private.throttle(me);
  if what = 'language' and said is not null and not private.cfg('wish', 'languageCodes') ? said then
    perform private.bad('value', 'unknown');
  -- „Kraków 30-001”, adres strony i telefon to nie miasto
  elsif what = 'city' and said !~ '^[[:alpha:]][[:alpha:]\u0300-\u036F ''’.-]*$' then
    perform private.bad('value', 'format');
  end if;
  perform private.ok();
  perform private.lock_person(me);
  if not yes then
    delete from public.wishes w where w.user_id = me and w.kind = what and w.key = private.bare(said);
  elsif not exists (select 1 from public.wishes w where w.user_id = me and w.kind = what and w.key = private.bare(said)) then
    most := private.cfg_int('wish', case what when 'city' then 'cities' else 'languages' end);
    if (select count(*) from public.wishes w where w.user_id = me and w.kind = what) >= most then
      perform private.over_limit('wishes', most);
    end if;
    insert into public.wishes (user_id, kind, key, value) values (me, what, private.bare(said), said);
  end if;
  return private.wishes_of(me);
end $$;
select private.expose('profile.wish', 'user');

/** Same liczby. Kto prosił, nie wie nawet admin. Pisownia taka jak u pierwszej osoby. */
create function public.api_admin_wishes_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.admin();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('kind', x.kind, 'value', x.value, 'people', x.people, 'lastAt', private.iso(x.last_at))
      order by x.people desc, x.last_at desc, x.value collate "C")
    from (select w.kind, (array_agg(w.value order by w.at, w.user_id))[1] as value, count(*) as people, max(w.at) as last_at from public.wishes w group by w.kind, w.key) x), '[]');
end $$;
select private.expose('admin.wishes.list', 'user');

/* ─────────────────────────────────────────────────────────── kolekcje ── */

create function private.collection_view(c public.collections) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return jsonb_build_object('id', c.id, 'name', c.name, 'updatedAt', private.iso(c.updated_at), 'venues', coalesce((
    select jsonb_agg(private.venue_ref(u.id) order by u.i) from unnest(c.venue_ids) with ordinality u(id, i) where private.is_public(u.id)), '[]'));
end $$;
create function private.collections_of(me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.collection_view(c) order by c.updated_at desc, c.id desc), '[]') from public.collections c where c.user_id = $1;
$$;
create function private.my_collection(me uuid, p jsonb) returns public.collections
language plpgsql security definer set search_path = '' as $$
declare c public.collections;
begin
  select * into c from public.collections x where x.id = private.to_id(p ->> 'collectionId') and x.user_id = me;
  if c.id is null then
    perform private.not_found();
  end if;
  return c;
end $$;
/** Bez powtórzeń, w podanej kolejności, bez miejsc, których już nie ma: reszta ma się dać zapisać. */
create function private.places_in(v jsonb, me uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(x.id order by x.i), '{}') from (
    select e #>> '{}' as id, min(i) as i from jsonb_array_elements(v) with ordinality u(e, i) where jsonb_typeof(e) = 'string' group by 1) x where private.may_see(x.id, me);
$$;
create function private.collections_left(me uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare most integer := private.cfg_int('collection', 'perPerson');
begin
  if (select count(*) from public.collections c where c.user_id = me) >= most then
    perform private.over_limit('collections', most);
  end if;
end $$;

create function public.api_collections_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
begin return private.collections_of(private.me()); end $$;
select private.expose('collections.list', 'user');

create function public.api_collections_get(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  near jsonb := private.a_place(p, 'near');
  c public.collections;
begin
  perform private.ok();
  c := private.my_collection(me, p);
  return private.collection_view(c) || jsonb_build_object('venues', coalesce((
    select jsonb_agg(private.venue_card(u.id, me, private.lat(near), private.lng(near)) order by u.i) from unnest(c.venue_ids) with ordinality u(id, i) where private.is_public(u.id)), '[]'));
end $$;
select private.expose('collections.get', 'user');

create function public.api_collections_save(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  done jsonb := private.once(me, 'collections.save', p);
  c public.collections;
  title text;
begin
  if done is not null then return done; end if;
  perform private.lock_person(me);
  if p ->> 'collectionId' is not null then
    c := private.my_collection(me, p);
  end if;
  title := case when p ->> 'name' is null and c.id is not null then c.name else private.a_line(p, 'name', private.cfg_int('text', 'roomName'), true) end;
  if p ->> 'venueIds' is not null then
    if jsonb_typeof(p -> 'venueIds') <> 'array' then
      perform private.bad('venueIds', 'format');
    elsif (select count(distinct e) from jsonb_array_elements(p -> 'venueIds') e) > private.cfg_int('collection', 'venues') then
      perform private.bad('venueIds', 'too_big');
    end if;
  end if;
  perform private.ok();
  if p ->> 'venueIds' is not null then
    c.venue_ids := private.places_in(p -> 'venueIds', me);
  end if;
  if c.id is null then
    perform private.collections_left(me);
    insert into public.collections (user_id, name, venue_ids) values (me, title, coalesce(c.venue_ids, '{}')) returning * into c;
  else
    update public.collections x set name = title, venue_ids = c.venue_ids, updated_at = now() where x.id = c.id returning * into c;
  end if;
  return private.once_done(me, 'collections.save', p, private.collection_view(c));
end $$;
select private.expose('collections.save', 'user');

create function public.api_collections_put(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  most integer := private.cfg_int('collection', 'venues');
  v text := private.a_key(p, 'venueId');
  inside boolean;
  c public.collections;
begin
  perform private.throttle(me);
  perform private.lock_person(me);
  c := private.my_collection(me, p);
  inside := private.a_bool(p, 'inside', true);
  perform private.ok();
  if (v = any (c.venue_ids)) = inside then
    return private.collection_view(c);
  elsif inside and not private.may_see(v, me) then
    perform private.not_found();
  elsif inside and cardinality(c.venue_ids) >= most then
    perform private.over_limit('collections', most);
  end if;
  update public.collections x set venue_ids = case when inside then x.venue_ids || v else array_remove(x.venue_ids, v) end, updated_at = now() where x.id = c.id returning * into c;
  return private.collection_view(c);
end $$;
select private.expose('collections.put', 'user');

create function public.api_collections_remove(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me();
begin
  perform private.throttle(me);
  delete from public.collections c where c.id = private.to_id(p ->> 'collectionId') and c.user_id = me;
  return '{"ok":true}';
end $$;
select private.expose('collections.remove', 'user');

/** Listy, które dotąd leżały w telefonie. Drugi raz to samo nic nie zmienia, a to, co już tu jest, zostaje. */
create function public.api_collections_import(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  lists jsonb := p -> 'collections';
  one jsonb;
  title text;
  c public.collections;
  ids text[];
begin
  perform private.throttle(me);
  if jsonb_typeof(lists) is distinct from 'array' or jsonb_array_length(lists) > private.cfg_int('collection', 'perPerson') then
    perform private.invalid('collections', 'format');
  end if;
  perform private.lock_person(me);
  -- od ostatniej, każda chwilę później: pierwsza na telefonie zostaje pierwsza
  for one in select e from jsonb_array_elements(lists) with ordinality u(e, i) order by i desc loop
    title := left(regexp_replace(private.clean(one ->> 'name'), '\s+', ' ', 'g'), private.cfg_int('text', 'roomName'));
    continue when coalesce(title, '') = '' or jsonb_typeof(one -> 'venueIds') is distinct from 'array';
    c := null;
    select * into c from public.collections x where x.user_id = me and private.bare(x.name) = private.bare(title) order by x.updated_at desc, x.id desc limit 1;
    select array_agg(y.id order by y.i) into ids from (
      select u.id, u.i from unnest(coalesce(c.venue_ids, '{}') || array(select z from unnest(private.places_in(one -> 'venueIds', me)) z where z <> all (coalesce(c.venue_ids, '{}'))))
        with ordinality u(id, i) order by u.i limit private.cfg_int('collection', 'venues')) y;
    ids := coalesce(ids, '{}');
    if c.id is null then
      perform private.collections_left(me);
      insert into public.collections (user_id, name, venue_ids, updated_at) values (me, title, ids, clock_timestamp());
    elsif cardinality(ids) > cardinality(c.venue_ids) then
      update public.collections x set venue_ids = ids, updated_at = clock_timestamp() where x.id = c.id;
    end if;
  end loop;
  return private.collections_of(me);
end $$;
select private.expose('collections.import', 'user');

/* ───────────────────────────────────────────────── urządzenia i adres ── */

/** `deviceOf` z src/view/api/device.ts: z tego, co przeglądarka mówi o sobie, zostaje rodzaj urządzenia. */
create function private.device_of(agent text) returns jsonb
language sql immutable parallel safe set search_path = '' as $$
  select jsonb_build_object('app', y.app, 'type', case when a ~ 'iPhone|iPod' then 'iphone' when a ~ 'iPad' or (y.app and a ~ 'Macintosh') then 'ipad'
      when a ~ 'Android' then 'android' when a ~ 'Windows|Macintosh|X11|CrOS' then 'computer' else 'other' end)
    from (select coalesce(agent, '') as a) x, lateral (select a !~ 'Instagram|FBA[NV]|Messenger|Snapchat|TikTok|musical_ly|Line/'
      and (a ~ '; wv\)' or (a ~ 'iPhone|iPad|iPod|Macintosh' and a ~ 'AppleWebKit' and a !~ 'Safari/|CriOS|FxiOS|EdgiOS')) as app) y;
$$;

create function public.api_account_devices(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me(true);
  this uuid := private.session_id();
begin
  -- adres sieci i dokładna godzina zostają w Supabase
  return coalesce((select jsonb_agg(jsonb_build_object('id', x.id) || private.device_of(x.user_agent) || jsonb_build_object('current', x.this,
      'signedInAt', private.iso(x.created_at), 'lastSeenAt', private.iso(x.seen)) order by x.this desc, x.seen desc, x.id)
    from (select s.id, s.user_agent, s.created_at, coalesce(s.id = this, false) as this,
                 date_trunc('hour', case when s.id = this then now() else coalesce(s.refreshed_at at time zone 'UTC', s.updated_at, s.created_at) end) as seen
            from auth.sessions s where s.user_id = me and (s.not_after is null or s.not_after > now()) order by 4 desc, 5 desc limit 50) x), '[]');
end $$;
select private.expose('account.devices', 'user');

/** Telefon, z którego wylogowano, nie dostaje też powiadomień. Token sprzed tej zmiany nie zna swojej sesji, więc odpada z „innymi”. */
create function private.sign_out(who uuid, ids uuid[], old_tokens boolean) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.push_tokens t where t.user_id = who and (t.session_id = any (ids) or (old_tokens and t.session_id is null));
  delete from auth.sessions s where s.user_id = who and s.id = any (ids);
  get diagnostics n = row_count;
  return n;
end $$;

create function public.api_account_sign_out_device(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me(true);
  done jsonb := private.once(me, 'account.signOutDevice', p);
  one uuid := private.to_id(p ->> 'deviceId');
begin
  if done is not null then return done; end if;
  -- to urządzenie wylogowuje się u siebie, bo musi też zapomnieć token
  if one is not distinct from private.session_id() or private.sign_out(me, array[one], false) = 0 then
    perform private.not_found();
  end if;
  return private.once_done(me, 'account.signOutDevice', p, '{"ok":true}');
end $$;
select private.expose('account.signOutDevice', 'user');

create function public.api_account_sign_out_others(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me(true);
  this uuid := private.session_id();
begin
  perform private.throttle(me);
  if this is null then
    return '{"signedOut":0}';
  end if;
  return jsonb_build_object('signedOut', private.sign_out(me, array(select s.id from auth.sessions s where s.user_id = me and s.id <> this), true));
end $$;
select private.expose('account.signOutOthers', 'user');

create or replace function public.api_push_register(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  phone text := private.a_line(p, 'token', 300, true, 10);
  os text := private.a_enum(p, 'platform', array['ios', 'android']);
begin
  perform private.throttle(me);
  perform private.ok();
  -- telefon zmienił właściciela: to, co czekało na poprzedniego, nie może zadzwonić u nowego
  delete from public.push_outbox o using public.notifications n
   where o.token = phone and o.state = 'waiting' and n.id = o.notification_id and n.user_id <> me;
  insert into public.push_tokens as t (token, user_id, platform, session_id) values (phone, me, os, private.session_id())
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, session_id = excluded.session_id, updated_at = now();
  -- Nikt nie ma stu telefonów, a każda wiadomość idzie na każdy z nich.
  delete from public.push_tokens t where t.user_id = me and t.token <> phone and t.token not in (
    select x.token from public.push_tokens x where x.user_id = me and x.token <> phone order by x.updated_at desc, x.token limit 9);
  return '{"ok":true}';
end $$;

/** Nowy adres potwierdza kod wysłany na niego (Supabase). Profil idzie za nim, a zalogowane telefony się o tym dowiadują. */
create function public.handle_user_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles p set email = new.email where p.id = new.id;
  if found and nullif(old.email, '') is not null and nullif(new.email, '') is not null then
    perform private.notify(new.id, 'email_changed', jsonb_build_object('text', new.email), '{"to":"inbox"}');
  end if;
  return null;
end $$;
revoke all on function public.handle_user_email() from public, anon, authenticated;
create trigger on_auth_user_email after update of email on auth.users
  for each row when (old.email is distinct from new.email) execute function public.handle_user_email();

/* ─────────────────────────────────────────────────────── usunięcie konta ── */

create or replace function public.api_account_delete(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me(true);
  sure boolean := private.a_bool(p, 'confirm', true);
  later boolean := coalesce(private.a_enum(p, 'when', array['now', 'later'], false) = 'later', false);
  alone boolean;
  x public.profiles;
begin
  if sure = false then perform private.bad('confirm', 'unknown'); end if;
  perform private.ok();
  perform private.lock_person(me);
  -- dwoje właścicieli odchodzi w tej samej chwili: drugie musi już widzieć, że zostało samo
  perform 1 from public.venues v where v.id in (select m.venue_id from public.venue_members m where m.user_id = me and m.role = 'owner') order by v.id for no key update;
  select * into x from public.profiles z where z.id = me;
  if x.id is null then
    perform private.fail('not_signed_in');
  -- czekanie z wyboru można skrócić, czekania na lokal nie
  elsif x.deletion_at is not null and (later or x.deletion_why is distinct from 'chosen') then
    return jsonb_build_object('status', 'scheduled', 'dueAt', private.iso(x.deletion_due_at));
  elsif private.is_admin(me) then
    lock table public.app_admins in share row exclusive mode;
    if not exists (select 1 from public.app_admins a join public.profiles o on o.id = a.user_id where a.user_id <> me and o.blocked_at is null) then
      perform private.conflict('last_one');
    end if;
  end if;
  alone := exists (select private.sole_owner_of(me));
  if not alone and not later then
    perform private.erase_person(me);
    return '{"status":"deleted"}';
  end if;
  if not alone then
    -- nikt nie ma czekać ze stolikiem na kogoś, kto się pożegnał, i nic ma już do niej nie przychodzić
    perform private.cancel_future_bookings(me);
    delete from public.push_tokens t where t.user_id = me;
  end if;
  update public.profiles z set deletion_at = now(), deletion_due_at = now() + private.cfg_int('limits', 'deletionDays') * interval '1 day',
      deletion_why = case when alone then 'venue' else 'chosen' end
   where z.id = me returning * into x;
  if alone then
    perform private.queue_add('account_deletion', me::text, null, me, '{}', '');
  else
    perform private.talk_changed(array(select r.id from public.rooms r where r.kind = 'pair' and me in (r.pair_a, r.pair_b)));
  end if;
  return jsonb_build_object('status', 'scheduled', 'dueAt', private.iso(x.deletion_due_at));
end $$;

create or replace function public.api_account_keep(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me(true);
  why text;
begin
  perform private.lock_person(me);
  select coalesce(x.deletion_why, 'venue') into why from public.profiles x where x.id = me and x.deletion_at is not null;
  if why = 'venue' then
    perform 1 from public.queue_items q where q.kind = 'account_deletion' and q.ref_id = me::text and q.status = 'open' for update;
    -- admin już się zgodził: te sekundy, które zostały, należą do niego
    if not found then perform private.conflict('too_late'); end if;
    perform private.queue_close('account_deletion', me::text);
  end if;
  if why is not null then
    update public.profiles x set deletion_at = null, deletion_due_at = null, deletion_why = null where x.id = me;
  end if;
  if why = 'chosen' then
    perform private.talk_changed(array(select r.id from public.rooms r where r.kind = 'pair' and me in (r.pair_a, r.pair_b)));
  end if;
  return private.me_view(me);
end $$;

/* ──────────────────────────────────────────── nowości w TAPI i zgody ── */

alter table public.consents drop constraint consents_kind_check;
alter table public.consents add constraint consents_kind_check check (kind in ('terms', 'biz_terms', 'age16', 'offers', 'discover', 'news'));

select pg_temp.patch('private.prefs_of(uuid)', '''discover'', x.notify_discover', '''discover'', x.notify_discover, ''news'', x.notify_news');
select pg_temp.patch('public.api_inbox_set_prefs(jsonb)', '  d boolean := private.a_bool(p, ''discover'');', $new$  d boolean := private.a_bool(p, 'discover');
  w boolean := private.a_bool(p, 'news');$new$);
select pg_temp.patch('public.api_inbox_set_prefs(jsonb)', '  update public.profiles x set notify_follows', $new$  insert into public.consents (user_id, kind, granted, version) select me, 'news', w, private.cfg_text('terms', 'guest')
    from public.profiles x where x.id = me and x.notify_news <> w;
  update public.profiles x set notify_news = coalesce(w, x.notify_news), notify_follows$new$);
select pg_temp.patch('private.notify(uuid, text, jsonb, jsonb, text, timestamptz, uuid, timestamptz)', 'when ''discover'' then p.notify_discover', 'when ''discover'' then p.notify_discover when ''news'' then p.notify_news');
select pg_temp.patch('public.edge_push_take(jsonb)', 'when ''discover'' then u.notify_discover', 'when ''discover'' then u.notify_discover when ''news'' then u.notify_news');

drop function private.adm_counts(jsonb);
drop function private.adm_reached(jsonb);
/** Kto by to dostał. Bez zgody (oferty: zgoda na oferty, nowości: zgoda na nowości) ktoś nie istnieje tu nawet jako liczba. */
create function private.adm_reached(a jsonb, about text) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select p.id from public.profiles p
   where case $2 when 'news' then p.notify_news else p.offers_consent end and p.blocked_at is null and p.terms_version is not null and p.deletion_why is distinct from 'chosen'
     and (a -> 'locales' is null or a -> 'locales' ? p.locale)
     and (a -> 'interests' is null or p.interests && array(select jsonb_array_elements_text(a -> 'interests')))
     and (a ->> 'visitedVenueId' is null or exists (select 1 from public.taps t where t.user_id = p.id and not t.test and t.venue_id = a ->> 'visitedVenueId'))
     and (a -> 'quietDays' is null or not exists (select 1 from public.taps t where t.user_id = p.id and not t.test and t.at > now() - make_interval(days => (a ->> 'quietDays')::integer)));
$$;
create function private.adm_counts(a jsonb, about text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('people', count(*), 'pushes', count(*) filter (where exists (select 1 from public.push_tokens k where k.user_id = r)))
    from private.adm_reached($1, $2) r;
$$;
select pg_temp.patch('private.adm_deliver(uuid)', 'private.adm_counts(x.audience)', 'private.adm_counts(x.audience, x.topic)');
select pg_temp.patch('private.adm_deliver(uuid)', 'private.adm_reached(x.audience)', 'private.adm_reached(x.audience, x.topic)');
select pg_temp.patch('private.adm_deliver(uuid)', 'select p.id, ''broadcast'', w.title', 'select p.id, case x.topic when ''news'' then ''news'' else ''broadcast'' end, w.title');
select pg_temp.patch('private.adm_deliver(uuid)', 'private.cfg(''notifications'', ''broadcast'')', 'private.cfg(''notifications'', case x.topic when ''news'' then ''news'' else ''broadcast'' end)');
select pg_temp.patch('private.adm_broadcast_view(uuid)', '''audience'', x.audience,', '''audience'', x.audience, ''topic'', x.topic,');
select pg_temp.patch('public.api_admin_broadcast_estimate(jsonb)', '  a jsonb := private.adm_audience(p);', $new$  a jsonb := private.adm_audience(p);
  about text := coalesce(private.a_enum(p, 'topic', array['offers', 'news'], false), 'offers');$new$);
select pg_temp.patch('public.api_admin_broadcast_estimate(jsonb)', 'private.adm_counts(a)', 'private.adm_counts(a, about)');
-- Oferty i nowości liczą się osobno: nowości wychodzą najwyżej raz na cztery tygodnie.
select pg_temp.patch('public.api_admin_broadcast_send(jsonb)', '  most integer := private.cfg_int(''limits'', ''broadcastsPerWeek'');', $new$  about text := coalesce(private.a_enum(p, 'topic', array['offers', 'news'], false), 'offers');
  most integer := case about when 'news' then 1 else private.cfg_int('limits', 'broadcastsPerWeek') end;
  span interval := make_interval(days => case about when 'news' then private.cfg_int('limits', 'newsEveryDays') else 7 end);$new$);
select pg_temp.patch('public.api_admin_broadcast_send(jsonb)', 'where x.status <> ''cancelled''', 'where x.status <> ''cancelled'' and x.topic = about');
select pg_temp.patch('public.api_admin_broadcast_send(jsonb)', 'x.send_at > goes_at - interval ''7 days'' and x.send_at < goes_at + interval ''7 days''', 'x.send_at > goes_at - span and x.send_at < goes_at + span');
select pg_temp.patch('public.api_admin_broadcast_send(jsonb)', 'near[cardinality(near) - most + 1] + interval ''7 days''', 'near[cardinality(near) - most + 1] + span');
select pg_temp.patch('public.api_admin_broadcast_send(jsonb)', '(title, body, link, audience, send_at, created_by) values (title, body, link, audience, goes_at, me)',
  '(title, body, link, audience, topic, send_at, created_by) values (title, body, link, audience, about, goes_at, me)');

/** „Nowy kawałek miasta”: w powiadomieniach, bez dzwonka. Wyzwalacz, bo samą wizytę zapisuje metoda z drzwi (0011). */
create function private.quarter_uncovered() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify(new.user_id, 'quarter_uncovered', jsonb_build_object('venue', (select v.name from public.venues v where v.id = new.venue_id),
    'text', (select count(distinct t.cell)::text from public.taps t where t.user_id = new.user_id and t.cell <> '-')), '{"to":"points"}');
  return null;
end $$;
create trigger taps_quarter after insert on public.taps for each row when (new.cell_new and not new.test) execute function private.quarter_uncovered();

/* ───────────────────────────────────── wylogowane urządzenie a pliki ── */

-- Magazyn pyta te dwie funkcje wprost. Też mają widzieć, że sesji już nie ma.
select pg_temp.patch('private.may_upload(text, text)', 'p.id = auth.uid()', 'p.id = private.viewer()');
select pg_temp.patch('private.may_open_file(text, text)', 'p.id = auth.uid()', 'p.id = private.viewer()');

/* ─────────────────────────────────────────────── kopia moich danych ── */

select pg_temp.patch('public.api_account_export(jsonb)', '    ''blocked'', (select coalesce(', $new$    'friendRequests', (select coalesce(jsonb_agg(jsonb_build_object('to', private.stranger_name(a.to_id), 'at', private.iso(a.at)) order by a.at), '[]')
      from public.friend_asks a where a.user_id = me and a.state in ('waiting', 'refused')),
    'oldHandles', (select coalesce(jsonb_agg(jsonb_build_object('handle', h.handle, 'heldUntil', private.iso(h.until)) order by h.until), '[]') from public.handle_holds h where h.user_id = me),
    'collections', (select coalesce(jsonb_agg(jsonb_build_object('name', c.name, 'updatedAt', private.iso(c.updated_at),
        'venues', (select coalesce(jsonb_agg(v.name order by u.i), '[]') from unnest(c.venue_ids) with ordinality u(id, i) join public.venues v on v.id = u.id)) order by c.updated_at), '[]')
      from public.collections c where c.user_id = me),
    'wishes', (select coalesce(jsonb_agg(jsonb_build_object('kind', w.kind, 'value', w.value, 'at', private.iso(w.at)) order by w.at), '[]') from public.wishes w where w.user_id = me),
    'blocked', (select coalesce($new$);

/* ──────────────────────────────────────────────────────────────── zamek ── */

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_catalog.pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname not in ('may_upload', 'may_open_file') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  for f in select p.oid::regprocedure from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'api\_%'
             and not coalesce(p.proconfig, '{}') @> array['jit=off'] loop
    execute format('alter function %s set jit = off', f);
  end loop;
end $$;
drop function pg_temp.patch(regprocedure, text, text);
