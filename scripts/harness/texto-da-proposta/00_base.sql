-- A base mínima que a 20261204000200 pressupõe, na FORMA de produção das colunas que ela lê (medido em 04/12/2026). NÃO TOCA PRODUÇÃO.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END $$;
-- o privilégio padrão de produção: o que o postgres cria no public dá EXECUTE a authenticated e service_role (e a tabela a anon e authenticated)
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
CREATE TABLE public.tenants (id uuid PRIMARY KEY, name text);
CREATE TABLE public.users (id uuid PRIMARY KEY);
CREATE TABLE public.tenant_settings (tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id), orcamento_observacoes text);
CREATE TABLE public.orcamentista_materia_prima (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), nome text, familia text);
CREATE TABLE public.superadmin_alteracao_log (id bigserial PRIMARY KEY, tenant_id uuid, tabela text, chave text, antes jsonb, depois jsonb, por uuid, em timestamptz DEFAULT now());
CREATE FUNCTION public.is_super_admin() RETURNS boolean LANGUAGE sql AS $f$ SELECT false $f$;
-- o estado de produção (04/12/2026): a De Paula com o texto e quatro famílias (duas matérias-primas de PVC: a família conta uma vez); outra
-- empresa SEM texto (não recebe nada); uma terceira com texto só de espaços (não recebe nada)
INSERT INTO public.tenants VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'De Paula'), ('00000000-0000-0000-0000-0000000000b2', 'Sem texto'), ('00000000-0000-0000-0000-0000000000b3', 'Espacos');
INSERT INTO public.users VALUES ('00000000-0000-0000-0000-00000000aaaa');
INSERT INTO public.tenant_settings VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', '  A medição final é feita pela nossa equipe.
Vidros conforme especificação.  '), ('00000000-0000-0000-0000-0000000000b2', NULL), ('00000000-0000-0000-0000-0000000000b3', '   ');
INSERT INTO public.orcamentista_materia_prima (tenant_id, nome, familia) VALUES
  ('20e08592-f957-4e72-b7eb-251387e34eb9', 'PVC WOLF', 'PVC'), ('20e08592-f957-4e72-b7eb-251387e34eb9', 'PVC 2', 'PVC'),
  ('20e08592-f957-4e72-b7eb-251387e34eb9', 'ALU', 'ALUMINIO'), ('20e08592-f957-4e72-b7eb-251387e34eb9', 'MJ', 'PORTA_INTERNA_MJ'),
  ('20e08592-f957-4e72-b7eb-251387e34eb9', 'NV', 'PORTA_INTERNA_NV'), ('20e08592-f957-4e72-b7eb-251387e34eb9', 'Sem familia', NULL),
  ('00000000-0000-0000-0000-0000000000b2', 'PVC', 'PVC'), ('00000000-0000-0000-0000-0000000000b3', 'PVC', 'PVC');
