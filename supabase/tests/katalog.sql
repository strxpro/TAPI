-- Lokale z listy: psql -v ON_ERROR_STOP=1 -q -d <baza z migracjami> -f supabase/tests/katalog.sql
-- Te same kroki w pokazie: src/view/api/demo/towns.test.ts. Tutaj baza i to, czego telefon nigdy nie wyśle.
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned
begin;
create table if not exists storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text, owner_id text);
create function pg_temp.call(who uuid, m text, p jsonb default '{}') returns jsonb language plpgsql as $$
declare r jsonb; d text;
begin
  perform set_config('request.jwt.claim.sub', coalesce(who::text, ''), true);
  perform set_config('request.jwt.claims', case when who is null then '{}' else json_build_object('sub', who)::text end, true);
  perform set_config('role', case when who is null then 'anon' else 'authenticated' end, true);
  execute format('select public.api_%s($1)', lower(regexp_replace(replace(m, '.', '_'), '([A-Z])', '_\1', 'g'))) into r using p;
  perform set_config('role', 'none', true);
  return r;
exception when others then
  get stacked diagnostics d = pg_exception_detail;
  if sqlstate = 'P0001' and d like '{%' then
    return jsonb_build_object('error', sqlerrm, 'details', d::jsonb);
  end if;
  return jsonb_build_object('error', sqlstate, 'details', sqlerrm);
end $$;
create function pg_temp.ok(what text, yes boolean, got jsonb default null) returns void language plpgsql as $$
begin
  if yes is distinct from true then raise exception 'NIE: % -> %', what, left(coalesce(got::text, ''), 1500); end if;
end $$;
create function pg_temp.l(t text) returns jsonb language sql as $$ select jsonb_build_object('pl', t, 'en', t, 'it', t) $$;

\set ola  '''b0000000-0000-4000-8000-000000000001'''
\set ela  '''b0000000-0000-4000-8000-000000000002'''
\set ada  '''b0000000-0000-4000-8000-000000000003'''
insert into auth.users (id, email) values (:ola, 'ola@test.pl'), (:ela, 'ela@test.pl'), (:ada, 'ada@test.pl');
insert into public.profiles (id, email) select u.id, u.email from auth.users u on conflict do nothing;
update public.profiles set name = 'Ola', terms_version = private.cfg_text('terms', 'guest') where id in (:ola, :ela, :ada);

insert into public.app_admins (user_id) values (:ada);
create function pg_temp.place(more jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('place', '{"key":"zamkowa","name":"Zamkowa","fullName":"Restauracja Zamkowa","kind":"restaurant","kindName":{"pl":"Restauracja i pizzeria","en":"Restaurant and pizzeria","it":"Ristorante e pizzeria"},
    "address":"ul. Zamkowa 5, 43-430 Skoczów","lat":49.8020,"lng":18.7893,"phone":"+48 33 444 55 66","website":"https://example.com","checkedOn":"2026-12-30","sources":[{"name":"example.com","url":"https://example.com"}],
    "week":{"1":[["10:00","22:00"]],"2":[]},"menu":[{"section":{"pl":"Pizza","en":"Pizza","it":"Pizza"},"items":[{"name":{"pl":"Margharita","en":"Margherita","it":"Margherita"},"price":32,"note":null,"diet":["vegetarian"]},
    {"name":{"pl":"Dnia","en":"Of the day","it":"Del giorno"},"price":null,"note":null}]}],"menuNote":{"pl":"Ceny ze strony lokalu","en":"","it":""}}'::jsonb || more);
$$;

/* ───────────────────────────────────────────────────────── dopisanie ── */

select pg_temp.ok('gość nie dopisze lokalu', r ->> 'error' in ('not_admin', 'not_allowed', 'not_signed_in'), r) from pg_temp.call(:ola, 'admin.venues.saveListed', pg_temp.place()) r;
select pg_temp.ok('obcy nie dopisze lokalu', r ? 'error', r) from pg_temp.call(null, 'admin.venues.saveListed', pg_temp.place()) r;
select r #>> '{venue,id}' as v from pg_temp.call(:ada, 'admin.venues.saveListed', pg_temp.place()) r \gset
select pg_temp.ok('karta z listy', r ->> 'listed' = 'true' and r ->> 'sample' = 'false' and r #>> '{kindName,pl}' = 'Restauracja i pizzeria' and r #>> '{listing,checkedOn}' = '2026-12-30'
  and r #>> '{listing,sources,0,url}' = 'https://example.com' and not r -> 'listing' ? 'months' and r ->> 'isNew' = 'false' and r -> 'booking' = 'null' and r -> 'rating' = 'null' and r #>> '{town,id}' = 'pl-skoczow', r)
  from pg_temp.call(null, 'venues.get', '{"slug":"zamkowa"}') r;
select pg_temp.ok('menu z ceną i bez ceny', r #>> '{0,items,0,priceGrosze}' = '3200' and r #> '{0,items,1,priceGrosze}' = 'null' and r #> '{0,items,0,allergens}' = 'null', r) from pg_temp.call(null, 'venues.menu', jsonb_build_object('venueId', :'v')) r;
select pg_temp.ok('pinezka i wizytówka', (select x ->> 'listed' from jsonb_array_elements(a) x where x ->> 'id' = :'v') = 'true' and (select x ->> 'checkedOn' from jsonb_array_elements(b -> 'cards') x where x ->> 'id' = :'v') = '2026-12-30', b)
  from pg_temp.call(null, 'venues.pins', '{"town":"pl-skoczow"}') a, pg_temp.call(null, 'venues.cards', '{"town":"pl-skoczow"}') b;
select pg_temp.ok('szukanie po pełnej nazwie i po własnym słowie', jsonb_array_length(r -> 'items') = 1, r) from unnest(array['restauracja zamkowa', 'pizzeria', 'margharita']) q, pg_temp.call(null, 'venues.list', jsonb_build_object('q', q, 'town', 'pl-skoczow')) r;
select pg_temp.ok('ten sam plik drugi raz: ta sama karta', r #>> '{venue,id}' = :'v', r) from pg_temp.call(:ada, 'admin.venues.saveListed', pg_temp.place('{"checkedOn":"2026-12-31","week":null}')) r;
select pg_temp.ok('nowa data, menu bez powtórek', (select count(*) from public.menu_items i where i.venue_id = :'v') = 2 and (select x.listing ->> 'checkedOn' from public.venues x where x.id = :'v') = '2026-12-31');
select pg_temp.ok('bez godzin, nie „zamknięte”', r #>> '{open,why}' = 'no_hours', r) from pg_temp.call(null, 'venues.get', '{"slug":"zamkowa"}') r;
select pg_temp.ok('na liście panelu: dzień i filtr', r #>> '{items,0,checkedOn}' = '2026-12-31' and not exists (select 1 from jsonb_array_elements(r -> 'items') i where not (i -> 'listed')::boolean), r) from pg_temp.call(:ada, 'admin.venues.list', '{"listed":true}') r;
select pg_temp.ok('gość nie powie „sprawdzone”', r ? 'error', r) from pg_temp.call(:ola, 'admin.venues.checked', jsonb_build_object('venueId', :'v')) r;
savepoint checked;
select pg_temp.ok('sprawdzone dziś', not r ? 'error', r) from pg_temp.call(:ada, 'admin.venues.checked', jsonb_build_object('venueId', :'v')) r;
select pg_temp.ok('i karta to mówi', (r #>> '{listing,checkedOn}')::date = (now() at time zone 'Europe/Warsaw')::date, r) from pg_temp.call(null, 'venues.get', jsonb_build_object('venueId', :'v')) r;
rollback to savepoint checked;
select pg_temp.ok('drugi taki sam obok', r ->> 'error' = 'conflict' and r #>> '{details,reason}' = 'duplicate_venue', r) from pg_temp.call(:ada, 'admin.venues.saveListed', pg_temp.place('{"key":"zamkowa-2"}')) r;

/* ────────────────────────────────────────────────────────── śmieci ── */

select pg_temp.ok('zły plik: ' || (x ->> 0), r ->> 'error' = 'invalid' and r -> 'details' -> 'fields' ? (x ->> 0), r)
  from jsonb_array_elements('[["key",{"key":"../admin"}],["key",{"key":7}],["name",{"name":""}],["kind",{"kind":"casino"}],["website",{"website":"javascript:alert(1)"}],["website",{"website":"http://example.com"}],
    ["sources",{"sources":[]}],["sources",{"sources":[{"name":"x"}]}],["sources",{"sources":"x"}],["sources",{"sources":[{"name":"x","url":"javascript:alert(1)"}]}],["checkedOn",{"checkedOn":"wczoraj"}],["checkedOn",{"checkedOn":"2099-01-01"}],
    ["week",{"week":"zawsze"}],["week.1",{"week":{"1":[["25:00","26:00"]]}}],["week.1",{"week":{"1":"x"}}],["menu",{"menu":{}}],["menu",{"menu":[{"section":{"pl":"A"},"items":[{"name":{"pl":"B"},"price":"tanio"}]}]}],
    ["menu",{"menu":[{"section":{"pl":"A"},"items":[{"name":{"pl":"B"},"price":-1}]}]}],["months",{"months":[13]}],["phone",{"phone":"zadzwoń"}],["booking.url",{"booking":{"url":"ftp://x"}}],["lat",{"lat":"x"}]]') x,
    pg_temp.call(:ada, 'admin.venues.saveListed', pg_temp.place(x -> 1)) r;
select pg_temp.ok('plik, który nie jest lokalem', r ->> 'error' = 'invalid', r) from jsonb_array_elements('[null, [], "x", 1, {"place":null}, {"place":[]}, {"place":{}}]') x, pg_temp.call(:ada, 'admin.venues.saveListed', x) r;

/* ─────────────────────────────────────────────── alkohol tylko na liście ── */

select r #>> '{venue,id}' as w from pg_temp.call(:ada, 'admin.venues.saveListed', pg_temp.place('{"key":"kapka","name":"Kapka Wina","fullName":null,"kind":"shop","kindName":null,"alcohol":true,"lat":49.8003,"lng":18.7886,
  "week":{"1":[["00:00","23:59"]],"2":[["00:00","23:59"]],"3":[["00:00","23:59"]],"4":[["00:00","23:59"]],"5":[["00:00","23:59"]],"6":[["00:00","23:59"]],"7":[["00:00","23:59"]]},"menu":[]}')) r \gset
select pg_temp.ok('sklep z winem jest na liście i mapie', (a -> 'items')::text like '%Kapka%' and b::text like '%Kapka%', a) from pg_temp.call(null, 'venues.list', '{"town":"pl-skoczow"}') a, pg_temp.call(null, 'venues.pins', '{"town":"pl-skoczow"}') b;
select pg_temp.ok('i nikt go nie poleca', a::text not like '%Kapka%' and b::text not like '%Kapka%' and c::text not like '%Kapka%', jsonb_build_array(a, b, c))
  from pg_temp.call(null, 'venues.surprise', '{"town":"pl-skoczow"}') a, pg_temp.call(null, 'venues.cards', '{"town":"pl-skoczow"}') b, pg_temp.call(null, 'venues.nearby', jsonb_build_object('venueId', :'v')) c;
select pg_temp.ok('ani nie układa w plan', not bool_or(p.id = :'w' and p.suits), to_jsonb(count(*))) from private.plan_places(:ola, '{"town":"pl-skoczow","seed":1,"moods":[]}', now(), now() + interval '8 hours') p;

/* ─────────────────────────────────────────────── „Zaproś ten lokal” ── */

select pg_temp.ok('głos, nazwa z listy', jsonb_array_length(r) = 1 and r #>> '{0,value}' = 'Zamkowa' and r #>> '{0,venueId}' = :'v', r) from pg_temp.call(:ola, 'profile.wish', jsonb_build_object('kind', 'venue', 'value', 'Coś brzydkiego', 'wanted', true, 'venueId', :'v')) r;
select pg_temp.ok('dwa razy to jeden głos', jsonb_array_length(r) = 1, r) from pg_temp.call(:ola, 'profile.wish', jsonb_build_object('kind', 'venue', 'value', '', 'wanted', true, 'venueId', :'v')) r;
select pg_temp.ok('nieznany lokal', r ->> 'error' = 'not_found', r) from jsonb_array_elements('["x", "", null, 5, {}, []]') x, pg_temp.call(:ola, 'profile.wish', jsonb_build_object('kind', 'venue', 'value', 'x', 'wanted', true, 'venueId', x)) r;
select pg_temp.ok('bez konta', r ->> 'error' in ('not_signed_in', '42501'), r) from pg_temp.call(null, 'profile.wish', jsonb_build_object('kind', 'venue', 'value', 'x', 'wanted', true, 'venueId', :'v')) r;
select pg_temp.ok('cudzych głosów nie widać', r = '[]', r) from pg_temp.call(:ela, 'profile.wishes') r;
select pg_temp.ok('miasto bez nazwy dalej odmawia', r ->> 'error' = 'invalid', r) from pg_temp.call(:ola, 'profile.wish', '{"kind":"city","value":"","wanted":true}') r;

/* ─────────────────────────────── „jesteśmy w Twoim mieście” to nie dopisany adres ── */

select pg_temp.call(:ela, 'profile.wish', '{"kind":"city","value":"Skoczów","wanted":true,"town":"pl-skoczow"}') is not null as x \gset
select private.tell_towns();
select pg_temp.ok('cisza', not exists (select 1 from public.notifications n where n.kind = 'town_open')) ;

/* ────────────────────────────────────── „Usuń” i „To mój lokal” ── */

select pg_temp.ok('zdjęcie z listy to powód dla lokalu', r ->> 'ok' = 'true', r) from pg_temp.call(:ela, 'reports.create', jsonb_build_object('target', 'venue', 'targetId', :'w', 'reason', 'take_down')) r;
select pg_temp.ok('i tylko dla lokalu', r #>> '{details,fields,reason}' = 'unknown', r) from pg_temp.call(:ela, 'reports.create', jsonb_build_object('target', 'person', 'targetId', :ola, 'reason', 'take_down')) r;

select pg_temp.ok('prośba o przejęcie', not r ? 'error', r) from pg_temp.call(:ela, 'biz.venues.claim', jsonb_build_object('venueId', :'v', 'termsVersion', private.cfg_text('terms', 'biz'), 'phone', '+48 600 100 200', 'message', 'To mój lokal.')) r;
select pg_temp.ok('sama prośba nic nie daje', r ? 'error', r) from pg_temp.call(:ela, 'biz.venue.update', jsonb_build_object('venueId', :'v', 'patch', '{"phone":"+48 600 100 200"}'::jsonb)) r;
select pg_temp.ok('i karta dalej z listy', r ->> 'listed' = 'true', r) from pg_temp.call(null, 'venues.get', jsonb_build_object('venueId', :'v')) r;
select x ->> 'id' as q from pg_temp.call(:ada, 'admin.queue.list', '{"kinds":["venue_claim"]}') r, jsonb_array_elements(r -> 'items') x \gset
select pg_temp.ok('gość nie zatwierdzi sam sobie', r ? 'error', r) from pg_temp.call(:ela, 'admin.queue.decide', jsonb_build_object('itemId', :'q', 'approve', true)) r;
select pg_temp.ok('zgoda', not r ? 'error', r) from pg_temp.call(:ada, 'admin.queue.decide', jsonb_build_object('itemId', :'q', 'approve', true)) r;
select pg_temp.ok('zwykły lokal, głos spełniony', a ->> 'listed' = 'false' and a -> 'listing' = 'null' and b = '[]', a) from pg_temp.call(null, 'venues.get', jsonb_build_object('venueId', :'v')) a, pg_temp.call(:ola, 'profile.wishes') b;
select pg_temp.ok('plik nie nadpisze lokalu z właścicielem', r #>> '{details,reason}' = 'duplicate_venue', r) from pg_temp.call(:ada, 'admin.venues.saveListed', pg_temp.place('{"name":"Podmieniona"}')) r;
select pg_temp.ok('na taki już się nie głosuje', r ->> 'error' = 'not_found', r) from pg_temp.call(:ela, 'profile.wish', jsonb_build_object('kind', 'venue', 'value', 'x', 'wanted', true, 'venueId', :'v')) r;
select pg_temp.ok('„Cofnij” oddaje kartę i głos', not r ? 'error', r) from pg_temp.call(:ada, 'admin.queue.undo', jsonb_build_object('decisionId', :'q')) r;
select pg_temp.ok('z datą sprawdzenia', a #>> '{listing,checkedOn}' = '2026-12-31' and jsonb_array_length(b) = 1, a) from pg_temp.call(null, 'venues.get', jsonb_build_object('venueId', :'v')) a, pg_temp.call(:ola, 'profile.wishes') b;

/* ────────────────────────────────────────────── tabela prosto z telefonu ── */

set local role authenticated;
select set_config('request.jwt.claim.sub', :ela, true);
do $$ begin
  begin update public.venues set listing = null; exception when insufficient_privilege then null; end;
  begin insert into public.wishes (user_id, kind, key, value) values ('b0000000-0000-4000-8000-000000000001', 'venue', 'x', 'x'); raise exception 'NIE: wpis wprost'; exception when insufficient_privilege or check_violation then null; end;
  begin perform private.wish_venue('b0000000-0000-4000-8000-000000000001', 'x', true); raise exception 'NIE: prywatna funkcja'; exception when insufficient_privilege then null; end;
end $$;
reset role;
select pg_temp.ok('nic się nie zmieniło', (select x.listing is not null from public.venues x where x.id = :'v'));
rollback;
