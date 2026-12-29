-- 20261231000200_nota_de_saida_nao_move_o_estoque.sql
--
-- A NOTA DE SAIDA NAO MOVE O ESTOQUE (decisao do dono do produto, 31/12/2026, que SUBSTITUI o desenho da 20261231000100 / PR #648):
--   "A nota nao vai dar baixa na saida, porque nao existe esse produto pronto. O que da baixa no estoque e somente em Pedidos, quando for
--    marcado como finalizado: os relatorios daquelas obras finalizadas sao abatidos do estoque. Nota nao faz abatimento nenhum do estoque."
-- A NF-e de saida importada no SPED (sped_nota_saida) continua servindo a escrituracao (C100/C190) e a apuracao (E110/E520). A unica baixa e a
-- finalizacao da producao em Pedidos (estoque_finalizar_obra, K230/K235), que esta migracao nao toca.
--
-- ==> NAO GRAVA DADO DE CONTA E NAO APAGA NADA. Sem DROP, sem DELETE, sem TRUNCATE (esses exigem a linha do dono do produto). As tres tabelas
--     da 20261231000100 (estoque_saida, estoque_saida_vinculo, estoque_saida_estorno) FICAM, vazias e bloqueadas; podem ser removidas depois,
--     numa migracao propria, com a autorizacao do dono do produto.
-- ==> PRESSUPOE A 20261231000100 (aplicada em producao: as tres tabelas respondem 200 com 0 linhas pela REST, 29/12/2026).
--
-- O QUE FAZ:
--   1. um gatilho BEFORE INSERT OR UPDATE em cada uma das tres tabelas recusa, para QUALQUER papel (o dono das tabelas inclusive), com a frase
--      nomeada "a nota de saída não move o estoque (decisão do dono, 31/12/2026)" (ERRCODE 0A000). O nome do gatilho comeca por "..._bloqueada"
--      para disparar ANTES do gatilho do mes fechado (ordem alfabetica): a recusa e sempre esta frase;
--   2. tira o EXECUTE das tres funcoes da baixa pela nota (estoque_classificar_saida, estoque_registrar_saida, estoque_estornar_saida) de TODOS
--      (PUBLIC, anon, authenticated e service_role): ninguem mais as chama;
--   3. a estoque_fechar_mes VOLTA ao corpo da 20261229000100 (CREATE OR REPLACE, a mesma assinatura): conta e soma so a estoque_movimento.
--      Os privilegios dela nao mudam (so o service_role executa).
--
-- GUARDA (aborta, nada e alterado): falta uma das tres tabelas, uma das tres funcoes ou a estoque_fechar_mes; o corpo da estoque_fechar_mes nao
-- e o da 20261231000100 (1efe62ca...) nem o da 20261229000100 (78e7d4f4..., a reaplicacao desta); ALGUMA das tres tabelas tem linha (o
-- fechamento antigo nao as leria, e o saldo de quem ja baixou pela nota mudaria em silencio: isso pede decisao do dono, nao esta migracao).
-- VERIFICACAO (aborta): os tres gatilhos ligados com a funcao desta; a funcao do gatilho fora do alcance de anon/authenticated; as tres
-- funcoes da baixa sem EXECUTE para ninguem; o corpo da estoque_fechar_mes e o da 20261229000100, so do service_role e INVOKER; a recusa
-- EXERCITADA nas tres tabelas (um INSERT num subbloco que tem de falhar com a frase); as tres tabelas vazias.

BEGIN;

DO $guarda$
DECLARE v_falta text; v_md5 text; v_linhas text;
BEGIN
  SELECT string_agg(t, ', ') INTO v_falta
    FROM unnest(ARRAY['public.estoque_saida', 'public.estoque_saida_vinculo', 'public.estoque_saida_estorno', 'public.estoque_movimento']) t
   WHERE to_regclass(t) IS NULL;
  IF v_falta IS NULL THEN
    SELECT string_agg(f, ', ') INTO v_falta FROM unnest(ARRAY[
      'public.estoque_classificar_saida(uuid, uuid, text, text, uuid, text)',
      'public.estoque_registrar_saida(uuid, uuid, uuid, jsonb)',
      'public.estoque_estornar_saida(uuid, uuid, uuid, date, text)',
      'public.estoque_fechar_mes(uuid, uuid, date, integer, jsonb)']) f WHERE to_regprocedure(f) IS NULL;
  END IF;
  IF v_falta IS NOT NULL THEN
    RAISE EXCEPTION 'guarda: falta(m) % no banco % (usuario %). Nada foi alterado.', v_falta, current_database(), current_user;
  END IF;
  SELECT md5(prosrc) INTO v_md5 FROM pg_proc WHERE oid = 'public.estoque_fechar_mes(uuid, uuid, date, integer, jsonb)'::regprocedure;
  IF v_md5 NOT IN ('1efe62ca1e9c2439c898d5352415bcf2', '78e7d4f4f0d1a7224090a60222ad5f01') THEN
    RAISE EXCEPTION 'guarda: a estoque_fechar_mes tem um corpo que esta migracao nao conhece (md5 %). Nada foi alterado.', v_md5;
  END IF;
  SELECT string_agg(x, ', ') INTO v_linhas FROM (
    SELECT 'estoque_saida ' || count(*) AS x FROM public.estoque_saida HAVING count(*) > 0
    UNION ALL SELECT 'estoque_saida_vinculo ' || count(*) FROM public.estoque_saida_vinculo HAVING count(*) > 0
    UNION ALL SELECT 'estoque_saida_estorno ' || count(*) FROM public.estoque_saida_estorno HAVING count(*) > 0) c;
  IF v_linhas IS NOT NULL THEN
    RAISE EXCEPTION 'guarda: ha linhas gravadas pela baixa da nota (%): o fechamento antigo nao as leria. Decisao do dono do produto antes. Nada foi alterado.', v_linhas;
  END IF;
END
$guarda$;

-- 1. A recusa nomeada nas tres tabelas
CREATE OR REPLACE FUNCTION public.estoque_saida_recusar_gravacao()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $fn$
BEGIN
  RAISE EXCEPTION 'a nota de saída não move o estoque (decisão do dono, 31/12/2026)'
    USING ERRCODE = '0A000', DETAIL = 'O estoque só baixa na finalização da produção em Pedidos (' || TG_TABLE_NAME || ').';
END
$fn$;
REVOKE ALL ON FUNCTION public.estoque_saida_recusar_gravacao() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE TRIGGER estoque_saida_bloqueada BEFORE INSERT OR UPDATE ON public.estoque_saida
  FOR EACH ROW EXECUTE FUNCTION public.estoque_saida_recusar_gravacao();
CREATE OR REPLACE TRIGGER estoque_saida_vinculo_bloqueada BEFORE INSERT OR UPDATE ON public.estoque_saida_vinculo
  FOR EACH ROW EXECUTE FUNCTION public.estoque_saida_recusar_gravacao();
CREATE OR REPLACE TRIGGER estoque_saida_estorno_bloqueada BEFORE INSERT OR UPDATE ON public.estoque_saida_estorno
  FOR EACH ROW EXECUTE FUNCTION public.estoque_saida_recusar_gravacao();

COMMENT ON TABLE public.estoque_saida IS
  'BLOQUEADA (dono do produto, 31/12/2026): a nota de saída não move o estoque. Vazia; pode ser removida com autorização do dono. O estoque só baixa na finalização da produção em Pedidos.';
COMMENT ON TABLE public.estoque_saida_vinculo IS
  'BLOQUEADA (dono do produto, 31/12/2026): a nota de saída não move o estoque, e não há classificação de itens das saídas. Vazia; pode ser removida com autorização do dono.';
COMMENT ON TABLE public.estoque_saida_estorno IS
  'BLOQUEADA (dono do produto, 31/12/2026): a nota de saída não move o estoque, e não há estorno de saída. Vazia; pode ser removida com autorização do dono.';

-- 2. As funcoes da baixa pela nota: ninguem executa
DO $execute$
DECLARE v_f text;
BEGIN
  FOREACH v_f IN ARRAY ARRAY[
    'public.estoque_classificar_saida(uuid, uuid, text, text, uuid, text)',
    'public.estoque_registrar_saida(uuid, uuid, uuid, jsonb)',
    'public.estoque_estornar_saida(uuid, uuid, uuid, date, text)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', v_f);
    EXECUTE format('COMMENT ON FUNCTION %s IS %L', v_f, 'RETIRADA (dono do produto, 31/12/2026): a nota de saída não move o estoque. Ninguém a executa.');
  END LOOP;
END
$execute$;

-- 3. O fechamento volta ao corpo da 20261229000100 (byte a byte; md5 do prosrc 78e7d4f4f0d1a7224090a60222ad5f01)
CREATE OR REPLACE FUNCTION public.estoque_fechar_mes(p_tenant uuid, p_por uuid, p_competencia date, p_movimentos integer, p_saldos jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $fn$
DECLARE v_fim date; v_hoje date; v_contagem int; v_fech uuid; v_diverge text; v_n int := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('estoque:' || p_tenant::text, 0));
  IF p_competencia IS NULL OR extract(day FROM p_competencia) <> 1 THEN
    RAISE EXCEPTION 'competencia invalida: informe o primeiro dia do mes' USING ERRCODE = '22023';
  END IF;
  v_fim := (p_competencia + interval '1 month' - interval '1 day')::date;
  v_hoje := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  IF v_fim >= v_hoje THEN
    RAISE EXCEPTION 'o mes % ainda nao terminou: o fechamento congela o saldo de %, e so entra depois desse dia', to_char(p_competencia, 'MM/YYYY'), to_char(v_fim, 'DD/MM/YYYY') USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM estoque_fechamento WHERE tenant_id = p_tenant AND competencia = p_competencia AND reaberto_em IS NULL) THEN
    RAISE EXCEPTION 'o mes % ja esta fechado', to_char(p_competencia, 'MM/YYYY') USING ERRCODE = '23505';
  END IF;
  IF jsonb_typeof(p_saldos) <> 'array' THEN RAISE EXCEPTION 'os saldos devem ser uma lista' USING ERRCODE = '22023'; END IF;
  SELECT count(*) INTO v_contagem FROM estoque_movimento WHERE tenant_id = p_tenant AND data <= v_fim;
  IF v_contagem <> p_movimentos THEN
    RAISE EXCEPTION 'o estoque mudou durante o fechamento (% movimentos ate %, a leitura tinha %): feche de novo', v_contagem, to_char(v_fim, 'DD/MM/YYYY'), p_movimentos USING ERRCODE = '40001';
  END IF;
  -- a quantidade de cada item no ultimo dia, pela soma dos fatos; o saldo enviado tem de bater item a item (e nenhum pode faltar ou sobrar)
  WITH banco AS (
    SELECT item_id, sum(CASE WHEN tipo IN ('ENTRADA', 'AJUSTE_ENTRADA', 'ESTORNO') THEN quantidade ELSE -quantidade END) AS q
      FROM estoque_movimento WHERE tenant_id = p_tenant AND data <= v_fim GROUP BY item_id
  ), enviado AS (
    SELECT (s ->> 'item_id')::uuid AS item_id, (s ->> 'quantidade')::numeric AS q FROM jsonb_array_elements(p_saldos) s
  )
  SELECT string_agg(coalesce(b.item_id, e.item_id)::text || ' (banco ' || coalesce(b.q, 0) || ', enviado ' || coalesce(e.q::text, 'nada') || ')', '; ')
    INTO v_diverge
    FROM banco b FULL JOIN enviado e ON e.item_id = b.item_id
   WHERE abs(coalesce(b.q, 0) - coalesce(e.q, 0)) > 0.000001 OR (b.item_id IS NOT NULL AND e.item_id IS NULL);
  IF v_diverge IS NOT NULL THEN
    RAISE EXCEPTION 'o saldo enviado difere da soma dos movimentos: %', v_diverge USING ERRCODE = '22023';
  END IF;
  INSERT INTO estoque_fechamento (tenant_id, competencia, movimentos, fechado_por) VALUES (p_tenant, p_competencia, v_contagem, p_por) RETURNING id INTO v_fech;
  INSERT INTO estoque_fechamento_saldo (tenant_id, fechamento_id, item_id, quantidade, valor, custo_unitario)
    SELECT p_tenant, v_fech, (s ->> 'item_id')::uuid, (s ->> 'quantidade')::numeric, (s ->> 'valor')::numeric, (s ->> 'custo_unitario')::numeric
      FROM jsonb_array_elements(p_saldos) s;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN jsonb_build_object('fechamento_id', v_fech, 'itens', v_n, 'movimentos', v_contagem);
END
$fn$;

DO $verifica$
DECLARE v_txt text; v_f text; v_t text; v_ok boolean;
BEGIN
  SELECT count(*) INTO v_txt FROM pg_trigger
   WHERE tgname IN ('estoque_saida_bloqueada', 'estoque_saida_vinculo_bloqueada', 'estoque_saida_estorno_bloqueada')
     AND tgfoid = 'public.estoque_saida_recusar_gravacao()'::regprocedure AND tgenabled = 'O'
     AND tgtype = (1 | 2 | 4 | 16)  -- ROW, BEFORE, INSERT, UPDATE
     AND tgrelid IN ('public.estoque_saida'::regclass, 'public.estoque_saida_vinculo'::regclass, 'public.estoque_saida_estorno'::regclass);
  IF v_txt::int <> 3 THEN RAISE EXCEPTION 'verificacao 1: os gatilhos da recusa sao % (esperados 3, BEFORE INSERT OR UPDATE).', v_txt; END IF;
  IF has_function_privilege('anon', 'public.estoque_saida_recusar_gravacao()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.estoque_saida_recusar_gravacao()', 'EXECUTE') THEN
    RAISE EXCEPTION 'verificacao 2: a funcao do gatilho da recusa esta ao alcance de anon/authenticated.';
  END IF;
  FOREACH v_f IN ARRAY ARRAY[
    'public.estoque_classificar_saida(uuid, uuid, text, text, uuid, text)',
    'public.estoque_registrar_saida(uuid, uuid, uuid, jsonb)',
    'public.estoque_estornar_saida(uuid, uuid, uuid, date, text)'] LOOP
    IF has_function_privilege('anon', v_f, 'EXECUTE') OR has_function_privilege('authenticated', v_f, 'EXECUTE')
       OR has_function_privilege('service_role', v_f, 'EXECUTE') THEN
      RAISE EXCEPTION 'verificacao 3: a % ainda e executavel (esperado: ninguem).', v_f;
    END IF;
  END LOOP;
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid = 'public.estoque_fechar_mes(uuid, uuid, date, integer, jsonb)'::regprocedure) <> '78e7d4f4f0d1a7224090a60222ad5f01' THEN
    RAISE EXCEPTION 'verificacao 4: o corpo da estoque_fechar_mes nao e o da 20261229000100 (as saidas continuariam no fechamento).';
  END IF;
  v_f := 'public.estoque_fechar_mes(uuid, uuid, date, integer, jsonb)';
  IF has_function_privilege('anon', v_f, 'EXECUTE') OR has_function_privilege('authenticated', v_f, 'EXECUTE')
     OR NOT has_function_privilege('service_role', v_f, 'EXECUTE') OR (SELECT prosecdef FROM pg_proc WHERE oid = to_regprocedure(v_f)) THEN
    RAISE EXCEPTION 'verificacao 5: a estoque_fechar_mes nao e so do service_role, INVOKER.';
  END IF;
  -- a recusa EXERCITADA: um INSERT em cada tabela, num subbloco, tem de falhar com a frase (o gatilho BEFORE dispara antes de qualquer CHECK/FK)
  FOREACH v_t IN ARRAY ARRAY['estoque_saida', 'estoque_saida_vinculo', 'estoque_saida_estorno'] LOOP
    v_ok := false;
    BEGIN
      EXECUTE format('INSERT INTO public.%I (tenant_id) VALUES (gen_random_uuid())', v_t);
    EXCEPTION WHEN feature_not_supported THEN
      v_ok := SQLERRM = 'a nota de saída não move o estoque (decisão do dono, 31/12/2026)';
    WHEN OTHERS THEN v_ok := false;
    END;
    IF NOT v_ok THEN RAISE EXCEPTION 'verificacao 6: a % nao recusou a gravacao com a frase da decisao.', v_t; END IF;
  END LOOP;
  SELECT (SELECT count(*) FROM public.estoque_saida) + (SELECT count(*) FROM public.estoque_saida_vinculo) + (SELECT count(*) FROM public.estoque_saida_estorno) INTO v_txt;
  IF v_txt::int <> 0 THEN RAISE EXCEPTION 'verificacao 7: as tabelas da baixa pela nota tem % linha(s).', v_txt; END IF;
  RAISE NOTICE 'a nota de saida nao move o estoque: tres gatilhos de recusa, tres funcoes sem EXECUTE, o fechamento de volta ao da 20261229000100.';
END
$verifica$;

NOTIFY pgrst, 'reload schema';

COMMIT;
