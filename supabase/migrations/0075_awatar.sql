-- Awatar, „o mnie” i data urodzenia na koncie, twarz gościa przy jego rezerwacji.
--
-- Awatar to krótki przepis tekstowy (`face:` i jeden znak na każdą część twarzy, guest/awatar/recipe.ts). Stoi w tej samej
-- kolumnie co zdjęcie, więc każde miejsce, które pokazuje osobę, dostaje go bez zmian. `look` pamięta ostatni narysowany,
-- także wtedy, gdy na wierzchu jest zdjęcie. Magazyn plików go nie dotyka: taki „adres” nie pasuje do żadnego pliku.

alter table public.profiles
  -- ten sam wzór co FACE_PATTERN w src/view/config/face.ts
  add column look     text check (look ~ '^face:[0-9a-z]{17,40}$'),
  add column about    text check (length(about) between 1 and 1000),
  add column birthday date check (birthday >= '1900-01-01');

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

/** Dzień urodzin: od 1900 roku do dziś, i tylko kogoś, kto może mieć konto. */
create function private.a_birthday(p jsonb) returns date
language plpgsql security definer set search_path = '' as $$
declare
  t text := p ->> 'birthday';
  today date := (now() at time zone private.cfg_text('city', 'timezone'))::date;
  d date;
begin
  if t is null then return null; end if;
  if t ~ '^\d{4}-\d{2}-\d{2}$' then
    begin
      d := t::date;
    exception when others then
      d := null;
    end;
  end if;
  if d is null or d < '1900-01-01' or d > today then
    perform private.bad('birthday', 'format');
    return null;
  end if;
  if d > (today - make_interval(years => private.cfg_int('limits', 'minAge')))::date then perform private.bad('birthday', 'too_big'); end if;
  return d;
end $$;

/** Nowy wygląd. Zły wzór zatrzymuje cały zapis. */
create function private.a_look(p jsonb) returns text
language plpgsql set search_path = '' as $$
declare t text := p ->> 'look';
begin
  if t is not null and (jsonb_typeof(p -> 'look') <> 'string' or t !~ '^face:[0-9a-z]{17,40}$') then
    perform private.bad('look', 'format');
    return null;
  end if;
  return t;
end $$;

-- Rok urodzenia można powiedzieć jeszcze raz, przy nowych zgodach: dzień z innego roku przestaje wtedy być prawdą.
select pg_temp.patch('private.me_view(uuid)', $was$'heardFrom', p.heard_from)$was$,
  $new$'heardFrom', p.heard_from, 'look', p.look, 'about', p.about,
    'birthday', case when extract(year from p.birthday) = p.birth_year then to_char(p.birthday, 'YYYY-MM-DD') end)$new$);

select pg_temp.patch('public.api_profile_update(jsonb)', $was$  nick text := case when jsonb_typeof(p -> 'handle')$was$,
  $new$  words text := private.a_text(p, 'about', private.cfg_int('text', 'groupAbout'));
  the_day date := private.a_birthday(p);
  drawn text := private.a_look(p);
  nick text := case when jsonb_typeof(p -> 'handle')$new$);
select pg_temp.patch('public.api_profile_update(jsonb)', $was$  if p ->> 'avatar' is not null and$was$, $new$  if not p ? 'look' and p ->> 'avatar' is not null and$new$);
select pg_temp.patch('public.api_profile_update(jsonb)', $was$    birth_year = case when p ? 'birthYear' then age_year else x.birth_year end,$was$,
  $new$    birth_year = case when the_day is not null then extract(year from the_day)::integer when p ? 'birthYear' then age_year else x.birth_year end,
    birthday = case when p ? 'birthday' then the_day when p ? 'birthYear' and age_year is distinct from extract(year from x.birthday)::integer then null else x.birthday end,
    about = case when p ? 'about' then nullif(words, '') else x.about end,
    look = case when p ? 'look' then drawn else x.look end,$new$);
-- Narysowany awatar od razu jest na wierzchu; bez niego wraca litera, a zdjęcie zostaje.
select pg_temp.patch('public.api_profile_update(jsonb)', $was$    avatar = case when p ? 'avatar' then p ->> 'avatar' else x.avatar end where x.id = me;$was$,
  $new$    avatar = case when drawn is not null or (p ? 'look' and x.avatar like 'face:%') then drawn
      when p ? 'look' then x.avatar when p ? 'avatar' then p ->> 'avatar' else x.avatar end where x.id = me;$new$);

select pg_temp.patch('public.api_friends_page(jsonb)', $was$'handle', x.handle, 'level'$was$, $new$'handle', x.handle, 'about', x.about, 'level'$new$);

-- Twarz gościa stoi przy rezerwacji tak długo jak jego telefon i uwagi.
select pg_temp.patch('private.biz_booking_view(uuid)', $was$'next', to_jsonb(nexts))$was$,
  $new$'next', to_jsonb(nexts), 'avatar', (select o.avatar from public.profiles o
    where o.id = x.user_id and x.ends_at >= now() - make_interval(days => private.cfg_int('booking', 'keepContactDays'))))$new$);
