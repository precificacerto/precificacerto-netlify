-- A BASE do harness da 20261231000200 (a nota de saida nao move o estoque). NAO TOCA PRODUCAO.
-- Reusa a base do harness da 20261230000100 (../sped-apuracao/00_base.sql: papeis do Supabase, funcoes de RLS, privilegio padrao de producao,
-- tenants A = 11.222.333/0001-81 e B = 11.444.777/0001-61, dados ficticios). O run.sh aplica a pilha da main ate a 20261231000100 e esta por
-- cima, DUAS vezes.
\ir ../sped-apuracao/00_base.sql
