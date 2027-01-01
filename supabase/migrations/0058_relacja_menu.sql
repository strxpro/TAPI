-- Trzeci przycisk pod relacją: `{"to":"menu"}` otwiera menu lokalu. Bez `id`, bo lokal ma jedno menu.
-- Firma nie doda go, gdy menu jest puste (`not_found`, tak jak przy ofercie, której nie ma), a gość przestaje go widzieć,
-- gdy menu zniknie w trakcie trwania relacji: wtedy przycisk prowadzi do wizytówki.

create or replace function pg_temp.patch(f regprocedure, was text, becomes text) returns void
language plpgsql as $$
declare body text := pg_get_functiondef(f);
begin
  if length(body) - length(replace(body, was, '')) <> length(was) then
    raise exception 'W % nie ma dokładnie jednego: %', f, was;
  end if;
  execute replace(body, was, becomes);
end $$;

select pg_temp.patch('private.story_view(public.stories,uuid)', $was$  end if;
  return$was$, $new$  elsif s.action ->> 'to' = 'menu' then
    works := exists (select 1 from public.menu_items i where i.venue_id = s.venue_id);
  end if;
  return$new$);
select pg_temp.patch('public.api_biz_stories_publish(jsonb)', $was$array['offer', 'event']$was$, $new$array['offer', 'event', 'menu']$new$);
select pg_temp.patch('public.api_biz_stories_publish(jsonb)', $was$  if (goes = 'offer' and$was$, $new$  if (goes = 'menu' and not exists (select 1 from public.menu_items i where i.venue_id = c.v))
     or (goes = 'offer' and$new$);
select pg_temp.patch('public.api_biz_stories_publish(jsonb)', $was$case when goes is not null then$was$, $new$case when goes = 'menu' then jsonb_build_object('to', goes) when goes is not null then$new$);

drop function pg_temp.patch(regprocedure, text, text);
