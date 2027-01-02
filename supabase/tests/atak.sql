-- Włamywacz: anonim, gość, obsługa innego lokalu, ktoś usunięty z zespołu, ktoś zablokowany.
-- Na świeżej bazie ze wszystkimi migracjami:
--   psql -v ON_ERROR_STOP=1 -q -d <baza> -f supabase/tests/atak.sql
-- Każda dziura, którą ktoś tu kiedyś znalazł, zostaje jako sprawdzenie. Wyścigi z wielu połączeń: atak.mjs.
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = warning;
\pset tuples_only on
\pset format unaligned
\o /dev/null

/** Żądanie jak z telefonu. Odmowa wraca jako {"error":…,"details":…}, błąd bazy przerywa test. */
create function pg_temp.call(who uuid, m text, args jsonb default '{}') returns jsonb language plpgsql as $$
declare
  r jsonb;
  d text;
begin
  perform set_config('request.jwt.claim.sub', coalesce(who::text, ''), true), set_config('request.jwt.claim.role', case when who is null then 'anon' else 'authenticated' end, true),
    set_config('tapi.bad', '', true);
  perform set_config('role', case when who is null then 'anon' else 'authenticated' end, true);
  execute format('select public.%I($1)', 'api_' || lower(regexp_replace(replace(m, '.', '_'), '([A-Z])', '_\1', 'g'))) into r using args;
  perform set_config('role', 'none', true);
  return r;
exception when raise_exception or insufficient_privilege then
  get stacked diagnostics d = pg_exception_detail;
  return jsonb_build_object('error', case when sqlstate = '42501' then '42501' else sqlerrm end, 'details', nullif(d, '')::jsonb);
end $$;
create function pg_temp.yes(what text, fact boolean) returns void language plpgsql as $$
begin
  if fact is not true then raise 'DZIURA: %', what using errcode = 'XX000'; end if;
end $$;
/** Odmowa z tym kodem i tym kawałkiem szczegółów. */
create function pg_temp.no(what text, who uuid, m text, args jsonb, code text, hint text default '') returns void language plpgsql as $$
declare r jsonb := pg_temp.call(who, m, args);
begin
  if coalesce(r #>> '{error,code}', r ->> 'error') is distinct from code or position(hint in r::text) = 0 then
    raise 'DZIURA: % (% %) daje % zamiast % %', what, m, left(args::text, 200), left(r::text, 300), code, hint using errcode = 'XX000';
  end if;
end $$;

/* ═════════════════════════════════════════════════════════════ kto i co ═══ */

\set ola '''a1000000-0000-4000-8000-000000000001'''
\set jan '''a1000000-0000-4000-8000-000000000002'''
\set szef '''a1000000-0000-4000-8000-000000000003'''
\set obsluga '''a1000000-0000-4000-8000-000000000004'''
\set obcy '''a1000000-0000-4000-8000-000000000005'''
\set adm '''a1000000-0000-4000-8000-000000000006'''
\set zly '''a1000000-0000-4000-8000-000000000007'''
\set byly '''a1000000-0000-4000-8000-000000000008'''
\set ewa '''a1000000-0000-4000-8000-000000000009'''

insert into auth.users (id, email) select ('a1000000-0000-4000-8000-00000000000' || n)::uuid, x || '@tapi.test'
  from unnest(array['ola', 'jan', 'szef', 'obsluga', 'obcy', 'adm', 'zly', 'byly', 'ewa']) with ordinality u(x, n);
insert into public.profiles (id, email) select u.id, u.email from auth.users u on conflict (id) do nothing;
update public.profiles p set name = initcap(split_part(u.email, '@', 1)), email = u.email, phone = '+48 600 700 80' || right(u.id::text, 1),
    terms_version = private.cfg_text('terms', 'guest'), biz_terms_version = private.cfg_text('terms', 'biz') from auth.users u where u.id = p.id;
insert into public.app_admins (user_id) values (:adm);
insert into public.venues (id, slug, name, kind, cat, cat_label, address, lat, lng, status, public_since, created_at, timezone, phone)
  select x, x, initcap(x), 'cafe', 'kawa', 'x', 'ul. Józefa 1, Kraków', 50.05 + n / 1000.0, 19.94, 'verified', now() - interval '90 days', now() - interval '90 days', 'Europe/Warsaw', '+48 12 345 67 89'
    from unnest(array['mlask', 'sasiad', 'trzeci']) with ordinality u(x, n);
insert into public.venue_members (venue_id, user_id, role) values ('mlask', :szef, 'owner'), ('mlask', :obsluga, 'staff'), ('sasiad', :obcy, 'owner');
insert into public.stands (venue_id, type, code) values ('mlask', 'stand', 'ABCDEFGH'), ('sasiad', 'qr', 'BCDEFGHJ'), ('trzeci', 'qr', 'CDEFGHJK');
insert into public.offers (id, venue_id, title, reward, cost, published_at) values
  ('0f000000-0000-4000-8000-000000000001', 'mlask', '{"pl":"Kawa","en":"","it":""}', '{"type":"gift"}', 100, now()),
  ('0f000000-0000-4000-8000-000000000002', 'sasiad', '{"pl":"Ciastko","en":"","it":""}', '{"type":"gift"}', 100, now());
insert into public.points_ledger (user_id, points, reason) values (:ola, 150, 'visit');
insert into public.bookings (id, venue_id, user_id, status, date, time, starts_at, ends_at, party, name, phone, note) values
  ('b0000000-0000-4000-8000-000000000001', 'mlask', :ola, 'confirmed', current_date + 2, '18:00', now() + interval '2 days', now() + interval '2 days 90 minutes', 2, 'Ola', '+48 600 700 801', 'uczulenie');
update public.feature_flags set is_on = true;
insert into public.rooms (id, code, name, starts_at, reveal_at) values
  ('c0000000-0000-4000-8000-000000000001', 'ABCDEF', 'Piątek', now() - interval '1 hour', now() + interval '1 day'),
  ('c0000000-0000-4000-8000-000000000002', 'BCDEFG', 'Czwartek', now() - interval '2 days', now() - interval '1 day');
insert into public.room_members (room_id, user_id, owner) select r.id, :ola, true from public.rooms r;
-- pełna szerokość drzwi: wszystko włączone, plan najwyższy, rezerwacje działają
insert into public.plan_periods (venue_id, plan, by, ends_at) values ('mlask', 'vip', 'paid', now() + interval '1 year');
update public.venues set week = (select jsonb_object_agg(d::text, '[{"open":"00:00","close":"00:00"}]'::jsonb) from generate_series(1, 7) d);
insert into public.booking_settings (venue_id, enabled) values ('mlask', true) on conflict (venue_id) do update set enabled = true;
insert into public.menu_sections (id, venue_id, name, pos) values ('e0000000-0000-4000-8000-000000000001', 'mlask', '{"pl":"Kawy","en":"","it":""}', 0);
insert into public.menu_items (id, venue_id, section_id, name, pos) values ('e0000000-0000-4000-8000-000000000002', 'mlask', 'e0000000-0000-4000-8000-000000000001', '{"pl":"Latte","en":"","it":""}', 0);
insert into public.venue_photos (id, venue_id, pos, photo) values ('f1000000-0000-4000-8000-000000000001', 'mlask', 0, '{"id":"f1000000-0000-4000-8000-000000000001","ref":"public/venue/bbbbbbbbbbbbbbbb05.jpg","width":800,"height":600,"color":"#aabbcc","focal":{"x":0.5,"y":0.5}}');
insert into storage.objects (bucket_id, name, owner_id) values ('public', 'venue/aaaaaaaaaaaaaaaa01.jpg', :szef), ('private', 'room/aaaaaaaaaaaaaaaa02.jpg', :ola), ('public', 'avatar/aaaaaaaaaaaaaaaa03.jpg', :ola),
  ('private', 'document/aaaaaaaaaaaaaaaa04.jpg', :ola);

/* ═════════════════════════════════════════════════════ prawa w katalogu ═══ */

create temp view role_can as
  select r.rolname as who, c.oid::regclass::text as what, c.relkind as kind from pg_class c join pg_namespace n on n.oid = c.relnamespace
   cross join (values ('anon'), ('authenticated')) r(rolname)
   where n.nspname in ('public', 'private', 'legacy') and c.relkind in ('r', 'p', 'v', 'm', 'f', 'S')
     and (case when c.relkind = 'S' then has_sequence_privilege(r.rolname, c.oid, 'usage, select, update')
          else has_table_privilege(r.rolname, c.oid, 'select, insert, update, delete, truncate, references, trigger')
            or has_any_column_privilege(r.rolname, c.oid, 'select, insert, update, references') end);
select pg_temp.yes('telefon nie ma żadnego prawa do tabel, kolumn, widoków i liczników: ' || (select string_agg(what || ' ' || who, ', ') from role_can), not exists (select 1 from role_can));
select pg_temp.yes('każda tabela ma włączone RLS', not exists (select 1 from pg_class c where c.relnamespace in ('public'::regnamespace, 'legacy'::regnamespace) and c.relkind in ('r', 'p') and not c.relrowsecurity));
select pg_temp.yes('na tabelach nie ma żadnej polityki', not exists (select 1 from pg_policies where schemaname in ('public', 'private', 'legacy')));
select pg_temp.yes('do private i legacy nikt nie wchodzi', not exists (select 1 from unnest(array['anon', 'authenticated']) r cross join unnest(array['private', 'legacy', 'vault', 'extensions']) s where has_schema_privilege(r, s, 'usage, create')));
select pg_temp.yes('w public nikt niczego nie utworzy', not has_schema_privilege('anon', 'public', 'create') and not has_schema_privilege('authenticated', 'public', 'create'));

-- Wszystko, co telefon może zawołać. Lista pisana ręcznie: nowa otwarta funkcja ma tu boleć.
select pg_temp.yes('anonim woła tylko: ' || (select string_agg(p.proname, ' ' order by p.proname) from pg_proc p where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and has_function_privilege('anon', p.oid, 'execute')),
  (select string_agg(p.proname, ' ' order by p.proname) from pg_proc p where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and has_function_privilege('anon', p.oid, 'execute')) =
  'api_bookings_slots api_coupons_list api_daily_get api_daily_open api_events_get api_events_list api_invites_preview api_map_stats api_plans_fit api_plans_generate api_plans_get api_plans_options api_plans_refill api_plans_swaps api_reports_create api_reviews_list api_search_suggest api_session_get api_stories_list api_stories_seen api_talks_preview api_tap_preview api_today_cards api_towns_get api_usage_add api_venues_cards api_venues_get api_venues_list api_venues_menu api_venues_nearby api_venues_pins api_venues_surprise api_venues_viewed');
select pg_temp.yes('poza api_* zalogowany woła tylko te trzy', (select string_agg(p.proname, ' ' order by p.proname) from pg_proc p
   where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and p.proname not like 'api\_%' and has_function_privilege('authenticated', p.oid, 'execute'))
  = 'edge_menu_scan_begin may_open_file may_upload');
select pg_temp.yes('PUBLIC nie ma prawa do żadnej funkcji', not exists (select 1 from pg_proc p cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
   where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and a.grantee = 0));
select pg_temp.yes('każda funkcja z prawami właściciela ma pustą ścieżkę: ' || coalesce((select string_agg(p.oid::regprocedure::text, ', ') from pg_proc p
   where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and p.prosecdef and not coalesce(p.proconfig, '{}') @> array['search_path=""']), ''),
  not exists (select 1 from pg_proc p where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and p.prosecdef and not coalesce(p.proconfig, '{}') @> array['search_path=""']));
select pg_temp.yes('każda funkcja api_* to jedno jsonb z prawami właściciela', not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'api\_%'
   and not (p.prosecdef and pg_get_function_identity_arguments(p.oid) = 'p jsonb')));

/* ═══════════════════════════════════ śmieci w każdym polu każdej metody ═══ */

create temp table garbage (n serial, v jsonb);
insert into garbage (v) values ('null'), ('""'), ('"x"'), ('0'), ('-1'), ('1e30'), ('-1e30'), ('0.5'), ('true'), ('[]'), ('{}'), ('[null]'), ('[[]]'), ('[{}]'), ('["x"]'), ('[1e30]'), ('"NaN"'), ('"infinity"'),
  ('"2026-02-31"'), ('"99:99"'), ('"00000000-0000-0000-0000-000000000000"'), ('"mlask"'), ('"0f000000-0000-4000-8000-000000000001"'), ('"b0000000-0000-4000-8000-000000000001"'), ('"c0000000-0000-4000-8000-000000000001"'),
  ('"a1000000-0000-4000-8000-000000000001"'), ('"''; drop table public.taps; --"'), ('"%_\\"'), ('"99999999999999999.x"'), ('"999999.x"'), (to_jsonb(U&'\202E\200B\+01F9FF\0301\0301'::text)),
  (to_jsonb(repeat('a', 30000))), (to_jsonb(repeat('9', 5000))), ('{"pl":1,"en":[],"it":null}'), ('{"lat":1e300,"lng":-1e300}'), ('{"open":"x","close":null}'), ('{"1":[{"open":"25:00"}],"8":7}'),
  ((select jsonb_agg(i) from generate_series(1, 3000) i)), ((select jsonb_object_agg('k' || i, i) from generate_series(1, 3000) i));

-- Nazwy pól czytamy z treści funkcji, więc nowe pole samo tu wpada.
create temp table fields as
  select p.proname as f, m[1] as k from pg_proc p cross join lateral regexp_matches(p.prosrc, '(?:\mp\s*->>?\s*|\mp, )''([A-Za-z0-9]+)''', 'g') m
   where p.pronamespace = 'public'::regnamespace and (p.proname like 'api\_%' or p.proname = 'edge_menu_scan_begin') group by 1, 2;
create temp table fuzz (who text, f text, k text, v text, state text, says text, ms numeric);

/** Jedno żądanie, które na końcu i tak się cofa. Zapisuje każdy błąd inny niż nasza odmowa i wszystko, co trwa. */
create function pg_temp.shot(who text, sub text, f text, k text, p jsonb) returns void language plpgsql as $$
declare
  t timestamptz := clock_timestamp();
  st text;
  ms numeric;
  said text;
  r jsonb;
begin
  begin
    perform set_config('request.jwt.claim.sub', sub, true), set_config('tapi.bad', '', true), set_config('role', case sub when '' then 'anon' else 'authenticated' end, true);
    execute format('select public.%I($1)', f) into r using p;
    -- adres i numer widzi właściciel, admin i lokal, w którym ktoś ma rezerwację (tu: Ola w Mlasku)
    if who <> 'adm' and regexp_replace(r::text, case who when 'ola' then 'ola@tapi\.test|\+48 600 700 801' when 'szef' then 'szef@tapi\.test|\+48 600 700 80[13]' else '^$' end, '', 'g')
       ~ '@tapi\.test|\+48 600 700 80[1-8]' then
      raise exception using errcode = 'ZZ001', message = 'cudzy adres albo numer: ' || left(r::text, 300);
    end if;
    raise exception using errcode = 'ZZ000', message = 'ok';
  exception when others then
    st := sqlstate; said := sqlerrm;
  end;
  perform set_config('role', 'none', true);
  ms := extract(epoch from clock_timestamp() - t) * 1000;
  if st not in ('P0001', 'ZZ000') and not (st = '42501' and sub = '') or ms > 2000
     -- dobre żądanie ma przejść, inaczej psujemy coś, co i tak było zepsute (te dwa odpadają z powodu osoby, nie pola)
     or k = '(dobre)' and st <> 'ZZ000' and f not in ('api_rooms_remove_member', 'api_reviews_save') then
    insert into fuzz values (who, f, k, left(p::text, 120), st, said, round(ms));
  end if;
end $$;

do $$
declare
  a record; x record; g record;
begin
  for a in select * from (values ('anon', ''), ('ola', 'a1000000-0000-4000-8000-000000000001'), ('szef', 'a1000000-0000-4000-8000-000000000003'), ('adm', 'a1000000-0000-4000-8000-000000000006')) v(who, sub) loop
    for x in select p.proname as f from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'api\_%' or p.proname = 'edge_menu_scan_begin')
       and has_function_privilege(case a.sub when '' then 'anon' else 'authenticated' end, p.oid, 'execute')
       and (a.who <> 'ola' or p.proname not like 'api\_biz\_%' and p.proname not like 'api\_admin\_%') and (a.who <> 'szef' or p.proname like any (array['api\_biz\_%', 'edge%'])) and (a.who <> 'adm' or p.proname like 'api\_admin\_%') loop
      perform pg_temp.shot(a.who, a.sub, x.f, '(całość)', v) from unnest(array[null, 'null', '[]', '"x"', '7', '{}']::jsonb[]) v;
      for g in select * from garbage loop
        -- jedno złe pole, reszty brak; potem to samo we wszystkich naraz
        perform pg_temp.shot(a.who, a.sub, x.f, i.k, case when i.k <> 'venueId' then '{"venueId":"mlask"}'::jsonb else '{}' end || jsonb_build_object(i.k, g.v)) from fields i where i.f = x.f;
        perform pg_temp.shot(a.who, a.sub, x.f, '(wszystkie)', (select jsonb_object_agg(i.k, g.v) || case when a.who = 'szef' then '{"venueId":"mlask"}'::jsonb else '{}' end from fields i where i.f = x.f));
      end loop;
    end loop;
  end loop;
end $$;

-- To samo głębiej: dobre żądanie i w nim po kolei każde pole, także zagnieżdżone, zamienione na śmieć.
-- Rozmowy Oli i Ewy: we dwoje i ekipa, a w ekipie po jednej wiadomości, na której da się coś zrobić.
insert into public.friends (a, b) values (:ola, :ewa);
insert into public.rooms (id, kind, code, name, theme, pair_a, pair_b) values ('d0000000-0000-4000-8000-000000000001', 'crew', 'CREWAB', 'Ekipa', 'mint', null, null),
  ('d0000000-0000-4000-8000-000000000002', 'pair', null, '', 'sky', :ola, :ewa);
insert into public.room_members (room_id, user_id, owner) select r.id, u, r.kind = 'crew' and u = :ola from public.rooms r cross join unnest(array[:ola, :ewa]::uuid[]) u where r.kind <> 'evening';
insert into storage.objects (bucket_id, name, owner_id) values ('private', 'talk/aaaaaaaaaaaaaaaa05.jpg', :ola), ('private', 'talk/aaaaaaaaaaaaaaaa06.m4a', :ola), ('private', 'talk_picture/aaaaaaaaaaaaaaaa07.jpg', :ola);
insert into public.room_messages (id, room_id, user_id, type, text, data) values
  ('d1000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', :ola, 'text', 'hej', null),
  ('d1000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000001', :ola, 'poll', 'Kiedy?', '{"topic":"own","options":[{"id":"a","text":"Dziś"},{"id":"b","text":"Jutro"}],"many":false,"closedAt":null}'),
  ('d1000000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000001', :ola, 'eta', null, jsonb_build_object('arriveAt', private.iso(now() + interval '20 minutes'), 'arrivedAt', null, 'moved', false));
-- „Jestem tu” o lokalu wymaga stuknięcia; po śmieciach znika, bo dalej liczymy punkty.
insert into public.taps (user_id, venue_id, at, visit_no, cell) values (:ola, 'trzeci', now() - interval '5 minutes', 1, '0_0');

insert into public.plans (id, user_id, name, date, request, stops) values ('d4000000-0000-4000-8000-000000000002', :ola, 'Do nazwania', current_date + 1, '{}', '[]');

create temp table base (who text, m text, p jsonb);
insert into base
  with x as (select '{"pl":"Kawa","en":"","it":""}'::jsonb as t, to_char(now() + interval '3 days', 'YYYY-MM-DD"T"HH24:MI:00"Z"') as soon,
    jsonb_build_object('ref', 'public/venue/aaaaaaaaaaaaaaaa01.jpg', 'width', 800, 'height', 600, 'color', '#aabbcc', 'focal', '{"x":0.5,"y":0.5}'::jsonb) as photo,
    jsonb_build_object('date', current_date + 1, 'from', '10:00', 'to', '20:00', 'moods', '["calm"]'::jsonb, 'pace', 'normal', 'budgetGrosze', 10000, 'start', '{"lat":50.05,"lng":19.94}'::jsonb, 'seed', 7) as wish,
    '[{"type":"venue","id":"mlask"},{"type":"venue","id":"sasiad"}]'::jsonb as stops, '{"1":[{"open":"08:00","close":"20:00"}],"2":[],"3":[],"4":[],"5":[],"6":[],"7":[]}'::jsonb as week)
  select b.who, b.m, b.p from x cross join lateral (values
    ('anon', 'plans.generate', wish), ('anon', 'plans.fit', jsonb_build_object('request', wish, 'stops', stops)), ('anon', 'plans.swaps', jsonb_build_object('request', wish, 'stops', stops, 'index', 0)),
    ('anon', 'plans.refill', jsonb_build_object('request', wish || '{"days":3,"who":"pair","people":2,"interests":["art"],"firstFrom":"15:00","lastTo":"13:00"}', 'stops', stops, 'day', 1)),
    ('anon', 'plans.options', jsonb_build_object('request', wish || '{"days":2}', 'stops', stops, 'day', 1, 'index', 2, 'q', 'muzeum', 'types', '["spot"]'::jsonb)),
    ('anon', 'venues.list', '{"q":"mlask","near":{"lat":50,"lng":20},"withinM":100000,"kinds":["cafe"],"moods":[],"openNow":false,"maxPriceLevel":3,"sort":"near","cursor":"1.mlask","limit":5}'),
    ('anon', 'venues.surprise', '{"near":{"lat":50,"lng":20},"kinds":["cafe"],"notIds":["mlask"]}'), ('anon', 'stories.seen', '{"storyIds":["b0000000-0000-4000-8000-000000000001"]}'),
    ('anon', 'events.list', jsonb_build_object('from', current_date, 'to', current_date + 5, 'q', 'x', 'free', true, 'near', '{"lat":50,"lng":20}'::jsonb, 'cursor', '1.x')),
    ('anon', 'bookings.slots', jsonb_build_object('venueId', 'mlask', 'date', current_date + 1, 'party', 2)),
    ('anon', 'reports.create', '{"target":"venue","targetId":"mlask","reason":"spam","message":"x","email":"a@b.pl"}'), ('anon', 'invites.preview', '{"kind":"room","code":"ABCDEF"}'),
    ('ola', 'plans.save', jsonb_build_object('name', 'Plan', 'request', wish, 'stops', stops)), ('ola', 'rooms.create', jsonb_build_object('name', 'Pokój', 'startsAt', soon)),
    ('ola', 'plans.rename', '{"planId":"d4000000-0000-4000-8000-000000000002","name":"x"}'),
    ('ola', 'rooms.send', '{"roomId":"c0000000-0000-4000-8000-000000000001","content":{"type":"text","text":"hej","venueId":"mlask","planId":"x"}}'),
    ('ola', 'rooms.send', '{"roomId":"c0000000-0000-4000-8000-000000000001","content":{"type":"venue","venueId":"mlask"}}'),
    ('ola', 'rooms.vote', '{"roomId":"c0000000-0000-4000-8000-000000000001","venueId":"mlask"}'), ('ola', 'rooms.messages', '{"roomId":"c0000000-0000-4000-8000-000000000001","cursor":"1.1","limit":3}'),
    ('ola', 'rooms.removeMember', '{"roomId":"c0000000-0000-4000-8000-000000000001","personId":"a1000000-0000-4000-8000-000000000001"}'),
    ('ola', 'rooms.addPhoto', jsonb_build_object('roomId', 'c0000000-0000-4000-8000-000000000001', 'photo', photo || '{"ref":"private/room/aaaaaaaaaaaaaaaa02.jpg"}')),
    ('ola', 'tap.checkIn', '{"code":"ABCDEFGH","at":{"lat":50.051,"lng":19.94,"accuracyM":10},"onceKey":"f0000000-0000-4000-8000-000000000001"}'), ('ola', 'tap.history', '{"venueId":"mlask","cursor":"1.x","limit":2}'),
    ('ola', 'coupons.claim', '{"offerId":"0f000000-0000-4000-8000-000000000001","onceKey":"f0000000-0000-4000-8000-000000000001"}'), ('ola', 'friends.ranking', '{"period":"month"}'),
    ('ola', 'bookings.create', jsonb_build_object('venueId', 'mlask', 'date', current_date + 1, 'time', '12:00', 'party', 2, 'name', 'Ola', 'phone', '+48600700800', 'note', 'x')), ('ola', 'bookings.mine', '{"when":"past","cursor":"1.x"}'),
    ('ola', 'profile.update', jsonb_build_object('name', 'Ola', 'avatar', 'public/avatar/aaaaaaaaaaaaaaaa03.jpg', 'locale', 'pl', 'interests', '["coffee"]'::jsonb, 'privacy', '{"friendsSeeVisits":true,"inFriendsRanking":true}'::jsonb)),
    ('ola', 'profile.acceptTerms', jsonb_build_object('version', private.cfg_text('terms', 'guest'), 'name', 'Ola', 'age16', true, 'offersConsent', true, 'locale', 'pl')),
    ('ola', 'push.register', '{"token":"ExponentPushToken[aaaaaaaaaaaa]","platform":"ios"}'), ('ola', 'inbox.setPrefs', '{"bookings":true,"points":true,"social":true,"offers":true}'), ('ola', 'saves.set', '{"type":"venue","id":"mlask","saved":true}'),
    ('ola', 'reviews.save', '{"venueId":"mlask","stars":5,"text":"Dobra kawa i miło."}'), ('ola', 'biz.venues.create', jsonb_build_object('name', 'Nowy', 'kind', 'cafe', 'address', 'ul. Nowa 1', 'lat', 50.06, 'lng', 19.94, 'phone', '600700800', 'week', week, 'notDuplicate', true)),
    ('ola', 'biz.venues.claim', jsonb_build_object('venueId', 'trzeci', 'termsVersion', private.cfg_text('terms', 'biz'), 'phone', '600700800', 'message', 'to moje', 'document', 'private/document/aaaaaaaaaaaaaaaa04.jpg')),
    ('szef', 'biz.venue.update', jsonb_build_object('patch', jsonb_build_object('name', 'Mlask', 'tagline', t, 'about', t, 'kind', 'cafe', 'address', 'ul. X 1', 'lat', 50, 'lng', 19.9, 'phone', '600700800', 'website', 'https://x.pl', 'instagram', 'https://instagram.com/x', 'facebook', 'https://facebook.com/x', 'googleReview', 'https://g.page/r/x', 'priceLevel', 2, 'moods', '["calm"]'::jsonb))),
    ('szef', 'biz.hours.save', jsonb_build_object('week', week, 'exceptions', jsonb_build_array(jsonb_build_object('date', current_date + 3, 'ranges', '[{"open":"10:00","close":"12:00"}]'::jsonb, 'note', t)))),
    ('szef', 'biz.photos.add', jsonb_build_object('photo', photo)), ('szef', 'biz.photos.arrange', '{"photoIds":["f1000000-0000-4000-8000-000000000001"]}'), ('szef', 'biz.menu.saveSection', jsonb_build_object('name', t)),
    ('szef', 'biz.menu.saveItem', jsonb_build_object('sectionId', 'e0000000-0000-4000-8000-000000000001', 'item', jsonb_build_object('name', t, 'note', t, 'priceGrosze', 1200, 'tags', '["vegan"]'::jsonb, 'allergens', '[]'::jsonb, 'alcohol', false, 'available', true, 'photo', null))),
    ('szef', 'biz.menu.arrange', '{"sections":[{"id":"e0000000-0000-4000-8000-000000000001","itemIds":["e0000000-0000-4000-8000-000000000002"]}]}'),
    ('szef', 'biz.menu.import', jsonb_build_object('draft', jsonb_build_object('sections', jsonb_build_array(jsonb_build_object('name', t, 'items', jsonb_build_array(jsonb_build_object('name', t, 'note', t, 'priceGrosze', 1200, 'alcohol', false))))))),
    ('szef', 'biz.results.get', jsonb_build_object('from', private.work_day(now(), 'Europe/Warsaw') - 5, 'to', private.work_day(now(), 'Europe/Warsaw'))), ('szef', 'biz.redeem.preview', '{"code":"ABC234"}'), ('szef', 'biz.bookings.days', jsonb_build_object('from', current_date, 'to', current_date + 5)),
    ('szef', 'biz.bookings.create', jsonb_build_object('date', current_date + 1, 'time', '12:00', 'party', 2, 'name', 'Ktoś', 'phone', '600700800', 'staffNote', 'x', 'overbook', true)),
    ('szef', 'biz.bookings.setStatus', '{"bookingId":"b0000000-0000-4000-8000-000000000001","status":"cancelled","reason":"x"}'), ('szef', 'biz.bookings.setNote', '{"bookingId":"b0000000-0000-4000-8000-000000000001","staffNote":"x"}'),
    ('szef', 'biz.bookings.saveSettings', jsonb_build_object('settings', jsonb_build_object('enabled', true, 'slotMin', 30, 'seats', 20, 'stayMin', 90, 'maxParty', 8, 'leadMin', 60, 'autoConfirmUpTo', 4, 'hours', week))),
    ('szef', 'biz.offers.save', jsonb_build_object('publish', true, 'offer', jsonb_build_object('title', t, 'terms', t, 'reward', '{"type":"price","priceGrosze":500,"regularGrosze":1000,"lowest30Grosze":900}'::jsonb, 'cost', 100, 'stock', 5, 'perGuest', 1, 'validFrom', null, 'validTo', soon, 'window', '{"days":[1,2],"from":"10:00","to":"12:00"}'::jsonb))),
    ('szef', 'biz.stories.publish', jsonb_build_object('story', jsonb_build_object('photo', null, 'text', t, 'action', '{"to":"offer","id":"0f000000-0000-4000-8000-000000000001"}'::jsonb, 'hours', 24))),
    ('szef', 'biz.events.save', jsonb_build_object('event', jsonb_build_object('title', t, 'about', t, 'kind', 'music', 'startsAt', soon, 'endsAt', null, 'priceGrosze', 0, 'ticketUrl', 'https://x.pl', 'cover', null))),
    ('szef', 'biz.team.invite', '{"role":"staff"}'), ('szef', 'biz.notify.set', '{"bookings":true,"reviews":true,"weekly":true}'),
    ('szef', 'biz.stands.order', '{"quantity":1,"design":{"color":"black","caption":"x"},"delivery":"courier","address":{"name":"A","street":"ul. X 1","postCode":"30-001","city":"Kraków","phone":"600700800"}}'),
    ('szef', 'biz.plan.request', '{"plan":"pro","period":"month","invoice":{"company":"A","nip":"5260250274","address":"ul. X 1","email":"a@b.pl"}}'),
    ('adm', 'admin.venues.create', jsonb_build_object('name', 'Nowy', 'kind', 'cafe', 'address', 'ul. Nowa 1', 'lat', 50.06, 'lng', 19.94, 'notDuplicate', true)), ('adm', 'admin.venues.suspend', '{"venueId":"mlask","reason":"wrong_data","text":"x"}'),
    ('adm', 'admin.venues.setPlan', jsonb_build_object('venueId', 'mlask', 'plan', 'pro', 'until', soon, 'monthGrosze', 9900, 'note', 'x')), ('adm', 'admin.people.adjustPoints', '{"personId":"a1000000-0000-4000-8000-000000000001","points":10,"reason":"x"}'),
    ('adm', 'admin.people.block', '{"personId":"a1000000-0000-4000-8000-000000000001","reason":"wrong_data","text":"x"}'), ('adm', 'admin.people.list', '{"q":"ola","only":"owners","cursor":"1.x"}'), ('adm', 'admin.venues.list', '{"q":"m","status":"verified","plan":"base","quiet":true,"cursor":"1.x"}'),
    ('adm', 'admin.broadcast.send', jsonb_build_object('title', t, 'body', t, 'link', '{"to":"venue","venueId":"mlask"}'::jsonb, 'audience', '{"locales":["pl"],"interests":["coffee"],"visitedVenueId":"mlask","quietDays":3}'::jsonb, 'sendAt', soon)), ('adm', 'admin.business.setGoal', '{"mrrGrosze":100,"payingVenues":2}'),
    ('adm', 'admin.events.save', jsonb_build_object('event', jsonb_build_object('title', t, 'about', t, 'kind', 'music', 'startsAt', soon, 'endsAt', null, 'priceGrosze', 0, 'ticketUrl', null, 'cover', null, 'venueId', 'mlask', 'place', '{"name":"x","address":"y","lat":50,"lng":19.9}'::jsonb))),
    ('adm', 'admin.flags.set', '{"key":"rooms","on":true}'), ('adm', 'admin.spots.save', jsonb_build_object('spot', jsonb_build_object('name', t, 'note', t, 'kind', 'park', 'lat', 50, 'lng', 19.9, 'moods', '["calm"]'::jsonb, 'stayMin', 60, 'priceGrosze', 0, 'week', week, 'cover', null, 'active', true, 'interests', '[]'::jsonb))),
    ('ola', 'talks.list', '{"cursor":"1.d0000000-0000-4000-8000-000000000001","limit":3}'),
    ('ola', 'talks.messages', '{"talkId":"d0000000-0000-4000-8000-000000000001","cursor":"1.2","limit":3}'),
    ('ola', 'talks.sync', '{"talkId":"d0000000-0000-4000-8000-000000000001","since":"1.1.1","readTo":2,"doing":"typing"}'),
    ('anon', 'talks.preview', '{"code":"CREWAB"}'),
    ('ola', 'talks.setNight', '{"on":true,"from":"22:00","to":"08:00"}'),
    ('ola', 'talks.openPair', '{"personId":"a1000000-0000-4000-8000-000000000009"}'),
    ('ola', 'talks.create', jsonb_build_object('name', 'Nowa', 'personIds', '["a1000000-0000-4000-8000-000000000009"]'::jsonb, 'sign', 'cup', 'theme', 'mint', 'picture', photo || '{"ref":"private/talk_picture/aaaaaaaaaaaaaaaa07.jpg"}', 'onceKey', 'f0000000-0000-4000-8000-000000000002')),
    ('ola', 'talks.join', '{"code":"CREWAB"}'),
    ('ola', 'talks.update', jsonb_build_object('talkId', 'd0000000-0000-4000-8000-000000000001', 'name', 'Inna', 'sign', 'cup', 'theme', 'mint', 'picture', photo || '{"ref":"private/talk_picture/aaaaaaaaaaaaaaaa07.jpg"}')),
    ('ola', 'talks.setPrefs', '{"talkId":"d0000000-0000-4000-8000-000000000001","mute":"hour","pinned":true,"receipts":false,"mentionsRing":true}'),
    ('ola', 'talks.addPeople', '{"talkId":"d0000000-0000-4000-8000-000000000001","personIds":["a1000000-0000-4000-8000-000000000009"]}'),
    ('ola', 'talks.removePerson', '{"talkId":"d0000000-0000-4000-8000-000000000001","personId":"a1000000-0000-4000-8000-000000000009"}'),
    ('ola', 'talks.renewCode', '{"talkId":"d0000000-0000-4000-8000-000000000001","onceKey":"f0000000-0000-4000-8000-000000000003"}'),
    ('ola', 'talks.send', '{"talkId":"d0000000-0000-4000-8000-000000000001","content":{"type":"text","text":"hej"},"replyTo":"d1000000-0000-4000-8000-000000000001","effect":"loud","mentions":[{"personId":"a1000000-0000-4000-8000-000000000009","at":0,"length":3}],"onceKey":"f0000000-0000-4000-8000-000000000004"}'),
    ('ola', 'talks.send', jsonb_build_object('talkId', 'd0000000-0000-4000-8000-000000000002', 'content', jsonb_build_object('type', 'photo', 'text', 'podpis', 'photo', photo || '{"ref":"private/talk/aaaaaaaaaaaaaaaa05.jpg"}'))),
    ('ola', 'talks.send', jsonb_build_object('talkId', 'd0000000-0000-4000-8000-000000000002', 'content', jsonb_build_object('type', 'voice', 'voice', jsonb_build_object('ref', 'private/talk/aaaaaaaaaaaaaaaa06.m4a', 'seconds', 12, 'wave', (select jsonb_agg(i) from generate_series(1, private.cfg_int('talk', 'waveBars')) i))))),
    ('ola', 'talks.send', '{"talkId":"d0000000-0000-4000-8000-000000000001","content":{"type":"poll","topic":"own","question":"Co?","options":[{"text":"Dziś"},{"text":"Jutro"}],"many":true}}'),
    ('ola', 'talks.send', jsonb_build_object('talkId', 'd0000000-0000-4000-8000-000000000001', 'content', jsonb_build_object('type', 'eta', 'arriveAt', to_char(now() + interval '30 minutes', 'YYYY-MM-DD"T"HH24:MI:00"Z"')))),
    ('ola', 'talks.send', '{"talkId":"d0000000-0000-4000-8000-000000000001","content":{"type":"here","point":{"lat":50.05,"lng":19.94}}}'),
    ('ola', 'talks.send', '{"talkId":"d0000000-0000-4000-8000-000000000001","content":{"type":"here","venueId":"trzeci"}}'),
    ('ola', 'talks.send', '{"talkId":"d0000000-0000-4000-8000-000000000001","content":{"type":"sticker","key":"coffee"}}'),
    ('ola', 'talks.send', '{"talkId":"d0000000-0000-4000-8000-000000000001","content":{"type":"draw","venueIds":["mlask","sasiad"]}}'),
    ('ola', 'talks.send', '{"talkId":"d0000000-0000-4000-8000-000000000001","content":{"type":"draw","personIds":["a1000000-0000-4000-8000-000000000001","a1000000-0000-4000-8000-000000000009"]}}'),
    ('ola', 'talks.send', '{"talkId":"d0000000-0000-4000-8000-000000000001","content":{"type":"poll","topic":"where","options":[{"venueId":"mlask"},{"venueId":"sasiad"}],"many":false}}'),
    ('ola', 'talks.send', '{"talkId":"d0000000-0000-4000-8000-000000000001","content":{"type":"poll","topic":"when","options":[{"at":"2030-01-01T18:00:00Z"},{"at":"2030-01-01T19:00:00Z"}],"many":false}}'),
    ('ola', 'talks.edit', '{"talkId":"d0000000-0000-4000-8000-000000000001","messageId":"d1000000-0000-4000-8000-000000000001","text":"inaczej","mentions":[]}'),
    ('ola', 'talks.react', '{"talkId":"d0000000-0000-4000-8000-000000000001","messageId":"d1000000-0000-4000-8000-000000000001","key":"heart"}'),
    ('ola', 'talks.pin', '{"talkId":"d0000000-0000-4000-8000-000000000001","messageId":"d1000000-0000-4000-8000-000000000001"}'),
    ('ola', 'talks.votePoll', '{"talkId":"d0000000-0000-4000-8000-000000000001","messageId":"d1000000-0000-4000-8000-000000000002","optionIds":["a"]}'),
    ('ola', 'talks.setEta', jsonb_build_object('talkId', 'd0000000-0000-4000-8000-000000000001', 'messageId', 'd1000000-0000-4000-8000-000000000003', 'arriveAt', to_char(now() + interval '40 minutes', 'YYYY-MM-DD"T"HH24:MI:00"Z"'))),
    ('adm', 'admin.audit.list', '{"q":"x","cursor":"1.1"}')) b(who, m, p);
update base set p = '{"venueId":"mlask"}' || p where who = 'szef';

do $$
declare
  b record;
  sub text;
  f text;
begin
  for b in select * from base loop
    sub := case b.who when 'anon' then '' when 'ola' then 'a1000000-0000-4000-8000-000000000001' when 'szef' then 'a1000000-0000-4000-8000-000000000003' else 'a1000000-0000-4000-8000-000000000006' end;
    f := 'api_' || lower(regexp_replace(replace(b.m, '.', '_'), '([A-Z])', '_\1', 'g'));
    perform pg_temp.shot(b.who, sub, f, '(dobre)', b.p);
    perform pg_temp.shot(b.who, sub, f, array_to_string(w.at, '.'), jsonb_set(b.p, w.at, g.v)) from (
      with recursive walk(at, v) as (
        select array[]::text[], b.p
        union all
        select w.at || c.k, c.v from walk w cross join lateral (
          select e.key as k, e.value as v from jsonb_each(case when jsonb_typeof(w.v) = 'object' then w.v else '{}' end) e
          union all select (i - 1)::text, x from jsonb_array_elements(case when jsonb_typeof(w.v) = 'array' then w.v else '[]' end) with ordinality y(x, i)) c)
      select at from walk where cardinality(at) > 0) w cross join (select v from garbage where n in (1, 2, 5, 6, 8, 11, 12, 14, 16, 17, 19, 31, 32, 34)) g;
  end loop;
end $$;
select pg_temp.yes(format('śmieć wywołał błąd bazy, wyciek albo zatkał serwer: %s', (select string_agg(concat_ws(' ', who, f, k, v, state, says, ms || ' ms'), E'\n' order by ms desc) from (select * from fuzz order by ms desc limit 20) z)),
  not exists (select 1 from fuzz));
delete from public.taps where user_id = :ola;

/* ═════════════════════════════════════════════════════════ cudze drzwi ═══ */

/** Każda metoda jednej części panelu, zawołana przez kogoś, kto nie ma prawa. */
create function pg_temp.shut(what text, who uuid, pattern text, venue text, code text, hint text) returns void language plpgsql as $$
declare
  f text;
  r jsonb;
begin
  for f in select p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like pattern
     and p.proname not in ('api_biz_venues_mine', 'api_biz_venues_search', 'api_biz_venues_create', 'api_biz_venues_claim', 'api_biz_team_join') loop
    r := pg_temp.call(who, substr(f, 5), jsonb_build_object('venueId', venue));
    if r ->> 'error' is distinct from code or position(hint in r::text) = 0 then raise 'DZIURA: %: % daje %', what, f, left(r::text, 300) using errcode = 'XX000'; end if;
  end loop;
end $$;
select pg_temp.shut('anonim a panel', null, x, 'mlask', '42501', '') from unnest(array['api\_biz\_%', 'api\_admin\_%']) x;
select pg_temp.shut('gość a panel admina', :ola, 'api\_admin\_%', 'mlask', 'not_allowed', 'role');
select pg_temp.shut('właściciel a panel admina', :szef, 'api\_admin\_%', 'mlask', 'not_allowed', 'role');
select pg_temp.shut('gość a cudzy lokal', :ola, 'api\_biz\_%', 'mlask', 'not_allowed', 'role');
select pg_temp.shut('właściciel sąsiada a cudzy lokal', :obcy, 'api\_biz\_%', 'mlask', 'not_allowed', 'role');
select pg_temp.shut('lokal, którego nie ma, odpowiada tak samo', :obcy, 'api\_biz\_%', 'nie-ma', 'not_allowed', 'role');
select pg_temp.shut('token konta, którego nie ma', '99999999-0000-4000-8000-000000000001', x, 'mlask', 'not_signed_in', '') from unnest(array['api\_biz\_%', 'api\_admin\_%']) x;

-- Ktoś, kogo dziś usunięto z zespołu, i ktoś zablokowany: ten sam token co rano.
insert into public.venue_members (venue_id, user_id, role) values ('mlask', :byly, 'owner'), ('mlask', :zly, 'owner');
insert into public.app_admins (user_id) values (:zly);
select pg_temp.yes('przed usunięciem widzi', not pg_temp.call(:byly, 'biz.today.get', '{"venueId":"mlask"}') ? 'error');
select pg_temp.call(:byly, 'biz.team.invite', '{"venueId":"mlask","role":"owner"}') ->> 'code' as kod \gset
select pg_temp.yes('obsługa nie widzi kodu właściciela', pg_temp.call(:obsluga, 'biz.team.list', '{"venueId":"mlask"}') -> 'invites' = '[]');
select pg_temp.call(:szef, 'biz.team.remove', jsonb_build_object('venueId', 'mlask', 'memberId', (select id from public.venue_members where user_id = :byly)));
select pg_temp.shut('usunięty z zespołu', :byly, 'api\_biz\_%', 'mlask', 'not_allowed', 'role');
select pg_temp.no('usunięty właściciel nie wraca swoim kodem', :byly, 'biz.team.join', jsonb_build_object('code', :'kod'), 'not_found');
update public.profiles set blocked_at = now(), blocked_reason = 'spam' where id = :zly;
select pg_temp.shut('zablokowany właściciel', :zly, 'api\_biz\_%', 'mlask', 'not_allowed', 'blocked');
select pg_temp.shut('zablokowany admin', :zly, 'api\_admin\_%', 'mlask', 'not_allowed', 'blocked');
do $$
declare f text; r jsonb;
begin
  for f in select p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'api\_%' and p.proname !~ '^api_(biz|admin)_' and not has_function_privilege('anon', p.oid, 'execute')
     and p.proname not in ('api_account_delete', 'api_account_devices', 'api_account_export', 'api_account_keep', 'api_account_sign_out_device', 'api_account_sign_out_others', 'api_inbox_list', 'api_inbox_mark_read', 'api_profile_accept_terms', 'api_profile_set_offers_consent', 'api_push_unregister',
       -- Otwarte zawsze (`always` w kontrakcie): nick wybiera się przed zgodami, a odpowiedź mówi tylko „wolny” albo „zajęty”.
       'api_profile_check_handle') loop
    r := pg_temp.call('a1000000-0000-4000-8000-000000000007', substr(f, 5), '{}');
    if r ->> 'error' is distinct from 'not_allowed' or r #>> '{details,reason}' <> 'blocked' then raise 'DZIURA: zablokowany woła %: %', f, r using errcode = 'XX000'; end if;
  end loop;
end $$;
delete from public.app_admins where user_id = :zly;
delete from public.venue_members where user_id = :zly;

-- Obsługa robi tylko to, co obsługa.
do $$
declare m text; r jsonb;
begin
  foreach m in array array['biz.venue.update', 'biz.venues.remove', 'biz.venues.submit', 'biz.team.invite', 'biz.team.cancelInvite', 'biz.team.setRole', 'biz.plan.startTrial', 'biz.plan.request',
      'biz.plan.cancelRequest', 'biz.stands.order', 'biz.stands.cancelOrder', 'biz.stands.replaceCode', 'biz.offers.save', 'biz.offers.remove', 'biz.bookings.saveSettings', 'biz.menu.import'] loop
    r := pg_temp.call('a1000000-0000-4000-8000-000000000004', m, '{"venueId":"mlask"}');
    if r ->> 'error' is distinct from 'not_allowed' then raise 'DZIURA: obsługa woła %: %', m, r using errcode = 'XX000'; end if;
  end loop;
end $$;
select pg_temp.no('obsługa nie usuwa właściciela', :obsluga, 'biz.team.remove', jsonb_build_object('venueId', 'mlask', 'memberId', (select id from public.venue_members where user_id = :szef)), 'not_allowed', 'role');
select pg_temp.no('ostatni właściciel nie odchodzi', :szef, 'biz.team.remove', jsonb_build_object('venueId', 'mlask', 'memberId', (select id from public.venue_members where user_id = :szef)), 'conflict');

/* ─── swój lokal, cudze identyfikatory ─── */

insert into public.reviews (id, venue_id, user_id, stars, text, visited_on) values ('d1000000-0000-4000-8000-000000000001', 'mlask', :ola, 5, 'Bardzo dobra kawa', current_date);
insert into public.events (id, venue_id, title, kind, starts_at, title_pl, title_en, title_it) values ('d2000000-0000-4000-8000-000000000001', 'mlask', '{"pl":"Koncert","en":"","it":""}', 'music', now() + interval '3 days', 'Koncert', '', '');
insert into public.stories (id, venue_id, text, expires_at) values ('d3000000-0000-4000-8000-000000000001', 'mlask', '{"pl":"Cześć","en":"","it":""}', now() + interval '1 day');
create function pg_temp.world() returns text language sql as $$
  select md5(concat((select string_agg(x::text, '' order by x.id) from public.venues x where id = 'mlask'), (select string_agg(x::text, '' order by x.id) from public.venue_members x where venue_id = 'mlask'),
    (select string_agg(x::text, '' order by x.id) from public.offers x where venue_id = 'mlask'), (select string_agg(x::text, '' order by x.id) from public.bookings x where venue_id = 'mlask'),
    (select string_agg(x::text, '' order by x.id) from public.menu_items x where venue_id = 'mlask'), (select string_agg(x::text, '' order by x.id) from public.menu_sections x where venue_id = 'mlask'),
    (select string_agg(x::text, '' order by x.id) from public.venue_photos x where venue_id = 'mlask'), (select string_agg(x::text, '' order by x.id) from public.reviews x where venue_id = 'mlask'),
    (select string_agg(x::text, '' order by x.id) from public.events x where venue_id = 'mlask'), (select string_agg(x::text, '' order by x.id) from public.stories x where venue_id = 'mlask'),
    (select string_agg(x::text, '' order by x.id) from public.stands x where venue_id = 'mlask'), (select string_agg(x::text, '' order by x.id) from public.claims x where venue_id = 'mlask'),
    (select string_agg(x::text, '' order by x.id) from public.plan_periods x where venue_id = 'mlask'), (select string_agg(x::text, '' order by x.venue_id) from public.booking_settings x where venue_id = 'mlask')));
$$;
select pg_temp.world() as przed \gset
insert into public.plan_periods (venue_id, plan, by, ends_at) values ('sasiad', 'vip', 'paid', now() + interval '1 year');
insert into public.booking_settings (venue_id, enabled) values ('sasiad', true) on conflict (venue_id) do update set enabled = true;
create temp table swap as select m, args from (values
  ('biz.offers.save', '{"offerId":"0f000000-0000-4000-8000-000000000001","publish":true,"offer":{"title":{"pl":"Moja","en":"","it":""},"terms":{"pl":"","en":"","it":""},"reward":{"type":"gift"},"cost":1,"stock":null,"perGuest":null,"validFrom":null,"validTo":null,"window":null}}'::jsonb),
  ('biz.offers.setPaused', '{"offerId":"0f000000-0000-4000-8000-000000000001","paused":true}'), ('biz.offers.remove', '{"offerId":"0f000000-0000-4000-8000-000000000001"}'),
  ('biz.bookings.setStatus', '{"bookingId":"b0000000-0000-4000-8000-000000000001","status":"cancelled","reason":"x"}'), ('biz.bookings.setNote', '{"bookingId":"b0000000-0000-4000-8000-000000000001","staffNote":"x"}'),
  ('biz.menu.saveSection', '{"sectionId":"e0000000-0000-4000-8000-000000000001","name":{"pl":"Moje","en":"","it":""}}'), ('biz.menu.removeSection', '{"sectionId":"e0000000-0000-4000-8000-000000000001"}'),
  ('biz.menu.saveItem', '{"sectionId":"e0000000-0000-4000-8000-000000000001","item":{"name":{"pl":"Moje","en":"","it":""},"note":{"pl":"","en":"","it":""},"priceGrosze":1,"tags":[],"allergens":[],"alcohol":false,"available":true}}'),
  ('biz.menu.setAvailable', '{"itemId":"e0000000-0000-4000-8000-000000000002","available":false}'), ('biz.menu.removeItem', '{"itemId":"e0000000-0000-4000-8000-000000000002"}'),
  ('biz.menu.arrange', '{"sections":[{"id":"e0000000-0000-4000-8000-000000000001","itemIds":["e0000000-0000-4000-8000-000000000002"]}]}'), ('biz.photos.arrange', '{"photoIds":["f1000000-0000-4000-8000-000000000001"]}'),
  ('biz.stories.remove', '{"storyId":"d3000000-0000-4000-8000-000000000001"}'), ('biz.events.cancel', '{"eventId":"d2000000-0000-4000-8000-000000000001"}'),
  ('biz.events.save', '{"eventId":"d2000000-0000-4000-8000-000000000001","event":{"title":{"pl":"Moje","en":"","it":""},"about":{"pl":"","en":"","it":""},"kind":"music","startsAt":"2030-01-01T18:00:00Z","endsAt":null,"priceGrosze":0,"ticketUrl":null}}'),
  ('biz.reviews.reply', '{"reviewId":"d1000000-0000-4000-8000-000000000001","text":"cudza odpowiedź"}')) v(m, args)
 union all select 'biz.team.setRole', jsonb_build_object('memberId', id, 'role', 'staff') from public.venue_members where user_id = :szef
 union all select 'biz.team.remove', jsonb_build_object('memberId', id) from public.venue_members where user_id = :obsluga
 union all select 'biz.stands.replaceCode', jsonb_build_object('standId', id) from public.stands where venue_id = 'mlask';
select pg_temp.call(:obcy, m, args || '{"venueId":"sasiad"}') from swap;
select pg_temp.yes('cudze identyfikatory z własnym lokalem nic nie ruszają', pg_temp.world() = :'przed');
-- i dwie nazwy lokalu naraz: liczy się ostatnia, ta sama dla strażnika i dla pracy
select pg_temp.no('podwójny klucz', :obcy, 'biz.offers.setPaused', '{"venueId":"sasiad","venueId":"mlask","offerId":"0f000000-0000-4000-8000-000000000001","paused":true}', 'not_allowed', 'role');
select pg_temp.no('cudza oferta w swojej relacji', :obcy, 'biz.stories.publish', '{"venueId":"sasiad","story":{"photo":null,"text":{"pl":"Hej","en":"","it":""},"action":{"to":"offer","id":"0f000000-0000-4000-8000-000000000001"},"hours":24}}', 'not_found');
select pg_temp.no('cudzy plik w swojej galerii', :obcy, 'biz.photos.add', '{"venueId":"sasiad","photo":{"ref":"public/venue/aaaaaaaaaaaaaaaa01.jpg","width":800,"height":600,"color":"#aabbcc","focal":{"x":0.5,"y":0.5}}}', 'invalid', 'photo.ref');

/* ─── cudze rzeczy gościa ─── */

insert into public.plans (id, user_id, name, date, request, stops) values ('d4000000-0000-4000-8000-000000000001', :ola, 'Tajny', current_date + 1, '{}', '[]');
select pg_temp.no('cudza rezerwacja', :jan, 'bookings.get', '{"bookingId":"b0000000-0000-4000-8000-000000000001"}', 'not_found');
select pg_temp.no('cudza rezerwacja: odwołanie', :jan, 'bookings.cancel', '{"bookingId":"b0000000-0000-4000-8000-000000000001"}', 'not_found');
select pg_temp.no('cudzy plan', :jan, 'plans.get', '{"planId":"d4000000-0000-4000-8000-000000000001"}', 'not_found');
select pg_temp.no('cudzy plan bez konta', null, 'plans.get', '{"planId":"d4000000-0000-4000-8000-000000000001"}', 'not_found');
select pg_temp.no('plan bez kodu', null, 'plans.get', '{"shareCode":null}', 'not_found');
select pg_temp.no('cudzy plan: udostępnienie', :jan, 'plans.share', '{"planId":"d4000000-0000-4000-8000-000000000001","on":true}', 'not_found');
select pg_temp.no('cudzy pokój', :jan, m, '{"roomId":"c0000000-0000-4000-8000-000000000001","content":{"type":"text","text":"x"},"venueId":"mlask"}', 'not_found') from unnest(array['rooms.get', 'rooms.messages', 'rooms.photos', 'rooms.send', 'rooms.vote']) m;
select pg_temp.call(:jan, 'reviews.remove', '{"reviewId":"d1000000-0000-4000-8000-000000000001"}'), pg_temp.call(:jan, 'plans.remove', '{"planId":"d4000000-0000-4000-8000-000000000001"}');
select pg_temp.yes('cudza opinia i cudzy plan stoją', exists (select 1 from public.reviews where id = 'd1000000-0000-4000-8000-000000000001') and exists (select 1 from public.plans where id = 'd4000000-0000-4000-8000-000000000001'));
-- każda metoda, która wymienia rozmowę: obca osoba dostaje to samo co przy numerze z powietrza
do $$
declare
  f text;
  r jsonb;
  want text;
  p jsonb := '{"talkId":"d0000000-0000-4000-8000-000000000001","messageId":"d1000000-0000-4000-8000-000000000001","content":{"type":"text","text":"x"},"personId":"a1000000-0000-4000-8000-000000000009",
    "personIds":["a1000000-0000-4000-8000-000000000009"],"text":"x","key":"heart","optionIds":["a"],"arriveAt":null,"name":"x"}';
begin
  for f in select x.proname from pg_proc x where x.pronamespace = 'public'::regnamespace and x.proname like 'api\_talks\_%' and x.prosrc ~ 'my_talk|''talkId''' loop
    r := pg_temp.call('a1000000-0000-4000-8000-000000000002', substr(f, 5), p);
    -- te dwie mówią „ok” zawsze i nikomu niczego nie zdradzają
    want := case when f not in ('api_talks_leave', 'api_talks_remove_message') then 'not_found' end;
    if r ->> 'error' is distinct from want or r is distinct from pg_temp.call('a1000000-0000-4000-8000-000000000002', substr(f, 5), p || '{"talkId":"d0000000-0000-4000-8000-0000000000ff"}') then
      raise 'DZIURA: cudza rozmowa: % daje %', f, left(r::text, 300) using errcode = 'XX000';
    end if;
  end loop;
  if (select count(*) from public.room_members where room_id = 'd0000000-0000-4000-8000-000000000001') <> 2
     or (select text from public.room_messages where id = 'd1000000-0000-4000-8000-000000000001') is distinct from 'hej' then raise 'DZIURA: obcy coś zmienił' using errcode = 'XX000'; end if;
end $$;
select pg_temp.no('obcej osoby nie da się zablokować po numerze', :jan, 'friends.block', '{"personId":"a1000000-0000-4000-8000-000000000001"}', 'not_found');
select to_jsonb(p) - '{name,interests,locale}'::text[] as profil from public.profiles p where id = :jan \gset
select pg_temp.call(:jan, 'profile.update', '{"name":"Jan","is_business":true,"isAdmin":true,"points":9999,"blocked_at":null,"id":"a1000000-0000-4000-8000-000000000001","userId":"a1000000-0000-4000-8000-000000000001","email":"adm@tapi.test","terms_version":"x"}');
select pg_temp.yes('dopisane pola nic nie zmieniają', (select to_jsonb(p) - '{name,interests,locale}'::text[] from public.profiles p where id = :jan) = :'profil'::jsonb and (select name from public.profiles where id = :ola) = 'Ola');
select pg_temp.yes('jeden admin, ten sam', (select array_agg(user_id) from public.app_admins) = array[:adm::uuid]);

/* ═══════════════════════════════════════════════════════ punkty i kupony ═══ */

insert into public.offers (id, venue_id, title, reward, cost, published_at) values ('0f000000-0000-4000-8000-000000000003', 'mlask', '{"pl":"Ciastko za wizytę","en":"","it":""}', '{"type":"gift"}', 0, now());
select pg_temp.no('darmowy kupon bez wizyty', :ola, 'coupons.claim', '{"offerId":"0f000000-0000-4000-8000-000000000003"}', 'not_allowed', 'needs_tap');
select pg_temp.call(:ola, 'tap.checkIn', '{"code":"ABCDEFGH","onceKey":"f0000000-0000-4000-8000-000000000001"}') as raz \gset
select private.earned(:ola) as bylo \gset
select pg_temp.yes('stuknięcie dało punkty', :bylo > 150);
select pg_temp.yes('ten sam klucz z innym kodem oddaje pierwszy wynik', pg_temp.call(:ola, 'tap.checkIn', '{"code":"BCDEFGHJ","onceKey":"f0000000-0000-4000-8000-000000000001"}') = :'raz'::jsonb);
select pg_temp.call(:ola, 'tap.checkIn', jsonb_build_object('code', 'ABCDEFGH', 'onceKey', gen_random_uuid())) from generate_series(1, 20);
select pg_temp.yes('dwadzieścia stuknięć z domu: ani punktu więcej', private.earned(:ola) = :bylo and (select count(*) from public.taps where user_id = :ola) = 1);
update public.taps set at = now() - interval '30 minutes' where user_id = :ola;
select pg_temp.no('po pół godzinie za wcześnie', :ola, 'tap.checkIn', '{"code":"ABCDEFGH"}', 'too_soon');
select pg_temp.no('z drugiego końca Polski', :ola, 'tap.checkIn', '{"code":"BCDEFGHJ","at":{"lat":54.35,"lng":18.65,"accuracyM":1e30}}', 'not_allowed', 'too_far');
select pg_temp.no('ujemna dokładność', :ola, 'tap.checkIn', '{"code":"BCDEFGHJ","at":{"lat":54.35,"lng":18.65,"accuracyM":-1e9}}', 'invalid');
select pg_temp.call(:szef, 'tap.checkIn', '{"code":"ABCDEFGH"}');
select pg_temp.yes('właściciel nie nabija punktów u siebie', private.earned(:szef) = 0);

select pg_temp.call(:ola, 'coupons.claim', '{"offerId":"0f000000-0000-4000-8000-000000000001","onceKey":"f0000000-0000-4000-8000-000000000002","cost":0}') as kupon \gset
select :'kupon'::jsonb ->> 'id' as kid, :'kupon'::jsonb ->> 'code' as kkod \gset
select pg_temp.yes('cena z oferty, nie z telefonu', private.balance(:ola) = :bylo - 100);
select pg_temp.no('cudzy kupon', :jan, m, jsonb_build_object('claimId', :'kid'), 'not_found') from unnest(array['coupons.status', 'coupons.cancel']) m;
select pg_temp.no('gość sam sobie nie potwierdzi', :ola, 'biz.redeem.confirm', jsonb_build_object('venueId', 'mlask', 'claimId', :'kid'), 'not_allowed', 'role');
select pg_temp.yes('sąsiad nie potwierdzi', pg_temp.call(:obcy, 'biz.redeem.confirm', jsonb_build_object('venueId', 'sasiad', 'claimId', :'kid')) ->> 'ok' = 'false');
select pg_temp.no('admin nie potwierdza', :adm, 'biz.redeem.confirm', jsonb_build_object('venueId', 'mlask', 'claimId', :'kid'), 'not_allowed', 'role');
select pg_temp.yes('obsługa potwierdza', pg_temp.call(:obsluga, 'biz.redeem.confirm', jsonb_build_object('venueId', 'mlask', 'claimId', :'kid')) ->> 'ok' = 'true');
select pg_temp.yes('drugi raz ktoś inny: nie', pg_temp.call(:szef, 'biz.redeem.confirm', jsonb_build_object('venueId', 'mlask', 'claimId', :'kid')) ->> 'ok' = 'false');
select pg_temp.no('wykorzystanego nie odda', :ola, 'coupons.cancel', jsonb_build_object('claimId', :'kid'), 'already_used');
select pg_temp.yes('stan się zgadza', private.balance(:ola) = :bylo - 100);

/* ─── zgadywanie ─── */
select pg_temp.call(:obcy, 'biz.redeem.preview', '{"venueId":"sasiad","code":"222222"}') from generate_series(1, private.cfg_int('coupon', 'wrongCodes'));
select pg_temp.no('kody kuponów: limit pomyłek', :obcy, 'biz.redeem.preview', '{"venueId":"sasiad","code":"222223"}', 'limit', 'code_attempts');
select pg_temp.call(:jan, case i % 4 when 0 then 'rooms.join' when 1 then 'friends.accept' when 2 then 'biz.team.join' else 'tap.checkIn' end, jsonb_build_object('code', '2222222' || (i % 8 + 2))) from generate_series(1, private.cfg_int('limits', 'wrongCodesPerHour')) i;
select pg_temp.no('zgadywanie w czterech miejscach liczy się razem, a dobry kod też już nie wchodzi', :jan, m, '{"code":"ABCDEFGH"}', 'limit', 'code_attempts') from unnest(array['rooms.join', 'friends.accept', 'biz.team.join', 'tap.checkIn']) m;

/* ═════════════════════════════════════════════════════════ zdjęcia i adresy ═══ */

insert into public.room_photos (room_id, user_id, photo) values ('c0000000-0000-4000-8000-000000000001', :ola, '{"id":"f1000000-0000-4000-8000-000000000009","ref":"private/room/aaaaaaaaaaaaaaaa02.jpg","width":800,"height":600,"color":"#aabbcc","focal":{"x":0.5,"y":0.5}}');
select pg_temp.yes('przed odsłonięciem adresu zdjęcia nie ma nigdzie, także u autora', position('aaaaaaaaaaaaaaaa02' in concat(pg_temp.call(:ola, 'rooms.photos', '{"roomId":"c0000000-0000-4000-8000-000000000001"}'),
  pg_temp.call(:ola, 'rooms.get', '{"roomId":"c0000000-0000-4000-8000-000000000001"}'), pg_temp.call(:ola, 'rooms.messages', '{"roomId":"c0000000-0000-4000-8000-000000000001"}'))) = 0
  and not private.can_open_room_file('room/aaaaaaaaaaaaaaaa02.jpg', :ola));
update public.rooms set reveal_at = now() - interval '1 second' where id = 'c0000000-0000-4000-8000-000000000001';
insert into public.room_members (room_id, user_id) values ('c0000000-0000-4000-8000-000000000001', :obcy);
select pg_temp.yes('po odsłonięciu: ten, kto jest w pokoju', private.can_open_room_file('room/aaaaaaaaaaaaaaaa02.jpg', :obcy) and not private.can_open_room_file('room/aaaaaaaaaaaaaaaa02.jpg', :jan));
select pg_temp.call(:obcy, 'rooms.leave', '{"roomId":"c0000000-0000-4000-8000-000000000001"}');
select pg_temp.yes('kto wyszedł, nowego adresu już nie dostanie', not private.can_open_room_file('room/aaaaaaaaaaaaaaaa02.jpg', :obcy));
select pg_temp.no('ułamek na piętnaście tysięcy cyfr nie wchodzi do zdjęcia', :szef, 'biz.photos.add', jsonb_build_object('venueId', 'mlask', 'photo',
  ('{"ref":"public/venue/aaaaaaaaaaaaaaaa01.jpg","width":800,"height":600,"color":"#aabbcc","focal":{"x":0.' || repeat('1', 15000) || ',"y":0.5}}')::jsonb), 'invalid', 'photo');

-- Adres gościa w nagłówku: wierzymy tylko naszej funkcji, a sąsiednie adresy IPv6 to jedno łącze.
create function pg_temp.seen_as(h jsonb, role text) returns text language plpgsql as $$
begin
  perform set_config('request.headers', h::text, true), set_config('request.jwt.claims', jsonb_build_object('role', role)::text, true);
  return private.caller();
end $$;
select pg_temp.yes('gość nie podszyje się pod inny adres', pg_temp.seen_as('{"cf-connecting-ip":"1.2.3.4","x-guest-address":"5.6.7.8"}', 'anon') = pg_temp.seen_as('{"cf-connecting-ip":"1.2.3.4"}', 'anon'));
select pg_temp.yes('nasza funkcja podaje adres gościa', pg_temp.seen_as('{"cf-connecting-ip":"9.9.9.9","x-guest-address":"5.6.7.8"}', 'service_role') = pg_temp.seen_as('{"cf-connecting-ip":"5.6.7.8"}', 'anon'));
select pg_temp.yes('sieć /64 to jeden gość', pg_temp.seen_as('{"cf-connecting-ip":"2a01:1:2:3::1"}', 'anon') = pg_temp.seen_as('{"cf-connecting-ip":"2a01:1:2:3:ffff::9"}', 'anon')
  and pg_temp.seen_as('{"cf-connecting-ip":"2a01:1:2:4::1"}', 'anon') <> pg_temp.seen_as('{"cf-connecting-ip":"2a01:1:2:3::1"}', 'anon'));
select set_config('request.headers', '', true), set_config('request.jwt.claims', '', true);

/* ─── nazwy, których nie widać albo które udają inne ─── */
select pg_temp.no('imię z samych niewidocznych znaków', :ola, 'profile.update', jsonb_build_object('name', x), 'invalid', 'name') from unnest(array[U&'\200B\200B', U&'\3164', U&'\2800', U&'\200D', U&'\+0E0041', ' ']) x;
select pg_temp.yes('odwrócony kierunek pisma i wieża ogonków znikają', private.clean(U&'Ala\202Egpj.exe') = 'Alagpj.exe' and char_length(private.clean('Z' || repeat(U&'\0335\0321', 500))) < 10);
insert into auth.users (email, raw_user_meta_data) values ('dlugi@tapi.test', jsonb_build_object('full_name', U&'  Ala\202E ' || repeat('x', 100000), 'is_business', true, 'isAdmin', true));
select pg_temp.yes('imię wpisane przy zakładaniu konta przechodzi to samo sito', (select name like 'Ala xxx%' and char_length(name) = 40 and not is_business from public.profiles where email = 'dlugi@tapi.test'));

/* ─── zakładanie i kasowanie w kółko ─── */
do $$
declare
  r jsonb;
  made integer := 0;
begin
  for i in 1..60 loop
    r := pg_temp.call('a1000000-0000-4000-8000-000000000008', 'biz.venues.create', jsonb_build_object('name', 'Szkic ' || i, 'kind', 'cafe', 'address', 'ul. Nowa ' || i, 'lat', 50.06, 'lng', 19.94, 'notDuplicate', true));
    exit when r ->> 'error' = 'limit';
    made := made + 1;
    perform pg_temp.call('a1000000-0000-4000-8000-000000000008', 'biz.venues.remove', jsonb_build_object('venueId', r ->> 'id', 'confirmName', 'Szkic ' || i));
  end loop;
  perform pg_temp.yes('lokale: na dobę tylko kilka razy tyle, ile wolno mieć, a zrobił ' || made, made = 4 * private.cfg_int('limits', 'venuesPerPerson'));
  delete from public.rate_counters where bucket = 'writes';
  made := 0;
  for i in 1..200 loop
    if i % 50 = 0 then delete from public.rate_counters where bucket = 'writes'; end if;
    r := pg_temp.call('a1000000-0000-4000-8000-000000000008', 'rooms.create', jsonb_build_object('name', 'Pokój ' || i, 'startsAt', to_char(now() + interval '1 hour', 'YYYY-MM-DD"T"HH24:MI:00"Z"')));
    exit when r ->> 'error' = 'limit';
    made := made + 1;
    perform pg_temp.call('a1000000-0000-4000-8000-000000000008', 'rooms.leave', jsonb_build_object('roomId', r ->> 'id'));
  end loop;
  perform pg_temp.yes('pokoje: tak samo, a zrobił ' || made, made = 4 * private.cfg_int('room', 'perPerson'));
end $$;

/* ═══════════════════════════════════════ jedno tanie żądanie, droga praca ═══ */

/** Odpowiedź ma przyjść, zanim ktoś zdąży zająć nią wszystkie połączenia. Zapas na wolny komputer: zwykle to dziesiątki ms. */
create function pg_temp.quick(what text, q text) returns void language plpgsql as $$
declare
  t timestamptz := clock_timestamp();
  ms numeric;
begin
  begin execute q; exception when raise_exception then null; end;
  ms := extract(epoch from clock_timestamp() - t) * 1000;
  if ms > 3000 then raise 'DZIURA: % trwa % ms', what, round(ms) using errcode = 'XX000'; end if;
end $$;
select pg_temp.quick('opis wydarzenia z tysiąca słów, trzy języki', format('select pg_temp.call(%L, ''biz.events.save'', %L)', :szef, jsonb_build_object('venueId', 'mlask', 'event', jsonb_build_object(
  'title', '{"pl":"Koncert","en":"","it":""}'::jsonb, 'about', jsonb_build_object('pl', btrim(repeat('a ', 1000)), 'en', btrim(repeat('b ', 1000)), 'it', btrim(repeat('c ', 1000))),
  'kind', 'music', 'startsAt', to_char(now() + interval '5 days', 'YYYY-MM-DD"T"HH24:MI:00"Z"'), 'endsAt', null, 'priceGrosze', 0, 'ticketUrl', null, 'cover', null))));
select pg_temp.yes('i to wydarzenie naprawdę powstało', exists (select 1 from public.events where venue_id = 'mlask' and about ->> 'pl' like 'a a a%'));
select pg_temp.quick('imię na trzy megabajty', format('select pg_temp.call(%L, ''profile.update'', jsonb_build_object(''name'', repeat(''a '', 1500000)))', :ola));
select pg_temp.quick('dwieście tysięcy identyfikatorów', format('select pg_temp.call(null, ''venues.surprise'', jsonb_build_object(''notIds'', (select jsonb_agg(''x'' || i) from generate_series(1, 200000) i)))'));
select pg_temp.quick('menu z czterdziestoma tysiącami pozycji', format('select pg_temp.call(%L, ''biz.menu.import'', jsonb_build_object(''venueId'', ''mlask'', ''draft'', jsonb_build_object(''sections'',
  jsonb_build_array(jsonb_build_object(''name'', ''{"pl":"x"}''::jsonb, ''items'', (select jsonb_agg(''{"name":{"pl":"x"}}''::jsonb) from generate_series(1, 40000)))))))', :szef));
