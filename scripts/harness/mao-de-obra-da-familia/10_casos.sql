-- CASOS do harness da 20261208000500. Cada caso roda na sua transação, desfeita no fim. Empresa A = aaaa...01, B = bbbb...02.
-- Família da A = ...f1; da B = ...f2. Vertentes criadas no 05_vertentes: Alumínio (A, ativa), Arquivada (A), Principal (A), Vidro (B).
-- CASO 1: vincula a vertente ativa da própria empresa, grava autor e loga antes/depois
do $$ declare r jsonb; n int; begin
  r := public.superadmin_definir_mao_de_obra_da_materia_prima('aaaaaaaa-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-0000000000aa', 'aaaaaaaa-0000-0000-0000-0000000000f1', 'aaaaaaaa-0000-0000-0000-0000000000a1');
  if r->>'resultado' <> 'trocado' then raise exception 'FALHOU resultado %', r; end if;
  if (select mao_de_obra_id from public.orcamentista_materia_prima where id = 'aaaaaaaa-0000-0000-0000-0000000000f1') <> 'aaaaaaaa-0000-0000-0000-0000000000a1' then raise exception 'FALHOU não gravou'; end if;
  if (select atualizado_por from public.orcamentista_materia_prima where id = 'aaaaaaaa-0000-0000-0000-0000000000f1') <> 'cccccccc-0000-0000-0000-0000000000aa' then raise exception 'FALHOU autor'; end if;
  select count(*) into n from public.superadmin_alteracao_log where chave = 'aaaaaaaa-0000-0000-0000-0000000000f1'
    and antes = '{"mao_de_obra_id": null}'::jsonb and depois->>'mao_de_obra_id' = 'aaaaaaaa-0000-0000-0000-0000000000a1';
  if n <> 1 then raise exception 'FALHOU log %', n; end if;
end $$;
-- CASO 2: o mesmo vínculo de novo não grava nem loga
do $$ declare r jsonb; n int; begin
  perform public.superadmin_definir_mao_de_obra_da_materia_prima('aaaaaaaa-0000-0000-0000-000000000001', null, 'aaaaaaaa-0000-0000-0000-0000000000f1', 'aaaaaaaa-0000-0000-0000-0000000000a1');
  r := public.superadmin_definir_mao_de_obra_da_materia_prima('aaaaaaaa-0000-0000-0000-000000000001', null, 'aaaaaaaa-0000-0000-0000-0000000000f1', 'aaaaaaaa-0000-0000-0000-0000000000a1');
  select count(*) into n from public.superadmin_alteracao_log;
  if r->>'resultado' <> 'igual' or n <> 1 then raise exception 'FALHOU igual % log %', r, n; end if;
end $$;
-- CASO 3: nulo volta à principal e loga
do $$ declare r jsonb; begin
  perform public.superadmin_definir_mao_de_obra_da_materia_prima('aaaaaaaa-0000-0000-0000-000000000001', null, 'aaaaaaaa-0000-0000-0000-0000000000f1', 'aaaaaaaa-0000-0000-0000-0000000000a1');
  r := public.superadmin_definir_mao_de_obra_da_materia_prima('aaaaaaaa-0000-0000-0000-000000000001', null, 'aaaaaaaa-0000-0000-0000-0000000000f1', null);
  if r->>'resultado' <> 'trocado' or (select mao_de_obra_id from public.orcamentista_materia_prima where id = 'aaaaaaaa-0000-0000-0000-0000000000f1') is not null then raise exception 'FALHOU nulo %', r; end if;
  if (select count(*) from public.superadmin_alteracao_log) <> 2 then raise exception 'FALHOU log do nulo'; end if;
end $$;
-- CASO 4: vertente de OUTRA empresa é recusada com a frase da inexistente, e nada muda
do $$ begin
  begin
    perform public.superadmin_definir_mao_de_obra_da_materia_prima('aaaaaaaa-0000-0000-0000-000000000001', null, 'aaaaaaaa-0000-0000-0000-0000000000f1', 'bbbbbbbb-0000-0000-0000-0000000000b1');
    raise exception 'FALHOU aceitou vertente de outra empresa';
  exception when sqlstate 'P0002' then
    if sqlerrm not like '%a mao de obra nao e desta empresa%' then raise exception 'FALHOU frase %', sqlerrm; end if;
  end;
  if (select mao_de_obra_id from public.orcamentista_materia_prima where id = 'aaaaaaaa-0000-0000-0000-0000000000f1') is not null then raise exception 'FALHOU gravou'; end if;
end $$;
-- CASO 5: matéria-prima de OUTRA empresa é recusada
do $$ begin
  perform public.superadmin_definir_mao_de_obra_da_materia_prima('aaaaaaaa-0000-0000-0000-000000000001', null, 'bbbbbbbb-0000-0000-0000-0000000000f2', 'aaaaaaaa-0000-0000-0000-0000000000a1');
  raise exception 'FALHOU aceitou família de outra empresa';
exception when sqlstate 'P0002' then
  if sqlerrm not like '%a materia-prima nao e desta empresa%' then raise exception 'FALHOU frase %', sqlerrm; end if;
end $$;
-- CASO 6: vertente arquivada é recusada
do $$ begin
  perform public.superadmin_definir_mao_de_obra_da_materia_prima('aaaaaaaa-0000-0000-0000-000000000001', null, 'aaaaaaaa-0000-0000-0000-0000000000f1', 'aaaaaaaa-0000-0000-0000-0000000000a2');
  raise exception 'FALHOU aceitou arquivada';
exception when sqlstate '22023' then
  if sqlerrm not like '%esta arquivada%' then raise exception 'FALHOU frase %', sqlerrm; end if;
end $$;
-- CASO 7: a linha da principal é recusada (a principal se grava como nulo)
do $$ begin
  perform public.superadmin_definir_mao_de_obra_da_materia_prima('aaaaaaaa-0000-0000-0000-000000000001', null, 'aaaaaaaa-0000-0000-0000-0000000000f1', 'aaaaaaaa-0000-0000-0000-0000000000a0');
  raise exception 'FALHOU aceitou a linha da principal';
exception when sqlstate '22023' then
  if sqlerrm not like '%principal se grava como nulo%' then raise exception 'FALHOU frase %', sqlerrm; end if;
end $$;
-- CASO 8: empresa ou matéria-prima nula é recusada
do $$ begin
  perform public.superadmin_definir_mao_de_obra_da_materia_prima(null, null, 'aaaaaaaa-0000-0000-0000-0000000000f1', null);
  raise exception 'FALHOU aceitou empresa nula';
exception when sqlstate '22023' then null;
end $$;
-- CASO 9: só o service_role executa
do $$ begin
  if has_function_privilege('anon', 'public.superadmin_definir_mao_de_obra_da_materia_prima(uuid,uuid,uuid,uuid)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.superadmin_definir_mao_de_obra_da_materia_prima(uuid,uuid,uuid,uuid)', 'EXECUTE')
     or not has_function_privilege('service_role', 'public.superadmin_definir_mao_de_obra_da_materia_prima(uuid,uuid,uuid,uuid)', 'EXECUTE') then
    raise exception 'FALHOU privilégio';
  end if;
end $$;
