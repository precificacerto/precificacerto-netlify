-- BASE do harness da 20261208000500 (mão de obra da família). NÃO TOCA PRODUÇÃO.
-- Parte da base do harness da 20261208000400 (lida pelo run.mjs) e acrescenta o que a função usa, conferido em produção em 08/12/2026:
-- orcamentista_materia_prima.atualizado_por/atualizado_em, superadmin_alteracao_log (id, tenant_id, tabela, chave, antes, depois, por, em)
-- e o papel service_role. Depois desta base o run.mjs aplica a 000400 e então a 000500.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if;
end $$;
alter table public.orcamentista_materia_prima add column atualizado_por uuid, add column atualizado_em timestamptz not null default now();
create table public.superadmin_alteracao_log (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid,
  tabela text not null,
  chave text not null,
  antes jsonb,
  depois jsonb,
  por uuid,
  em timestamptz not null default now()
);
insert into public.orcamentista_materia_prima (id, tenant_id, nome) values
  ('bbbbbbbb-0000-0000-0000-0000000000f2', 'bbbbbbbb-0000-0000-0000-000000000002', 'Vidro da outra');
