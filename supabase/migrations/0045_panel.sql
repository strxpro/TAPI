-- Panel właściciela TAPI: zgłoszoną głosówkę da się odsłuchać, a lokal z listy ma na liście miejscowość i dzień sprawdzenia.
-- Zachowanie: docs/KONTRAKT.md („Lokal z listy”, „Kolejka admina”). Plik głosówki admin otwiera od dawna, dopóki sprawa jest otwarta
-- (private.may_open_file), tu dochodzi tylko sam adres i kształt fali.

create function pg_temp.patch(f regprocedure, was text, becomes text) returns void
language plpgsql as $$
declare body text := pg_get_functiondef(f);
begin
  if length(body) - length(replace(body, was, '')) <> length(was) then
    raise exception 'W % nie ma dokładnie jednego: %', f, was;
  end if;
  execute replace(body, was, becomes);
end $$;

create function private.reported_voice(target text, i text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('ref', s.file, 'seconds', s.data -> 'seconds', 'wave', s.data -> 'wave') from (
    select x.file, x.data from public.room_messages x where target = 'room_message' and x.id = private.to_id(i) and x.type = 'voice' and x.removed_at is null
    union all
    select x.file, x.data from public.capsule_things x join public.capsules c on c.id = x.capsule_id and c.opened_at is not null
     where target = 'capsule_thing' and x.id = private.to_id(i) and x.type = 'voice' and x.removed_at is null) s
   where s.file is not null limit 1;
$$;
select pg_temp.patch('private.adm_queue_view(public.queue_items)', '''photo'', w.photo,', '''photo'', w.photo, ''voice'', private.reported_voice(c.target, c.target_id),');

select pg_temp.patch('private.adm_venue_row(text)', '''lastTapAt'', private.iso(private.adm_last_tap(v))',
  '''lastTapAt'', private.iso(private.adm_last_tap(v)), ''town'', private.town_ref(x.town), ''checkedOn'', x.listing -> ''checkedOn''');
select pg_temp.patch('public.api_admin_venues_list(jsonb)', 'quiet boolean := coalesce(private.a_bool(p, ''quiet''), false);',
  'quiet boolean := coalesce(private.a_bool(p, ''quiet''), false);
  only_listed boolean := coalesce(private.a_bool(p, ''listed''), false);');
select pg_temp.patch('public.api_admin_venues_list(jsonb)', 'and (not quiet or private.adm_quiet(v.id))', 'and (not quiet or private.adm_quiet(v.id))
       and (not only_listed or v.listing is not null)');
select pg_temp.patch('public.api_admin_venues_list(jsonb)', 'order by private.bare(v.name), v.id', 'order by case when only_listed then v.listing ->> ''checkedOn'' end, private.bare(v.name), v.id');

-- „Złe zdjęcia” i „złe dane” to sprawa do poprawienia, nie powód, żeby zawiesić lokal.
select pg_temp.patch('private.adm_decide(public.queue_items, boolean, text, text, timestamptz)',
  'if approve and (select x.reason from public.reports x where x.case_id = c.id order by x.at, x.id limit 1) is distinct from ''wrong_info'' then',
  'if approve and coalesce((select x.reason from public.reports x where x.case_id = c.id order by x.at, x.id limit 1), '''') not in (''wrong_info'', ''wrong_photos'') then');

/** Ktoś porównał kartę ze źródłem i wszystko się zgadza. */
create function public.api_admin_venues_checked(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  v public.venues;
begin
  perform private.throttle(me);
  v := private.adm_venue(p, true);
  if v.listing is null or v.removed_at is not null then
    perform private.not_found();
  end if;
  update public.venues x set listing = x.listing || jsonb_build_object('checkedOn', to_char(now() at time zone coalesce(x.timezone, 'Europe/Warsaw'), 'YYYY-MM-DD')) where x.id = v.id;
  perform private.adm_log_venue(me, 'admin.venues.checked', v.id);
  return private.adm_venue_view(v.id);
end $$;
select private.expose('admin.venues.checked', 'user');

/* ──────────────────────────────────────────────────────────────── zamek ── */

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_catalog.pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname not in ('may_upload', 'may_open_file') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  for f in select p.oid::regprocedure from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'api\_%'
             and not coalesce(p.proconfig, '{}') @> array['jit=off'] loop
    execute format('alter function %s set jit = off', f);
  end loop;
end $$;
drop function pg_temp.patch(regprocedure, text, text);
