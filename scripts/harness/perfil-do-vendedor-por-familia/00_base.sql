-- A base como em producao (medida em 04/12/2026, so leitura): o perfil unico, as familias da De Paula, o log, e o privilegio padrao.
DO $r$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role; END IF;
END $r$;
-- o privilegio padrao de producao: o que o postgres cria em public nasce aberto a anon e authenticated
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
CREATE TABLE public.tenants (id uuid PRIMARY KEY);
CREATE TABLE public.users (id uuid PRIMARY KEY, tenant_id uuid, is_super_admin boolean, is_active boolean);
CREATE TABLE public.employees (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, UNIQUE (id, tenant_id));
CREATE TABLE public.orcamentista_familia_catalogo (chave text PRIMARY KEY, rotulo text, ordem int);
CREATE TABLE public.orcamentista_materia_prima (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, familia text);
CREATE TABLE public.orcamentista_vendedor_perfil (tenant_id uuid NOT NULL, employee_id uuid NOT NULL, comissao_percentual numeric, comissao_modo text,
  reserva_tecnica_percentual numeric, lucro_projetado_percentual numeric, atualizado_por uuid, atualizado_em timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (tenant_id, employee_id));
CREATE TABLE public.superadmin_alteracao_log (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, tabela text NOT NULL, chave text NOT NULL,
  antes jsonb, depois jsonb, por uuid, em timestamptz NOT NULL DEFAULT now());
CREATE FUNCTION public.is_super_admin() RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;

INSERT INTO tenants VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9'), ('11111111-1111-1111-1111-111111111111');
INSERT INTO users VALUES ('7a32fbd1-2b58-4e12-89f1-6604d086f1a0', '20e08592-f957-4e72-b7eb-251387e34eb9', false, true),
  ('99999999-9999-9999-9999-999999999999', '11111111-1111-1111-1111-111111111111', false, true),
  ('55555555-5555-5555-5555-555555555555', NULL, true, true);
INSERT INTO employees VALUES ('a4d39679-da09-43e2-b97e-f9f2b783e7a6', '20e08592-f957-4e72-b7eb-251387e34eb9'),
  ('b0000000-0000-0000-0000-000000000002', '20e08592-f957-4e72-b7eb-251387e34eb9'), ('c0000000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111');
INSERT INTO orcamentista_familia_catalogo VALUES ('PVC','PVC Wolf',1),('ALUMINIO','Aluminio VEZA',2),('PORTA_INTERNA_MJ','Porta Interna MJ',3),('PORTA_INTERNA_NV','Porta Interna NV',4),('OUTRA','Outra',5);
INSERT INTO orcamentista_materia_prima (tenant_id, familia) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9','PVC'),('20e08592-f957-4e72-b7eb-251387e34eb9','PVC'),
  ('20e08592-f957-4e72-b7eb-251387e34eb9','ALUMINIO'),('20e08592-f957-4e72-b7eb-251387e34eb9','PORTA_INTERNA_MJ'),('20e08592-f957-4e72-b7eb-251387e34eb9','PORTA_INTERNA_NV'),
  ('20e08592-f957-4e72-b7eb-251387e34eb9', NULL), ('11111111-1111-1111-1111-111111111111','OUTRA');
INSERT INTO orcamentista_vendedor_perfil VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9','a4d39679-da09-43e2-b97e-f9f2b783e7a6',5,'PROPORCIONAL',1,10,'7a32fbd1-2b58-4e12-89f1-6604d086f1a0','2026-10-23T03:04:04Z');
