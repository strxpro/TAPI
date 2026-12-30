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
