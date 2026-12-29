-- A BASE do harness da 20261231000100 (as saidas no estoque). NAO TOCA PRODUCAO.
-- Reusa a base do harness da 20261230000100 (../sped-apuracao/00_base.sql: a do fechamento do mes e do SPED, a do estoque por lotes, a do
-- PCP, os papeis do Supabase, as funcoes de RLS e o privilegio padrao de producao, e tenants.cnpj_cpf: A = 11.222.333/0001-81,
-- B = 11.444.777/0001-61, dados ficticios). O run.sh aplica, em ordem, a pilha da main ate a 20261230000100 e esta migracao por cima, DUAS vezes.
\ir ../sped-apuracao/00_base.sql
