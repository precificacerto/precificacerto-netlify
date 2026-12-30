-- Os casos do harness da 20261231000500 (os itens reprecificados e a nota por cliente e familia; dono do produto, 30/12/2026), sobre a base com
-- a pilha ate a 20261231000300 e esta migracao aplicada DUAS vezes. Cada caso: NOTICE 'ok: ...' ou EXCEPTION 'FALHOU ...'. Quem grava em producao
-- e a rota, pelo service_role. A = 20e08592... (usuario a...01, clientes Sergio c1..a e Marta c2..a), B = 14363adf... (usuario b...01). Ficticio.

CREATE OR REPLACE FUNCTION pg_temp.item(p_tenant uuid, p_venda uuid, p_item uuid, p_chave text, p_n int, p_origem text DEFAULT 'LINHA') RETURNS void LANGUAGE sql AS $$
  INSERT INTO public.sale_item_reprecificado (tenant_id, sale_id, sale_item_id, chave, n_item_ped, familia_ordem, familia_codigo, familia_descricao, item_ordem,
     codigo, descricao, quantidade, unidade, valor_unitario, valor_total, valor_total_com_por_fora, origem, servico, avisos, tributos_por_dentro, tributos_por_fora, valor_por_fora)
  VALUES (p_tenant, p_venda, p_item, p_chave, p_n, 1, 'IA-7', 'Esquadrias de aluminio', CASE WHEN p_origem = 'PRECIFICACAO' THEN p_n END,
     'IA-7-' || p_n, 'Item ' || p_n, 1, 'UN', 1000, 1000, 1100, p_origem, false, '[]',
     '[{"type":"ICMS","base":1000,"rate_pct":0.17,"amount":170}]', '[{"type":"IPI","base":null,"rate_pct":null,"amount":100}]', 100) $$;
CREATE TEMP TABLE caixa_antes AS SELECT (SELECT count(*) FROM public.sales) AS vendas, (SELECT count(*) FROM public.sale_items) AS itens;
GRANT SELECT ON caixa_antes TO PUBLIC;

SET ROLE service_role;

-- CASO 1: os itens reprecificados da venda de A entram (dois da familia IA-7), pelo service_role
DO $c$ DECLARE A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; BEGIN
  PERFORM pg_temp.item(A, 'f0000000-0000-0000-0000-00000000000a', 'e1000000-0000-0000-0000-00000000000a', 'e1000000-0000-0000-0000-00000000000a-i1', 1, 'PRECIFICACAO');
  PERFORM pg_temp.item(A, 'f0000000-0000-0000-0000-00000000000a', 'e1000000-0000-0000-0000-00000000000a', 'e1000000-0000-0000-0000-00000000000a-i2', 2, 'PRECIFICACAO');
  IF (SELECT count(*) FROM public.sale_item_reprecificado WHERE sale_id = 'f0000000-0000-0000-0000-00000000000a') = 2 THEN RAISE NOTICE 'ok: caso 1 — os itens reprecificados da venda de A entram pelo service_role';
  ELSE RAISE EXCEPTION 'FALHOU caso 1'; END IF;
END $c$;

-- CASO 2: com a venda de B no tenant de A e recusado (22023), e nada entra
DO $c$ BEGIN
  BEGIN
    PERFORM pg_temp.item('20e08592-f957-4e72-b7eb-251387e34eb9', 'f0000000-0000-0000-0000-00000000000b', 'e1000000-0000-0000-0000-00000000000b', 'x1', 1);
    RAISE EXCEPTION 'FALHOU caso 2: entrou';
  EXCEPTION WHEN sqlstate '22023' THEN
    IF SQLERRM LIKE '%nao e desta empresa%' AND (SELECT count(*) FROM public.sale_item_reprecificado WHERE sale_id = 'f0000000-0000-0000-0000-00000000000b') = 0 THEN
      RAISE NOTICE 'ok: caso 2 — a venda de B no tenant de A e recusada (%)', SQLERRM;
    ELSE RAISE EXCEPTION 'FALHOU caso 2: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 3: o item de outra venda e recusado (22023)
DO $c$ BEGIN
  BEGIN
    PERFORM pg_temp.item('20e08592-f957-4e72-b7eb-251387e34eb9', 'f0000000-0000-0000-0000-00000000000a', 'e3000000-0000-0000-0000-00000000000a', 'x2', 3);
    RAISE EXCEPTION 'FALHOU caso 3: entrou';
  EXCEPTION WHEN sqlstate '22023' THEN
    IF SQLERRM LIKE '%nao e da venda%' THEN RAISE NOTICE 'ok: caso 3 — o item de outra venda e recusado (%)', SQLERRM; ELSE RAISE EXCEPTION 'FALHOU caso 3: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 4: a mesma chave de novo na mesma venda e recusada (o UNIQUE: gravar duas vezes nao duplica)
DO $c$ BEGIN
  BEGIN
    PERFORM pg_temp.item('20e08592-f957-4e72-b7eb-251387e34eb9', 'f0000000-0000-0000-0000-00000000000a', 'e1000000-0000-0000-0000-00000000000a', 'e1000000-0000-0000-0000-00000000000a-i1', 1, 'PRECIFICACAO');
    RAISE EXCEPTION 'FALHOU caso 4: duplicou';
  EXCEPTION WHEN unique_violation THEN RAISE NOTICE 'ok: caso 4 — a mesma chave na mesma venda e recusada pelo UNIQUE (gravar de novo nao duplica)';
  END;
END $c$;

-- CASO 5: FATO HISTORICO — o service_role nao altera nem apaga (sem o privilegio), e nem o dono altera (o gatilho recusa)
DO $c$ DECLARE n int := 0; BEGIN
  BEGIN UPDATE public.sale_item_reprecificado SET valor_total = 1; EXCEPTION WHEN insufficient_privilege THEN n := n + 1; END;
  BEGIN DELETE FROM public.sale_item_reprecificado; EXCEPTION WHEN insufficient_privilege THEN n := n + 1; END;
  RESET ROLE;
  BEGIN UPDATE public.sale_item_reprecificado SET valor_total = 1 WHERE chave LIKE '%-i1'; EXCEPTION WHEN sqlstate '42501' THEN IF SQLERRM LIKE '%fato historico%' THEN n := n + 1; END IF; END;
  SET ROLE service_role;
  IF n = 3 AND (SELECT valor_total FROM public.sale_item_reprecificado WHERE chave LIKE '%-i1') = 1000 THEN RAISE NOTICE 'ok: caso 5 — fato historico: o service_role nao altera nem apaga, e o gatilho recusa a alteracao ate do dono';
  ELSE RAISE EXCEPTION 'FALHOU caso 5: % de 3 recusas', n; END IF;
END $c$;

-- CASO 6: as CHECKs: origem fora da lista, item da Precificacao sem ordem, total com mais de 2 casas
DO $c$ DECLARE n int := 0; A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; BEGIN
  BEGIN PERFORM pg_temp.item(A, 'f0000000-0000-0000-0000-00000000000a', 'e2000000-0000-0000-0000-00000000000a', 'y1', 5, 'OUTRA'); EXCEPTION WHEN check_violation THEN n := n + 1; END;
  BEGIN INSERT INTO public.sale_item_reprecificado (tenant_id, sale_id, sale_item_id, chave, n_item_ped, familia_ordem, familia_descricao, descricao, quantidade, valor_unitario, valor_total, valor_total_com_por_fora, origem, servico, avisos)
        VALUES (A, 'f0000000-0000-0000-0000-00000000000a', 'e2000000-0000-0000-0000-00000000000a', 'y2', 6, 2, 'PVC', 'x', 1, 1, 1, 1, 'PRECIFICACAO', false, '[]'); EXCEPTION WHEN check_violation THEN n := n + 1; END;
  BEGIN INSERT INTO public.sale_item_reprecificado (tenant_id, sale_id, sale_item_id, chave, n_item_ped, familia_ordem, familia_descricao, descricao, quantidade, valor_unitario, valor_total, valor_total_com_por_fora, origem, servico, avisos)
        VALUES (A, 'f0000000-0000-0000-0000-00000000000a', 'e2000000-0000-0000-0000-00000000000a', 'y3', 7, 2, 'PVC', 'x', 1, 1, 1.001, 1, 'LINHA', false, '[]'); EXCEPTION WHEN check_violation THEN n := n + 1; END;
  IF n = 3 THEN RAISE NOTICE 'ok: caso 6 — as CHECKs recusam a origem fora da lista, o item da Precificacao sem ordem e o total com mais de 2 casas';
  ELSE RAISE EXCEPTION 'FALHOU caso 6: % de 3', n; END IF;
END $c$;

-- CASO 7: a nota por cliente (SELECAO) com dois pedidos do Sergio entra; com o pedido da Marta junto, e recusada
DO $c$ DECLARE A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; v uuid; BEGIN
  INSERT INTO public.fiscal_nfe_rascunho (tenant_id, origem, customer_id, vendas, situacao, dados, escolhas, pendencias)
    VALUES (A, 'SELECAO', 'c1000000-0000-0000-0000-00000000000a', ARRAY['f0000000-0000-0000-0000-00000000000a', 'f1000000-0000-0000-0000-00000000000a']::uuid[], 'RASCUNHO', '{}', '{}', '[]') RETURNING id INTO v;
  BEGIN
    UPDATE public.fiscal_nfe_rascunho SET vendas = vendas || 'f2000000-0000-0000-0000-00000000000a'::uuid WHERE id = v;
    RAISE EXCEPTION 'FALHOU caso 7: juntou o pedido de outro cliente';
  EXCEPTION WHEN sqlstate '22023' THEN
    IF SQLERRM LIKE '%nao e do cliente da nota%' AND (SELECT cardinality(vendas) FROM public.fiscal_nfe_rascunho WHERE id = v) = 2 THEN
      RAISE NOTICE 'ok: caso 7 — a nota do Sergio junta os dois pedidos dele, e o da Marta e recusado (%)', SQLERRM;
    ELSE RAISE EXCEPTION 'FALHOU caso 7: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 8: o cliente de B na nota de A e recusado; a venda de B na lista de A tambem
DO $c$ DECLARE n int := 0; A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; BEGIN
  BEGIN INSERT INTO public.fiscal_nfe_rascunho (tenant_id, origem, customer_id, situacao, dados, escolhas, pendencias) VALUES (A, 'MANUAL', 'c1000000-0000-0000-0000-00000000000b', 'RASCUNHO', '{}', '{}', '[]');
  EXCEPTION WHEN sqlstate '22023' THEN IF SQLERRM LIKE '%cliente%nao e desta empresa%' THEN n := n + 1; END IF; END;
  BEGIN INSERT INTO public.fiscal_nfe_rascunho (tenant_id, origem, customer_id, vendas, situacao, dados, escolhas, pendencias) VALUES (A, 'SELECAO', 'c1000000-0000-0000-0000-00000000000a', ARRAY['f0000000-0000-0000-0000-00000000000b']::uuid[], 'RASCUNHO', '{}', '{}', '[]');
  EXCEPTION WHEN sqlstate '22023' THEN n := n + 1; END;
  IF n = 2 THEN RAISE NOTICE 'ok: caso 8 — o cliente de B e a venda de B nao entram numa nota de A';
  ELSE RAISE EXCEPTION 'FALHOU caso 8: % de 2', n; END IF;
END $c$;

-- CASO 9: a origem e o cliente da nota nao trocam
DO $c$ DECLARE n int := 0; v uuid; BEGIN
  SELECT id INTO v FROM public.fiscal_nfe_rascunho WHERE origem = 'SELECAO' LIMIT 1;
  BEGIN UPDATE public.fiscal_nfe_rascunho SET origem = 'MANUAL', vendas = '{}' WHERE id = v; EXCEPTION WHEN sqlstate '42501' THEN n := n + 1; END;
  BEGIN UPDATE public.fiscal_nfe_rascunho SET customer_id = 'c2000000-0000-0000-0000-00000000000a', vendas = '{}' WHERE id = v; EXCEPTION WHEN sqlstate '42501' THEN n := n + 1; END;
  IF n = 2 THEN RAISE NOTICE 'ok: caso 9 — a origem e o cliente de uma nota nao trocam';
  ELSE RAISE EXCEPTION 'FALHOU caso 9: % de 2', n; END IF;
END $c$;

-- CASO 10: a coerencia da origem: a manual com pedido e a por cliente com sale_id ou sem cliente sao recusadas pela CHECK
DO $c$ DECLARE n int := 0; A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; BEGIN
  BEGIN INSERT INTO public.fiscal_nfe_rascunho (tenant_id, origem, customer_id, vendas, situacao, dados, escolhas, pendencias) VALUES (A, 'MANUAL', 'c1000000-0000-0000-0000-00000000000a', ARRAY['f0000000-0000-0000-0000-00000000000a']::uuid[], 'RASCUNHO', '{}', '{}', '[]'); EXCEPTION WHEN check_violation THEN n := n + 1; END;
  BEGIN INSERT INTO public.fiscal_nfe_rascunho (tenant_id, origem, customer_id, sale_id, situacao, dados, escolhas, pendencias) VALUES (A, 'SELECAO', 'c1000000-0000-0000-0000-00000000000a', 'f0000000-0000-0000-0000-00000000000a', 'RASCUNHO', '{}', '{}', '[]'); EXCEPTION WHEN check_violation THEN n := n + 1; END;
  BEGIN INSERT INTO public.fiscal_nfe_rascunho (tenant_id, origem, situacao, dados, escolhas, pendencias) VALUES (A, 'SELECAO', 'RASCUNHO', '{}', '{}', '[]'); EXCEPTION WHEN check_violation THEN n := n + 1; END;
  BEGIN INSERT INTO public.fiscal_nfe_rascunho (tenant_id, origem, situacao, dados, escolhas, pendencias) VALUES (A, 'OUTRA', 'RASCUNHO', '{}', '{}', '[]'); EXCEPTION WHEN check_violation THEN n := n + 1; END;
  IF n = 4 THEN RAISE NOTICE 'ok: caso 10 — a manual com pedido, a por cliente com sale_id ou sem cliente e a origem fora da lista sao recusadas';
  ELSE RAISE EXCEPTION 'FALHOU caso 10: % de 4', n; END IF;
END $c$;

-- CASO 11: a nota da venda inteira de antes (sem as colunas novas) continua entrando, com origem VENDA e nenhuma venda listada
DO $c$ DECLARE v uuid; BEGIN
  INSERT INTO public.fiscal_nfe_rascunho (tenant_id, sale_id, situacao, dados, escolhas, pendencias) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'f0000000-0000-0000-0000-00000000000a', 'RASCUNHO', '{}', '{}', '[]') RETURNING id INTO v;
  IF (SELECT origem = 'VENDA' AND cardinality(vendas) = 0 AND customer_id IS NULL FROM public.fiscal_nfe_rascunho WHERE id = v) THEN RAISE NOTICE 'ok: caso 11 — a nota da venda inteira (como a 20261231000300 a grava) entra com origem VENDA';
  ELSE RAISE EXCEPTION 'FALHOU caso 11'; END IF;
END $c$;

-- CASO 12: outro tenant nao le os itens reprecificados (pela API o authenticated nem tem SELECT; com o SELECT concedido aqui, a RLS da 0 a B e 2 a A)
RESET ROLE;
DO $c$ DECLARE nb int; na int; negado boolean := false; BEGIN
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', 'b0000000-0000-0000-0000-000000000001', true);
  BEGIN PERFORM count(*) FROM public.sale_item_reprecificado; EXCEPTION WHEN insufficient_privilege THEN negado := true; END;
  RESET ROLE;
  GRANT SELECT ON public.sale_item_reprecificado TO authenticated;
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO nb FROM public.sale_item_reprecificado;
  PERFORM set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
  SELECT count(*) INTO na FROM public.sale_item_reprecificado;
  RESET ROLE;
  REVOKE SELECT ON public.sale_item_reprecificado FROM authenticated;
  IF negado AND nb = 0 AND na = 2 THEN RAISE NOTICE 'ok: caso 12 — pela API o authenticated nao le; com o SELECT, a RLS da ao usuario de B 0 itens de A, e ao de A os 2 dele';
  ELSE RAISE EXCEPTION 'FALHOU caso 12: negado=% B=% A=%', negado, nb, na; END IF;
END $c$;

-- CASO 13: a venda e o caixa intactos (nada aqui escreve em sales/sale_items), e apagar a venda leva os itens reprecificados dela (a acao da FK)
DO $c$ BEGIN
  IF (SELECT count(*) FROM public.sales) <> (SELECT vendas FROM caixa_antes) OR (SELECT count(*) FROM public.sale_items) <> (SELECT itens FROM caixa_antes) THEN RAISE EXCEPTION 'FALHOU caso 13: a venda mudou'; END IF;
  DELETE FROM public.sale_items WHERE sale_id = 'f0000000-0000-0000-0000-00000000000a';
  IF (SELECT count(*) FROM public.sale_item_reprecificado WHERE sale_id = 'f0000000-0000-0000-0000-00000000000a') = 0 THEN RAISE NOTICE 'ok: caso 13 — a venda e os itens ficam intactos; apagar o item da venda leva o reprecificado dele (ON DELETE CASCADE)';
  ELSE RAISE EXCEPTION 'FALHOU caso 13: sobrou item reprecificado'; END IF;
END $c$;
