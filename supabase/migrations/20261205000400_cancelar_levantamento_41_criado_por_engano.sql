-- 0140 (05/12/2026) — o levantamento 41 "39" da De Paula (2213cbe5-8357-459d-9ff9-5988a136c3e3) nasceu de "então pode me atualizar o arquivo do levantamento?" (18:03:08 UTC):
-- a conversa leu "39" como nome de cliente e gravou 1 item vazio. ESTA MIGRACAO GRAVA DADO DE CONTA: 1 linha de orcamentista_levantamento, estado EM_MONTAGEM -> CANCELADO
-- (o agente nunca usa levantamento cancelado). Sem DROP, sem DELETE: nada e apagado. Log com antes e depois.
-- GUARDA: o 41 existe, nome '39', EM_MONTAGEM, 1 item vazio (sem tipologia), 0 orcamentos. VERIFICA: CANCELADO e a linha de log.
BEGIN;
DO $guarda$
DECLARE n int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.users u WHERE u.is_super_admin IS TRUE) THEN RAISE EXCEPTION '0140 guarda: nao ha super admin para assinar o log. Nada foi gravado.'; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_levantamento WHERE id = '2213cbe5-8357-459d-9ff9-5988a136c3e3' AND tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND numero = 41 AND nome = '39' AND estado = 'EM_MONTAGEM';
  IF n <> 1 THEN RAISE EXCEPTION '0140 guarda: o levantamento 41 "39" EM_MONTAGEM nao esta como medido. Nada foi gravado.'; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_levantamento_item WHERE levantamento_id = '2213cbe5-8357-459d-9ff9-5988a136c3e3' AND tipologia IS NULL;
  IF n <> 1 OR (SELECT count(*) FROM public.orcamentista_levantamento_item WHERE levantamento_id = '2213cbe5-8357-459d-9ff9-5988a136c3e3') <> 1 THEN RAISE EXCEPTION '0140 guarda: o 41 devia ter exatamente 1 item vazio. Nada foi gravado.'; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_orcamento WHERE levantamento_id = '2213cbe5-8357-459d-9ff9-5988a136c3e3';
  IF n <> 0 THEN RAISE EXCEPTION '0140 guarda: o 41 tem % orcamento(s). Nada foi gravado.', n; END IF;
END
$guarda$;
DO $carga$
DECLARE v_por uuid;
BEGIN
  SELECT u.id INTO v_por FROM public.users u WHERE u.is_super_admin IS TRUE ORDER BY u.created_at, u.id LIMIT 1;
  UPDATE public.orcamentista_levantamento SET estado = 'CANCELADO', atualizado_em = now() WHERE id = '2213cbe5-8357-459d-9ff9-5988a136c3e3' AND estado = 'EM_MONTAGEM';
  INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
  VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'orcamentista_levantamento', '2213cbe5-8357-459d-9ff9-5988a136c3e3',
          jsonb_build_object('estado', 'EM_MONTAGEM', 'origem', '20261205000400'), jsonb_build_object('estado', 'CANCELADO', 'origem', '20261205000400'), v_por);
END
$carga$;
DO $verifica$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_levantamento WHERE id = '2213cbe5-8357-459d-9ff9-5988a136c3e3' AND estado = 'CANCELADO') THEN RAISE EXCEPTION '0140 verifica: o 41 nao ficou CANCELADO.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.superadmin_alteracao_log WHERE depois->>'origem' = '20261205000400') THEN RAISE EXCEPTION '0140 verifica: falta a linha de log.'; END IF;
END
$verifica$;
COMMIT;
