-- „Oceny i zdjęcia w Google”: która wizytówka Google należy do którego lokalu. Dlaczego tak: docs/GOOGLE.md.
--
-- Regulamin Google pozwala zapisać na stałe tylko numer miejsca (place_id). Ocen, opinii, zdjęć, nazw i godzin z Google nie ma tu
-- nigdzie i nie wolno ich dopisać. Numeru nie podaje ani telefon, ani właściciel lokalu: znajduje go nasz serwer po nazwie, adresie
-- i pinezce, więc nikt nie podepnie sobie ocen sąsiada.

create table public.google_places (
  venue_id  text primary key references public.venues on delete cascade,
  -- null = Google nie zna takiego miejsca
  place_id  text check (place_id ~ '^[A-Za-z0-9_-]+$' and length(place_id) between 10 and 300),
  -- skrót nazwy, adresu i pinezki, o które pytaliśmy: po ich zmianie numer trzeba znaleźć od nowa
  asked_for text not null,
  asked_at  timestamptz not null default now()
);
alter table public.google_places enable row level security;
revoke all on table public.google_places from public, anon, authenticated;

alter table public.feature_flags drop constraint feature_flags_key_check;
alter table public.feature_flags add constraint feature_flags_key_check check (key in
  ('bookings', 'planner', 'stories', 'friends', 'rooms', 'room_photos', 'reviews', 'menu_scan', 'vip', 'biz_signup', 'google'));
-- Wyłączone, dopóki właściciel TAPI nie wpisze kluczy.
insert into public.feature_flags (key, is_on) values ('google', false);

create function pg_temp.patch(f regprocedure, was text, becomes text) returns void
language plpgsql as $$
declare body text := pg_get_functiondef(f);
begin
  if length(body) - length(replace(body, was, '')) <> length(was) then
    raise exception 'W % nie ma dokładnie jednego: %', f, was;
  end if;
  execute replace(body, was, becomes);
end $$;
select pg_temp.patch('private.adm_flags()', '''vip'', ''biz_signup''', '''vip'', ''biz_signup'', ''google''');
select pg_temp.patch('public.api_admin_flags_set(jsonb)', '''vip'', ''biz_signup''', '''vip'', ''biz_signup'', ''google''');
drop function pg_temp.patch(regprocedure, text, text);

/** O co pytamy Google: dopóki to się nie zmieni, znaleziony numer jest dobry. */
create function private.google_ask(x public.venues) returns text
language sql immutable set search_path = '' as $$
  select md5(concat_ws('|', x.name, x.address, x.town, round(x.lat::numeric, 4), round(x.lng::numeric, 4)));
$$;

/**
 * Jedno otwarcie karty Google. Liczy je, zanim ktokolwiek zapyta Google: osobno dla osoby (bez konta: dla łącza) i razem dla
 * wszystkich. `ask` = numeru nie mamy albo jest stary, poszukaj i oddaj przez edge_google_found.
 */
create function public.edge_google_begin(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v text := private.a_key(p, 'venueId');
  who uuid := private.a_id(p, 'personId', false);
  x public.venues;
  g public.google_places;
  fresh boolean;
begin
  perform private.ok();
  perform private.need_flag('google');
  select y.* into x from public.venues y where y.id = v and y.removed_at is null and y.status = 'verified' and not y.hidden;
  -- Zwykły lokal ma tę kartę tylko wtedy, gdy sam podał swoją wizytówkę.
  if x.id is null or (x.listing is null and x.google_profile is null) then perform private.not_found(); end if;
  perform private.rate_take('google', coalesce(who::text, private.caller()), private.cfg_int('google', 'perPerson'), interval '1 day', 'requests');
  perform private.rate_take('google:all', 'all', private.cfg_int('google', 'perDay'), interval '1 day', 'requests');
  select y.* into g from public.google_places y where y.venue_id = v;
  fresh := g.venue_id is not null and g.asked_for = private.google_ask(x)
    and g.asked_at > now() - make_interval(days => private.cfg_int('google', case when g.place_id is null then 'missDays' else 'keepDays' end));
  return jsonb_build_object('placeId', case when fresh then g.place_id end,
    'ask', case when not fresh then jsonb_build_object('name', x.name, 'address', x.address, 'town', private.town_ref(x.town) #>> '{name,pl}',
      'lat', x.lat, 'lng', x.lng, 'nearM', private.cfg_int('google', 'nearM')) end);
end $$;

/** Znaleziony numer, `placeId: null` = Google nie zna tego miejsca. Nic więcej z odpowiedzi Google nie zapisujemy. */
create function public.edge_google_found(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v text := private.a_key(p, 'venueId');
  place text := p ->> 'placeId';
begin
  if place !~ '^[A-Za-z0-9_-]+$' or length(place) not between 10 and 300 then perform private.bad('placeId', 'format'); end if;
  perform private.ok();
  insert into public.google_places as g (venue_id, place_id, asked_for)
  select x.id, place, private.google_ask(x) from public.venues x where x.id = v
  on conflict (venue_id) do update set place_id = excluded.place_id, asked_for = excluded.asked_for, asked_at = now();
  if not found then perform private.not_found(); end if;
  return '{"ok":true}';
end $$;

revoke all on function private.google_ask(public.venues), public.edge_google_begin(jsonb), public.edge_google_found(jsonb) from public, anon, authenticated;
grant execute on function public.edge_google_begin(jsonb), public.edge_google_found(jsonb) to service_role;
