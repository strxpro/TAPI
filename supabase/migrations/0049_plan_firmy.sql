-- Plan widoczny zawsze: firma wie, kiedy zaczął się okres, który działa (łuk „ile zostało”), a lista lokali w panelu TAPI
-- mówi, do kiedy jest plan i czy właściciel chce go przedłużyć, i umie pokazać tylko te, które kończą się w tydzień.
-- Zachowanie: docs/KONTRAKT.md („Plan”, `AdminVenueRow`). Kwot tu nie ma: obsługa dalej dostaje samą nazwę planu.

create or replace function pg_temp.patch(f regprocedure, was text, becomes text) returns void
language plpgsql as $$
declare body text := pg_get_functiondef(f);
begin
  if length(body) - length(replace(body, was, '')) <> length(was) then
    raise exception 'W % nie ma dokładnie jednego: %', f, was;
  end if;
  execute replace(body, was, becomes);
end $$;

select pg_temp.patch('private.plan_state(text)', '''until'', private.iso(until),', '''until'', private.iso(until), ''since'', private.iso(span.starts_at),');

/** Koniec próby albo opłaconego czasu. Przedłużenie opłacone z góry stoi w osobnym wierszu. NULL = BASE. */
create function private.adm_until(v text) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select max(x.ends_at) from public.plan_periods x
   where x.venue_id = v and x.closed_at is null and x.ends_at > now() and x.plan = (private.adm_period(v)).plan and private.plan_of(v) <> 'base';
$$;

select pg_temp.patch('private.adm_venue_row(text)', '''hasOwner'', exists',
  '''planUntil'', private.iso(private.adm_until(v)), ''planRenew'', n.plan = ''base'' or coalesce((private.adm_period(v)).renew, true),
      ''hasOwner'', exists');
select pg_temp.patch('public.api_admin_venues_list(jsonb)', 'only_listed boolean := coalesce(private.a_bool(p, ''listed''), false);',
  'only_listed boolean := coalesce(private.a_bool(p, ''listed''), false);
  ending boolean := coalesce(private.a_bool(p, ''ending''), false);');
select pg_temp.patch('public.api_admin_venues_list(jsonb)', 'and (not only_listed or v.listing is not null)', 'and (not only_listed or v.listing is not null)
       and (not ending or private.adm_until(v.id) <= now() + interval ''7 days'')');
select pg_temp.patch('public.api_admin_venues_list(jsonb)', 'order by case when only_listed', 'order by case when ending then private.adm_until(v.id) end, case when only_listed');

revoke all on function private.adm_until(text) from public, anon, authenticated;
drop function pg_temp.patch(regprocedure, text, text);
