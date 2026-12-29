-- Os casos do harness da 20261229000100, sobre a base com a migracao aplicada DUAS vezes. Cada caso: NOTICE 'ok: ...' ou EXCEPTION 'FALHOU ...'.
-- As funcoes rodam como o service_role (quem as chama em producao e a rota, pelo supabaseAdmin). Datas: outubro e novembro de 2026 ja terminaram
-- (o harness roda depois de 30/11/2026); o mes corrente e o de now() em Sao Paulo.
-- A = De Paula (20e08592...), B = Outra (14363adf...). Usuarios: a...01 admin de A, a...02 comum de A, b...01 admin de B.

SET ROLE service_role;

-- um item de A e um de B, e os movimentos de A em outubro e novembro (por ajuste: entrada 10 em 05/10, saida 3 em 10/11, entrada 5 em 20/11)
DO $p$ DECLARE v_a uuid; v_b uuid; BEGIN
  INSERT INTO public.estoque_item (tenant_id, descricao, unidade_estoque) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'PERFIL FICTICIO A', 'BR') RETURNING id INTO v_a;
  INSERT INTO public.estoque_item (tenant_id, descricao, unidade_estoque) VALUES ('14363adf-857e-48fe-9b18-1bceb7856ee9', 'PERFIL FICTICIO B', 'BR') RETURNING id INTO v_b;
  PERFORM public.estoque_ajustar('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', v_a, '2026-10-05', 'AJUSTE_ENTRADA', 10, 100, 'inventario inicial');
  PERFORM public.estoque_ajustar('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', v_a, '2026-11-10', 'AJUSTE_SAIDA', 3, NULL, 'perda conferida');
  PERFORM public.estoque_ajustar('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', v_a, '2026-11-20', 'AJUSTE_ENTRADA', 5, 110, 'acerto de contagem');
  PERFORM public.estoque_ajustar('14363adf-857e-48fe-9b18-1bceb7856ee9', 'b0000000-0000-0000-0000-000000000001', v_b, '2026-11-02', 'AJUSTE_ENTRADA', 4, 50, 'inventario inicial');
END $p$;

-- CASO 1: fechar outubro de A com o saldo certo (10 BR, R$ 1.000): grava o fechamento e o saldo
DO $c$ DECLARE r jsonb; v_a uuid; BEGIN
  SELECT id INTO v_a FROM public.estoque_item WHERE descricao = 'PERFIL FICTICIO A';
  r := public.estoque_fechar_mes('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', '2026-10-01', 1,
       jsonb_build_array(jsonb_build_object('item_id', v_a, 'quantidade', 10, 'valor', 1000, 'custo_unitario', 100)));
  IF (r ->> 'itens')::int = 1 AND (SELECT count(*) FROM public.estoque_fechamento WHERE competencia = '2026-10-01' AND reaberto_em IS NULL) = 1
     AND (SELECT quantidade FROM public.estoque_fechamento_saldo) = 10 AND (SELECT valor FROM public.estoque_fechamento_saldo) = 1000
  THEN RAISE NOTICE 'ok: caso 1 — outubro fechado com 10 BR e R$ 1.000 congelados';
  ELSE RAISE EXCEPTION 'FALHOU caso 1: %', r; END IF;
END $c$;

-- CASO 2: fechar outubro de novo e recusado (23505)
DO $c$ BEGIN
  BEGIN
    PERFORM public.estoque_fechar_mes('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', '2026-10-01', 1, '[]'::jsonb);
    RAISE EXCEPTION 'FALHOU caso 2: fechou duas vezes';
  EXCEPTION WHEN unique_violation THEN
    IF SQLERRM LIKE 'o mes 10/2026 ja esta fechado%' THEN RAISE NOTICE 'ok: caso 2 — o mes ja fechado e recusado (23505)';
    ELSE RAISE EXCEPTION 'FALHOU caso 2: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 3: o saldo enviado que nao bate com a soma dos movimentos (11 contra 12) e recusado, e nada grava
DO $c$ DECLARE v_a uuid; BEGIN
  SELECT id INTO v_a FROM public.estoque_item WHERE descricao = 'PERFIL FICTICIO A';
  BEGIN
    PERFORM public.estoque_fechar_mes('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', '2026-11-01', 3,
       jsonb_build_array(jsonb_build_object('item_id', v_a, 'quantidade', 11, 'valor', 1250)));
    RAISE EXCEPTION 'FALHOU caso 3: o saldo errado entrou';
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM LIKE 'o saldo enviado difere da soma dos movimentos: %banco 12, enviado 11%' AND (SELECT count(*) FROM public.estoque_fechamento) = 1
    THEN RAISE NOTICE 'ok: caso 3 — o saldo de 11 contra 12 do banco e recusado, e nada grava';
    ELSE RAISE EXCEPTION 'FALHOU caso 3: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 4: o item que falta na lista enviada (o saldo de 12 nao veio) tambem e recusado
DO $c$ BEGIN
  BEGIN
    PERFORM public.estoque_fechar_mes('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', '2026-11-01', 3, '[]'::jsonb);
    RAISE EXCEPTION 'FALHOU caso 4: o item ausente passou';
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM LIKE '%enviado nada%' THEN RAISE NOTICE 'ok: caso 4 — o item que tem saldo e nao veio na lista e recusado';
    ELSE RAISE EXCEPTION 'FALHOU caso 4: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 5: a contagem de movimentos da leitura (2) diferente da do banco (3) e recusada (40001: feche de novo)
DO $c$ DECLARE v_a uuid; BEGIN
  SELECT id INTO v_a FROM public.estoque_item WHERE descricao = 'PERFIL FICTICIO A';
  BEGIN
    PERFORM public.estoque_fechar_mes('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', '2026-11-01', 2,
       jsonb_build_array(jsonb_build_object('item_id', v_a, 'quantidade', 12, 'valor', 1250)));
    RAISE EXCEPTION 'FALHOU caso 5: a leitura velha passou';
  EXCEPTION WHEN serialization_failure THEN
    IF SQLERRM LIKE 'o estoque mudou durante o fechamento (3 movimentos%' THEN RAISE NOTICE 'ok: caso 5 — a leitura com 2 movimentos contra 3 do banco e recusada';
    ELSE RAISE EXCEPTION 'FALHOU caso 5: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 6: o mes corrente (ainda nao terminou) nao fecha
DO $c$ BEGIN
  BEGIN
    PERFORM public.estoque_fechar_mes('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001',
       date_trunc('month', (now() AT TIME ZONE 'America/Sao_Paulo'))::date, 0, '[]'::jsonb);
    RAISE EXCEPTION 'FALHOU caso 6: o mes corrente fechou';
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM LIKE '%ainda nao terminou%' THEN RAISE NOTICE 'ok: caso 6 — o mes corrente nao fecha (o ultimo dia ainda nao passou)';
    ELSE RAISE EXCEPTION 'FALHOU caso 6: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 7: fechar novembro de A com o saldo certo (12 BR)
DO $c$ DECLARE v_a uuid; BEGIN
  SELECT id INTO v_a FROM public.estoque_item WHERE descricao = 'PERFIL FICTICIO A';
  PERFORM public.estoque_fechar_mes('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', '2026-11-01', 3,
       jsonb_build_array(jsonb_build_object('item_id', v_a, 'quantidade', 12, 'valor', 1250, 'custo_unitario', 104.166667)));
  IF (SELECT count(*) FROM public.estoque_fechamento WHERE reaberto_em IS NULL) = 2 THEN RAISE NOTICE 'ok: caso 7 — novembro fechado com 12 BR';
  ELSE RAISE EXCEPTION 'FALHOU caso 7'; END IF;
END $c$;

-- CASO 8: o lancamento RETROATIVO em novembro fechado (ajuste de 25/11) e recusado com o nome do mes, e nada grava (nem o lote)
DO $c$ DECLARE v_a uuid; BEGIN
  SELECT id INTO v_a FROM public.estoque_item WHERE descricao = 'PERFIL FICTICIO A';
  BEGIN
    PERFORM public.estoque_ajustar('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', v_a, '2026-11-25', 'AJUSTE_ENTRADA', 1, 100, 'achado na contagem');
    RAISE EXCEPTION 'FALHOU caso 8: o retroativo entrou';
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM LIKE 'mes fechado: o movimento de 25/11/2026 cai no estoque fechado ate 30/11/2026%'
       AND (SELECT count(*) FROM public.estoque_lote WHERE data = '2026-11-25') = 0 AND (SELECT count(*) FROM public.estoque_movimento WHERE data = '2026-11-25') = 0
    THEN RAISE NOTICE 'ok: caso 8 — o ajuste de 25/11 no mes fechado e recusado, sem lote e sem movimento';
    ELSE RAISE EXCEPTION 'FALHOU caso 8: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 9: a nota (XML) com entrada num mes ANTERIOR ao ultimo fechado (setembro) tambem e recusada pelo gatilho
DO $c$ DECLARE v_nota jsonb; BEGIN
  v_nota := '{"origem":"XML","chave":"35260911111111000191550010000007771000007770","numero":"777","serie":"1","emitida_em":"2026-09-10","data_entrada":"2026-09-10",
   "assinatura":"NAO_VERIFICADA","xml_sha256":"cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc","regime":"LUCRO_REAL","segmento":"INDUSTRIALIZACAO","valor_total":100,
   "fornecedor":{"cnpj":"11111111000191","razao_social":"Perfis Ficticios Ltda","uf":"SP"},
   "itens":[{"nota_item":1,"codigo_fornecedor":"Q-1","unidade_comercial":"UN","fator_conversao":1,"quantidade_comercial":1,"quantidade":1,
             "custo_unitario":100,"valor_bruto":100,"credito_icms":0,"credito_pis":0,"credito_cofins":0,"credito_ipi":0,"nao_recuperavel":0,"valor_liquido":100,
             "ligacao":{"novo":{"descricao":"ITEM FICTICIO Q","unidade_estoque":"UN"}}}]}';
  BEGIN
    PERFORM public.estoque_registrar_nota('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', v_nota);
    RAISE EXCEPTION 'FALHOU caso 9: a nota de setembro entrou';
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM LIKE 'mes fechado: o movimento de 10/09/2026%' AND (SELECT count(*) FROM public.estoque_nota WHERE numero = '777') = 0
    THEN RAISE NOTICE 'ok: caso 9 — a nota de 10/09 (antes do ultimo fechado) e recusada e nao fica';
    ELSE RAISE EXCEPTION 'FALHOU caso 9: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 10: o mes fechado de A nao trava B (ajuste de B em 25/11 entra)
DO $c$ DECLARE v_b uuid; BEGIN
  SELECT id INTO v_b FROM public.estoque_item WHERE descricao = 'PERFIL FICTICIO B';
  PERFORM public.estoque_ajustar('14363adf-857e-48fe-9b18-1bceb7856ee9', 'b0000000-0000-0000-0000-000000000001', v_b, '2026-11-25', 'AJUSTE_SAIDA', 1, NULL, 'perda conferida');
  IF (SELECT count(*) FROM public.estoque_movimento WHERE tenant_id = '14363adf-857e-48fe-9b18-1bceb7856ee9') = 2 THEN RAISE NOTICE 'ok: caso 10 — o fechamento de A nao trava a outra empresa';
  ELSE RAISE EXCEPTION 'FALHOU caso 10'; END IF;
END $c$;

-- CASO 11: o fechamento de B com o item de A e recusado pela FK composta (o saldo de uma empresa nunca aponta item de outra)
DO $c$ DECLARE v_a uuid; v_b uuid; BEGIN
  SELECT id INTO v_a FROM public.estoque_item WHERE descricao = 'PERFIL FICTICIO A';
  SELECT id INTO v_b FROM public.estoque_item WHERE descricao = 'PERFIL FICTICIO B';
  BEGIN
    PERFORM public.estoque_fechar_mes('14363adf-857e-48fe-9b18-1bceb7856ee9', 'b0000000-0000-0000-0000-000000000001', '2026-11-01', 2,
       jsonb_build_array(jsonb_build_object('item_id', v_b, 'quantidade', 3, 'valor', 150), jsonb_build_object('item_id', v_a, 'quantidade', 0, 'valor', 0)));
    RAISE EXCEPTION 'FALHOU caso 11: o item de A entrou no fechamento de B';
  EXCEPTION WHEN foreign_key_violation THEN
    IF (SELECT count(*) FROM public.estoque_fechamento WHERE tenant_id = '14363adf-857e-48fe-9b18-1bceb7856ee9') = 0
    THEN RAISE NOTICE 'ok: caso 11 — o saldo de B com o item de A e recusado pela FK composta, e B nao fecha';
    ELSE RAISE EXCEPTION 'FALHOU caso 11'; END IF;
  END;
END $c$;

-- CASO 12: reabrir sem permissao (usuario comum de A) e recusado (42501) e o mes continua fechado
DO $c$ BEGIN
  BEGIN
    PERFORM public.estoque_reabrir_mes('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000002', '2026-11-01', 'erro na contagem de novembro');
    RAISE EXCEPTION 'FALHOU caso 12: o usuario comum reabriu';
  EXCEPTION WHEN insufficient_privilege THEN
    IF SQLERRM LIKE 'sem permissao: so o administrador%' AND (SELECT reaberto_em FROM public.estoque_fechamento WHERE competencia = '2026-11-01') IS NULL
    THEN RAISE NOTICE 'ok: caso 12 — o usuario comum nao reabre (42501), e novembro continua fechado';
    ELSE RAISE EXCEPTION 'FALHOU caso 12: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 13: o administrador de OUTRA empresa nao reabre o mes de A
DO $c$ BEGIN
  BEGIN
    PERFORM public.estoque_reabrir_mes('20e08592-f957-4e72-b7eb-251387e34eb9', 'b0000000-0000-0000-0000-000000000001', '2026-11-01', 'tentativa de outra empresa');
    RAISE EXCEPTION 'FALHOU caso 13: o admin de B reabriu A';
  EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok: caso 13 — o administrador de outra empresa nao reabre o mes de A';
  END;
END $c$;

-- CASO 14: reabrir sem motivo e recusado
DO $c$ BEGIN
  BEGIN
    PERFORM public.estoque_reabrir_mes('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', '2026-11-01', '  ');
    RAISE EXCEPTION 'FALHOU caso 14: reabriu sem motivo';
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM LIKE 'informe o motivo%' THEN RAISE NOTICE 'ok: caso 14 — sem motivo nao reabre';
    ELSE RAISE EXCEPTION 'FALHOU caso 14: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 15: reabrir outubro com novembro fechado e recusado (so o ultimo fechado se reabre)
DO $c$ BEGIN
  BEGIN
    PERFORM public.estoque_reabrir_mes('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', '2026-10-01', 'erro na contagem de outubro');
    RAISE EXCEPTION 'FALHOU caso 15: reabriu o mes do meio';
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM LIKE 'reabra antes 11/2026%' THEN RAISE NOTICE 'ok: caso 15 — outubro nao reabre com novembro fechado';
    ELSE RAISE EXCEPTION 'FALHOU caso 15: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 16: o administrador reabre novembro com o motivo (quem, quando, por que), o saldo congelado fica, e o retroativo de 25/11 passa a entrar
DO $c$ DECLARE v_a uuid; v_f record; BEGIN
  SELECT id INTO v_a FROM public.estoque_item WHERE descricao = 'PERFIL FICTICIO A';
  PERFORM public.estoque_reabrir_mes('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', '2026-11-01', 'erro na contagem de novembro');
  SELECT * INTO v_f FROM public.estoque_fechamento WHERE competencia = '2026-11-01';
  PERFORM public.estoque_ajustar('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', v_a, '2026-11-25', 'AJUSTE_ENTRADA', 1, 100, 'achado na contagem');
  IF v_f.reaberto_por = 'a0000000-0000-0000-0000-000000000001' AND v_f.reaberto_em IS NOT NULL AND v_f.reaberto_motivo = 'erro na contagem de novembro'
     AND (SELECT count(*) FROM public.estoque_fechamento_saldo WHERE fechamento_id = v_f.id) = 1
     AND (SELECT count(*) FROM public.estoque_movimento WHERE data = '2026-11-25' AND tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9') = 1
  THEN RAISE NOTICE 'ok: caso 16 — novembro reaberto com quem, quando e motivo; o saldo antigo fica e o retroativo entra';
  ELSE RAISE EXCEPTION 'FALHOU caso 16'; END IF;
END $c$;

-- CASO 17: o mes de outubro continua fechado depois de reabrir novembro (o retroativo em outubro ainda e recusado)
DO $c$ DECLARE v_a uuid; BEGIN
  SELECT id INTO v_a FROM public.estoque_item WHERE descricao = 'PERFIL FICTICIO A';
  BEGIN
    PERFORM public.estoque_ajustar('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', v_a, '2026-10-20', 'AJUSTE_SAIDA', 1, NULL, 'perda conferida');
    RAISE EXCEPTION 'FALHOU caso 17: o retroativo de outubro entrou';
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM LIKE 'mes fechado: o movimento de 20/10/2026 cai no estoque fechado ate 31/10/2026%' THEN RAISE NOTICE 'ok: caso 17 — outubro segue fechado';
    ELSE RAISE EXCEPTION 'FALHOU caso 17: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 18: refechar novembro e uma linha nova (o historico da primeira fica, com a reabertura)
DO $c$ DECLARE v_a uuid; BEGIN
  SELECT id INTO v_a FROM public.estoque_item WHERE descricao = 'PERFIL FICTICIO A';
  PERFORM public.estoque_fechar_mes('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', '2026-11-01', 4,
       jsonb_build_array(jsonb_build_object('item_id', v_a, 'quantidade', 13, 'valor', 1350)));
  IF (SELECT count(*) FROM public.estoque_fechamento WHERE competencia = '2026-11-01') = 2
     AND (SELECT count(*) FROM public.estoque_fechamento WHERE competencia = '2026-11-01' AND reaberto_em IS NULL) = 1
  THEN RAISE NOTICE 'ok: caso 18 — o novo fechamento de novembro e outra linha; a reaberta fica no historico';
  ELSE RAISE EXCEPTION 'FALHOU caso 18'; END IF;
END $c$;

-- CASO 19: o service_role nao muda a competencia nem apaga um fechamento (so as colunas reaberto_* aceitam UPDATE)
DO $c$ DECLARE v_negadas int := 0; BEGIN
  BEGIN UPDATE public.estoque_fechamento SET competencia = '2026-09-01'; EXCEPTION WHEN insufficient_privilege THEN v_negadas := v_negadas + 1; END;
  BEGIN DELETE FROM public.estoque_fechamento; EXCEPTION WHEN insufficient_privilege THEN v_negadas := v_negadas + 1; END;
  BEGIN UPDATE public.estoque_fechamento_saldo SET quantidade = 0; EXCEPTION WHEN insufficient_privilege THEN v_negadas := v_negadas + 1; END;
  BEGIN UPDATE public.sped_geracao SET sha256 = repeat('0', 64); EXCEPTION WHEN insufficient_privilege THEN v_negadas := v_negadas + 1; END;
  IF v_negadas = 4 THEN RAISE NOTICE 'ok: caso 19 — competencia, exclusao, saldo e historico sao imutaveis para o service_role';
  ELSE RAISE EXCEPTION 'FALHOU caso 19: % de 4 negadas', v_negadas; END IF;
END $c$;

-- CASO 20: a configuracao e o tipo do item entram pelo service_role; a CHECK recusa perfil e tipo fora da lista
DO $c$ DECLARE v_a uuid; v_recusas int := 0; BEGIN
  SELECT id INTO v_a FROM public.estoque_item WHERE descricao = 'PERFIL FICTICIO A';
  INSERT INTO public.sped_configuracao (tenant_id, perfil, leiaute_bloco_k) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'A', '1');
  INSERT INTO public.estoque_item_fiscal (item_id, tenant_id, tipo_item) VALUES (v_a, '20e08592-f957-4e72-b7eb-251387e34eb9', '01');
  BEGIN UPDATE public.sped_configuracao SET perfil = 'D'; EXCEPTION WHEN check_violation THEN v_recusas := v_recusas + 1; END;
  BEGIN UPDATE public.estoque_item_fiscal SET tipo_item = '11'; EXCEPTION WHEN check_violation THEN v_recusas := v_recusas + 1; END;
  BEGIN INSERT INTO public.estoque_item_fiscal (item_id, tenant_id, tipo_item) VALUES (v_a, '14363adf-857e-48fe-9b18-1bceb7856ee9', '01');
  EXCEPTION WHEN foreign_key_violation OR unique_violation THEN v_recusas := v_recusas + 1; END;
  IF v_recusas = 3 THEN RAISE NOTICE 'ok: caso 20 — configuracao e tipo do item gravam; perfil D, tipo 11 e o item de A em B sao recusados';
  ELSE RAISE EXCEPTION 'FALHOU caso 20: % de 3', v_recusas; END IF;
END $c$;

RESET ROLE;

-- CASO 21: pela RLS, o usuario de B ve so o que e de B; anon nao le nada
DO $c$ DECLARE v_vistos int; v_anon int := 0; BEGIN
  PERFORM set_config('request.jwt.claim.sub', 'b0000000-0000-0000-0000-000000000001', true);
  SET LOCAL ROLE authenticated;
  BEGIN SELECT count(*) INTO v_vistos FROM public.estoque_fechamento; EXCEPTION WHEN insufficient_privilege THEN v_vistos := -1; END;
  RESET ROLE;
  SET LOCAL ROLE anon;
  BEGIN PERFORM 1 FROM public.sped_configuracao; EXCEPTION WHEN insufficient_privilege THEN v_anon := 1; END;
  RESET ROLE;
  IF v_vistos IN (0, -1) AND v_anon = 1 THEN RAISE NOTICE 'ok: caso 21 — o usuario de B nao ve os fechamentos de A, e anon nao le a configuracao';
  ELSE RAISE EXCEPTION 'FALHOU caso 21: B viu %, anon %', v_vistos, v_anon; END IF;
END $c$;

-- CASO 22: as funcoes nao sao chamaveis por authenticated (RPC), nem a do gatilho
DO $c$ BEGIN
  IF NOT has_function_privilege('authenticated', 'public.estoque_fechar_mes(uuid, uuid, date, integer, jsonb)', 'EXECUTE')
     AND NOT has_function_privilege('authenticated', 'public.estoque_reabrir_mes(uuid, uuid, date, text)', 'EXECUTE')
     AND NOT has_function_privilege('authenticated', 'public.estoque_recusar_mes_fechado()', 'EXECUTE')
  THEN RAISE NOTICE 'ok: caso 22 — fechar, reabrir e o gatilho nao sao chamaveis por authenticated';
  ELSE RAISE EXCEPTION 'FALHOU caso 22'; END IF;
END $c$;

SET ROLE service_role;
-- CASO 23: o item que ZEROU no mes (entrou 2 e saiu 2) tambem tem de vir na lista (com 0); sem ele, recusa; com ele, B fecha
DO $c$ DECLARE v_b uuid; v_b2 uuid; BEGIN
  SELECT id INTO v_b FROM public.estoque_item WHERE descricao = 'PERFIL FICTICIO B';
  INSERT INTO public.estoque_item (tenant_id, descricao, unidade_estoque) VALUES ('14363adf-857e-48fe-9b18-1bceb7856ee9', 'VIDRO FICTICIO B', 'M2') RETURNING id INTO v_b2;
  PERFORM public.estoque_ajustar('14363adf-857e-48fe-9b18-1bceb7856ee9', 'b0000000-0000-0000-0000-000000000001', v_b2, '2026-11-03', 'AJUSTE_ENTRADA', 2, 80, 'inventario inicial');
  PERFORM public.estoque_ajustar('14363adf-857e-48fe-9b18-1bceb7856ee9', 'b0000000-0000-0000-0000-000000000001', v_b2, '2026-11-04', 'AJUSTE_SAIDA', 2, NULL, 'quebra conferida');
  BEGIN
    PERFORM public.estoque_fechar_mes('14363adf-857e-48fe-9b18-1bceb7856ee9', 'b0000000-0000-0000-0000-000000000001', '2026-11-01', 4,
       jsonb_build_array(jsonb_build_object('item_id', v_b, 'quantidade', 3, 'valor', 150)));
    RAISE EXCEPTION 'FALHOU caso 23: o item zerado ausente passou';
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM NOT LIKE '%banco 0, enviado nada%' THEN RAISE EXCEPTION 'FALHOU caso 23: %', SQLERRM; END IF;
  END;
  PERFORM public.estoque_fechar_mes('14363adf-857e-48fe-9b18-1bceb7856ee9', 'b0000000-0000-0000-0000-000000000001', '2026-11-01', 4,
     jsonb_build_array(jsonb_build_object('item_id', v_b, 'quantidade', 3, 'valor', 150), jsonb_build_object('item_id', v_b2, 'quantidade', 0, 'valor', 0)));
  IF (SELECT count(*) FROM public.estoque_fechamento WHERE tenant_id = '14363adf-857e-48fe-9b18-1bceb7856ee9') = 1
  THEN RAISE NOTICE 'ok: caso 23 — o item que zerou no mes e exigido na lista (com 0); com ele, B fecha';
  ELSE RAISE EXCEPTION 'FALHOU caso 23'; END IF;
END $c$;
RESET ROLE;
