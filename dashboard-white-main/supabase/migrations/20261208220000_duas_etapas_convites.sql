-- Quem ligou a segunda etapa precisa passar por ela também para criar um espaço ou aceitar um convite.

create or replace function public.create_workspace(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare ws uuid; me uuid := auth.uid();
begin
  if me is null or not private.second_step_ok() then raise exception 'not_authenticated'; end if;
  insert into private.free_workspaces values (me) on conflict do nothing;
  if not found then raise exception 'already_has_workspace'; end if;
  insert into public.workspaces (name, plan_credits, credits_reset_at)
    values (p_name, 500, now() + interval '1 month') returning id into ws;
  insert into public.memberships (workspace_id, user_id, role) values (ws, me, 'admin');
  return ws;
end $$;

create or replace function public.accept_invitation(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare inv public.invitations; me uuid := auth.uid(); my_email text; seats int; used int;
begin
  if me is null or not private.second_step_ok() then raise exception 'not_authenticated'; end if;
  select lower(email) into my_email from auth.users where id = me and email_confirmed_at is not null;
  select * into inv from public.invitations
    where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') for update;
  if not found or inv.accepted_at is not null or inv.expires_at < now()
     or my_email is null or inv.email <> my_email then
    raise exception 'invalid_invitation';
  end if;
  select seat_limit into seats from public.workspaces where id = inv.workspace_id for update;
  select count(*) into used from public.memberships where workspace_id = inv.workspace_id;
  if used >= seats then raise exception 'no_seats'; end if;
  insert into public.memberships (workspace_id, user_id, role)
    values (inv.workspace_id, me, inv.role) on conflict do nothing;
  update public.invitations set accepted_at = now() where id = inv.id;
  return inv.workspace_id;
end $$;

