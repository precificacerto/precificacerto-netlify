-- 20261201000060 — ÚLTIMA PARTE: confere a carga INTEIRA e SÓ ENTÃO liga o motor "VEZA Alumínio v1" às etapas 1 e 2 da família ALUMINIO do tenant De Paula (pedido 0094, 01/12/2026).
--
-- O QUE FAZ: em `orcamentista_familia_etapa`, nas linhas do tenant De Paula com família ALUMINIO e número 1 ou 2, grava `motor_id` = o motor da
-- 20261201000001 e `motor_familia_exigida` = 'ALUMINIO' (a CHECK da tabela exige exigida = família; a FK (motor_id, motor_familia_exigida) aponta a
-- ligação `orcamentista_motor_familia`, que a 20261201000001 criou). É UPDATE de duas colunas, em linha de UM tenant, com `tenant_id` no WHERE.
-- O QUE NÃO FAZ: não toca etapa de outro tenant, de outra família ou de outro número; não troca motor que já esteja ligado (a guarda aborta);
-- não apaga nada; não grava natureza de variável.
-- GUARDA: o motor existe; UM tenant De Paula; as etapas 1 e 2 da família ALUMINIO existem nele e estão SEM motor (ou já neste motor).
-- VERIFICA: as etapas ligadas são as mesmas da guarda, todas com este motor e 'ALUMINIO'; nenhuma outra etapa do banco mudou de motor.

-- @@CONTAGENS {"regras":3718,"tipologias":98,"normalizados":0}
-- ORDEM (pedido do PO, 01/12/2026): a ligação das etapas vai SÓ aqui, depois da semente e de todos os lotes de carga; a guarda abaixo confere o TOTAL de cada tabela
-- do motor e aborta sem ligar nada se um lote do meio faltou. Assim a família ALUMINIO nunca usa motor pela metade. Também acerta o registro da importação.

BEGIN;

DO $guarda$
DECLARE
  v_motor  uuid;
  v_tenant uuid;
  v_n      integer;
  v_outro  integer;
BEGIN
  SELECT m.id INTO v_motor FROM public.orcamentista_motor m JOIN public.orcamentista_fornecedor f ON f.id = m.fornecedor_id
   WHERE f.nome ILIKE 'veza%' AND m.nome = 'VEZA Alumínio v1' AND m.arquivado_em IS NULL;
  IF v_motor IS NULL THEN
    RAISE EXCEPTION 'guarda: o motor "VEZA Alumínio v1" nao existe (a 20261201000001 nao foi aplicada). Nada foi gravado.';
  END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_regra WHERE motor_id = v_motor;
  IF v_n <> 3718 THEN RAISE EXCEPTION 'verifica: regras % (esperado 3718); falta lote da carga, nada foi ligado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia WHERE motor_id = v_motor;
  IF v_n <> 98 THEN RAISE EXCEPTION 'verifica: tipologias % (esperado 98); falta lote da carga, nada foi ligado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_formula_familia WHERE motor_id = v_motor;
  IF v_n <> 413 THEN RAISE EXCEPTION 'verifica: formulas % (esperado 413); falta lote da carga, nada foi ligado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia_detalhe WHERE motor_id = v_motor;
  IF v_n <> 113 THEN RAISE EXCEPTION 'verifica: detalhes % (esperado 113); falta lote da carga, nada foi ligado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia_tempo WHERE motor_id = v_motor;
  IF v_n <> 113 THEN RAISE EXCEPTION 'verifica: tempos % (esperado 113); falta lote da carga, nada foi ligado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_formula WHERE motor_id = v_motor;
  IF v_n <> 208 THEN RAISE EXCEPTION 'verifica: formulas_da_tipologia % (esperado 208); falta lote da carga, nada foi ligado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_perfil WHERE motor_id = v_motor;
  IF v_n <> 3964 THEN RAISE EXCEPTION 'verifica: perfis % (esperado 3964); falta lote da carga, nada foi ligado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_vidro WHERE motor_id = v_motor;
  IF v_n <> 115 THEN RAISE EXCEPTION 'verifica: vidros % (esperado 115); falta lote da carga, nada foi ligado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_baguete WHERE motor_id = v_motor;
  IF v_n <> 124 THEN RAISE EXCEPTION 'verifica: baguetes % (esperado 124); falta lote da carga, nada foi ligado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_insumo WHERE motor_id = v_motor;
  IF v_n <> 2375 THEN RAISE EXCEPTION 'verifica: insumos % (esperado 2375); falta lote da carga, nada foi ligado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_variavel WHERE motor_id = v_motor;
  IF v_n <> 901 THEN RAISE EXCEPTION 'verifica: variaveis_da_tipologia % (esperado 901); falta lote da carga, nada foi ligado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_validacao WHERE motor_id = v_motor;
  IF v_n <> 113 THEN RAISE EXCEPTION 'verifica: validacoes % (esperado 113); falta lote da carga, nada foi ligado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_otimizacao WHERE motor_id = v_motor;
  IF v_n <> 7 THEN RAISE EXCEPTION 'verifica: otimizacao % (esperado 7); falta lote da carga, nada foi ligado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.tenants t WHERE t.id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND t.name ILIKE '%de paula%';
  IF v_n <> 1 THEN
    RAISE EXCEPTION 'guarda: esperava o tenant De Paula (20e08592..., "Esquadrias De Paula Ltda"; ha OUTRO tenant De Paula sem etapa ALUMINIO), achei %. Nada foi gravado.', v_n;
  END IF;
  SELECT t.id INTO v_tenant FROM public.tenants t WHERE t.id = '20e08592-f957-4e72-b7eb-251387e34eb9';
  SELECT count(*), count(*) FILTER (WHERE e.motor_id IS NOT NULL AND e.motor_id <> v_motor) INTO v_n, v_outro
    FROM public.orcamentista_familia_etapa e WHERE e.tenant_id = v_tenant AND e.familia = 'ALUMINIO' AND e.numero IN (1, 2);
  IF v_n = 0 THEN
    RAISE EXCEPTION 'guarda: o tenant De Paula nao tem as etapas 1 e 2 da familia ALUMINIO. Nada foi gravado.';
  END IF;
  IF v_outro > 0 THEN
    RAISE EXCEPTION 'guarda: % etapa(s) 1/2 da familia ALUMINIO ja tem OUTRO motor; este arquivo nao troca motor ligado. Nada foi gravado.', v_outro;
  END IF;
END
$guarda$;

UPDATE public.orcamentista_importacao i
   SET regras = 3718, tipologias = 98, normalizados = 0
 WHERE i.motor_id = (SELECT m.id FROM public.orcamentista_motor m JOIN public.orcamentista_fornecedor f ON f.id = m.fornecedor_id
                      WHERE f.nome ILIKE 'veza%' AND m.nome = 'VEZA Alumínio v1' AND m.arquivado_em IS NULL);

UPDATE public.orcamentista_familia_etapa e
   SET motor_id = (SELECT m.id FROM public.orcamentista_motor m JOIN public.orcamentista_fornecedor f ON f.id = m.fornecedor_id
                    WHERE f.nome ILIKE 'veza%' AND m.nome = 'VEZA Alumínio v1' AND m.arquivado_em IS NULL),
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
   WHERE f.nome ILIKE 'veza%' AND m.nome = 'VEZA Alumínio v1' AND m.arquivado_em IS NULL;
  SELECT t.id INTO v_tenant FROM public.tenants t WHERE t.id = '20e08592-f957-4e72-b7eb-251387e34eb9';
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_regra WHERE motor_id = v_motor;
  IF v_n <> 3718 THEN RAISE EXCEPTION 'verifica: regras % (esperado 3718); falta lote da carga, nada foi ligado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia WHERE motor_id = v_motor;
  IF v_n <> 98 THEN RAISE EXCEPTION 'verifica: tipologias % (esperado 98); falta lote da carga, nada foi ligado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_formula_familia WHERE motor_id = v_motor;
  IF v_n <> 413 THEN RAISE EXCEPTION 'verifica: formulas % (esperado 413); falta lote da carga, nada foi ligado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia_detalhe WHERE motor_id = v_motor;
  IF v_n <> 113 THEN RAISE EXCEPTION 'verifica: detalhes % (esperado 113); falta lote da carga, nada foi ligado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia_tempo WHERE motor_id = v_motor;
  IF v_n <> 113 THEN RAISE EXCEPTION 'verifica: tempos % (esperado 113); falta lote da carga, nada foi ligado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_formula WHERE motor_id = v_motor;
  IF v_n <> 208 THEN RAISE EXCEPTION 'verifica: formulas_da_tipologia % (esperado 208); falta lote da carga, nada foi ligado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_perfil WHERE motor_id = v_motor;
  IF v_n <> 3964 THEN RAISE EXCEPTION 'verifica: perfis % (esperado 3964); falta lote da carga, nada foi ligado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_vidro WHERE motor_id = v_motor;
  IF v_n <> 115 THEN RAISE EXCEPTION 'verifica: vidros % (esperado 115); falta lote da carga, nada foi ligado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_baguete WHERE motor_id = v_motor;
  IF v_n <> 124 THEN RAISE EXCEPTION 'verifica: baguetes % (esperado 124); falta lote da carga, nada foi ligado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_insumo WHERE motor_id = v_motor;
  IF v_n <> 2375 THEN RAISE EXCEPTION 'verifica: insumos % (esperado 2375); falta lote da carga, nada foi ligado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_variavel WHERE motor_id = v_motor;
  IF v_n <> 901 THEN RAISE EXCEPTION 'verifica: variaveis_da_tipologia % (esperado 901); falta lote da carga, nada foi ligado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_validacao WHERE motor_id = v_motor;
  IF v_n <> 113 THEN RAISE EXCEPTION 'verifica: validacoes % (esperado 113); falta lote da carga, nada foi ligado', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_otimizacao WHERE motor_id = v_motor;
  IF v_n <> 7 THEN RAISE EXCEPTION 'verifica: otimizacao % (esperado 7); falta lote da carga, nada foi ligado', v_n; END IF;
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
