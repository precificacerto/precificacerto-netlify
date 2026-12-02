-- 20261202000050_motor_veza_aluminio_v2_conferencia - a conferencia da carga INTEIRA do motor "VEZA Aluminio v2" (pedido 0099, 02/12/2026).
--
-- Depois da semente (20261202000001) e dos 9 lotes de carga: confere as contagens de TODAS as tabelas contra o payload, acerta o registro da importacao
-- (a semente o gravou com as contagens da propria semente) e confere a forma (o motor so atua na familia ALUMINIO; nenhuma formula ficou com virgula decimal).
-- So UPDATE na linha de importacao DESTE motor. NAO liga etapa nenhuma: a v1 (822cd509...) segue nas etapas ate a ultima migracao da v2. Nada e apagado.
-- @@CONTAGENS {"regras":3695,"tipologias":98,"normalizados":0}

BEGIN;

DO $guarda$
DECLARE
  v_motor uuid;
BEGIN
  SELECT m.id INTO v_motor FROM public.orcamentista_motor m JOIN public.orcamentista_fornecedor f ON f.id = m.fornecedor_id
   WHERE f.nome ILIKE 'veza%' AND m.nome = 'VEZA Alumínio v2' AND m.arquivado_em IS NULL;
  IF v_motor IS NULL THEN RAISE EXCEPTION 'carga: o motor "VEZA Alumínio v2" nao existe (a 20261202000001 nao foi aplicada). Nada foi gravado.'; END IF;
END
$guarda$;

UPDATE public.orcamentista_importacao i
   SET regras = 3695, tipologias = 98, normalizados = 0
 WHERE i.motor_id = (SELECT m.id FROM public.orcamentista_motor m JOIN public.orcamentista_fornecedor f ON f.id = m.fornecedor_id
                      WHERE f.nome ILIKE 'veza%' AND m.nome = 'VEZA Alum' || chr(237) || 'nio v2' AND m.arquivado_em IS NULL);

DO $verifica$
DECLARE
  v_motor uuid;
  v_n integer;
BEGIN
  SELECT m.id INTO v_motor FROM public.orcamentista_motor m JOIN public.orcamentista_fornecedor f ON f.id = m.fornecedor_id
   WHERE f.nome ILIKE 'veza%' AND m.nome = 'VEZA Alumínio v2' AND m.arquivado_em IS NULL;
  IF v_motor IS NULL THEN RAISE EXCEPTION 'carga: o motor "VEZA Alumínio v2" nao existe (a 20261202000001 nao foi aplicada). Nada foi gravado.'; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_regra WHERE motor_id = v_motor;
  IF v_n <> 3695 THEN RAISE EXCEPTION 'verifica: regras % (esperado 3695); falta lote da carga', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia WHERE motor_id = v_motor;
  IF v_n <> 98 THEN RAISE EXCEPTION 'verifica: tipologias % (esperado 98); falta lote da carga', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_formula_familia WHERE motor_id = v_motor;
  IF v_n <> 448 THEN RAISE EXCEPTION 'verifica: formulas % (esperado 448); falta lote da carga', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia_detalhe WHERE motor_id = v_motor;
  IF v_n <> 113 THEN RAISE EXCEPTION 'verifica: detalhes % (esperado 113); falta lote da carga', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia_tempo WHERE motor_id = v_motor;
  IF v_n <> 113 THEN RAISE EXCEPTION 'verifica: tempos % (esperado 113); falta lote da carga', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_formula WHERE motor_id = v_motor;
  IF v_n <> 312 THEN RAISE EXCEPTION 'verifica: formulas_da_tipologia % (esperado 312); falta lote da carga', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_perfil WHERE motor_id = v_motor;
  IF v_n <> 3964 THEN RAISE EXCEPTION 'verifica: perfis % (esperado 3964); falta lote da carga', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_vidro WHERE motor_id = v_motor;
  IF v_n <> 115 THEN RAISE EXCEPTION 'verifica: vidros % (esperado 115); falta lote da carga', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_baguete WHERE motor_id = v_motor;
  IF v_n <> 124 THEN RAISE EXCEPTION 'verifica: baguetes % (esperado 124); falta lote da carga', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_insumo WHERE motor_id = v_motor;
  IF v_n <> 2375 THEN RAISE EXCEPTION 'verifica: insumos % (esperado 2375); falta lote da carga', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_variavel WHERE motor_id = v_motor;
  IF v_n <> 1088 THEN RAISE EXCEPTION 'verifica: variaveis_da_tipologia % (esperado 1088); falta lote da carga', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_validacao WHERE motor_id = v_motor;
  IF v_n <> 2 THEN RAISE EXCEPTION 'verifica: validacoes % (esperado 2); falta lote da carga', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_otimizacao WHERE motor_id = v_motor;
  IF v_n <> 7 THEN RAISE EXCEPTION 'verifica: otimizacao % (esperado 7); falta lote da carga', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_familia WHERE motor_id = v_motor AND familia = 'ALUMINIO';
  IF v_n <> 1 OR (SELECT count(*) FROM public.orcamentista_motor_familia WHERE motor_id = v_motor) <> 1 THEN
    RAISE EXCEPTION 'verifica: o motor tem de atuar so na familia ALUMINIO';
  END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_perfil WHERE motor_id = v_motor AND (medida ~ '\d,\d' OR qtd ~ '\d,\d');
  IF v_n <> 0 THEN RAISE EXCEPTION 'verifica: % perfis ainda com virgula decimal', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_importacao WHERE motor_id = v_motor AND regras = 3695;
  IF v_n <> 1 THEN RAISE EXCEPTION 'verifica: o registro da importacao nao ficou com as 3695 regras'; END IF;
END
$verifica$;

COMMIT;
