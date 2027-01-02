-- Plan dnia czytał całą kartę każdego wydarzenia, żeby wziąć z niej adres. W mieście z tysiącem lokali to była trzecia część czekania.
-- Gdzie jest wydarzenie, mówi teraz jedna mała funkcja: karta i plan pytają tej samej. Odpowiedzi się nie zmieniają.

create or replace function pg_temp.patch(f regprocedure, was text, becomes text) returns void
language plpgsql as $$
declare body text := pg_get_functiondef(f);
begin
  if length(body) - length(replace(body, was, '')) <> length(was) then
    raise exception 'W % nie ma dokładnie jednego: %', f, was;
  end if;
  execute replace(body, was, becomes);
end $$;

/** Nazwa, adres i punkt: lokalu, a gdy go nie ma, miejsca wpisanego przy wydarzeniu. */
create function private.event_where(x public.events) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case
    when x.venue_id is not null then (select jsonb_build_object('name', v.name, 'address', coalesce(v.address, ''), 'lat', v.lat, 'lng', v.lng) from public.venues v where v.id = x.venue_id)
    else jsonb_build_object('name', coalesce(x.spot ->> 'name', x.place, ''), 'address', coalesce(x.spot ->> 'address', ''),
      'lat', coalesce(x.spot -> 'lat', private.cfg('city', 'center', 'lat')), 'lng', coalesce(x.spot -> 'lng', private.cfg('city', 'center', 'lng'))) end;
$$;
revoke all on function private.event_where(public.events) from public, anon, authenticated;

select pg_temp.patch('private.event_card(uuid, uuid, double precision, double precision)', '(select case
     when x.venue_id is not null then jsonb_build_object(''name'', v.name, ''address'', coalesce(v.address, ''''), ''lat'', v.lat, ''lng'', v.lng)
     else jsonb_build_object(''name'', coalesce(x.spot ->> ''name'', x.place, ''''), ''address'', coalesce(x.spot ->> ''address'', ''''),
       ''lat'', coalesce(x.spot -> ''lat'', private.cfg(''city'', ''center'', ''lat'')), ''lng'', coalesce(x.spot -> ''lng'', private.cfg(''city'', ''center'', ''lng''))) end as place) p',
  '(select private.event_where(x) as place offset 0) p');
select pg_temp.patch('private.plan_places(uuid, jsonb, timestamptz, timestamptz, text[], boolean)', '-- `offset 0`: karta liczona raz, a nie przy każdym polu z osobna', '-- `offset 0`: adres liczony raz, a nie przy każdym polu z osobna');
select pg_temp.patch('private.plan_places(uuid, jsonb, timestamptz, timestamptz, text[], boolean)', 'private.event_card(e.id, null) -> ''place''', 'private.event_where(e)');
drop function pg_temp.patch(regprocedure, text, text);
