-- OS CASOS da 20261216000200 (o organograma do fornecedor). A migracao ja foi aplicada (run.sh); o estado e o do VEZA e da Wolf (09_estado.sql).
\set ON_ERROR_STOP off
create or replace function pg_temp.t(ok boolean, caso text) returns void language plpgsql as $$ begin if ok then raise notice 'ok: %', caso; else raise warning 'FALHOU: %', caso; end if; end $$;
create or replace function pg_temp.linhas(f uuid) returns text language sql as $$
  select string_agg(linha || '=' || n, ', ' order by linha) from (select linha, count(*) n from public.orcamentista_fornecedor_tipologia where fornecedor_id = f group by 1) s $$;
create or replace function pg_temp.onde(f uuid, t text) returns text language sql as $$
  select linha || ' / ' || serie from public.orcamentista_fornecedor_tipologia where fornecedor_id = f and tipologia = t $$;

-- CASO 1 — o VEZA: 263 em seis linhas e os independentes, na conta do organograma confirmado (64 + 40 + 29 + 9 + 99 + 22)
select pg_temp.t(pg_temp.linhas('f78703a6-cb62-4bfe-b85f-401b3255ef20') = 'INDEPENDENTES=22, LINHA 25 (BELÍSSIMA)=64, LINHA 30=40, LINHA 32 (ROMANA)=29, LINHA 42=9, LINHA 45 (EURODOOR)=99',
  'caso 1 — o VEZA por linha: ' || pg_temp.linhas('f78703a6-cb62-4bfe-b85f-401b3255ef20'));

-- CASO 2 — os codigos que a regra separa pelo codigo cru: a Maxim-ar e o Fixo na linha de cada um, a serie pela altura da folha, as tres L30 de duas folhas e os pendentes em A DEFINIR
select pg_temp.t(
  pg_temp.onde('f78703a6-cb62-4bfe-b85f-401b3255ef20', 'BELMAX-204') = 'LINHA 25 (BELÍSSIMA) / MAXIM-AR'
  and pg_temp.onde('f78703a6-cb62-4bfe-b85f-401b3255ef20', 'MAXL-30-200') = 'LINHA 30 / MAXIM-AR'
  and pg_temp.onde('f78703a6-cb62-4bfe-b85f-401b3255ef20', 'ROMAX-200') = 'LINHA 32 (ROMANA) / MAXIM-AR'
  and pg_temp.onde('f78703a6-cb62-4bfe-b85f-401b3255ef20', 'FIXO L-25 (25-001)') = 'LINHA 25 (BELÍSSIMA) / FIXO'
  and pg_temp.onde('f78703a6-cb62-4bfe-b85f-401b3255ef20', 'FIXO L-30 (30-082) A') = 'LINHA 30 / 100'
  and pg_temp.onde('f78703a6-cb62-4bfe-b85f-401b3255ef20', 'FIXO L-30(30-026/VZ)') = 'LINHA 30 / 60'
  and pg_temp.onde('f78703a6-cb62-4bfe-b85f-401b3255ef20', 'FIXO L-42 (42-032) A') = 'LINHA 42 / 100'
  and pg_temp.onde('f78703a6-cb62-4bfe-b85f-401b3255ef20', 'FIXO ROMANA (LG-083)') = 'LINHA 32 (ROMANA) / FIXO'
  and pg_temp.onde('f78703a6-cb62-4bfe-b85f-401b3255ef20', 'L25-PORTINHOLA 01 F') = 'LINHA 25 (BELÍSSIMA) / 58'
  and pg_temp.onde('f78703a6-cb62-4bfe-b85f-401b3255ef20', 'L30-PORTINHOLA  PV') = 'LINHA 30 / 60'
  and pg_temp.onde('f78703a6-cb62-4bfe-b85f-401b3255ef20', 'L30-PG205CV') = 'LINHA 30 / 100'
  and pg_temp.onde('f78703a6-cb62-4bfe-b85f-401b3255ef20', 'L42-PG101ST') = 'LINHA 42 / 100'
  and pg_temp.onde('f78703a6-cb62-4bfe-b85f-401b3255ef20', 'RO125-001') = 'LINHA 32 (ROMANA) / 125'
  and pg_temp.onde('f78703a6-cb62-4bfe-b85f-401b3255ef20', 'ED-050') = 'LINHA 45 (EURODOOR) / ÚNICA'
  and pg_temp.onde('f78703a6-cb62-4bfe-b85f-401b3255ef20', 'PC JUMBO/VEZA G1F') = 'INDEPENDENTES / PORTÃO JUMBO'
  and pg_temp.onde('f78703a6-cb62-4bfe-b85f-401b3255ef20', 'ACOPLE. PVNRIP04  AM') = 'INDEPENDENTES / ACOPLE'
  and pg_temp.onde('f78703a6-cb62-4bfe-b85f-401b3255ef20', 'RIPADO 2 /VEZA') = 'INDEPENDENTES / REVESTIMENTO'
  and (select array_agg(tipologia order by tipologia) from public.orcamentista_fornecedor_tipologia where fornecedor_id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20' and serie = 'A DEFINIR')
      = array['FIXO MINIMALISTA', 'L-30-PCLB2F', 'L-30-PCVZ', 'L30-PG106CV', 'MINIMALISTA-JC200', 'MINIMALISTAPIVO HV', 'MINIMALISTAPIVO HV08'],
  'caso 2 — os codigos crus: Maxim-ar e Fixo na linha de cada um, a serie pela folha, e as 7 que ainda nao se sabe em A DEFINIR');

-- CASO 3 — a Wolf, pelo texto da linha do arquivo (nao decidida pelo dono do produto): EUROPA 42 e 60, DESIGN ÚNICA
select pg_temp.t(pg_temp.linhas('44c5c0fe-a0d3-4aab-802d-20a6eff3f654') = 'DESIGN=1, EUROPA=169'
  and (select count(*) from public.orcamentista_fornecedor_tipologia where fornecedor_id = '44c5c0fe-a0d3-4aab-802d-20a6eff3f654' and linha = 'EUROPA' and serie = '42') = 111
  and (select count(*) from public.orcamentista_fornecedor_tipologia where fornecedor_id = '44c5c0fe-a0d3-4aab-802d-20a6eff3f654' and linha = 'EUROPA' and serie = '60') = 58
  and pg_temp.onde('44c5c0fe-a0d3-4aab-802d-20a6eff3f654', 'DS-001') = 'DESIGN / ÚNICA',
  'caso 3 — a Wolf: ' || pg_temp.linhas('44c5c0fe-a0d3-4aab-802d-20a6eff3f654'));

-- CASO 4 — o rotulo: DESCRICAO — CODIGO, unico por fornecedor, tambem onde a descricao se repete (os 5 fixos "01 MODULO" e as 2 janelas da Wolf)
select pg_temp.t(
  (select count(*) from public.orcamentista_fornecedor_tipologia) = 433
  and (select count(distinct (fornecedor_id, rotulo)) from public.orcamentista_fornecedor_tipologia) = 433
  and (select count(*) from public.orcamentista_fornecedor_tipologia o join public.orcamentista_motor_tipologia_detalhe d on d.tipologia = o.tipologia
        where d.motor_id in ('f0c69f9a-a650-49d7-a430-0401bb72779f', '259035a9-2448-4b2a-81fa-5626e5fa985b') and o.rotulo = d.descricao || ' — ' || o.tipologia) = 433
  and (select rotulo from public.orcamentista_fornecedor_tipologia where tipologia = 'FIXO ROMANA (LG-083)') = 'FIXO 01 MÓDULO NA HORIZONTAL — FIXO ROMANA (LG-083)'
  and (select count(*) from public.orcamentista_fornecedor_tipologia where rotulo like 'JANELA 2 FOLHAS — %') = 2,
  'caso 4 — o rotulo "DESCRICAO — CODIGO" e unico nas 433, tambem onde a descricao se repete');

-- CASO 5 — a seguranca: RLS ligada, quatro politicas de super admin, a ACL igual a do fornecedor, e anon e authenticated sem privilegio
select pg_temp.t(
  (select relrowsecurity from pg_class where oid = 'public.orcamentista_fornecedor_tipologia'::regclass)
  and (select count(*) from pg_policies where tablename = 'orcamentista_fornecedor_tipologia' and coalesce(qual, with_check) = 'is_super_admin()' and (qual is null or qual = 'is_super_admin()')) = 4
  and (select relacl::text from pg_class where oid = 'public.orcamentista_fornecedor_tipologia'::regclass) = (select relacl::text from pg_class where oid = 'public.orcamentista_fornecedor'::regclass)
  and not has_table_privilege('anon', 'public.orcamentista_fornecedor_tipologia', 'select')
  and not has_table_privilege('authenticated', 'public.orcamentista_fornecedor_tipologia', 'select')
  and has_table_privilege('service_role', 'public.orcamentista_fornecedor_tipologia', 'select, insert, update, delete'),
  'caso 5 — RLS, 4 politicas de super admin, ACL igual a do fornecedor; anon e authenticated sem acesso');

-- CASO 6 — o arrasto: os outros cinco tipos tem os mesmos passos de antes; o do fornecedor e o de antes com UM passo a mais, antes do fornecedor
select pg_temp.t(
  (select bool_and(public.orcamentista_arrasto_passos(a.tp) = a.p) from public.h_passos_antes a where a.tp <> 'fornecedor')
  and (select jsonb_agg(x) from jsonb_array_elements(public.orcamentista_arrasto_passos('fornecedor')) x where x ->> 't' <> 'orcamentista_fornecedor_tipologia') = (select p from public.h_passos_antes where tp = 'fornecedor')
  and jsonb_array_length(public.orcamentista_arrasto_passos('fornecedor')) = 38
  and (select x ->> 't' from jsonb_array_elements(public.orcamentista_arrasto_passos('fornecedor')) with ordinality e(x, i) where e.i = 37) = 'orcamentista_fornecedor_tipologia'
  and (select x ->> 't' from jsonb_array_elements(public.orcamentista_arrasto_passos('fornecedor')) with ordinality e(x, i) where e.i = 38) = 'orcamentista_fornecedor',
  'caso 6 — categoria, etapa, familia, motor e tabela iguais ao de antes; fornecedor com um passo a mais, antes do fornecedor');

-- CASO 7 — a medicao da remocao do VEZA mostra o organograma, com a quantidade e os rotulos; a da Wolf mostra os da Wolf
select pg_temp.t(
  (select (x ->> 'quantidade')::int from jsonb_array_elements(public.superadmin_arrasto_do_catalogo('fornecedor', 'f78703a6-cb62-4bfe-b85f-401b3255ef20') -> 'passos') x where x ->> 'tabela' = 'orcamentista_fornecedor_tipologia') = 263
  and (select (x ->> 'quantidade')::int from jsonb_array_elements(public.superadmin_arrasto_do_catalogo('fornecedor', '44c5c0fe-a0d3-4aab-802d-20a6eff3f654') -> 'passos') x where x ->> 'tabela' = 'orcamentista_fornecedor_tipologia') = 170
  and (select x -> 'nomes' ->> 0 from jsonb_array_elements(public.superadmin_arrasto_do_catalogo('fornecedor', 'f78703a6-cb62-4bfe-b85f-401b3255ef20') -> 'passos') x where x ->> 'tabela' = 'orcamentista_fornecedor_tipologia') like '%— %',
  'caso 7 — a medicao do arrasto do fornecedor mostra o organograma: 263 do VEZA e 170 da Wolf, com os rotulos');

-- CASO 8 — o organograma e do FORNECEDOR: a importacao do arquivo do motor (apaga e regrava as tipologias do motor) nao o toca, e a serie lida do texto se recalcula
begin;
delete from public.orcamentista_motor_tipologia where motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f';
insert into public.orcamentista_motor_tipologia (motor_id, tipologia, linha, n_regras, n_condicionais, variaveis) values ('f0c69f9a-a650-49d7-a430-0401bb72779f', 'BL40-001', 'VEZA | BELÍSSIMA 40', 1, 0, array[]::text[]);
select pg_temp.t(
  (select count(*) from public.orcamentista_fornecedor_tipologia where fornecedor_id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20') = 263
  and (select pasta_linha || '/' || serie from public.orcamentista_motor_tipologia where tipologia = 'BL40-001' and motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f') = 'BELÍSSIMA/40'
  and pg_temp.onde('f78703a6-cb62-4bfe-b85f-401b3255ef20', 'BL40-001') = 'LINHA 25 (BELÍSSIMA) / 40',
  'caso 8 — apagar e regravar as tipologias do motor nao toca o organograma (263 ficam); a serie do texto se recalcula, e o organograma e outro dado');
rollback;

-- CASO 9 — as travas da tabela: o mesmo codigo duas vezes, o mesmo rotulo, serie nula ou vazia, e o fornecedor com organograma nao se apaga direto
do $$ declare v text := ''; r text; begin
  begin insert into public.orcamentista_fornecedor_tipologia (fornecedor_id, linha, serie, tipologia, rotulo) values ('f78703a6-cb62-4bfe-b85f-401b3255ef20', 'X', 'Y', 'BL40-001', 'novo rotulo'); v := v || 'a'; exception when unique_violation then v := v || 'U'; end;
  begin insert into public.orcamentista_fornecedor_tipologia (fornecedor_id, linha, serie, tipologia, rotulo) values ('f78703a6-cb62-4bfe-b85f-401b3255ef20', 'X', 'Y', 'NOVO-1', 'DESCRICAO BL40-001 — BL40-001'); v := v || 'a'; exception when unique_violation then v := v || 'U'; end;
  begin insert into public.orcamentista_fornecedor_tipologia (fornecedor_id, linha, serie, tipologia, rotulo) values ('f78703a6-cb62-4bfe-b85f-401b3255ef20', 'X', null, 'NOVO-2', 'r2'); v := v || 'a'; exception when not_null_violation then v := v || 'N'; end;
  begin insert into public.orcamentista_fornecedor_tipologia (fornecedor_id, linha, serie, tipologia, rotulo) values ('f78703a6-cb62-4bfe-b85f-401b3255ef20', 'X', '', 'NOVO-3', 'r3'); v := v || 'a'; exception when check_violation then v := v || 'C'; end;
  begin insert into public.orcamentista_fornecedor_tipologia (fornecedor_id, linha, serie, tipologia, rotulo) values ('f78703a6-cb62-4bfe-b85f-401b3255ef20', ' X', 'Y', 'NOVO-4', 'r4'); v := v || 'a'; exception when check_violation then v := v || 'C'; end;
  begin insert into public.orcamentista_fornecedor_tipologia (fornecedor_id, linha, serie, tipologia, rotulo) values ('f78703a6-cb62-4bfe-b85f-401b3255ef20', 'X', 'Y', 'NOVO-5', ' r5'); v := v || 'a'; exception when check_violation then v := v || 'C'; end;
  begin delete from public.orcamentista_fornecedor where id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20'; v := v || 'a'; exception when foreign_key_violation then v := v || 'F'; end;
  perform pg_temp.t(v = 'UUNCCCF', 'caso 9 — as travas: codigo repetido, rotulo repetido, serie nula, serie vazia, linha e rotulo com espaco, e o DELETE direto do fornecedor (' || v || ')');
end $$;

-- CASO 10 — remover o VEZA pelo arrasto: o organograma dele sai (logado linha a linha, com o rotulo), o da Wolf fica, e o fecho nao acusa cascata sem log
begin;
do $$ declare r jsonb; n_log int; begin
  r := public.superadmin_arrasto_do_catalogo('fornecedor', 'f78703a6-cb62-4bfe-b85f-401b3255ef20');
  perform public.superadmin_remover_do_catalogo('e0000000-0000-0000-0000-000000000001', 'fornecedor', 'f78703a6-cb62-4bfe-b85f-401b3255ef20', r ->> 'assinatura');
  select count(*) into n_log from public.superadmin_alteracao_log where tabela = 'orcamentista_fornecedor_tipologia';
  perform pg_temp.t((select count(*) from public.orcamentista_fornecedor_tipologia where fornecedor_id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20') = 0
    and (select count(*) from public.orcamentista_fornecedor_tipologia where fornecedor_id = '44c5c0fe-a0d3-4aab-802d-20a6eff3f654') = 170
    and n_log = 263
    and not exists (select 1 from public.orcamentista_fornecedor where id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20'),
    'caso 10 — remover o VEZA: as 263 do organograma saem logadas (' || n_log || ' linhas de log), as 170 da Wolf ficam, o fornecedor sai');
end $$;
rollback;
