-- 0132 (PO 04/12/2026): persiana PVC — a lâmina é SÓ a COM ventilação (1317 + sufixo da cor; branco = 13171) em todas as tipologias do motor PVC.
-- Motor PVC 259035a9-2448-4b2a-81fa-5626e5fa985b, tabela orcamentista_motor_regra. SÓ UPDATE (sem DROP, sem DELETE).
--  1. as 15 linhas do 13171: a quantidade passa a ser TODAS as palhetas (tira o ROUND(X*0,8) / ROUND(X*0.8): fica X, e o multiplicador da linha, se houver);
--  2. as 15 linhas da 1317.1 (sem ventilação) NAO sao apagadas: a condição ganha "and (PP=0)", que nunca é verdadeira com PP=57 — a linha para de ser usada pelas
--     tipologias, e o PO pode apagar depois com -- AUTORIZADO-PO. A 1317.1 continua na tabela de preços e no catálogo (nada tocado lá).
BEGIN;

DO $guarda$
DECLARE com_vent int; sem_vent int; fora_do_padrao int;
BEGIN
  SELECT count(*) INTO com_vent FROM public.orcamentista_motor_regra WHERE motor_id = '259035a9-2448-4b2a-81fa-5626e5fa985b' AND codigo = '13171';
  SELECT count(*) INTO sem_vent FROM public.orcamentista_motor_regra WHERE motor_id = '259035a9-2448-4b2a-81fa-5626e5fa985b' AND codigo = '1317.1';
  IF com_vent <> 15 OR sem_vent <> 15 THEN RAISE EXCEPTION '0132: esperava 15 linhas de 13171 e 15 de 1317.1 no motor PVC; achei % e %', com_vent, sem_vent; END IF;
  SELECT count(*) INTO fora_do_padrao FROM public.orcamentista_motor_regra
   WHERE motor_id = '259035a9-2448-4b2a-81fa-5626e5fa985b' AND codigo = '13171'
     AND formula_qtde !~ '^ROUND\((QTPAL|PLHT)\*0[,.]8\)(\*2)?$';
  IF fora_do_padrao > 0 THEN RAISE EXCEPTION '0132: % linha(s) de 13171 com a quantidade fora do padrao esperado; nada foi alterado', fora_do_padrao; END IF;
END
$guarda$;

UPDATE public.orcamentista_motor_regra
   SET formula_qtde = regexp_replace(formula_qtde, '^ROUND\((QTPAL|PLHT)\*0[,.]8\)', '\1')
 WHERE motor_id = '259035a9-2448-4b2a-81fa-5626e5fa985b' AND codigo = '13171';

UPDATE public.orcamentista_motor_regra
   SET condicao = condicao || ' and (PP=0)'
 WHERE motor_id = '259035a9-2448-4b2a-81fa-5626e5fa985b' AND codigo = '1317.1' AND condicao NOT LIKE '%(PP=0)%';

DO $verifica$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_motor_regra WHERE motor_id = '259035a9-2448-4b2a-81fa-5626e5fa985b' AND codigo = '13171' AND formula_qtde ~ 'ROUND';
  IF n <> 0 THEN RAISE EXCEPTION '0132: % linha(s) de 13171 ainda com ROUND', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_motor_regra WHERE motor_id = '259035a9-2448-4b2a-81fa-5626e5fa985b' AND codigo = '1317.1' AND condicao NOT LIKE '%(PP=0)%';
  IF n <> 0 THEN RAISE EXCEPTION '0132: % linha(s) de 1317.1 ainda ativas', n; END IF;
  -- DP-69, MD=1: todas as palhetas x 2 (74 = 60 + 14 com PLHT=37); MD=2: todas as palhetas
  SELECT count(*) INTO n FROM public.orcamentista_motor_regra WHERE motor_id = '259035a9-2448-4b2a-81fa-5626e5fa985b' AND codigo = '13171'
    AND tipologias @> ARRAY['DP-69'] AND ((condicao LIKE '(MD=1)%' AND formula_qtde = 'PLHT*2') OR (condicao LIKE '(MD=2)%' AND formula_qtde = 'PLHT'));
  IF n <> 2 THEN RAISE EXCEPTION '0132: DP-69 nao ficou com PLHT*2 (MD=1) e PLHT (MD=2): %', n; END IF;
  -- DP-17 (mesmo grupo): idem
  SELECT count(*) INTO n FROM public.orcamentista_motor_regra WHERE motor_id = '259035a9-2448-4b2a-81fa-5626e5fa985b' AND codigo = '13171'
    AND tipologias @> ARRAY['DP-17'] AND ((condicao LIKE '(MD=1)%' AND formula_qtde = 'PLHT*2') OR (condicao LIKE '(MD=2)%' AND formula_qtde = 'PLHT'));
  IF n <> 2 THEN RAISE EXCEPTION '0132: DP-17 nao ficou com PLHT*2 (MD=1) e PLHT (MD=2): %', n; END IF;
END
$verifica$;

COMMIT;
