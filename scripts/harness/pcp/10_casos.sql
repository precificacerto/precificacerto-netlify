-- Os casos do harness da 20261224000001, sobre a base com a migracao aplicada DUAS vezes. Cada caso: NOTICE 'ok: ...' ou EXCEPTION 'FALHOU ...'.
\set A '''20e08592-f957-4e72-b7eb-251387e34eb9'''
\set B '''14363adf-857e-48fe-9b18-1bceb7856ee9'''

-- CASO 1: a previsao de entrega e date, nula, sem default; o orcamento de antes fica nulo e se atualiza sem ela (o obrigatorio e da tela)
DO $c$ BEGIN
  UPDATE public.budgets SET expiration_date = '2027-01-05' WHERE id = 'd0000000-0000-0000-0000-000000000001';
  IF (SELECT delivery_forecast FROM public.budgets WHERE id = 'd0000000-0000-0000-0000-000000000001') IS NULL
     AND (SELECT data_type || is_nullable || coalesce(column_default, '-') FROM information_schema.columns WHERE table_name = 'budgets' AND column_name = 'delivery_forecast') = 'dateYES-'
  THEN UPDATE public.budgets SET delivery_forecast = '2027-02-10' WHERE id = 'd0000000-0000-0000-0000-000000000001';
       RAISE NOTICE 'ok: caso 1 — a previsao e date nula; o orcamento de antes atualiza sem ela e grava a data quando vem';
  ELSE RAISE EXCEPTION 'FALHOU caso 1'; END IF;
END $c$;

-- CASO 2: as faixas — 0 e 365 entram; -1 e 366 saem, em cada uma das tres colunas
DO $c$ DECLARE v_recusas int := 0; v_col text; v_val int;
BEGIN
  INSERT INTO public.pcp_prazo_categoria (tenant_id, categoria_chave, dias_compra_antes, dias_recebimento_antes, dias_preparo_antes)
  VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'ADICIONAL', 365, 0, 0);
  FOREACH v_col IN ARRAY ARRAY['dias_compra_antes', 'dias_recebimento_antes', 'dias_preparo_antes'] LOOP
    FOREACH v_val IN ARRAY ARRAY[-1, 366] LOOP
      BEGIN
        EXECUTE format('INSERT INTO public.pcp_prazo_categoria (tenant_id, categoria_chave, %I) VALUES (%L, %L, %s)', v_col, '20e08592-f957-4e72-b7eb-251387e34eb9', 'MARCO', v_val);
      EXCEPTION WHEN check_violation THEN v_recusas := v_recusas + 1; END;
    END LOOP;
  END LOOP;
  IF v_recusas = 6 THEN RAISE NOTICE 'ok: caso 2 — 0 e 365 entram; -1 e 366 recusados nas tres colunas (6 de 6)';
  ELSE RAISE EXCEPTION 'FALHOU caso 2: % recusas de 6', v_recusas; END IF;
END $c$;

-- CASO 3: a ordem — compra >= recebimento >= preparo quando os dois lados existem; com um lado nulo, o par nao e conferido
DO $c$ DECLARE v_recusas int := 0; v_par int[];
BEGIN
  FOREACH v_par SLICE 1 IN ARRAY ARRAY[[10, 25, NULL], [NULL, 5, 10], [5, NULL, 10]] LOOP
    BEGIN
      INSERT INTO public.pcp_prazo_categoria (tenant_id, categoria_chave, dias_compra_antes, dias_recebimento_antes, dias_preparo_antes)
      VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'PORTA', v_par[1], v_par[2], v_par[3]);
    EXCEPTION WHEN check_violation THEN v_recusas := v_recusas + 1; END;
  END LOOP;
  -- o exemplo do dono do produto (vidro: compra 25, chega 10, encaixilha 5) e o so-compra entram
  INSERT INTO public.pcp_prazo_categoria (tenant_id, categoria_chave, dias_compra_antes, dias_recebimento_antes, dias_preparo_antes)
  VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'VIDRO', 25, 10, 5), ('20e08592-f957-4e72-b7eb-251387e34eb9', 'PERFIL', 50, 30, NULL),
         ('20e08592-f957-4e72-b7eb-251387e34eb9', 'FERRAGENS', 20, NULL, NULL), ('20e08592-f957-4e72-b7eb-251387e34eb9', 'PERSIANAS', 15, 15, 15), ('20e08592-f957-4e72-b7eb-251387e34eb9', 'REFORCO', NULL, NULL, NULL);
  IF v_recusas = 3 THEN RAISE NOTICE 'ok: caso 3 — as tres ordens trocadas recusadas; 25/10/5, 50/30, 20 so, 15/15/15 e tudo nulo entram';
  ELSE RAISE EXCEPTION 'FALHOU caso 3: % recusas de 3', v_recusas; END IF;
END $c$;

-- CASO 4: a chave — a forma do catalogo (maiuscula); e uma linha por (empresa, categoria); a outra empresa tem a sua
DO $c$ DECLARE v_forma boolean := false; v_unica boolean := false;
BEGIN
  BEGIN INSERT INTO public.pcp_prazo_categoria (tenant_id, categoria_chave) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'vidro');
  EXCEPTION WHEN check_violation THEN v_forma := true; END;
  BEGIN INSERT INTO public.pcp_prazo_categoria (tenant_id, categoria_chave) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'VIDRO');
  EXCEPTION WHEN unique_violation THEN v_unica := true; END;
  INSERT INTO public.pcp_prazo_categoria (tenant_id, categoria_chave, dias_compra_antes) VALUES ('14363adf-857e-48fe-9b18-1bceb7856ee9', 'VIDRO', 40);
  IF v_forma AND v_unica THEN RAISE NOTICE 'ok: caso 4 — chave minuscula recusada; VIDRO repetido na empresa recusado; a outra empresa grava o seu';
  ELSE RAISE EXCEPTION 'FALHOU caso 4: forma=% unica=%', v_forma, v_unica; END IF;
END $c$;

-- CASO 5: anon e authenticated nao leem nem gravam a tabela (o REVOKE de PUBLIC, anon e authenticated, contra o privilegio padrao)
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
DO $c$ DECLARE v_le boolean := true; v_grava boolean := true;
BEGIN
  BEGIN PERFORM 1 FROM public.pcp_prazo_categoria; EXCEPTION WHEN insufficient_privilege THEN v_le := false; END;
  BEGIN INSERT INTO public.pcp_prazo_categoria (tenant_id, categoria_chave) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'MARCO');
  EXCEPTION WHEN insufficient_privilege THEN v_grava := false; END;
  IF NOT v_le AND NOT v_grava THEN RAISE NOTICE 'ok: caso 5 — authenticated nao le nem grava a tabela';
  ELSE RAISE EXCEPTION 'FALHOU caso 5: le=% grava=%', v_le, v_grava; END IF;
END $c$;
ROLLBACK;
-- CASO 6: anon nao le a tabela
BEGIN;
SET LOCAL ROLE anon;
DO $c$ DECLARE v_le boolean := true;
BEGIN
  BEGIN PERFORM 1 FROM public.pcp_prazo_categoria; EXCEPTION WHEN insufficient_privilege THEN v_le := false; END;
  IF NOT v_le THEN RAISE NOTICE 'ok: caso 6 — anon nao le a tabela';
  ELSE RAISE EXCEPTION 'FALHOU caso 6'; END IF;
END $c$;
ROLLBACK;

-- CASO 7: o service_role le, insere e atualiza; nao apaga (nenhum caminho de DELETE: limpar e gravar nulo)
BEGIN;
SET LOCAL ROLE service_role;
DO $c$ DECLARE v_apaga boolean := true;
BEGIN
  UPDATE public.pcp_prazo_categoria SET dias_compra_antes = 30, updated_at = now() WHERE categoria_chave = 'FERRAGENS' AND tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9';
  INSERT INTO public.pcp_prazo_categoria (tenant_id, categoria_chave, dias_compra_antes) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'INSTALACAO', 3);
  BEGIN DELETE FROM public.pcp_prazo_categoria WHERE categoria_chave = 'INSTALACAO'; EXCEPTION WHEN insufficient_privilege THEN v_apaga := false; END;
  IF NOT v_apaga AND (SELECT dias_compra_antes FROM public.pcp_prazo_categoria WHERE categoria_chave = 'FERRAGENS' AND tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9') = 30
  THEN RAISE NOTICE 'ok: caso 7 — o service_role le, insere e atualiza, e nao apaga';
  ELSE RAISE EXCEPTION 'FALHOU caso 7: apaga=%', v_apaga; END IF;
END $c$;
ROLLBACK;

-- CASO 8: a politica, com o SELECT emprestado a authenticated so neste caso — cada empresa ve so as suas linhas; o super admin ve todas
BEGIN;
GRANT SELECT ON public.pcp_prazo_categoria TO authenticated;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
CREATE TEMP TABLE _visto_a AS SELECT count(*) AS n, count(*) FILTER (WHERE tenant_id <> '20e08592-f957-4e72-b7eb-251387e34eb9') AS outra FROM public.pcp_prazo_categoria;
SELECT set_config('request.jwt.claim.sub', 'b0000000-0000-0000-0000-000000000001', true);
CREATE TEMP TABLE _visto_b AS SELECT count(*) AS n FROM public.pcp_prazo_categoria;
SELECT set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000001', true);
CREATE TEMP TABLE _visto_s AS SELECT count(*) AS n FROM public.pcp_prazo_categoria;
SELECT set_config('request.jwt.claim.sub', '', true);
CREATE TEMP TABLE _visto_x AS SELECT count(*) AS n FROM public.pcp_prazo_categoria;
RESET ROLE;
DO $c$ DECLARE v_total int := (SELECT count(*) FROM public.pcp_prazo_categoria);
BEGIN
  IF (SELECT outra FROM _visto_a) = 0 AND (SELECT n FROM _visto_a) = v_total - 1 AND (SELECT n FROM _visto_b) = 1 AND (SELECT n FROM _visto_s) = v_total
     AND (SELECT n FROM _visto_x) = 0
  THEN RAISE NOTICE 'ok: caso 8 — a politica: cada empresa ve as suas (% e 1), o super admin todas (%), sem login nenhuma', v_total - 1, v_total;
  ELSE RAISE EXCEPTION 'FALHOU caso 8: a=% b=% s=% x=% total=%', (SELECT n FROM _visto_a), (SELECT n FROM _visto_b), (SELECT n FROM _visto_s), (SELECT n FROM _visto_x), v_total; END IF;
END $c$;
ROLLBACK;

-- CASO 9: a reaplicacao nao duplicou a politica; apagar a empresa leva os prazos dela (FK do tenant), e so os dela
DO $c$ DECLARE v_outra int;
BEGIN
  v_outra := (SELECT count(*) FROM public.pcp_prazo_categoria WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9');
  DELETE FROM public.users WHERE tenant_id = '14363adf-857e-48fe-9b18-1bceb7856ee9';
  DELETE FROM public.tenants WHERE id = '14363adf-857e-48fe-9b18-1bceb7856ee9';
  IF (SELECT count(*) FROM pg_policies WHERE tablename = 'pcp_prazo_categoria') = 1
     AND (SELECT cmd FROM pg_policies WHERE tablename = 'pcp_prazo_categoria') = 'SELECT'
     AND NOT EXISTS (SELECT 1 FROM public.pcp_prazo_categoria WHERE tenant_id = '14363adf-857e-48fe-9b18-1bceb7856ee9')
     AND (SELECT count(*) FROM public.pcp_prazo_categoria WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9') = v_outra
  THEN RAISE NOTICE 'ok: caso 9 — uma politica so depois de duas aplicacoes; a empresa apagada leva os prazos dela, e so os dela';
  ELSE RAISE EXCEPTION 'FALHOU caso 9'; END IF;
END $c$;

-- CASO 10: a categoria nao tem FK para o catalogo — remover a categoria do catalogo nao e travado nem leva o prazo (o leitor o ignora)
DO $c$ BEGIN
  DELETE FROM public.orcamentista_categoria_catalogo WHERE chave = 'ADICIONAL';
  IF EXISTS (SELECT 1 FROM public.pcp_prazo_categoria WHERE categoria_chave = 'ADICIONAL')
  THEN RAISE NOTICE 'ok: caso 10 — a categoria sai do catalogo sem trava, e o prazo dela fica (orfao, ignorado pelo leitor)';
  ELSE RAISE EXCEPTION 'FALHOU caso 10'; END IF;
END $c$;
