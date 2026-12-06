-- BASE do harness da 20261206000300 (orquestrador dos setores). NÃO TOCA PRODUÇÃO.
-- Só o mínimo em volta das FKs, com as constraints que a migração exige MEDIDAS em produção em 06/12/2026:
-- employees UNIQUE (id, tenant_id) e orcamentista_remetente_autorizado UNIQUE (id, tenant_id); a mensagem com PK só em id.
-- Os papéis anon e authenticated existem para provar que a migração não lhes dá acesso.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
end $$;
create table public.tenants (id uuid primary key default gen_random_uuid());
create table public.employees (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id),
  constraint employees_id_tenant_id_key unique (id, tenant_id)
);
create table public.orcamentista_remetente_autorizado (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  telefone text not null,
  constraint orcamentista_remetente_autorizado_id_tenant_key unique (id, tenant_id)
);
create table public.orcamentista_conversa (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  remetente_id uuid not null,
  constraint orcamentista_conversa_id_tenant_key unique (id, tenant_id)
);
create table public.orcamentista_mensagem (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  conversa_id uuid not null,
  direcao text not null,
  texto text,
  constraint orcamentista_mensagem_conversa_fkey foreign key (conversa_id, tenant_id) references public.orcamentista_conversa(id, tenant_id) on delete cascade
);
-- duas empresas, A e B, com um funcionário, um remetente, uma conversa e uma mensagem cada (texto sintético)
insert into public.tenants (id) values ('aaaaaaaa-0000-0000-0000-000000000001'), ('bbbbbbbb-0000-0000-0000-000000000002');
insert into public.employees (id, tenant_id) values
  ('aaaaaaaa-0000-0000-0000-0000000000e1', 'aaaaaaaa-0000-0000-0000-000000000001'),
  ('aaaaaaaa-0000-0000-0000-0000000000e2', 'aaaaaaaa-0000-0000-0000-000000000001'),
  ('bbbbbbbb-0000-0000-0000-0000000000e1', 'bbbbbbbb-0000-0000-0000-000000000002');
insert into public.orcamentista_remetente_autorizado (id, tenant_id, telefone) values
  ('aaaaaaaa-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-000000000001', '5551999990001'),
  ('bbbbbbbb-0000-0000-0000-0000000000a1', 'bbbbbbbb-0000-0000-0000-000000000002', '5551999990002');
insert into public.orcamentista_conversa (id, tenant_id, remetente_id) values
  ('aaaaaaaa-0000-0000-0000-0000000000c1', 'aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-0000000000a1');
insert into public.orcamentista_mensagem (id, tenant_id, conversa_id, direcao, texto) values
  ('aaaaaaaa-0000-0000-0000-0000000000d1', 'aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-0000000000c1', 'entrada', 'atualizar levantamento 1');
