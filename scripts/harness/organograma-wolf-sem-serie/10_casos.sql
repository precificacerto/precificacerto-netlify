-- OS CASOS da 20261216000300 (a Wolf sem serie). A migracao ja foi aplicada (run.sh).
\set ON_ERROR_STOP off
create or replace function pg_temp.t(ok boolean, caso text) returns void language plpgsql as $$ begin if ok then raise notice 'ok: %', caso; else raise warning 'FALHOU: %', caso; end if; end $$;

-- CASO 1 — a Wolf: fornecedor, linha e tipologia; LINHA 42 (EUROPA) 111, LINHA 60 (EUROPA) 58, LINHA DESIGN 1, toda sem serie; os rotulos ficam
select pg_temp.t(
  (select string_agg(linha || '=' || n, ', ' order by linha) from (select linha, count(*) n from public.orcamentista_fornecedor_tipologia where fornecedor_id = '44c5c0fe-a0d3-4aab-802d-20a6eff3f654' group by 1) s)
    = 'LINHA 42 (EUROPA)=111, LINHA 60 (EUROPA)=58, LINHA DESIGN=1'
  and (select count(*) from public.orcamentista_fornecedor_tipologia where fornecedor_id = '44c5c0fe-a0d3-4aab-802d-20a6eff3f654' and serie is null) = 170
  and (select linha from public.orcamentista_fornecedor_tipologia where tipologia = 'DS-001') = 'LINHA DESIGN'
  and (select linha from public.orcamentista_fornecedor_tipologia where tipologia = 'DE-001') = 'LINHA 60 (EUROPA)'
  and (select count(*) from public.orcamentista_fornecedor_tipologia where rotulo like 'JANELA 2 FOLHAS — %') = 2,
  'caso 1 — a Wolf: LINHA 42 (EUROPA) 111, LINHA 60 (EUROPA) 58, LINHA DESIGN 1, sem serie, com os rotulos');

-- CASO 2 — o VEZA nao muda: as 263 com fornecedor, linha, serie e tipologia, nenhuma sem serie
select pg_temp.t(
  (select count(*) from public.orcamentista_fornecedor_tipologia where fornecedor_id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20' and serie is not null) = 263
  and (select linha || ' / ' || serie from public.orcamentista_fornecedor_tipologia where tipologia = 'BELMAX-204') = 'LINHA 25 (BELÍSSIMA) / MAXIM-AR'
  and (select string_agg(linha || '=' || n, ', ' order by linha) from (select linha, count(*) n from public.orcamentista_fornecedor_tipologia where fornecedor_id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20' group by 1) s)
    = 'INDEPENDENTES=22, LINHA 25 (BELÍSSIMA)=64, LINHA 30=40, LINHA 32 (ROMANA)=29, LINHA 42=9, LINHA 45 (EURODOOR)=99',
  'caso 2 — o VEZA igual: 263 com serie, nas mesmas linhas');

-- CASO 3 — a serie aceita nula, mas vazia ou com espaco continua recusada pela CHECK
do $$ declare v text := ''; begin
  begin insert into public.orcamentista_fornecedor_tipologia (fornecedor_id, linha, serie, tipologia, rotulo) values ('44c5c0fe-a0d3-4aab-802d-20a6eff3f654', 'LINHA 42 (EUROPA)', null, 'NOVA-1', 'nova 1'); v := v || 'N'; exception when others then v := v || 'x'; end;
  begin insert into public.orcamentista_fornecedor_tipologia (fornecedor_id, linha, serie, tipologia, rotulo) values ('44c5c0fe-a0d3-4aab-802d-20a6eff3f654', 'LINHA 42 (EUROPA)', '', 'NOVA-2', 'nova 2'); v := v || 'a'; exception when check_violation then v := v || 'C'; end;
  begin insert into public.orcamentista_fornecedor_tipologia (fornecedor_id, linha, serie, tipologia, rotulo) values ('44c5c0fe-a0d3-4aab-802d-20a6eff3f654', 'LINHA 42 (EUROPA)', ' 42', 'NOVA-3', 'nova 3'); v := v || 'a'; exception when check_violation then v := v || 'C'; end;
  perform pg_temp.t(v = 'NCC', 'caso 3 — serie nula aceita; vazia e com espaco recusadas (' || v || ')');
  delete from public.orcamentista_fornecedor_tipologia where tipologia = 'NOVA-1';
end $$;

-- CASO 4 — o arrasto do fornecedor Wolf continua levando o organograma dele (170), com os rotulos
select pg_temp.t(
  (select (x ->> 'quantidade')::int from jsonb_array_elements(public.superadmin_arrasto_do_catalogo('fornecedor', '44c5c0fe-a0d3-4aab-802d-20a6eff3f654') -> 'passos') x where x ->> 'tabela' = 'orcamentista_fornecedor_tipologia') = 170,
  'caso 4 — a medicao do arrasto da Wolf mostra as 170 do organograma');
