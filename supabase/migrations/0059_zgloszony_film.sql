-- Zgłoszona relacja z filmem: admin dostaje także film, a nie tylko jego pierwszą klatkę. Plik i tak czeka, dopóki sprawa jest otwarta (0048).
-- Zachowanie: docs/KONTRAKT.md („Kolejka admina”).

create or replace function pg_temp.patch(f regprocedure, was text, becomes text) returns void
language plpgsql as $$
declare body text := pg_get_functiondef(f);
begin
  if length(body) - length(replace(body, was, '')) <> length(was) then
    raise exception 'W % nie ma dokładnie jednego: %', f, was;
  end if;
  execute replace(body, was, becomes);
end $$;

select pg_temp.patch('private.adm_queue_view(public.queue_items)', '''voice'', private.reported_voice(c.target, c.target_id),',
  '''voice'', private.reported_voice(c.target, c.target_id), ''video'', (select s.video from public.stories s where c.target = ''story'' and s.id::text = c.target_id),');

drop function pg_temp.patch(regprocedure, text, text);
