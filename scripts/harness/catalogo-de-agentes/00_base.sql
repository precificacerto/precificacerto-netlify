-- base MÍNIMA (as tabelas que a migração lê/toca, com as colunas relevantes) e o estado medido da De Paula em 04/12/2026
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role; END IF;
END $$;
alter default privileges for role postgres in schema public grant execute on functions to authenticated, service_role;
CREATE TABLE public.users (id uuid PRIMARY KEY, is_super_admin boolean);
INSERT INTO public.users VALUES ('11111111-1111-1111-1111-111111111111', true), ('22222222-2222-2222-2222-222222222222', false);
CREATE FUNCTION public.is_super_admin() RETURNS boolean LANGUAGE sql AS $$ select true $$;
CREATE TABLE public.superadmin_alteracao_log (id bigserial PRIMARY KEY, tenant_id uuid, tabela text NOT NULL, chave text, antes jsonb, depois jsonb, por uuid, em timestamptz DEFAULT now());
CREATE TABLE public.orcamentista_familia_catalogo (chave text PRIMARY KEY, rotulo text, ordem int);
INSERT INTO public.orcamentista_familia_catalogo VALUES ('PVC','PVC Wolff',1),('ALUMINIO','Aluminio VEZA',2),('PORTA_INTERNA_MJ','Porta Interna MJ',3),('PORTA_INTERNA_NV','Porta Interna NV',4);
CREATE TABLE public.orcamentista_etapa_catalogo (id uuid PRIMARY KEY, nome text, acao text);
INSERT INTO public.orcamentista_etapa_catalogo VALUES ('aaaaaaaa-0000-0000-0000-000000000001','Apanhado e levantamento','GERAR_LEVANTAMENTO'),('aaaaaaaa-0000-0000-0000-000000000002','Relacao de barras','CALCULAR_BARRAS');
CREATE TABLE public.orcamentista_familia_etapa (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, familia text NOT NULL, numero int NOT NULL, instrucao text NOT NULL DEFAULT '', etapa_catalogo_id uuid NOT NULL);
INSERT INTO public.orcamentista_familia_etapa (tenant_id, familia, numero, instrucao, etapa_catalogo_id)
SELECT '20e08592-f957-4e72-b7eb-251387e34eb9', f, 1, t, 'aaaaaaaa-0000-0000-0000-000000000001' FROM (VALUES
 ('PVC', E'Voce atende o vendedor da Esquadrias De Paula pelo WhatsApp.\r\n\r\nCOMO CONDUZIR\r\n- Leia a conversa inteira.'),
 ('ALUMINIO', E'Voce atende o vendedor da Esquadrias De Paula pelo WhatsApp. Aqui e ALUMINIO.\n\nCOMO CONDUZIR\n- Leia.\n'),
 ('PORTA_INTERNA_MJ', 'Portas internas MJ (REVENDA).'),
 ('PORTA_INTERNA_NV', 'Portas internas NV (REVENDA).')) v(f,t);
INSERT INTO public.orcamentista_familia_etapa (tenant_id, familia, numero, instrucao, etapa_catalogo_id)
SELECT '20e08592-f957-4e72-b7eb-251387e34eb9', f, 2, '', 'aaaaaaaa-0000-0000-0000-000000000002' FROM unnest(ARRAY['PVC','ALUMINIO','PORTA_INTERNA_MJ','PORTA_INTERNA_NV']) f;
