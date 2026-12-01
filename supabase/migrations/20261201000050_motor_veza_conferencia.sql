-- 20261201000050 — confere o motor inteiro
-- Motor Alumínio VEZA v1 (pedido 0094, dono do produto, 01/12/2026). Confere as 13 contagens e acerta, no registro da importação DESTE motor, as contagens que a função gravou com 0 (o motor nasceu com uma tipologia).
-- Gerada por src/utils/__tests__/motor-veza-gerador.test.ts a partir dos 12 arquivos Motor_VEZA_Aluminio_<LINHA>_rev2026-12-01.xlsx (Drive, pasta
-- CICLO-PRECIFICA-CERTO). O portão motor-veza-migracao.test.ts lê o payload DESTES arquivos, a mesma fonte que o banco recebe.
-- Só INSERT em linha nova do motor VEZA; o motor PVC 259035a9 e os demais não são lidos nem alterados. Nenhum DELETE, DROP ou TRUNCATE.
-- É o que a 20261201000090 (ligação às etapas) exige para rodar.
BEGIN;

DO $guarda$
DECLARE
  v_motor uuid;
BEGIN
  SELECT m.id INTO v_motor FROM public.orcamentista_motor m JOIN public.orcamentista_fornecedor f ON f.id = m.fornecedor_id
   WHERE f.nome ILIKE 'veza%' AND m.nome = 'VEZA Alumínio v1' AND m.arquivado_em IS NULL;
  IF v_motor IS NULL THEN RAISE EXCEPTION 'guarda: o motor "VEZA Alumínio v1" nao existe. Nada foi gravado.'; END IF;
  IF (SELECT count(*) FROM public.orcamentista_importacao WHERE motor_id = v_motor) <> 1 THEN
    RAISE EXCEPTION 'guarda: esperava UM registro de importacao do motor. Nada foi gravado.';
  END IF;
END
$guarda$;

UPDATE public.orcamentista_importacao i
   SET regras = 3718, tipologias = 98
 WHERE i.motor_id = (SELECT m.id FROM public.orcamentista_motor m JOIN public.orcamentista_fornecedor f ON f.id = m.fornecedor_id
                      WHERE f.nome ILIKE 'veza%' AND m.nome = 'VEZA Alumínio v1' AND m.arquivado_em IS NULL);

DO $verifica$
DECLARE
  v_motor uuid;
BEGIN
  SELECT m.id INTO v_motor FROM public.orcamentista_motor m JOIN public.orcamentista_fornecedor f ON f.id = m.fornecedor_id
   WHERE f.nome ILIKE 'veza%' AND m.nome = 'VEZA Alumínio v1' AND m.arquivado_em IS NULL;
  IF (SELECT count(*) FROM public.orcamentista_motor_regra WHERE motor_id = v_motor) <> 3718 THEN RAISE EXCEPTION 'verifica: orcamentista_motor_regra tem % linhas (esperado 3718)', (SELECT count(*) FROM public.orcamentista_motor_regra WHERE motor_id = v_motor); END IF;
  IF (SELECT count(*) FROM public.orcamentista_motor_tipologia WHERE motor_id = v_motor) <> 98 THEN RAISE EXCEPTION 'verifica: orcamentista_motor_tipologia tem % linhas (esperado 98)', (SELECT count(*) FROM public.orcamentista_motor_tipologia WHERE motor_id = v_motor); END IF;
  IF (SELECT count(*) FROM public.orcamentista_motor_formula_familia WHERE motor_id = v_motor) <> 413 THEN RAISE EXCEPTION 'verifica: orcamentista_motor_formula_familia tem % linhas (esperado 413)', (SELECT count(*) FROM public.orcamentista_motor_formula_familia WHERE motor_id = v_motor); END IF;
  IF (SELECT count(*) FROM public.orcamentista_motor_tipologia_detalhe WHERE motor_id = v_motor) <> 113 THEN RAISE EXCEPTION 'verifica: orcamentista_motor_tipologia_detalhe tem % linhas (esperado 113)', (SELECT count(*) FROM public.orcamentista_motor_tipologia_detalhe WHERE motor_id = v_motor); END IF;
  IF (SELECT count(*) FROM public.orcamentista_motor_tipologia_tempo WHERE motor_id = v_motor) <> 113 THEN RAISE EXCEPTION 'verifica: orcamentista_motor_tipologia_tempo tem % linhas (esperado 113)', (SELECT count(*) FROM public.orcamentista_motor_tipologia_tempo WHERE motor_id = v_motor); END IF;
  IF (SELECT count(*) FROM public.orcamentista_motor_formula WHERE motor_id = v_motor) <> 208 THEN RAISE EXCEPTION 'verifica: orcamentista_motor_formula tem % linhas (esperado 208)', (SELECT count(*) FROM public.orcamentista_motor_formula WHERE motor_id = v_motor); END IF;
  IF (SELECT count(*) FROM public.orcamentista_motor_perfil WHERE motor_id = v_motor) <> 3964 THEN RAISE EXCEPTION 'verifica: orcamentista_motor_perfil tem % linhas (esperado 3964)', (SELECT count(*) FROM public.orcamentista_motor_perfil WHERE motor_id = v_motor); END IF;
  IF (SELECT count(*) FROM public.orcamentista_motor_vidro WHERE motor_id = v_motor) <> 115 THEN RAISE EXCEPTION 'verifica: orcamentista_motor_vidro tem % linhas (esperado 115)', (SELECT count(*) FROM public.orcamentista_motor_vidro WHERE motor_id = v_motor); END IF;
  IF (SELECT count(*) FROM public.orcamentista_motor_baguete WHERE motor_id = v_motor) <> 124 THEN RAISE EXCEPTION 'verifica: orcamentista_motor_baguete tem % linhas (esperado 124)', (SELECT count(*) FROM public.orcamentista_motor_baguete WHERE motor_id = v_motor); END IF;
  IF (SELECT count(*) FROM public.orcamentista_motor_insumo WHERE motor_id = v_motor) <> 2375 THEN RAISE EXCEPTION 'verifica: orcamentista_motor_insumo tem % linhas (esperado 2375)', (SELECT count(*) FROM public.orcamentista_motor_insumo WHERE motor_id = v_motor); END IF;
  IF (SELECT count(*) FROM public.orcamentista_motor_variavel WHERE motor_id = v_motor) <> 901 THEN RAISE EXCEPTION 'verifica: orcamentista_motor_variavel tem % linhas (esperado 901)', (SELECT count(*) FROM public.orcamentista_motor_variavel WHERE motor_id = v_motor); END IF;
  IF (SELECT count(*) FROM public.orcamentista_motor_validacao WHERE motor_id = v_motor) <> 113 THEN RAISE EXCEPTION 'verifica: orcamentista_motor_validacao tem % linhas (esperado 113)', (SELECT count(*) FROM public.orcamentista_motor_validacao WHERE motor_id = v_motor); END IF;
  IF (SELECT count(*) FROM public.orcamentista_motor_otimizacao WHERE motor_id = v_motor) <> 84 THEN RAISE EXCEPTION 'verifica: orcamentista_motor_otimizacao tem % linhas (esperado 84)', (SELECT count(*) FROM public.orcamentista_motor_otimizacao WHERE motor_id = v_motor); END IF;
  IF (SELECT count(*) FROM public.orcamentista_importacao WHERE motor_id = v_motor AND regras = 3718 AND tipologias = 98) <> 1 THEN
    RAISE EXCEPTION 'verifica: o registro da importacao nao ficou com as contagens do motor';
  END IF;
  -- nenhuma regra com virgula decimal ficou (o avaliador a recusa)
  IF (SELECT count(*) FROM public.orcamentista_motor_perfil WHERE motor_id = v_motor AND (medida ~ '\d,\d' OR qtd ~ '\d,\d')) <> 0 THEN
    RAISE EXCEPTION 'verifica: ha perfis com virgula decimal';
  END IF;
END
$verifica$;

COMMIT;
