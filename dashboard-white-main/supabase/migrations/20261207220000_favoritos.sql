-- Apaga favoritos de itens que não existem mais.
create function public.clean_favorites() returns void language sql security definer set search_path = '' as $$
  delete from public.favorites f where not exists (
    select 1 from public.projects x where f.item_type = 'project' and x.id = f.item_id
    union all select 1 from public.images x where f.item_type = 'image' and x.id = f.item_id
    union all select 1 from public.prompts x where f.item_type = 'prompt' and x.id = f.item_id)
$$;
revoke execute on function public.clean_favorites() from public, anon, authenticated;
grant execute on function public.clean_favorites() to service_role;
