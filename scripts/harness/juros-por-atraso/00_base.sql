-- A BASE do harness da 20261229000001 (os juros por atraso). NAO TOCA PRODUCAO.
-- Reusa a base da 20261228000003 (../creditos-das-despesas/00_base.sql: a da 20261228000002 mais as colunas valor_* do bloco fiscal antigo) e
-- acrescenta as colunas da cash_entries que o estorno da tela grava, como em producao (medido pela API em 29/12/2026: reversal_of_entry_id uuid).
-- O run.sh aplica, em ordem, a 20261224000001, a 20261224000002, a 20261228000001, a 20261228000002 e a 20261228000003 antes desta.
\ir ../creditos-das-despesas/00_base.sql
ALTER TABLE public.cash_entries ADD COLUMN IF NOT EXISTS reversal_of_entry_id uuid;
