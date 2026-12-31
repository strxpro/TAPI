-- Rejestracja: nazwisko i „skąd o nas wiesz” na koncie, wolny nick jeszcze przed zgodami, zbiorcza liczba dla panelu.
--
-- Nazwisko i odpowiedź widzi tylko ta osoba: są w `me_view`, więc także w jej paczce z danymi, i znikają razem z wierszem
-- profilu. Nie ma ich w `private.person`, czyli w niczym, co widzi ktoś inny. Panel dostaje samą liczbę osób.

alter table public.profiles
  add column surname    text check (length(surname) between 1 and 200),
  -- te same słowa co HEARD_FROM w business.ts
  add column heard_from text check (heard_from in ('friend', 'instagram', 'tiktok', 'sticker', 'venue', 'other'));
create index profiles_heard on public.profiles (heard_from) where heard_from is not null;

/** Zmienia jedno zdanie w funkcji, która jest już w bazie, i zatrzymuje migrację, gdy tego zdania nie ma. Znika razem z plikiem. */
create function pg_temp.patch(f regprocedure, was text, becomes text) returns void
language plpgsql as $$
declare body text := pg_get_functiondef(f);
begin
  if length(body) - length(replace(body, was, '')) <> length(was) then
    raise exception 'W % nie ma dokładnie jednego: %', f, was;
  end if;
  execute replace(body, was, becomes);
end $$;

select pg_temp.patch('private.me_view(uuid)', $was$'birthYear', p.birth_year)$was$,
  $new$'birthYear', p.birth_year, 'surname', p.surname, 'heardFrom', p.heard_from)$new$);

select pg_temp.patch('public.api_profile_update(jsonb)', $was$  nick text := case when jsonb_typeof(p -> 'handle')$was$,
  $new$  family text := private.a_line(p, 'surname', private.cfg_int('text', 'personName'));
  heard text := private.a_enum(p, 'heardFrom', array['friend', 'instagram', 'tiktok', 'sticker', 'venue', 'other'], false);
  nick text := case when jsonb_typeof(p -> 'handle')$new$);
select pg_temp.patch('public.api_profile_update(jsonb)', $was$    birth_year = case when p ? 'birthYear' then age_year else x.birth_year end,$was$,
  $new$    birth_year = case when p ? 'birthYear' then age_year else x.birth_year end,
    surname = case when p ? 'surname' then nullif(family, '') else x.surname end,
    heard_from = case when p ? 'heardFrom' then heard else x.heard_from end,$new$);

-- Nick wybiera się w rejestracji, a zgody są na jej końcu.
select pg_temp.patch('public.api_profile_check_handle(jsonb)', 'me uuid := private.me();', 'me uuid := private.me(true);');

select pg_temp.patch('private.adm_business()', $was$    'taps', (select jsonb_build_object('today', count(*) filter$was$,
  $new$    'heardFrom', (select coalesce(jsonb_agg(jsonb_build_object('from', h.heard_from, 'people', h.n)
        order by h.n desc, array_position(array['friend', 'instagram', 'tiktok', 'sticker', 'venue', 'other'], h.heard_from)), '[]')
      from (select p.heard_from, count(*) as n from public.profiles p where p.heard_from is not null group by p.heard_from) h),
    'taps', (select jsonb_build_object('today', count(*) filter$new$);
