-- Wygląd zdjęcia w oknie, wycinek, odcień lokalu i e-wizytówki: droga dobra i odmowy.
--   psql -v ON_ERROR_STOP=1 -q -d <baza z migracjami> -f supabase/tests/wyglad.sql
-- Kończy się błędem na pierwszym warunku, który nie jest prawdą.

\set ON_ERROR_STOP 1
set client_min_messages = notice;

-- Tyle z magazynu Supabase, ile czyta `owns_file`.
do $$ begin
  if to_regclass('storage.objects') is null then
    create schema if not exists storage;
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner_id text, created_at timestamptz default now());
  end if;
end $$;

/** Wywołanie jak z telefonu. Odmowa wraca jako {"error": kod, "details": …}. */
create function pg_temp.call(who text, m text, p jsonb default '{}') returns jsonb language plpgsql as $$
declare
  r jsonb;
  code text;
  info text;
begin
  perform set_config('request.jwt.claim.sub', case who
    when 'owner' then '00000000-0000-4000-8000-000000000001' when 'staff' then '00000000-0000-4000-8000-000000000002'
    when 'guest' then '00000000-0000-4000-8000-000000000003' when 'admin' then '00000000-0000-4000-8000-000000000004' else '' end, true);
  if who <> 'anon' then set local role authenticated; else set local role anon; end if;
  execute format('select public.%I($1)', 'api_' || lower(regexp_replace(replace(m, '.', '_'), '([A-Z])', '_\1', 'g'))) into r using p || case when p ? 'venueId' then '{}' else '{"venueId":"v1"}'::jsonb end;
  reset role;
  return r;
exception when raise_exception then
  get stacked diagnostics code = message_text, info = pg_exception_detail;
  return jsonb_build_object('error', code, 'details', nullif(info, '')::jsonb);
end $$;

/** Droga dobra. */
create function pg_temp.good(who text, m text, p jsonb default '{}') returns jsonb language plpgsql as $$
declare r jsonb := pg_temp.call(who, m, p);
begin
  if r ? 'error' or r is null then raise 'FAIL % %: %', m, p, coalesce(r::text, 'null'); end if;
  return r;
end $$;

/** Odmowa z tym kodem i tym szczegółem (powód, pole albo limit). */
create function pg_temp.bad(who text, m text, p jsonb, code text, hint text default '') returns void language plpgsql as $$
declare r jsonb := pg_temp.call(who, m, p);
begin
  if r ->> 'error' is distinct from code or position(hint in coalesce(r ->> 'details', '')) = 0 then
    raise 'FAIL % % powinno dać % %, a daje %', m, p, code, hint, r;
  end if;
end $$;

create function pg_temp.yes(what text, fact boolean) returns void language plpgsql as $$
begin
  if fact is not true then raise 'FAIL %', what; end if;
end $$;
create function pg_temp.keys(j jsonb) returns text language sql as $$ select string_agg(k, ' ' order by k) from jsonb_object_keys(j) k $$;
/** Plik, który ta osoba właśnie wysłała, i jego opis z telefonu. */
create function pg_temp.sent(name text, who text default '00000000-0000-4000-8000-000000000001') returns jsonb language plpgsql as $$
begin
  insert into storage.objects (bucket_id, name, owner_id) values ('public', name, who);
  return jsonb_build_object('ref', 'public/' || name, 'width', 1200, 'height', 800, 'color', '#AA5500', 'focal', '{"x":0.5,"y":0.4}'::jsonb);
end $$;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'owner@example.com'), ('00000000-0000-4000-8000-000000000002', 'staff@example.com'),
  ('00000000-0000-4000-8000-000000000003', 'guest@example.com');
update public.profiles set name = 'Ola Testowa', terms_version = private.cfg_text('terms', 'guest') where email like '%@example.com';
insert into public.venues (id, name, cat, cat_label, lat, lng, address, slug, kind, status, public_since)
  select x.id, x.name, (select enumlabel::public.venue_cat from pg_enum where enumtypid = 'public.venue_cat'::regtype limit 1), '', 50.06, 19.94, 'Rynek 1', x.id, 'cafe', x.status, now()
    from (values ('v1', 'Kawiarnia Test', 'verified'), ('v2', 'Drugi lokal', 'verified'), ('v3', 'Bez kontaktu', 'verified'), ('v4', 'Szkic', 'draft')) x(id, name, status);
insert into public.venue_members (venue_id, user_id, role) values
  ('v1', '00000000-0000-4000-8000-000000000001', 'owner'), ('v1', '00000000-0000-4000-8000-000000000002', 'staff');

/* ───────────────────────────────────────────────── zdjęcie, odcień, wycinek ── */

do $$
declare
  v jsonb;
  one jsonb := pg_temp.sent('venue/aaaaaaaaaaaaaaaa01.jpg');
  cut jsonb := pg_temp.sent('cut/aaaaaaaaaaaaaaaa02.webp');
  place constant jsonb := '{"at":{"x":0.51239,"y":0.6,"w":0.4},"behind":0.7}';
  id text;
begin
  perform pg_temp.bad('owner', 'biz.photos.add', jsonb_build_object('photo', one || '{"zoom":9}'), 'invalid', 'photo.zoom');
  perform pg_temp.bad('owner', 'biz.photos.add', jsonb_build_object('photo', one || '{"hue":"czerwony"}'), 'invalid', 'photo.hue');
  v := pg_temp.good('owner', 'biz.photos.add', jsonb_build_object('photo', one || '{"hue":360,"zoom":1.25}')) -> 0;
  id := v ->> 'id';
  perform pg_temp.yes('zdjęcie pamięta odcień i przybliżenie', v -> 'hue' = '0' and v -> 'zoom' = '1.25' and v #> '{focal,y}' = '0.4' and not v ? 'cut');

  perform pg_temp.bad('guest', 'biz.photos.setLook', '{}', 'not_allowed', 'role');
  perform pg_temp.bad('staff', 'biz.photos.setLook', '{}', 'not_allowed', 'role');
  perform pg_temp.bad('owner', 'biz.photos.setLook', '{"photoId":"nie ma"}', 'not_found');
  v := pg_temp.good('owner', 'biz.photos.setLook', jsonb_build_object('photoId', id, 'focal', '{"x":0.2,"y":0.3}'::jsonb, 'zoom', 1.5)) -> 0;
  perform pg_temp.yes('nowy kadr, reszta bez zmian', v #> '{focal,x}' = '0.2' and v -> 'zoom' = '1.5' and v -> 'hue' = '0' and v ->> 'id' = id);
  perform pg_temp.bad('owner', 'biz.photos.setLook', jsonb_build_object('photoId', id, 'focal', '{"x":2,"y":0}'::jsonb), 'invalid', 'focal');
  perform pg_temp.bad('owner', 'biz.photos.setLook', jsonb_build_object('photoId', id, 'zoom', repeat('1', 60)::numeric), 'invalid', 'zoom');

  v := pg_temp.good('owner', 'biz.photos.setLook', jsonb_build_object('photoId', id, 'cut', cut || place)) #> '{0,cut}';
  perform pg_temp.yes('wycinek stoi na swoim miejscu, bez niczego więcej', v = jsonb_build_object('ref', cut -> 'ref', 'width', 1200, 'height', 800, 'at', '{"x":0.5124,"y":0.6,"w":0.4}'::jsonb, 'behind', 0.7));
  perform pg_temp.yes('sprzątanie plików go nie ruszy', exists (select 1 from private.media_refs r where r.ref = cut ->> 'ref'));
  v := pg_temp.good('owner', 'biz.photos.setLook', jsonb_build_object('photoId', id, 'cut', jsonb_build_object('ref', cut -> 'ref', 'width', 5, 'height', 5, 'pose', '{"pin":[0.5,0.6,0.9],"full":[0.5,0.7,1.2]}'::jsonb))) #> '{0,cut}';
  perform pg_temp.yes('ten sam plik, nowe ustawienie, rozmiar z pliku', v -> 'width' = '1200' and v #> '{pose,full,2}' = '1.2' and not v ? 'at');
  perform pg_temp.bad('owner', 'biz.photos.setLook', jsonb_build_object('photoId', id, 'cut', cut || '{"pose":{"pin":[0.5,0.6]}}'), 'invalid', 'cut.pose');
  perform pg_temp.bad('owner', 'biz.photos.setLook', jsonb_build_object('photoId', id, 'cut', cut || '{"at":{"x":0.5}}'), 'invalid', 'cut.at');
  perform pg_temp.bad('owner', 'biz.photos.setLook', jsonb_build_object('photoId', id, 'cut', cut || '{"behind":3}'), 'invalid', 'cut.behind');
  perform pg_temp.bad('owner', 'biz.photos.setLook', jsonb_build_object('photoId', id, 'cut', '{}'::jsonb), 'invalid', 'cut.ref');
  perform pg_temp.bad('owner', 'biz.photos.setLook', jsonb_build_object('photoId', id, 'cut', pg_temp.sent('cut/aaaaaaaaaaaaaaaa03.png', '00000000-0000-4000-8000-000000000002')), 'invalid', 'cut.ref');
  perform pg_temp.bad('owner', 'biz.photos.setLook', jsonb_build_object('photoId', id, 'cut', pg_temp.sent('cut/aaaaaaaaaaaaaaaa04.jpg')), 'invalid', 'cut.ref');
  perform pg_temp.bad('owner', 'biz.photos.setLook', jsonb_build_object('photoId', id, 'cut', pg_temp.sent('venue/aaaaaaaaaaaaaaaa05.webp')), 'invalid', 'cut.ref');
  v := pg_temp.good('owner', 'biz.photos.setLook', jsonb_build_object('photoId', id, 'cut', null)) -> 0;
  perform pg_temp.yes('bez wycinka, a plik do sprzątnięcia', v -> 'cut' = 'null' and not exists (select 1 from private.media_refs r where r.ref = cut ->> 'ref'));
end $$;

do $$
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
  perform pg_temp.yes('właściciel może wysłać wycinek do otwartego kubła', private.may_upload('public', 'cut/aaaaaaaaaaaaaaaa09.webp') and not private.may_upload('private', 'cut/aaaaaaaaaaaaaaaa09.webp'));
  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000003', true);
  perform pg_temp.yes('gość nie', not private.may_upload('public', 'cut/aaaaaaaaaaaaaaaa09.webp'));
end $$;

/* ─────────────────────────────────────────────── odcień i link w wizytówce ── */

do $$
declare v jsonb;
begin
  v := pg_temp.good('owner', 'biz.venue.get');
  perform pg_temp.yes('odcień z pierwszego zdjęcia', v -> 'hue' = '0' and v -> 'hueChosen' = 'false');
  v := pg_temp.good('owner', 'biz.venue.update', '{"patch":{"hue":210,"links":{"googleProfile":"https://maps.app.goo.gl/abc123"}}}');
  perform pg_temp.yes('wybrany odcień i link do profilu', v -> 'hue' = '210' and v -> 'hueChosen' = 'true' and v #>> '{links,googleProfile}' = 'https://maps.app.goo.gl/abc123' and v ->> 'updatedAt' is not null);
  perform pg_temp.yes('gość widzi to samo', (select d -> 'hue' = '210' and d #>> '{links,googleProfile}' = 'https://maps.app.goo.gl/abc123' from pg_temp.good('anon', 'venues.get', '{"venueId":"v1"}') d));
  perform pg_temp.bad('owner', 'biz.venue.update', '{"patch":{"hue":360}}', 'invalid', 'hue');
  perform pg_temp.bad('owner', 'biz.venue.update', '{"patch":{"links":{"googleProfile":"https://zlo.pl/maps"}}}', 'invalid', 'links.googleProfile');
  perform pg_temp.yes('null wraca do zdjęcia', (select d -> 'hue' = '0' and d -> 'hueChosen' = 'false' from pg_temp.good('owner', 'biz.venue.update', '{"patch":{"hue":null}}') d));
end $$;

/* ─────────────────────────────────────────────────────────────── e-wizytówki ── */

do $$
declare
  v jsonb;
  ids text;
  day text := to_char(now() at time zone 'Europe/Warsaw', 'YYYY-MM-DD');
begin
  update public.venues set email = 'czesc@drugi.example' where id = 'v2';
  v := pg_temp.good('anon', 'venues.cards');
  perform pg_temp.yes('sam ukryty adres nie robi wizytówki: ' || v::text, jsonb_array_length(v -> 'cards') = 1 and v #>> '{cards,0,id}' = 'v1' and v ->> 'date' = day);
  perform pg_temp.yes('kształt ContactCard', pg_temp.keys(v #> '{cards,0}') = 'address checkedOn cover currency distanceM district email hue id kind kindName lat links listed lng logo name open phone sample saved slug tagline town updatedAt'
    and pg_temp.keys(v #> '{cards,0,links}') = 'facebook googleProfile googleReview instagram website');
  perform pg_temp.yes('bez położenia nie ma odległości', v #> '{cards,0,distanceM}' = 'null' and v #> '{cards,0,email}' = 'null');

  update public.venues set email_public = true where id = 'v2';
  update public.venues set phone = '+48 12 345 67 89' where id in ('v4');
  v := pg_temp.good('guest', 'venues.cards', '{"near":{"lat":50.07,"lng":19.94}}');
  perform pg_temp.yes('szkicu i lokalu bez kontaktu nie ma', jsonb_array_length(v -> 'cards') = 2 and (v #>> '{cards,0,distanceM}')::int between 1000 and 1200);
  select string_agg(x.id, ' ' order by md5(day || ':' || x.id)) into ids from public.venues x where x.id in ('v1', 'v2');
  perform pg_temp.yes('los dnia', ids = (select string_agg(c ->> 'id', ' ' order by i) from jsonb_array_elements(v -> 'cards') with ordinality u(c, i)));

  -- otwarty wyprzedza los
  update public.venues set week = (select jsonb_object_agg(d::text, '[{"open":"00:00","close":"00:00"}]'::jsonb) from generate_series(1, 7) d) where id = split_part(ids, ' ', 2);
  v := pg_temp.good('anon', 'venues.cards');
  perform pg_temp.yes('najpierw otwarte', v #>> '{cards,0,id}' = split_part(ids, ' ', 2) and v #> '{cards,0,open,open}' = 'true');
  perform pg_temp.yes('tyle, o ile prosił', jsonb_array_length(pg_temp.good('anon', 'venues.cards', '{"limit":1}') -> 'cards') = 1);
  perform pg_temp.bad('anon', 'venues.cards', '{"limit":31}', 'invalid', 'limit');
  perform pg_temp.bad('anon', 'venues.cards', '{"near":{"lat":"x"}}', 'invalid', 'near');
end $$;
