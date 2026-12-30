-- A BASE do harness da 20261231000400 (o cadastro fiscal para emitir). NAO TOCA PRODUCAO. Dados ficticios.
-- As tabelas que a migracao le, na forma de producao (REST de producao, 29/12/2026): tenants, tenant_settings (as colunas que importam aqui),
-- products com as colunas fiscais (20261208000100 e 20260916000002) e product_sections (20260324000004, com a RLS da 20260326000001).
CREATE TABLE public.tenants (id uuid PRIMARY KEY, name text NOT NULL);
CREATE TABLE public.tenant_settings (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL UNIQUE REFERENCES public.tenants(id), tax_regime text, inscricao_estadual text, cnae_code text);
CREATE TABLE public.product_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE, name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.product_sections ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), name text NOT NULL, product_type text, sale_price numeric NOT NULL DEFAULT 0,
  section_id uuid REFERENCES public.product_sections(id) ON DELETE SET NULL,
  ncm_code text, cest text, origem_mercadoria smallint, unidade_fiscal text, cst_icms text, cst_ipi text, ipi_enquadramento text, cst_pis_cofins text,
  cst_ibs_cbs_code text, cclass_trib text);
INSERT INTO public.tenants VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'Empresa A Ficticia'), ('14363adf-857e-48fe-9b18-1bceb7856ee9', 'Empresa B Ficticia');
INSERT INTO public.tenant_settings (tenant_id, tax_regime, inscricao_estadual) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'LUCRO_REAL', '2243658792'), ('14363adf-857e-48fe-9b18-1bceb7856ee9', 'SIMPLES_HIBRIDO', null);
INSERT INTO public.product_sections (id, tenant_id, name) VALUES ('a0000000-0000-0000-0000-00000000000a', '20e08592-f957-4e72-b7eb-251387e34eb9', 'Janelas'), ('a0000000-0000-0000-0000-00000000000b', '14363adf-857e-48fe-9b18-1bceb7856ee9', 'Portas');
INSERT INTO public.products (tenant_id, name, product_type, sale_price, section_id, ncm_code) VALUES
  ('20e08592-f957-4e72-b7eb-251387e34eb9', 'Janela ficticia', 'PRODUZIDO', 1500, 'a0000000-0000-0000-0000-00000000000a', '3925.20.00'),
  ('14363adf-857e-48fe-9b18-1bceb7856ee9', 'Porta ficticia', 'REVENDA', 900, NULL, NULL);
