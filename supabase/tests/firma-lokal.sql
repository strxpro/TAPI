-- Wizytówka, godziny, zdjęcia, menu, oferty, relacje, wydarzenia, opinie, stojak i plan: droga dobra i odmowy.
-- Świeża baza z migracjami 0001–0015, potem jedno polecenie:
--   psql -v ON_ERROR_STOP=1 -q -d <baza> -f supabase/tests/firma-lokal.sql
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

create temp table seen (method text, good boolean, primary key (method, good));

/** Droga dobra. */
create function pg_temp.good(who text, m text, p jsonb default '{}') returns jsonb language plpgsql as $$
declare r jsonb := pg_temp.call(who, m, p);
begin
  if r ? 'error' or r is null then raise 'FAIL % %: %', m, p, coalesce(r::text, 'null'); end if;
  insert into seen values (m, true) on conflict do nothing;
  return r;
end $$;

/** Odmowa z tym kodem i tym szczegółem (powód, pole albo limit). */
create function pg_temp.bad(who text, m text, p jsonb, code text, hint text default '') returns void language plpgsql as $$
declare r jsonb := pg_temp.call(who, m, p);
begin
  if r ->> 'error' is distinct from code or position(hint in coalesce(r ->> 'details', '')) = 0 then
    raise 'FAIL % % powinno dać % %, a daje %', m, p, code, hint, r;
  end if;
  if code = 'not_allowed' and hint = 'role' then insert into seen values (m, false) on conflict do nothing; end if;
end $$;

create function pg_temp.yes(what text, fact boolean) returns void language plpgsql as $$
begin
  if fact is not true then raise 'FAIL %', what; end if;
end $$;
create function pg_temp.keys(j jsonb) returns text language sql as $$ select string_agg(k, ' ' order by k) from jsonb_object_keys(j) k $$;
create function pg_temp.photo(purpose text, n text, who text default '00000000-0000-4000-8000-000000000001') returns jsonb language plpgsql as $$
declare name text := purpose || '/' || rpad(n, 20, '0') || '.jpg';
begin
  insert into storage.objects (bucket_id, name, owner_id) values ('public', name, who);
  return jsonb_build_object('ref', 'public/' || name, 'width', 1200, 'height', 800, 'color', '#AA5500', 'focal', '{"x":0.5,"y":0.4}'::jsonb);
end $$;
/** Wartość między krokami. */
create temp table bag (k text primary key, v jsonb);
create function pg_temp.keep(k text, v jsonb) returns void language sql as $$ insert into bag values (k, v) on conflict (k) do update set v = excluded.v $$;
create function pg_temp.got(k text) returns jsonb language sql as $$ select b.v from bag b where b.k = got.k $$;

/* ─────────────────────────────────────────────────────────── ludzie i lokale ── */

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'owner@example.com'), ('00000000-0000-4000-8000-000000000002', 'staff@example.com'),
  ('00000000-0000-4000-8000-000000000003', 'guest@example.com'), ('00000000-0000-4000-8000-000000000004', 'admin@example.com');
update public.profiles set name = 'Ola Testowa', terms_version = private.cfg_text('terms', 'guest') where email like '%@example.com';
insert into public.app_admins (user_id) values ('00000000-0000-4000-8000-000000000004');
insert into public.venues (id, name, cat, cat_label, lat, lng, address, slug, kind, status, public_since)
  select x.id, x.name, (select enumlabel::public.venue_cat from pg_enum where enumtypid = 'public.venue_cat'::regtype limit 1), '', 50.06, 19.94, 'Rynek 1', x.id, 'cafe', x.status, now()
    from (values ('v1', 'Kawiarnia Test', 'verified'), ('v2', 'Cudzy lokal', 'verified'), ('v3', 'Szkic', 'draft')) x(id, name, status);
insert into public.venue_members (venue_id, user_id, role) values
  ('v1', '00000000-0000-4000-8000-000000000001', 'owner'), ('v1', '00000000-0000-4000-8000-000000000002', 'staff'), ('v3', '00000000-0000-4000-8000-000000000001', 'owner');
insert into public.stands (venue_id, type, code) values ('v1', 'qr', 'AAAA2222'), ('v1', 'stand', 'BBBB3333');

/* ───────────────────────────────────────────────────────────── bez uprawnień ── */

do $$
declare
  m text;
  owners constant text[] := array['biz.venue.update', 'biz.hours.save', 'biz.photos.add', 'biz.photos.arrange', 'biz.photos.setLook', 'biz.menu.saveSection', 'biz.menu.removeSection',
    'biz.menu.saveItem', 'biz.menu.removeItem', 'biz.menu.arrange', 'biz.menu.import', 'biz.offers.save', 'biz.offers.setPaused', 'biz.offers.remove',
    'biz.events.save', 'biz.events.cancel', 'biz.reviews.reply', 'biz.stands.list', 'biz.stands.order', 'biz.stands.cancelOrder', 'biz.stands.replaceCode',
    'biz.plan.get', 'biz.plan.startTrial', 'biz.plan.request', 'biz.plan.cancelRequest'];
  team constant text[] := array['biz.venue.get', 'biz.hours.setToday', 'biz.menu.get', 'biz.offers.list', 'biz.stories.list', 'biz.stories.publish',
    'biz.stories.remove', 'biz.events.list', 'biz.reviews.list'];
begin
  foreach m in array owners || team loop
    perform pg_temp.bad('guest', m, '{}', 'not_allowed', 'role');
    perform pg_temp.bad('owner', m, '{"venueId":"v2"}', 'not_allowed', 'role');
    perform pg_temp.bad('owner', m, '{"venueId":"nie ma"}', 'not_allowed', 'role');
    begin
      perform pg_temp.call('anon', m);
      raise 'FAIL % działa bez konta', m;
    exception when insufficient_privilege then null;
    end;
  end loop;
  foreach m in array owners loop
    perform pg_temp.bad('staff', m, '{}', 'not_allowed', 'role');
  end loop;
end $$;

/* ────────────────────────────────────────────────────────────── wizytówka ── */

do $$
declare
  v jsonb;
  k text;
begin
  v := pg_temp.good('staff', 'biz.venue.get');
  perform pg_temp.yes('kształt BizVenue', pg_temp.keys(v) = 'about access address closedToday cover currency district done email emailPublic exceptions followers hidden hue hueChosen id inReview kind kindName lat links listed lng logo moods name open pendingChange phone photos plan priceLevel role sample slug statement status tagline timezone town traits updatedAt week');
  perform pg_temp.yes('rola obsługi', v ->> 'role' = 'staff' and v ->> 'plan' = 'base');

  v := pg_temp.good('owner', 'biz.venue.update', '{"patch":{"name":"Nowa Nazwa","about":{"pl":"Kawa i ciasto","en":"","it":""},"phone":"+48 12 345 67 89","priceLevel":2,
    "moods":["calm","foodie"],"links":{"instagram":"https://www.instagram.com/test","website":"https://test.pl"},"district":" Stare   Miasto ","lat":50.061}}');
  perform pg_temp.yes('nazwa czeka na admina', v ->> 'name' = 'Kawiarnia Test' and v #>> '{pendingChange,name}' = 'Nowa Nazwa' and v #>> '{pendingChange,lat}' = '50.061'
    and v #> '{pendingChange,address}' = 'null' and v #>> '{pendingChange,lng}' is null);
  perform pg_temp.yes('reszta od razu', v #>> '{about,pl}' = 'Kawa i ciasto' and v ->> 'priceLevel' = '2' and v ->> 'district' = 'Stare Miasto' and v #>> '{links,website}' = 'https://test.pl'
    and v #> '{done,about}' = 'true');
  perform pg_temp.yes('sprawa w kolejce', (select count(*) from public.queue_items where kind = 'venue_change' and ref_id = 'v1' and status = 'open') = 1);
  v := pg_temp.good('owner', 'biz.venue.update', '{"patch":{"name":"Kawiarnia Test","lat":50.06}}');
  perform pg_temp.yes('powrót do starej nazwy zamyka sprawę', v -> 'pendingChange' = 'null' and not exists (select 1 from public.queue_items where ref_id = 'v1' and status = 'open'));
  v := pg_temp.good('admin', 'biz.venue.update', '{"patch":{"name":"Od Admina"}}');
  perform pg_temp.yes('admin zmienia od razu i zostaje w dzienniku', v ->> 'name' = 'Od Admina' and v ->> 'role' = 'owner'
    and exists (select 1 from public.audit_log where action = 'biz.venue.update' and target_id = 'v1'));
  v := pg_temp.good('owner', 'biz.venue.update', '{"venueId":"v3","patch":{"name":"Szkic 2"}}');
  perform pg_temp.yes('szkic bez czekania', v ->> 'name' = 'Szkic 2' and v -> 'pendingChange' = 'null');
  perform pg_temp.bad('owner', 'biz.venue.update', '{"patch":{"name":"","lat":10,"priceLevel":7,"moods":["zly"],"links":{"instagram":"https://zlo.pl/x"}}}', 'invalid', 'links.instagram');
  perform pg_temp.bad('owner', 'biz.venue.update', '{"patch":{"lat":10}}', 'invalid', 'unknown');
  perform pg_temp.bad('owner', 'biz.venue.update', '{}', 'invalid', 'patch');

  /* godziny */
  v := pg_temp.good('owner', 'biz.hours.save', jsonb_build_object('week', '{"1":[{"open":"12:00","close":"20:00"},{"open":"08:00","close":"11:00"}],"5":[{"open":"17:00","close":"03:00"}]}'::jsonb,
    'exceptions', jsonb_build_array(jsonb_build_object('date', current_date + 5, 'ranges', '[]'::jsonb, 'note', '{"pl":"Remont","en":"","it":""}'::jsonb),
      jsonb_build_object('date', current_date - 3, 'ranges', '[]'::jsonb, 'note', null))));
  perform pg_temp.yes('godziny po kolei', v #>> '{week,1,0,open}' = '08:00' and v #> '{week,2}' = '[]' and v #> '{done,hours}' = 'true');
  perform pg_temp.yes('tylko przyszły wyjątek', jsonb_array_length(v -> 'exceptions') = 1 and v #>> '{exceptions,0,note,pl}' = 'Remont');
  perform pg_temp.bad('owner', 'biz.hours.save', '{"week":{"1":[{"open":"08:00","close":"12:00"},{"open":"11:00","close":"13:00"}]},"exceptions":[]}', 'invalid', 'week.1');
  k := jsonb_build_object('week', '{}'::jsonb, 'exceptions', jsonb_build_array(jsonb_build_object('date', current_date, 'ranges', '[]'::jsonb), jsonb_build_object('date', current_date, 'ranges', '[]'::jsonb)))::text;
  perform pg_temp.bad('owner', 'biz.hours.save', k::jsonb, 'invalid', 'exceptions.1.date');
  v := pg_temp.good('staff', 'biz.hours.setToday', '{"closed":true}');
  perform pg_temp.yes('zamknięte dziś', v -> 'closedToday' = 'true');
  v := pg_temp.good('staff', 'biz.hours.setToday', '{"closed":false}');
  perform pg_temp.yes('znowu otwarte', v -> 'closedToday' = 'false');
  perform pg_temp.bad('staff', 'biz.hours.setToday', '{}', 'invalid', 'closed');
end $$;

/* ──────────────────────────────────────────────────────────────── zdjęcia ── */

do $$
declare
  v jsonb;
  first jsonb;
  one jsonb := pg_temp.photo('venue', 'a');
begin
  v := pg_temp.good('owner', 'biz.photos.add', jsonb_build_object('photo', one, 'onceKey', '11111111-1111-4111-8111-111111111111'));
  perform pg_temp.yes('kształt Photo', pg_temp.keys(v -> 0) = 'color focal height id ref width' and v #>> '{0,color}' = '#aa5500');
  perform pg_temp.yes('powtórka daje ten sam wynik', pg_temp.good('owner', 'biz.photos.add', jsonb_build_object('photo', one, 'onceKey', '11111111-1111-4111-8111-111111111111')) = v
    and (select count(*) from public.venue_photos) = 1);
  perform pg_temp.bad('owner', 'biz.photos.add', jsonb_build_object('photo', one), 'invalid', 'photo.ref');
  perform pg_temp.bad('owner', 'biz.photos.add', jsonb_build_object('photo', pg_temp.photo('venue', 'cudze', '00000000-0000-4000-8000-000000000003')), 'invalid', 'photo.ref');
  perform pg_temp.bad('owner', 'biz.photos.add', '{}', 'invalid', 'photo');
  for i in 2..6 loop
    v := pg_temp.good('owner', 'biz.photos.add', jsonb_build_object('photo', pg_temp.photo('venue', 'b' || i)));
  end loop;
  perform pg_temp.bad('owner', 'biz.photos.add', jsonb_build_object('photo', pg_temp.photo('venue', 'c')), 'limit', '"max": 6');
  first := v -> 0;
  v := pg_temp.good('owner', 'biz.photos.arrange', jsonb_build_object('photoIds', jsonb_build_array(v #> '{2,id}', v #> '{0,id}')));
  perform pg_temp.yes('kolejność, reszta znika', jsonb_array_length(v) = 2 and v -> 1 = first);
  perform pg_temp.yes('pierwsze jest okładką', pg_temp.good('owner', 'biz.venue.get') -> 'cover' = v -> 0);
  perform pg_temp.bad('owner', 'biz.photos.arrange', '{"photoIds":["nie ma"]}', 'conflict', 'changed');
  perform pg_temp.bad('owner', 'biz.photos.arrange', jsonb_build_object('photoIds', jsonb_build_array(v #> '{0,id}', v #> '{0,id}')), 'conflict', 'changed');
end $$;

/* ─────────────────────────────────────────────────────────────────── menu ── */

do $$
declare
  v jsonb;
  s1 text;
  s2 text;
  i1 text;
  dish jsonb := '{"name":{"pl":"Sernik","en":"","it":""},"note":{"pl":"","en":"","it":""},"priceGrosze":1800,"discount":null,"allergens":["eggs","milk"],"diet":["vegetarian"],"available":true,"alcohol":false}';
begin
  v := pg_temp.good('owner', 'biz.menu.saveSection', '{"name":{"pl":"Ciasta","en":"Cakes"}}');
  v := pg_temp.good('owner', 'biz.menu.saveSection', '{"name":{"pl":"Napoje"}}');
  s1 := v #>> '{0,id}'; s2 := v #>> '{1,id}';
  v := pg_temp.good('owner', 'biz.menu.saveSection', jsonb_build_object('sectionId', s1, 'name', '{"pl":"Ciasta domowe"}'::jsonb));
  perform pg_temp.yes('dział zmieniony', v #> '{0,name}' = '{"pl":"Ciasta domowe","en":"","it":""}' and jsonb_array_length(v) = 2);
  perform pg_temp.bad('owner', 'biz.menu.saveSection', '{"sectionId":"x","name":{"pl":"A"}}', 'not_found');
  perform pg_temp.bad('owner', 'biz.menu.saveSection', '{"name":{"en":"A"}}', 'invalid', 'name.pl');

  v := pg_temp.good('owner', 'biz.menu.saveItem', jsonb_build_object('sectionId', s1, 'item', dish || jsonb_build_object('photo', pg_temp.photo('menu', 'd'))));
  i1 := v #>> '{0,items,0,id}';
  perform pg_temp.yes('kształt MenuItem', pg_temp.keys(v #> '{0,items,0}') = 'alcohol allergens available diet discount id name note photo priceGrosze' and v #>> '{0,items,0,photo,color}' = '#aa5500');
  v := pg_temp.good('owner', 'biz.menu.saveItem', jsonb_build_object('sectionId', s1, 'itemId', i1, 'item', dish || '{"priceGrosze":1500,"discount":{"regularGrosze":1800,"lowest30Grosze":1700},"allergens":null}'));
  perform pg_temp.yes('przecena, zdjęcie zostaje, brak wiedzy o alergenach to null', v #>> '{0,items,0,discount,lowest30Grosze}' = '1700' and v #> '{0,items,0,photo}' <> 'null' and v #> '{0,items,0,allergens}' = 'null');
  v := pg_temp.good('staff', 'biz.menu.setAvailable', jsonb_build_object('itemId', i1, 'available', false));
  perform pg_temp.yes('obsługa mówi, że dziś nie ma, reszta dania bez zmian', v #> '{0,items,0,available}' = 'false' and v #>> '{0,items,0,discount,lowest30Grosze}' = '1700');
  perform pg_temp.good('staff', 'biz.menu.setAvailable', jsonb_build_object('itemId', i1, 'available', true));
  perform pg_temp.bad('staff', 'biz.menu.setAvailable', '{"itemId":"x","available":true}', 'not_found');
  perform pg_temp.bad('staff', 'biz.menu.setAvailable', jsonb_build_object('itemId', i1), 'invalid', 'available');
  v := pg_temp.good('owner', 'biz.menu.saveItem', jsonb_build_object('sectionId', s2, 'itemId', i1, 'item', dish || '{"photo":null}'));
  perform pg_temp.yes('przeniesione, bez zdjęcia', v #> '{0,items}' = '[]' and v #>> '{1,items,0,id}' = i1 and v #> '{1,items,0,photo}' = 'null');
  perform pg_temp.good('owner', 'biz.menu.saveItem', jsonb_build_object('sectionId', s2, 'item', dish || '{"name":{"pl":"Aperol Spritz"},"alcohol":true}'));
  perform pg_temp.bad('owner', 'biz.menu.saveItem', jsonb_build_object('sectionId', s2, 'item', dish || '{"alcohol":true,"discount":{"regularGrosze":1900,"lowest30Grosze":1800}}'), 'alcohol', 'discount');
  perform pg_temp.bad('owner', 'biz.menu.saveItem', jsonb_build_object('sectionId', s2, 'item', dish || '{"name":{"pl":"Piwo"},"discount":{"regularGrosze":1900,"lowest30Grosze":1800}}'), 'alcohol', 'Piwo');
  perform pg_temp.bad('owner', 'biz.menu.saveItem', jsonb_build_object('sectionId', s2, 'item', dish || '{"discount":{"regularGrosze":1700,"lowest30Grosze":1800}}'), 'invalid', 'discount.lowest30Grosze');
  perform pg_temp.bad('owner', 'biz.menu.saveItem', jsonb_build_object('sectionId', 'x', 'item', dish), 'not_found');
  perform pg_temp.bad('owner', 'biz.menu.saveItem', jsonb_build_object('sectionId', s1, 'itemId', 'x', 'item', dish), 'not_found');

  v := pg_temp.good('owner', 'biz.menu.arrange', jsonb_build_object('sections', jsonb_build_array(jsonb_build_object('id', s2, 'itemIds', '[]'::jsonb),
    jsonb_build_object('id', s1, 'itemIds', (select jsonb_agg(x -> 'id' order by n desc) from jsonb_array_elements(pg_temp.good('staff', 'biz.menu.get') #> '{1,items}') with ordinality u(x, n))))));
  perform pg_temp.yes('nowa kolejność', v #>> '{0,id}' = s2 and v #>> '{1,items,1,id}' = i1);
  perform pg_temp.bad('owner', 'biz.menu.arrange', jsonb_build_object('sections', jsonb_build_array(jsonb_build_object('id', s2, 'itemIds', '[]'::jsonb))), 'conflict', 'changed');
  perform pg_temp.bad('owner', 'biz.menu.arrange', '{"sections":[{}]}', 'invalid', 'sections');
  v := pg_temp.good('owner', 'biz.menu.removeItem', jsonb_build_object('itemId', i1));
  perform pg_temp.yes('pozycja znika', jsonb_array_length(v #> '{1,items}') = 1 and pg_temp.good('owner', 'biz.menu.removeItem', jsonb_build_object('itemId', i1)) = v);
  v := pg_temp.good('owner', 'biz.menu.removeSection', jsonb_build_object('sectionId', s2));
  perform pg_temp.yes('dział znika', jsonb_array_length(v) = 1);
  v := pg_temp.good('owner', 'biz.menu.import', '{"draft":{"sections":[{"name":{"pl":"Zupy","en":"","it":""},"items":[{"name":{"pl":"Żurek","en":"","it":""},"note":{"pl":"","en":"","it":""},"priceGrosze":2200,"alcohol":false},
    {"name":{"pl":"Barszcz","en":"","it":""},"note":{"pl":"z uszkami","en":"","it":""},"priceGrosze":null,"alcohol":false}]}]}}');
  perform pg_temp.yes('import na końcu', jsonb_array_length(v) = 2 and v #>> '{1,items,1,name,pl}' = 'Barszcz' and v #> '{1,items,1,priceGrosze}' = 'null');
  perform pg_temp.bad('owner', 'biz.menu.import', '{"draft":{"sections":[{"name":{"pl":"A"},"items":[{"name":{"pl":""}}]}]}}', 'invalid', 'sections.0.items.0.name.pl');
  perform pg_temp.bad('owner', 'biz.menu.import', jsonb_build_object('draft', jsonb_build_object('sections', jsonb_build_array(jsonb_build_object('name', '{"pl":"A"}'::jsonb, 'items',
    (select jsonb_agg('{"name":{"pl":"B"}}'::jsonb) from generate_series(1, 298)))))), 'limit', 'menu_items');
  perform pg_temp.yes('menu gotowe', pg_temp.good('owner', 'biz.venue.get') #> '{done,menu}' = 'true');
end $$;

/* ───────────────────────────────────────────────────────────── oferty (BASE: 1) ── */

do $$
declare
  v jsonb;
  o text;
  o2 text;
  offer jsonb := '{"title":{"pl":"Kawa gratis","en":"","it":""},"terms":{"pl":"Do ciasta","en":"","it":""},"reward":{"type":"gift"},"photo":null,"cost":300,"stock":10,"perGuest":1,"validFrom":null,"validTo":null,
    "window":{"days":[5,1,1],"from":"10:00","to":"12:00"}}';
begin
  v := pg_temp.good('owner', 'biz.offers.save', jsonb_build_object('offer', offer, 'publish', true));
  o := v ->> 'id';
  perform pg_temp.yes('kształt BizOffer', pg_temp.keys(v) = 'audience claimed cost createdAt daily dailyOut id keep left out perGuest photo reward status stock terms title used validFrom validTo window');
  perform pg_temp.yes('oferta działa', v ->> 'status' = 'live' and v ->> 'left' = '10' and v #> '{window,days}' = '[1,5]');
  perform pg_temp.bad('owner', 'biz.offers.save', jsonb_build_object('offer', offer, 'publish', true), 'limit', '"max": 1');
  v := pg_temp.good('owner', 'biz.offers.save', jsonb_build_object('offer', offer || '{"reward":{"type":"price","regularGrosze":2000,"priceGrosze":1500,"lowest30Grosze":1800}}', 'publish', false));
  o2 := v ->> 'id';
  perform pg_temp.yes('szkic nie zajmuje miejsca', v ->> 'status' = 'draft' and jsonb_array_length(pg_temp.good('staff', 'biz.offers.list')) = 2);
  perform pg_temp.bad('owner', 'biz.offers.setPaused', jsonb_build_object('offerId', o2, 'paused', true), 'not_allowed', 'state');
  v := pg_temp.good('owner', 'biz.offers.setPaused', jsonb_build_object('offerId', o, 'paused', true));
  perform pg_temp.yes('wstrzymana', v ->> 'status' = 'paused');
  v := pg_temp.good('owner', 'biz.offers.save', jsonb_build_object('offerId', o2, 'offer', offer || '{"reward":{"type":"percent","percent":20},"window":null}', 'publish', true));
  perform pg_temp.yes('druga na jej miejscu', v ->> 'status' = 'live' and v -> 'window' = 'null' and v #>> '{reward,percent}' = '20');
  perform pg_temp.bad('owner', 'biz.offers.setPaused', jsonb_build_object('offerId', o, 'paused', false), 'limit', 'offers');
  perform pg_temp.bad('owner', 'biz.offers.save', jsonb_build_object('offer', offer || '{"title":{"pl":"Piwo za darmo"}}', 'publish', false), 'alcohol', 'title.pl');
  perform pg_temp.bad('owner', 'biz.offers.save', jsonb_build_object('offer', offer || '{"cost":15,"reward":{"type":"percent","percent":90},"window":{"days":[9],"from":"1","to":"12:00"}}', 'publish', false), 'invalid', 'window.days');
  perform pg_temp.bad('owner', 'biz.offers.save', jsonb_build_object('offer', offer || '{"validTo":"2020-01-01T10:00:00Z"}', 'publish', true), 'invalid', 'in_past');
  perform pg_temp.bad('owner', 'biz.offers.save', jsonb_build_object('offerId', 'x', 'offer', offer, 'publish', true), 'not_found');
  -- dwie sztuki u gości: zapas nie zejdzie niżej
  insert into public.claims (user_id, offer_id, venue_id, title, terms, reward, cost, token, code, status, expires_at)
    select null, o2::uuid, 'v1', x.title, x.terms, x.reward, 0, private.token(), private.code(6), 'used', now() from public.offers x, generate_series(1, 2) where x.id = o2::uuid;
  perform pg_temp.bad('owner', 'biz.offers.save', jsonb_build_object('offerId', o2, 'offer', offer || '{"stock":1}', 'publish', true), 'invalid', 'stock');
  v := pg_temp.good('owner', 'biz.offers.save', jsonb_build_object('offerId', o2, 'offer', offer || '{"stock":2}', 'publish', true));
  perform pg_temp.yes('wyczerpana', v ->> 'status' = 'sold_out' and v ->> 'left' = '0' and v ->> 'used' = '2');
  perform pg_temp.yes('usunięcie dwa razy', pg_temp.good('owner', 'biz.offers.remove', jsonb_build_object('offerId', o2)) = '{"ok":true}'
    and pg_temp.good('owner', 'biz.offers.remove', jsonb_build_object('offerId', o2)) = '{"ok":true}' and jsonb_array_length(pg_temp.good('owner', 'biz.offers.list')) = 1);
  v := pg_temp.good('owner', 'biz.offers.setPaused', jsonb_build_object('offerId', o, 'paused', false));
  perform pg_temp.yes('wznowiona', v ->> 'status' = 'live');
  perform pg_temp.keep('offer', to_jsonb(o));
end $$;

/* ───────────────────────────────────────────────────── plan: BASE → próba PRO ── */

do $$
declare v jsonb;
begin
  v := pg_temp.good('owner', 'biz.plan.get');
  perform pg_temp.yes('kształt PlanState', pg_temp.keys(v) = 'by founderPlaces limits plan proMonthGrosze renew request since trialAvailable until used'
    and pg_temp.keys(v -> 'used') = 'activeOffers liveStories photos team upcomingEvents');
  perform pg_temp.yes('BASE', v ->> 'plan' = 'base' and v ->> 'by' = 'free' and v -> 'until' = 'null' and v -> 'since' = 'null' and v -> 'trialAvailable' = 'true' and v ->> 'proMonthGrosze' = '7900'
    and v ->> 'founderPlaces' = '30' and v #>> '{used,team}' = '2' and v #>> '{used,photos}' = '2' and v #>> '{used,activeOffers}' = '1');
  perform pg_temp.bad('owner', 'biz.stories.publish', '{"story":{"photo":null,"text":{"pl":"Hej"},"action":null,"hours":24}}', 'not_allowed', 'plan');
  perform pg_temp.bad('owner', 'biz.events.save', jsonb_build_object('event', jsonb_build_object('title', '{"pl":"Koncert"}'::jsonb, 'kind', 'music', 'startsAt', private.iso(now() + interval '2 days'))), 'not_allowed', 'plan');
  perform pg_temp.bad('owner', 'biz.plan.startTrial', '{"venueId":"v3"}', 'not_allowed', 'state');
  v := pg_temp.good('owner', 'biz.plan.startTrial', '{"onceKey":"22222222-2222-4222-8222-222222222222"}');
  perform pg_temp.yes('próba PRO', v ->> 'plan' = 'pro' and v ->> 'by' = 'trial' and v -> 'trialAvailable' = 'false' and (v ->> 'until')::timestamptz between now() + interval '29 days' and now() + interval '31 days'
    and (v ->> 'since')::timestamptz between now() - interval '1 minute' and now());
  perform pg_temp.yes('powtórka', pg_temp.good('owner', 'biz.plan.startTrial', '{"onceKey":"22222222-2222-4222-8222-222222222222"}') = v and (select count(*) from public.plan_periods) = 1);
  perform pg_temp.bad('owner', 'biz.plan.startTrial', '{}', 'conflict', 'trial_used');
  perform pg_temp.yes('wpis w dzienniku', (select count(*) from public.audit_log where action = 'biz.plan.startTrial') = 1);
end $$;

/* ──────────────────────────────────────────────────────── wydarzenia i relacje ── */

do $$
declare
  v jsonb;
  e text;
  s text;
  event jsonb := jsonb_build_object('title', '{"pl":"Koncert","en":"Concert","it":""}'::jsonb, 'about', '{"pl":"Jazz","en":"","it":""}'::jsonb, 'kind', 'music',
    'startsAt', private.iso(now() + interval '2 days'), 'endsAt', null, 'priceGrosze', 0, 'ticketUrl', 'https://bilety.pl/x');
begin
  v := pg_temp.good('owner', 'biz.events.save', jsonb_build_object('event', event || jsonb_build_object('cover', pg_temp.photo('event', 'e'))));
  e := v ->> 'id';
  perform pg_temp.yes('kształt EventDetail', pg_temp.keys(v) = 'about cancelled cover currency distanceM district endsAt friendsGoing going goingCount id isNew kind place priceGrosze remindAt saved startsAt ticketUrl timezone title town venue');
  perform pg_temp.yes('u nas', v #>> '{place,name}' = 'Od Admina' and v ->> 'priceGrosze' = '0' and v ->> 'startsAt' = event ->> 'startsAt');
  v := pg_temp.good('owner', 'biz.events.save', jsonb_build_object('eventId', e, 'event', event || '{"kind":"party"}'));
  perform pg_temp.yes('zmiana, okładka zostaje', v ->> 'kind' = 'party' and v -> 'cover' <> 'null');
  perform pg_temp.bad('owner', 'biz.events.save', jsonb_build_object('event', event || '{"title":{"pl":"Degustacja wina"}}'), 'alcohol', 'title.pl');
  perform pg_temp.bad('owner', 'biz.events.save', jsonb_build_object('event', event || '{"startsAt":"2020-01-01T10:00:00Z","ticketUrl":"http://x"}'), 'invalid', 'ticketUrl');
  perform pg_temp.bad('owner', 'biz.events.save', jsonb_build_object('event', event || '{"startsAt":"2099-01-01T10:00:00Z"}'), 'invalid', 'too_far_ahead');
  perform pg_temp.bad('owner', 'biz.events.save', jsonb_build_object('eventId', 'x', 'event', event), 'not_found');
  v := pg_temp.good('owner', 'biz.events.save', jsonb_build_object('event', event || jsonb_build_object('startsAt', private.iso(now() + interval '1 day'))));
  v := pg_temp.good('staff', 'biz.events.list', '{"when":"upcoming","limit":1}');
  perform pg_temp.yes('pierwsza strona', pg_temp.keys(v) = 'cursor items' and jsonb_array_length(v -> 'items') = 1 and v #>> '{items,0,id}' <> e);
  v := pg_temp.good('staff', 'biz.events.list', jsonb_build_object('when', 'upcoming', 'limit', 1, 'cursor', v ->> 'cursor'));
  perform pg_temp.yes('druga i ostatnia', v #>> '{items,0,id}' = e and v -> 'cursor' = 'null');
  perform pg_temp.yes('minionych brak', pg_temp.good('staff', 'biz.events.list', '{"when":"past"}') = '{"items":[],"cursor":null}');
  perform pg_temp.bad('staff', 'biz.events.list', '{}', 'invalid', 'when');

  v := pg_temp.good('staff', 'biz.stories.publish', jsonb_build_object('story', jsonb_build_object('photo', pg_temp.photo('story', 's', '00000000-0000-4000-8000-000000000002'),
    'text', '{"pl":"","en":"","it":""}'::jsonb, 'action', jsonb_build_object('to', 'event', 'id', e), 'hours', 24)));
  s := v ->> 'id';
  perform pg_temp.yes('kształt BizStory', pg_temp.keys(v) = 'action expiresAt id live photo publishedAt text views');
  perform pg_temp.yes('relacja trwa dobę', v -> 'live' = 'true' and v ->> 'views' = '0' and (v ->> 'expiresAt')::timestamptz - (v ->> 'publishedAt')::timestamptz = interval '24 hours');
  -- cały blok to jedna transakcja, więc jedna chwila
  update public.stories set published_at = published_at - interval '1 minute' where id = s::uuid;
  insert into public.story_views (story_id, user_id) values (s::uuid, '00000000-0000-4000-8000-000000000003');
  perform pg_temp.good('staff', 'biz.stories.publish', jsonb_build_object('story', jsonb_build_object('photo', null, 'text', '{"pl":"Kawa"}'::jsonb, 'action', jsonb_build_object('to', 'offer', 'id', pg_temp.got('offer')), 'hours', 6)));
  v := pg_temp.good('staff', 'biz.stories.list');
  perform pg_temp.yes('lista od najnowszej, jeden widz', jsonb_array_length(v) = 2 and v #>> '{1,id}' = s and v #>> '{1,views}' = '1');
  perform pg_temp.bad('staff', 'biz.stories.publish', '{"story":{"photo":null,"text":{"pl":""},"action":null,"hours":5}}', 'invalid', 'hours');
  perform pg_temp.bad('staff', 'biz.stories.publish', '{"story":{"photo":null,"text":{"pl":"Wódka"},"action":null,"hours":6}}', 'alcohol', 'text.pl');
  perform pg_temp.bad('staff', 'biz.stories.publish', '{"story":{"photo":null,"text":{"pl":"A"},"action":{"to":"offer","id":"x"},"hours":6}}', 'not_found');
  perform pg_temp.bad('staff', 'biz.stories.publish', '{"story":{"photo":null,"text":{"pl":"A"},"action":{"to":"place"},"hours":6}}', 'invalid', 'action');
  v := pg_temp.good('staff', 'biz.stories.publish', '{"story":{"photo":null,"text":{"pl":"A"},"action":{"to":"menu","id":"x"},"hours":48}}');
  perform pg_temp.yes('przycisk do menu, u gościa ten sam', v -> 'action' = '{"to":"menu"}' and (select private.story_view(x, null) -> 'action' = '{"to":"menu"}' from public.stories x where x.id = (v ->> 'id')::uuid));
  for i in 1..2 loop
    perform pg_temp.good('staff', 'biz.stories.publish', '{"story":{"photo":null,"text":{"pl":"A"},"action":null,"hours":48}}');
  end loop;
  perform pg_temp.bad('staff', 'biz.stories.publish', '{"story":{"photo":null,"text":{"pl":"A"},"action":null,"hours":6}}', 'limit', 'stories');
  update public.feature_flags set is_on = false where key = 'stories';
  perform pg_temp.bad('staff', 'biz.stories.publish', '{"story":{"photo":null,"text":{"pl":"A"},"action":null,"hours":6}}', 'not_allowed', 'off');
  update public.feature_flags set is_on = true where key = 'stories';
  perform pg_temp.good('staff', 'biz.stories.remove', jsonb_build_object('storyId', s));
  perform pg_temp.yes('relacja zniknęła', jsonb_array_length(pg_temp.good('staff', 'biz.stories.list')) = 4);

  insert into public.saved_events (user_id, event_id) values ('00000000-0000-4000-8000-000000000003', e::uuid);
  v := pg_temp.good('owner', 'biz.events.cancel', jsonb_build_object('eventId', e));
  perform pg_temp.yes('odwołane drugi raz bez drugiej wiadomości', v -> 'cancelled' = 'true' and pg_temp.good('owner', 'biz.events.cancel', jsonb_build_object('eventId', e)) = v
    and (select count(*) from public.notifications where kind = 'event_cancelled') = 1);
  perform pg_temp.bad('owner', 'biz.events.save', jsonb_build_object('eventId', e, 'event', event), 'not_allowed', 'state');
  perform pg_temp.bad('owner', 'biz.events.cancel', '{"eventId":"x"}', 'not_found');
end $$;

/* ───────────────────────────────────────────────────────────────── opinie ── */

do $$
declare
  v jsonb;
  r text;
begin
  insert into public.reviews (venue_id, user_id, stars, text, visited_on) values ('v1', '00000000-0000-4000-8000-000000000003', 5, 'Bardzo dobra kawa', current_date) returning id into r;
  v := pg_temp.good('staff', 'biz.reviews.list', '{"unanswered":true}');
  perform pg_temp.yes('kształt Review', pg_temp.keys(v #> '{items,0}') = 'at author id mine reply stars text visitedOn' and v #>> '{items,0,author}' = 'Ola');
  v := pg_temp.good('owner', 'biz.reviews.reply', jsonb_build_object('reviewId', r, 'text', 'Dziękujemy'));
  v := pg_temp.good('owner', 'biz.reviews.reply', jsonb_build_object('reviewId', r, 'text', 'Dziękujemy!'));
  perform pg_temp.yes('poprawka nie dzwoni', v #>> '{reply,text}' = 'Dziękujemy!' and (select count(*) from public.notifications where kind = 'review_reply') = 1);
  perform pg_temp.yes('bez odpowiedzi nie ma', pg_temp.good('staff', 'biz.reviews.list', '{"unanswered":true}') -> 'items' = '[]' and jsonb_array_length(pg_temp.good('staff', 'biz.reviews.list') -> 'items') = 1);
  perform pg_temp.bad('owner', 'biz.reviews.reply', jsonb_build_object('reviewId', r, 'text', ' '), 'invalid', 'text');
  perform pg_temp.bad('owner', 'biz.reviews.reply', '{"reviewId":"x","text":"A"}', 'not_found');
  v := pg_temp.good('owner', 'biz.reviews.reply', jsonb_build_object('reviewId', r, 'text', null));
  perform pg_temp.yes('odpowiedź usunięta', v -> 'reply' = 'null');
end $$;

/* ─────────────────────────────────────────────────────── stojaki i prośba o plan ── */

do $$
declare
  v jsonb;
  o text;
  qr text;
  ours text;
  args jsonb := '{"quantity":3,"design":{"color":"white","caption":"Zapraszamy"},"delivery":"courier","address":{"name":"Test","street":"Rynek 1","postCode":"31-001","city":"Kraków","phone":"123 456 789"}}';
  invoice jsonb := '{"company":"Test sp. z o.o.","nip":"PL 526-025-02-74","address":"Rynek 1, Kraków","email":"Biuro@Test.pl"}';
begin
  v := pg_temp.good('owner', 'biz.stands.order', args);
  o := v ->> 'id';
  perform pg_temp.yes('kształt StandOrder', pg_temp.keys(v) = 'address createdAt delivery design discountGrosze id itemsGrosze kind paid plan quantity reason shippingGrosze status stickers tracking updatedAt');
  perform pg_temp.yes('cena z bazy', v ->> 'itemsGrosze' = '24900' and v ->> 'shippingGrosze' = '1900' and v ->> 'status' = 'requested');
  perform pg_temp.bad('owner', 'biz.stands.order', args, 'limit', 'requests');
  perform pg_temp.yes('w kolejce', exists (select 1 from public.queue_items where kind = 'stand_order' and ref_id = o and status = 'open'));
  perform pg_temp.bad('owner', 'biz.stands.order', args || '{"design":{"color":"white","caption":"Piwo 5 zł"}}', 'alcohol', 'design.caption');
  perform pg_temp.bad('owner', 'biz.stands.order', args || '{"quantity":2,"address":{"postCode":"123"}}', 'invalid', 'address.postCode');
  insert into public.stands (venue_id, type, code, active, order_id) values ('v1', 'stand', 'CCCC4444', false, o::uuid);
  v := pg_temp.good('owner', 'biz.stands.cancelOrder', jsonb_build_object('orderId', o));
  perform pg_temp.yes('odwołane, kody znikają', v ->> 'status' = 'cancelled' and not exists (select 1 from public.stands where code = 'CCCC4444')
    and pg_temp.good('owner', 'biz.stands.cancelOrder', jsonb_build_object('orderId', o)) = v and not exists (select 1 from public.queue_items where ref_id = o and status = 'open'));
  perform pg_temp.bad('owner', 'biz.stands.cancelOrder', '{"orderId":"x"}', 'not_found');
  update public.stand_orders set status = 'shipped' where id = o::uuid;
  perform pg_temp.bad('owner', 'biz.stands.cancelOrder', jsonb_build_object('orderId', o), 'not_allowed', 'state');
  v := pg_temp.good('owner', 'biz.stands.list');
  perform pg_temp.yes('kształt Stand', pg_temp.keys(v #> '{stands,0}') = 'active code id lastTapAt type' and jsonb_array_length(v -> 'orders') = 1);
  select id into qr from public.stands where code = 'AAAA2222';
  select id into ours from public.stands where code = 'BBBB3333';
  perform pg_temp.bad('owner', 'biz.stands.replaceCode', jsonb_build_object('standId', ours), 'not_allowed', 'state');
  perform pg_temp.bad('owner', 'biz.stands.replaceCode', '{"standId":"x"}', 'not_found');
  for i in 1..3 loop
    v := pg_temp.good('owner', 'biz.stands.replaceCode', jsonb_build_object('standId', qr));
  end loop;
  perform pg_temp.yes('nowy kod, stary nie działa', v ->> 'code' ~ '^[2-9A-HJKMNP-Z]{8}$' and not exists (select 1 from public.stands where code = 'AAAA2222'));
  perform pg_temp.bad('owner', 'biz.stands.replaceCode', jsonb_build_object('standId', qr), 'limit', 'requests');

  v := pg_temp.good('owner', 'biz.plan.request', jsonb_build_object('plan', 'pro', 'period', 'month', 'invoice', invoice)) -> 'request';
  perform pg_temp.yes('kształt BillingRequest', pg_temp.keys(v) = 'createdAt id invoice period plan priceGrosze reason status');
  perform pg_temp.yes('cena założyciela, NIP bez kresek', v ->> 'priceGrosze' = '7900' and v #>> '{invoice,nip}' = '5260250274' and v #>> '{invoice,email}' = 'biuro@test.pl');
  perform pg_temp.bad('owner', 'biz.plan.request', jsonb_build_object('plan', 'pro', 'period', 'year', 'invoice', invoice), 'conflict', 'already_open');
  perform pg_temp.bad('owner', 'biz.plan.request', jsonb_build_object('plan', 'vip', 'period', 'year', 'invoice', invoice), 'invalid', 'period');
  perform pg_temp.bad('owner', 'biz.plan.request', jsonb_build_object('plan', 'pro', 'period', 'month', 'invoice', invoice || '{"nip":"1234567890"}'), 'invalid', 'invoice.nip');
  o := v ->> 'id';
  v := pg_temp.good('owner', 'biz.plan.cancelRequest', jsonb_build_object('requestId', o));
  perform pg_temp.yes('prośba cofnięta', v -> 'request' = 'null' and not exists (select 1 from public.queue_items where ref_id = o and status = 'open'));
  perform pg_temp.bad('owner', 'biz.plan.cancelRequest', '{"requestId":"x"}', 'not_found');
end $$;

/* ─────────────────────────────────────────────────────── obrona i podsumowanie ── */

do $$
declare n integer;
begin
  begin
    update public.offers set title = '{"pl":"Darmowe piwo","en":"","it":""}';
    raise 'FAIL baza przyjęła alkohol w ofercie';
  exception when raise_exception then
    if sqlerrm <> 'alcohol' then raise; end if;
  end;
  perform pg_temp.yes('pomocnicze są zamknięte', not has_function_privilege('authenticated', 'private.plan_state(text)', 'execute') and not has_function_privilege('anon', 'private.biz_venue(text, text)', 'execute')
    and not has_function_privilege('anon', 'public.api_biz_plan_get(jsonb)', 'execute'));
  select count(*) into n from (select method from seen group by method having count(*) = 2) s;
  if n <> 33 then raise 'FAIL sprawdzono % metod z 33: %', n, (select string_agg(method, ', ') from (select method from seen group by method having count(*) < 2) x); end if;
  raise notice 'firma-lokal: % metod, droga dobra i odmowa, wszystko się zgadza', n;
end $$;
