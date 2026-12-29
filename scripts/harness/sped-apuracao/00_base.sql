-- A BASE do harness da 20261230000100 (a apuracao, o 1010 e as notas de saida do SPED). NAO TOCA PRODUCAO.
-- Reusa a base do harness da 20261229000100 (../sped-efd/00_base.sql: a do estoque por lotes, a do PCP, os papeis do Supabase, as funcoes de
-- RLS e o privilegio padrao de producao, mais um usuario comum). Acrescenta a coluna tenants.cnpj_cpf, como em producao (o gerador ja a le,
-- e o gatilho desta migracao confere o CNPJ da chave contra ela): A = 11.222.333/0001-81, B = 11.444.777/0001-61 (dados ficticios).
-- O run.sh aplica, em ordem, a pilha da main ate a 20261229000100 e esta migracao por cima, DUAS vezes.
\ir ../sped-efd/00_base.sql
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS cnpj_cpf text;
UPDATE public.tenants SET cnpj_cpf = '11.222.333/0001-81' WHERE id = '20e08592-f957-4e72-b7eb-251387e34eb9';
UPDATE public.tenants SET cnpj_cpf = '11.444.777/0001-61' WHERE id = '14363adf-857e-48fe-9b18-1bceb7856ee9';
