-- A BASE do harness da 20261231000500 (os itens reprecificados e a nota por cliente e familia). NAO TOCA PRODUCAO.
-- Reusa a base do harness da 20261231000300 (../emissao-nfe/00_base.sql: os papeis do Supabase, as funcoes de RLS, o privilegio padrao de
-- producao, as empresas A e B, a fiscal_notas_saida e duas vendas). Acrescenta o que esta migracao le, na forma medida em producao pela REST em
-- 30/12/2026 (so as colunas que ela usa): sales.customer_id; customers (id, tenant_id); sale_items (id, sale_id; sem tenant_id, como em producao).
\ir ../emissao-nfe/00_base.sql
ALTER TABLE public.sales ADD COLUMN customer_id uuid;
CREATE TABLE public.customers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE, name text);
CREATE TABLE public.sale_items (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), sale_id uuid NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE, quantity numeric, unit_price numeric);
-- os clientes ficticios: dois de A (Sergio e Marta) e um de B
INSERT INTO public.customers VALUES
  ('c1000000-0000-0000-0000-00000000000a', '20e08592-f957-4e72-b7eb-251387e34eb9', 'Sergio Ficticio'),
  ('c2000000-0000-0000-0000-00000000000a', '20e08592-f957-4e72-b7eb-251387e34eb9', 'Marta Ficticia'),
  ('c1000000-0000-0000-0000-00000000000b', '14363adf-857e-48fe-9b18-1bceb7856ee9', 'Cliente de B');
UPDATE public.sales SET customer_id = 'c1000000-0000-0000-0000-00000000000a' WHERE id = 'f0000000-0000-0000-0000-00000000000a';
UPDATE public.sales SET customer_id = 'c1000000-0000-0000-0000-00000000000b' WHERE id = 'f0000000-0000-0000-0000-00000000000b';
-- mais duas vendas de A: outra do Sergio e uma da Marta
INSERT INTO public.sales (id, tenant_id, status, is_active, sale_type, customer_id) VALUES
  ('f1000000-0000-0000-0000-00000000000a', '20e08592-f957-4e72-b7eb-251387e34eb9', 'COMPLETED', true, 'FROM_BUDGET', 'c1000000-0000-0000-0000-00000000000a'),
  ('f2000000-0000-0000-0000-00000000000a', '20e08592-f957-4e72-b7eb-251387e34eb9', 'COMPLETED', true, 'FROM_BUDGET', 'c2000000-0000-0000-0000-00000000000a');
-- as linhas: a venda de A tem a familia de aluminio (IA-7) e a de PVC (IA-8); a de B, uma linha
INSERT INTO public.sale_items VALUES
  ('e1000000-0000-0000-0000-00000000000a', 'f0000000-0000-0000-0000-00000000000a', 1, 9275.2939),
  ('e2000000-0000-0000-0000-00000000000a', 'f0000000-0000-0000-0000-00000000000a', 1, 4058.0361),
  ('e3000000-0000-0000-0000-00000000000a', 'f1000000-0000-0000-0000-00000000000a', 2, 500),
  ('e1000000-0000-0000-0000-00000000000b', 'f0000000-0000-0000-0000-00000000000b', 1, 100);
