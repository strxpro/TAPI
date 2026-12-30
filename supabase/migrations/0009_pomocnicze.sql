-- Wspólne klocki wszystkich funkcji `api_*`. Schemat `private` nie jest wystawiony na zewnątrz.
--
-- Jak napisać nową metodę kontraktu (część firmowa i admina korzysta z tego samego):
--
--   create function public.api_x_y(p jsonb default '{}') returns jsonb
--   language plpgsql security definer set search_path = '' as $$
--   declare
--     me  uuid  := private.me();                    -- kto pyta; sam zgłasza not_signed_in / not_allowed
--     out jsonb := private.once(me, 'x.y', p);      -- tylko metody `once`: gotowy wynik powtórki albo null
--     name text := private.a_text(p, 'name', 40, true);
--   begin
--     if out is not null then return out; end if;
--     perform private.ok();                         -- zgłasza `invalid` ze wszystkimi złymi polami naraz
--     …
--     return private.once_done(me, 'x.y', p, out);
--   end $$;
--   select private.expose('x.y', 'user');           -- jedyne miejsce, które daje prawo wywołania
--
-- Blokady zawsze w kolejności: osoba → lokal → oferta → kupon albo rezerwacja.

/* ─────────────────────────────────────────────────────────── liczby z app_config ── */

create function private.cfg(k text, variadic path text[] default '{}') returns jsonb
language sql stable security definer set search_path = '' as $$
  select c.value #> path from public.app_config c where c.key = k;
$$;
create function private.cfg_int(k text, variadic path text[] default '{}') returns integer
language sql stable security definer set search_path = '' as $$
  select (c.value #>> path)::integer from public.app_config c where c.key = k;
$$;
create function private.cfg_text(k text, variadic path text[] default '{}') returns text
language sql stable security definer set search_path = '' as $$
  select c.value #>> path from public.app_config c where c.key = k;
$$;
create function private.flag(k text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select f.is_on from public.feature_flags f where f.key = k), false);
$$;

/* ─────────────────────────────────────────────────────────────────── odmowy ── */

create function private.fail(code text, details jsonb default '{}') returns void
language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = 'P0001', message = code, detail = details::text;
end $$;

create function private.not_allowed(reason text) returns void
language plpgsql set search_path = '' as $$
begin perform private.fail('not_allowed', jsonb_build_object('reason', reason)); end $$;

create function private.not_found() returns void
language plpgsql set search_path = '' as $$
begin perform private.fail('not_found'); end $$;

create function private.conflict(reason text, id text default null) returns void
language plpgsql set search_path = '' as $$
begin perform private.fail('conflict', jsonb_build_object('reason', reason, 'id', id)); end $$;

/** Chwila w postaci z kontraktu: 2026-12-30T18:05:00.000Z */
create function private.iso(at timestamptz) returns text
language sql immutable parallel safe set search_path = '' as $$
  select to_char(at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
$$;

create function private.over_limit(what text, max integer, retry_at timestamptz default null) returns void
language plpgsql set search_path = '' as $$
begin
  perform private.fail('limit', jsonb_build_object('what', what, 'max', max, 'retryAt', private.iso(retry_at)));
end $$;

/* ──────────────────────────────────────────────────── sprawdzanie argumentów ── */

-- Złe pola zbieramy w ustawieniu transakcji, żeby ekran mógł zaznaczyć wszystkie naraz.
create function private.bad(field text, reason text) returns void
language plpgsql set search_path = '' as $$
declare fields jsonb := coalesce(nullif(current_setting('tapi.bad', true), ''), '{}')::jsonb;
begin
  if not fields ? field then
    perform set_config('tapi.bad', (fields || jsonb_build_object(field, reason))::text, true);
  end if;
end $$;

create function private.ok() returns void
language plpgsql set search_path = '' as $$
declare fields text := nullif(current_setting('tapi.bad', true), '');
begin
  if fields is not null then
    perform set_config('tapi.bad', '', true);
    perform private.fail('invalid', jsonb_build_object('fields', fields::jsonb));
  end if;
end $$;

create function private.invalid(field text, reason text) returns void
language plpgsql set search_path = '' as $$
begin
  perform private.bad(field, reason);
  perform private.ok();
end $$;

/** Tekst od człowieka: bez znaków sterujących i odwracających kierunek pisma, przycięty. "" = nic nie podano. */
create function private.clean(t text) returns text
language sql immutable parallel safe set search_path = '' as $$
  -- Dłuższe i tak odpadnie, a rozkładanie megabajta na litery kosztuje. Znaki, których nie widać, nie są treścią;
  -- łącznik ZWJ zostaje, bo skleja emoji, ale sam jeden to nadal pusto. Ogonki: trzy na literę, nie sto.
  select case when x ~ U&'^[\\s\200C\200D\034F\2800\FE00-\FE0F]*$' then '' else btrim(x, E' \n\t\u00a0') end
    from (select regexp_replace(regexp_replace(regexp_replace(normalize(left(t, 50000), nfc), E'\r\n?', E'\n', 'g'),
      U&'[\0001-\0008\000B\000C\000E-\001F\007F\00AD\061C\115F\1160\180E\200B\200E\200F\202A-\202E\2060-\206F\3164\FEFF\FFA0\+0E0001-\+0E007F]', '', 'g'),
      U&'([\0300-\036F]{3})[\0300-\036F]+', '\1', 'g') x) c;
$$;

create function private.a_text(p jsonb, k text, max integer, required boolean default false, min integer default 0, field text default null)
returns text language plpgsql set search_path = '' as $$
declare
  v jsonb := p -> k;
  t text;
  f text := coalesce(field, k);
begin
  if v is null or jsonb_typeof(v) = 'null' then
    if required then perform private.bad(f, 'required'); end if;
    return null;
  elsif jsonb_typeof(v) <> 'string' then
    perform private.bad(f, 'format');
    return null;
  end if;
  t := private.clean(p ->> k);
  if t = '' then
    if required then perform private.bad(f, 'required'); end if;
    return null;
  elsif char_length(t) > max then
    perform private.bad(f, 'too_long');
  elsif char_length(t) < min then
    perform private.bad(f, 'too_short');
  end if;
  return t;
end $$;

/** Jedna linia: imię, nazwa, adres. */
create function private.a_line(p jsonb, k text, max integer, required boolean default false, min integer default 0, field text default null)
returns text language sql set search_path = '' as $$
  select private.a_text(case when jsonb_typeof(p -> k) = 'string'
    then jsonb_build_object(k, regexp_replace(left(p ->> k, 50000), '\s+', ' ', 'g')) else p end, k, max, required, min, field);
$$;

/** Nowe konto. `raw_user_meta_data` wpisuje sobie sam zakładający, więc imię przechodzi to samo sito co w profilu. */
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, name) values (new.id, new.email, nullif(btrim(left(regexp_replace(
    private.clean(left(new.raw_user_meta_data ->> 'full_name', 500)), '\s+', ' ', 'g'), private.cfg_int('text', 'personName'))), ''));
  return new;
end $$;

create function private.a_l10n(p jsonb, k text, max integer, required boolean default false, field text default null)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v jsonb := p -> k;
  f text := coalesce(field, k);
begin
  if v is not null and jsonb_typeof(v) not in ('object', 'null') then
    perform private.bad(f, 'format');
    v := null;
  end if;
  v := case when jsonb_typeof(v) = 'object' then v else '{}' end;
  return jsonb_build_object(
    'pl', coalesce(private.a_text(v, 'pl', max, required, 0, f || '.pl'), ''),
    'en', coalesce(private.a_text(v, 'en', max, false, 0, f || '.en'), ''),
    'it', coalesce(private.a_text(v, 'it', max, false, 0, f || '.it'), ''));
end $$;

create function private.a_int(p jsonb, k text, min integer, max integer, required boolean default true, field text default null)
returns integer language plpgsql set search_path = '' as $$
declare
  v jsonb := p -> k;
  f text := coalesce(field, k);
  n numeric;
begin
  if v is null or jsonb_typeof(v) = 'null' then
    if required then perform private.bad(f, 'required'); end if;
    return null;
  elsif jsonb_typeof(v) <> 'number' then
    perform private.bad(f, 'format');
    return null;
  end if;
  n := (p ->> k)::numeric;
  if n <> trunc(n) then
    perform private.bad(f, 'format');
  elsif n < min then
    perform private.bad(f, 'too_small');
  elsif n > max then
    perform private.bad(f, 'too_big');
  else
    return n::integer;
  end if;
  return null;
end $$;

create function private.a_bool(p jsonb, k text, required boolean default false, field text default null)
returns boolean language plpgsql set search_path = '' as $$
declare
  v jsonb := p -> k;
  f text := coalesce(field, k);
begin
  if v is null or jsonb_typeof(v) = 'null' then
    if required then perform private.bad(f, 'required'); end if;
    return null;
  elsif jsonb_typeof(v) <> 'boolean' then
    perform private.bad(f, 'format');
    return null;
  end if;
  return (p ->> k)::boolean;
end $$;

create function private.a_enum(p jsonb, k text, allowed text[], required boolean default true, field text default null)
returns text language plpgsql set search_path = '' as $$
declare
  v jsonb := p -> k;
  f text := coalesce(field, k);
begin
  if v is null or jsonb_typeof(v) = 'null' then
    if required then perform private.bad(f, 'required'); end if;
    return null;
  elsif jsonb_typeof(v) <> 'string' or not (p ->> k) = any (allowed) then
    perform private.bad(f, 'unknown');
    return null;
  end if;
  return p ->> k;
end $$;

/** Lista wartości ze słownika, bez powtórzeń. null = nie podano. */
create function private.a_enums(p jsonb, k text, allowed text[], field text default null)
returns text[] language plpgsql set search_path = '' as $$
declare
  v jsonb := p -> k;
  f text := coalesce(field, k);
  found text[];
begin
  if v is null or jsonb_typeof(v) = 'null' then
    return null;
  elsif jsonb_typeof(v) <> 'array' or jsonb_array_length(v) > 100
     or exists (select 1 from jsonb_array_elements(v) x where jsonb_typeof(x) <> 'string') then
    perform private.bad(f, 'format');
    return null;
  end if;
  select coalesce(array_agg(x order by first), '{}') into found
    from (select x, min(i) as first from jsonb_array_elements_text(v) with ordinality u(x, i) group by x) s;
  if not found <@ allowed then
    perform private.bad(f, 'unknown');
    return null;
  end if;
  return found;
end $$;

/** Identyfikator uuid. Coś, co nim nie jest, nie wskazuje niczego: dalej skończy się `not_found`. */
create function private.to_id(t text) returns uuid
language sql immutable parallel safe set search_path = '' as $$
  select case when t ~* '^[0-9a-f]{8}-?([0-9a-f]{4}-?){3}[0-9a-f]{12}$' then t::uuid else '00000000-0000-0000-0000-000000000000'::uuid end;
$$;
create function private.a_id(p jsonb, k text, required boolean default true) returns uuid
language plpgsql set search_path = '' as $$
begin
  if p ->> k is null then
    if required then perform private.bad(k, 'required'); end if;
    return null;
  end if;
  return private.to_id(p ->> k);
end $$;
/** Identyfikator lokalu albo atrakcji: krótki tekst, bo tak nazywała je pierwsza wersja bazy. */
create function private.a_key(p jsonb, k text, required boolean default true) returns text
language plpgsql set search_path = '' as $$
begin
  if p ->> k is null then
    if required then perform private.bad(k, 'required'); end if;
    return null;
  end if;
  return left(p ->> k, 80);
end $$;

create function private.a_date(p jsonb, k text, required boolean default true, field text default null) returns date
language plpgsql set search_path = '' as $$
declare
  t text := p ->> k;
  f text := coalesce(field, k);
  d date;
begin
  if t is null then
    if required then perform private.bad(f, 'required'); end if;
    return null;
  end if;
  if t ~ '^\d{4}-\d{2}-\d{2}$' then
    begin
      d := t::date;
    exception when others then
      d := null;
    end;
  end if;
  if d is null or d < '2000-01-01' or d > '2100-01-01' then
    perform private.bad(f, 'format');
    return null;
  end if;
  return d;
end $$;

create function private.a_time(p jsonb, k text, required boolean default true, field text default null) returns text
language plpgsql set search_path = '' as $$
declare f text := coalesce(field, k);
begin
  if p ->> k is null then
    if required then perform private.bad(f, 'required'); end if;
    return null;
  elsif p ->> k !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    perform private.bad(f, 'format');
    return null;
  end if;
  return p ->> k;
end $$;

create function private.a_at(p jsonb, k text, required boolean default true, field text default null) returns timestamptz
language plpgsql set search_path = '' as $$
declare
  t text := p ->> k;
  f text := coalesce(field, k);
  at timestamptz;
begin
  if t is null then
    if required then perform private.bad(f, 'required'); end if;
    return null;
  end if;
  if t ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?Z$' then
    begin
      at := t::timestamptz;
    exception when others then
      at := null;
    end;
  end if;
  if at is null or at < '2000-01-01' or at > '2100-01-01' then
    perform private.bad(f, 'format');
    return null;
  end if;
  return at;
end $$;

/** {lat, lng} albo null. */
create function private.a_place(p jsonb, k text, required boolean default false) returns jsonb
language plpgsql set search_path = '' as $$
declare v jsonb := p -> k;
begin
  if v is null or jsonb_typeof(v) = 'null' then
    if required then perform private.bad(k, 'required'); end if;
    return null;
  elsif jsonb_typeof(v) <> 'object' or jsonb_typeof(v -> 'lat') is distinct from 'number' or jsonb_typeof(v -> 'lng') is distinct from 'number'
     or length(v ->> 'lat') > 40 or length(v ->> 'lng') > 40 or abs((v ->> 'lat')::numeric) > 90 or abs((v ->> 'lng')::numeric) > 180 then
    perform private.bad(k, 'format');
    return null;
  end if;
  return jsonb_build_object('lat', v -> 'lat', 'lng', v -> 'lng');
end $$;

create function private.a_phone(p jsonb, k text, required boolean default false, field text default null) returns text
language plpgsql set search_path = '' as $$
declare
  t text := private.a_line(p, k, 30, required, 0, field);
  digits integer := length(regexp_replace(coalesce(t, ''), '\D', '', 'g'));
begin
  if t is not null and (t !~ '^\+?[0-9 ().-]+$' or digits < 7 or digits > 15) then
    perform private.bad(coalesce(field, k), 'format');
  end if;
  return t;
end $$;

create function private.a_email(p jsonb, k text, required boolean default false, field text default null) returns text
language plpgsql set search_path = '' as $$
declare t text := lower(private.a_line(p, k, 254, required, 0, field));
begin
  if t is not null and t !~ '^[^@\s]+@[^@\s]+\.[^@\s.]{2,}$' then
    perform private.bad(coalesce(field, k), 'format');
  end if;
  return t;
end $$;

/** Adres https. `hosts`: klucz w `link_hosts`, null = dowolny serwer. */
create function private.a_link(p jsonb, k text, hosts text default null, field text default null) returns text
language plpgsql set search_path = '' as $$
declare
  t text := private.a_line(p, k, 500, false, 0, field);
  host text := lower(substring(t from '^https://([A-Za-z0-9.-]+)(?::\d+)?(?:[/?#]|$)'));
begin
  if t is null then
    return null;
  end if;
  if host is null or host !~ '^([a-z0-9-]+\.)+[a-z]{2,}$' or t ~ '[\s<>"]' or (hosts is not null and not exists (
       select 1 from jsonb_array_elements_text(private.cfg('link_hosts', hosts)) h where host = h or host like '%.' || h)) then
    perform private.bad(coalesce(field, k), 'format');
  end if;
  return t;
end $$;

/** Tydzień godzin: brakujący dzień = zamknięte; najwyżej 3 zakresy, bez nakładania. */
create function private.a_week(p jsonb, k text, required boolean default true, field text default null) returns jsonb
language plpgsql set search_path = '' as $$
declare
  v jsonb := p -> k;
  f text := coalesce(field, k);
  week jsonb;
begin
  if v is null or jsonb_typeof(v) = 'null' then
    if required then perform private.bad(f, 'required'); end if;
    return null;
  end if;
  if jsonb_typeof(v) = 'object' then
    select jsonb_object_agg(d::text, case when v ? d::text then private.a_ranges(v -> d::text, f || '.' || d) else '[]' end)
      into week from generate_series(1, 7) d;
  else
    perform private.bad(f, 'format');
  end if;
  return week;
end $$;
create function private.a_ranges(v jsonb, field text) returns jsonb
language plpgsql set search_path = '' as $$
declare
  r jsonb;
  ranges jsonb := '[]';
begin
  if jsonb_typeof(v) is distinct from 'array' then
    perform private.bad(field, 'format');
    return '[]';
  elsif jsonb_array_length(v) > 3 then
    perform private.bad(field, 'too_long');
    return '[]';
  end if;
  for r in select x from jsonb_array_elements(v) x order by x ->> 'open' loop
    if coalesce(r ->> 'open' !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$', true) or coalesce(r ->> 'close' !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$', true) then
      perform private.bad(field, 'format');
      return '[]';
    end if;
    if ranges <> '[]' and (ranges -> -1 ->> 'close' <= ranges -> -1 ->> 'open' or r ->> 'open' < ranges -> -1 ->> 'close') then
      perform private.bad(field, 'format');
      return '[]';
    end if;
    ranges := ranges || jsonb_build_object('open', r ->> 'open', 'close', r ->> 'close');
  end loop;
  return ranges;
end $$;

/* ──────────────────────────────────────────────────────── strony list ── */

create function private.a_limit(p jsonb) returns integer
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(p -> 'limit') = 'number' then least(50, greatest(1, floor((p ->> 'limit')::numeric)))::integer else 20 end;
$$;

/** Kursor list z tabel: mikrosekundy i identyfikator ostatniego wiersza. */
create function private.cur(at timestamptz, id text) returns text
language sql immutable set search_path = '' as $$ select (extract(epoch from at) * 1000000)::bigint || '.' || id $$;

create function private.a_cur(p jsonb, out at timestamptz, out id text)
language plpgsql set search_path = '' as $$
declare m text[] := regexp_match(p ->> 'cursor', '^(-?\d{1,17})\.(.{1,80})$');
begin
  if p ->> 'cursor' is null then
    return;
  elsif m is null then
    perform private.bad('cursor', 'format');
    return;
  end if;
  at := timestamptz 'epoch' + m[1]::bigint * interval '1 microsecond';
  id := m[2];
end $$;

/** Kursor list, których kolejność się liczy: miejsce i identyfikator, na wypadek gdyby ten wiersz zniknął. */
create function private.page(ids text[], p jsonb, out page text[], out cursor text)
language plpgsql set search_path = '' as $$
declare
  m text[] := regexp_match(p ->> 'cursor', '^(\d{1,6})\.(.{1,80})$');
  n integer := private.a_limit(p);
  start integer := 0;
begin
  if p ->> 'cursor' is not null then
    if m is null then
      perform private.invalid('cursor', 'format');
    end if;
    start := coalesce(array_position(ids, m[2]), m[1]::integer);
  end if;
  page := coalesce(ids[start + 1 : start + n], '{}');
  if start + n < coalesce(array_length(ids, 1), 0) then
    cursor := (start + n) || '.' || ids[start + n];
  end if;
end $$;

/* ─────────────────────────────────────────────────────────── kody i losowość ── */

-- gen_random_uuid() bierze bajty z tego samego źródła co gen_random_bytes, ale jest w samym Postgresie,
-- więc nie zależy od tego, w którym schemacie zainstalowano pgcrypto. Bajty 7 i 9 mają stałe bity: pomijamy je.
create function private.random_bytes(n integer) returns bytea
language plpgsql volatile set search_path = '' as $$
declare
  b bytea := '';
  u bytea;
begin
  while length(b) < n loop
    u := uuid_send(gen_random_uuid());
    b := b || substring(u from 1 for 6) || substring(u from 8 for 1) || substring(u from 10 for 7);
  end loop;
  return substring(b from 1 for n);
end $$;

/** Kod do czytania na głos, bez 0 O 1 I L. */
create function private.code(len integer) returns text
language plpgsql volatile set search_path = '' as $$
declare
  letters constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  b bytea;
  x integer;
  c text := '';
begin
  while length(c) < len loop
    b := private.random_bytes(16);
    for i in 0..15 loop
      x := get_byte(b, i);
      -- 248 = 8 × 31: wyższe bajty dawałyby pierwszym literom przewagę
      if x < 248 and length(c) < len then
        c := c || substr(letters, x % 31 + 1, 1);
      end if;
    end loop;
  end loop;
  return c;
end $$;

/** 160 losowych bitów, do linków, które otwierają coś bez konta. */
create function private.token() returns text
language sql volatile set search_path = '' as $$ select encode(private.random_bytes(20), 'hex') $$;

create function private.clean_code(t text) returns text
language sql immutable set search_path = '' as $$ select left(regexp_replace(upper(left(coalesce(t, ''), 300)), '[^A-Z0-9]', '', 'g'), 40) $$;

/* ─────────────────────────────────────────────────────── czas w strefie lokalu ── */

-- Te cztery są wołane tysiące razy na jedną listę. Nie mają `set search_path`, bo wtedy Postgres nie może
-- ich wkleić w zapytanie; wszystkie nazwy są pełne, więc ścieżka niczego nie zmienia.

/** Godzina na zegarze → chwila. Gdy wypada dwa razy (jesienią), liczy się pierwsza. */
create function private.wall(d date, t text, tz text) returns timestamptz
language sql immutable parallel safe as $$
  select case when (((d + t::time) at time zone tz) - interval '1 hour') at time zone tz = d + t::time
    then ((d + t::time) at time zone tz) - interval '1 hour' else (d + t::time) at time zone tz end;
$$;
/** Dzień pracy zaczyna się o 5:00 (`day_starts`): o pierwszej w nocy trwa jeszcze wczorajszy. */
create function private.work_day(at timestamptz, tz text) returns date
language sql stable parallel safe as $$
  select ((at at time zone tz) - (select (c.value #>> '{}')::interval from public.app_config c where c.key = 'day_starts'))::date;
$$;
create function private.dist(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision) returns integer
-- strict: bez położenia gościa nie ma odległości. least(1, null) dałoby pół obwodu Ziemi.
language sql immutable strict parallel safe as $$
  select round(2 * 6371000 * asin(least(1, sqrt(sin(radians(lat2 - lat1) / 2) ^ 2
    + cos(radians(lat1)) * cos(radians(lat2)) * sin(radians(lng2 - lng1) / 2) ^ 2))))::integer;
$$;
create function private.hhmm(at timestamptz, tz text) returns text
language sql stable parallel safe as $$ select to_char(at at time zone tz, 'HH24:MI') $$;

create function private.fog_cell(lat double precision, lng double precision) returns text
language sql stable set search_path = '' as $$
  select floor(round(lat::numeric * 1000000) / private.cfg_int('fog', 'latStep')) || '_'
      || floor(round(lng::numeric * 1000000) / private.cfg_int('fog', 'lngStep'));
$$;

/* ────────────────────────────────────────────────────────── kto pyta ── */

/** Zalogowana osoba albo null. Token bez profilu to konto usunięte. */
create function private.viewer() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.id from public.profiles p where p.id = auth.uid();
$$;

create function private.is_admin(who uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.app_admins a where a.user_id = who);
$$;

/**
 * Strażnik metod `user`: zalogowany, niezablokowany, z przyjętym regulaminem.
 * `always`: metody, które działają też przed regulaminem i po blokadzie.
 */
create function private.me(always boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  who public.profiles;
begin
  select * into who from public.profiles p where p.id = auth.uid();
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

/** Strażnik metod `admin`. */
create function private.admin() returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me();
begin
  if not private.is_admin(me) then
    perform private.not_allowed('role');
  end if;
  return me;
end $$;

/**
 * Strażnik metod `biz`: członek zespołu `p.venueId` albo admin (działa jak właściciel).
 *   owner       tylko właściciel i admin
 *   staff_only  tylko zespół, prawo admina się tu kończy
 * Lokal, którego nie ma, odpowiada tak samo jak cudzy.
 */
create function private.biz(p jsonb, owner boolean default false, staff_only boolean default false,
  out me uuid, out venue_id text, out role text, out is_member boolean)
language plpgsql security definer set search_path = '' as $$
begin
  me := private.me();
  select v.id, m.role into venue_id, role
    from public.venues v left join public.venue_members m on m.venue_id = v.id and m.user_id = me
   where v.id = p ->> 'venueId' and v.removed_at is null;
  is_member := role is not null;
  if venue_id is not null and not staff_only and private.is_admin(me) then
    role := 'owner';
  end if;
  if role is null or (owner and role <> 'owner') then
    perform private.not_allowed('role');
  end if;
end $$;

/** Blokada osoby: stuknięcia, punkty, kupony i limity jednej osoby idą po kolei. */
create function private.lock_person(who uuid) returns void
language sql volatile security definer set search_path = '' as $$
  select 1 from public.profiles p where p.id = who for no key update;
$$;
create function private.lock_venue(v text) returns void
language sql volatile security definer set search_path = '' as $$
  select 1 from public.venues x where x.id = v for no key update;
$$;

/* ─────────────────────────────────────────────────────── ochrona przed zalewem ── */

/** Ile prób już było w oknie; `full` = nie wolno więcej. Niczego nie dopisuje. */
create function private.rate(b text, who text, max integer, w interval, out is_full boolean, out retry_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  select r.n >= max, r.since + w into is_full, retry_at
    from public.rate_counters r where r.bucket = b and r.subject = who and r.since > now() - w;
  is_full := coalesce(is_full, false);
end $$;

/** Dopisuje próbę. Okno zaczyna się od pierwszej, po jego końcu liczymy od nowa. */
create function private.rate_hit(b text, who text, w interval) returns integer
language sql volatile security definer set search_path = '' as $$
  insert into public.rate_counters as r (bucket, subject) values (b, who)
  on conflict (bucket, subject) do update
     set n = case when r.since > now() - w then r.n + 1 else 1 end,
         since = case when r.since > now() - w then r.since else now() end
  returning n;
$$;

/** Dopisuje i sprawdza. W tej kolejności, bo dopisanie ustawia równoczesne żądania w kolejce, a odmowa i tak je cofa. */
create function private.rate_take(b text, who text, max integer, w interval, what text) returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if private.rate_hit(b, who, w) > max then
    select * into r from private.rate(b, who, max, w);
    perform private.over_limit(what, max, r.retry_at);
  end if;
end $$;

/** Hamulec dla każdej zmiany: 120 zapisów na minutę od jednej osoby to już nie palec, tylko skrypt. */
create function private.throttle(who uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.rate_take('writes', who::text, 120, interval '1 minute', 'requests');
end $$;

/** Próby jednej osoby po kolei: bez tego sto połączeń naraz to sto prób, zanim licznik drgnie. Woła się przed innymi blokadami. */
create function private.one_try(b text, who uuid) returns void
language sql volatile set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended(b || ':' || who, 0));
$$;

/** Złe kody (stojak, znajomy, pokój, zespół) liczą się razem. Woła się przed szukaniem kodu. */
create function private.codes_left(who uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  max integer := private.cfg_int('limits', 'wrongCodesPerHour');
  r record;
begin
  perform private.one_try('codes', who);
  select * into r from private.rate('codes', who::text, max, interval '1 hour');
  if r.is_full then
    perform private.over_limit('code_attempts', max, r.retry_at);
  end if;
end $$;
/** Wynik dla złego kodu w metodach `counted`: zwracany, nie zgłaszany, bo `raise` cofnąłby licznik. */
create function private.wrong_code(who uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.rate_hit('codes', who::text, interval '1 hour');
  return '{"error":{"code":"not_found","details":{}}}';
end $$;

/* ───────────────────────────────────────────────────── powtórzone żądanie ── */

/**
 * Początek metody `once`. Zwraca pierwszy wynik, gdy to powtórka, inaczej null.
 * Wiersz wstawiamy przed pracą: drugie takie samo żądanie czeka tu na koniec pierwszego.
 */
create function private.once(who uuid, m text, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  k uuid;
  whose constant uuid := coalesce(who, '00000000-0000-0000-0000-000000000000');
  r jsonb;
begin
  if who is not null then
    perform private.throttle(who);
  end if;
  if p ->> 'onceKey' is null then
    return null;
  end if;
  k := private.to_id(p ->> 'onceKey');
  if k = '00000000-0000-0000-0000-000000000000' then
    perform private.invalid('onceKey', 'format');
  end if;
  insert into public.once_keys (person, method, key) values (whose, m, k) on conflict do nothing;
  if found then
    return null;
  end if;
  select o.result into r from public.once_keys o where o.person = whose and o.method = m and o.key = k;
  return r;
end $$;

/** Koniec metody `once`: zapamiętuje wynik. Odmowy (`error`, `ok: false`) nie zapamiętujemy, można spróbować znowu. */
create function private.once_done(who uuid, m text, p jsonb, r jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  k uuid;
  whose constant uuid := coalesce(who, '00000000-0000-0000-0000-000000000000');
begin
  if p ->> 'onceKey' is not null then
    k := private.to_id(p ->> 'onceKey');
    if r ? 'error' or r -> 'ok' = 'false' then
      delete from public.once_keys o where o.person = whose and o.method = m and o.key = k;
    else
      update public.once_keys o set result = r where o.person = whose and o.method = m and o.key = k;
    end if;
  end if;
  return r;
end $$;

/* ──────────────────────────────────────────────────────────────── alkohol ── */

create function private.bare(t text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select regexp_replace(normalize(replace(lower(t), 'ł', 'l'), nfd), U&'[\0300-\036F]', '', 'g');
$$;

/** Miejsca słów, które należą do jednej z fraz. */
create function private.covered(words text[], phrases jsonb) returns integer[]
language sql immutable parallel safe set search_path = '' as $$
  select coalesce(array_agg((s + g - 1)::integer), '{}')
    from jsonb_array_elements_text(phrases) f
   cross join lateral (select string_to_array(f, ' ') a) x
   join unnest(words) with ordinality w(t, s) on w.t = x.a[1]
   cross join lateral generate_series(1, cardinality(x.a)) g
   where words[s : s + cardinality(x.a) - 1] = x.a;
$$;

/** Zakazane słowa tak, jak je wpisano. To samo robi `findAlcohol()` w business.ts, test porównuje oba. */
create function private.find_alcohol(t text) returns text[]
language sql stable security definer set search_path = '' as $$
  with typed as (
    select coalesce(array_agg(m[1] order by n), '{}') a
      from regexp_matches(normalize(t, nfc), '([[:alnum:]]+)', 'g') with ordinality r(m, n)
  ), words as (
    select a, array(select private.bare(x) from unnest(a) with ordinality u(x, i) order by i) b from typed
  ), rules as (select private.cfg('alcohol') v
  ), known as materialized (
    -- raz na tekst, nie raz na słowo: opis z tysiąca krótkich słów liczył się półtorej minuty
    select a, b, v, private.covered(b, v -> 'allowed') as fine, private.covered(b, v -> 'phrases') as wrong from words cross join rules
  )
  select coalesce(array_agg(a[i] order by i), '{}')
    from known cross join lateral generate_series(1, cardinality(a)) i
   where not i = any (fine)
     and (i = any (wrong) or v -> 'words' ? b[i]
          or exists (select 1 from jsonb_array_elements_text(v -> 'stems') s where starts_with(b[i], s)));
$$;

/** Zgłasza `alcohol`, gdy tekst (jsonb L10n albo napis) promuje alkohol. */
create function private.no_alcohol(v jsonb, field text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  words text[];
begin
  for r in
    select field as f, v #>> '{}' as t where jsonb_typeof(v) = 'string'
    union all
    select field || '.' || k, v ->> k from unnest(array['pl', 'en', 'it']) k where jsonb_typeof(v) = 'object'
  loop
    words := private.find_alcohol(coalesce(r.t, ''));
    if cardinality(words) > 0 then
      perform private.fail('alcohol', jsonb_build_object('field', r.f, 'words', to_jsonb(words)));
    end if;
  end loop;
end $$;

/** Ostatnia linia obrony: wyzwalacz pilnuje tabel, nawet gdy funkcja o tym zapomni. Argumenty = kolumny. */
create function private.guard_alcohol() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  c text;
  row_new jsonb := to_jsonb(new);
  row_old jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) end;
begin
  foreach c in array tg_argv loop
    if tg_op = 'INSERT' or row_new -> c is distinct from row_old -> c then
      perform private.no_alcohol(row_new -> c, c);
    end if;
  end loop;
  return new;
end $$;

/* ──────────────────────────────────────────────────────────────── pliki ── */

/** Wszystkie pliki, których używa jakaś żywa treść. Czego tu nie ma dłużej niż dobę, to się kasuje. */
create view private.media_refs as
  select p.avatar as ref from public.profiles p where p.avatar is not null
  union all select x.photo ->> 'ref' from public.venue_photos x
  union all select x.photo ->> 'ref' from public.menu_items x where x.photo is not null
  union all select x.photo ->> 'ref' from public.offers x where x.photo is not null and (x.removed_at is null or x.removed_at > now() - interval '1 hour')
  union all select x.photo ->> 'ref' from public.stories x where x.photo is not null and (x.removed_at is null or x.removed_at > now() - interval '1 hour')
  union all select x.cover ->> 'ref' from public.events x where x.cover is not null and (x.removed_at is null or x.removed_at > now() - interval '1 hour')
  union all select x.cover ->> 'ref' from public.spots x where x.cover is not null
  union all select x.photo ->> 'ref' from public.room_photos x
  union all select x.document from public.venue_applications x where x.document is not null;

/** Czy ten plik wysłała ta osoba, w tym celu, i nikt go jeszcze nie podpiął. */
create function private.owns_file(ref text, purpose text, who uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare m text[] := regexp_match(ref, '^(public|private)/(([a-z_]+)/[0-9a-zA-Z_-]{16,64}\.(?:jpg|jpeg|png|webp))$');
begin
  return m is not null and m[3] = purpose
    and m[1] = case when purpose in ('room', 'document', 'menu_scan') then 'private' else 'public' end
    and exists (select 1 from storage.objects o where o.bucket_id = m[1] and o.name = m[2] and o.owner_id = who::text)
    and not exists (select 1 from private.media_refs r where r.ref = owns_file.ref);
end $$;

/** NewPhoto → Photo z identyfikatorem. null = nie podano albo „bez zdjęcia”. */
create function private.a_photo(p jsonb, k text, purpose text, who uuid, required boolean default false, field text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v jsonb := p -> k;
  f text := coalesce(field, k);
begin
  if v is null or jsonb_typeof(v) = 'null' then
    if required then perform private.bad(f, 'required'); end if;
    return null;
  end if;
  if jsonb_typeof(v) <> 'object' or jsonb_typeof(v -> 'width') is distinct from 'number' or jsonb_typeof(v -> 'height') is distinct from 'number'
     or not (v ->> 'width')::numeric between 1 and 10000 or not (v ->> 'height')::numeric between 1 and 10000
     or coalesce(lower(v ->> 'color') !~ '^#[0-9a-f]{6}$', true)
     or jsonb_typeof(v #> '{focal,x}') is distinct from 'number' or jsonb_typeof(v #> '{focal,y}') is distinct from 'number'
     -- ułamek może mieć piętnaście tysięcy cyfr, a oglądałby je każdy, komu pokażemy zdjęcie
     or length(v #>> '{focal,x}') > 40 or length(v #>> '{focal,y}') > 40
     or not (v #>> '{focal,x}')::numeric between 0 and 1 or not (v #>> '{focal,y}')::numeric between 0 and 1 then
    perform private.bad(f, 'format');
    return null;
  end if;
  if not coalesce(private.owns_file(v ->> 'ref', purpose, who), false) then
    perform private.bad(f || '.ref', 'unknown');
    return null;
  end if;
  return jsonb_build_object('id', gen_random_uuid(), 'ref', v ->> 'ref', 'width', round((v ->> 'width')::numeric), 'height', round((v ->> 'height')::numeric),
    'color', lower(v ->> 'color'), 'focal', jsonb_build_object('x', v #> '{focal,x}', 'y', v #> '{focal,y}'));
end $$;

/* ─────────────────────────────────────────────────────────── wystawianie metod ── */

/** "biz.bookings.setStatus" → "api_biz_bookings_set_status", tak samo jak `rpcName()` w kontrakcie. */
create function private.rpc_name(m text) returns text
language sql immutable set search_path = '' as $$
  select 'api_' || lower(regexp_replace(replace(m, '.', '_'), '([A-Z])', '_\1', 'g'));
$$;

/** Prawo wywołania: 'public' = każdy, 'user' = z tokenem (dotyczy też metod biz i admin). */
create function private.expose(m text, who text) returns void
language plpgsql set search_path = '' as $$
declare f text := format('public.%I(jsonb)', private.rpc_name(m));
begin
  execute format('revoke all on function %s from public, anon, authenticated', f);
  execute format('grant execute on function %s to %s', f, case who when 'public' then 'anon, authenticated' when 'user' then 'authenticated' end);
end $$;

/** Dziennik. `who` null = zegar, podpisany „TAPI”. */
create function private.audit(who uuid, action text, target_type text, target_id text, label text default '', note text default null) returns void
language sql volatile security definer set search_path = '' as $$
  insert into public.audit_log (actor, actor_name, action, target_type, target_id, target_label, note)
  values (who, coalesce((select nullif(p.name, '') from public.profiles p where p.id = who), 'TAPI'), action, target_type, target_id, coalesce(label, ''), note);
$$;
create function private.audit_frozen() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Dziennik działań jest tylko do dopisywania';
end $$;
create trigger audit_log_frozen before update or delete on public.audit_log
  for each row execute function private.audit_frozen();
