-- Os casos do harness da 20261224000002, sobre a base com a migracao aplicada DUAS vezes. Cada caso: NOTICE 'ok: ...' ou EXCEPTION 'FALHOU ...'.

-- CASO 1: a entrada do parcelamento e boolean, nula, sem default; o orcamento de antes fica nulo e atualiza sem ela; grava verdadeiro e falso
DO $c$ BEGIN
  UPDATE public.budgets SET expiration_date = '2027-01-05' WHERE id = 'd0000000-0000-0000-0000-000000000001';
  IF (SELECT parcelamento_com_entrada FROM public.budgets WHERE id = 'd0000000-0000-0000-0000-000000000001') IS NULL
     AND (SELECT data_type || is_nullable || coalesce(column_default, '-') FROM information_schema.columns WHERE table_name = 'budgets' AND column_name = 'parcelamento_com_entrada') = 'booleanYES-'
  THEN
    UPDATE public.budgets SET parcelamento_com_entrada = true WHERE id = 'd0000000-0000-0000-0000-000000000001';
    UPDATE public.budgets SET parcelamento_com_entrada = false WHERE id = 'd0000000-0000-0000-0000-000000000001';
    RAISE NOTICE 'ok: caso 1 — a entrada e boolean nula; o orcamento de antes atualiza sem ela e grava verdadeiro e falso';
  ELSE RAISE EXCEPTION 'FALHOU caso 1'; END IF;
END $c$;

-- CASO 2: o ciclo valido — aberto sem datas, comprado com a data, recebido com as duas (no mesmo dia vale)
DO $c$ BEGIN
  INSERT INTO public.pcp_pedido_de_compra (tenant_id, sale_id, categoria_chave)
  VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'e0000000-0000-0000-0000-000000000001', 'VIDRO');
  UPDATE public.pcp_pedido_de_compra SET status = 'COMPRADO', comprado_em = '2026-12-20' WHERE categoria_chave = 'VIDRO';
  UPDATE public.pcp_pedido_de_compra SET status = 'RECEBIDO', recebido_em = '2026-12-20' WHERE categoria_chave = 'VIDRO';
  UPDATE public.pcp_pedido_de_compra SET status = 'ABERTO', comprado_em = NULL, recebido_em = NULL WHERE categoria_chave = 'VIDRO';
  IF (SELECT status FROM public.pcp_pedido_de_compra WHERE categoria_chave = 'VIDRO') = 'ABERTO'
  THEN RAISE NOTICE 'ok: caso 2 — aberto, comprado, recebido (no mesmo dia) e reaberto: o ciclo valido passa';
  ELSE RAISE EXCEPTION 'FALHOU caso 2'; END IF;
END $c$;

-- CASO 3: as datas que nao combinam com o status sao recusadas (7 de 7) e o status fora da lista tambem
DO $c$ DECLARE v_recusas int := 0; v_l text;
BEGIN
  FOREACH v_l IN ARRAY ARRAY[
    $$('ABERTO', '2026-12-20', NULL)$$, $$('ABERTO', NULL, '2026-12-20')$$, $$('COMPRADO', NULL, NULL)$$, $$('COMPRADO', '2026-12-20', '2026-12-21')$$,
    $$('RECEBIDO', '2026-12-20', NULL)$$, $$('RECEBIDO', '2026-12-20', '2026-12-19')$$, $$('PERDIDO', NULL, NULL)$$] LOOP
    BEGIN
      EXECUTE format('INSERT INTO public.pcp_pedido_de_compra (tenant_id, sale_id, categoria_chave, status, comprado_em, recebido_em) SELECT %L, %L, %L, s, c::date, r::date FROM (VALUES %s) v(s, c, r)',
        '20e08592-f957-4e72-b7eb-251387e34eb9', 'e0000000-0000-0000-0000-000000000001', 'PERFIL', v_l);
    EXCEPTION WHEN check_violation THEN v_recusas := v_recusas + 1; END;
  END LOOP;
  IF v_recusas = 7 THEN RAISE NOTICE 'ok: caso 3 — as 7 combinacoes de status e datas invalidas sao recusadas pela CHECK';
  ELSE RAISE EXCEPTION 'FALHOU caso 3: % recusas de 7', v_recusas; END IF;
END $c$;

-- CASO 4: um por (empresa, venda, categoria); a chave fora da forma e recusada
DO $c$ DECLARE v_unica boolean := false; v_forma boolean := false;
BEGIN
  BEGIN
    INSERT INTO public.pcp_pedido_de_compra (tenant_id, sale_id, categoria_chave)
    VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'e0000000-0000-0000-0000-000000000001', 'VIDRO');
  EXCEPTION WHEN unique_violation THEN v_unica := true; END;
  BEGIN
    INSERT INTO public.pcp_pedido_de_compra (tenant_id, sale_id, categoria_chave)
    VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'e0000000-0000-0000-0000-000000000001', 'vidro');
  EXCEPTION WHEN check_violation THEN v_forma := true; END;
  IF v_unica AND v_forma THEN RAISE NOTICE 'ok: caso 4 — o segundo pedido da mesma obra e categoria e a chave minuscula sao recusados';
  ELSE RAISE EXCEPTION 'FALHOU caso 4: unica=% forma=%', v_unica, v_forma; END IF;
END $c$;

-- CASO 5: authenticated nao le nem grava (o REVOKE contra o privilegio padrao); e a politica, com o SELECT emprestado a authenticated so neste
-- caso numa transacao desfeita: cada empresa le so os seus; o super admin le todos
INSERT INTO public.pcp_pedido_de_compra (tenant_id, sale_id, categoria_chave)
VALUES ('14363adf-857e-48fe-9b18-1bceb7856ee9', 'e0000000-0000-0000-0000-000000000002', 'VIDRO');
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
DO $c$ DECLARE v_le boolean := false; v_grava boolean := false;
BEGIN
  BEGIN PERFORM 1 FROM public.pcp_pedido_de_compra; EXCEPTION WHEN insufficient_privilege THEN v_le := true; END;
  BEGIN
    INSERT INTO public.pcp_pedido_de_compra (tenant_id, sale_id, categoria_chave)
    VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'e0000000-0000-0000-0000-000000000001', 'MARCO');
  EXCEPTION WHEN insufficient_privilege THEN v_grava := true; END;
  IF v_le AND v_grava THEN RAISE NOTICE 'ok: caso 5a — authenticated nao le nem grava a tabela';
  ELSE RAISE EXCEPTION 'FALHOU caso 5a: le recusado=% grava recusado=%', v_le, v_grava; END IF;
END $c$;
ROLLBACK;
BEGIN;
GRANT SELECT ON public.pcp_pedido_de_compra TO authenticated;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
DO $c$ BEGIN
  IF (SELECT count(*) FROM public.pcp_pedido_de_compra) = 1 AND (SELECT tenant_id FROM public.pcp_pedido_de_compra) = '20e08592-f957-4e72-b7eb-251387e34eb9'
  THEN RAISE NOTICE 'ok: caso 5b — com o SELECT emprestado, a empresa A le so o seu';
  ELSE RAISE EXCEPTION 'FALHOU caso 5b'; END IF;
END $c$;
SELECT set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000001', true);
DO $c$ BEGIN
  IF (SELECT count(*) FROM public.pcp_pedido_de_compra) = 2 THEN RAISE NOTICE 'ok: caso 5c — o super admin le os 2';
  ELSE RAISE EXCEPTION 'FALHOU caso 5c'; END IF;
END $c$;
ROLLBACK;

-- CASO 6: o service_role le, insere e atualiza, e nao apaga; anon nao le
SET ROLE service_role;
DO $c$ DECLARE v_apaga boolean := false;
BEGIN
  UPDATE public.pcp_pedido_de_compra SET status = 'COMPRADO', comprado_em = '2026-12-21' WHERE categoria_chave = 'VIDRO' AND tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9';
  BEGIN DELETE FROM public.pcp_pedido_de_compra; EXCEPTION WHEN insufficient_privilege THEN v_apaga := true; END;
  IF v_apaga THEN RAISE NOTICE 'ok: caso 6a — o service_role atualiza e nao apaga';
  ELSE RAISE EXCEPTION 'FALHOU caso 6a'; END IF;
END $c$;
RESET ROLE;
SET ROLE anon;
DO $c$ DECLARE v_le boolean := false;
BEGIN
  BEGIN PERFORM 1 FROM public.pcp_pedido_de_compra; EXCEPTION WHEN insufficient_privilege THEN v_le := true; END;
  IF v_le THEN RAISE NOTICE 'ok: caso 6b — anon nao le'; ELSE RAISE EXCEPTION 'FALHOU caso 6b'; END IF;
END $c$;
RESET ROLE;

-- CASO 7: a venda apagada de vez leva o pedido (CASCADE); a venda cancelada (UPDATE) nao
DO $c$ BEGIN
  UPDATE public.sales SET status = 'CANCELLED' WHERE id = 'e0000000-0000-0000-0000-000000000002';
  IF (SELECT count(*) FROM public.pcp_pedido_de_compra WHERE sale_id = 'e0000000-0000-0000-0000-000000000002') <> 1 THEN RAISE EXCEPTION 'FALHOU caso 7: cancelar levou o pedido'; END IF;
  DELETE FROM public.sales WHERE id = 'e0000000-0000-0000-0000-000000000002';
  IF (SELECT count(*) FROM public.pcp_pedido_de_compra WHERE sale_id = 'e0000000-0000-0000-0000-000000000002') = 0
  THEN RAISE NOTICE 'ok: caso 7 — a venda cancelada mantem o pedido; a apagada de vez o leva';
  ELSE RAISE EXCEPTION 'FALHOU caso 7'; END IF;
END $c$;

-- CASO 8: os dias de cotacao — integer nula; 0 e 365 entram; -1 e 366 saem; sem a compra configurada sai; a cotacao nao muda as CHECKs de antes
DO $c$ DECLARE v_recusas int := 0; v_val int;
BEGIN
  INSERT INTO public.pcp_prazo_categoria (tenant_id, categoria_chave, dias_compra_antes, dias_recebimento_antes, dias_preparo_antes, dias_cotacao)
  VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'VIDRO', 25, 10, 5, 5), ('20e08592-f957-4e72-b7eb-251387e34eb9', 'PERFIL', 50, 30, NULL, 0),
         ('20e08592-f957-4e72-b7eb-251387e34eb9', 'PORTA', 10, NULL, NULL, 365), ('20e08592-f957-4e72-b7eb-251387e34eb9', 'MARCO', NULL, 5, NULL, NULL);
  FOREACH v_val IN ARRAY ARRAY[-1, 366] LOOP
    BEGIN
      INSERT INTO public.pcp_prazo_categoria (tenant_id, categoria_chave, dias_compra_antes, dias_cotacao) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'ADICIONAL', 10, v_val);
    EXCEPTION WHEN check_violation THEN v_recusas := v_recusas + 1; END;
  END LOOP;
  BEGIN
    INSERT INTO public.pcp_prazo_categoria (tenant_id, categoria_chave, dias_recebimento_antes, dias_cotacao) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'ADICIONAL', 10, 5);
  EXCEPTION WHEN check_violation THEN v_recusas := v_recusas + 1; END;
  BEGIN
    UPDATE public.pcp_prazo_categoria SET dias_compra_antes = NULL WHERE categoria_chave = 'VIDRO';
  EXCEPTION WHEN check_violation THEN v_recusas := v_recusas + 1; END;
  IF v_recusas = 4 AND (SELECT data_type || is_nullable || coalesce(column_default, '-') FROM information_schema.columns WHERE table_name = 'pcp_prazo_categoria' AND column_name = 'dias_cotacao') = 'integerYES-'
  THEN RAISE NOTICE 'ok: caso 8 — dias de cotacao: 0 e 365 entram; -1, 366, sem compra e tirar a compra de quem tem cotacao sao recusados (4 de 4)';
  ELSE RAISE EXCEPTION 'FALHOU caso 8: % recusas de 4', v_recusas; END IF;
END $c$;

-- CASO 9: os dias de instalacao da obra — integer nula, sem default (o orcamento de antes fica nulo); 1 e 365 entram; 0, -1 e 366 saem
DO $c$ DECLARE v_recusas int := 0; v_val int; v_id uuid;
BEGIN
  SELECT id INTO v_id FROM public.budgets ORDER BY id LIMIT 1;
  IF (SELECT count(*) FROM public.budgets WHERE dias_instalacao IS NOT NULL) <> 0 THEN RAISE EXCEPTION 'FALHOU caso 9: orcamento de antes ganhou instalacao'; END IF;
  UPDATE public.budgets SET dias_instalacao = 1 WHERE id = v_id;
  UPDATE public.budgets SET dias_instalacao = 365 WHERE id = v_id;
  FOREACH v_val IN ARRAY ARRAY[0, -1, 366] LOOP
    BEGIN
      UPDATE public.budgets SET dias_instalacao = v_val WHERE id = v_id;
    EXCEPTION WHEN check_violation THEN v_recusas := v_recusas + 1; END;
  END LOOP;
  UPDATE public.budgets SET dias_instalacao = NULL WHERE id = v_id;
  IF v_recusas = 3 AND (SELECT data_type || is_nullable || coalesce(column_default, '-') FROM information_schema.columns WHERE table_name = 'budgets' AND column_name = 'dias_instalacao') = 'integerYES-'
  THEN RAISE NOTICE 'ok: caso 9 — dias de instalacao: nulo nos de antes; 1 e 365 entram; 0, -1 e 366 sao recusados (3 de 3)';
  ELSE RAISE EXCEPTION 'FALHOU caso 9: % recusas de 3', v_recusas; END IF;
END $c$;

-- CASO 10: o fim da producao manual (pcp_obra) — date nula sem default: a linha sem data e a calculada; grava, volta a nula (UPDATE, sem
-- apagar); uma por (empresa, venda); o service_role nao apaga; a venda apagada de vez leva a linha (CASCADE)
SET ROLE service_role;
DO $c$ DECLARE v_unica boolean := false; v_apaga boolean := false;
BEGIN
  INSERT INTO public.pcp_obra (tenant_id, sale_id) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'e0000000-0000-0000-0000-000000000001');
  IF (SELECT fim_producao_manual FROM public.pcp_obra WHERE sale_id = 'e0000000-0000-0000-0000-000000000001') IS NOT NULL THEN RAISE EXCEPTION 'FALHOU caso 10: nasceu com data'; END IF;
  UPDATE public.pcp_obra SET fim_producao_manual = '2027-04-07' WHERE sale_id = 'e0000000-0000-0000-0000-000000000001';
  IF (SELECT fim_producao_manual FROM public.pcp_obra WHERE sale_id = 'e0000000-0000-0000-0000-000000000001') <> '2027-04-07' THEN RAISE EXCEPTION 'FALHOU caso 10: nao gravou'; END IF;
  UPDATE public.pcp_obra SET fim_producao_manual = NULL WHERE sale_id = 'e0000000-0000-0000-0000-000000000001';
  BEGIN
    INSERT INTO public.pcp_obra (tenant_id, sale_id, fim_producao_manual) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'e0000000-0000-0000-0000-000000000001', '2027-01-01');
  EXCEPTION WHEN unique_violation THEN v_unica := true; END;
  BEGIN DELETE FROM public.pcp_obra; EXCEPTION WHEN insufficient_privilege THEN v_apaga := true; END;
  IF v_unica AND v_apaga AND (SELECT fim_producao_manual FROM public.pcp_obra WHERE sale_id = 'e0000000-0000-0000-0000-000000000001') IS NULL
     AND (SELECT data_type || is_nullable || coalesce(column_default, '-') FROM information_schema.columns WHERE table_name = 'pcp_obra' AND column_name = 'fim_producao_manual') = 'dateYES-'
  THEN RAISE NOTICE 'ok: caso 10 — o fim manual: nulo ao nascer, grava, volta a nulo; a segunda linha da obra e o DELETE do service_role sao recusados';
  ELSE RAISE EXCEPTION 'FALHOU caso 10: unica=% apaga=%', v_unica, v_apaga; END IF;
END $c$;
RESET ROLE;

-- CASO 11: a venda apagada de vez leva o fim manual (CASCADE); deixa uma linha da empresa B para o caso 12
DO $c$ BEGIN
  INSERT INTO public.sales (id, tenant_id, budget_id, status, is_active, sale_type)
  VALUES ('e0000000-0000-0000-0000-000000000003', '14363adf-857e-48fe-9b18-1bceb7856ee9', NULL, 'COMPLETED', true, 'DIRECT'),
         ('e0000000-0000-0000-0000-000000000004', '14363adf-857e-48fe-9b18-1bceb7856ee9', NULL, 'COMPLETED', true, 'DIRECT');
  INSERT INTO public.pcp_obra (tenant_id, sale_id, fim_producao_manual) VALUES
    ('14363adf-857e-48fe-9b18-1bceb7856ee9', 'e0000000-0000-0000-0000-000000000003', '2027-02-01'),
    ('14363adf-857e-48fe-9b18-1bceb7856ee9', 'e0000000-0000-0000-0000-000000000004', '2027-02-02');
  DELETE FROM public.sales WHERE id = 'e0000000-0000-0000-0000-000000000004';
  IF (SELECT count(*) FROM public.pcp_obra WHERE sale_id = 'e0000000-0000-0000-0000-000000000004') = 0
  THEN RAISE NOTICE 'ok: caso 11 — a venda apagada de vez leva o fim manual (CASCADE)';
  ELSE RAISE EXCEPTION 'FALHOU caso 11'; END IF;
END $c$;

-- CASO 12: authenticated nao le nem grava a pcp_obra; com o SELECT emprestado (transacao desfeita), a empresa A le so o seu e o super admin os 2
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
DO $c$ DECLARE v_le boolean := false; v_grava boolean := false;
BEGIN
  BEGIN PERFORM 1 FROM public.pcp_obra; EXCEPTION WHEN insufficient_privilege THEN v_le := true; END;
  BEGIN
    UPDATE public.pcp_obra SET fim_producao_manual = '2027-01-01';
  EXCEPTION WHEN insufficient_privilege THEN v_grava := true; END;
  IF v_le AND v_grava THEN RAISE NOTICE 'ok: caso 12a — authenticated nao le nem grava a pcp_obra';
  ELSE RAISE EXCEPTION 'FALHOU caso 12a: le recusado=% grava recusado=%', v_le, v_grava; END IF;
END $c$;
ROLLBACK;
BEGIN;
GRANT SELECT ON public.pcp_obra TO authenticated;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
DO $c$ BEGIN
  IF NOT ((SELECT count(*) FROM public.pcp_obra) = 1 AND (SELECT tenant_id FROM public.pcp_obra) = '20e08592-f957-4e72-b7eb-251387e34eb9') THEN RAISE EXCEPTION 'FALHOU caso 12: a empresa A le outro'; END IF;
END $c$;
SELECT set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000001', true);
DO $c$ BEGIN
  IF (SELECT count(*) FROM public.pcp_obra) = 2 THEN RAISE NOTICE 'ok: caso 12b — com o SELECT emprestado a empresa A le so o seu e o super admin os 2';
  ELSE RAISE EXCEPTION 'FALHOU caso 12b: o super admin le %', (SELECT count(*) FROM public.pcp_obra); END IF;
END $c$;
ROLLBACK;

-- CASO 13: o ADICIONAL (o item livre do pedido) — com a descricao e o limite de compra entra; o recebimento opcional; fora do ADICIONAL as
-- tres colunas nulas; a descricao vazia, so de espacos, com 501 caracteres, sem limite, e o recebimento antes da compra sao recusados (7 de 7)
DO $c$ DECLARE v_recusas int := 0; v_l text;
BEGIN
  INSERT INTO public.pcp_pedido_de_compra (tenant_id, sale_id, categoria_chave, descricao, limite_compra)
  VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'e0000000-0000-0000-0000-000000000001', 'ADICIONAL', 'Fechadura eletrônica da porta principal', '2027-01-10');
  UPDATE public.pcp_pedido_de_compra SET limite_recebimento = '2027-01-10', status = 'COMPRADO', comprado_em = '2027-01-05' WHERE categoria_chave = 'ADICIONAL';
  UPDATE public.pcp_pedido_de_compra SET descricao = repeat('x', 500) WHERE categoria_chave = 'ADICIONAL';
  FOREACH v_l IN ARRAY ARRAY[
    $$('ADICIONAL', '', '2027-01-10', NULL)$$, $$('ADICIONAL', '   ', '2027-01-10', NULL)$$, $$('ADICIONAL', repeat('x', 501), '2027-01-10', NULL)$$,
    $$('ADICIONAL', 'Item', NULL, NULL)$$, $$('ADICIONAL', 'Item', '2027-01-10', '2027-01-09')$$, $$('MARCO', 'Item', NULL, NULL)$$,
    $$('PERSIANAS', NULL, '2027-01-10', NULL)$$] LOOP
    BEGIN
      EXECUTE format('INSERT INTO public.pcp_pedido_de_compra (tenant_id, sale_id, categoria_chave, descricao, limite_compra, limite_recebimento) SELECT %L, %L, c, d, l::date, r::date FROM (VALUES %s) v(c, d, l, r)',
        '20e08592-f957-4e72-b7eb-251387e34eb9', 'e0000000-0000-0000-0000-000000000001', v_l);
    EXCEPTION WHEN check_violation THEN v_recusas := v_recusas + 1; END;
  END LOOP;
  IF v_recusas = 7 AND (SELECT data_type || is_nullable || coalesce(column_default, '-') FROM information_schema.columns WHERE table_name = 'pcp_pedido_de_compra' AND column_name = 'descricao') = 'textYES-'
     AND (SELECT count(*) FROM public.pcp_pedido_de_compra WHERE categoria_chave <> 'ADICIONAL' AND (descricao IS NOT NULL OR limite_compra IS NOT NULL OR limite_recebimento IS NOT NULL)) = 0
  THEN RAISE NOTICE 'ok: caso 13 — o ADICIONAL grava a descricao e as datas; as 7 formas invalidas sao recusadas; fora dele as tres colunas sao nulas';
  ELSE RAISE EXCEPTION 'FALHOU caso 13: % recusas de 7', v_recusas; END IF;
END $c$;

-- CASO 14: a PRODUCAO FINALIZADA (dono do produto, 27/12/2026) — timestamptz e uuid nulos sem default; o service_role finaliza e reabre (nulo,
-- sem apagar a linha); quem finalizou vira nulo se o usuario for apagado (SET NULL), e o instante fica
SET ROLE service_role;
DO $c$ BEGIN
  IF (SELECT producao_finalizada_em FROM public.pcp_obra WHERE sale_id = 'e0000000-0000-0000-0000-000000000001') IS NOT NULL THEN RAISE EXCEPTION 'FALHOU caso 14: nasceu finalizada'; END IF;
  UPDATE public.pcp_obra SET producao_finalizada_em = '2026-12-27 15:00:00+00', producao_finalizada_por = 'a0000000-0000-0000-0000-000000000001'
   WHERE sale_id = 'e0000000-0000-0000-0000-000000000001';
  IF (SELECT producao_finalizada_por FROM public.pcp_obra WHERE sale_id = 'e0000000-0000-0000-0000-000000000001') <> 'a0000000-0000-0000-0000-000000000001' THEN RAISE EXCEPTION 'FALHOU caso 14: nao finalizou'; END IF;
  UPDATE public.pcp_obra SET producao_finalizada_em = NULL, producao_finalizada_por = NULL WHERE sale_id = 'e0000000-0000-0000-0000-000000000001';
  UPDATE public.pcp_obra SET producao_finalizada_em = '2026-12-27 16:00:00+00', producao_finalizada_por = 'a0000000-0000-0000-0000-000000000001'
   WHERE sale_id = 'e0000000-0000-0000-0000-000000000001';
END $c$;
RESET ROLE;
DO $c$ DECLARE v_fk boolean := false;
BEGIN
  BEGIN
    UPDATE public.pcp_obra SET producao_finalizada_por = 'f0000000-0000-0000-0000-00000000000f' WHERE sale_id = 'e0000000-0000-0000-0000-000000000001';
  EXCEPTION WHEN foreign_key_violation THEN v_fk := true; END;
  DELETE FROM public.users WHERE id = 'a0000000-0000-0000-0000-000000000001';
  IF v_fk AND (SELECT producao_finalizada_por IS NULL AND producao_finalizada_em = '2026-12-27 16:00:00+00' FROM public.pcp_obra WHERE sale_id = 'e0000000-0000-0000-0000-000000000001')
     AND (SELECT string_agg(column_name || ' ' || data_type || is_nullable || coalesce(column_default, '-'), ', ' ORDER BY column_name) FROM information_schema.columns
           WHERE table_name = 'pcp_obra' AND column_name LIKE 'producao_finalizada_%') = 'producao_finalizada_em timestamp with time zoneYES-, producao_finalizada_por uuidYES-'
  THEN RAISE NOTICE 'ok: caso 14 — a producao finalizada: nula ao nascer, finaliza, reabre (nulo), finaliza de novo; quem finalizou aponta users e vira nulo se ele for apagado';
  ELSE RAISE EXCEPTION 'FALHOU caso 14: fk=%', v_fk; END IF;
END $c$;
