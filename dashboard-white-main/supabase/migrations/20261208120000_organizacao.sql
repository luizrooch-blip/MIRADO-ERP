-- Arquivar projeto, uso por projeto, compartilhar documento, fontes do documento, foto e idioma, duas etapas.

-- ───────────── Projetos ─────────────
alter table public.projects add column archived_at timestamptz;
grant update (archived_at) on public.projects to authenticated;

-- ───────────── Perfil ─────────────
-- O caminho da foto só o servidor grava: senão alguém apontaria para o arquivo de outra pessoa.
revoke update (avatar_path) on public.profiles from authenticated;
alter table public.profiles add column language text not null default 'pt' check (language in ('pt','en','es'));
grant update (language) on public.profiles to authenticated;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('fotos', 'fotos', false, 512000, array['image/webp','image/png','image/jpeg']);

-- ───────────── Documentos ─────────────
-- Código do link público. Nulo: o documento não está compartilhado.
alter table public.documents add column share_token text unique check (length(share_token) >= 32);

alter table public.sources add unique (workspace_id, id);
create table public.document_sources (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  document_id uuid not null,
  source_id uuid not null,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (document_id, source_id),
  foreign key (workspace_id, document_id) references public.documents(workspace_id, id) on delete cascade,
  foreign key (workspace_id, source_id) references public.sources(workspace_id, id) on delete cascade
);
create index on public.document_sources (workspace_id, document_id);
create index on public.document_sources (workspace_id, source_id);
create index on public.document_sources (created_by);
alter table public.document_sources enable row level security;
revoke all on public.document_sources from anon, authenticated;
grant all on public.document_sources to service_role;
grant select, delete on public.document_sources to authenticated;
grant insert (workspace_id, document_id, source_id) on public.document_sources to authenticated;
create policy read on public.document_sources for select to authenticated using (private.my_role(workspace_id) is not null);
create policy add on public.document_sources for insert to authenticated with check (private.my_role(workspace_id) in ('admin','membro') and created_by = (select auth.uid()));
create policy remove on public.document_sources for delete to authenticated using (private.my_role(workspace_id) in ('admin','membro'));

-- ───────────── Verificação em duas etapas ─────────────
-- Quem ligou a segunda etapa só enxerga algo depois de passar por ela, mesmo falando direto com o banco.
create function private.second_step_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt()->>'aal', 'aal1') = 'aal2'
    or not exists (select 1 from auth.mfa_factors where user_id = (select auth.uid()) and status = 'verified')
$$;
revoke execute on function private.second_step_ok() from public;
grant execute on function private.second_step_ok() to authenticated, service_role;
create or replace function private.my_role(ws uuid) returns text
language sql stable security definer set search_path = '' as $$
  select role from public.memberships
  where workspace_id = ws and user_id = (select auth.uid()) and (select private.second_step_ok())
$$;
do $$
declare t text;
begin
  foreach t in array array['profiles','memberships','favorites','notifications','support_requests'] loop
    execute format('create policy second_step on public.%I as restrictive for all to authenticated using ((select private.second_step_ok())) with check ((select private.second_step_ok()))', t);
  end loop;
end $$;

-- ───────────── Uso ─────────────
-- Igual à anterior, com créditos por projeto e tokens.
create or replace function public.usage_stats(p_ws uuid) returns jsonb
language sql stable set search_path = '' as $$
  with e as (
    select c.kind, c.model, c.user_id, c.project_id, c.tokens, -(c.plan_delta + c.extra_delta) as valor,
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
    'pessoas', coalesce((select jsonb_agg(x) from (select user_id, sum(valor) as valor from e where atras < 28 group by 1) x), '[]'),
    'projetos', coalesce((select jsonb_agg(x) from (select e.project_id, p.name as nome, sum(e.valor) as valor from e left join public.projects p on p.id = e.project_id where e.atras < 28 group by 1, 2 order by 3 desc) x), '[]'),
    'tokens', (select coalesce(sum(tokens), 0) from e where atras < 28))
$$;
