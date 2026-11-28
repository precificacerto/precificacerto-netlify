\set ON_ERROR_STOP off
\pset tuples_only on
create temp table r (caso text, ok boolean, detalhe text);
grant select, insert on pg_temp.r to public;
do $$ begin end $$;
-- helper: roda como um papel e usuario, registra se deu erro
create or replace function pg_temp.tenta(caso text, sub text, esperado_erro boolean, sql text) returns void language plpgsql as $f$
declare erro text;
begin
  perform set_config('request.jwt.claim.sub', sub, true);
  begin
    execute 'set local role authenticated';
    execute sql;
    execute 'reset role';
    erro := null;
  exception when others then
    execute 'reset role';
    erro := sqlerrm;
  end;
  insert into r values (caso, (erro is not null) = esperado_erro, coalesce(erro, 'sem erro'));
end $f$;
select pg_temp.tenta('A admin insere o proprio', 'aaaaaaaa-0000-0000-0000-000000000001', false, $q$insert into public.orcamentista_dicionario (tenant_id, tipo, expressao, referencia) values ('11111111-1111-1111-1111-111111111111','VIDRO','Incolor 6','VFIN06')$q$);
select pg_temp.tenta('A admin NAO insere o geral', 'aaaaaaaa-0000-0000-0000-000000000001', true, $q$insert into public.orcamentista_dicionario (tenant_id, tipo, expressao, referencia) values (null,'VIDRO','x geral','VFIN06')$q$);
select pg_temp.tenta('A admin NAO insere na empresa B', 'aaaaaaaa-0000-0000-0000-000000000001', true, $q$insert into public.orcamentista_dicionario (tenant_id, tipo, expressao, referencia) values ('22222222-2222-2222-2222-222222222222','VIDRO','x b','VFIN06')$q$);
select pg_temp.tenta('A usuario (nao admin) NAO insere', 'aaaaaaaa-0000-0000-0000-000000000002', true, $q$insert into public.orcamentista_dicionario (tenant_id, tipo, expressao, referencia) values ('11111111-1111-1111-1111-111111111111','VIDRO','y','VFIN06')$q$);
select pg_temp.tenta('super admin insere o geral', 'cccccccc-0000-0000-0000-000000000001', false, $q$insert into public.orcamentista_dicionario (tenant_id, tipo, expressao, referencia) values (null,'VIDRO','Mini boreal 4','VBO04')$q$);
select pg_temp.tenta('super admin NAO insere na empresa', 'cccccccc-0000-0000-0000-000000000001', true, $q$insert into public.orcamentista_dicionario (tenant_id, tipo, expressao, referencia) values ('11111111-1111-1111-1111-111111111111','VIDRO','z','VFIN06')$q$);
select pg_temp.tenta('B admin NAO ve a linha da A (0 linhas)', 'bbbbbbbb-0000-0000-0000-000000000001', false, $q$do $x$ begin if (select count(*) from public.orcamentista_dicionario where tenant_id = '11111111-1111-1111-1111-111111111111') <> 0 then raise exception 'B viu a A'; end if; end $x$$q$);
select pg_temp.tenta('B admin ve o geral', 'bbbbbbbb-0000-0000-0000-000000000001', false, $q$do $x$ begin if (select count(*) from public.orcamentista_dicionario where tenant_id is null) <> 1 then raise exception 'B nao viu o geral'; end if; end $x$$q$);
select pg_temp.tenta('A ve a propria e o geral (2)', 'aaaaaaaa-0000-0000-0000-000000000001', false, $q$do $x$ begin if (select count(*) from public.orcamentista_dicionario) <> 2 then raise exception 'A deveria ver 2'; end if; end $x$$q$);
select pg_temp.tenta('A NAO troca o tenant da linha (gatilho)', 'aaaaaaaa-0000-0000-0000-000000000001', true, $q$update public.orcamentista_dicionario set tenant_id = '22222222-2222-2222-2222-222222222222' where expressao = 'Incolor 6'$q$);
select pg_temp.tenta('A NAO edita o geral (0 linhas atingidas = erro de teste)', 'aaaaaaaa-0000-0000-0000-000000000001', false, $q$do $x$ declare n int; begin update public.orcamentista_dicionario set referencia = 'HACK' where tenant_id is null; get diagnostics n = row_count; if n <> 0 then raise exception 'A editou o geral'; end if; end $x$$q$);
select pg_temp.tenta('A NAO apaga (sem privilegio)', 'aaaaaaaa-0000-0000-0000-000000000001', true, $q$delete from public.orcamentista_dicionario where expressao = 'Incolor 6'$q$);
select pg_temp.tenta('duplicata ativa recusada (acento/caixa/espaco)', 'aaaaaaaa-0000-0000-0000-000000000001', true, $q$insert into public.orcamentista_dicionario (tenant_id, tipo, expressao, referencia) values ('11111111-1111-1111-1111-111111111111','VIDRO','  INCOLOR   6 ','VFIN06')$q$);
select pg_temp.tenta('A desativa', 'aaaaaaaa-0000-0000-0000-000000000001', false, $q$update public.orcamentista_dicionario set ativo = false where expressao = 'Incolor 6'$q$);
select pg_temp.tenta('depois de desativar, a mesma expressao pode voltar', 'aaaaaaaa-0000-0000-0000-000000000001', false, $q$insert into public.orcamentista_dicionario (tenant_id, tipo, expressao, referencia) values ('11111111-1111-1111-1111-111111111111','VIDRO','Incolor 6','VFIN06')$q$);
select pg_temp.tenta('mesma expressao em OUTRO tipo e permitida', 'aaaaaaaa-0000-0000-0000-000000000001', false, $q$insert into public.orcamentista_dicionario (tenant_id, tipo, expressao, referencia) values ('11111111-1111-1111-1111-111111111111','COR','Incolor 6','INCOLOR')$q$);
select pg_temp.tenta('tipo invalido recusado', 'aaaaaaaa-0000-0000-0000-000000000001', true, $q$insert into public.orcamentista_dicionario (tenant_id, tipo, expressao, referencia) values ('11111111-1111-1111-1111-111111111111','OUTRO','q','r')$q$);
select pg_temp.tenta('anon nao le', 'aaaaaaaa-0000-0000-0000-000000000001', false, $q$select 1$q$);
select caso || ' => ' || case when ok then 'OK' else 'FALHOU (' || detalhe || ')' end from r order by 1;
select 'falhas=' || count(*) filter (where not ok) from r;
