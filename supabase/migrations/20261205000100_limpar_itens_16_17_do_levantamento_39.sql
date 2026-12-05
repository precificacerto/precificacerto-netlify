-- AUTORIZADO-PO: 2026-12-05 apaga os itens 16 e 17 do levantamento 39 da De Paula, criados em 05/12/2026 02:50:43 UTC sem familia nem tipologia (pedido 0137, item 6)
--
-- ESTA MIGRACAO GRAVA E APAGA DADO DE CONTA (a De Paula, tenant 20e08592...), 2 linhas de orcamentista_levantamento_item do levantamento 39
-- (b095cf1a-dfe8-4d49-a4de-e9f88ce93c95): ordem 16 (4 un., BRANCO) e ordem 17 (2 un.), ambos vazios (sem tipologia, familia, motor e medidas), nascidos
-- da mensagem "quero as portas internas... faca o levantamento" quando a conversa nao reconheceu que as portas ja estavam nos itens 14 e 15.
-- Os itens 1 a 15 NAO mudam. Cada linha apagada vai ao superadmin_alteracao_log com o antes inteiro.
-- GUARDA (aborta sem gravar): exatamente esses 2 itens, pelos ids, criados em 2026-12-05 02:50:43 UTC, com familia nula; o levantamento 39 com 17 itens.
-- VERIFICA: o 39 tem 15 itens (14 e 15 de porta interna intactos) e os 2 ids nao existem mais.

BEGIN;

DO $guarda$
DECLARE n int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.users u WHERE u.is_super_admin IS TRUE) THEN
    RAISE EXCEPTION '0137 guarda: nao ha super admin para assinar o log. Nada foi gravado.';
  END IF;
  SELECT count(*) INTO n FROM public.orcamentista_levantamento_item i
   WHERE i.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9'
     AND i.levantamento_id = 'b095cf1a-dfe8-4d49-a4de-e9f88ce93c95'
     AND i.id IN ('c7a299b5-0d8f-47e2-96e1-c02d9cccf724', '604721ae-bdf2-41ca-8a73-715508367070')
     AND i.ordem IN (16, 17) AND i.familia IS NULL AND i.tipologia IS NULL AND i.motor_id IS NULL
     AND i.criado_em = timestamptz '2026-12-05 02:50:43.478886+00';
  IF n <> 2 THEN RAISE EXCEPTION '0137 guarda: esperava os 2 itens vazios (16 e 17) criados em 05/12/2026 02:50:43; achei %. Nada foi gravado.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_levantamento_item WHERE levantamento_id = 'b095cf1a-dfe8-4d49-a4de-e9f88ce93c95';
  IF n <> 17 THEN RAISE EXCEPTION '0137 guarda: o levantamento 39 devia ter 17 itens; tem %. Nada foi gravado.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_orcamento_item WHERE levantamento_item_id IN ('c7a299b5-0d8f-47e2-96e1-c02d9cccf724', '604721ae-bdf2-41ca-8a73-715508367070');
  IF n <> 0 THEN RAISE EXCEPTION '0137 guarda: % item(ns) de orcamento apontam os itens a apagar. Nada foi gravado.', n; END IF;
END
$guarda$;

DO $carga$
DECLARE
  v_por uuid;
  r     record;
BEGIN
  SELECT u.id INTO v_por FROM public.users u WHERE u.is_super_admin IS TRUE ORDER BY u.created_at, u.id LIMIT 1;
  FOR r IN SELECT i.* FROM public.orcamentista_levantamento_item i
            WHERE i.id IN ('c7a299b5-0d8f-47e2-96e1-c02d9cccf724', '604721ae-bdf2-41ca-8a73-715508367070') ORDER BY i.ordem LOOP
    INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
    VALUES (r.tenant_id, 'orcamentista_levantamento_item', r.id::text, to_jsonb(r) || jsonb_build_object('remocao', '20261205000100'), NULL, v_por);
    DELETE FROM public.orcamentista_levantamento_item WHERE id = r.id;
  END LOOP;
END
$carga$;

DO $verifica$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_levantamento_item WHERE levantamento_id = 'b095cf1a-dfe8-4d49-a4de-e9f88ce93c95';
  IF n <> 15 THEN RAISE EXCEPTION '0137 verifica: o levantamento 39 devia ficar com 15 itens; tem %.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_levantamento_item WHERE levantamento_id = 'b095cf1a-dfe8-4d49-a4de-e9f88ce93c95' AND ordem IN (14, 15) AND familia = 'PORTA_INTERNA_MJ';
  IF n <> 2 THEN RAISE EXCEPTION '0137 verifica: os itens 14 e 15 de porta interna deviam estar intactos; achei %.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_levantamento_item WHERE id IN ('c7a299b5-0d8f-47e2-96e1-c02d9cccf724', '604721ae-bdf2-41ca-8a73-715508367070');
  IF n <> 0 THEN RAISE EXCEPTION '0137 verifica: os itens 16 e 17 ainda existem.'; END IF;
  SELECT count(*) INTO n FROM public.superadmin_alteracao_log WHERE tabela = 'orcamentista_levantamento_item' AND antes->>'remocao' = '20261205000100';
  IF n <> 2 THEN RAISE EXCEPTION '0137 verifica: esperava 2 linhas de log; achei %.', n; END IF;
END
$verifica$;

COMMIT;
