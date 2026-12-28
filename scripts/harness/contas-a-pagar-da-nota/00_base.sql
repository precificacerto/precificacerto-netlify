-- A BASE do harness da 20261228000002 (as contas a pagar da nota de compra). NAO TOCA PRODUCAO.
-- Reusa a base do estoque (../estoque-por-lotes/00_base.sql, que reusa a do PCP: as tabelas, os papeis do Supabase, o auth.uid() pelo claim,
-- as funcoes de RLS com o corpo de producao e o PRIVILEGIO PADRAO de producao) e acrescenta a cash_entries na forma de PRODUCAO, medida em
-- 28/12/2026 (information_schema, pg_constraint, pg_policies, pg_enum): as colunas que a funcao grava e as CHECKs/FKs de la, a RLS
-- cash_entries_tenant_isolation (ALL, tenant_id = get_my_tenant_id()) e o GRANT de tudo a authenticated e service_role.
\ir ../estoque-por-lotes/00_base.sql
CREATE TYPE public.cash_direction AS ENUM ('INCOME', 'EXPENSE');
CREATE TYPE public.payment_method AS ENUM ('PIX', 'DINHEIRO', 'CARTAO_CREDITO', 'CARTAO_DEBITO', 'BOLETO', 'TRANSFERENCIA', 'LANCAMENTOS_A_RECEBER', 'CHEQUE', 'CHEQUE_PRE_DATADO');
CREATE TYPE public.recurrence_type AS ENUM ('ONCE', 'WEEKLY', 'BIWEEKLY', 'MONTHLY', 'QUARTERLY');
CREATE FUNCTION public.get_my_tenant_id() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT tenant_id FROM public.users WHERE id = auth.uid() $$;
CREATE TABLE public.cash_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  type public.cash_direction NOT NULL,
  amount numeric NOT NULL,
  due_date date, paid_date date, description text,
  created_at timestamptz NOT NULL DEFAULT now(), created_by uuid,
  payment_method public.payment_method,
  origin_type text, origin_id uuid, contact_id uuid,
  expense_group text CONSTRAINT cash_entries_expense_group_check CHECK (expense_group = ANY (ARRAY['MAO_DE_OBRA', 'MAO_DE_OBRA_PRODUTIVA', 'MAO_DE_OBRA_ADMINISTRATIVA',
    'DESPESA_FIXA', 'COMPROMISSOS_FINANCEIROS', 'DESPESA_FINANCEIRA', 'DESPESA_VARIAVEL', 'IMPOSTO', 'IMPOSTO_LUCRO', 'IMPOSTO_FATURAMENTO_DENTRO', 'CUSTO_PRODUTOS',
    'ATIVIDADES_TERCEIRIZADAS', 'REGIME_TRIBUTARIO', 'COMISSOES', 'RESERVA_TECNICA', 'DEDUCAO_RECEITA', 'LUCRO', 'AMORTIZACAO', 'REPASSE', 'INVESTIMENTO', 'OUTROS'])),
  recurrence_type public.recurrence_type DEFAULT 'MONTHLY',
  installment_number integer, installment_total integer,
  is_active boolean DEFAULT true,
  expense_category text,
  installment_group_id uuid,
  purchase_invoice_id uuid,
  reversed_at date, reversal_entry_id uuid);
ALTER TABLE public.cash_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY cash_entries_tenant_isolation ON public.cash_entries FOR ALL USING (tenant_id = public.get_my_tenant_id());
GRANT ALL ON public.cash_entries TO authenticated, service_role;
