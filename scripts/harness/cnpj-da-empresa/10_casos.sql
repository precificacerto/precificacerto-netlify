\set ON_ERROR_STOP off
\pset tuples_only on
CREATE TEMP TABLE r(ok boolean, d text);
-- aplicada 2x: estado final
INSERT INTO r SELECT (select count(*) from orcamentista_empresa_cnpj)=2, 'dois CNPJs (idempotente em 2 aplicacoes)';
INSERT INTO r SELECT (select count(*) from orcamentista_empresa_cnpj where cnpj='94328960000129' and regime_tributario='LUCRO_REAL')=1, 'CNPJ de Lucro Real da De Paula';
INSERT INTO r SELECT (select count(*) from orcamentista_empresa_cnpj where cnpj='53854800000136' and regime_tributario='SIMPLES_NACIONAL' and das_aliquota_pct is null)=1, 'CNPJ do Simples com DAS nulo';
INSERT INTO r SELECT (select count(*) from orcamentista_materia_prima m join orcamentista_empresa_cnpj c on c.id=m.cnpj_id where c.cnpj='53854800000136' and m.familia in ('PORTA_INTERNA_MJ','PORTA_INTERNA_NV'))=2, 'MJ e NV no CNPJ do Simples';
INSERT INTO r SELECT (select count(*) from orcamentista_materia_prima where cnpj_id is null and familia in ('PVC','ALUMINIO'))=2, 'PVC e Aluminio sem vinculo';
INSERT INTO r SELECT (select count(*) from superadmin_alteracao_log)=4, 'log: 2 CNPJs + 2 familias, sem duplicar na 2a aplicacao';
INSERT INTO r SELECT NOT has_table_privilege('anon','orcamentista_empresa_cnpj','SELECT') AND NOT has_table_privilege('authenticated','orcamentista_empresa_cnpj','SELECT') AND has_table_privilege('service_role','orcamentista_empresa_cnpj','SELECT'), 'grants: so service_role';
INSERT INTO r SELECT (select relrowsecurity from pg_class where relname='orcamentista_empresa_cnpj') AND (select count(*) from pg_policies where tablename='orcamentista_empresa_cnpj')=4, 'RLS ligada, 4 politicas';
-- constraints
DO $$ DECLARE n int:=0; BEGIN
 BEGIN INSERT INTO orcamentista_empresa_cnpj(tenant_id,cnpj,regime_tributario,das_aliquota_pct) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9','11111111111111','LUCRO_REAL',5); EXCEPTION WHEN check_violation THEN n:=n+1; END;
 BEGIN INSERT INTO orcamentista_empresa_cnpj(tenant_id,cnpj,regime_tributario,das_aliquota_pct) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9','22222222222222','SIMPLES_NACIONAL',0); EXCEPTION WHEN check_violation THEN n:=n+1; END;
 BEGIN INSERT INTO orcamentista_empresa_cnpj(tenant_id,cnpj,regime_tributario,das_aliquota_pct) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9','33333333333333','SIMPLES_NACIONAL',100); EXCEPTION WHEN check_violation THEN n:=n+1; END;
 BEGIN INSERT INTO orcamentista_empresa_cnpj(tenant_id,cnpj,regime_tributario) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9','123','SIMPLES_NACIONAL'); EXCEPTION WHEN check_violation THEN n:=n+1; END;
 BEGIN INSERT INTO orcamentista_empresa_cnpj(tenant_id,cnpj,regime_tributario) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9','44444444444444','LUCRO_PRESUMIDO'); EXCEPTION WHEN check_violation THEN n:=n+1; END;
 BEGIN INSERT INTO orcamentista_empresa_cnpj(tenant_id,cnpj,regime_tributario) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9','53854800000136','SIMPLES_NACIONAL'); EXCEPTION WHEN unique_violation THEN n:=n+1; END;
 INSERT INTO r VALUES (n=6, 'constraints: DAS no Lucro Real, DAS 0, DAS 100, CNPJ curto, regime invalido, CNPJ duplicado: todos recusados ('||n||'/6)');
END $$;
-- DAS valido aceito
INSERT INTO orcamentista_empresa_cnpj(tenant_id,cnpj,regime_tributario,das_aliquota_pct) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9','55555555555555','SIMPLES_NACIONAL',6.5);
INSERT INTO r SELECT (select das_aliquota_pct from orcamentista_empresa_cnpj where cnpj='55555555555555')=6.5, 'DAS 6,5 aceito';
-- vínculo cruzado entre tenants recusado
INSERT INTO tenants VALUES ('b0000000-0000-0000-0000-00000000000b','B','99999999999999');
INSERT INTO orcamentista_materia_prima(id,tenant_id,nome,familia,formato) VALUES ('c2000000-0000-0000-0000-00000000000b','b0000000-0000-0000-0000-00000000000b','PVC B','PVC','FABRICACAO');
DO $$ DECLARE ok boolean:=false; BEGIN
 BEGIN UPDATE orcamentista_materia_prima SET cnpj_id=(select id from orcamentista_empresa_cnpj where cnpj='53854800000136') WHERE id='c2000000-0000-0000-0000-00000000000b'; EXCEPTION WHEN foreign_key_violation THEN ok:=true; END;
 INSERT INTO r VALUES (ok, 'familia de outra empresa nao vincula CNPJ da De Paula (FK composta)');
END $$;
-- CNPJ vinculado nao se apaga
DO $$ DECLARE ok boolean:=false; BEGIN
 BEGIN DELETE FROM orcamentista_empresa_cnpj WHERE cnpj='53854800000136'; EXCEPTION WHEN foreign_key_violation THEN ok:=true; END;
 INSERT INTO r VALUES (ok, 'CNPJ com familia vinculada nao e apagado (RESTRICT)');
END $$;
SELECT CASE WHEN ok THEN 'NOTICE:  ok: ' ELSE 'ERROR:  FALHOU: ' END || d FROM r;
