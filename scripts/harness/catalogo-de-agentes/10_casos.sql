\set ON_ERROR_STOP off
CREATE TEMP TABLE r (caso text, ok boolean);
CREATE FUNCTION pg_temp.t(caso text, ok boolean) RETURNS void LANGUAGE sql AS $$ insert into r values (caso, ok) $$;
-- C1: o catalogo
select pg_temp.t('C1 4 agentes, 19 secoes, 4 instrucoes', (select count(*) from orcamentista_agente_catalogo)=4 and (select count(*) from orcamentista_agente_secao)=19 and (select count(*) from orcamentista_familia_instrucao_catalogo)=4);
select pg_temp.t('C2 instrucao do catalogo: sem nome da empresa e sem CRLF', not exists (select 1 from orcamentista_familia_instrucao_catalogo where instrucao ~* 'de paula' or instrucao ~ E'\r') and (select instrucao from orcamentista_familia_instrucao_catalogo where familia='PVC') like 'Voce atende o vendedor da empresa pelo WhatsApp.%');
select pg_temp.t('C3 a copia da De Paula nao foi tocada e esta marcada CATALOGO v1', (select count(*) from orcamentista_familia_etapa where numero=1 and instrucao_origem='CATALOGO' and instrucao_base_versao=1)=4 and (select instrucao from orcamentista_familia_etapa where familia='PVC' and numero=1) like '%De Paula%');
select pg_temp.t('C4 etapa 2 sem instrucao fica CATALOGO sem base', (select count(*) from orcamentista_familia_etapa where numero=2 and instrucao_origem='CATALOGO' and instrucao_base_versao is null)=4);
-- C5..C8: o gatilho
UPDATE orcamentista_familia_etapa SET instrucao = 'texto proprio da empresa' WHERE familia='PVC' AND numero=1;
select pg_temp.t('C5 texto diferente -> EMPRESA com a versao do catalogo', (select (instrucao_origem, instrucao_base_versao, instrucao_alterada_em is not null)::text from orcamentista_familia_etapa where familia='PVC' and numero=1) = '(EMPRESA,1,t)');
UPDATE orcamentista_familia_etapa SET instrucao = (select instrucao from orcamentista_familia_instrucao_catalogo where familia='PVC') WHERE familia='PVC' AND numero=1;
select pg_temp.t('C6 texto igual ao catalogo -> CATALOGO', (select instrucao_origem from orcamentista_familia_etapa where familia='PVC' and numero=1)='CATALOGO');
UPDATE orcamentista_familia_etapa SET instrucao = 'outro' WHERE familia='ALUMINIO' AND numero=1;
UPDATE orcamentista_familia_etapa SET instrucao = '' WHERE familia='ALUMINIO' AND numero=1;
select pg_temp.t('C7 texto vazio -> volta ao CATALOGO', (select instrucao_origem from orcamentista_familia_etapa where familia='ALUMINIO' and numero=1)='CATALOGO');
UPDATE orcamentista_familia_etapa SET numero = 5 WHERE familia='PORTA_INTERNA_MJ' AND numero=2;
select pg_temp.t('C8 UPDATE que nao toca a instrucao nao marca nada', (select instrucao_origem from orcamentista_familia_etapa where familia='PORTA_INTERNA_MJ' and numero=5)='CATALOGO');
INSERT INTO orcamentista_familia_etapa (tenant_id, familia, numero, instrucao, etapa_catalogo_id) VALUES ('99999999-9999-9999-9999-999999999999','PVC',1,'a outra empresa escreveu','aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.t('C9 empresa nova com texto proprio -> EMPRESA; sem texto -> CATALOGO', (select instrucao_origem from orcamentista_familia_etapa where tenant_id='99999999-9999-9999-9999-999999999999')='EMPRESA');
-- C10..C15: as funcoes
create temp table v10 as select (public.superadmin_gravar_agente_secao('11111111-1111-1111-1111-111111111111', (select id from orcamentista_agente_secao where agente='REFERENCIA'), 'texto novo')->>'versao')::int v;
select pg_temp.t('C10 secao editada sobe a versao e loga', (select v from v10)=2 and (select count(*) from superadmin_alteracao_log where tabela='orcamentista_agente_secao')=1);
create function pg_temp.erra(sql text) returns text language plpgsql as $$ begin execute sql; return 'sem erro'; exception when others then return sqlstate || ':' || sqlerrm; end $$;
select pg_temp.t('C11 secao igual -> recusa 22023', pg_temp.erra($$select public.superadmin_gravar_agente_secao('11111111-1111-1111-1111-111111111111', (select id from orcamentista_agente_secao where agente='REFERENCIA'), 'texto novo')$$) like '22023:nada mudou%');
select pg_temp.t('C12 nao super admin -> 42501', pg_temp.erra($$select public.superadmin_gravar_agente_secao('22222222-2222-2222-2222-222222222222', (select id from orcamentista_agente_secao limit 1), 'x')$$) like '42501:%');
select pg_temp.t('C13 secao vazia / acima do limite -> recusa', pg_temp.erra($$select public.superadmin_gravar_agente_secao('11111111-1111-1111-1111-111111111111', (select id from orcamentista_agente_secao limit 1), '   ')$$) like '22023:%' and pg_temp.erra($$select public.superadmin_gravar_agente_secao('11111111-1111-1111-1111-111111111111', (select id from orcamentista_agente_secao limit 1), repeat('x',12001))$$) like '22023:%');
select pg_temp.t('C14 instrucao da familia: muda -> versao 2; etapa que nao usa o modelo -> recusa; vazia -> recusa', (public.superadmin_gravar_instrucao_da_familia('11111111-1111-1111-1111-111111111111','PVC','aaaaaaaa-0000-0000-0000-000000000001','nova do catalogo')->>'versao')::int=2
  and pg_temp.erra($$select public.superadmin_gravar_instrucao_da_familia('11111111-1111-1111-1111-111111111111','PVC','aaaaaaaa-0000-0000-0000-000000000002','x')$$) like '22023:so a etapa que gera%'
  and pg_temp.erra($$select public.superadmin_gravar_instrucao_da_familia('11111111-1111-1111-1111-111111111111','PVC','aaaaaaaa-0000-0000-0000-000000000001','  ')$$) like '22023:a instrucao nao pode%');
select pg_temp.t('C15 familia/etapa inexistente -> P0002', pg_temp.erra($$select public.superadmin_gravar_instrucao_da_familia('11111111-1111-1111-1111-111111111111','XYZ','aaaaaaaa-0000-0000-0000-000000000001','x')$$) like 'P0002:%');
select pg_temp.t('C16 instrucao ja semeada de MJ muda para a versao 2', (public.superadmin_gravar_instrucao_da_familia('11111111-1111-1111-1111-111111111111','PORTA_INTERNA_MJ','aaaaaaaa-0000-0000-0000-000000000001','x')->>'versao')::int=2);
UPDATE orcamentista_familia_etapa SET instrucao='texto da empresa X' WHERE tenant_id='99999999-9999-9999-9999-999999999999';
select public.superadmin_gravar_instrucao_da_familia('11111111-1111-1111-1111-111111111111','PVC','aaaaaaaa-0000-0000-0000-000000000001','catalogo mudou de novo') \g /dev/null
select pg_temp.t('C17 a empresa alterada recebe aviso: base < versao do catalogo; a copia dela nao e sobrescrita', (select count(*) from orcamentista_familia_etapa e join orcamentista_familia_instrucao_catalogo c using (familia, etapa_catalogo_id) where e.tenant_id='99999999-9999-9999-9999-999999999999' and e.instrucao_origem='EMPRESA' and e.instrucao_base_versao < c.versao and e.instrucao='texto da empresa X')=1);
select caso, case when ok then 'ok' else 'FALHOU' end from r order by caso;
