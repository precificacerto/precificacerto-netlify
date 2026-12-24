-- A BASE do harness da 20261224000001 (a previsao de entrega e o PCP). NAO TOCA PRODUCAO.
-- As tabelas na forma que a migracao le (medidas em producao em 24/12/2026, so as colunas que importam), os papeis do Supabase, o auth.uid()
-- pelo claim da requisicao, as duas funcoes de RLS com o corpo de producao, e o PRIVILEGIO PADRAO de producao (pg_default_acl do postgres no
-- schema public: authenticated e service_role recebem tudo nas tabelas novas). Sem ele, um REVOKE so de PUBLIC passaria aqui e abriria la.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
DO $r$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END $r$;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO authenticated, service_role;

CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;

CREATE TABLE public.tenants (id uuid PRIMARY KEY, name text);
CREATE TABLE public.users (id uuid PRIMARY KEY, tenant_id uuid REFERENCES public.tenants(id), role text, is_super_admin boolean);
CREATE TABLE public.orcamentista_categoria_catalogo (chave text PRIMARY KEY, rotulo text NOT NULL, ordem integer NOT NULL);
CREATE TABLE public.budgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), status text, sale_id uuid,
  expiration_date date, updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  budget_id uuid, status text, is_active boolean, sale_type text,
  CONSTRAINT sales_budget_id_fkey FOREIGN KEY (budget_id) REFERENCES public.budgets(id) ON DELETE SET NULL);

CREATE FUNCTION public.get_auth_tenant_id() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  select tenant_id from public.users where id = auth.uid();
$$;
CREATE FUNCTION public.is_super_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'super_admin');
$$;

-- o estado: duas empresas, um usuario de cada, um super admin, o catalogo de producao (24/12/2026) e um orcamento de antes, sem previsao
INSERT INTO public.tenants VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'De Paula'), ('14363adf-857e-48fe-9b18-1bceb7856ee9', 'Outra');
INSERT INTO public.users VALUES
  ('a0000000-0000-0000-0000-000000000001', '20e08592-f957-4e72-b7eb-251387e34eb9', 'admin', false),
  ('b0000000-0000-0000-0000-000000000001', '14363adf-857e-48fe-9b18-1bceb7856ee9', 'admin', false),
  ('c0000000-0000-0000-0000-000000000001', NULL, 'super_admin', true);
INSERT INTO public.orcamentista_categoria_catalogo VALUES
  ('PERFIL', 'Perfil', 1), ('PERSIANAS', 'Persianas', 2), ('REFORCO', 'Reforço metálico', 3), ('FERRAGENS', 'Ferragens', 4),
  ('ACESSORIOS_VEDACAO', 'Acessórios', 5), ('VIDRO', 'Vidro', 6), ('INSTALACAO', 'Acabamentos', 7), ('VEDACAO', 'Vedação', 8),
  ('PORTA', 'Porta', 9), ('MARCO', 'Marco', 10), ('ADICIONAL', 'Adicional', 11);
INSERT INTO public.budgets (id, tenant_id, status, expiration_date) VALUES
  ('d0000000-0000-0000-0000-000000000001', '20e08592-f957-4e72-b7eb-251387e34eb9', 'PAID', '2026-12-30');
