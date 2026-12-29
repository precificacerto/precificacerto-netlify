-- Os casos do harness da 20261228000001, sobre a base com a migracao aplicada DUAS vezes. Cada caso: NOTICE 'ok: ...' ou EXCEPTION 'FALHOU ...'.
-- As funcoes rodam como o service_role (quem as chama em producao e a rota, pelo supabaseAdmin).

-- as notas de teste (ficticias): A1 e A2 do fornecedor 11.111.111/0001-91 para a De Paula; B1 de outra empresa
CREATE TABLE public.h_notas (nome text PRIMARY KEY, j jsonb NOT NULL);
GRANT SELECT ON public.h_notas TO service_role;
INSERT INTO public.h_notas VALUES
 ('A1', '{"origem":"XML","chave":"35261211111111000191550010000001231000001230","numero":"123","serie":"1","emitida_em":"2026-12-01","data_entrada":"2026-12-01",
   "assinatura":"NAO_VERIFICADA","xml_sha256":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","regime":"LUCRO_REAL","segmento":"INDUSTRIALIZACAO","valor_total":1000,
   "fornecedor":{"cnpj":"11111111000191","razao_social":"Perfis Ficticios Ltda","uf":"SP"},
   "itens":[{"nota_item":1,"codigo_fornecedor":"P-10","unidade_comercial":"BR","fator_conversao":1,"quantidade_comercial":10,"quantidade":10,
             "custo_unitario":100,"valor_bruto":1240,"credito_icms":144,"credito_pis":16.5,"credito_cofins":76,"credito_ipi":3.5,"nao_recuperavel":0,"valor_liquido":1000,
             "ligacao":{"novo":{"descricao":"PERFIL FICTICIO 10","ncm":"39162000","unidade_estoque":"BR","codigo_ligado":"P-10"}}}]}'),
 ('A2', '{"origem":"XML","chave":"35261211111111000191550010000001241000001240","numero":"124","serie":"1","emitida_em":"2026-12-05","data_entrada":"2026-12-05",
   "assinatura":"NAO_VERIFICADA","xml_sha256":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","regime":"LUCRO_REAL","segmento":"INDUSTRIALIZACAO","valor_total":1100,
   "fornecedor":{"cnpj":"11111111000191","razao_social":"Perfis Ficticios Ltda","uf":"SP"},
   "itens":[{"nota_item":1,"codigo_fornecedor":"P-10","unidade_comercial":"BR","fator_conversao":1,"quantidade_comercial":10,"quantidade":10,
             "custo_unitario":110,"valor_bruto":1100,"credito_icms":0,"credito_pis":0,"credito_cofins":0,"credito_ipi":0,"nao_recuperavel":0,"valor_liquido":1100,
             "ligacao":{"item_id":null}}]}');

SET ROLE service_role;

-- CASO 1: a primeira nota cria o fornecedor, o item, a ligacao, o lote e a entrada
DO $c$ DECLARE r jsonb; BEGIN
  r := public.estoque_registrar_nota('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', (SELECT j FROM public.h_notas WHERE nome = 'A1'));
  IF (r ->> 'lotes')::int = 1 AND (SELECT count(*) FROM public.estoque_fornecedor) = 1 AND (SELECT count(*) FROM public.estoque_item) = 1
     AND (SELECT count(*) FROM public.estoque_item_fornecedor) = 1 AND (SELECT count(*) FROM public.estoque_movimento WHERE tipo = 'ENTRADA' AND origem = 'XML') = 1
     AND (SELECT custo_unitario FROM public.estoque_lote) = 100
  THEN RAISE NOTICE 'ok: caso 1 — a nota cria fornecedor, item, ligacao, lote (R$ 100/BR) e a entrada';
  ELSE RAISE EXCEPTION 'FALHOU caso 1: %', r; END IF;
END $c$;

-- CASO 2: a mesma chave de novo e recusada (23505) e nada muda
DO $c$ BEGIN
  BEGIN
    PERFORM public.estoque_registrar_nota('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', (SELECT j FROM public.h_notas WHERE nome = 'A1'));
    RAISE EXCEPTION 'FALHOU caso 2: a chave repetida entrou';
  EXCEPTION WHEN unique_violation THEN
    IF SQLERRM LIKE 'nota ja importada: chave 3526%' AND (SELECT count(*) FROM public.estoque_lote) = 1
    THEN RAISE NOTICE 'ok: caso 2 — a chave ja importada e recusada (23505) e nada muda';
    ELSE RAISE EXCEPTION 'FALHOU caso 2: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 3: a segunda nota do mesmo fornecedor e codigo entra pela ligacao gravada (sem item novo, sem ligacao nova)
DO $c$ DECLARE v_item uuid; v_nota jsonb; BEGIN
  SELECT id INTO v_item FROM public.estoque_item;
  v_nota := jsonb_set((SELECT j FROM public.h_notas WHERE nome = 'A2'), '{itens,0,ligacao}', jsonb_build_object('item_id', v_item));
  PERFORM public.estoque_registrar_nota('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', v_nota);
  IF (SELECT count(*) FROM public.estoque_item) = 1 AND (SELECT count(*) FROM public.estoque_item_fornecedor) = 1 AND (SELECT count(*) FROM public.estoque_lote) = 2
  THEN RAISE NOTICE 'ok: caso 3 — a segunda nota entra pela ligacao gravada (1 item, 1 ligacao, 2 lotes)';
  ELSE RAISE EXCEPTION 'FALHOU caso 3'; END IF;
END $c$;

-- CASO 4: a ligacao enviada que difere da gravada (outro fator) e recusada, e a nota inteira se desfaz
DO $c$ DECLARE v_item uuid; v_nota jsonb; BEGIN
  SELECT id INTO v_item FROM public.estoque_item;
  v_nota := jsonb_set(jsonb_set(jsonb_set(jsonb_set((SELECT j FROM public.h_notas WHERE nome = 'A2'), '{itens,0,ligacao}', jsonb_build_object('item_id', v_item)),
            '{itens,0,fator_conversao}', '6'), '{numero}', '"125"'), '{chave}', '"35261211111111000191550010000001251000001250"');
  BEGIN
    PERFORM public.estoque_registrar_nota('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', v_nota);
    RAISE EXCEPTION 'FALHOU caso 4: a ligacao divergente entrou';
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM LIKE '%a ligacao enviada difere da gravada%' AND (SELECT count(*) FROM public.estoque_nota) = 2
    THEN RAISE NOTICE 'ok: caso 4 — a ligacao divergente (fator 6 contra 1) e recusada e a nota nao fica';
    ELSE RAISE EXCEPTION 'FALHOU caso 4: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 5: o lote cujas contas nao fecham e recusado pela CHECK (o liquido e o unitario)
DO $c$ DECLARE v_recusas int := 0; v_nota jsonb; v_par text[]; BEGIN
  -- cada par estraga UMA conta: o liquido que nao e bruto - creditos (com o unitario coerente com ele), e o unitario que nao fecha com o liquido
  FOREACH v_par SLICE 1 IN ARRAY ARRAY[ARRAY['valor_liquido', '999', 'custo_unitario', '99.9'], ARRAY['custo_unitario', '99', 'valor_liquido', '1000']] LOOP
    v_nota := jsonb_set(jsonb_set(jsonb_set(jsonb_set((SELECT j FROM public.h_notas WHERE nome = 'A1'), ARRAY['itens', '0', v_par[1]], v_par[2]::jsonb),
              ARRAY['itens', '0', v_par[3]], v_par[4]::jsonb), '{numero}', '"900"'), '{chave}', '"35261211111111000191550010000009001000009000"');
    -- um codigo sem ligacao gravada (o item novo nasce aqui): quem recusa e a CHECK do lote, nao a ligacao
    v_nota := jsonb_set(jsonb_set(v_nota, '{itens,0,ligacao}', jsonb_build_object('novo', jsonb_build_object('descricao', 'X', 'unidade_estoque', 'UN'))), '{itens,0,codigo_fornecedor}', '"X-5"');
    BEGIN
      PERFORM public.estoque_registrar_nota('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', v_nota);
    EXCEPTION WHEN check_violation THEN v_recusas := v_recusas + 1; END;
  END LOOP;
  IF v_recusas = 2 AND (SELECT count(*) FROM public.estoque_lote) = 2 THEN RAISE NOTICE 'ok: caso 5 — o liquido e o unitario que nao fecham sao recusados (2 de 2)';
  ELSE RAISE EXCEPTION 'FALHOU caso 5: % recusas', v_recusas; END IF;
END $c$;

-- CASO 6: a outra empresa nao lanca lote no item da De Paula (a FK composta com o tenant)
DO $c$ DECLARE v_item uuid; v_nota jsonb; BEGIN
  SELECT id INTO v_item FROM public.estoque_item;
  v_nota := jsonb_set((SELECT j FROM public.h_notas WHERE nome = 'A2'), '{itens,0,ligacao}', jsonb_build_object('item_id', v_item));
  BEGIN
    PERFORM public.estoque_registrar_nota('14363adf-857e-48fe-9b18-1bceb7856ee9', 'b0000000-0000-0000-0000-000000000001', v_nota);
    RAISE EXCEPTION 'FALHOU caso 6: a outra empresa lancou no item da De Paula';
  EXCEPTION WHEN foreign_key_violation THEN
    IF (SELECT count(*) FROM public.estoque_nota WHERE tenant_id = '14363adf-857e-48fe-9b18-1bceb7856ee9') = 0
    THEN RAISE NOTICE 'ok: caso 6 — o item de uma empresa nao recebe a ligacao nem o lote de outra (FK composta, 23503)';
    ELSE RAISE EXCEPTION 'FALHOU caso 6'; END IF;
  END;
END $c$;

-- CASO 7: finalizar a obra grava a pcp_obra e a baixa (geracao 1); a segunda chamada nao baixa de novo (idempotente)
DO $c$ DECLARE r1 jsonb; r2 jsonb; v_item uuid; BEGIN
  SELECT id INTO v_item FROM public.estoque_item;
  r1 := public.estoque_finalizar_obra('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001',
        '2026-12-10 12:00+00', '2026-12-10', '[{"orcamento_item_id":"x","calculo_id":"c1"}]', jsonb_build_array(jsonb_build_object('item_id', v_item, 'quantidade', 12)),
        '[{"codigo":"Z-1","descricao":"SEM CADASTRO","unidade":"un","quantidade":4,"motivo":"SEM_ITEM","detalhe":"sem item de estoque ligado"}]');
  r2 := public.estoque_finalizar_obra('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001',
        '2026-12-11 12:00+00', '2026-12-11', '[]', jsonb_build_array(jsonb_build_object('item_id', v_item, 'quantidade', 12)), '[]');
  IF (r1 ->> 'geracao')::int = 1 AND NOT (r1 ->> 'ja_existia')::boolean AND (r2 ->> 'ja_existia')::boolean
     AND (SELECT count(*) FROM public.estoque_movimento WHERE tipo = 'BAIXA') = 1 AND (SELECT count(*) FROM public.estoque_pendencia) = 1
     AND (SELECT producao_finalizada_em FROM public.pcp_obra WHERE sale_id = 'e0000000-0000-0000-0000-000000000001') = '2026-12-11 12:00+00'
  THEN RAISE NOTICE 'ok: caso 7 — finalizar grava a obra e a baixa (geracao 1, 1 movimento, 1 pendencia); finalizar de novo nao baixa outra vez';
  ELSE RAISE EXCEPTION 'FALHOU caso 7: % %', r1, r2; END IF;
END $c$;

-- CASO 8: reabrir estorna (movimento oposto apontando a baixa), marca a baixa e reabre a obra; finalizar de novo e a geracao 2
DO $c$ DECLARE r jsonb; r2 jsonb; r3 jsonb; v_item uuid; BEGIN
  SELECT id INTO v_item FROM public.estoque_item;
  r := public.estoque_reabrir_obra('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', '2026-12-12 12:00+00', '2026-12-12');
  r2 := public.estoque_reabrir_obra('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', '2026-12-12 13:00+00', '2026-12-12');
  r3 := public.estoque_finalizar_obra('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001',
        '2026-12-13 12:00+00', '2026-12-13', '[]', jsonb_build_array(jsonb_build_object('item_id', v_item, 'quantidade', 5)), '[]');
  IF (r ->> 'estornos')::int = 1 AND (r2 ->> 'baixa_id') IS NULL
     AND (SELECT count(*) FROM public.estoque_movimento e JOIN public.estoque_movimento b ON b.id = e.estorno_de WHERE e.tipo = 'ESTORNO' AND b.tipo = 'BAIXA' AND e.quantidade = b.quantidade) = 1
     AND (SELECT count(*) FROM public.estoque_baixa WHERE estornada_em IS NOT NULL) = 1 AND (r3 ->> 'geracao')::int = 2
     AND (SELECT count(*) FROM public.estoque_movimento) = 2 + 1 + 1 + 1
  THEN RAISE NOTICE 'ok: caso 8 — reabrir estorna a baixa (1 estorno, a baixa marcada), reabrir de novo nao estorna nada, e finalizar de novo e a geracao 2';
  ELSE RAISE EXCEPTION 'FALHOU caso 8: % % %', r, r2, r3; END IF;
END $c$;

-- CASO 9: o ajuste de inventario — entrada exige custo; saida nao recebe custo; o motivo e obrigatorio
DO $c$ DECLARE v_item uuid; v_recusas int := 0; r jsonb; BEGIN
  SELECT id INTO v_item FROM public.estoque_item;
  BEGIN PERFORM public.estoque_ajustar('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, v_item, '2026-12-14', 'AJUSTE_ENTRADA', 2, NULL, 'contagem do inventario');
  EXCEPTION WHEN invalid_parameter_value THEN v_recusas := v_recusas + 1; END;
  BEGIN PERFORM public.estoque_ajustar('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, v_item, '2026-12-14', 'AJUSTE_SAIDA', 2, 10, 'contagem do inventario');
  EXCEPTION WHEN invalid_parameter_value THEN v_recusas := v_recusas + 1; END;
  BEGIN PERFORM public.estoque_ajustar('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, v_item, '2026-12-14', 'AJUSTE_SAIDA', 2, NULL, NULL);
  EXCEPTION WHEN check_violation THEN v_recusas := v_recusas + 1; END;
  r := public.estoque_ajustar('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, v_item, '2026-12-14', 'AJUSTE_ENTRADA', 3, 95.5, 'sobra achada na contagem');
  IF v_recusas = 3 AND (r ->> 'lote_id') IS NOT NULL AND (SELECT valor_liquido FROM public.estoque_lote WHERE origem = 'AJUSTE') = 286.50
  THEN RAISE NOTICE 'ok: caso 9 — o ajuste recusa a entrada sem custo, a saida com custo e o ajuste sem motivo (3 de 3); a entrada com custo cria o lote';
  ELSE RAISE EXCEPTION 'FALHOU caso 9: % recusas', v_recusas; END IF;
END $c$;

-- CASO 10: resolver a pendencia liga o codigo ao item e baixa; a da baixa estornada e recusada; a resolvida nao se resolve de novo
DO $c$ DECLARE v_item uuid; v_pend uuid; v_pend_ativa uuid; v_recusas int := 0; BEGIN
  INSERT INTO public.estoque_item (tenant_id, descricao, unidade_estoque) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'ACESSORIO FICTICIO', 'UN') RETURNING id INTO v_item;
  SELECT id INTO v_pend FROM public.estoque_pendencia;   -- e da baixa 1, ja estornada
  BEGIN PERFORM public.estoque_resolver_pendencia('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, v_pend, v_item, 4);
  EXCEPTION WHEN invalid_parameter_value THEN v_recusas := v_recusas + 1; END;
  INSERT INTO public.estoque_pendencia (tenant_id, baixa_id, codigo, unidade, quantidade, motivo, detalhe)
    SELECT tenant_id, id, 'Z-1', 'un', 4, 'SEM_ITEM', 'sem item de estoque ligado' FROM public.estoque_baixa WHERE estornada_em IS NULL RETURNING id INTO v_pend_ativa;
  PERFORM public.estoque_resolver_pendencia('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, v_pend_ativa, v_item, 4);
  BEGIN PERFORM public.estoque_resolver_pendencia('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, v_pend_ativa, v_item, 4);
  EXCEPTION WHEN unique_violation THEN v_recusas := v_recusas + 1; END;
  BEGIN PERFORM public.estoque_resolver_pendencia('14363adf-857e-48fe-9b18-1bceb7856ee9', NULL, v_pend_ativa, v_item, 4);
  EXCEPTION WHEN insufficient_privilege THEN v_recusas := v_recusas + 1; END;
  IF v_recusas = 3 AND (SELECT codigo_ligado FROM public.estoque_item WHERE id = v_item) = 'Z-1'
     AND (SELECT count(*) FROM public.estoque_movimento WHERE tipo = 'BAIXA' AND item_id = v_item AND data = '2026-12-13') = 1
  THEN RAISE NOTICE 'ok: caso 10 — a pendencia liga o codigo e baixa na data da baixa; a estornada, a repetida e a de outra empresa sao recusadas (3 de 3)';
  ELSE RAISE EXCEPTION 'FALHOU caso 10: % recusas', v_recusas; END IF;
END $c$;

-- CASO 11: lote, movimento e nota sao imutaveis para o service_role (nem UPDATE)
DO $c$ DECLARE v_recusas int := 0; BEGIN
  BEGIN UPDATE public.estoque_lote SET custo_unitario = 1; EXCEPTION WHEN insufficient_privilege THEN v_recusas := v_recusas + 1; END;
  BEGIN UPDATE public.estoque_movimento SET quantidade = 1; EXCEPTION WHEN insufficient_privilege THEN v_recusas := v_recusas + 1; END;
  BEGIN UPDATE public.estoque_nota SET numero = '1'; EXCEPTION WHEN insufficient_privilege THEN v_recusas := v_recusas + 1; END;
  IF v_recusas = 3 THEN RAISE NOTICE 'ok: caso 11 — lote, movimento e nota nao aceitam UPDATE do service_role (3 de 3)';
  ELSE RAISE EXCEPTION 'FALHOU caso 11: % recusas', v_recusas; END IF;
END $c$;

-- CASO 12: a venda de outra empresa nao se finaliza nem se reabre por aqui (42501)
DO $c$ DECLARE v_recusas int := 0; BEGIN
  BEGIN PERFORM public.estoque_finalizar_obra('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, 'e0000000-0000-0000-0000-000000000002', now(), current_date, '[]', '[]', '[]');
  EXCEPTION WHEN insufficient_privilege THEN v_recusas := v_recusas + 1; END;
  BEGIN PERFORM public.estoque_reabrir_obra('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, 'e0000000-0000-0000-0000-000000000002', now(), current_date);
  EXCEPTION WHEN insufficient_privilege THEN v_recusas := v_recusas + 1; END;
  IF v_recusas = 2 THEN RAISE NOTICE 'ok: caso 12 — a venda de outra empresa e recusada na finalizacao e na reabertura (2 de 2)';
  ELSE RAISE EXCEPTION 'FALHOU caso 12'; END IF;
END $c$;

-- CASO 13: a nota MANUAL (sem chave, sem XML) entra com a origem manual; repetir fornecedor + serie + numero e recusado
DO $c$ DECLARE v_nota jsonb; v_rep boolean := false; BEGIN
  v_nota := '{"origem":"MANUAL","numero":"77","serie":"1","emitida_em":"2026-12-02","data_entrada":"2026-12-03","assinatura":"SEM_XML","regime":"LUCRO_REAL",
    "segmento":"INDUSTRIALIZACAO","fornecedor":{"cnpj":"22222222000191","razao_social":"Papel Ficticio Ltda","uf":"RS"},
    "itens":[{"nota_item":1,"codigo_fornecedor":"V-1","unidade_comercial":"UN","fator_conversao":1,"quantidade_comercial":4,"quantidade":4,"custo_unitario":25,
      "valor_bruto":100,"credito_icms":0,"credito_pis":0,"credito_cofins":0,"credito_ipi":0,"nao_recuperavel":0,"valor_liquido":100,
      "ligacao":{"novo":{"descricao":"VEDACAO FICTICIA","unidade_estoque":"UN"}}}]}';
  PERFORM public.estoque_registrar_nota('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, v_nota);
  BEGIN PERFORM public.estoque_registrar_nota('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, v_nota);
  EXCEPTION WHEN unique_violation THEN v_rep := true; END;
  IF v_rep AND (SELECT count(*) FROM public.estoque_movimento WHERE origem = 'MANUAL' AND data = '2026-12-03') = 1
     AND (SELECT origem FROM public.estoque_lote WHERE quantidade = 4 AND custo_unitario = 25) = 'NOTA_MANUAL'
  THEN RAISE NOTICE 'ok: caso 13 — a nota manual entra com a origem MANUAL na data de entrada, e a repetida (fornecedor, serie, numero) e recusada';
  ELSE RAISE EXCEPTION 'FALHOU caso 13'; END IF;
END $c$;

-- CASO 14: o XML sem chave nao entra como XML (a CHECK da origem)
DO $c$ DECLARE v_nota jsonb; BEGIN
  v_nota := jsonb_set(jsonb_set((SELECT j FROM public.h_notas WHERE nome = 'A1'), '{chave}', 'null'), '{numero}', '"901"');
  BEGIN PERFORM public.estoque_registrar_nota('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, v_nota); RAISE EXCEPTION 'FALHOU caso 14: entrou';
  EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok: caso 14 — a nota XML sem chave e recusada pela CHECK da origem'; END;
END $c$;

RESET ROLE;

-- CASO 15: authenticated le so a propria empresa (RLS) e nao escreve nem executa; anon nao le nada
DO $c$ DECLARE v_n int; v_outra int; v_recusas int := 0; BEGIN
  PERFORM set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
  SET LOCAL ROLE authenticated;
  BEGIN SELECT count(*) INTO v_n FROM public.estoque_lote; EXCEPTION WHEN insufficient_privilege THEN v_recusas := v_recusas + 1; END;
  BEGIN INSERT INTO public.estoque_fornecedor (tenant_id, cnpj, razao_social) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', '33333333000191', 'X');
  EXCEPTION WHEN insufficient_privilege THEN v_recusas := v_recusas + 1; END;
  BEGIN PERFORM public.estoque_ajustar('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, NULL, current_date, 'AJUSTE_SAIDA', 1, NULL, 'teste');
  EXCEPTION WHEN insufficient_privilege THEN v_recusas := v_recusas + 1; END;
  RESET ROLE;
  SET LOCAL ROLE anon;
  BEGIN SELECT count(*) INTO v_outra FROM public.estoque_movimento; EXCEPTION WHEN insufficient_privilege THEN v_recusas := v_recusas + 1; END;
  RESET ROLE;
  -- e nenhuma funcao public.estoque_% e executavel por authenticated ou anon (o INVOKER sozinho nao basta como prova: a tabela fechada tambem
  -- recusa). As cinco desta migracao sao conferidas PELO NOME dentro da varredura (o LIKE as enxerga); outras estoque_% de migracoes
  -- posteriores (a 20261229000100 soma tres) entram na varredura sem mudar o caso, que antes contava todas e dava 4 recusas.
  IF (SELECT count(*) FROM pg_proc p, unnest(ARRAY['authenticated', 'anon']) r(papel)
       WHERE p.proname LIKE 'estoque\_%' AND p.pronamespace = 'public'::regnamespace AND has_function_privilege(r.papel, p.oid, 'EXECUTE')) = 0
     AND (SELECT count(DISTINCT proname) FROM pg_proc WHERE proname LIKE 'estoque\_%' AND pronamespace = 'public'::regnamespace
            AND proname = ANY (ARRAY['estoque_ajustar', 'estoque_finalizar_obra', 'estoque_reabrir_obra', 'estoque_registrar_nota', 'estoque_resolver_pendencia'])) = 5
     THEN v_recusas := v_recusas + 1; END IF;
  IF v_recusas = 5 THEN RAISE NOTICE 'ok: caso 15 — authenticated e anon nao leem as tabelas por grant (o leitor e a rota), nao escrevem e nao executam (4 de 4); nenhuma estoque_%% e executavel por eles, e as 5 desta migracao estao entre elas pelo nome';
  ELSE RAISE EXCEPTION 'FALHOU caso 15: % recusas', v_recusas; END IF;
END $c$;

-- CASO 17: as FKs compostas com o tenant, por escrita direta: o lote, o movimento e a pendencia de uma empresa nao apontam o item ou a baixa de outra
SET ROLE service_role;
DO $c$ DECLARE v_item uuid; v_baixa uuid; v_recusas int := 0; BEGIN
  SELECT id INTO v_item FROM public.estoque_item WHERE codigo_ligado = 'P-10';
  SELECT id INTO v_baixa FROM public.estoque_baixa WHERE estornada_em IS NULL;
  BEGIN INSERT INTO public.estoque_lote (tenant_id, item_id, origem, data, quantidade, custo_unitario, valor_bruto, credito_icms, credito_pis, credito_cofins, credito_ipi, nao_recuperavel, valor_liquido)
    VALUES ('14363adf-857e-48fe-9b18-1bceb7856ee9', v_item, 'AJUSTE', current_date, 1, 1, 1, 0, 0, 0, 0, 0, 1);
  EXCEPTION WHEN foreign_key_violation THEN v_recusas := v_recusas + 1; END;
  BEGIN INSERT INTO public.estoque_movimento (tenant_id, item_id, data, tipo, origem, quantidade, motivo)
    VALUES ('14363adf-857e-48fe-9b18-1bceb7856ee9', v_item, current_date, 'AJUSTE_SAIDA', 'INVENTARIO', 1, 'teste de tenant');
  EXCEPTION WHEN foreign_key_violation THEN v_recusas := v_recusas + 1; END;
  BEGIN INSERT INTO public.estoque_pendencia (tenant_id, baixa_id, codigo, unidade, quantidade, motivo, detalhe)
    VALUES ('14363adf-857e-48fe-9b18-1bceb7856ee9', v_baixa, 'Q', 'un', 1, 'SEM_ITEM', 'x');
  EXCEPTION WHEN foreign_key_violation THEN v_recusas := v_recusas + 1; END;
  -- a ligacao de um fornecedor da outra empresa ao item da De Paula (so a FK do item a recusa)
  INSERT INTO public.estoque_fornecedor (tenant_id, cnpj, razao_social) VALUES ('14363adf-857e-48fe-9b18-1bceb7856ee9', '44444444000191', 'Outro Fornecedor');
  BEGIN INSERT INTO public.estoque_item_fornecedor (tenant_id, fornecedor_id, codigo_fornecedor, unidade_comercial, item_id, fator_conversao)
    SELECT '14363adf-857e-48fe-9b18-1bceb7856ee9', id, 'Z', 'UN', v_item, 1 FROM public.estoque_fornecedor WHERE cnpj = '44444444000191';
  EXCEPTION WHEN foreign_key_violation THEN v_recusas := v_recusas + 1; END;
  IF v_recusas = 4 THEN RAISE NOTICE 'ok: caso 17 — o lote, o movimento, a pendencia e a ligacao de outra empresa nao apontam o item nem a baixa da De Paula (4 de 4)';
  ELSE RAISE EXCEPTION 'FALHOU caso 17: % recusas', v_recusas; END IF;
END $c$;

-- CASO 18: a forma de cada movimento (a CHECK do tipo), o estorno unico e a baixa ativa unica, por escrita direta
DO $c$ DECLARE v_item uuid; v_baixa uuid; v_baixa_mov uuid; v_recusas int := 0; BEGIN
  SELECT id INTO v_item FROM public.estoque_item WHERE codigo_ligado = 'P-10';
  SELECT id INTO v_baixa FROM public.estoque_baixa WHERE estornada_em IS NULL;
  SELECT id INTO v_baixa_mov FROM public.estoque_movimento WHERE baixa_id = v_baixa AND tipo = 'BAIXA' AND item_id = v_item;
  BEGIN INSERT INTO public.estoque_movimento (tenant_id, item_id, data, tipo, origem, quantidade) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', v_item, current_date, 'ENTRADA', 'XML', 1);
  EXCEPTION WHEN check_violation THEN v_recusas := v_recusas + 1; END;
  BEGIN INSERT INTO public.estoque_movimento (tenant_id, item_id, data, tipo, origem, quantidade, baixa_id) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', v_item, current_date, 'ESTORNO', 'PRODUCAO', 1, v_baixa);
  EXCEPTION WHEN check_violation THEN v_recusas := v_recusas + 1; END;
  BEGIN INSERT INTO public.estoque_movimento (tenant_id, item_id, data, tipo, origem, quantidade) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', v_item, current_date, 'BAIXA', 'PRODUCAO', 1);
  EXCEPTION WHEN check_violation THEN v_recusas := v_recusas + 1; END;
  BEGIN INSERT INTO public.estoque_movimento (tenant_id, item_id, data, tipo, origem, quantidade) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', v_item, current_date, 'AJUSTE_SAIDA', 'INVENTARIO', 1);
  EXCEPTION WHEN check_violation THEN v_recusas := v_recusas + 1; END;
  BEGIN INSERT INTO public.estoque_movimento (tenant_id, item_id, data, tipo, origem, quantidade, motivo) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', v_item, current_date, 'AJUSTE_SAIDA', 'MANUAL', 1, 'origem errada');
  EXCEPTION WHEN check_violation THEN v_recusas := v_recusas + 1; END;
  INSERT INTO public.estoque_movimento (tenant_id, item_id, data, tipo, origem, quantidade, baixa_id, estorno_de) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', v_item, current_date, 'ESTORNO', 'PRODUCAO', 5, v_baixa, v_baixa_mov);
  BEGIN INSERT INTO public.estoque_movimento (tenant_id, item_id, data, tipo, origem, quantidade, baixa_id, estorno_de) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', v_item, current_date, 'ESTORNO', 'PRODUCAO', 5, v_baixa, v_baixa_mov);
  EXCEPTION WHEN unique_violation THEN v_recusas := v_recusas + 1; END;
  BEGIN INSERT INTO public.estoque_baixa (tenant_id, sale_id, geracao, data, calculos) SELECT tenant_id, sale_id, 9, current_date, '[]' FROM public.estoque_baixa WHERE id = v_baixa;
  EXCEPTION WHEN unique_violation THEN v_recusas := v_recusas + 1; END;
  IF v_recusas = 7 THEN RAISE NOTICE 'ok: caso 18 — entrada sem lote, estorno sem a saida, baixa sem a baixa, ajuste sem motivo ou com outra origem, o segundo estorno e a segunda baixa ativa sao recusados (7 de 7)';
  ELSE RAISE EXCEPTION 'FALHOU caso 18: % recusas', v_recusas; END IF;
END $c$;
RESET ROLE;

-- CASO 19: a POLITICA (o dia em que alguem der SELECT a authenticated, a RLS ainda separa as empresas): cada usuario so ve o da propria empresa
GRANT SELECT ON public.estoque_lote TO authenticated;
DO $c$ DECLARE v_minha int; v_outra int; v_total int; BEGIN
  SELECT count(*) INTO v_total FROM public.estoque_lote;
  PERFORM set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
  SET LOCAL ROLE authenticated; SELECT count(*) INTO v_minha FROM public.estoque_lote; RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', 'b0000000-0000-0000-0000-000000000001', true);
  SET LOCAL ROLE authenticated; SELECT count(*) INTO v_outra FROM public.estoque_lote; RESET ROLE;
  IF v_total > 0 AND v_minha = v_total AND v_outra = 0 THEN RAISE NOTICE 'ok: caso 19 — com SELECT dado a authenticated, a De Paula ve os seus % lotes e a outra empresa, nenhum (a RLS e a politica do tenant)', v_minha;
  ELSE RAISE EXCEPTION 'FALHOU caso 19: total % minha % outra %', v_total, v_minha, v_outra; END IF;
END $c$;
REVOKE SELECT ON public.estoque_lote FROM authenticated;

-- CASO 16: apagar a venda nao apaga o historico do estoque (a baixa fica, sem a venda)
DO $c$ DECLARE v_baixas int; BEGIN
  SELECT count(*) INTO v_baixas FROM public.estoque_baixa;
  DELETE FROM public.sales WHERE id = 'e0000000-0000-0000-0000-000000000001';
  IF (SELECT count(*) FROM public.estoque_baixa) = v_baixas AND (SELECT count(*) FROM public.estoque_baixa WHERE sale_id IS NOT NULL) = 0
  THEN RAISE NOTICE 'ok: caso 16 — a venda apagada deixa as % baixas e os movimentos, com a venda nula', v_baixas;
  ELSE RAISE EXCEPTION 'FALHOU caso 16'; END IF;
END $c$;
