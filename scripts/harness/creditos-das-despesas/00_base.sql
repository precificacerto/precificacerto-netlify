-- A BASE do harness da 20261228000003 (os créditos das despesas). NAO TOCA PRODUCAO.
-- Reusa a base da 20261228000002 (../contas-a-pagar-da-nota/00_base.sql: as tabelas do PCP e do estoque, os papeis do Supabase, o auth.uid()
-- pelo claim, as funcoes de RLS com o corpo de producao, o PRIVILEGIO PADRAO e a cash_entries na forma de producao). O run.sh aplica, em
-- ordem, a 20261224000001, a 20261224000002, a 20261228000001 e a 20261228000002 (o livro de creditos) antes desta.
\ir ../contas-a-pagar-da-nota/00_base.sql
-- as colunas do bloco fiscal antigo na cash_entries (o credito que a DRE le), como em producao (numeric, nulas)
ALTER TABLE public.cash_entries ADD COLUMN IF NOT EXISTS valor_icms numeric, ADD COLUMN IF NOT EXISTS valor_pis numeric, ADD COLUMN IF NOT EXISTS valor_cofins numeric,
  ADD COLUMN IF NOT EXISTS valor_ipi numeric, ADD COLUMN IF NOT EXISTS valor_cbs numeric, ADD COLUMN IF NOT EXISTS valor_ibs numeric;
