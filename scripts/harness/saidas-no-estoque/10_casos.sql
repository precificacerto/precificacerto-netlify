-- Os casos do harness da 20261231000100 (as saidas no estoque), sobre a base com a migracao aplicada DUAS vezes. Cada caso: NOTICE 'ok: ...'
-- ou EXCEPTION 'FALHOU ...'. As funcoes rodam como o service_role (quem as chama em producao e a rota, pelo supabaseAdmin). Datas: outubro e
-- novembro de 2026 ja terminaram (o harness roda depois de 30/11/2026). A = De Paula (20e08592..., CNPJ 11222333000181), B = Outra
-- (14363adf..., CNPJ 11444777000161). Usuarios: a...01 admin de A, b...01 admin de B. Os XML sao textos ficticios: o conteudo da NF-e e lido pela
-- rota (lerNotaDeSaida); aqui se confere o banco: o vinculo, a baixa so da classe ESTOQUE, o saldo, o mes fechado, o tenant, o estorno e o
-- fechamento com as saidas.

CREATE OR REPLACE FUNCTION pg_temp.chave(p_cnpj text, p_numero int, p_aamm text DEFAULT '2611') RETURNS text LANGUAGE sql AS
$$ SELECT '35' || p_aamm || p_cnpj || '55' || '001' || lpad(p_numero::text, 9, '0') || '1' || lpad(p_numero::text, 8, '0') || '0' $$;
CREATE OR REPLACE FUNCTION pg_temp.nota(p_tenant uuid, p_cnpj text, p_numero int, p_emitida date) RETURNS uuid LANGUAGE sql AS $$
  INSERT INTO public.sped_nota_saida (tenant_id, chave, numero, serie, emitida_em, competencia, valor_total, sha256, conteudo, bytes, criado_por)
  SELECT p_tenant, c, p_numero::text, '1', p_emitida, date_trunc('month', p_emitida)::date, 100, encode(sha256(convert_to(x, 'UTF8')), 'hex'), x, octet_length(convert_to(x, 'UTF8')), NULL
    FROM (SELECT pg_temp.chave(p_cnpj, p_numero, to_char(p_emitida, 'YYMM')) AS c) k,
         LATERAL (SELECT '<nfeProc><NFe><infNFe Id="NFe' || k.c || '">saída fictícia ' || p_numero || '</infNFe></NFe></nfeProc>' AS x) t
  RETURNING id $$;
CREATE OR REPLACE FUNCTION pg_temp.item(p_tenant uuid, p_desc text) RETURNS uuid LANGUAGE sql AS
$$ SELECT id FROM public.estoque_item WHERE tenant_id = p_tenant AND descricao = p_desc $$;
CREATE OR REPLACE FUNCTION pg_temp.it(p_n int, p_codigo text, p_data text, p_q numeric, p_un text, p_fator numeric) RETURNS jsonb LANGUAGE sql AS
$$ SELECT jsonb_build_object('n_item', p_n, 'codigo', p_codigo, 'data', p_data, 'quantidade_comercial', p_q, 'unidade_comercial', p_un, 'fator', p_fator) $$;
-- o saldo de cada item ate uma data pela soma de TODOS os fatos (o que o servidor envia ao fechar, pelo PEPS da leitura)
CREATE OR REPLACE FUNCTION pg_temp.saldos(p_tenant uuid, p_fim date, p_com_saidas boolean) RETURNS jsonb LANGUAGE sql AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('item_id', item_id, 'quantidade', q, 'valor', 0, 'custo_unitario', NULL)), '[]'::jsonb) FROM (
    SELECT item_id, sum(q) AS q FROM (
      SELECT item_id, CASE WHEN tipo IN ('ENTRADA', 'AJUSTE_ENTRADA', 'ESTORNO') THEN quantidade ELSE -quantidade END AS q FROM public.estoque_movimento WHERE tenant_id = p_tenant AND data <= p_fim
      UNION ALL SELECT item_id, -quantidade FROM public.estoque_saida WHERE p_com_saidas AND tenant_id = p_tenant AND classe = 'ESTOQUE' AND data <= p_fim
      UNION ALL SELECT item_id, quantidade FROM public.estoque_saida_estorno WHERE p_com_saidas AND tenant_id = p_tenant AND data <= p_fim) f
    GROUP BY item_id) s $$;
CREATE OR REPLACE FUNCTION pg_temp.contagem(p_tenant uuid, p_fim date, p_com_saidas boolean) RETURNS int LANGUAGE sql AS $$
  SELECT ((SELECT count(*) FROM public.estoque_movimento WHERE tenant_id = p_tenant AND data <= p_fim)
        + CASE WHEN p_com_saidas THEN (SELECT count(*) FROM public.estoque_saida WHERE tenant_id = p_tenant AND classe = 'ESTOQUE' AND data <= p_fim)
                                    + (SELECT count(*) FROM public.estoque_saida_estorno WHERE tenant_id = p_tenant AND data <= p_fim) ELSE 0 END)::int $$;

SET ROLE service_role;

-- O CENARIO DE A: a mercadoria MX (UN) com dois lotes em novembro (10 a R$ 100 em 01/11, 10 a R$ 120 em 15/11); o componente KIT (5 em 01/11),
-- baixado 2 na finalizacao da obra da venda e...01 em 12/11; o item OUT (3 em 02/10), so para o mes fechado. B: o item MB (4 em 02/11).
DO $p$ DECLARE v_mx uuid; v_kit uuid; v_out uuid; v_mb uuid;
  A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; UA uuid := 'a0000000-0000-0000-0000-000000000001'; B uuid := '14363adf-857e-48fe-9b18-1bceb7856ee9';
BEGIN
  INSERT INTO public.estoque_item (tenant_id, descricao, unidade_estoque) VALUES (A, 'MERCADORIA MX FICTICIA', 'UN') RETURNING id INTO v_mx;
  INSERT INTO public.estoque_item (tenant_id, descricao, unidade_estoque) VALUES (A, 'COMPONENTE KIT FICTICIO', 'UN') RETURNING id INTO v_kit;
  INSERT INTO public.estoque_item (tenant_id, descricao, unidade_estoque) VALUES (A, 'ITEM OUT FICTICIO', 'UN') RETURNING id INTO v_out;
  INSERT INTO public.estoque_item (tenant_id, descricao, unidade_estoque) VALUES (B, 'MERCADORIA MB FICTICIA', 'UN') RETURNING id INTO v_mb;
  PERFORM public.estoque_ajustar(A, UA, v_mx, '2026-11-01', 'AJUSTE_ENTRADA', 10, 100, 'inventario inicial');
  PERFORM public.estoque_ajustar(A, UA, v_mx, '2026-11-15', 'AJUSTE_ENTRADA', 10, 120, 'compra ficticia');
  PERFORM public.estoque_ajustar(A, UA, v_kit, '2026-11-01', 'AJUSTE_ENTRADA', 5, 50, 'inventario inicial');
  PERFORM public.estoque_ajustar(A, UA, v_out, '2026-10-02', 'AJUSTE_ENTRADA', 3, 10, 'inventario inicial');
  PERFORM public.estoque_ajustar(B, 'b0000000-0000-0000-0000-000000000001', v_mb, '2026-11-02', 'AJUSTE_ENTRADA', 4, 50, 'inventario inicial');
  PERFORM public.estoque_finalizar_obra(A, UA, 'e0000000-0000-0000-0000-000000000001', '2026-11-12 10:00-03', '2026-11-12', '[]'::jsonb,
    jsonb_build_array(jsonb_build_object('item_id', v_kit, 'quantidade', 2)), '[]'::jsonb);
  PERFORM pg_temp.nota(A, '11222333000181', 201, '2026-11-20');
  PERFORM pg_temp.nota(A, '11222333000181', 202, '2026-11-25');
  PERFORM pg_temp.nota(A, '11222333000181', 203, '2026-11-16');
  PERFORM pg_temp.nota(A, '11222333000181', 204, '2026-11-21');
  PERFORM pg_temp.nota(A, '11222333000181', 190, '2026-10-28');
  PERFORM pg_temp.nota(B, '11444777000161', 301, '2026-11-20');
END $p$;

-- CASO 1: o vinculo de cada codigo: ESTOQUE com o item, OBRA e SEM_ESTOQUE sem item; ESTOQUE sem item e OBRA com item sao recusados
DO $c$ DECLARE A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; UA uuid := 'a0000000-0000-0000-0000-000000000001'; v_mx uuid; v_ok int := 0; BEGIN
  v_mx := pg_temp.item(A, 'MERCADORIA MX FICTICIA');
  PERFORM public.estoque_classificar_saida(A, UA, 'MX-001', 'ESTOQUE', v_mx, 'MERCADORIA MX');
  PERFORM public.estoque_classificar_saida(A, UA, 'ESQ-JANELA', 'SEM_ESTOQUE', NULL, 'JANELA DE CORRER 2 FOLHAS');
  PERFORM public.estoque_classificar_saida(A, UA, 'ESQ-JANELA', 'OBRA', NULL, 'JANELA DE CORRER 2 FOLHAS');
  PERFORM public.estoque_classificar_saida(A, UA, 'FRETE', 'SEM_ESTOQUE', NULL, 'FRETE');
  BEGIN PERFORM public.estoque_classificar_saida(A, UA, 'X1', 'ESTOQUE', NULL, 'x'); EXCEPTION WHEN invalid_parameter_value THEN v_ok := v_ok + 1; END;
  BEGIN PERFORM public.estoque_classificar_saida(A, UA, 'X2', 'OBRA', v_mx, 'x'); EXCEPTION WHEN invalid_parameter_value THEN v_ok := v_ok + 1; END;
  IF v_ok = 2 AND (SELECT count(*) FROM public.estoque_saida_vinculo WHERE tenant_id = A) = 3
     AND (SELECT classe FROM public.estoque_saida_vinculo WHERE tenant_id = A AND codigo = 'ESQ-JANELA') = 'OBRA'
     AND (SELECT item_id FROM public.estoque_saida_vinculo WHERE tenant_id = A AND codigo = 'MX-001') = v_mx
  THEN RAISE NOTICE 'ok: caso 1 — o vinculo grava ESTOQUE com o item, OBRA e SEM_ESTOQUE sem item (a correcao muda a linha, nao duplica); as formas erradas sao recusadas';
  ELSE RAISE EXCEPTION 'FALHOU caso 1: recusas %, vinculos %', v_ok, (SELECT count(*) FROM public.estoque_saida_vinculo); END IF;
END $c$;

-- CASO 2: (A) a mercadoria classificada ESTOQUE baixa: 12 UN em 20/11 (a quantidade na unidade do estoque e calculada pelo banco)
DO $c$ DECLARE A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; r jsonb; BEGIN
  r := public.estoque_registrar_saida(A, 'a0000000-0000-0000-0000-000000000001', (SELECT id FROM public.sped_nota_saida WHERE tenant_id = A AND numero = '201'),
       pg_temp.it(1, 'MX-001', '2026-11-20', 12, 'UN', 1));
  IF r ->> 'classe' = 'ESTOQUE' AND (r ->> 'quantidade')::numeric = 12
     AND (SELECT quantidade FROM public.estoque_saida WHERE id = (r ->> 'saida_id')::uuid) = 12
     AND (SELECT item_id FROM public.estoque_saida WHERE id = (r ->> 'saida_id')::uuid) = pg_temp.item(A, 'MERCADORIA MX FICTICIA')
  THEN RAISE NOTICE 'ok: caso 2 — (A) a mercadoria baixa 12 UN em 20/11 no item ligado';
  ELSE RAISE EXCEPTION 'FALHOU caso 2: %', r; END IF;
END $c$;

-- CASO 3: (B) o produto da obra nao baixa: a linha fica com a classe OBRA, sem item nem quantidade; a baixa da obra continua UMA, com um movimento
DO $c$ DECLARE A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; r jsonb; v_movs int; BEGIN
  SELECT count(*) INTO v_movs FROM public.estoque_movimento WHERE tenant_id = A;
  r := public.estoque_registrar_saida(A, 'a0000000-0000-0000-0000-000000000001', (SELECT id FROM public.sped_nota_saida WHERE tenant_id = A AND numero = '201'),
       pg_temp.it(2, 'ESQ-JANELA', '2026-11-20', 1, 'UN', NULL));
  IF r ->> 'classe' = 'OBRA' AND r -> 'quantidade' = 'null'::jsonb AND (SELECT count(*) FROM public.estoque_movimento WHERE tenant_id = A) = v_movs
     AND (SELECT count(*) FROM public.estoque_baixa WHERE tenant_id = A AND estornada_em IS NULL) = 1
     AND (SELECT count(*) FROM public.estoque_movimento WHERE tenant_id = A AND tipo = 'BAIXA') = 1
     AND (SELECT count(*) FROM public.estoque_saida WHERE tenant_id = A AND classe = 'ESTOQUE' AND item_id = pg_temp.item(A, 'COMPONENTE KIT FICTICIO')) = 0
  THEN RAISE NOTICE 'ok: caso 3 — (B) o produto da obra nao baixa: nenhum movimento novo, e a baixa por obra continua unica (1 baixa, 1 movimento)';
  ELSE RAISE EXCEPTION 'FALHOU caso 3: %', r; END IF;
END $c$;

-- CASO 4: (C) o frete (nao controla estoque) nao baixa
DO $c$ DECLARE A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; r jsonb; BEGIN
  r := public.estoque_registrar_saida(A, 'a0000000-0000-0000-0000-000000000001', (SELECT id FROM public.sped_nota_saida WHERE tenant_id = A AND numero = '201'),
       pg_temp.it(3, 'FRETE', '2026-11-20', 1, 'SV', NULL));
  IF r ->> 'classe' = 'SEM_ESTOQUE' AND (SELECT count(*) FROM public.estoque_saida WHERE tenant_id = A AND classe = 'ESTOQUE') = 1
  THEN RAISE NOTICE 'ok: caso 4 — (C) o item que nao controla estoque nao baixa';
  ELSE RAISE EXCEPTION 'FALHOU caso 4: %', r; END IF;
END $c$;

-- CASO 5: sem classificacao, recusa nomeada (22023) com o codigo, e nada entra
DO $c$ DECLARE A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; v_n int; BEGIN
  SELECT count(*) INTO v_n FROM public.estoque_saida;
  BEGIN
    PERFORM public.estoque_registrar_saida(A, 'a0000000-0000-0000-0000-000000000001', (SELECT id FROM public.sped_nota_saida WHERE tenant_id = A AND numero = '201'),
       pg_temp.it(4, 'SEM-CLASSE-9', '2026-11-20', 1, 'UN', 1));
    RAISE EXCEPTION 'FALHOU caso 5: o item sem classificacao entrou';
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM = 'sem classificacao: o codigo SEM-CLASSE-9 da NF-e de saida nao esta classificado no estoque' AND (SELECT count(*) FROM public.estoque_saida) = v_n
    THEN RAISE NOTICE 'ok: caso 5 — sem classificacao, a recusa nomeia o codigo e nada entra';
    ELSE RAISE EXCEPTION 'FALHOU caso 5: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 6: saldo insuficiente: 9 em 25/11 com 8 disponiveis -> recusa com o item e o que falta (1), e nada entra
DO $c$ DECLARE A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; v_n int; BEGIN
  SELECT count(*) INTO v_n FROM public.estoque_saida;
  BEGIN
    PERFORM public.estoque_registrar_saida(A, 'a0000000-0000-0000-0000-000000000001', (SELECT id FROM public.sped_nota_saida WHERE tenant_id = A AND numero = '202'),
       pg_temp.it(1, 'MX-001', '2026-11-25', 9, 'UN', 1));
    RAISE EXCEPTION 'FALHOU caso 6: a saida maior que o saldo entrou';
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM = 'saldo insuficiente: o item MERCADORIA MX FICTICIA tem 8 UN disponivel(is) a partir de 25/11/2026 e a NF-e de saida pede 9; faltam 1 UN'
       AND (SELECT count(*) FROM public.estoque_saida) = v_n
    THEN RAISE NOTICE 'ok: caso 6 — saldo insuficiente: a recusa nomeia o item, o disponivel (8) e o que falta (1); nada entra, nenhum saldo negativo';
    ELSE RAISE EXCEPTION 'FALHOU caso 6: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 7: a saida RETROATIVA que deixaria um dia seguinte negativo e recusada: 10 em 16/11 (no dia ha 20, mas em 20/11 sairam 12: sobram 8)
DO $c$ DECLARE A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; BEGIN
  BEGIN
    PERFORM public.estoque_registrar_saida(A, 'a0000000-0000-0000-0000-000000000001', (SELECT id FROM public.sped_nota_saida WHERE tenant_id = A AND numero = '203'),
       pg_temp.it(1, 'MX-001', '2026-11-16', 10, 'UN', 1));
    RAISE EXCEPTION 'FALHOU caso 7: a saida retroativa deixou o dia 20/11 negativo';
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM LIKE 'saldo insuficiente: o item MERCADORIA MX FICTICIA tem 8 UN disponivel(is) a partir de 16/11/2026%faltam 2 UN'
    THEN RAISE NOTICE 'ok: caso 7 — a saida retroativa que deixaria o dia 20/11 negativo e recusada (8 disponiveis dali em diante)';
    ELSE RAISE EXCEPTION 'FALHOU caso 7: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 8: a unidade sem fator e recusa nomeada; com o fator (a caixa de 2), a quantidade no estoque e 1 x 2 = 2
DO $c$ DECLARE A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; UA uuid := 'a0000000-0000-0000-0000-000000000001'; r jsonb; v_nota uuid; v_ok boolean := false; BEGIN
  PERFORM public.estoque_classificar_saida(A, UA, 'MX-CX2', 'ESTOQUE', pg_temp.item(A, 'MERCADORIA MX FICTICIA'), 'MX CAIXA COM 2');
  v_nota := (SELECT id FROM public.sped_nota_saida WHERE tenant_id = A AND numero = '204');
  BEGIN
    PERFORM public.estoque_registrar_saida(A, UA, v_nota, pg_temp.it(1, 'MX-CX2', '2026-11-21', 1, 'CX', NULL));
  EXCEPTION WHEN invalid_parameter_value THEN
    v_ok := SQLERRM = 'sem fator: a saida em CX do item MERCADORIA MX FICTICIA (MX-CX2) pede o fator de conversao para UN';
  END;
  r := public.estoque_registrar_saida(A, UA, v_nota, pg_temp.it(1, 'MX-CX2', '2026-11-21', 1, 'CX', 2));
  IF v_ok AND (r ->> 'quantidade')::numeric = 2 AND (SELECT fator_conversao FROM public.estoque_saida WHERE id = (r ->> 'saida_id')::uuid) = 2
  THEN RAISE NOTICE 'ok: caso 8 — a unidade sem fator e recusada com o nome; com o fator 2, 1 CX baixa 2 UN';
  ELSE RAISE EXCEPTION 'FALHOU caso 8: recusa %, %', v_ok, r; END IF;
END $c$;

-- CASO 9: o mes fechado recusa a baixa retroativa (o gatilho da 20261229000100, a mesma mensagem), e nada entra; o produto da obra entra
DO $c$ DECLARE A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; UA uuid := 'a0000000-0000-0000-0000-000000000001'; v_n int; BEGIN
  PERFORM public.estoque_classificar_saida(A, UA, 'OUT-1', 'ESTOQUE', pg_temp.item(A, 'ITEM OUT FICTICIO'), 'OUT');
  PERFORM public.estoque_fechar_mes(A, UA, '2026-10-01', pg_temp.contagem(A, '2026-10-31', true), pg_temp.saldos(A, '2026-10-31', true));
  SELECT count(*) INTO v_n FROM public.estoque_saida;
  BEGIN
    PERFORM public.estoque_registrar_saida(A, UA, (SELECT id FROM public.sped_nota_saida WHERE tenant_id = A AND numero = '190'), pg_temp.it(1, 'OUT-1', '2026-10-28', 1, 'UN', 1));
    RAISE EXCEPTION 'FALHOU caso 9: a saida entrou em outubro fechado';
  EXCEPTION WHEN invalid_parameter_value THEN
    -- o produto da obra nao move o saldo: a classificacao dele entra mesmo no mes fechado
    PERFORM public.estoque_registrar_saida(A, UA, (SELECT id FROM public.sped_nota_saida WHERE tenant_id = A AND numero = '190'), pg_temp.it(2, 'ESQ-JANELA', '2026-10-28', 1, 'UN', NULL));
    IF SQLERRM = 'mes fechado: o movimento de 28/10/2026 cai no estoque fechado ate 31/10/2026; reabra o mes (administrador, com o motivo) antes de lancar'
       AND (SELECT count(*) FROM public.estoque_saida) = v_n + 1 AND (SELECT classe FROM public.estoque_saida WHERE data = '2026-10-28') = 'OBRA'
    THEN RAISE NOTICE 'ok: caso 9 — o mes fechado recusa a saida retroativa com a mensagem existente (e a da obra, que nao move saldo, entra)';
    ELSE RAISE EXCEPTION 'FALHOU caso 9: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 10: outro tenant nao baixa: B nao registra item da nota de A (42501), nao liga codigo ao item de A (FK) e nao grava saida na nota de A (FK)
DO $c$ DECLARE A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; B uuid := '14363adf-857e-48fe-9b18-1bceb7856ee9'; UB uuid := 'b0000000-0000-0000-0000-000000000001';
  v_ok int := 0; v_n int; BEGIN
  SELECT count(*) INTO v_n FROM public.estoque_saida;
  PERFORM public.estoque_classificar_saida(B, UB, 'MX-001', 'ESTOQUE', pg_temp.item(B, 'MERCADORIA MB FICTICIA'), 'MB');
  BEGIN PERFORM public.estoque_registrar_saida(B, UB, (SELECT id FROM public.sped_nota_saida WHERE tenant_id = A AND numero = '201'), pg_temp.it(9, 'MX-001', '2026-11-20', 1, 'UN', 1));
  EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM = 'nota de saida nao encontrada nesta empresa' THEN v_ok := v_ok + 1; END IF; END;
  BEGIN PERFORM public.estoque_classificar_saida(B, UB, 'ROUBO', 'ESTOQUE', pg_temp.item(A, 'MERCADORIA MX FICTICIA'), 'x');
  EXCEPTION WHEN foreign_key_violation THEN v_ok := v_ok + 1; END;
  BEGIN INSERT INTO public.estoque_saida (tenant_id, nota_saida_id, n_item, codigo, classe, data, quantidade_comercial, unidade_comercial)
    VALUES (B, (SELECT id FROM public.sped_nota_saida WHERE tenant_id = A AND numero = '201'), 9, 'X', 'OBRA', '2026-11-20', 1, 'UN');
  EXCEPTION WHEN foreign_key_violation THEN v_ok := v_ok + 1; END;
  IF v_ok = 3 AND (SELECT count(*) FROM public.estoque_saida) = v_n
     AND (SELECT count(*) FROM public.estoque_saida WHERE item_id = pg_temp.item(A, 'MERCADORIA MX FICTICIA') AND tenant_id = B) = 0
  THEN RAISE NOTICE 'ok: caso 10 — outro tenant nao baixa: a nota, o item e a saida de A nao se misturam com B (42501 e as FKs compostas)';
  ELSE RAISE EXCEPTION 'FALHOU caso 10: % de 3', v_ok; END IF;
END $c$;

-- CASO 11: o mesmo item da mesma nota nao entra duas vezes (UNIQUE tenant + nota + nItem)
DO $c$ DECLARE A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; BEGIN
  BEGIN
    PERFORM public.estoque_registrar_saida(A, 'a0000000-0000-0000-0000-000000000001', (SELECT id FROM public.sped_nota_saida WHERE tenant_id = A AND numero = '201'),
       pg_temp.it(3, 'FRETE', '2026-11-20', 1, 'SV', NULL));
    RAISE EXCEPTION 'FALHOU caso 11: o item entrou duas vezes';
  EXCEPTION WHEN unique_violation THEN
    IF SQLERRM LIKE '%estoque_saida_um_por_item%' THEN RAISE NOTICE 'ok: caso 11 — o mesmo item da mesma nota e recusado na segunda vez';
    ELSE RAISE EXCEPTION 'FALHOU caso 11: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 12: o estorno da saida baixada (a nota cancelada): uma vez, nunca antes da saida, com motivo; a classe OBRA nao tem o que estornar
DO $c$ DECLARE A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; UA uuid := 'a0000000-0000-0000-0000-000000000001'; v_s uuid; v_obra uuid; r jsonb; v_ok int := 0; BEGIN
  SELECT id INTO v_s FROM public.estoque_saida WHERE tenant_id = A AND codigo = 'MX-001' AND classe = 'ESTOQUE';
  SELECT id INTO v_obra FROM public.estoque_saida WHERE tenant_id = A AND classe = 'OBRA';
  BEGIN PERFORM public.estoque_estornar_saida(A, UA, v_s, '2026-11-19', 'nota cancelada'); EXCEPTION WHEN invalid_parameter_value THEN v_ok := v_ok + 1; END;
  BEGIN PERFORM public.estoque_estornar_saida(A, UA, v_s, '2026-11-28', ' '); EXCEPTION WHEN invalid_parameter_value THEN v_ok := v_ok + 1; END;
  BEGIN PERFORM public.estoque_estornar_saida(A, UA, v_obra, '2026-11-28', 'nota cancelada'); EXCEPTION WHEN invalid_parameter_value THEN v_ok := v_ok + 1; END;
  BEGIN PERFORM public.estoque_estornar_saida('14363adf-857e-48fe-9b18-1bceb7856ee9', 'b0000000-0000-0000-0000-000000000001', v_s, '2026-11-28', 'nota cancelada');
  EXCEPTION WHEN insufficient_privilege THEN v_ok := v_ok + 1; END;
  r := public.estoque_estornar_saida(A, UA, v_s, '2026-11-26', 'nota cancelada na SEFAZ');
  BEGIN PERFORM public.estoque_estornar_saida(A, UA, v_s, '2026-11-29', 'de novo'); EXCEPTION WHEN unique_violation THEN v_ok := v_ok + 1; END;
  -- o estorno volta ao saldo: 6 + 12 = 18 disponiveis em 27/11, e a saida de 16 cabe
  PERFORM public.estoque_registrar_saida(A, UA, (SELECT id FROM public.sped_nota_saida WHERE tenant_id = A AND numero = '202'), pg_temp.it(2, 'MX-001', '2026-11-27', 16, 'UN', 1));
  IF v_ok = 5 AND (r ->> 'quantidade')::numeric = 12 AND (SELECT count(*) FROM public.estoque_saida_estorno WHERE tenant_id = A) = 1
     AND (SELECT item_id FROM public.estoque_saida_estorno WHERE tenant_id = A) = pg_temp.item(A, 'MERCADORIA MX FICTICIA')
     AND (SELECT count(*) FROM public.estoque_saida WHERE tenant_id = A AND data = '2026-11-27' AND quantidade = 16) = 1
  THEN RAISE NOTICE 'ok: caso 12 — o estorno devolve os 12 UN ao saldo (uma vez, com motivo, nunca antes da saida, so da empresa): a saida de 16 em 27/11 cabe; a classe OBRA nao tem estorno';
  ELSE RAISE EXCEPTION 'FALHOU caso 12: recusas % de 5, %', v_ok, r; END IF;
END $c$;

-- CASO 13: o fechamento de novembro conta e soma as saidas: sem elas na contagem (40001) ou no saldo (22023) e recusado; com elas, MX = 2
-- (20 de entrada - 12 da NF 201 - 2 da NF 204 + 12 do estorno - 16 da NF 202): a base do K200/H010 reflete a saida
DO $c$ DECLARE A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; UA uuid := 'a0000000-0000-0000-0000-000000000001'; v_ok int := 0; r jsonb; BEGIN
  BEGIN PERFORM public.estoque_fechar_mes(A, UA, '2026-11-01', pg_temp.contagem(A, '2026-11-30', false), pg_temp.saldos(A, '2026-11-30', true));
  EXCEPTION WHEN serialization_failure THEN v_ok := v_ok + 1; END;
  BEGIN PERFORM public.estoque_fechar_mes(A, UA, '2026-11-01', pg_temp.contagem(A, '2026-11-30', true), pg_temp.saldos(A, '2026-11-30', false));
  EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM LIKE 'o saldo enviado difere da soma dos movimentos: %' THEN v_ok := v_ok + 1; END IF; END;
  r := public.estoque_fechar_mes(A, UA, '2026-11-01', pg_temp.contagem(A, '2026-11-30', true), pg_temp.saldos(A, '2026-11-30', true));
  IF v_ok = 2 AND (r ->> 'movimentos')::int = pg_temp.contagem(A, '2026-11-30', false) + 4
     AND (SELECT s.quantidade FROM public.estoque_fechamento_saldo s JOIN public.estoque_fechamento f ON f.id = s.fechamento_id
           WHERE f.tenant_id = A AND f.competencia = '2026-11-01' AND s.item_id = pg_temp.item(A, 'MERCADORIA MX FICTICIA')) = 2
  THEN RAISE NOTICE 'ok: caso 13 — o fechamento de novembro conta (4 fatos de saida) e soma as saidas: MX congelado em 2 (o K200/H010 reflete a NF de saida)';
  ELSE RAISE EXCEPTION 'FALHOU caso 13: % de 2, %', v_ok, r; END IF;
END $c$;

-- CASO 14: imutavel: o service_role nao altera nem apaga a saida ou o estorno, e no vinculo so muda a classe, o item e quem/quando
DO $c$ DECLARE v_ok int := 0; BEGIN
  BEGIN UPDATE public.estoque_saida SET quantidade = 1; EXCEPTION WHEN insufficient_privilege THEN v_ok := v_ok + 1; END;
  BEGIN DELETE FROM public.estoque_saida; EXCEPTION WHEN insufficient_privilege THEN v_ok := v_ok + 1; END;
  BEGIN UPDATE public.estoque_saida_estorno SET quantidade = 1; EXCEPTION WHEN insufficient_privilege THEN v_ok := v_ok + 1; END;
  BEGIN DELETE FROM public.estoque_saida_estorno; EXCEPTION WHEN insufficient_privilege THEN v_ok := v_ok + 1; END;
  BEGIN UPDATE public.estoque_saida_vinculo SET codigo = 'OUTRO'; EXCEPTION WHEN insufficient_privilege THEN v_ok := v_ok + 1; END;
  BEGIN DELETE FROM public.estoque_saida_vinculo; EXCEPTION WHEN insufficient_privilege THEN v_ok := v_ok + 1; END;
  IF v_ok = 6 THEN RAISE NOTICE 'ok: caso 14 — a saida e o estorno sao imutaveis; o vinculo so muda na classe e no item';
  ELSE RAISE EXCEPTION 'FALHOU caso 14: % de 6', v_ok; END IF;
END $c$;

RESET ROLE;

-- CASO 15: nada a anon/authenticated (nem SELECT direto nem as funcoes)
DO $c$ DECLARE v_t text; v_ok int := 0; BEGIN
  FOREACH v_t IN ARRAY ARRAY['estoque_saida_vinculo', 'estoque_saida', 'estoque_saida_estorno'] LOOP
    IF NOT has_table_privilege('anon', 'public.' || v_t, 'SELECT') AND NOT has_table_privilege('authenticated', 'public.' || v_t, 'SELECT')
       AND NOT has_table_privilege('authenticated', 'public.' || v_t, 'INSERT') THEN v_ok := v_ok + 1; END IF;
  END LOOP;
  IF NOT has_function_privilege('authenticated', 'public.estoque_registrar_saida(uuid, uuid, uuid, jsonb)', 'EXECUTE')
     AND NOT has_function_privilege('anon', 'public.estoque_estornar_saida(uuid, uuid, uuid, date, text)', 'EXECUTE')
     AND NOT has_function_privilege('authenticated', 'public.estoque_classificar_saida(uuid, uuid, text, text, uuid, text)', 'EXECUTE') THEN v_ok := v_ok + 1; END IF;
  IF v_ok = 4 THEN RAISE NOTICE 'ok: caso 15 — nada das saidas no estoque e aberto a anon/authenticated';
  ELSE RAISE EXCEPTION 'FALHOU caso 15: % de 4', v_ok; END IF;
END $c$;
