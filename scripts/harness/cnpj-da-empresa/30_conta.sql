\set ON_ERROR_STOP off
\pset tuples_only on
CREATE TEMP TABLE f(ok boolean, d text);
\set T '''20e08592-f957-4e72-b7eb-251387e34eb9'''
\set POR '''00000000-0000-0000-0000-0000000000bb'''
INSERT INTO users VALUES (:POR) ON CONFLICT DO NOTHING;
-- a conta grava o Anexo e o faturamento de 12 meses no CNPJ do Simples
SELECT public.gravar_cnpj_da_conta(:T, :POR, '53.854.800/0001-36', 'Comercio', 'SIMPLES_NACIONAL', 'i', 1000000) AS r \gset
INSERT INTO f SELECT :'r'::jsonb->>'resultado' = 'trocado', 'conta: Anexo e faturamento gravados (trocado)';
INSERT INTO f SELECT (select simples_anexo from orcamentista_empresa_cnpj where cnpj='53854800000136')='I' AND (select simples_receita_12m from orcamentista_empresa_cnpj where cnpj='53854800000136')=1000000 AND (select atualizado_por from orcamentista_empresa_cnpj where cnpj='53854800000136')=:POR, 'conta: o Anexo vira maiusculo, o faturamento fica e o autor e o da sessao';
INSERT INTO f SELECT (select count(*) from superadmin_alteracao_log where tabela='orcamentista_empresa_cnpj' and por=:POR and depois->>'funcao'='gravar_cnpj_da_conta' and (antes->>'simples_anexo') is null and (depois->>'simples_anexo')='I')=1, 'conta: a troca loga antes (nulo) e depois (I) com o nome da funcao';
SELECT public.gravar_cnpj_da_conta(:T, :POR, '53854800000136', 'Comercio', 'SIMPLES_NACIONAL', 'I', 1000000) AS r \gset
INSERT INTO f SELECT :'r'::jsonb->>'resultado' = 'igual' AND (select count(*) from superadmin_alteracao_log where por=:POR)=1, 'conta: o mesmo valor nao grava nem loga';
-- CNPJ novo no Lucro Real
SELECT public.gravar_cnpj_da_conta(:T, :POR, '22333444000155', 'Filial 2', 'LUCRO_REAL', NULL, NULL) AS r \gset
INSERT INTO f SELECT :'r'::jsonb->>'resultado' = 'criado' AND (select count(*) from superadmin_alteracao_log where por=:POR and antes is null and depois->>'cnpj'='22333444000155')=1, 'conta: CNPJ novo criado e logado';
-- trocar o Simples por Lucro Real sem zerar Anexo/faturamento e recusado; zerando, passa
DO $$ DECLARE n int:=0; BEGIN
 BEGIN PERFORM public.gravar_cnpj_da_conta('20e08592-f957-4e72-b7eb-251387e34eb9','00000000-0000-0000-0000-0000000000bb','53854800000136','x','LUCRO_REAL','I',NULL); EXCEPTION WHEN sqlstate '22023' THEN n:=n+1; END;
 BEGIN PERFORM public.gravar_cnpj_da_conta('20e08592-f957-4e72-b7eb-251387e34eb9','00000000-0000-0000-0000-0000000000bb','53854800000136','x','LUCRO_REAL',NULL,500); EXCEPTION WHEN sqlstate '22023' THEN n:=n+1; END;
 BEGIN PERFORM public.gravar_cnpj_da_conta('20e08592-f957-4e72-b7eb-251387e34eb9','00000000-0000-0000-0000-0000000000bb','53854800000136','x','SIMPLES_NACIONAL','VI',500); EXCEPTION WHEN sqlstate '22023' THEN n:=n+1; END;
 BEGIN PERFORM public.gravar_cnpj_da_conta('20e08592-f957-4e72-b7eb-251387e34eb9','00000000-0000-0000-0000-0000000000bb','53854800000136','x','SIMPLES_NACIONAL','I',0); EXCEPTION WHEN sqlstate '22023' THEN n:=n+1; END;
 BEGIN PERFORM public.gravar_cnpj_da_conta('20e08592-f957-4e72-b7eb-251387e34eb9','00000000-0000-0000-0000-0000000000bb','123','x','SIMPLES_NACIONAL','I',500); EXCEPTION WHEN sqlstate '22023' THEN n:=n+1; END;
 BEGIN PERFORM public.gravar_cnpj_da_conta('20e08592-f957-4e72-b7eb-251387e34eb9','00000000-0000-0000-0000-0000000000bb','53854800000136','x','PRESUMIDO',NULL,NULL); EXCEPTION WHEN sqlstate '22023' THEN n:=n+1; END;
 BEGIN PERFORM public.gravar_cnpj_da_conta('99999999-9999-9999-9999-999999999999','00000000-0000-0000-0000-0000000000bb','53854800000136','x','SIMPLES_NACIONAL','I',500); EXCEPTION WHEN sqlstate 'P0002' THEN n:=n+1; END;
 INSERT INTO f VALUES (n=7, 'conta: recusas (Anexo no Lucro Real, faturamento no Lucro Real, Anexo VI, faturamento zero, CNPJ curto, regime invalido, empresa inexistente) ('||n||'/7)');
END $$;
INSERT INTO f SELECT (select simples_anexo from orcamentista_empresa_cnpj where cnpj='53854800000136')='I', 'conta: a recusa nao gravou nada (o Anexo segue I)';
SELECT public.gravar_cnpj_da_conta(:T, :POR, '53854800000136', 'x', 'SIMPLES_NACIONAL', NULL, NULL) AS r \gset
INSERT INTO f SELECT (select simples_anexo is null and simples_receita_12m is null from orcamentista_empresa_cnpj where cnpj='53854800000136'), 'conta: Anexo e faturamento vazios voltam a nulo, nunca zero';
-- tabela: CHECK direto recusa Anexo sem Simples
DO $$ BEGIN
 BEGIN UPDATE orcamentista_empresa_cnpj SET simples_anexo='I' WHERE cnpj='94328960000129'; INSERT INTO f VALUES (false,'CHECK: Anexo no Lucro Real passou'); EXCEPTION WHEN check_violation THEN INSERT INTO f VALUES (true,'CHECK da tabela: Anexo no Lucro Real recusado'); END;
END $$;
INSERT INTO f SELECT NOT has_function_privilege('authenticated','public.gravar_cnpj_da_conta(uuid,uuid,text,text,text,text,numeric)','EXECUTE') AND NOT has_function_privilege('anon','public.gravar_cnpj_da_conta(uuid,uuid,text,text,text,text,numeric)','EXECUTE') AND has_function_privilege('service_role','public.gravar_cnpj_da_conta(uuid,uuid,text,text,text,text,numeric)','EXECUTE'), 'conta: EXECUTE so do service_role';
SELECT CASE WHEN ok THEN 'NOTICE:  ok: ' ELSE 'ERROR:  FALHOU: ' END || d FROM f;
