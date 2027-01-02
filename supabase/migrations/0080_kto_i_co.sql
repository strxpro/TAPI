-- „Kto i co”: dwa nowe pytania na koncie („Z kim najczęściej wychodzisz?”, „Gdzie mieszkasz?”), liczniki użycia bez osoby
-- i jeden ekran w panelu, który z obu robi grupy.
--
-- Prywatność. Odpowiedzi widzi tylko ich właściciel: są w `me_view`, więc także w jego paczce z danymi, i znikają razem
-- z kontem. Panel dostaje same liczby, a grupa mniejsza niż 5 osób nie ma liczby wcale. `usage_daily` nie wie, kto ani z jakiego
-- telefonu: to jeden wiersz na dzień, miejscowość, część aplikacji i czynność. Dlatego nie ma tu też limitu na adres, tylko
-- limit dla wszystkich naraz.

alter table public.profiles
  -- te same słowa co GOES_WITH w business.ts
  add column goes_with text check (goes_with in ('friends', 'partner', 'family', 'alone', 'work')),
  add column home      text references public.towns;
create index profiles_home on public.profiles (home) where home is not null;

/** Zmienia jedno zdanie w funkcji, która jest już w bazie, i zatrzymuje migrację, gdy tego zdania nie ma. Znika razem z plikiem. */
create function pg_temp.patch_0080(f regprocedure, was text, becomes text) returns void
language plpgsql as $$
declare body text := pg_get_functiondef(f);
begin
  if length(body) - length(replace(body, was, '')) <> length(was) then
    raise exception 'W % nie ma dokładnie jednego: %', f, was;
  end if;
  execute replace(body, was, becomes);
end $$;

select pg_temp.patch_0080('private.me_view(uuid)', $was$'heardFrom', p.heard_from, $was$,
  $new$'heardFrom', p.heard_from, 'goesWith', p.goes_with, 'home', private.town_view(p.home), $new$);

select pg_temp.patch_0080('public.api_profile_update(jsonb)', $was$  nick text := case when jsonb_typeof(p -> 'handle')$was$,
  $new$  goes text := private.a_enum(p, 'goesWith', array['friends', 'partner', 'family', 'alone', 'work'], false);
  lives text := private.a_town(p, 'home');
  nick text := case when jsonb_typeof(p -> 'handle')$new$);
select pg_temp.patch_0080('public.api_profile_update(jsonb)', $was$    heard_from = case when p ? 'heardFrom' then heard else x.heard_from end,$was$,
  $new$    heard_from = case when p ? 'heardFrom' then heard else x.heard_from end,
    goes_with = case when p ? 'goesWith' then goes else x.goes_with end,
    home = case when p ? 'home' then lives else x.home end,$new$);

-- „Skąd o nas wiedzą” jest teraz w „Kto i co”, razem z resztą odpowiedzi i z tą samą granicą 5 osób.
select pg_temp.patch_0080('private.adm_business()', $was$    'heardFrom', (select coalesce(jsonb_agg(jsonb_build_object('from', h.heard_from, 'people', h.n)
        order by h.n desc, array_position(array['friend', 'instagram', 'tiktok', 'sticker', 'venue', 'other'], h.heard_from)), '[]')
      from (select p.heard_from, count(*) as n from public.profiles p where p.heard_from is not null group by p.heard_from) h),
$was$, '');

/* ─────────────────────────────────────────────────────────── liczniki użycia ── */

create table public.usage_daily (
  date date not null,
  -- '' = poza miejscowościami, w których mamy lokale: jeden gość w małej wsi to byłaby ta wieś
  town text not null,
  at   text not null,
  act  text not null check (act in ('open', 'done', 'left')),
  n    integer not null check (n > 0),
  primary key (date, town, at, act)
);
alter table public.usage_daily enable row level security;
revoke all on table public.usage_daily from public, anon, authenticated;

/** Te same słowa i w tej samej kolejności co USAGE w business.ts. */
create function private.usage_words(what text) returns text[]
language sql immutable set search_path = '' as $$
  select case what
    when 'screens' then array['city', 'map', 'venue', 'event', 'tap', 'friends', 'talk', 'plan', 'rewards', 'surprise', 'search', 'stories', 'bookings', 'me', 'settings', 'business', 'other']
    when 'steps' then array['hi', 'guide1', 'guide2', 'guide3', 'guide4', 'mail', 'code', 'name', 'born', 'consents', 'likes', 'heard', 'with', 'home', 'ready']
  end;
$$;

create function public.api_usage_add(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  place text := private.a_town(p);
  lines jsonb := p -> 'lines';
  known constant text[] := private.usage_words('screens') || private.usage_words('steps');
begin
  if lines is null or jsonb_typeof(lines) <> 'array' then
    perform private.bad('lines', 'format');
  elsif jsonb_array_length(lines) not between 1 and 60 then
    perform private.bad('lines', case when jsonb_array_length(lines) = 0 then 'required' else 'too_long' end);
  elsif exists (select 1 from jsonb_array_elements(lines) l
      where (jsonb_typeof(l) = 'object' and l ->> 'at' = any (known) and l ->> 'act' in ('open', 'done', 'left')
        and case when jsonb_typeof(l -> 'n') = 'number' and l ->> 'n' ~ '^\d{1,3}$' then (l ->> 'n')::integer between 1 and 200 else false end) is not true) then
    perform private.bad('lines', 'unknown');
  end if;
  perform private.ok();
  -- Skrypt może najwyżej zawyżyć licznik. Limit jest wspólny, bo o pytającym nie zapisujemy nic, także tutaj.
  if private.rate_hit('usage', 'all', interval '1 minute') > 1200 then
    return '{"ok":true}';
  end if;
  insert into public.usage_daily as u (date, town, at, act, n)
  select private.work_day(now(), private.cfg_text('city', 'timezone')),
         case when exists (select 1 from public.venues v where v.town = place and v.status = 'verified' and not v.hidden and v.removed_at is null) then place else '' end,
         l ->> 'at', l ->> 'act', sum((l ->> 'n')::integer)
    from jsonb_array_elements(lines) l group by 3, 4 order by 3, 4
  on conflict (date, town, at, act) do update set n = u.n + excluded.n;
  return '{"ok":true}';
end $$;
select private.expose('usage.add', 'public');

-- Po trzynastu miesiącach wiersz niczego już nie uczy.
select pg_temp.patch_0080('private.tick_sweep()', $was$  delete from public.push_outbox o where$was$, $new$  delete from public.usage_daily u where u.date < current_date - 400;
  delete from public.push_outbox o where$new$);

/* ──────────────────────────────────────────────────────────── „Kto i co” ── */

/** Mniej niż 5 to „za mało osób”, czyli null. Zero zostaje zerem. */
create function private.said(n bigint) returns bigint
language sql immutable set search_path = '' as $$ select case when n between 1 and 4 then null else n end $$;

/** Jedna odpowiedź na osobę: największe grupy na górze, za małe na końcu i bez liczby. `people` to suma widocznych, więc nic się z niej nie odejmie. */
create function private.crowd_part(answers text[], words text[]) returns jsonb
language sql stable set search_path = '' as $$
  with g as (select a.key, private.said(count(*)) as n, array_position(words, a.key) as pos from unnest(answers) a(key) where a.key is not null group by a.key)
  select jsonb_build_object('people', (select sum(g.n) from g),
    'groups', coalesce((select jsonb_agg(jsonb_build_object('key', g.key, 'people', g.n) order by g.n desc nulls last, g.pos) from g), '[]'));
$$;

create function public.api_admin_crowd_get(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  this_year constant integer := extract(year from now() at time zone private.cfg_text('city', 'timezone'));
  since constant date := private.work_day(now(), private.cfg_text('city', 'timezone')) - 29;
  liked jsonb;
begin
  select private.crowd_part(array_agg(l.id), array(select k from jsonb_object_keys(private.cfg('interests')) k order by k collate "C")) into liked
    from public.profiles x cross join lateral unnest(x.interests) l(id);
  return jsonb_build_object(
    'heardFrom', (select private.crowd_part(array_agg(x.heard_from), array['friend', 'instagram', 'tiktok', 'sticker', 'venue', 'other']) from public.profiles x),
    'ages', (select private.crowd_part(array_agg(case
        when this_year - x.birth_year >= 45 then '45+' when this_year - x.birth_year >= 35 then '35-44' when this_year - x.birth_year >= 25 then '25-34'
        when this_year - x.birth_year >= 18 then '18-24' when this_year - x.birth_year >= 16 then '16-17' end), array['16-17', '18-24', '25-34', '35-44', '45+']) from public.profiles x),
    'likes', liked || jsonb_build_object('people', (select nullif(private.said(count(*)), 0) from public.profiles x where cardinality(x.interests) > 0)),
    'goesWith', (select private.crowd_part(array_agg(x.goes_with), array['friends', 'partner', 'family', 'alone', 'work']) from public.profiles x),
    'homes', (select jsonb_build_object('people', sum(h.n) filter (where h.n >= 5), 'few', count(*) filter (where h.n < 5),
        'groups', coalesce(jsonb_agg(jsonb_build_object('town', private.town_ref(h.home), 'people', h.n) order by h.n desc, h.home collate "C") filter (where h.n >= 5 and h.no <= 12), '[]'))
      from (select x.home, count(*) as n, row_number() over (order by count(*) desc, x.home collate "C") as no from public.profiles x where x.home is not null group by x.home) h),
    'use', (with u as (
        select d.at, private.said(coalesce(sum(d.n) filter (where d.act = 'open'), 0)) as opened, private.said(coalesce(sum(d.n) filter (where d.act = 'done'), 0)) as done,
               private.said(coalesce(sum(d.n) filter (where d.act = 'left'), 0)) as "left"
          from public.usage_daily d where d.date >= since group by d.at)
      select jsonb_build_object(
        'screens', coalesce((select jsonb_agg(jsonb_build_object('screen', u.at, 'opened', u.opened, 'done', u.done, 'left', u."left") order by u.opened desc nulls last, array_position(private.usage_words('screens'), u.at))
          from u where u.at = any (private.usage_words('screens'))), '[]'),
        'steps', coalesce((select jsonb_agg(jsonb_build_object('step', u.at, 'opened', u.opened) order by array_position(private.usage_words('steps'), u.at))
          from u where u.at = any (private.usage_words('steps')) and u.opened is distinct from 0), '[]'))));
end $$;
select private.expose('admin.crowd.get', 'user');

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname in ('usage_words', 'said', 'crowd_part') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;

drop function pg_temp.patch_0080(regprocedure, text, text);
