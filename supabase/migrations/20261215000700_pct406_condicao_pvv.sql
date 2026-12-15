-- 20261215000700 — motor VEZA Aluminio v2: corrige a condicao do PAR4265N da PCT406, de "(PVV-0)" (erro de digitacao do arquivo do WVetro) para
-- "(PVV=0)", como na PCT406CT (dono do produto, 15/12/2026: "Corrigir PCT406"). Com "(PVV-0)" o avaliador nao le uma condicao e os 20 parafusos
-- nao entravam (falta nomeada).
-- CATALOGO GLOBAL: UPDATE de UMA linha, pelo motor, tipologia, insumo e ordem. Sem DELETE, sem DROP.
-- GUARDA: o motor f0c69f9a ativo; exatamente 1 linha com "(PVV-0)" no motor, a da PCT406. VERIFICA: nenhuma "(PVV-0)"; a linha com "(PVV=0)".

BEGIN;

DO $guarda$
DECLARE
  v_motor uuid;
  v_n integer;
BEGIN
  SELECT m.id INTO v_motor FROM public.orcamentista_motor m JOIN public.orcamentista_fornecedor f ON f.id = m.fornecedor_id
   WHERE f.nome ILIKE 'veza%' AND m.nome = 'VEZA Alumínio v2' AND m.arquivado_em IS NULL;
  IF v_motor IS NULL OR v_motor <> 'f0c69f9a-a650-49d7-a430-0401bb72779f' THEN RAISE EXCEPTION 'pct406: o motor "VEZA Alumínio v2" (f0c69f9a) nao foi achado ativo. Nada foi gravado.'; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_insumo WHERE motor_id = v_motor AND condicao = '(PVV-0)';
  IF v_n <> 1 THEN RAISE EXCEPTION 'pct406 guarda: % linhas com "(PVV-0)" no motor (medido 1 em 15/12/2026). Nada foi gravado.', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_insumo
   WHERE motor_id = v_motor AND tipologia = 'PCT406' AND insumo = 'PAR4265N' AND ordem = 26 AND condicao = '(PVV-0)';
  IF v_n <> 1 THEN RAISE EXCEPTION 'pct406 guarda: a linha da PCT406 (PAR4265N, ordem 26) nao esta com "(PVV-0)" (% linhas). Nada foi gravado.', v_n; END IF;
END
$guarda$;

DO $corrige$
DECLARE
  v_motor uuid;
  v_n integer;
BEGIN
  SELECT m.id INTO v_motor FROM public.orcamentista_motor m JOIN public.orcamentista_fornecedor f ON f.id = m.fornecedor_id
   WHERE f.nome ILIKE 'veza%' AND m.nome = 'VEZA Alumínio v2' AND m.arquivado_em IS NULL;
  IF v_motor IS NULL OR v_motor <> 'f0c69f9a-a650-49d7-a430-0401bb72779f' THEN RAISE EXCEPTION 'pct406: o motor "VEZA Alumínio v2" (f0c69f9a) nao foi achado ativo. Nada foi gravado.'; END IF;
  UPDATE public.orcamentista_motor_insumo SET condicao = '(PVV=0)'
   WHERE motor_id = v_motor AND tipologia = 'PCT406' AND insumo = 'PAR4265N' AND ordem = 26 AND condicao = '(PVV-0)';
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n <> 1 THEN RAISE EXCEPTION 'pct406: o UPDATE atingiu % linhas (esperado 1). Nada foi gravado.', v_n; END IF;
END
$corrige$;

DO $verifica$
DECLARE
  v_motor uuid;
  v_n integer;
BEGIN
  SELECT m.id INTO v_motor FROM public.orcamentista_motor m JOIN public.orcamentista_fornecedor f ON f.id = m.fornecedor_id
   WHERE f.nome ILIKE 'veza%' AND m.nome = 'VEZA Alumínio v2' AND m.arquivado_em IS NULL;
  IF v_motor IS NULL OR v_motor <> 'f0c69f9a-a650-49d7-a430-0401bb72779f' THEN RAISE EXCEPTION 'pct406: o motor "VEZA Alumínio v2" (f0c69f9a) nao foi achado ativo. Nada foi gravado.'; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_insumo WHERE motor_id = v_motor AND condicao = '(PVV-0)';
  IF v_n <> 0 THEN RAISE EXCEPTION 'pct406 verifica: ainda ha % linhas com "(PVV-0)"', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_insumo
   WHERE motor_id = v_motor AND tipologia = 'PCT406' AND insumo = 'PAR4265N' AND ordem = 26 AND condicao = '(PVV=0)';
  IF v_n <> 1 THEN RAISE EXCEPTION 'pct406 verifica: a linha da PCT406 nao ficou com "(PVV=0)" (% linhas)', v_n; END IF;
  RAISE NOTICE 'pct406: PAR4265N com (PVV=0)';
END
$verifica$;

COMMIT;
