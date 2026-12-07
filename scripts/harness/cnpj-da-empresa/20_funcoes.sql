\set ON_ERROR_STOP off
\pset tuples_only on
CREATE TEMP TABLE f(ok boolean, d text);
\set T '''20e08592-f957-4e72-b7eb-251387e34eb9'''
\set MJ '''ba24efb7-e3d8-4a31-9dc9-daf80bb9acff'''
\set PVC '''79d764fe-4acd-43e2-bed9-38e20667ca3d'''
\set POR '''00000000-0000-0000-0000-0000000000aa'''
INSERT INTO users VALUES (:POR);
-- grava a aliquota do DAS no CNPJ do Simples (a tela do onboarding)
SELECT public.superadmin_gravar_cnpj_da_empresa(:T, :POR, '53.854.800/0001-36', 'De Paula Comercio e Servico Ltda', 'SIMPLES_NACIONAL', 6.5) AS r \gset
INSERT INTO f SELECT :'r'::jsonb->>'resultado' = 'trocado', 'DAS gravado: trocado';
INSERT INTO f SELECT (select das_aliquota_pct from orcamentista_empresa_cnpj where cnpj='53854800000136')=6.5 AND (select atualizado_por from orcamentista_empresa_cnpj where cnpj='53854800000136')=:POR, 'DAS 6,5 e autor gravados';
INSERT INTO f SELECT (select count(*) from superadmin_alteracao_log where tabela='orcamentista_empresa_cnpj' and por=:POR and (antes->>'das_aliquota_pct') is null and (depois->>'das_aliquota_pct')='6.5')=1, 'o log guarda antes (nulo) e depois (6.5)';
SELECT public.superadmin_gravar_cnpj_da_empresa(:T, :POR, '53854800000136', 'De Paula Comercio e Servico Ltda', 'SIMPLES_NACIONAL', 6.5) AS r \gset
INSERT INTO f SELECT :'r'::jsonb->>'resultado' = 'igual' AND (select count(*) from superadmin_alteracao_log where por=:POR)=1, 'o mesmo valor nao grava nem loga';
-- CNPJ novo
SELECT public.superadmin_gravar_cnpj_da_empresa(:T, :POR, '11222333000181', 'Filial', 'LUCRO_REAL', NULL) AS r \gset
INSERT INTO f SELECT :'r'::jsonb->>'resultado' = 'criado', 'CNPJ novo criado';
INSERT INTO f SELECT (select count(*) from superadmin_alteracao_log where tabela='orcamentista_empresa_cnpj' and por=:POR and antes is null and depois->>'cnpj'='11222333000181')=1, 'a criacao do CNPJ e logada (antes nulo)';
-- recusas
DO $$ DECLARE n int:=0; BEGIN
 BEGIN PERFORM public.superadmin_gravar_cnpj_da_empresa('20e08592-f957-4e72-b7eb-251387e34eb9','00000000-0000-0000-0000-0000000000aa','123','x','SIMPLES_NACIONAL',5); EXCEPTION WHEN sqlstate '22023' THEN n:=n+1; END;
 BEGIN PERFORM public.superadmin_gravar_cnpj_da_empresa('20e08592-f957-4e72-b7eb-251387e34eb9','00000000-0000-0000-0000-0000000000aa','11222333000181','x','LUCRO_REAL',5); EXCEPTION WHEN sqlstate '22023' THEN n:=n+1; END;
 BEGIN PERFORM public.superadmin_gravar_cnpj_da_empresa('20e08592-f957-4e72-b7eb-251387e34eb9','00000000-0000-0000-0000-0000000000aa','53854800000136','x','SIMPLES_NACIONAL',0); EXCEPTION WHEN sqlstate '22023' THEN n:=n+1; END;
 BEGIN PERFORM public.superadmin_gravar_cnpj_da_empresa('20e08592-f957-4e72-b7eb-251387e34eb9','00000000-0000-0000-0000-0000000000aa','53854800000136','x','SIMPLES_NACIONAL',100); EXCEPTION WHEN sqlstate '22023' THEN n:=n+1; END;
 BEGIN PERFORM public.superadmin_gravar_cnpj_da_empresa('20e08592-f957-4e72-b7eb-251387e34eb9','00000000-0000-0000-0000-0000000000aa','53854800000136','x','PRESUMIDO',5); EXCEPTION WHEN sqlstate '22023' THEN n:=n+1; END;
 BEGIN PERFORM public.superadmin_gravar_cnpj_da_empresa('99999999-9999-9999-9999-999999999999','00000000-0000-0000-0000-0000000000aa','53854800000136','x','SIMPLES_NACIONAL',5); EXCEPTION WHEN sqlstate 'P0002' THEN n:=n+1; END;
 INSERT INTO f VALUES (n=6, 'recusas: CNPJ curto, DAS no Lucro Real, DAS 0, DAS 100, regime invalido, empresa inexistente ('||n||'/6)');
END $$;
-- DAS vazio no Simples e valido (nao informado), e volta a nulo, nunca zero
SELECT public.superadmin_gravar_cnpj_da_empresa(:T, :POR, '53854800000136', 'De Paula Comercio e Servico Ltda', 'SIMPLES_NACIONAL', NULL) AS r \gset
INSERT INTO f SELECT (select das_aliquota_pct from orcamentista_empresa_cnpj where cnpj='53854800000136') IS NULL, 'DAS pode voltar a nao informado (nulo)';
SELECT public.superadmin_gravar_cnpj_da_empresa(:T, :POR, '53854800000136', 'De Paula Comercio e Servico Ltda', 'SIMPLES_NACIONAL', 6.5) AS r \gset
-- vinculo
SELECT public.superadmin_definir_cnpj_da_materia_prima(:T, :POR, :PVC, (select id from orcamentista_empresa_cnpj where cnpj='94328960000129')) AS r \gset
INSERT INTO f SELECT :'r'::jsonb->>'resultado' = 'trocado' AND (select cnpj_id from orcamentista_materia_prima where id=:PVC)=(select id from orcamentista_empresa_cnpj where cnpj='94328960000129'), 'PVC vinculada ao CNPJ de Lucro Real';
SELECT public.superadmin_definir_cnpj_da_materia_prima(:T, :POR, :PVC, (select id from orcamentista_empresa_cnpj where cnpj='94328960000129')) AS r \gset
INSERT INTO f SELECT :'r'::jsonb->>'resultado' = 'igual', 'mesmo vinculo nao grava';
SELECT public.superadmin_definir_cnpj_da_materia_prima(:T, :POR, :PVC, NULL) AS r \gset
INSERT INTO f SELECT (select cnpj_id from orcamentista_materia_prima where id=:PVC) IS NULL, 'NULO desvincula';
INSERT INTO f SELECT (select count(*) from superadmin_alteracao_log where tabela='orcamentista_materia_prima' and por=:POR)=2, 'vinculo e desvinculo logados';
-- outra empresa
INSERT INTO tenants VALUES ('b0000000-0000-0000-0000-00000000000b','B','99999999999999') ON CONFLICT DO NOTHING;
INSERT INTO orcamentista_empresa_cnpj(tenant_id,cnpj,regime_tributario) VALUES ('b0000000-0000-0000-0000-00000000000b','88888888888888','SIMPLES_NACIONAL') ON CONFLICT DO NOTHING;
DO $$ DECLARE n int:=0; BEGIN
 BEGIN PERFORM public.superadmin_definir_cnpj_da_materia_prima('20e08592-f957-4e72-b7eb-251387e34eb9','00000000-0000-0000-0000-0000000000aa','79d764fe-4acd-43e2-bed9-38e20667ca3d',(select id from orcamentista_empresa_cnpj where cnpj='88888888888888')); EXCEPTION WHEN sqlstate 'P0002' THEN n:=n+1; END;
 BEGIN PERFORM public.superadmin_definir_cnpj_da_materia_prima('b0000000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-0000000000aa','79d764fe-4acd-43e2-bed9-38e20667ca3d',NULL); EXCEPTION WHEN sqlstate 'P0002' THEN n:=n+1; END;
 INSERT INTO f VALUES (n=2, 'CNPJ de outra empresa e materia-prima de outra empresa: recusados ('||n||'/2)');
END $$;
INSERT INTO f SELECT NOT has_function_privilege('authenticated','public.superadmin_gravar_cnpj_da_empresa(uuid,uuid,text,text,text,numeric)','EXECUTE') AND NOT has_function_privilege('anon','public.superadmin_definir_cnpj_da_materia_prima(uuid,uuid,uuid,uuid)','EXECUTE'), 'EXECUTE so do service_role';
SELECT CASE WHEN ok THEN 'NOTICE:  ok: ' ELSE 'ERROR:  FALHOU: ' END || d FROM f;
