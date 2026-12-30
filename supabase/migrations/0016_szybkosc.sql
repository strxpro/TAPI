-- Kompilacja JIT kosztuje 25-30 ms na zapytanie, a szacunki funkcji z godzinami lokali są zawyżone,
-- więc Postgres sięga po nią przy każdej liście miejsc. Plan dnia przy 300 lokalach: 15 s z JIT, 0,5 s bez.
-- Ustawienie na funkcjach działa też tam, gdzie nie wolno zmieniać całej bazy.
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname like 'api\_%' loop
    execute format('alter function %s set jit = off', f);
  end loop;
end $$;

-- Pulpit admina liczy ostatni tydzień i miesiąc całego miasta: bez tych dwóch czyta wszystkie stuknięcia od początku.
create index taps_at on public.taps (at);
create index claims_at on public.claims (created_at);

-- Wizytówka pyta zawsze o jeden lokal po kluczu, a Postgres układał jej plany od nowa przy każdej z pięćdziesięciu na liście.
-- Ustawienie obejmuje też funkcje, które woła (oferta, godziny, relacje).
alter function private.venue_card(text, uuid, double precision, double precision) set plan_cache_mode = force_generic_plan;
