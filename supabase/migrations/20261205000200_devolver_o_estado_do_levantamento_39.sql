-- 0139 (PO 05/12/2026) — o levantamento 39 da De Paula ficou EM_MONTAGEM quando os itens vazios 16 e 17 entraram (05/12 02:50:43) e a limpeza da
-- 20261205000100 os apagou sem devolver o estado. ESTA MIGRACAO GRAVA DADO DE CONTA: 1 linha de orcamentista_levantamento (b095cf1a-dfe8-4d49-a4de-e9f88ce93c95,
-- tenant 20e08592...), estado EM_MONTAGEM -> COMPLETO. Sem DROP, sem DELETE. Log com antes e depois.
-- GUARDA (aborta sem gravar): o 39 existe, esta EM_MONTAGEM, tem 15 itens e nenhum incompleto (tipologia, familia, medidas e quantidade).
-- VERIFICA: o 39 esta COMPLETO e o log tem a linha.
BEGIN;

DO $guarda$
DECLARE n int; e text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.users u WHERE u.is_super_admin IS TRUE) THEN RAISE EXCEPTION '0139 guarda: nao ha super admin para assinar o log. Nada foi gravado.'; END IF;
  SELECT estado INTO e FROM public.orcamentista_levantamento WHERE id = 'b095cf1a-dfe8-4d49-a4de-e9f88ce93c95' AND tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND numero = 39;
  IF e IS DISTINCT FROM 'EM_MONTAGEM' THEN RAISE EXCEPTION '0139 guarda: o levantamento 39 devia estar EM_MONTAGEM; esta [%]. Nada foi gravado.', e; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_levantamento_item WHERE levantamento_id = 'b095cf1a-dfe8-4d49-a4de-e9f88ce93c95';
  IF n <> 15 THEN RAISE EXCEPTION '0139 guarda: o levantamento 39 devia ter 15 itens; tem %. Nada foi gravado.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_levantamento_item WHERE levantamento_id = 'b095cf1a-dfe8-4d49-a4de-e9f88ce93c95'
     AND (tipologia IS NULL OR familia IS NULL OR largura_mm IS NULL OR altura_mm IS NULL OR quantidade IS NULL);
  IF n <> 0 THEN RAISE EXCEPTION '0139 guarda: % item(ns) incompleto(s) no levantamento 39. Nada foi gravado.', n; END IF;
END
$guarda$;

DO $carga$
DECLARE v_por uuid;
BEGIN
  SELECT u.id INTO v_por FROM public.users u WHERE u.is_super_admin IS TRUE ORDER BY u.created_at, u.id LIMIT 1;
  UPDATE public.orcamentista_levantamento SET estado = 'COMPLETO', atualizado_em = now() WHERE id = 'b095cf1a-dfe8-4d49-a4de-e9f88ce93c95' AND estado = 'EM_MONTAGEM';
  INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
  VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'orcamentista_levantamento', 'b095cf1a-dfe8-4d49-a4de-e9f88ce93c95',
          jsonb_build_object('estado', 'EM_MONTAGEM', 'origem', '20261205000200'), jsonb_build_object('estado', 'COMPLETO', 'origem', '20261205000200'), v_por);
END
$carga$;

DO $verifica$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_levantamento WHERE id = 'b095cf1a-dfe8-4d49-a4de-e9f88ce93c95' AND estado = 'COMPLETO') THEN RAISE EXCEPTION '0139 verifica: o levantamento 39 nao ficou COMPLETO.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.superadmin_alteracao_log WHERE tabela = 'orcamentista_levantamento' AND depois->>'origem' = '20261205000200') THEN RAISE EXCEPTION '0139 verifica: falta a linha de log.'; END IF;
END
$verifica$;

COMMIT;
