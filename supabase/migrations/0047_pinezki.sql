-- Pinezka mówi, dlaczego lokal nie jest otwarty: „teraz zamknięte” to co innego niż „godziny nieznane”. Pokaz robi to samo (`openState`).

create or replace function pg_temp.patch(f regprocedure, was text, becomes text) returns void
language plpgsql as $$
declare body text := pg_get_functiondef(f);
begin
  if length(body) - length(replace(body, was, '')) <> length(was) then
    raise exception 'W % nie ma dokładnie jednego: %', f, was;
  end if;
  execute replace(body, was, becomes);
end $$;

/** To samo co `private.open_state(…) ->> 'why'`, bez liczenia godzin: mapa pyta o całe miasto naraz i wie już, co jest otwarte. */
create function private.open_why(x public.venues, is_open boolean) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when x.timezone is null or not private.has_hours(x.id) then 'no_hours'
    when not is_open and x.closed_on is not null and x.closed_on = private.work_day(now(), x.timezone) then 'closed_today'
    when exists (select 1 from public.venue_exceptions e where e.venue_id = x.id and e.date = (now() at time zone x.timezone)::date) then 'exception'
    else 'hours' end;
$$;

select pg_temp.patch('public.api_venues_pins(jsonb)', '''open'', o.id is not null,', '''open'', o.id is not null, ''why'', private.open_why(x::public.venues, o.id is not null),');
