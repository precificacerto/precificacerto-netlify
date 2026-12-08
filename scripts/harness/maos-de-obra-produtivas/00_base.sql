-- BASE do harness da 20261208000200 (mãos de obra produtivas). NÃO TOCA PRODUÇÃO.
-- Só o mínimo em volta das FKs: tenants, cash_entries (com expense_group) e orcamentista_materia_prima, conferidos em
-- produção em 08/12/2026 (nenhuma das três tinha mao_de_obra_id; get_auth_tenant_id existe).
-- get_auth_tenant_id é imitada: lê a configuração harness.tenant, que cada caso define.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
end $$;
grant usage on schema public to anon, authenticated;
-- O padrão do Supabase: tabela nova no public nasce com privilégio para anon e authenticated. É dele que o REVOKE protege.
alter default privileges in schema public grant all on tables to anon, authenticated;

create function public.get_auth_tenant_id() returns uuid language sql stable as
  $$ select nullif(current_setting('harness.tenant', true), '')::uuid $$;
grant execute on function public.get_auth_tenant_id() to anon, authenticated;

create table public.tenants (id uuid primary key default gen_random_uuid());
create table public.cash_entries (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id),
  type text not null,
  amount numeric not null,
  expense_group text
);
create table public.orcamentista_materia_prima (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  nome text not null,
  constraint orcamentista_materia_prima_id_tenant_key unique (id, tenant_id)
);
insert into public.tenants (id) values ('aaaaaaaa-0000-0000-0000-000000000001'), ('bbbbbbbb-0000-0000-0000-000000000002');
insert into public.cash_entries (tenant_id, type, amount, expense_group) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'EXPENSE', 5000, 'MAO_DE_OBRA_PRODUTIVA'),
  ('aaaaaaaa-0000-0000-0000-000000000001', 'EXPENSE', 800, 'DESPESA_FIXA');
insert into public.orcamentista_materia_prima (id, tenant_id, nome) values
  ('aaaaaaaa-0000-0000-0000-0000000000f1', 'aaaaaaaa-0000-0000-0000-000000000001', 'Alumínio');
