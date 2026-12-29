-- A BASE do harness da 20261229000100 (o fechamento do mes e o SPED). NAO TOCA PRODUCAO.
-- Reusa a base do estoque por lotes (que reusa a do PCP: as tabelas, os papeis do Supabase, o auth.uid() pelo claim, as funcoes de RLS com o
-- corpo de producao e o PRIVILEGIO PADRAO de producao). O run.sh aplica a 20261224000001, a 20261224000002 e a 20261228000001 depois desta
-- base, e esta migracao por cima, DUAS vezes. Acrescenta um usuario comum (role 'user') da De Paula, para a reabertura sem permissao.
\ir ../estoque-por-lotes/00_base.sql
INSERT INTO public.users VALUES ('a0000000-0000-0000-0000-000000000002', '20e08592-f957-4e72-b7eb-251387e34eb9', 'user', false);
