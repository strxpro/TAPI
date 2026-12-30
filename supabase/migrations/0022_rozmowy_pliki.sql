-- Pliki z rozmów: zdjęcia i głosówki (`private/talk/…`) oraz zdjęcia ekip i wieczorów (`private/talk_picture/…`).
--
-- Zasady jak w 0017: ścieżka jest losowa, wysłać może tylko ktoś, kto ma dokąd, a otworzyć tylko ktoś, kto widzi wiadomość.
-- Usunięta wiadomość oddaje plik od razu: nikt go już nie otworzy, a z dysku znika w nocy (`clean-files`).

create or replace function private.bucket_of(purpose text) returns text
language sql immutable set search_path = '' as $$
  select case when purpose in ('room', 'document', 'menu_scan', 'talk', 'talk_picture') then 'private'
              when purpose in ('avatar', 'venue', 'menu', 'offer', 'story', 'event', 'spot') then 'public' end;
$$;

/** Każdy plik, którego ktoś używa. Czego tu nie ma, to `clean-files` kasuje po dobie. */
create or replace view private.media_refs as
  select p.avatar as ref from public.profiles p where p.avatar is not null
  union all select x.photo ->> 'ref' from public.venue_photos x
  union all select x.photo ->> 'ref' from public.menu_items x where x.photo is not null
  union all select x.photo ->> 'ref' from public.offers x where x.photo is not null and (x.removed_at is null or x.removed_at > now() - interval '1 hour')
  union all select x.photo ->> 'ref' from public.stories x where x.photo is not null and (x.removed_at is null or x.removed_at > now() - interval '1 hour')
  union all select x.cover ->> 'ref' from public.events x where x.cover is not null and (x.removed_at is null or x.removed_at > now() - interval '1 hour')
  union all select x.cover ->> 'ref' from public.spots x where x.cover is not null
  union all select x.photo ->> 'ref' from public.room_photos x
  union all select x.document from public.venue_applications x where x.document is not null
  -- po usunięciu przez autora `file` jest puste, po usunięciu przez admina po godzinie
  union all select x.file from public.room_messages x where x.file is not null
  union all select x.picture ->> 'ref' from public.rooms x where x.picture is not null;

/** Czy ten plik wysłała ta osoba, w tym celu, i nikt go jeszcze nie podpiął. */
create or replace function private.owns_file(ref text, purpose text, who uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare m text[] := regexp_match(ref, '^(public|private)/(([a-z_]+)/[0-9a-zA-Z_-]{16,64}\.(?:jpg|jpeg|png|webp))$');
begin
  return m is not null and m[3] = purpose and m[1] = private.bucket_of(purpose)
    and exists (select 1 from storage.objects o where o.bucket_id = m[1] and o.name = m[2] and o.owner_id = who::text)
    and not exists (select 1 from private.media_refs r where r.ref = owns_file.ref);
end $$;

/** To samo dla głosówki: m4a z telefonu albo webm z przeglądarki. */
create function private.owns_voice(ref text, who uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return ref ~ '^private/talk/[0-9a-zA-Z_-]{16,64}\.(m4a|webm)$'
    and exists (select 1 from storage.objects o where o.bucket_id = 'private' and 'private/' || o.name = ref and o.owner_id = who::text)
    and not exists (select 1 from private.media_refs r where r.ref = owns_voice.ref);
end $$;

/** Pierwsze sito dla nowego pliku (opis w 0017). Pliki z rozmów mają osobny, większy limit na dobę niż reszta. */
create or replace function private.may_upload(bucket text, name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  per_day integer := 60;
  purpose text := (regexp_match(name, '^([a-z_]+)/[0-9a-zA-Z_-]{16,64}\.(?:jpg|jpeg|png|webp)$'))[1];
  me uuid;
begin
  if purpose is null and name ~ '^talk/[0-9a-zA-Z_-]{16,64}\.(m4a|webm)$' then
    purpose := 'talk';
  end if;
  if purpose is null or bucket is distinct from private.bucket_of(purpose) then
    return false;
  end if;
  select p.id into me from public.profiles p
   where p.id = auth.uid() and p.blocked_at is null and p.terms_version = private.cfg_text('terms', 'guest');
  if me is null then
    return false;
  end if;
  if not (case
    when purpose in ('avatar', 'document') then true
    when purpose = 'room' then private.flag('room_photos') and exists (
      select 1 from public.room_members m join public.rooms r on r.id = m.room_id where m.user_id = me and r.reveal_at > now())
    when purpose = 'talk' then private.flag('room_photos') and exists (select 1 from public.room_members m where m.user_id = me)
    -- zdjęcie ekipy wysyła się, zanim ekipa powstanie
    when purpose = 'talk_picture' then private.flag('room_photos')
    when purpose = 'spot' then private.is_admin(me)
    when purpose = 'menu_scan' then private.flag('menu_scan') and (private.is_admin(me)
      or exists (select 1 from public.venue_members m where m.user_id = me and m.role = 'owner'))
    else private.is_admin(me) or exists (select 1 from public.venue_members m where m.user_id = me)
  end) then
    return false;
  end if;
  if purpose = 'talk' then
    -- zdjęcia i głosówki razem, z zapasem na te, które nie doszły do wysłania
    per_day := (private.cfg_int('talk', 'photosPerDay') + private.cfg_int('talk', 'voicesPerDay')) * 5 / 4;
  elsif purpose not in ('avatar', 'document', 'room', 'talk_picture') then
    per_day := 400;
  end if;
  return (select count(*) from (select 1 from storage.objects o
    where o.owner_id = me::text and o.created_at > now() - interval '1 day' and starts_with(o.name, 'talk/') = (purpose = 'talk') limit per_day) x) < per_day;
end $$;

/** Zdjęcie albo głosówka z rozmowy: tylko ktoś, kto widzi tę wiadomość. Admin po zgłoszeniu. */
create function private.can_open_talk_file(name text, who uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.room_messages x join public.rooms r on r.id = x.room_id
     where x.file = 'private/' || $1 and (
        (x.removed_at is null and exists (select 1 from public.room_members m where m.room_id = x.room_id and m.user_id = $2 and x.no > m.from_no)
          and not private.blocks($2, x.user_id) and (r.kind <> 'pair' or not private.is_blocked(r.pair_a, r.pair_b)))
        or (private.is_admin($2) and exists (select 1 from public.report_cases c where c.target = 'room_message' and c.target_id = x.id::text))));
$$;

/** Czy osoba z tokenu może otworzyć plik z `private`. Zdjęcia z pokoju przed odsłonięciem nie zobaczy nikt, także autor. */
create or replace function private.may_open_file(name text, owner text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid;
begin
  select p.id into me from public.profiles p where p.id = auth.uid() and p.blocked_at is null;
  return me is not null and case split_part(name, '/', 1)
    when 'talk' then private.can_open_talk_file(name, me)
    when 'talk_picture' then exists (select 1 from public.rooms r join public.room_members m on m.room_id = r.id and m.user_id = me
      where r.picture ->> 'ref' = 'private/' || may_open_file.name)
    when 'room' then private.can_open_room_file(name, me)
    when 'document' then coalesce(owner = me::text, false) or private.is_admin(me)
    when 'menu_scan' then coalesce(owner = me::text, false)
    else false end;
end $$;

revoke all on function private.owns_voice(text, uuid), private.can_open_talk_file(text, uuid) from public, anon, authenticated;

-- Głosówki idą do prywatnego kubła. Publiczny dalej przyjmuje same zdjęcia, a rozszerzenia i tak pilnuje may_upload().
do $$
begin
  if to_regclass('storage.buckets') is null then
    raise notice 'Nie ma magazynu plików: kubeł na głosówki pominięty.';
    return;
  end if;
  update storage.buckets b
     set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'audio/mp4', 'audio/x-m4a', 'audio/m4a', 'audio/webm'],
         file_size_limit = greatest(private.cfg_int('limits', 'photoBytes'), private.cfg_int('talk', 'voiceBytes'))
   where b.id = 'private';
end $$;
