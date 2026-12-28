-- A BASE do harness da 20261224000002 (o parcelamento e os pedidos de compra). NAO TOCA PRODUCAO.
-- Reusa a base da 20261224000001 (scripts/harness/pcp/00_base.sql: as tabelas, os papeis do Supabase, o auth.uid() pelo claim, as funcoes de
-- RLS com o corpo de producao e o PRIVILEGIO PADRAO de producao) e acrescenta o que esta le: budget_installment_rows (a tabela das parcelas,
-- so as colunas que importam). O run.sh aplica a 20261224000001 antes, porque esta depende da pcp_prazo_categoria.
\ir ../pcp/00_base.sql
CREATE TABLE public.budget_installment_rows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), budget_id uuid NOT NULL REFERENCES public.budgets(id) ON DELETE CASCADE,
  due_date date NOT NULL, amount numeric NOT NULL, sort_order integer NOT NULL DEFAULT 0);
-- duas vendas efetivadas: uma de cada empresa
INSERT INTO public.sales (id, tenant_id, budget_id, status, is_active, sale_type) VALUES
  ('e0000000-0000-0000-0000-000000000001', '20e08592-f957-4e72-b7eb-251387e34eb9', 'd0000000-0000-0000-0000-000000000001', 'COMPLETED', true, 'FROM_BUDGET'),
  ('e0000000-0000-0000-0000-000000000002', '14363adf-857e-48fe-9b18-1bceb7856ee9', NULL, 'COMPLETED', true, 'DIRECT');
