-- 20261208000500_mao_de_obra_da_familia
--
-- A funcao que GRAVA a mao de obra produtiva da familia (dono do produto, 08/12/2026): "na hora de criar a familia, vai ter que escolher qual e a
-- mao de obra produtiva que esta vinculada aquele produto". A coluna orcamentista_materia_prima.mao_de_obra_id veio da 20261208000400; esta migracao
-- NAO grava dado de conta: so cria a funcao. Depende da 000400 (a guarda aborta sem ela).
--
--   superadmin_definir_mao_de_obra_da_materia_prima(p_tenant, p_por, p_materia_prima, p_mao_de_obra_id)
--       Vincula a familia (a materia-prima da empresa) a uma mao de obra produtiva da MESMA empresa; NULO = a principal. A materia-prima ou a mao de
--       obra de outra empresa recebem a mesma frase da inexistente. A mao de obra ARQUIVADA e recusada (nao se vincula familia nova a ela); a PRINCIPAL
--       tambem: vincular a principal e gravar NULO, e uma so forma evita duas leituras do mesmo fato. Mesmo vinculo nao grava nem loga; a troca loga
--       antes e depois em superadmin_alteracao_log, na mesma transacao.
-- SECURITY DEFINER, search_path fixo, EXECUTE so do service_role (REVOKE de PUBLIC, anon, authenticated). Arquivo ASCII.

BEGIN;

DO $guarda$
BEGIN
  IF to_regclass('public.mao_de_obra_produtiva') IS NULL
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orcamentista_materia_prima' AND column_name = 'mao_de_obra_id')
     OR to_regclass('public.superadmin_alteracao_log') IS NULL THEN
    RAISE EXCEPTION 'guarda: falta a 20261208000400 (mao_de_obra_produtiva e orcamentista_materia_prima.mao_de_obra_id) ou o superadmin_alteracao_log no banco %. Nada foi alterado.', current_database();
  END IF;
END
$guarda$;

CREATE OR REPLACE FUNCTION public.superadmin_definir_mao_de_obra_da_materia_prima(p_tenant uuid, p_por uuid, p_materia_prima uuid, p_mao_de_obra_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_antes public.orcamentista_materia_prima%ROWTYPE;
  v_mo public.mao_de_obra_produtiva%ROWTYPE;
BEGIN
  IF p_tenant IS NULL OR p_materia_prima IS NULL THEN
    RAISE EXCEPTION 'mao de obra da familia: a empresa e a materia-prima sao obrigatorias.' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_antes FROM public.orcamentista_materia_prima WHERE id = p_materia_prima AND tenant_id = p_tenant FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'mao de obra da familia: a materia-prima nao e desta empresa.' USING ERRCODE = 'P0002';
  END IF;
  IF p_mao_de_obra_id IS NOT NULL THEN
    SELECT * INTO v_mo FROM public.mao_de_obra_produtiva WHERE id = p_mao_de_obra_id AND tenant_id = p_tenant;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'mao de obra da familia: a mao de obra nao e desta empresa.' USING ERRCODE = 'P0002';
    END IF;
    IF v_mo.principal THEN
      RAISE EXCEPTION 'mao de obra da familia: a principal se grava como nulo.' USING ERRCODE = '22023';
    END IF;
    IF v_mo.arquivada_em IS NOT NULL THEN
      RAISE EXCEPTION 'mao de obra da familia: a mao de obra esta arquivada.' USING ERRCODE = '22023';
    END IF;
  END IF;
  IF v_antes.mao_de_obra_id IS NOT DISTINCT FROM p_mao_de_obra_id THEN
    RETURN jsonb_build_object('resultado', 'igual', 'mao_de_obra_id', p_mao_de_obra_id);
  END IF;
  UPDATE public.orcamentista_materia_prima SET mao_de_obra_id = p_mao_de_obra_id, atualizado_por = p_por, atualizado_em = now() WHERE id = v_antes.id;
  INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
  VALUES (p_tenant, 'orcamentista_materia_prima', v_antes.id::text, jsonb_build_object('mao_de_obra_id', v_antes.mao_de_obra_id),
          jsonb_build_object('mao_de_obra_id', p_mao_de_obra_id, 'funcao', 'superadmin_definir_mao_de_obra_da_materia_prima'), p_por);
  RETURN jsonb_build_object('resultado', 'trocado', 'mao_de_obra_id', p_mao_de_obra_id);
END
$fn$;
REVOKE ALL ON FUNCTION public.superadmin_definir_mao_de_obra_da_materia_prima(uuid, uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.superadmin_definir_mao_de_obra_da_materia_prima(uuid, uuid, uuid, uuid) TO service_role;

DO $verifica$
DECLARE v_fn record; v_sig text := 'public.superadmin_definir_mao_de_obra_da_materia_prima(uuid, uuid, uuid, uuid)';
BEGIN
  SELECT prosecdef, proconfig INTO v_fn FROM pg_proc WHERE oid = to_regprocedure(v_sig);
  IF NOT FOUND OR NOT v_fn.prosecdef OR v_fn.proconfig IS NULL OR NOT ('search_path=public, pg_temp' = ANY (v_fn.proconfig)) THEN
    RAISE EXCEPTION 'verificacao: % nao existe ou nao e SECURITY DEFINER com search_path fixo.', v_sig;
  END IF;
  IF has_function_privilege('anon', v_sig, 'EXECUTE') OR has_function_privilege('authenticated', v_sig, 'EXECUTE') OR NOT has_function_privilege('service_role', v_sig, 'EXECUTE') THEN
    RAISE EXCEPTION 'verificacao: o EXECUTE de % nao e so do service_role.', v_sig;
  END IF;
END
$verifica$;

NOTIFY pgrst, 'reload schema';

COMMIT;
