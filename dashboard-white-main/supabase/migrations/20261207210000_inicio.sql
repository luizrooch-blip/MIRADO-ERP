-- Dashboard White 1.0 · primeira migração (Postgres no Supabase)
-- Regra geral: tudo pertence a um workspace e o acesso é decidido no banco (RLS).
-- admin e membro escrevem; leitor só lê. Créditos e plano só mudam pelo servidor.

create schema if not exists private;

-- ───────────── Pessoas e workspaces ─────────────

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  avatar_path text,
  appearance text not null default 'light' check (appearance in ('light','dark','system')),
  notify jsonb not null default '{"semanal":true,"creditos":true,"equipe":false}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 80),
  timezone text not null default 'America/Sao_Paulo',
  plan text not null default 'gratis' check (plan in ('gratis','estudio')),
  plan_status text not null default 'active' check (plan_status in ('active','past_due','cancelled')),
  seat_limit int not null default 1 check (seat_limit > 0),
  storage_limit_bytes bigint not null default 1073741824 check (storage_limit_bytes > 0),
  plan_credits int not null default 0 check (plan_credits >= 0),    -- renovam todo mês
  extra_credits int not null default 0 check (extra_credits >= 0),  -- comprados, não vencem
  credits_reset_at timestamptz,
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  stripe_event_at timestamptz,              -- aviso do Stripe mais novo já aplicado
  plan_ends_at timestamptz,                 -- preenchido quando a pessoa cancelou
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'membro' check (role in ('admin','membro','leitor')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, user_id)
);
create index on public.memberships (user_id);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  email text not null check (email = lower(email) and position('@' in email) > 1),
  role text not null default 'membro' check (role in ('admin','membro','leitor')),
  token_hash text not null unique,
  invited_by uuid references public.profiles(id) on delete set null,
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.invitations (workspace_id);
create index on public.invitations (invited_by);
create unique index on public.invitations (workspace_id, email) where accepted_at is null;

-- ───────────── Conteúdo ─────────────
-- As chaves (workspace_id, x_id) impedem ligar um item a outro workspace.

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  name text not null check (length(trim(name)) between 1 and 120),
  description text not null default '',
  status text not null default 'ativo' check (status in ('ativo','pausado','concluido')),
  progress smallint not null default 0 check (progress between 0 and 100),
  cover_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, id)
);
create index on public.projects (workspace_id, status, updated_at desc);
create index on public.projects (created_by);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  project_id uuid,
  created_by uuid default auth.uid() references public.profiles(id) on delete cascade,
  title text not null default 'Nova conversa',
  model text not null default 'equilibrado' check (model in ('rapido','equilibrado','detalhado')),
  pinned boolean not null default false,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, id),
  foreign key (workspace_id, project_id) references public.projects(workspace_id, id) on delete set null (project_id)
);
create index on public.conversations (workspace_id, created_by, updated_at desc);
create index on public.conversations (workspace_id, project_id);
create index on public.conversations (created_by);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  conversation_id uuid not null,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  author text not null check (author in ('pessoa','ia')),
  body text not null,
  attachments jsonb not null default '[]',
  charge_key text,  -- cobrança desta resposta, para devolver se ela não terminar
  status text not null default 'done' check (status in ('streaming','done','stopped','failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (workspace_id, conversation_id) references public.conversations(workspace_id, id) on delete cascade
);
create index on public.messages (workspace_id, conversation_id, created_at);
create index on public.messages (created_by);

create table public.files (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  project_id uuid,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  name text not null check (length(trim(name)) between 1 and 255),
  kind text not null check (kind in ('documento','pdf','imagem','planilha','audio','outro')),
  size_bytes bigint not null default 0 check (size_bytes >= 0),
  mime text not null default '',
  storage_path text unique,
  status text not null default 'pronto' check (status in ('enviando','pronto')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, id),
  foreign key (workspace_id, project_id) references public.projects(workspace_id, id) on delete set null (project_id)
);
create index on public.files (workspace_id, updated_at desc);
create index on public.files (workspace_id, kind);
create index on public.files (workspace_id, project_id);
create index on public.files (created_by);

create table public.documents (
  id uuid primary key,  -- o mesmo do arquivo
  workspace_id uuid not null,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  body text not null default '',
  revision int not null default 1 check (revision > 0),  -- evita salvar por cima de outra pessoa
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, id),
  foreign key (workspace_id, id) references public.files(workspace_id, id) on delete cascade
);
create index on public.documents (created_by);

create table public.document_versions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  document_id uuid not null,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  number int not null check (number > 0),
  title text not null default '',
  body text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (document_id, number),
  foreign key (workspace_id, document_id) references public.documents(workspace_id, id) on delete cascade
);
create index on public.document_versions (workspace_id, document_id);
create index on public.document_versions (created_by);

create table public.images (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  project_id uuid,
  file_id uuid,
  parent_id uuid,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  title text not null default '',
  prompt text not null default '',
  mode text not null default 'generate' check (mode in ('generate','edit','expand','upscale','variation')),
  aspect text not null default '1:1' check (aspect in ('1:1','4:3','16:9','9:16')),
  seed bigint not null default 0,
  status text not null default 'ready' check (status in ('queued','ready','failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, id),
  foreign key (workspace_id, project_id) references public.projects(workspace_id, id) on delete set null (project_id),
  foreign key (workspace_id, file_id) references public.files(workspace_id, id) on delete cascade,
  foreign key (workspace_id, parent_id) references public.images(workspace_id, id) on delete set null (parent_id)
);
create index on public.images (workspace_id, created_at desc);
create index on public.images (workspace_id, project_id);
create index on public.images (workspace_id, file_id);
create index on public.images (workspace_id, parent_id);
create index on public.images (created_by);

create table public.sources (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  project_id uuid,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  name text not null check (length(trim(name)) between 1 and 160),
  kind text not null check (kind in ('arquivo','site','texto')),
  location text,
  file_id uuid,
  content text not null default '',  -- o que a IA lê
  status text not null default 'pronta' check (status in ('pronta','erro')),
  synced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (workspace_id, project_id) references public.projects(workspace_id, id) on delete set null (project_id)
);
alter table public.sources add foreign key (workspace_id, file_id) references public.files(workspace_id, id) on delete cascade;
create index on public.sources (workspace_id, file_id);
create index on public.sources (workspace_id, updated_at desc);
create index on public.sources (workspace_id, project_id);
create index on public.sources (created_by);

create table public.prompts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  title text not null check (length(trim(title)) between 1 and 120),
  category text not null default 'Geral',
  body text not null,
  model text,
  use_count int not null default 0 check (use_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.prompts (workspace_id, use_count desc);
create index on public.prompts (created_by);

-- Favoritos são de cada pessoa. O item pode ser de três tipos, por isso não há
-- chave estrangeira: a limpeza diária apaga os que ficaram sem item.
create table public.favorites (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  item_type text not null check (item_type in ('project','image','prompt')),
  item_id uuid not null,
  created_at timestamptz not null default now(),
  unique (user_id, item_type, item_id)
);
create index on public.favorites (workspace_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  body text not null default '',
  href text not null default '/',
  dedupe_key text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.notifications (user_id, created_at desc);
create unique index on public.notifications (user_id, dedupe_key);
create index on public.notifications (workspace_id);

create table public.support_requests (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body text not null check (length(trim(body)) between 1 and 5000),
  status text not null default 'open' check (status in ('open','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.support_requests (workspace_id);
create index on public.support_requests (user_id);

-- ───────────── Créditos e cobrança ─────────────
-- Extrato: nunca se edita. É também a fonte da tela de uso.

create table public.credit_entries (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  project_id uuid,
  kind text not null check (kind in ('chat','image','document','refund','plan_reset','topup')),
  plan_delta int not null default 0,
  extra_delta int not null default 0,
  model text,
  tokens int check (tokens >= 0),
  idempotency_key text not null,
  created_at timestamptz not null default now(),
  unique (workspace_id, idempotency_key),
  foreign key (workspace_id, project_id) references public.projects(workspace_id, id) on delete set null (project_id)
);
create index on public.credit_entries (workspace_id, created_at desc);
create index on public.credit_entries (workspace_id, project_id);
create index on public.credit_entries (user_id);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  stripe_invoice_id text not null unique,
  description text not null default '',
  amount_cents int not null check (amount_cents >= 0),
  currency text not null default 'brl' check (currency = lower(currency) and length(currency) = 3),
  status text not null check (status in ('draft','open','paid','void','uncollectible')),
  issued_at timestamptz not null,
  pdf_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.invoices (workspace_id, issued_at desc);

-- ───────────── Só o servidor ─────────────

create table public.webhook_events (
  id text primary key,            -- id do evento no provedor: o segundo aviso é ignorado
  provider text not null,
  received_at timestamptz not null default now()
);

-- E-mails a enviar. O que falhar 5 vezes fica como 'falhou', para alguém olhar.
create table public.email_outbox (
  id uuid primary key default gen_random_uuid(),
  dedupe_key text unique,
  to_email text not null,
  subject text not null,
  html text not null,
  status text not null default 'pendente' check (status in ('pendente','enviado','falhou')),
  attempts int not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.email_outbox (status, created_at);

create table public.job_runs (
  id uuid primary key default gen_random_uuid(),
  job text not null,
  ok boolean not null,
  detail text not null default '',
  created_at timestamptz not null default now()
);

create table public.rate_hits (
  key text primary key,
  started_at timestamptz not null default now(),
  hits int not null default 1
);

-- Quem já ganhou o espaço gratuito não ganha outro.
create table private.free_workspaces (user_id uuid primary key references auth.users(id) on delete cascade);

-- ───────────── Funções ─────────────

create function private.touch() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

do $$
declare t text;
begin
  for t in select table_name from information_schema.columns
           where table_schema = 'public' and column_name = 'updated_at' loop
    execute format('create trigger touch before update on public.%I for each row execute function private.touch()', t);
  end loop;
end $$;

-- Toda conta nova ganha um perfil.
create function private.new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.new_user();

-- Papel da pessoa logada no workspace (nulo se não participa).
create function private.my_role(ws uuid) returns text
language sql stable security definer set search_path = '' as $$
  select role from public.memberships where workspace_id = ws and user_id = (select auth.uid())
$$;

create function private.shares_workspace(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships a join public.memberships b using (workspace_id)
    where a.user_id = (select auth.uid()) and b.user_id = other)
$$;

-- O workspace nunca fica sem admin. A trava evita que dois saiam ao mesmo tempo.
create function private.keep_one_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'admin' and (tg_op = 'DELETE' or new.role <> 'admin') then
    perform 1 from public.workspaces where id = old.workspace_id for update;
    if found and not exists (
      select 1 from public.memberships
      where workspace_id = old.workspace_id and role = 'admin' and id <> old.id) then
      raise exception 'last_admin';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger keep_one_admin before update or delete on public.memberships
  for each row execute function private.keep_one_admin();

create function public.create_workspace(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare ws uuid; me uuid := auth.uid();
begin
  if me is null then raise exception 'not_authenticated'; end if;
  insert into private.free_workspaces values (me) on conflict do nothing;
  if not found then raise exception 'already_has_workspace'; end if;
  insert into public.workspaces (name, plan_credits, credits_reset_at)
    values (p_name, 500, now() + interval '1 month') returning id into ws;
  insert into public.memberships (workspace_id, user_id, role) values (ws, me, 'admin');
  return ws;
end $$;

-- Aceita o convite. Confere e-mail, validade e vagas com o workspace travado.
create function public.accept_invitation(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare inv public.invitations; me uuid := auth.uid(); my_email text; seats int; used int;
begin
  if me is null then raise exception 'not_authenticated'; end if;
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

-- Gasta créditos: primeiro os do plano, depois os comprados.
-- Repetir a mesma chave não cobra de novo. Devolve o saldo.
create function public.spend_credits(
  p_ws uuid, p_user uuid, p_amount int, p_kind text, p_key text,
  p_model text default null, p_project uuid default null, p_tokens int default null
) returns int language plpgsql security definer set search_path = '' as $$
declare w public.workspaces; from_plan int;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'invalid_amount'; end if;
  if p_kind is null or p_kind not in ('chat','image','document') then raise exception 'invalid_kind'; end if;
  select * into w from public.workspaces where id = p_ws for update;
  if not found then raise exception 'workspace_not_found'; end if;
  if exists (select 1 from public.credit_entries where workspace_id = p_ws and idempotency_key = p_key) then
    return w.plan_credits + w.extra_credits;
  end if;
  if w.plan_credits + w.extra_credits < p_amount then raise exception 'insufficient_credits'; end if;
  from_plan := least(w.plan_credits, p_amount);
  insert into public.credit_entries (workspace_id, user_id, project_id, kind, plan_delta, extra_delta, model, tokens, idempotency_key)
    values (p_ws, p_user, p_project, p_kind, -from_plan, -(p_amount - from_plan), p_model, p_tokens, p_key);
  update public.workspaces set plan_credits = plan_credits - from_plan,
    extra_credits = extra_credits - (p_amount - from_plan) where id = p_ws;
  return w.plan_credits + w.extra_credits - p_amount;
end $$;

-- Devolve um gasto que falhou, uma única vez.
create function public.refund_credits(p_ws uuid, p_key text) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.credit_entries;
begin
  perform 1 from public.workspaces where id = p_ws for update;
  select * into e from public.credit_entries
    where workspace_id = p_ws and idempotency_key = p_key and kind in ('chat','image','document');
  if not found then raise exception 'entry_not_found'; end if;
  insert into public.credit_entries (workspace_id, user_id, project_id, kind, plan_delta, extra_delta, model, idempotency_key)
    values (p_ws, e.user_id, e.project_id, 'refund', -e.plan_delta, -e.extra_delta, e.model, 'refund:' || p_key)
    on conflict do nothing;
  if found then
    update public.workspaces set plan_credits = plan_credits - e.plan_delta,
      extra_credits = extra_credits - e.extra_delta where id = p_ws;
  end if;
end $$;

-- Créditos comprados.
create function public.add_credits(p_ws uuid, p_amount int, p_key text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_amount is null or p_amount <= 0 then raise exception 'invalid_amount'; end if;
  perform 1 from public.workspaces where id = p_ws for update;
  insert into public.credit_entries (workspace_id, kind, extra_delta, idempotency_key)
    values (p_ws, 'topup', p_amount, p_key) on conflict do nothing;
  if found then update public.workspaces set extra_credits = extra_credits + p_amount where id = p_ws; end if;
end $$;

-- Renovação do mês: o saldo do plano volta ao valor cheio; o comprado não muda.
create function public.reset_plan_credits(p_ws uuid, p_amount int, p_next timestamptz, p_key text) returns void
language plpgsql security definer set search_path = '' as $$
declare w public.workspaces;
begin
  if p_amount is null or p_amount < 0 then raise exception 'invalid_amount'; end if;
  select * into w from public.workspaces where id = p_ws for update;
  insert into public.credit_entries (workspace_id, kind, plan_delta, idempotency_key)
    values (p_ws, 'plan_reset', p_amount - w.plan_credits, p_key) on conflict do nothing;
  if found then
    update public.workspaces set plan_credits = p_amount, credits_reset_at = p_next where id = p_ws;
  end if;
end $$;

-- ───────────── Quem pode o quê ─────────────

revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
grant usage on schema public to authenticated, service_role;
grant usage on schema private to authenticated, service_role;
grant execute on function private.my_role(uuid), private.shares_workspace(uuid) to authenticated, service_role;
grant execute on function public.create_workspace(text), public.accept_invitation(text) to authenticated;
grant all on all tables in schema public to service_role;
grant execute on function
  public.spend_credits(uuid,uuid,int,text,text,text,uuid,int), public.refund_credits(uuid,text),
  public.add_credits(uuid,int,text), public.reset_plan_credits(uuid,int,timestamptz,text) to service_role;

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname in ('public') loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Perfil: cada um edita o seu; colegas enxergam.
grant select on public.profiles to authenticated;
grant update (full_name, avatar_path, appearance, notify) on public.profiles to authenticated;
create policy read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.shares_workspace(id));
create policy edit on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Workspace: admin muda só nome e fuso. Plano e créditos ficam com o servidor.
grant select on public.workspaces to authenticated;
grant update (name, timezone) on public.workspaces to authenticated;
create policy read on public.workspaces for select to authenticated using (private.my_role(id) is not null);
create policy edit on public.workspaces for update to authenticated
  using (private.my_role(id) = 'admin') with check (private.my_role(id) = 'admin');

-- Equipe: entra só por convite; admin muda papel e remove; qualquer um pode sair.
grant select, delete on public.memberships to authenticated;
grant update (role) on public.memberships to authenticated;
create policy read on public.memberships for select to authenticated using (private.my_role(workspace_id) is not null);
create policy edit on public.memberships for update to authenticated
  using (private.my_role(workspace_id) = 'admin') with check (private.my_role(workspace_id) = 'admin');
create policy remove on public.memberships for delete to authenticated
  using (private.my_role(workspace_id) = 'admin' or user_id = (select auth.uid()));

-- Convites: o servidor cria e envia; admin vê e cancela.
grant select (id, workspace_id, email, role, invited_by, expires_at, accepted_at, created_at), delete on public.invitations to authenticated;
create policy read on public.invitations for select to authenticated using (private.my_role(workspace_id) = 'admin');
create policy remove on public.invitations for delete to authenticated using (private.my_role(workspace_id) = 'admin');

-- Conteúdo comum: quem participa lê; admin e membro escrevem.
do $$
declare t text;
begin
  foreach t in array array['projects','files','documents','document_versions','images','sources','prompts'] loop
    execute format('grant select, delete on public.%I to authenticated', t);
    execute format('create policy read on public.%I for select to authenticated using (private.my_role(workspace_id) is not null)', t);
    execute format('create policy add on public.%I for insert to authenticated with check (private.my_role(workspace_id) in (''admin'',''membro'') and created_by = (select auth.uid()))', t);
    execute format('create policy edit on public.%I for update to authenticated using (private.my_role(workspace_id) in (''admin'',''membro'')) with check (private.my_role(workspace_id) in (''admin'',''membro''))', t);
    execute format('create policy remove on public.%I for delete to authenticated using (private.my_role(workspace_id) in (''admin'',''membro''))', t);
  end loop;
end $$;
-- Versões são histórico: ninguém edita nem apaga.
revoke delete on public.files, public.documents, public.document_versions, public.images from authenticated;
-- Só as colunas que a pessoa pode preencher (o dono e o workspace não mudam depois).
grant insert (workspace_id, name, description, status, progress, cover_path) on public.projects to authenticated;
grant update (name, description, status, progress, cover_path) on public.projects to authenticated;
grant update (project_id, name) on public.files to authenticated;
grant update (project_id, title) on public.images to authenticated;
grant insert (workspace_id, title, category, body, model) on public.prompts to authenticated;
grant update (title, category, body, model) on public.prompts to authenticated;

-- Conversas: particulares de quem criou; dentro de um projeto, a equipe lê.
grant select, delete on public.conversations to authenticated;
grant insert (workspace_id, project_id, title, model) on public.conversations to authenticated;
grant update (project_id, title, model, pinned) on public.conversations to authenticated;
create policy read on public.conversations for select to authenticated
  using (private.my_role(workspace_id) is not null and (created_by = (select auth.uid()) or project_id is not null));
create policy add on public.conversations for insert to authenticated
  with check (private.my_role(workspace_id) in ('admin','membro') and created_by = (select auth.uid()));
create policy edit on public.conversations for update to authenticated
  using (private.my_role(workspace_id) in ('admin','membro') and created_by = (select auth.uid()))
  with check (private.my_role(workspace_id) in ('admin','membro') and created_by = (select auth.uid()));
create policy remove on public.conversations for delete to authenticated
  using (private.my_role(workspace_id) is not null and created_by = (select auth.uid()));

-- Mensagens: o servidor grava; lê quem pode ler a conversa.
grant select on public.messages to authenticated;
create policy read on public.messages for select to authenticated
  using (exists (select 1 from public.conversations c where c.id = conversation_id));

-- Itens de cada pessoa.
grant select, delete on public.favorites to authenticated;
grant insert (workspace_id, item_type, item_id) on public.favorites to authenticated;
create policy read on public.favorites for select to authenticated using (user_id = (select auth.uid()));
create policy add on public.favorites for insert to authenticated
  with check (user_id = (select auth.uid()) and private.my_role(workspace_id) is not null);
create policy remove on public.favorites for delete to authenticated using (user_id = (select auth.uid()));

grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
create policy read on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy edit on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select on public.support_requests to authenticated;
grant insert (workspace_id, body) on public.support_requests to authenticated;
create policy read on public.support_requests for select to authenticated using (user_id = (select auth.uid()));
create policy add on public.support_requests for insert to authenticated
  with check (user_id = (select auth.uid()) and private.my_role(workspace_id) is not null);

-- Só leitura.
grant select on public.credit_entries, public.invoices to authenticated;
create policy read on public.credit_entries for select to authenticated using (private.my_role(workspace_id) is not null);
create policy read on public.invoices for select to authenticated using (private.my_role(workspace_id) = 'admin');

-- ───────────── Consultas e gravações em um passo só ─────────────

-- Equipe com e-mail, só para quem participa do workspace.
create function public.team(p_ws uuid) returns table (id uuid, user_id uuid, name text, email text, role text)
language sql stable security definer set search_path = '' as $$
  select m.id, m.user_id, p.full_name, u.email::text, m.role
  from public.memberships m join public.profiles p on p.id = m.user_id join auth.users u on u.id = m.user_id
  where m.workspace_id = p_ws and private.my_role(p_ws) is not null order by m.created_at
$$;

-- Números do painel e da tela de uso, no fuso do workspace. Gasto devolvido não conta.
create function public.usage_stats(p_ws uuid) returns jsonb
language sql stable set search_path = '' as $$
  with e as (
    select c.kind, c.model, c.user_id, -(c.plan_delta + c.extra_delta) as valor,
      c.created_at at time zone w.timezone as em,
      (now() at time zone w.timezone)::date - (c.created_at at time zone w.timezone)::date as atras
    from public.credit_entries c join public.workspaces w on w.id = c.workspace_id
    where c.workspace_id = p_ws and c.kind in ('chat','image','document') and c.created_at > now() - interval '29 days'
      and not exists (select 1 from public.credit_entries r where r.workspace_id = c.workspace_id and r.idempotency_key = 'refund:' || c.idempotency_key)
  )
  select jsonb_build_object(
    'por_uso', coalesce((select jsonb_agg(x) from (select case kind when 'chat' then coalesce(model, 'equilibrado') when 'image' then 'imagens' else 'documentos' end as chave, sum(valor) as valor from e where atras < 28 group by 1 order by 2 desc) x), '[]'),
    'semanas', (select jsonb_agg(coalesce((select sum(valor) from e where atras / 7 = n), 0) order by n desc) from generate_series(0, 3) n),
    'grade', coalesce((select jsonb_agg(x) from (select extract(isodow from em)::int - 1 as dia, floor(extract(hour from em) / 2)::int as faixa, count(*) as n from e where atras < 7 group by 1, 2) x), '[]'),
    'antes', coalesce((select jsonb_agg(x) from (select extract(isodow from em)::int - 1 as dia, count(*) as n from e where atras between 7 and 13 group by 1) x), '[]'),
    'pessoas', coalesce((select jsonb_agg(x) from (select user_id, sum(valor) as valor from e where atras < 28 group by 1) x), '[]'))
$$;

create function public.create_document(p_ws uuid, p_title text, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare novo uuid := gen_random_uuid(); me uuid := auth.uid();
begin
  if private.my_role(p_ws) is null or private.my_role(p_ws) = 'leitor' then raise exception 'forbidden'; end if;
  insert into public.files (id, workspace_id, created_by, name, kind, size_bytes, mime) values (novo, p_ws, me, p_title, 'documento', octet_length(p_body), 'text/plain');
  insert into public.documents (id, workspace_id, created_by, body) values (novo, p_ws, me, p_body);
  insert into public.document_versions (workspace_id, document_id, created_by, number, title, body) values (p_ws, novo, me, 1, p_title, p_body);
  return novo;
end $$;

-- Salva só se ninguém salvou antes; guarda a versão.
create function public.save_document(p_id uuid, p_title text, p_body text, p_revision int) returns int
language plpgsql security definer set search_path = '' as $$
declare d public.documents; me uuid := auth.uid();
begin
  select * into d from public.documents where id = p_id for update;
  if not found or private.my_role(d.workspace_id) is null then raise exception 'not_found'; end if;
  if private.my_role(d.workspace_id) = 'leitor' then raise exception 'forbidden'; end if;
  if d.revision <> p_revision then raise exception 'conflict'; end if;
  update public.documents set body = p_body, revision = d.revision + 1 where id = p_id;
  update public.files set name = p_title, size_bytes = octet_length(p_body) where id = p_id;
  insert into public.document_versions (workspace_id, document_id, created_by, number, title, body)
    values (d.workspace_id, p_id, me, d.revision + 1, p_title, p_body);
  return d.revision + 1;
end $$;

create function public.use_prompt(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.prompts set use_count = use_count + 1 where id = p_id and private.my_role(workspace_id) is not null
$$;

-- Reserva espaço para um envio, com o workspace travado para não passar do limite.
create function public.reserve_file(p_ws uuid, p_user uuid, p_project uuid, p_name text, p_kind text, p_mime text, p_size bigint) returns uuid
language plpgsql security definer set search_path = '' as $$
declare lim bigint; usado bigint; novo uuid := gen_random_uuid();
begin
  select storage_limit_bytes into lim from public.workspaces where id = p_ws for update;
  select coalesce(sum(size_bytes), 0) into usado from public.files where workspace_id = p_ws;
  if usado + p_size > lim then raise exception 'no_space'; end if;
  insert into public.files (id, workspace_id, project_id, created_by, name, kind, mime, size_bytes, storage_path, status)
    values (novo, p_ws, p_project, p_user, p_name, p_kind, p_mime, p_size, p_ws || '/' || novo, 'enviando');
  return novo;
end $$;

-- Verdadeiro enquanto a chave não passou do limite na janela de tempo.
create function public.check_rate(p_key text, p_max int, p_seconds int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  insert into public.rate_hits as r (key) values (p_key)
  on conflict (key) do update set
    hits = case when r.started_at < now() - make_interval(secs => p_seconds) then 1 else r.hits + 1 end,
    started_at = case when r.started_at < now() - make_interval(secs => p_seconds) then now() else r.started_at end
  returning hits into n;
  return n <= p_max;
end $$;

-- Quem recebe o resumo da semana.
create function public.weekly_digest() returns table (user_id uuid, email text, name text, workspace text, total bigint)
language sql stable security definer set search_path = '' as $$
  select p.id, u.email::text, p.full_name, w.name, count(c.id)
  from public.memberships m
  join public.profiles p on p.id = m.user_id and (p.notify->>'semanal')::boolean
  join auth.users u on u.id = p.id
  join public.workspaces w on w.id = m.workspace_id
  join public.credit_entries c on c.workspace_id = w.id and c.user_id = p.id and c.kind in ('chat','image','document') and c.created_at > now() - interval '7 days'
  group by 1, 2, 3, 4
$$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.create_workspace(text), public.accept_invitation(text), public.team(uuid), public.usage_stats(uuid),
  public.create_document(uuid,text,text), public.save_document(uuid,text,text,int), public.use_prompt(uuid) to authenticated;
grant execute on all functions in schema public to service_role;

-- Arquivos: balde privado, sem acesso direto. O servidor confere e dá um link que vence.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('arquivos', 'arquivos', false, 26214400, array[
  'application/pdf','image/png','image/jpeg','image/webp','image/gif','audio/mpeg','audio/mp4','audio/wav','audio/x-wav','audio/ogg','audio/webm','audio/x-m4a',
  'text/plain','text/csv','text/markdown','application/msword','application/vnd.ms-excel','application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.openxmlformats-officedocument.presentationml.presentation']);
