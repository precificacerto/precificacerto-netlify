-- Os casos do harness da 20261231000200 (a nota de saida nao move o estoque; dono do produto, 31/12/2026), sobre a base com a pilha ate a
-- 20261231000100 e esta migracao aplicada DUAS vezes. Cada caso: NOTICE 'ok: ...' ou EXCEPTION 'FALHOU ...'. Quem chama em producao e a rota,
-- pelo service_role. A = 20e08592... (CNPJ 11222333000181), usuario a...01 admin de A. Novembro de 2026 ja terminou.

CREATE OR REPLACE FUNCTION pg_temp.item(p_tenant uuid, p_desc text) RETURNS uuid LANGUAGE sql AS
$$ SELECT id FROM public.estoque_item WHERE tenant_id = p_tenant AND descricao = p_desc $$;
CREATE OR REPLACE FUNCTION pg_temp.saldo(p_tenant uuid, p_item uuid) RETURNS numeric LANGUAGE sql AS $$
  SELECT coalesce(sum(CASE WHEN tipo IN ('ENTRADA', 'AJUSTE_ENTRADA', 'ESTORNO') THEN quantidade ELSE -quantidade END), 0)
    FROM public.estoque_movimento WHERE tenant_id = p_tenant AND item_id = p_item $$;
-- o que o servidor envia ao fechar: so a estoque_movimento (a leitura do estoque nao le saidas)
CREATE OR REPLACE FUNCTION pg_temp.saldos(p_tenant uuid, p_fim date) RETURNS jsonb LANGUAGE sql AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('item_id', item_id, 'quantidade', q, 'valor', 0, 'custo_unitario', NULL)), '[]'::jsonb) FROM (
    SELECT item_id, sum(CASE WHEN tipo IN ('ENTRADA', 'AJUSTE_ENTRADA', 'ESTORNO') THEN quantidade ELSE -quantidade END) AS q
      FROM public.estoque_movimento WHERE tenant_id = p_tenant AND data <= p_fim GROUP BY item_id) s $$;

SET ROLE service_role;

-- O CENARIO: a mercadoria MX (10 UN em 01/11) e o componente KIT (5 UN em 01/11), baixado 2 na finalizacao da obra da venda e...01 em 12/11;
-- a NF-e de saida 501 de 20/11 (a que, no desenho do #648, baixaria a MX).
DO $p$ DECLARE v_mx uuid; v_kit uuid; x text;
  A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; UA uuid := 'a0000000-0000-0000-0000-000000000001';
BEGIN
  INSERT INTO public.estoque_item (tenant_id, descricao, unidade_estoque) VALUES (A, 'MERCADORIA MX FICTICIA', 'UN') RETURNING id INTO v_mx;
  INSERT INTO public.estoque_item (tenant_id, descricao, unidade_estoque) VALUES (A, 'COMPONENTE KIT FICTICIO', 'UN') RETURNING id INTO v_kit;
  PERFORM public.estoque_ajustar(A, UA, v_mx, '2026-11-01', 'AJUSTE_ENTRADA', 10, 100, 'inventario inicial');
  PERFORM public.estoque_ajustar(A, UA, v_kit, '2026-11-01', 'AJUSTE_ENTRADA', 5, 50, 'inventario inicial');
  PERFORM public.estoque_finalizar_obra(A, UA, 'e0000000-0000-0000-0000-000000000001', '2026-11-12 10:00-03', '2026-11-12', '[]'::jsonb,
    jsonb_build_array(jsonb_build_object('item_id', v_kit, 'quantidade', 2)), '[]'::jsonb);
  x := '<nfeProc><NFe><infNFe Id="NFe35261111222333000181550010000005011000005010">saída fictícia 501</infNFe></NFe></nfeProc>';
  INSERT INTO public.sped_nota_saida (tenant_id, chave, numero, serie, emitida_em, competencia, valor_total, sha256, conteudo, bytes, criado_por)
    VALUES (A, '35261111222333000181550010000005011000005010', '501', '1', '2026-11-20', '2026-11-01', 100,
            encode(sha256(convert_to(x, 'UTF8')), 'hex'), x, octet_length(convert_to(x, 'UTF8')), NULL);
END $p$;

-- CASO 1: a NF-e de saida importada nao move o estoque: nenhum movimento novo, o saldo da MX continua 10
DO $c$ DECLARE A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; BEGIN
  IF (SELECT count(*) FROM public.sped_nota_saida WHERE tenant_id = A) = 1
     AND (SELECT count(*) FROM public.estoque_movimento WHERE tenant_id = A) = 3
     AND pg_temp.saldo(A, pg_temp.item(A, 'MERCADORIA MX FICTICIA')) = 10
     AND (SELECT count(*) FROM public.estoque_saida) = 0
  THEN RAISE NOTICE 'ok: caso 1 — a NF-e de saida guardada nao move o estoque (3 movimentos: 2 entradas e a baixa da obra; MX continua 10)';
  ELSE RAISE EXCEPTION 'FALHOU caso 1: movimentos %, MX %', (SELECT count(*) FROM public.estoque_movimento), pg_temp.saldo(A, pg_temp.item(A, 'MERCADORIA MX FICTICIA')); END IF;
END $c$;

-- CASO 2: gravar na estoque_saida (uma linha valida, da nota da propria empresa) e recusado com a frase da decisao
DO $c$ DECLARE A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; BEGIN
  INSERT INTO public.estoque_saida (tenant_id, nota_saida_id, n_item, codigo, classe, item_id, data, quantidade_comercial, unidade_comercial, fator_conversao, quantidade)
    VALUES (A, (SELECT id FROM public.sped_nota_saida WHERE tenant_id = A), 1, 'MX-001', 'ESTOQUE', pg_temp.item(A, 'MERCADORIA MX FICTICIA'), '2026-11-20', 2, 'UN', 1, 2);
  RAISE EXCEPTION 'FALHOU caso 2: a saida entrou';
EXCEPTION WHEN feature_not_supported THEN
  IF SQLERRM = 'a nota de saída não move o estoque (decisão do dono, 31/12/2026)' AND (SELECT count(*) FROM public.estoque_saida) = 0
  THEN RAISE NOTICE 'ok: caso 2 — gravar na estoque_saida e recusado com a frase da decisao do dono';
  ELSE RAISE EXCEPTION 'FALHOU caso 2: %', SQLERRM; END IF;
END $c$;

-- CASO 3: o vinculo (a classificacao) e o estorno tambem recusam, com a mesma frase
DO $c$ DECLARE A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; v_ok int := 0; BEGIN
  BEGIN INSERT INTO public.estoque_saida_vinculo (tenant_id, codigo, classe, item_id) VALUES (A, 'MX-001', 'ESTOQUE', pg_temp.item(A, 'MERCADORIA MX FICTICIA'));
  EXCEPTION WHEN feature_not_supported THEN IF SQLERRM = 'a nota de saída não move o estoque (decisão do dono, 31/12/2026)' THEN v_ok := v_ok + 1; END IF; END;
  BEGIN INSERT INTO public.estoque_saida_estorno (tenant_id, saida_id, item_id, data, quantidade, motivo)
    VALUES (A, gen_random_uuid(), pg_temp.item(A, 'MERCADORIA MX FICTICIA'), '2026-11-21', 1, 'nota cancelada');
  EXCEPTION WHEN feature_not_supported THEN IF SQLERRM = 'a nota de saída não move o estoque (decisão do dono, 31/12/2026)' THEN v_ok := v_ok + 1; END IF; END;
  IF v_ok = 2 AND (SELECT count(*) FROM public.estoque_saida_vinculo) + (SELECT count(*) FROM public.estoque_saida_estorno) = 0
  THEN RAISE NOTICE 'ok: caso 3 — o vinculo e o estorno recusam com a mesma frase';
  ELSE RAISE EXCEPTION 'FALHOU caso 3: % recusa(s) nomeada(s)', v_ok; END IF;
END $c$;

-- CASO 4: as funcoes da baixa pela nota nao executam para o service_role (permissao negada, 42501)
DO $c$ DECLARE A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; UA uuid := 'a0000000-0000-0000-0000-000000000001'; v_ok int := 0; BEGIN
  BEGIN PERFORM public.estoque_classificar_saida(A, UA, 'MX-001', 'ESTOQUE', pg_temp.item(A, 'MERCADORIA MX FICTICIA'), 'MX');
  EXCEPTION WHEN insufficient_privilege THEN v_ok := v_ok + 1; END;
  BEGIN PERFORM public.estoque_registrar_saida(A, UA, (SELECT id FROM public.sped_nota_saida WHERE tenant_id = A),
    jsonb_build_object('n_item', 1, 'codigo', 'MX-001', 'data', '2026-11-20', 'quantidade_comercial', 2, 'unidade_comercial', 'UN', 'fator', 1));
  EXCEPTION WHEN insufficient_privilege THEN v_ok := v_ok + 1; END;
  BEGIN PERFORM public.estoque_estornar_saida(A, UA, gen_random_uuid(), '2026-11-21', 'nota cancelada');
  EXCEPTION WHEN insufficient_privilege THEN v_ok := v_ok + 1; END;
  IF v_ok = 3 THEN RAISE NOTICE 'ok: caso 4 — as tres funcoes da baixa pela nota negam o EXECUTE ao service_role';
  ELSE RAISE EXCEPTION 'FALHOU caso 4: % de 3 negadas', v_ok; END IF;
END $c$;

-- CASO 5: a finalizacao da obra continua baixando (o KIT: 5 - 2 = 3; uma baixa, um movimento BAIXA)
DO $c$ DECLARE A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; BEGIN
  IF pg_temp.saldo(A, pg_temp.item(A, 'COMPONENTE KIT FICTICIO')) = 3
     AND (SELECT count(*) FROM public.estoque_baixa WHERE tenant_id = A AND estornada_em IS NULL) = 1
     AND (SELECT count(*) FROM public.estoque_movimento WHERE tenant_id = A AND tipo = 'BAIXA') = 1
  THEN RAISE NOTICE 'ok: caso 5 — a finalizacao da obra continua baixando (KIT 3)';
  ELSE RAISE EXCEPTION 'FALHOU caso 5: KIT %', pg_temp.saldo(A, pg_temp.item(A, 'COMPONENTE KIT FICTICIO')); END IF;
END $c$;

-- CASO 6: o fechamento NAO le as saidas: uma linha posta a forca na estoque_saida (o gatilho desligado so aqui, como postgres) nao entra na
-- contagem nem no saldo; o saldo congelado de novembro e o da estoque_movimento (MX 10, KIT 3 = o K200 depois da finalizacao da obra)
RESET ROLE;
ALTER TABLE public.estoque_saida DISABLE TRIGGER estoque_saida_bloqueada;
INSERT INTO public.estoque_saida (tenant_id, nota_saida_id, n_item, codigo, classe, item_id, data, quantidade_comercial, unidade_comercial, fator_conversao, quantidade)
  SELECT '20e08592-f957-4e72-b7eb-251387e34eb9', id, 1, 'MX-001', 'ESTOQUE', pg_temp.item(tenant_id, 'MERCADORIA MX FICTICIA'), '2026-11-20', 2, 'UN', 1, 2
    FROM public.sped_nota_saida WHERE numero = '501';
ALTER TABLE public.estoque_saida ENABLE TRIGGER estoque_saida_bloqueada;
SET ROLE service_role;
DO $c$ DECLARE A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; UA uuid := 'a0000000-0000-0000-0000-000000000001'; r jsonb; BEGIN
  r := public.estoque_fechar_mes(A, UA, '2026-11-01', (SELECT count(*)::int FROM public.estoque_movimento WHERE tenant_id = A AND data <= '2026-11-30'), pg_temp.saldos(A, '2026-11-30'));
  IF (r ->> 'movimentos')::int = 3 AND (r ->> 'itens')::int = 2
     AND (SELECT quantidade FROM public.estoque_fechamento_saldo WHERE item_id = pg_temp.item(A, 'MERCADORIA MX FICTICIA')) = 10
     AND (SELECT quantidade FROM public.estoque_fechamento_saldo WHERE item_id = pg_temp.item(A, 'COMPONENTE KIT FICTICIO')) = 3
  THEN RAISE NOTICE 'ok: caso 6 — o fechamento conta 3 movimentos e congela MX 10 e KIT 3: as saidas nao entram (com o corpo do #648 seria 40001)';
  ELSE RAISE EXCEPTION 'FALHOU caso 6: %', r; END IF;
END $c$;

-- CASO 7: nada a anon/authenticated nas tabelas bloqueadas nem na funcao do gatilho
RESET ROLE;
DO $c$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.role_table_grants WHERE table_schema = 'public' AND table_name LIKE 'estoque\_saida%' AND grantee IN ('anon', 'authenticated', 'PUBLIC'))
     AND NOT has_function_privilege('authenticated', 'public.estoque_saida_recusar_gravacao()', 'EXECUTE')
     AND NOT has_function_privilege('anon', 'public.estoque_saida_recusar_gravacao()', 'EXECUTE')
  THEN RAISE NOTICE 'ok: caso 7 — nada a anon/authenticated nas tres tabelas nem na funcao do gatilho';
  ELSE RAISE EXCEPTION 'FALHOU caso 7'; END IF;
END $c$;
