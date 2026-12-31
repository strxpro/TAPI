-- Film w relacji lokalu: osobny kubeł `film`, prawo do wysłania, podpięcie pod relację i sprzątanie po niej.
--
-- Film leży w `film/story/<losowe id>.mp4`. Kubeł jest publiczny jak zdjęcia relacji, ale osobny, bo ma własny rozmiar i typ:
-- gdyby film szedł do `public`, każde zdjęcie mogłoby ważyć tyle co film. Pierwsza klatka to zwykłe `photo` relacji.
--   dodać       zespół lokalu, którego plan ma relacje, najwyżej `film.perDay` na dobę
--   zobaczyć    przez adres kubła, tak jak zdjęcia: nikt go nie wylistuje
--   skasować    nikt: `clean-files` bierze go godzinę po końcu relacji (i najwcześniej dobę po wysłaniu)

create or replace function pg_temp.patch(f regprocedure, was text, becomes text) returns void
language plpgsql as $$
declare body text := pg_get_functiondef(f);
begin
  if length(body) - length(replace(body, was, '')) <> length(was) then
    raise exception 'W % nie ma dokładnie jednego: %', f, was;
  end if;
  execute replace(body, was, becomes);
end $$;

-- Ta sama wartość co FILM w business.ts. Pilnuje jej `npm run test:db`, a późniejsze pliki `liczby` ją zastąpią.
insert into public.app_config (key, value) values
  ('film', '{"seconds":15,"minSeconds":1,"sourceSeconds":90,"sourceBytes":60000000,"edge":1280,"bitRate":3000000,"bytes":24000000,"perDay":20}')
on conflict (key) do update set value = excluded.value, updated_at = now();

/** Czy to opis filmu, a nie cokolwiek. Ułamek może mieć tysiące cyfr, a czytałby go każdy gość. */
create function private.is_film(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(v) = 'object' and v ->> 'ref' ~ '^film/story/[0-9a-zA-Z_-]{16,64}\.mp4$'
    and jsonb_typeof(v -> 'seconds') = 'number' and length(v ->> 'seconds') <= 40 and (v ->> 'seconds')::numeric > 0
    and jsonb_typeof(v -> 'width') = 'number' and (v ->> 'width')::numeric between 1 and 10000
    and jsonb_typeof(v -> 'height') = 'number' and (v ->> 'height')::numeric between 1 and 10000
    and jsonb_typeof(v -> 'sound') = 'boolean', false);
$$;
alter table public.stories add column video jsonb check (video is null or (private.is_film(video) and photo is not null));

do $$
begin
  execute 'create or replace view private.media_refs as ' || rtrim(btrim(pg_get_viewdef('private.media_refs'::regclass)), ';')
    -- godzina na cofnięcie decyzji admina; zgłoszony film czeka, aż ktoś go obejrzy
    || ' union all select x.video ->> ''ref'' from public.stories x where x.video is not null'
    || ' and (((x.removed_at is null or x.removed_at > now() - interval ''1 hour'') and x.expires_at > now() - interval ''1 hour'') or private.under_report(''story'', x.id::text))';
end $$;

/** Czy ten film wysłała ta osoba i żadna relacja go jeszcze nie ma. */
create function private.owns_film(ref text, who uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return ref ~ '^film/story/[0-9a-zA-Z_-]{16,64}\.mp4$'
    and exists (select 1 from storage.objects o where o.bucket_id = 'film' and 'film/' || o.name = ref and o.owner_id = who::text)
    and not exists (select 1 from public.stories s where s.video ->> 'ref' = owns_film.ref);
end $$;

/** Film dla relacji: null = nie podano. */
create function private.a_film(p jsonb, k text, who uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb := p -> k;
begin
  if v is null or jsonb_typeof(v) = 'null' then
    return null;
  end if;
  if not private.is_film(v) then
    perform private.bad(k || case when jsonb_typeof(v) = 'object' and jsonb_typeof(v -> 'ref') = 'string' then '' else '.ref' end, case when jsonb_typeof(v) = 'object' and jsonb_typeof(v -> 'ref') = 'string' then 'format' else 'unknown' end);
    return null;
  elsif (v ->> 'seconds')::numeric > private.cfg_int('film', 'seconds') + 0.5 then
    perform private.bad(k, 'too_long');
    return null;
  elsif not coalesce(private.owns_film(v ->> 'ref', who), false) then
    perform private.bad(k || '.ref', 'unknown');
    return null;
  end if;
  return jsonb_build_object('ref', v ->> 'ref', 'seconds', round((v ->> 'seconds')::numeric, 2), 'width', round((v ->> 'width')::numeric), 'height', round((v ->> 'height')::numeric), 'sound', v -> 'sound');
end $$;

/** Pierwsze sito dla filmu, jak may_upload() dla zdjęć. */
create function private.may_upload_film(name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid;
  per_day integer := private.cfg_int('film', 'perDay');
begin
  if name !~ '^story/[0-9a-zA-Z_-]{16,64}\.mp4$' or not private.flag('stories') then
    return false;
  end if;
  select p.id into me from public.profiles p
   where p.id = auth.uid() and p.blocked_at is null and p.terms_version = private.cfg_text('terms', 'guest');
  if me is null or not (private.is_admin(me) or exists (
    select 1 from public.venue_members m where m.user_id = me and (private.limits_of(m.venue_id) ->> 'liveStories')::integer > 0)) then
    return false;
  end if;
  return (select count(*) from (select 1 from storage.objects o
    where o.owner_id = me::text and o.bucket_id = 'film' and o.created_at > now() - interval '1 day' limit per_day) x) < per_day;
end $$;

revoke all on function private.is_film(jsonb), private.owns_film(text, uuid), private.a_film(jsonb, text, uuid), private.may_upload_film(text) from public, anon, authenticated;
-- Magazyn woła jedną funkcję, `may_upload`: późniejsze pliki zamykają wszystkie pomocnicze oprócz niej.
select pg_temp.patch('private.may_upload(text, text)', $was$
begin
  if$was$, $new$
begin
  if bucket = 'film' then
    return private.may_upload_film(name);
  end if;
  if$new$);

/* ─── relacja z filmem ─── */

select pg_temp.patch('private.story_view(public.stories, uuid)', $was$    'seen', exists$was$, $new$    'seen', exists$new$);
select pg_temp.patch('private.story_view(public.stories, uuid)', $was$w.story_id = s.id and w.user_id = me));$was$,
  $new$w.story_id = s.id and w.user_id = me)) || case when s.video is null then '{}'::jsonb else jsonb_build_object('video', s.video) end;$new$);
select pg_temp.patch('private.lok_story(uuid)', $was$w.story_id = s)));$was$,
  $new$w.story_id = s))) || case when x.video is null or x.expires_at <= now() then '{}'::jsonb else jsonb_build_object('video', x.video) end;$new$);

select pg_temp.patch('public.api_biz_stories_publish(jsonb)', $was$  photo jsonb;$was$, $new$  photo jsonb;
  film jsonb;$new$);
select pg_temp.patch('public.api_biz_stories_publish(jsonb)', $was$  if jsonb_typeof(t -> 'action') = 'object' then$was$, $new$  if jsonb_typeof(t -> 'video') = 'object' and jsonb_typeof(t -> 'photo') is distinct from 'object' then
    perform private.bad('photo', 'required');
  end if;
  if jsonb_typeof(t -> 'action') = 'object' then$new$);
select pg_temp.patch('public.api_biz_stories_publish(jsonb)', $was$  insert into public.stories (venue_id, photo, text,$was$, $new$  film := private.a_film(t, 'video', c.me);
  perform private.ok();
  insert into public.stories (venue_id, photo, video, text,$new$);
select pg_temp.patch('public.api_biz_stories_publish(jsonb)', $was$values (c.v, photo, words,$was$, $new$values (c.v, photo, film, words,$new$);

/* ─── kubeł, reguły, sprzątanie ─── */

select pg_temp.patch('public.edge_files_take(jsonb)', $was$in ('public', 'private')$was$, $new$in ('public', 'private', 'film')$new$);
select pg_temp.patch('private.health_rows()', $was$(id = ''public'' and public) or (id = ''private'' and not public)') is not distinct from 2, 'Uruchom jeszcze raz część o storage z 0017_magazyn.sql.'$was$,
  $new$(id in (''public'', ''film'') and public) or (id = ''private'' and not public)') is not distinct from 3, 'Uruchom jeszcze raz część o storage z 0017_magazyn.sql i 0048_film.sql.'$new$);

do $$
begin
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then
    raise notice 'Nie ma magazynu plików: kubeł na filmy pominięty.';
    return;
  end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('film', 'film', true, private.cfg_int('film', 'bytes'), array['video/mp4'])
  on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

  drop policy if exists "tapi: nowy plik" on storage.objects;
  create policy "tapi: nowy plik" on storage.objects for insert to authenticated
    with check (bucket_id in ('public', 'private', 'film') and private.may_upload(bucket_id, name));
end $$;

drop function pg_temp.patch(regprocedure, text, text);
