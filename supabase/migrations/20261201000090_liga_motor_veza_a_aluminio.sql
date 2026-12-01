-- 20261201000090 — liga o motor "VEZA Alumínio v1" às etapas 1 e 2 da família ALUMINIO do tenant De Paula (pedido 0094, 01/12/2026).
--
-- O QUE FAZ: em `orcamentista_familia_etapa`, nas linhas do tenant De Paula com família ALUMINIO e número 1 ou 2, grava `motor_id` = o motor da
-- 20261201000001 e `motor_familia_exigida` = 'ALUMINIO' (a CHECK da tabela exige exigida = família; a FK (motor_id, motor_familia_exigida) aponta a
-- ligação `orcamentista_motor_familia`, que a 20261201000001 criou). É UPDATE de duas colunas, em linha de UM tenant, com `tenant_id` no WHERE.
-- O QUE NÃO FAZ: não toca etapa de outro tenant, de outra família ou de outro número; não troca motor que já esteja ligado (a guarda aborta);
-- não apaga nada; não grava natureza de variável.
-- Roda DEPOIS da carga (20261201000001, 10-49) e da conferência (20261201000050): a guarda exige o motor completo, para nenhuma etapa apontar motor pela metade.
-- GUARDA: o motor existe e está completo (registro da importação com as contagens da conferência); UM tenant De Paula; as etapas 1 e 2 da família ALUMINIO existem nele e estão SEM motor (ou já neste motor).
-- VERIFICA: as etapas ligadas são as mesmas da guarda, todas com este motor e 'ALUMINIO'; nenhuma outra etapa do banco mudou de motor.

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
    RAISE EXCEPTION 'guarda: o motor "VEZA Alumínio v1" nao existe (a carga 20261201000001 nao foi aplicada). Nada foi gravado.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_importacao i WHERE i.motor_id = v_motor AND i.regras = 3718 AND i.tipologias = 98)
     OR (SELECT count(*) FROM public.orcamentista_motor_perfil p WHERE p.motor_id = v_motor) <> 3964 THEN
    RAISE EXCEPTION 'guarda: o motor "VEZA Alumínio v1" nao esta completo (a conferencia 20261201000050 nao rodou). Nada foi gravado.';
  END IF;
  SELECT count(*) INTO v_n FROM public.tenants t WHERE t.name ILIKE '%de paula%';
  IF v_n <> 1 THEN
    RAISE EXCEPTION 'guarda: esperava UM tenant De Paula, achei %. Nada foi gravado.', v_n;
  END IF;
  SELECT t.id INTO v_tenant FROM public.tenants t WHERE t.name ILIKE '%de paula%';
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

UPDATE public.orcamentista_familia_etapa e
   SET motor_id = (SELECT m.id FROM public.orcamentista_motor m JOIN public.orcamentista_fornecedor f ON f.id = m.fornecedor_id
                    WHERE f.nome ILIKE 'veza%' AND m.nome = 'VEZA Alumínio v1' AND m.arquivado_em IS NULL),
       motor_familia_exigida = 'ALUMINIO',
       atualizado_em = now()
 WHERE e.tenant_id = (SELECT t.id FROM public.tenants t WHERE t.name ILIKE '%de paula%')
   AND e.familia = 'ALUMINIO' AND e.numero IN (1, 2);

DO $verifica$
DECLARE
  v_motor  uuid;
  v_tenant uuid;
  v_n      integer;
BEGIN
  SELECT m.id INTO v_motor FROM public.orcamentista_motor m JOIN public.orcamentista_fornecedor f ON f.id = m.fornecedor_id
   WHERE f.nome ILIKE 'veza%' AND m.nome = 'VEZA Alumínio v1' AND m.arquivado_em IS NULL;
  SELECT t.id INTO v_tenant FROM public.tenants t WHERE t.name ILIKE '%de paula%';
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
