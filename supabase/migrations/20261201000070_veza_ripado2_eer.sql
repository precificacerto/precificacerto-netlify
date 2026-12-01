-- 20261201000070_veza_ripado2_eer — a tipologia "RIPADO 2 /VEZA" do motor "VEZA Aluminio v1" passa a calcular (pedido 0095, item 4; decisao do PO, 01/12/2026).
--
-- O QUE ERA: as formulas de RP-043 e RP-044 usam o nome ESPACOENTRERIPADO (com cedilha e til), que nao e variavel de aba nenhuma; a variavel cadastrada e a
-- EER ("ESPACO ENTRE RIPADO", padrao 1, unica opcao "1 = 50.00 NAO [1]", que e quebrada). A tipologia recusava, nomeando a variavel (VARIAVEL_SEM_VALOR).
-- O QUE FAZ (so este motor, so UPDATE, nenhuma linha entra nem sai):
--   1. nas formulas das regras RP-043/RP-044 (orcamentista_motor_regra.formula_qtde, 4 linhas) e nos perfis RP-043/VEZA e RP-044/VEZA da RIPADO 2
--      (orcamentista_motor_perfil.qtd, 4 linhas), troca ESPACOENTRERIPADO por EER;
--   2. EER passa a medida em mm que o vendedor informa: SEM padrao (padrao nulo) e faixa 5-60 (min_max, como as outras medidas do motor); a opcao quebrada
--      "50.00 NAO" sai do campo opcoes (que fica nulo: medida nao tem lista). As opcoes vistas nos orcamentos (5, 10, 15, 20, 25, 30, 50, 60) ficam como
--      referencia na faixa, nao como lista. Sem a medida o motor recusa NOMEANDO EER: a duvida bloqueia o levantamento (decisao do PO, item 2c).
-- Formula de referencia da engenharia reversa: n. de ripas = TRUNC((L+62)/(43+EER)).
-- GUARDA (aborta, nada e alterado): o motor nao existe; ou as 4+4 linhas com o nome antigo nao sao as medidas; ou a linha da EER nao e a de antes.
-- Reaplicar e seguro: se nada mais tem o nome antigo e a EER ja esta nova, a guarda deixa passar e a verificacao confere.
-- VERIFICA (aborta): nenhuma linha do motor com o nome antigo; 4+4 linhas com EER; EER sem padrao, min_max 5-60, sem opcoes.

BEGIN;

DO $guarda$
DECLARE
  v_motor uuid;
  v_antigo constant text := 'ESPA' || chr(199) || 'OENTRERIPADO';
  n_r int; n_p int; v_eer record;
BEGIN
  SELECT m.id INTO v_motor FROM public.orcamentista_motor m JOIN public.orcamentista_fornecedor f ON f.id = m.fornecedor_id
   WHERE f.nome ILIKE 'veza%' AND m.nome = 'VEZA Alum' || chr(237) || 'nio v1' AND m.arquivado_em IS NULL;
  IF v_motor IS NULL THEN RAISE EXCEPTION 'guarda: o motor "VEZA Aluminio v1" nao existe. Nada foi alterado.'; END IF;
  SELECT count(*) INTO n_r FROM public.orcamentista_motor_regra WHERE motor_id = v_motor AND position(v_antigo IN coalesce(formula_qtde, '')) > 0;
  SELECT count(*) INTO n_p FROM public.orcamentista_motor_perfil WHERE motor_id = v_motor AND position(v_antigo IN coalesce(qtd, '')) > 0;
  IF NOT ((n_r = 4 AND n_p = 4) OR (n_r = 0 AND n_p = 0)) THEN
    RAISE EXCEPTION 'guarda: % regras e % perfis com o nome antigo (esperado 4 e 4, ou 0 e 0 se ja corrigido). Nada foi alterado.', n_r, n_p;
  END IF;
  IF n_r = 4 AND EXISTS (SELECT 1 FROM public.orcamentista_motor_regra WHERE motor_id = v_motor AND position(v_antigo IN coalesce(formula_qtde, '')) > 0
                            AND codigo NOT IN ('RP-043', 'RP-044')) THEN
    RAISE EXCEPTION 'guarda: o nome antigo aparece numa regra fora de RP-043/RP-044. Nada foi alterado.';
  END IF;
  IF n_p = 4 AND EXISTS (SELECT 1 FROM public.orcamentista_motor_perfil WHERE motor_id = v_motor AND position(v_antigo IN coalesce(qtd, '')) > 0
                            AND tipologia <> 'RIPADO 2 /VEZA') THEN
    RAISE EXCEPTION 'guarda: o nome antigo aparece num perfil fora da RIPADO 2. Nada foi alterado.';
  END IF;
  SELECT * INTO v_eer FROM public.orcamentista_motor_variavel WHERE motor_id = v_motor AND tipologia = 'RIPADO 2 /VEZA' AND variavel = 'EER';
  IF NOT FOUND THEN RAISE EXCEPTION 'guarda: a variavel EER da RIPADO 2 nao existe no motor. Nada foi alterado.'; END IF;
  IF n_r = 4 AND (v_eer.padrao IS DISTINCT FROM '1' OR v_eer.opcoes IS DISTINCT FROM '1 = 50.00 N' || chr(195) || 'O [1]') THEN
    RAISE EXCEPTION 'guarda: a EER nao e a de antes (padrao %, opcoes %). Nada foi alterado.', v_eer.padrao, v_eer.opcoes;
  END IF;
END
$guarda$;

DO $corrige$
DECLARE
  v_motor uuid;
  v_antigo constant text := 'ESPA' || chr(199) || 'OENTRERIPADO';
BEGIN
  SELECT m.id INTO v_motor FROM public.orcamentista_motor m JOIN public.orcamentista_fornecedor f ON f.id = m.fornecedor_id
   WHERE f.nome ILIKE 'veza%' AND m.nome = 'VEZA Alum' || chr(237) || 'nio v1' AND m.arquivado_em IS NULL;
  UPDATE public.orcamentista_motor_regra SET formula_qtde = replace(formula_qtde, v_antigo, 'EER')
   WHERE motor_id = v_motor AND position(v_antigo IN coalesce(formula_qtde, '')) > 0;
  UPDATE public.orcamentista_motor_perfil SET qtd = replace(qtd, v_antigo, 'EER')
   WHERE motor_id = v_motor AND position(v_antigo IN coalesce(qtd, '')) > 0;
  UPDATE public.orcamentista_motor_variavel SET padrao = NULL, min_max = '5' || chr(8211) || '60', opcoes = NULL
   WHERE motor_id = v_motor AND tipologia = 'RIPADO 2 /VEZA' AND variavel = 'EER';
END
$corrige$;

DO $verifica$
DECLARE
  v_motor uuid;
  v_antigo constant text := 'ESPA' || chr(199) || 'OENTRERIPADO';
  n int; v_eer record;
BEGIN
  SELECT m.id INTO v_motor FROM public.orcamentista_motor m JOIN public.orcamentista_fornecedor f ON f.id = m.fornecedor_id
   WHERE f.nome ILIKE 'veza%' AND m.nome = 'VEZA Alum' || chr(237) || 'nio v1' AND m.arquivado_em IS NULL;
  SELECT count(*) INTO n FROM public.orcamentista_motor_regra WHERE motor_id = v_motor AND position(v_antigo IN coalesce(formula_qtde, '')) > 0;
  IF n <> 0 THEN RAISE EXCEPTION 'verificacao: % regras ainda com o nome antigo.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_motor_perfil WHERE motor_id = v_motor AND position(v_antigo IN coalesce(qtd, '')) > 0;
  IF n <> 0 THEN RAISE EXCEPTION 'verificacao: % perfis ainda com o nome antigo.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_motor_regra WHERE motor_id = v_motor AND codigo IN ('RP-043', 'RP-044') AND formula_qtde LIKE '%+EER))';
  IF n <> 4 THEN RAISE EXCEPTION 'verificacao: % regras RP-043/RP-044 com EER, esperadas 4.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_motor_perfil WHERE motor_id = v_motor AND tipologia = 'RIPADO 2 /VEZA' AND qtd LIKE '%+EER))';
  IF n <> 4 THEN RAISE EXCEPTION 'verificacao: % perfis da RIPADO 2 com EER, esperados 4.', n; END IF;
  SELECT * INTO v_eer FROM public.orcamentista_motor_variavel WHERE motor_id = v_motor AND tipologia = 'RIPADO 2 /VEZA' AND variavel = 'EER';
  IF v_eer.padrao IS NOT NULL OR v_eer.opcoes IS NOT NULL OR v_eer.min_max IS DISTINCT FROM '5' || chr(8211) || '60' THEN
    RAISE EXCEPTION 'verificacao: a EER nao ficou sem padrao, sem opcoes e com a faixa 5-60 (padrao %, opcoes %, min_max %).', v_eer.padrao, v_eer.opcoes, v_eer.min_max;
  END IF;
  RAISE NOTICE 'RIPADO 2: 4 regras e 4 perfis com EER; EER sem padrao, faixa 5-60, sem a opcao quebrada';
END
$verifica$;

COMMIT;
