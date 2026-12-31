-- Miasto, część druga, funkcje: obserwowane, polecanie sąsiadów, podpowiedzi, liczby mapy, filtry, przypomnienia (tabele: 0024).
-- Liczby i teksty z src/view/config/business.ts. Kto, kiedy i co dostaje, opisuje docs/KONTRAKT.md.

insert into public.app_config (key, value) values
  ('fresh', $cfg${"venueDays":30,"eventHours":48}$cfg$),
  ('trait', $cfg${"max":5}$cfg$),
  ('traits', $cfg${"specialty_coffee":{"name":{"pl":"Kawa speciality","en":"Specialty coffee","it":"Caffè specialty"},"kinds":["cafe","sweets","restaurant"]},"all_day_breakfast":{"name":{"pl":"Śniadania cały dzień","en":"All-day breakfast","it":"Colazione tutto il giorno"},"kinds":["cafe","sweets","restaurant","bar"]},"own_bakery":{"name":{"pl":"Własne wypieki","en":"Baked in house","it":"Forno proprio"},"kinds":["cafe","sweets","restaurant"]},"plant_based":{"name":{"pl":"Kuchnia roślinna","en":"Plant-based","it":"Cucina vegetale"},"kinds":["cafe","sweets","restaurant","bar"]},"gluten_free":{"name":{"pl":"Coś bez glutenu","en":"Gluten-free options","it":"Opzioni senza glutine"},"kinds":["cafe","sweets","restaurant","bar"]},"late_kitchen":{"name":{"pl":"Kuchnia do późna","en":"Late kitchen","it":"Cucina fino a tardi"},"kinds":["restaurant","bar","club"]},"natural_wine":{"name":{"pl":"Naturalne wina","en":"Natural wine","it":"Vini naturali"},"kinds":["restaurant","bar","shop"]},"cocktails":{"name":{"pl":"Koktajle","en":"Cocktails","it":"Cocktail"},"kinds":["restaurant","bar","club"]},"alcohol_free":{"name":{"pl":"Dobre bez alkoholu","en":"Good without alcohol","it":"Buono anche analcolico"},"kinds":["cafe","restaurant","bar","club"]},"live_music":{"name":{"pl":"Muzyka na żywo","en":"Live music","it":"Musica dal vivo"},"kinds":["cafe","restaurant","bar","club","culture"]},"vinyl":{"name":{"pl":"Winyle","en":"Vinyl","it":"Vinili"},"kinds":["cafe","bar","club","culture","shop"]},"board_games":{"name":{"pl":"Planszówki","en":"Board games","it":"Giochi da tavolo"},"kinds":["cafe","bar","culture","shop"]},"handmade":{"name":{"pl":"Rękodzieło","en":"Handmade","it":"Fatto a mano"},"kinds":["shop","culture","beauty"]},"second_hand":{"name":{"pl":"Z drugiej ręki","en":"Second hand","it":"Seconda mano"},"kinds":["shop"]},"garden":{"name":{"pl":"Ogródek","en":"Outdoor seating","it":"Tavoli all’aperto"},"kinds":null},"view":{"name":{"pl":"Z widokiem","en":"With a view","it":"Con vista"},"kinds":null},"dogs":{"name":{"pl":"Z psem","en":"Dogs welcome","it":"Cani benvenuti"},"kinds":null},"kids":{"name":{"pl":"Z dziećmi","en":"Good with kids","it":"Bene con i bambini"},"kinds":null},"laptops":{"name":{"pl":"Z laptopem","en":"Laptop friendly","it":"Con il portatile"},"kinds":["cafe","sweets","restaurant","bar","culture","stay"]},"step_free":{"name":{"pl":"Bez schodów","en":"Step-free","it":"Senza gradini"},"kinds":null}}$cfg$),
  ('popular', $cfg${"days":90,"minGuests":10}$cfg$),
  ('recommend', $cfg${"max":5,"nearM":700,"beside":8}$cfg$),
  ('follow', $cfg${"max":200,"perVenueHours":24,"perDay":3,"settleMinutes":10,"newsHours":36,"listDays":30}$cfg$),
  ('discover', $cfg${"perDay":1,"perWeek":3,"settleMinutes":30,"venueHours":72,"eventHours":48,"eventDaysAhead":21}$cfg$),
  ('remind', $cfg${"from":"10:00","to":"20:00"}$cfg$)
on conflict (key) do update set value = excluded.value, updated_at = now();

-- Powiadomienia mają też inne części aplikacji: dokładamy swoje, reszty nie ruszamy.
update public.app_config c set updated_at = now(), value = c.value || $cfg${"follow_offer":{"topic":"follows","push":true,"to":"venue","title":{"pl":"Nowa oferta w obserwowanych","en":"New offer at a place you follow","it":"Nuova offerta da un locale che segui"},"body":{"pl":"{venue}: {offer}","en":"{venue}: {offer}","it":"{venue}: {offer}"}},"follow_event":{"topic":"follows","push":true,"to":"event","title":{"pl":"Nowe wydarzenie w obserwowanych","en":"New event at a place you follow","it":"Nuovo evento in un locale che segui"},"body":{"pl":"{venue}: „{event}”, {date} o {time}","en":"{venue}: “{event}”, {date} at {time}","it":"{venue}: “{event}”, {date} alle {time}"}},"follow_story":{"topic":"follows","push":true,"to":"venue","title":{"pl":"Nowa relacja w obserwowanych","en":"New story from a place you follow","it":"Nuova storia da un locale che segui"},"body":{"pl":"{venue}. {text}","en":"{venue}. {text}","it":"{venue}. {text}"}},"discover_venue":{"topic":"discover","push":true,"to":"venue","title":{"pl":"Nowe miejsce w Twoim guście","en":"A new place you might like","it":"Un posto nuovo che fa per te"},"body":{"pl":"{venue}. {kind}, {place}","en":"{venue}. {kind}, {place}","it":"{venue}. {kind}, {place}"}},"discover_event":{"topic":"discover","push":true,"to":"event","title":{"pl":"Wydarzenie w Twoim guście","en":"An event you might like","it":"Un evento che fa per te"},"body":{"pl":"„{event}”, {place}, {date} o {time}","en":"“{event}”, {place}, {date} at {time}","it":"“{event}”, {place}, {date} alle {time}"}},"event_reminder":{"topic":"bookings","push":true,"to":"event","title":{"pl":"Jutro, {date} o {time}","en":"Tomorrow, {date} at {time}","it":"Domani, {date} alle {time}"},"body":{"pl":"„{event}”, {place}. Masz to w zapisanych.","en":"“{event}”, {place}. It is on your saved list.","it":"“{event}”, {place}. È tra i tuoi salvati."}},"biz_recommended":{"topic":"always","push":false,"to":"biz_venue","title":{"pl":"Inny lokal Was poleca","en":"Another venue recommends you","it":"Un altro locale vi consiglia"},"body":{"pl":"{other} ma {venue} na swojej wizytówce, wśród polecanych.","en":"{other} has {venue} on its page, among the places it recommends.","it":"{other} ha {venue} sulla sua scheda, tra i consigliati."}}}$cfg$ where c.key = 'notifications';

/* ═══════════════════════════════════════════════ zmiany w cudzych funkcjach ═══ */

/**
 * Wizytówkę, powiadomienia, eksport i zegar dzieli kilka części aplikacji. Zmieniamy w nich tylko swoje zdanie w tym, co
 * akurat jest w bazie, i zatrzymujemy migrację, gdy tego zdania nie ma. Znika razem z połączeniem.
 */
create function pg_temp.patch(f regprocedure, was text, becomes text) returns void
language plpgsql as $$
declare body text := pg_get_functiondef(f);
begin
  if length(body) - length(replace(body, was, '')) <> length(was) then
    raise exception 'W % nie ma dokładnie jednego: %', f, was;
  end if;
  execute replace(body, was, becomes);
end $$;

/* ─────────────────────────────────────────────── z czego lokal słynie ── */

/** Kolejność z `TRAITS`: jsonb jej nie pamięta. */
create function private.trait_keys() returns text[]
language sql immutable parallel safe set search_path = '' as $$ select array['specialty_coffee', 'all_day_breakfast', 'own_bakery', 'plant_based', 'gluten_free', 'late_kitchen', 'natural_wine', 'cocktails', 'alcohol_free', 'live_music', 'vinyl', 'board_games', 'handmade', 'second_hand', 'garden', 'view', 'dogs', 'kids', 'laptops', 'step_free'] $$;
create function private.in_trait_order(t text[]) returns text[]
language sql immutable parallel safe set search_path = '' as $$
  select coalesce(array_agg(k order by i), '{}') from unnest(private.trait_keys()) with ordinality u(k, i) where k = any (t);
$$;
create function private.trait_words(t text[]) returns text
language sql stable security definer set search_path = '' as $$
  select string_agg(concat_ws(' · ', n ->> 'pl', n ->> 'en', n ->> 'it'), ' · ') from unnest(t) k cross join lateral (select private.cfg('traits', k, 'name') as n) z;
$$;

select pg_temp.patch('private.search_words(public.venues)', 'private.kind_words(coalesce(x.kind, ''other'')), x.district,',
  'private.kind_words(coalesce(x.kind, ''other'')), private.trait_words(x.traits), x.district,');
drop trigger venues_search on public.venues;
create trigger venues_search before insert or update of name, kind, district, tagline, traits on public.venues
  for each row execute function private.keep_search();

select pg_temp.patch('public.api_biz_venue_update(jsonb)', '  if t ? ''hidden'' then', $new$  if t ? 'traits' then
    n.traits := private.a_enums(t, 'traits', private.trait_keys());
    if n.traits is null then
      perform private.bad('traits', 'format');
    elsif cardinality(n.traits) > private.cfg_int('trait', 'max') then
      perform private.bad('traits', 'too_big');
    end if;
    n.traits := private.in_trait_order(n.traits);
  end if;
  if t ? 'hidden' then$new$);
select pg_temp.patch('public.api_biz_venue_update(jsonb)', 'moods = n.moods,', 'moods = n.moods, traits = n.traits,');

/** „Zadbane 3 dni temu” na wizytówce liczy się od zmian, które gość widzi: opis, godziny, zdjęcia, menu. Odmowa cofa także to. */
select pg_temp.patch('private.lok_write(text, jsonb, boolean, boolean)', '    perform private.lock_venue(c.v);', $new$    perform private.lock_venue(c.v);
    if m in ('biz.venue.update', 'biz.hours.save') or m like 'biz.photos.%' or m like 'biz.menu.%' then
      update public.venues x set edited_at = now() where x.id = c.v;
    end if;$new$);

/* ──────────────────────────────────────────────────── lokal, który odchodzi ── */

create function private.venue_gone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.follows f where f.venue_id = new.id;
  delete from public.venue_recommendations r where new.id in (r.venue_id, r.other_id);
  return null;
end $$;
create trigger venues_gone after update of removed_at on public.venues
  for each row when (old.removed_at is null and new.removed_at is not null) execute function private.venue_gone();

/* ═══════════════════════════════════════════════════════════════ wizytówka ═══ */

/** Ile różnych osób stuknęło w tym czasie. Jeden stały gość to nadal jedna osoba, a próby zespołu się nie liczą. */
create function private.guests_lately(v text) returns integer
language sql stable security definer set search_path = '' as $$
  select count(distinct t.user_id)::integer from public.taps t
   where t.venue_id = v and not t.test and t.at > now() - make_interval(days => private.cfg_int('popular', 'days'));
$$;
create function private.is_fresh(since timestamptz) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(since > now() - make_interval(days => private.cfg_int('fresh', 'venueDays')), false);
$$;

select pg_temp.patch('private.venue_card(text, uuid, double precision, double precision)',
  '''visits'', (select count(*) from public.taps t where t.user_id = me and t.venue_id = v));', $new$'visits', (select count(*) from public.taps t where t.user_id = me and t.venue_id = v),
    'traits', to_jsonb(x.traits),
    'followed', exists (select 1 from public.follows f where f.user_id = me and f.venue_id = v),
    'mine', exists (select 1 from public.venue_members m where m.user_id = me and m.venue_id = v),
    'isNew', private.is_fresh(x.public_since),
    'popular', private.guests_lately(v) >= private.cfg_int('popular', 'minGuests'));$new$);
select pg_temp.patch('private.venue_detail(text, uuid, jsonb)', '''preview'', not private.is_public(v),', '''preview'', not private.is_public(v), ''updatedAt'', private.iso(x.edited_at),');
select pg_temp.patch('private.venue_detail(text, uuid, jsonb)', '''my'', jsonb_build_object(',
  '''my'', jsonb_build_object(''followNotify'', (select f.notify_at is not null from public.follows f where f.user_id = me and f.venue_id = v), ');

select pg_temp.patch('private.biz_venue(text, text)', '''moods'', to_jsonb(x.moods),',
  '''moods'', to_jsonb(x.moods), ''traits'', to_jsonb(x.traits), ''followers'', (select count(*) from public.follows f where f.venue_id = v),');
select pg_temp.patch('public.api_biz_results_get(jsonb)', '    ''before'', before);',
  $new$    -- tylko liczby: kto obserwuje, wie wyłącznie ta osoba
    'followers', (select jsonb_build_object('now', count(*), 'new', count(*) filter (where f.at >= a and f.at < b)) from public.follows f where f.venue_id = v),
    'before', before);$new$);

/* ─────────────────────────────────────────── wydarzenia i przypomnienie ── */

/** Dzień wcześniej o tej samej godzinie, ale nigdy przed `remind.from` ani po `remind.to`. */
create function private.remind_at(starts timestamptz, tz text) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select private.wall((starts at time zone tz)::date - 1,
    greatest(private.cfg_text('remind', 'from'), least(private.cfg_text('remind', 'to'), private.hhmm(starts, tz))), tz);
$$;
/** Kiedy przyjdzie wiadomość o zapisanym wydarzeniu. null = nie przyjdzie. */
create function private.remind_of(me uuid, e uuid) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select r.at from public.saved_events s join public.events x on x.id = s.event_id left join public.venues v on v.id = x.venue_id
   cross join lateral (select private.remind_at(x.starts_at, coalesce(v.timezone, private.cfg_text('city', 'timezone'))) as at) r
   where s.user_id = me and s.event_id = e and s.remind and x.cancelled_at is null and s.reminded_for is distinct from x.starts_at and r.at > now();
$$;

select pg_temp.patch('private.event_card(uuid, uuid, double precision, double precision)',
  '''saved'', exists (select 1 from public.saved_events s where s.user_id = me and s.event_id = x.id))', $new$'saved', exists (select 1 from public.saved_events s where s.user_id = me and s.event_id = x.id),
    'district', v.district, 'isNew', x.created_at > now() - make_interval(hours => private.cfg_int('fresh', 'eventHours')), 'remindAt', private.iso(private.remind_of(me, x.id)))$new$);

/** Wydarzenia, na które można jeszcze pójść i które mieszczą się w planie lokalu. To samo co `event_visible`, tylko dla całego miasta naraz. */
create function private.coming_events() returns table (id uuid, venue_id text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return query
  with coming as materialized (
    select x.id, x.venue_id, row_number() over (partition by x.venue_id order by x.created_at desc, x.id desc) as place
      from public.events x where x.cancelled_at is null and x.removed_at is null and private.event_end(x.starts_at, x.ends_at) > now()
  ), room as materialized (
    select z.id, (private.limits_of(z.id) ->> 'upcomingEvents')::integer as most from public.venues z where z.id in (select c.venue_id from coming c) and private.is_public(z.id)
  )
  select c.id, c.venue_id from coming c left join room on room.id = c.venue_id where c.venue_id is null or c.place <= room.most;
end $$;

create or replace function public.api_events_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.viewer();
  near jsonb := private.a_place(p, 'near');
  d1 date := private.a_date(p, 'from', false);
  d2 date := private.a_date(p, 'to', false);
  kinds text[] := nullif(private.a_enums(p, 'kinds', array['music', 'party', 'food', 'art', 'market', 'film', 'workshop', 'other']), '{}');
  q text := left(coalesce(p ->> 'q', ''), 100);
  quarter text := private.a_district(p);
  mine boolean := coalesce(p -> 'followed' = 'true', false);
  tz text := private.cfg_text('city', 'timezone');
  ids text[];
  pg record;
begin
  if mine and me is null then perform private.fail('not_signed_in'); end if;
  perform private.ok();
  select array_agg(e.id::text order by e.starts_at, e.id) into ids
    from private.coming_events() shown join public.events e on e.id = shown.id left join public.venues v on v.id = e.venue_id
   -- to, co zaczęło się wcześniej i jeszcze trwa, też należy do tych dni
   where (d1 is null or private.event_end(e.starts_at, e.ends_at) > private.wall(d1, '00:00', tz))
     and (d2 is null or e.starts_at < private.wall(d2 + 1, '00:00', tz))
     and (kinds is null or e.kind = any (kinds)) and (p -> 'free' is distinct from 'true' or e.price_grosze = 0)
     and (quarter is null or private.bare(v.district) = quarter)
     and (not mine or exists (select 1 from public.follows f where f.user_id = me and f.venue_id = e.venue_id))
     and (btrim(q) = '' or private.has_words(private.bare(concat_ws(' · ', e.title ->> 'pl', e.title ->> 'en', e.title ->> 'it',
       case when e.title is null then concat_ws(' · ', e.title_pl, e.title_en, e.title_it) end,
       coalesce(v.name, e.spot ->> 'name', e.place), v.district, private.kind_words(coalesce(e.kind, 'other')))), q));
  pg := private.page(ids, p);
  return jsonb_build_object('cursor', pg.cursor, 'total', coalesce(cardinality(ids), 0), 'items', coalesce((
    select jsonb_agg(private.event_card(u.id::uuid, me, private.lat(near), private.lng(near)) order by u.i) from unnest(pg.page) with ordinality u(id, i)), '[]'));
end $$;

/* ═══════════════════════════════════════════════════════════════════ miasto ═══ */

/** Dzielnica z filtra, tak samo zapisana jak ta, z którą ją porównamy: „podgorze” to też Podgórze. */
create function private.a_district(p jsonb) returns text
language sql immutable set search_path = '' as $$
  select nullif(private.bare(btrim(left(p ->> 'district', 100))), '');
$$;

create or replace function public.api_venues_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.viewer();
  near jsonb := private.a_place(p, 'near');
  way text := coalesce(private.a_enum(p, 'sort', array['smart', 'near', 'rating', 'new', 'cheap', 'popular'], false), 'smart');
  kinds text[] := nullif(private.a_enums(p, 'kinds', array['cafe', 'sweets', 'restaurant', 'bar', 'club', 'culture', 'shop', 'beauty', 'stay', 'other']), '{}');
  tastes text[] := nullif(private.a_enums(p, 'moods', array['calm', 'foodie', 'culture', 'party', 'romantic', 'outdoors']), '{}');
  famous text[] := nullif(private.a_enums(p, 'traits', private.trait_keys()), '{}');
  within numeric := private.a_filter(p, 'withinM');
  dear numeric := private.a_filter(p, 'maxPriceLevel');
  stars numeric := private.a_filter(p, 'minRating');
  quarter text := private.a_district(p);
  q text := left(coalesce(p ->> 'q', ''), 100);
  only_open boolean := coalesce(p -> 'openNow' = 'true', false);
  only_offer boolean := coalesce(p -> 'hasOffer' = 'true', false);
  only_booking boolean := coalesce(p -> 'takesBookings' = 'true', false);
  only_event boolean := coalesce(p -> 'hasEvent' = 'true', false);
  only_followed boolean := coalesce(p -> 'followed' = 'true', false);
  liked text[];
  paid text[];
  rest text[];
  ids text[];
  marked text[];
  pg record;
begin
  if way = 'near' and near is null then perform private.bad('near', 'required'); end if;
  if p ? 'minRating' and (stars is null or stars not between 1 and 5) then perform private.bad('minRating', 'format'); end if;
  if only_followed and me is null then perform private.fail('not_signed_in'); end if;
  perform private.ok();
  select x.interests into liked from public.profiles x where x.id = me;
  with city as (
    select x.id, x.kind, x.lat, x.lng, x.price_level, coalesce(x.public_since, x.created_at) as since,
           private.dist(private.lat(near), private.lng(near), x.lat, x.lng) as far
      from public.venues x
     where x.status = 'verified' and not x.hidden and x.removed_at is null
       and (kinds is null or x.kind = any (kinds)) and (tastes is null or x.moods && tastes) and (famous is null or x.traits && famous)
       and (quarter is null or private.bare(x.district) = quarter)
       and (not only_followed or exists (select 1 from public.follows f where f.user_id = me and f.venue_id = x.id))
       and (dear is null or x.price_level <= dear) and private.has_words(x.search, q)
  ), found as materialized (
    select c.*, c.id in (select private.open_now()) as is_open,
           c.id in (select f.venue_id from private.first_offers() f where way = 'smart' or only_offer) as offers
      from city c where (within is null or near is null or c.far <= within)
  ), crowd as materialized (
    -- różne osoby, nie stuknięcia; poniżej progu liczba nic nie znaczy
    select t.venue_id, count(distinct t.user_id) as n from public.taps t
     where way = 'popular' and not t.test and t.at > now() - make_interval(days => private.cfg_int('popular', 'days'))
     group by t.venue_id having count(distinct t.user_id) >= private.cfg_int('popular', 'minGuests')
  ), kept as (
    select f.*, way = 'smart' and (private.limits_of(f.id) ->> 'sponsored')::boolean as ad,
      case
        when way = 'near' then f.far::numeric
        when way = 'new' then -extract(epoch from f.since)
        when way = 'cheap' then coalesce(f.price_level, 9)
        when way = 'popular' and f.id in (select c.venue_id from crowd c) then (select -1000 - c.n from crowd c where c.venue_id = f.id)
        -- jedna piątka nie wygrywa z długim rzędem dobrych opinii
        when way in ('rating', 'popular') then case when r.v is null then 0 else -((r.v ->> 'average')::numeric * (r.v ->> 'count')::numeric + 12) / ((r.v ->> 'count')::numeric + 3) end
        else -(case when f.is_open then 100 else 0 end
          + 10 * (select count(*) from unnest(liked) l where private.cfg('interests', l, 'kinds') ? f.kind)
          + case when f.offers then 5 else 0 end - coalesce(least(20, f.far / 250.0), 0)) end as rank
      from found f cross join lateral (select case when way in ('rating', 'popular') or stars is not null then private.rating_of(f.id) end as v) r
     where (not only_open or f.is_open) and (not only_offer or f.offers) and (not only_booking or private.takes_bookings(f.id))
       and (stars is null or (r.v ->> 'average')::numeric >= stars)
       and (not only_event or f.id in (select e.venue_id from private.coming_events() e where e.venue_id is not null))
  )
  select coalesce(array_agg(k.id order by k.rank, k.id) filter (where k.ad), '{}'), coalesce(array_agg(k.id order by k.rank, k.id) filter (where not k.ad), '{}')
    into paid, rest from kept k;
  if way = 'smart' then
    select s.ids, s.marked into ids, marked from private.smart_order(paid, rest, private.a_limit(p)) s;
  else
    ids := rest;
  end if;
  pg := private.page(ids, p);
  return jsonb_build_object('cursor', pg.cursor, 'total', cardinality(ids), 'items', coalesce((
    select jsonb_agg(private.venue_card(u.id, me, private.lat(near), private.lng(near))
      || case when way = 'smart' then jsonb_build_object('sponsored', u.id = any (marked)) else '{}' end order by u.i)
      from unnest(pg.page) with ordinality u(id, i)), '[]'));
end $$;

create or replace function public.api_venues_pins(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.viewer();
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'kind', coalesce(x.kind, 'other'), 'lat', x.lat, 'lng', x.lng,
        'open', o.id is not null, 'offer', f.venue_id is not null,
        'sponsored', (private.limits_of(x.id) ->> 'sponsored')::boolean,
        'visited', exists (select 1 from public.taps t where t.user_id = me and t.venue_id = x.id),
        'district', x.district, 'traits', to_jsonb(x.traits), 'rating', private.rating_of(x.id) -> 'average',
        'cover', (select h.photo from public.venue_photos h where h.venue_id = x.id order by h.pos, h.created_at, h.id limit 1),
        'followed', exists (select 1 from public.follows w where w.user_id = me and w.venue_id = x.id),
        'saved', exists (select 1 from public.saved_venues s where s.user_id = me and s.venue_id = x.id),
        'isNew', private.is_fresh(x.public_since)) order by x.id)
      from (select * from public.venues z where z.status = 'verified' and not z.hidden and z.removed_at is null order by z.id limit 1000) x
      left join (select private.open_now() as id) o on o.id = x.id
      left join private.first_offers() f on f.venue_id = x.id), '[]');
end $$;

/** Obok: najpierw ci, których lokal sam poleca, potem najbliżsi. `why` mówi gościowi, skąd się tu wzięli. */
create function public.api_venues_nearby(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.viewer();
  near jsonb := private.a_place(p, 'near');
  v public.venues;
  most integer := private.cfg_int('recommend', 'beside');
begin
  perform private.ok();
  select * into v from public.venues x where x.id = p ->> 'venueId';
  if v.id is null or not private.may_see(v.id, me) then perform private.not_found(); end if;
  return (
    with chosen as (
      select r.other_id as id, case when private.is_mutual(r) then 'mutual' else 'recommends' end as why, r.place as n
        from public.venue_recommendations r where r.venue_id = v.id and r.is_on and not r.refused and private.is_public(r.other_id)
    ), beside as (
      select x.id, 'near' as why, private.dist(v.lat, v.lng, x.lat, x.lng) as n from public.venues x
       where x.status = 'verified' and not x.hidden and x.removed_at is null and x.id <> v.id and x.id not in (select c.id from chosen c)
         and private.dist(v.lat, v.lng, x.lat, x.lng) <= private.cfg_int('recommend', 'nearM')
       order by 3, 1 limit most
    ), them as (select c.*, 0 as pile from chosen c union all select b.*, 1 from beside b order by pile, n, id limit most)
    select coalesce(jsonb_agg(jsonb_build_object('venue', private.venue_card(t.id, me, private.lat(near), private.lng(near)), 'why', t.why,
        'fromM', private.dist(v.lat, v.lng, x.lat, x.lng)) order by t.pile, t.n, t.id), '[]')
      from them t join public.venues x on x.id = t.id);
end $$;
select private.expose('venues.nearby', 'public');

/* ─────────────────────────────────────────────────── słowa pod wyszukiwarką ── */

create function private.plain_words(t text) returns text
language sql immutable parallel safe set search_path = '' as $$ select btrim(regexp_replace(private.bare(t), '[^a-z0-9]+', ' ', 'g')) $$;
/** 0 = zaczyna się tak, 1 = tak zaczyna się któreś słowo, 2 = jest gdzieś w środku, null = nie ma. */
create function private.word_rank(q text, variadic texts text[]) returns integer
language sql immutable parallel safe set search_path = '' as $$
  select min(case strpos(w, q) when 0 then null when 1 then 0 else case when strpos(w, ' ' || q) > 0 then 1 else 2 end end)
    from (select private.plain_words(t) as w from unnest(texts) t) z;
$$;

create function public.api_search_suggest(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare q text := private.plain_words(left(coalesce(p ->> 'q', ''), 100));
begin
  if length(q) < 2 then return '[]'; end if;
  return coalesce((
    with town as materialized (
      select x.id, x.name, x.district, coalesce(x.kind, 'other') as kind, x.traits from public.venues x where x.status = 'verified' and not x.hidden and x.removed_at is null
    ), kinds as materialized (
      -- najpierw liczymy, potem porównujemy słowa: raz na rodzaj, a nie raz na lokal
      select t.kind, count(*) as n from town t group by t.kind
    ), known_for as materialized (
      select w.trait, count(*) as n from town t cross join lateral unnest(t.traits) w(trait) group by w.trait
    ), districts as materialized (
      select t.district, count(*) as n from town t where t.district is not null group by t.district
    ), said as materialized (
      -- jedno porównanie na trzy języki, a dopiero dla trafionych pytanie, czy gość to wydarzenie widzi
      select e.id, e.starts_at, coalesce(e.title ->> 'pl', e.title_pl) as pl, coalesce(e.title ->> 'en', e.title_en) as en, coalesce(e.title ->> 'it', e.title_it) as it from public.events e
       where e.cancelled_at is null and e.removed_at is null
         and strpos(private.plain_words(concat_ws(' ', coalesce(e.title ->> 'pl', e.title_pl), coalesce(e.title ->> 'en', e.title_en), coalesce(e.title ->> 'it', e.title_it))), q) > 0
    ), found as (
      select private.word_rank(q, t.name) as rank, 0 as pile, t.name || ' ' || t.id as name, jsonb_build_object('type', 'venue', 'id', t.id, 'district', t.district) as hit from town t
      union all
      select private.word_rank(q, e.pl, e.en, e.it), 1, private.iso(e.starts_at) || ' ' || e.id, jsonb_build_object('type', 'event', 'id', e.id)
        from said e where e.id in (select c.id from private.coming_events() c)
      union all
      select private.word_rank(q, k.word ->> 'pl', k.word ->> 'en', k.word ->> 'it'), 2, k.kind, jsonb_build_object('type', 'kind', 'kind', k.kind, 'count', k.n)
        from (select z.*, private.cfg('venue_kinds', z.kind) as word from kinds z) k
      union all
      select private.word_rank(q, k.word ->> 'pl', k.word ->> 'en', k.word ->> 'it'), 3, k.trait, jsonb_build_object('type', 'trait', 'trait', k.trait, 'count', k.n)
        from (select z.*, private.cfg('traits', z.trait, 'name') as word from known_for z) k
      union all
      select private.word_rank(q, k.district), 4, k.district, jsonb_build_object('type', 'district', 'district', k.district, 'count', k.n)
        from districts k
    )
    select jsonb_agg(case s.hit ->> 'type'
        when 'venue' then jsonb_build_object('type', 'venue', 'venue', private.venue_ref(s.hit ->> 'id'), 'district', s.hit -> 'district')
        when 'event' then (select jsonb_build_object('type', 'event', 'id', e.id, 'title', c -> 'title', 'startsAt', c -> 'startsAt', 'place', c #> '{place,name}')
          from public.events e cross join lateral private.event_card(e.id, null) c where e.id = (s.hit ->> 'id')::uuid)
        else s.hit end order by s.rank, s.pile, s.name collate "C")
      from (select f.rank, f.pile, f.hit, k.name from found f cross join lateral (select case when f.pile in (0, 4) then private.plain_words(f.name) || ' ' || f.name else f.name end as name) k
             where f.rank is not null order by f.rank, f.pile, k.name collate "C" limit 6) s), '[]');
end $$;
select private.expose('search.suggest', 'public');

/* ──────────────────────────────────────────────────────── liczby nad mapą ── */

create function public.api_map_stats(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.viewer();
  tz text := private.cfg_text('city', 'timezone');
  guests integer;
begin
  select count(distinct t.user_id) into guests from public.taps t
   where not t.test and t.at >= private.wall(private.work_day(now(), tz), private.cfg_text('day_starts'), tz);
  return jsonb_build_object(
    'city', jsonb_build_object(
      'venues', (select count(*) from public.venues x where x.status = 'verified' and not x.hidden and x.removed_at is null),
      'openNow', (select count(*) from private.open_now()),
      -- przy kilku osobach w mieście liczba mówiłaby o konkretnych ludziach
      'guestsToday', case when guests >= private.cfg_int('popular', 'minGuests') then guests end),
    'my', case when me is not null then (
      with cells as (select distinct t.cell from public.taps t where t.user_id = me and t.cell <> '-')
      select jsonb_build_object(
        'quarters', jsonb_build_object('seen', (select count(*) from cells), 'all', (select count(*) from (
          select private.fog_cell(v.lat, v.lng) from public.venues v
           where v.status = 'verified' and not v.hidden and v.removed_at is null and v.lat is not null and v.lng is not null
          union select c.cell from cells c) z)),
        'venues', (select count(distinct t.venue_id) from public.taps t where t.user_id = me and not t.test),
        'visits', (select count(*) from public.taps t where t.user_id = me and not t.test),
        'saved', (select count(*) from public.saved_venues s where s.user_id = me and private.is_public(s.venue_id)),
        'followed', (select count(*) from public.follows f where f.user_id = me and private.is_public(f.venue_id)),
        'discoveryPoints', (select coalesce(sum(l.points), 0) from public.points_ledger l where l.user_id = me and l.reason = 'first_visit'))) end);
end $$;
select private.expose('map.stats', 'public');

/* ═════════════════════════════════════════════════════════════ obserwowane ═══ */

/** Co lokal ma teraz do powiedzenia: działające oferty, wydarzenia, na które można pójść, żywe relacje. */
create function private.news_of(v text) returns table (kind text, id uuid, title jsonb, at timestamptz)
language sql stable security definer set search_path = '' as $$
  select 'offer', o.id, o.title, greatest(o.published_at, o.valid_from) from public.offers o where o.venue_id = v and o.removed_at is null and private.offer_status(o.id) = 'live'
  union all
  select 'event', e.id, coalesce(e.title, jsonb_build_object('pl', e.title_pl, 'en', e.title_en, 'it', e.title_it)), e.created_at from public.events e
   where e.venue_id = v and e.cancelled_at is null and private.event_end(e.starts_at, e.ends_at) > now() and private.event_visible(e.id, null)
  union all
  select 'story', s.id, s.text, s.published_at from private.live_stories(v) s;
$$;

create function public.api_follows_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  near jsonb := private.a_place(p, 'near');
begin
  perform private.ok();
  return (
    with mine as materialized (
      select f.venue_id, f.at as since, f.notify_at is not null as bell, n.kind, n.id, n.title, n.at,
             -- nowe jest to, co przyszło po tym, jak zacząłem obserwować i jak ostatnio tu zajrzałem
             n.at > greatest(f.at, u.follows_seen_at) as fresh
        from public.follows f join public.profiles u on u.id = f.user_id
        left join lateral (select z.* from private.news_of(f.venue_id) z
          where z.at > now() - make_interval(days => private.cfg_int('follow', 'listDays')) order by z.at desc, z.id desc limit 1) n on true
       where f.user_id = me and private.is_public(f.venue_id))
    select jsonb_build_object('fresh', count(*) filter (where m.fresh), 'items', coalesce(jsonb_agg(jsonb_build_object(
        'venue', private.venue_card(m.venue_id, me, private.lat(near), private.lng(near)), 'since', private.iso(m.since), 'notify', m.bell,
        'news', case when m.id is not null then jsonb_build_object('kind', m.kind, 'id', m.id, 'title', m.title, 'at', private.iso(m.at), 'isNew', m.fresh) end)
        order by m.at desc nulls last, m.since desc, m.venue_id), '[]')) from mine m);
end $$;
select private.expose('follows.list', 'user');

create function public.api_follows_set(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  v text := p ->> 'venueId';
  yes boolean := private.a_bool(p, 'following', true);
  bell boolean := private.a_bool(p, 'notify');
  old public.follows;
begin
  perform private.throttle(me);
  perform private.ok();
  if not yes then
    delete from public.follows f where f.user_id = me and f.venue_id = v;
    return '{"following":false,"notify":false}';
  end if;
  if not private.may_see(v, me) then perform private.not_found(); end if;
  perform private.lock_person(me);
  select * into old from public.follows f where f.user_id = me and f.venue_id = v;
  if old.user_id is null and (select count(*) from public.follows f where f.user_id = me) >= private.cfg_int('follow', 'max') then
    perform private.over_limit('follows', private.cfg_int('follow', 'max'));
  end if;
  bell := coalesce(bell, old.notify_at is not null);
  insert into public.follows as f (user_id, venue_id, notify_at) values (me, v, case when bell then now() end)
  on conflict (user_id, venue_id) do update set notify_at = case when bell then coalesce(f.notify_at, now()) end;
  return jsonb_build_object('following', true, 'notify', bell);
end $$;
select private.expose('follows.set', 'user');

create function public.api_follows_seen(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me();
begin
  perform private.throttle(me);
  update public.profiles x set follows_seen_at = now() where x.id = me;
  return '{"ok":true}';
end $$;
select private.expose('follows.seen', 'user');

/* ═══════════════════════════════════════════════ lokale polecają się nawzajem ═══ */

create function private.is_mutual(r public.venue_recommendations) returns boolean
language sql stable security definer set search_path = '' as $$
  select r.is_on and not r.refused and exists (select 1 from public.venue_recommendations b
    where b.venue_id = r.other_id and b.other_id = r.venue_id and b.is_on and not b.refused);
$$;
create function private.recommendations(v text) returns jsonb
language sql stable security definer set search_path = '' as $$
  with rows as (
    select r.*, r.venue_id = v as is_mine, case when r.venue_id = v then r.other_id else r.venue_id end as them, private.is_mutual(r) as mutual
      from public.venue_recommendations r
     -- odmówiony zostaje na liście „kto mnie poleca”, także gdy tamten się wycofał: tylko tu można go znów wpuścić
     where (r.venue_id = v and r.is_on) or (r.other_id = v and (r.is_on or r.refused))
  ), lines as (
    select w.*, jsonb_build_object('venue', private.venue_ref(w.them), 'district', x.district, 'since', private.iso(w.at), 'mutual', w.mutual, 'refused', w.refused,
             'shown', w.is_on and not w.refused and private.is_public(v) and private.is_public(w.them)) as line
      from rows w join public.venues x on x.id = w.them and x.removed_at is null)
  select jsonb_build_object('max', private.cfg_int('recommend', 'max'),
    'mine', coalesce(jsonb_agg(l.line order by l.place, l.them) filter (where l.is_mine), '[]'),
    'theirs', coalesce(jsonb_agg(l.line order by l.at desc, l.them desc) filter (where not l.is_mine), '[]')) from lines l;
$$;

create function public.api_biz_recommend_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare who record;
begin
  select * into who from private.biz(p);
  return private.recommendations(who.venue_id);
end $$;
select private.expose('biz.recommend.list', 'user');

create function public.api_biz_recommend_set(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.recommend.set', p);
  yes boolean := private.a_bool(p, 'on', true);
  other public.venues;
  mine public.venues;
  old public.venue_recommendations;
  tell boolean;
begin
  perform private.ok();
  select * into old from public.venue_recommendations r where r.venue_id = c.v and r.other_id = p ->> 'otherId' for update;
  if not yes then
    update public.venue_recommendations r set is_on = false where r.venue_id = c.v and r.other_id = old.other_id and r.is_on;
    return private.lok_end(c, private.recommendations(c.v));
  end if;
  select * into other from public.venues x where x.id = p ->> 'otherId';
  if other.id is null or other.id = c.v or not private.is_public(other.id) then
    perform private.not_found();
  elsif old.refused then
    perform private.not_allowed('state');
  elsif old.is_on then
    return private.lok_end(c, private.recommendations(c.v));
  elsif (select count(*) from public.venue_recommendations r where r.venue_id = c.v and r.is_on) >= private.cfg_int('recommend', 'max') then
    perform private.over_limit('recommended', private.cfg_int('recommend', 'max'));
  end if;
  select * into mine from public.venues x where x.id = c.v;
  -- Każdy słyszy o tym raz, a jeden lokal nie obdzwoni miasta włączaniem i wyłączaniem.
  tell := old.told_at is null and private.is_public(c.v) and private.cfg_int('recommend', 'max') >
    (select count(*) from public.venue_recommendations r where r.venue_id = c.v and r.told_at > now() - interval '1 day');
  insert into public.venue_recommendations as r (venue_id, other_id, place, told_at)
  values (c.v, other.id, (select coalesce(max(z.place), 0) + 1 from public.venue_recommendations z where z.venue_id = c.v and z.is_on), case when tell then now() end)
  on conflict (venue_id, other_id) do update set is_on = true, place = excluded.place, at = now(), told_at = coalesce(r.told_at, excluded.told_at);
  if tell then
    perform private.notify_team(other.id, 'biz_recommended', jsonb_build_object('other', mine.name, 'venue', other.name), jsonb_build_object('to', 'biz_venue', 'venueId', other.id), true);
  end if;
  return private.lok_end(c, private.recommendations(c.v));
end $$;
select private.expose('biz.recommend.set', 'user');

create function public.api_biz_recommend_arrange(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.recommend.arrange', p);
  wanted text[];
  rows text[];
begin
  if jsonb_typeof(p -> 'otherIds') is distinct from 'array' then perform private.invalid('otherIds', 'required'); end if;
  wanted := array(select x from jsonb_array_elements_text(p -> 'otherIds') with ordinality u(x, i) order by i limit 100);
  rows := array(select r.other_id from public.venue_recommendations r join public.venues x on x.id = r.other_id and x.removed_at is null where r.venue_id = c.v and r.is_on);
  if cardinality(wanted) <> cardinality(rows) or not (wanted @> rows and wanted <@ rows) then perform private.conflict('changed'); end if;
  update public.venue_recommendations r set place = u.i from unnest(wanted) with ordinality u(id, i) where r.venue_id = c.v and r.other_id = u.id;
  return private.lok_end(c, private.recommendations(c.v));
end $$;
select private.expose('biz.recommend.arrange', 'user');

create function public.api_biz_recommend_refuse(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.recommend.refuse', p);
  no boolean := private.a_bool(p, 'refused', true);
begin
  perform private.ok();
  update public.venue_recommendations r set refused = no where r.venue_id = p ->> 'otherId' and r.other_id = c.v and (r.is_on or r.refused);
  if not found then perform private.not_found(); end if;
  return private.lok_end(c, private.recommendations(c.v));
end $$;
select private.expose('biz.recommend.refuse', 'user');

/* ════════════════════════════════════════════════════════════ zapisane, zgody ═══ */

create or replace function public.api_saves_set(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  what text := private.a_enum(p, 'type', array['venue', 'event']);
  yes boolean := private.a_bool(p, 'saved', true);
  thing text := private.a_key(p, 'id');
  bell boolean := private.a_bool(p, 'remind');
begin
  perform private.throttle(me);
  perform private.ok();
  if not yes then
    if what = 'venue' then
      delete from public.saved_venues s where s.user_id = me and s.venue_id = thing;
    else
      delete from public.saved_events s where s.user_id = me and s.event_id = private.to_id(thing);
    end if;
    return '{"saved":false,"remindAt":null}';
  end if;
  if what = 'venue' and private.may_see(thing, me) then
    insert into public.saved_venues (user_id, venue_id) values (me, thing) on conflict do nothing;
  elsif what = 'event' and private.event_visible(private.to_id(thing), me) then
    insert into public.saved_events as s (user_id, event_id, remind) values (me, private.to_id(thing), coalesce(bell, true))
    on conflict (user_id, event_id) do update set remind = coalesce(bell, s.remind);
  else
    perform private.not_found();
  end if;
  return jsonb_build_object('saved', true, 'remindAt', case when what = 'event' then private.iso(private.remind_of(me, private.to_id(thing))) end);
end $$;

select pg_temp.patch('private.prefs_of(uuid)', '''social'', x.notify_social', '''social'', x.notify_social, ''follows'', x.notify_follows, ''discover'', x.notify_discover');
select pg_temp.patch('public.api_inbox_set_prefs(jsonb)', '  s boolean := private.a_bool(p, ''social'');', $new$  s boolean := private.a_bool(p, 'social');
  f boolean := private.a_bool(p, 'follows');
  d boolean := private.a_bool(p, 'discover');$new$);
select pg_temp.patch('public.api_inbox_set_prefs(jsonb)', '  update public.profiles x set notify_bookings', $new$  -- „Nowe miejsca z moich zainteresowań” to zgoda, więc zostaje ślad, kiedy ktoś ją dał i cofnął
  insert into public.consents (user_id, kind, granted, version) select me, 'discover', d, private.cfg_text('terms', 'guest')
    from public.profiles x where x.id = me and x.notify_discover <> d;
  update public.profiles x set notify_follows = coalesce(f, x.notify_follows), notify_discover = coalesce(d, x.notify_discover), notify_bookings$new$);

/* ─────────────────────────────────────────────────── powiadomienia i push ── */

select pg_temp.patch('private.notify(uuid, text, jsonb, jsonb, text, timestamptz, uuid, timestamptz)', 'when ''social'' then p.notify_social',
  'when ''social'' then p.notify_social when ''follows'' then p.notify_follows when ''discover'' then p.notify_discover');
select pg_temp.patch('public.edge_push_take(jsonb)', 'when ''social'' then u.notify_social', 'when ''social'' then u.notify_social when ''follows'' then u.notify_follows when ''discover'' then u.notify_discover');

/* ═══════════════════════════════════════════════════════════════ zgłoszenia ═══ */

select pg_temp.patch('public.api_reports_create(jsonb)', 'array[''wrong_info'', ''closed_for_good'', ''offensive'', ''spam'', ''fake'', ''alcohol'', ''privacy'', ''illegal'', ''other'']',
  'array[''wrong_info'', ''closed_for_good'', ''coupon_refused'', ''wrong_photos'', ''offensive'', ''spam'', ''fake'', ''alcohol'', ''privacy'', ''illegal'', ''other'']');
select pg_temp.patch('public.api_reports_create(jsonb)', '  if done is not null then return done; end if;', $new$  if done is not null then return done; end if;
  -- tylko własny kupon z tego lokalu: cudzego nikt nie zobaczy, nawet zgadując numer
  if p ->> 'claimId' is not null then
    if why is distinct from 'coupon_refused' or what is distinct from 'venue' or not exists (
         select 1 from public.claims k where k.id = private.to_id(p ->> 'claimId') and k.user_id = me and k.venue_id = thing) then
      perform private.bad('claimId', 'unknown');
    end if;
  end if;$new$);
select pg_temp.patch('public.api_reports_create(jsonb)', 'insert into public.reports (case_id, user_id, email, reason, message) values (matter, me, mail, why, coalesce(words, ''''))',
  'insert into public.reports (case_id, user_id, email, reason, message, claim_id) values (matter, me, mail, why, coalesce(words, ''''), case when p ->> ''claimId'' is not null then private.to_id(p ->> ''claimId'') end)');
/** Sprawa u admina: nazwa i stan kuponu, bez kodu i bez osoby. */
create function private.reported_claim(matter uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('title', k.title, 'status', k.status, 'at', private.iso(k.created_at))
    from public.reports r join public.claims k on k.id = r.claim_id where r.case_id = matter order by r.at desc, r.id desc limit 1;
$$;
select pg_temp.patch('private.adm_queue_view(public.queue_items)', '''text'', w.said,', '''claim'', private.reported_claim(c.id), ''text'', w.said,');

/* ════════════════════════════════════════════════════════ kopia moich danych ═══ */

select pg_temp.patch('public.api_account_export(jsonb)', '    ''plans'', (select coalesce(', $new$    'followed', (select coalesce(jsonb_agg(jsonb_build_object('venue', v.name, 'since', private.iso(f.at), 'notifySince', private.iso(f.notify_at)) order by f.at, f.venue_id), '[]')
      from public.follows f join public.venues v on v.id = f.venue_id where f.user_id = me),
    'plans', (select coalesce($new$);
select pg_temp.patch('public.api_account_export(jsonb)', '''name'', coalesce(e.title ->> ''pl'', e.title_pl))', '''name'', coalesce(e.title ->> ''pl'', e.title_pl), ''remind'', z.remind)');
select pg_temp.patch('public.api_account_export(jsonb)', '''reason'', r.reason, ''message'', r.message,', '''reason'', r.reason, ''message'', r.message, ''claimId'', r.claim_id,');
select pg_temp.patch('public.api_account_export(jsonb)', '''notifications'', private.prefs_of(me))', '''notifications'', private.prefs_of(me), ''followsSeenAt'', private.iso(x.follows_seen_at))');

/* ════════════════════════════════════════════════════════════════════ zegar ═══ */

/** Kogo i co wspomnieć w wiadomości o wydarzeniu. */
create function private.event_vars(e uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('event', c -> 'title', 'place', c #>> '{place,name}', 'venue', coalesce(v.name, ''),
      'date', private.short_date(x.starts_at, z.tz), 'time', private.hhmm(x.starts_at, z.tz))
    from public.events x left join public.venues v on v.id = x.venue_id
   cross join lateral (select coalesce(v.timezone, private.cfg_text('city', 'timezone')) as tz) z
   cross join lateral private.event_card(x.id, null) c where x.id = e;
$$;
create function private.tell_event(who uuid, message text, e uuid, until_at timestamptz default null) returns void
language sql volatile security definer set search_path = '' as $$
  select private.notify(who, message, private.event_vars(e), jsonb_build_object('to', 'event', 'eventId', e), null, now(), null, until_at);
$$;

/** Jutro: raz na zapisane wydarzenie i jeszcze raz, gdy przesunięto godzinę. Zapisane za późno nie udaje przypomnienia. */
create function private.remind_events() returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in
    select s.user_id, x.id, x.starts_at, private.wall((x.starts_at at time zone z.tz)::date, '00:00', z.tz) as midnight
      from public.events x join public.saved_events s on s.event_id = x.id left join public.venues v on v.id = x.venue_id
     cross join lateral (select coalesce(v.timezone, private.cfg_text('city', 'timezone')) as tz) z
     where x.starts_at > now() and x.starts_at < now() + interval '3 days' and x.cancelled_at is null
       and s.remind and s.reminded_for is distinct from x.starts_at
       and now() >= private.remind_at(x.starts_at, z.tz) and s.saved_at < private.remind_at(x.starts_at, z.tz)
       and now() < private.wall((x.starts_at at time zone z.tz)::date, '00:00', z.tz) and private.event_visible(x.id, null)
     order by s.user_id, x.id limit 2000 for update of s skip locked
  loop
    update public.saved_events s set reminded_for = r.starts_at where s.user_id = r.user_id and s.event_id = r.id;
    perform private.tell_event(r.user_id, 'event_reminder', r.id, r.midnight);
  end loop;
end $$;

/** Nowości lokali z dzwonkiem: z jednego najwyżej jedna na dobę, razem kilka. Najpierw to, na co da się jeszcze wybrać. */
create function private.tell_followers() returns void
language plpgsql security definer set search_path = '' as $$
declare
  after_at timestamptz := now() - make_interval(hours => private.cfg_int('follow', 'newsHours'));
  before_at timestamptz := now() - make_interval(mins => private.cfg_int('follow', 'settleMinutes'));
  r record;
begin
  for r in
    with bells as materialized (
      select distinct f.venue_id as id from public.follows f where f.notify_at is not null
    ), stirred as materialized (
      -- tanie pytanie najpierw: większość lokali od wczoraj nic nie dodała
      select b.id from bells b where private.is_public(b.id) and (
        exists (select 1 from public.offers o where o.venue_id = b.id and greatest(o.published_at, o.valid_from) > after_at)
        or exists (select 1 from public.events e where e.venue_id = b.id and e.created_at > after_at)
        or exists (select 1 from public.stories s where s.venue_id = b.id and s.published_at > after_at))
    ), news as materialized (
      select v.id as venue_id, n.*, case n.kind when 'event' then 0 when 'offer' then 1 else 2 end as weight
        from stirred v cross join lateral private.news_of(v.id) n where n.at > after_at and n.at <= before_at
    ), theirs as (
      select f.user_id, n.*, row_number() over (partition by f.user_id, n.venue_id order by n.weight, n.at desc, n.id desc) as nth
        from news n join public.follows f on f.venue_id = n.venue_id and f.notify_at < n.at
        join public.profiles u on u.id = f.user_id and u.blocked_at is null and u.deletion_at is null
       where not exists (select 1 from public.venue_members m where m.venue_id = n.venue_id and m.user_id = f.user_id)
         and not exists (select 1 from public.news_sent s where s.user_id = f.user_id and (s.thing_id = n.id::text
           or (s.topic = 'follows' and s.venue_id = n.venue_id and s.at > now() - make_interval(hours => private.cfg_int('follow', 'perVenueHours')))))
    ), queue as (
      select t.*, row_number() over (partition by t.user_id order by t.weight, t.at, t.id) as place from theirs t where t.nth = 1
    )
    select q.* from queue q
     where q.place + (select count(*) from public.news_sent s where s.user_id = q.user_id and s.topic = 'follows' and s.at > now() - interval '1 day') <= private.cfg_int('follow', 'perDay')
     order by q.user_id, q.place limit 2000
  loop
    insert into public.news_sent (user_id, thing_id, topic, venue_id) values (r.user_id, r.id::text, 'follows', r.venue_id) on conflict do nothing;
    continue when not found;
    if r.kind = 'event' then
      perform private.tell_event(r.user_id, 'follow_event', r.id);
    else
      perform private.notify(r.user_id, 'follow_' || r.kind, jsonb_build_object('venue', (select x.name from public.venues x where x.id = r.venue_id), 'offer', r.title, 'text', r.title),
        jsonb_build_object('to', 'venue', 'venueId', r.venue_id));
    end if;
  end loop;
end $$;

/** Nowe miejsce albo wydarzenie z zainteresowań. Tylko po „tak”, jedno na dobę i kilka na tydzień. */
create function private.tell_curious() returns void
language plpgsql security definer set search_path = '' as $$
declare
  before_at timestamptz := now() - make_interval(mins => private.cfg_int('discover', 'settleMinutes'));
  r record;
begin
  for r in
    with places as materialized (
      select x.id, x.kind, x.public_since from public.venues x where x.status = 'verified' and not x.hidden and x.removed_at is null
         and x.public_since > now() - make_interval(hours => private.cfg_int('discover', 'venueHours')) and x.public_since <= before_at
    ), evenings as materialized (
      select e.id, e.kind, e.venue_id, e.starts_at from public.events e
       where e.cancelled_at is null and e.removed_at is null and e.created_at > now() - make_interval(hours => private.cfg_int('discover', 'eventHours')) and e.created_at <= before_at
         and e.starts_at > now() and e.starts_at < now() + make_interval(days => private.cfg_int('discover', 'eventDaysAhead')) and private.event_visible(e.id, null)
    ), people as (
      select u.id, array(select jsonb_array_elements_text(private.cfg('interests', l, 'kinds')) from unnest(u.interests) l) as kinds,
             array(select jsonb_array_elements_text(private.cfg('interests', l, 'events')) from unnest(u.interests) l) as evenings
        from public.profiles u
       where u.notify_discover and u.blocked_at is null and u.deletion_at is null and (exists (select 1 from places) or exists (select 1 from evenings))
         and (select count(*) from public.news_sent s where s.user_id = u.id and s.topic = 'discover' and s.at > now() - interval '1 day') < private.cfg_int('discover', 'perDay')
         and (select count(*) from public.news_sent s where s.user_id = u.id and s.topic = 'discover' and s.at > now() - interval '7 days') < private.cfg_int('discover', 'perWeek')
    )
    select u.id as user_id, z.* from people u cross join lateral (
      select * from (
        (select 0 as pile, x.id as thing, x.id as venue_id from places x where x.kind = any (u.kinds)
            and not exists (select 1 from public.taps t where t.user_id = u.id and t.venue_id = x.id)
            and not exists (select 1 from public.follows f where f.user_id = u.id and f.venue_id = x.id)
            and not exists (select 1 from public.venue_members m where m.user_id = u.id and m.venue_id = x.id)
            and not exists (select 1 from public.news_sent s where s.user_id = u.id and s.thing_id = x.id)
          order by x.public_since, x.id limit 1)
        union all
        (select 1, e.id::text, e.venue_id from evenings e where e.kind = any (u.evenings)
            and not exists (select 1 from public.saved_events s where s.user_id = u.id and s.event_id = e.id)
            and not exists (select 1 from public.venue_members m where m.user_id = u.id and m.venue_id = e.venue_id)
            and not exists (select 1 from public.news_sent s where s.user_id = u.id and s.thing_id = e.id::text)
          order by e.starts_at, e.id limit 1)) both_kinds
       order by pile limit 1) z
     order by u.id limit 2000
  loop
    insert into public.news_sent (user_id, thing_id, topic, venue_id) values (r.user_id, r.thing, 'discover', r.venue_id) on conflict do nothing;
    continue when not found;
    if r.pile = 1 then
      perform private.tell_event(r.user_id, 'discover_event', r.thing::uuid);
    else
      perform private.notify(r.user_id, 'discover_venue', (select jsonb_build_object('venue', x.name, 'kind', private.cfg('venue_kinds', x.kind), 'place', coalesce(x.district, x.address, ''))
        from public.venues x where x.id = r.venue_id), jsonb_build_object('to', 'venue', 'venueId', r.venue_id));
    end if;
  end loop;
end $$;

create function private.tick_news() returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- dłużej, niż sięga którykolwiek limit, nie ma po co pamiętać, co komu powiedzieliśmy
  delete from public.news_sent s where s.at < now() - interval '8 days';
  perform private.remind_events();
  -- `adm_out_of_quiet` zwraca tę samą chwilę, gdy nie jest cisza nocna
  if private.adm_out_of_quiet(now()) = now() then
    perform private.tell_followers();
    perform private.tell_curious();
  end if;
end $$;
select pg_temp.patch('private.tick()', '''broadcasts'', ''reports''', '''broadcasts'', ''news'', ''reports''');

/* ──────────────────────────────────────────────────────── zamek na nowym ── */

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname in (
    'trait_keys', 'in_trait_order', 'trait_words', 'venue_gone', 'guests_lately', 'is_fresh', 'remind_at', 'remind_of', 'coming_events', 'a_district', 'plain_words', 'word_rank',
    'news_of', 'is_mutual', 'recommendations', 'reported_claim', 'event_vars', 'tell_event', 'remind_events', 'tell_followers', 'tell_curious', 'tick_news') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;

drop function pg_temp.patch(regprocedure, text, text);
