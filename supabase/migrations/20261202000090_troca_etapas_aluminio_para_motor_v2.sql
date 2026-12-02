-- 20261202000090 — ÚLTIMA MIGRAÇÃO DO 0099 PARTE 1: troca as etapas 1 e 2 da família ALUMINIO do tenant De Paula do motor "VEZA Alumínio v1" para o "VEZA Alumínio v2"
-- (pedido 0099, 02/12/2026), depois da carga (20261202000001..50) e da natureza da v2 (20261202000060). A v1 NÃO é apagada nem alterada.
-- GUARDA (aborta sem trocar nada): totais do motor v2 (conferidos um a um); natureza ALUMINIO da De Paula com as 388 linhas; as etapas 1 e 2 existem e estão na v1 ou já na v2 (outro motor aborta).
-- VERIFICA: as duas etapas ficaram com o motor v2 e 'ALUMINIO'; só elas apontam o motor v2.

BEGIN;

DO $guarda$
DECLARE
  v_motor  uuid;
  v_tenant uuid;
  v_n      integer;
  v_outro  integer;
BEGIN
  SELECT m.id INTO v_motor FROM public.orcamentista_motor m JOIN public.orcamentista_fornecedor f ON f.id = m.fornecedor_id
   WHERE f.nome ILIKE 'veza%' AND m.nome = 'VEZA Alumínio v2' AND m.arquivado_em IS NULL;
  IF v_motor IS NULL THEN
    RAISE EXCEPTION 'guarda: o motor "VEZA Alumínio v2" nao existe (a 20261201000001 nao foi aplicada). Nada foi gravado.';
  END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_regra WHERE motor_id = v_motor;
  IF v_n <> 3695 THEN RAISE EXCEPTION 'verifica: regras % (esperado 3695); falta lote da carga, nada foi trocado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia WHERE motor_id = v_motor;
  IF v_n <> 98 THEN RAISE EXCEPTION 'verifica: tipologias % (esperado 98); falta lote da carga, nada foi trocado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_formula_familia WHERE motor_id = v_motor;
  IF v_n <> 448 THEN RAISE EXCEPTION 'verifica: formulas % (esperado 448); falta lote da carga, nada foi trocado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia_detalhe WHERE motor_id = v_motor;
  IF v_n <> 113 THEN RAISE EXCEPTION 'verifica: detalhes % (esperado 113); falta lote da carga, nada foi trocado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia_tempo WHERE motor_id = v_motor;
  IF v_n <> 113 THEN RAISE EXCEPTION 'verifica: tempos % (esperado 113); falta lote da carga, nada foi trocado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_formula WHERE motor_id = v_motor;
  IF v_n <> 312 THEN RAISE EXCEPTION 'verifica: formulas_da_tipologia % (esperado 312); falta lote da carga, nada foi trocado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_perfil WHERE motor_id = v_motor;
  IF v_n <> 3964 THEN RAISE EXCEPTION 'verifica: perfis % (esperado 3964); falta lote da carga, nada foi trocado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_vidro WHERE motor_id = v_motor;
  IF v_n <> 115 THEN RAISE EXCEPTION 'verifica: vidros % (esperado 115); falta lote da carga, nada foi trocado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_baguete WHERE motor_id = v_motor;
  IF v_n <> 124 THEN RAISE EXCEPTION 'verifica: baguetes % (esperado 124); falta lote da carga, nada foi trocado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_insumo WHERE motor_id = v_motor;
  IF v_n <> 2375 THEN RAISE EXCEPTION 'verifica: insumos % (esperado 2375); falta lote da carga, nada foi trocado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_variavel WHERE motor_id = v_motor;
  IF v_n <> 1088 THEN RAISE EXCEPTION 'verifica: variaveis_da_tipologia % (esperado 1088); falta lote da carga, nada foi trocado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_validacao WHERE motor_id = v_motor;
  IF v_n <> 2 THEN RAISE EXCEPTION 'verifica: validacoes % (esperado 2); falta lote da carga, nada foi trocado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_otimizacao WHERE motor_id = v_motor;
  IF v_n <> 7 THEN RAISE EXCEPTION 'verifica: otimizacao % (esperado 7); falta lote da carga, nada foi trocado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND familia = 'ALUMINIO' AND variavel <> 'VIDRO';
  IF v_n <> 388 THEN RAISE EXCEPTION 'guarda: natureza ALUMINIO da De Paula tem % linhas (esperado 388, a 20261202000060). Nada foi trocado.', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.tenants t WHERE t.id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND t.name ILIKE '%de paula%';
  IF v_n <> 1 THEN
    RAISE EXCEPTION 'guarda: esperava o tenant De Paula (20e08592..., "Esquadrias De Paula Ltda"; ha OUTRO tenant De Paula sem etapa ALUMINIO), achei %. Nada foi gravado.', v_n;
  END IF;
  SELECT t.id INTO v_tenant FROM public.tenants t WHERE t.id = '20e08592-f957-4e72-b7eb-251387e34eb9';
  SELECT count(*), count(*) FILTER (WHERE e.motor_id IS NOT NULL AND e.motor_id <> v_motor AND e.motor_id IS DISTINCT FROM (SELECT m1.id FROM public.orcamentista_motor m1 JOIN public.orcamentista_fornecedor f1 ON f1.id = m1.fornecedor_id WHERE f1.nome ILIKE 'veza%' AND m1.nome = 'VEZA Alumínio v1' AND m1.arquivado_em IS NULL)) INTO v_n, v_outro
    FROM public.orcamentista_familia_etapa e WHERE e.tenant_id = v_tenant AND e.familia = 'ALUMINIO' AND e.numero IN (1, 2);
  IF v_n = 0 THEN
    RAISE EXCEPTION 'guarda: o tenant De Paula nao tem as etapas 1 e 2 da familia ALUMINIO. Nada foi gravado.';
  END IF;
  IF v_outro > 0 THEN
    RAISE EXCEPTION 'guarda: % etapa(s) 1/2 da familia ALUMINIO tem motor que nao e a v1 da VEZA; este arquivo so troca v1 por v2. Nada foi gravado.', v_outro;
  END IF;
END
$guarda$;

UPDATE public.orcamentista_familia_etapa e
   SET motor_id = (SELECT m.id FROM public.orcamentista_motor m JOIN public.orcamentista_fornecedor f ON f.id = m.fornecedor_id
                    WHERE f.nome ILIKE 'veza%' AND m.nome = 'VEZA Alumínio v2' AND m.arquivado_em IS NULL),
       motor_familia_exigida = 'ALUMINIO',
       atualizado_em = now()
 WHERE e.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9'
   AND e.familia = 'ALUMINIO' AND e.numero IN (1, 2);

DO $verifica$
DECLARE
  v_motor  uuid;
  v_tenant uuid;
  v_n      integer;
BEGIN
  SELECT m.id INTO v_motor FROM public.orcamentista_motor m JOIN public.orcamentista_fornecedor f ON f.id = m.fornecedor_id
   WHERE f.nome ILIKE 'veza%' AND m.nome = 'VEZA Alumínio v2' AND m.arquivado_em IS NULL;
  SELECT t.id INTO v_tenant FROM public.tenants t WHERE t.id = '20e08592-f957-4e72-b7eb-251387e34eb9';
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_regra WHERE motor_id = v_motor;
  IF v_n <> 3695 THEN RAISE EXCEPTION 'verifica: regras % (esperado 3695); falta lote da carga, nada foi trocado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia WHERE motor_id = v_motor;
  IF v_n <> 98 THEN RAISE EXCEPTION 'verifica: tipologias % (esperado 98); falta lote da carga, nada foi trocado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_formula_familia WHERE motor_id = v_motor;
  IF v_n <> 448 THEN RAISE EXCEPTION 'verifica: formulas % (esperado 448); falta lote da carga, nada foi trocado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia_detalhe WHERE motor_id = v_motor;
  IF v_n <> 113 THEN RAISE EXCEPTION 'verifica: detalhes % (esperado 113); falta lote da carga, nada foi trocado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia_tempo WHERE motor_id = v_motor;
  IF v_n <> 113 THEN RAISE EXCEPTION 'verifica: tempos % (esperado 113); falta lote da carga, nada foi trocado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_formula WHERE motor_id = v_motor;
  IF v_n <> 312 THEN RAISE EXCEPTION 'verifica: formulas_da_tipologia % (esperado 312); falta lote da carga, nada foi trocado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_perfil WHERE motor_id = v_motor;
  IF v_n <> 3964 THEN RAISE EXCEPTION 'verifica: perfis % (esperado 3964); falta lote da carga, nada foi trocado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_vidro WHERE motor_id = v_motor;
  IF v_n <> 115 THEN RAISE EXCEPTION 'verifica: vidros % (esperado 115); falta lote da carga, nada foi trocado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_baguete WHERE motor_id = v_motor;
  IF v_n <> 124 THEN RAISE EXCEPTION 'verifica: baguetes % (esperado 124); falta lote da carga, nada foi trocado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_insumo WHERE motor_id = v_motor;
  IF v_n <> 2375 THEN RAISE EXCEPTION 'verifica: insumos % (esperado 2375); falta lote da carga, nada foi trocado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_variavel WHERE motor_id = v_motor;
  IF v_n <> 1088 THEN RAISE EXCEPTION 'verifica: variaveis_da_tipologia % (esperado 1088); falta lote da carga, nada foi trocado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_validacao WHERE motor_id = v_motor;
  IF v_n <> 2 THEN RAISE EXCEPTION 'verifica: validacoes % (esperado 2); falta lote da carga, nada foi trocado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_otimizacao WHERE motor_id = v_motor;
  IF v_n <> 7 THEN RAISE EXCEPTION 'verifica: otimizacao % (esperado 7); falta lote da carga, nada foi trocado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_familia_etapa e
   WHERE e.tenant_id = v_tenant AND e.familia = 'ALUMINIO' AND e.numero IN (1, 2) AND (e.motor_id IS DISTINCT FROM v_motor OR e.motor_familia_exigida IS DISTINCT FROM 'ALUMINIO');
  IF v_n <> 0 THEN RAISE EXCEPTION 'verifica: % etapa(s) 1/2 ALUMINIO do De Paula nao ficaram com o motor VEZA', v_n; END IF;
  -- o motor so aparece nas etapas deste tenant, familia ALUMINIO, numero 1 ou 2
  SELECT count(*) INTO v_n FROM public.orcamentista_familia_etapa e
   WHERE e.motor_id = v_motor AND NOT (e.tenant_id = v_tenant AND e.familia = 'ALUMINIO' AND e.numero IN (1, 2));
  IF v_n <> 0 THEN RAISE EXCEPTION 'verifica: % etapa(s) fora do escopo apontam o motor VEZA', v_n; END IF;
END
$verifica$;

COMMIT;
