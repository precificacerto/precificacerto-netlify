-- 20261206000400_funcoes_do_cnpj_da_empresa
--
-- As duas funcoes que GRAVAM o que a 20261206000300 criou (dono do produto, 06/12/2026): o CNPJ da empresa com o regime e a aliquota do DAS, e o
-- vinculo da familia a um CNPJ. Esta migracao NAO grava dado de conta: so cria funcoes (a De Paula ja recebeu os seus 2 CNPJs na 000300; a aliquota
-- do DAS entra pela tela, por estas funcoes, e fica no log). Depende da 000300 (a guarda aborta sem ela).
--
--   superadmin_gravar_cnpj_da_empresa(p_tenant, p_por, p_cnpj, p_nome, p_regime, p_das)
--       Cria ou atualiza o CNPJ da empresa (chave: tenant + cnpj, so digitos). Regime LUCRO_REAL ou SIMPLES_NACIONAL. O DAS e a aliquota (0, 100)
--       em %, so no Simples; NULO = nao informado (nunca zero); no Lucro Real o DAS e nulo. Mesmo valor nao grava nem loga; a troca loga antes e depois.
--   superadmin_definir_cnpj_da_materia_prima(p_tenant, p_por, p_materia_prima, p_cnpj_id)
--       Vincula a familia (a materia-prima da empresa) a um CNPJ da MESMA empresa; NULO desvincula (volta ao regime da empresa). A materia-prima ou o
--       CNPJ de outra empresa recebem a mesma frase da inexistente. Mesmo vinculo nao grava nem loga.
-- SECURITY DEFINER, search_path fixo, EXECUTE so do service_role (REVOKE de PUBLIC, anon, authenticated). Arquivo ASCII.

BEGIN;

DO $guarda$
BEGIN
  IF to_regclass('public.orcamentista_empresa_cnpj') IS NULL
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orcamentista_materia_prima' AND column_name = 'cnpj_id')
     OR to_regclass('public.superadmin_alteracao_log') IS NULL THEN
    RAISE EXCEPTION 'guarda: falta a 20261206000300 (orcamentista_empresa_cnpj e orcamentista_materia_prima.cnpj_id) no banco %. Nada foi alterado.', current_database();
  END IF;
END
$guarda$;

CREATE OR REPLACE FUNCTION public.superadmin_gravar_cnpj_da_empresa(p_tenant uuid, p_por uuid, p_cnpj text, p_nome text, p_regime text, p_das numeric)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_cnpj text;
  v_nome text;
  v_regime text;
  v_antes public.orcamentista_empresa_cnpj%ROWTYPE;
  v_depois public.orcamentista_empresa_cnpj%ROWTYPE;
BEGIN
  IF p_tenant IS NULL THEN
    RAISE EXCEPTION 'cnpj da empresa: a empresa e obrigatoria.' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = p_tenant) THEN
    RAISE EXCEPTION 'cnpj da empresa: a empresa nao existe.' USING ERRCODE = 'P0002';
  END IF;
  v_cnpj := regexp_replace(coalesce(p_cnpj, ''), '\D', '', 'g');
  IF v_cnpj !~ '^[0-9]{14}$' THEN
    RAISE EXCEPTION 'cnpj da empresa: o CNPJ tem 14 digitos. Nada foi gravado.' USING ERRCODE = '22023';
  END IF;
  v_regime := upper(btrim(coalesce(p_regime, '')));
  IF v_regime NOT IN ('LUCRO_REAL', 'SIMPLES_NACIONAL') THEN
    RAISE EXCEPTION 'cnpj da empresa: o regime e LUCRO_REAL ou SIMPLES_NACIONAL. Nada foi gravado.' USING ERRCODE = '22023';
  END IF;
  IF p_das IS NOT NULL AND (v_regime <> 'SIMPLES_NACIONAL' OR p_das <= 0 OR p_das >= 100) THEN
    RAISE EXCEPTION 'cnpj da empresa: a aliquota do DAS e so do Simples Nacional, maior que 0 e menor que 100 (vazia = nao informada). Nada foi gravado.' USING ERRCODE = '22023';
  END IF;
  v_nome := nullif(btrim(coalesce(p_nome, '')), '');
  IF v_nome IS NOT NULL AND char_length(v_nome) > 120 THEN
    RAISE EXCEPTION 'cnpj da empresa: o nome tem no maximo 120 caracteres. Nada foi gravado.' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_antes FROM public.orcamentista_empresa_cnpj WHERE tenant_id = p_tenant AND cnpj = v_cnpj FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.orcamentista_empresa_cnpj (tenant_id, cnpj, nome, regime_tributario, das_aliquota_pct, atualizado_por)
    VALUES (p_tenant, v_cnpj, v_nome, v_regime, p_das, p_por) RETURNING * INTO v_depois;
    INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
    VALUES (p_tenant, 'orcamentista_empresa_cnpj', v_depois.id::text, NULL, to_jsonb(v_depois) || jsonb_build_object('funcao', 'superadmin_gravar_cnpj_da_empresa'), p_por);
    RETURN jsonb_build_object('resultado', 'criado', 'id', v_depois.id);
  END IF;
  IF v_antes.nome IS NOT DISTINCT FROM v_nome AND v_antes.regime_tributario = v_regime AND v_antes.das_aliquota_pct IS NOT DISTINCT FROM p_das THEN
    RETURN jsonb_build_object('resultado', 'igual', 'id', v_antes.id);
  END IF;
  UPDATE public.orcamentista_empresa_cnpj SET nome = v_nome, regime_tributario = v_regime, das_aliquota_pct = p_das, atualizado_por = p_por, atualizado_em = now()
   WHERE id = v_antes.id RETURNING * INTO v_depois;
  INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
  VALUES (p_tenant, 'orcamentista_empresa_cnpj', v_antes.id::text, to_jsonb(v_antes), to_jsonb(v_depois) || jsonb_build_object('funcao', 'superadmin_gravar_cnpj_da_empresa'), p_por);
  RETURN jsonb_build_object('resultado', 'trocado', 'id', v_antes.id);
END
$fn$;
REVOKE ALL ON FUNCTION public.superadmin_gravar_cnpj_da_empresa(uuid, uuid, text, text, text, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.superadmin_gravar_cnpj_da_empresa(uuid, uuid, text, text, text, numeric) TO service_role;

CREATE OR REPLACE FUNCTION public.superadmin_definir_cnpj_da_materia_prima(p_tenant uuid, p_por uuid, p_materia_prima uuid, p_cnpj_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_antes public.orcamentista_materia_prima%ROWTYPE;
BEGIN
  IF p_tenant IS NULL OR p_materia_prima IS NULL THEN
    RAISE EXCEPTION 'cnpj da familia: a empresa e a materia-prima sao obrigatorias.' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_antes FROM public.orcamentista_materia_prima WHERE id = p_materia_prima AND tenant_id = p_tenant FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'cnpj da familia: a materia-prima nao e desta empresa.' USING ERRCODE = 'P0002';
  END IF;
  IF p_cnpj_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.orcamentista_empresa_cnpj WHERE id = p_cnpj_id AND tenant_id = p_tenant) THEN
    RAISE EXCEPTION 'cnpj da familia: o CNPJ nao e desta empresa.' USING ERRCODE = 'P0002';
  END IF;
  IF v_antes.cnpj_id IS NOT DISTINCT FROM p_cnpj_id THEN
    RETURN jsonb_build_object('resultado', 'igual', 'cnpj_id', p_cnpj_id);
  END IF;
  UPDATE public.orcamentista_materia_prima SET cnpj_id = p_cnpj_id, atualizado_por = p_por, atualizado_em = now() WHERE id = v_antes.id;
  INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
  VALUES (p_tenant, 'orcamentista_materia_prima', v_antes.id::text, jsonb_build_object('cnpj_id', v_antes.cnpj_id),
          jsonb_build_object('cnpj_id', p_cnpj_id, 'funcao', 'superadmin_definir_cnpj_da_materia_prima'), p_por);
  RETURN jsonb_build_object('resultado', 'trocado', 'cnpj_id', p_cnpj_id);
END
$fn$;
REVOKE ALL ON FUNCTION public.superadmin_definir_cnpj_da_materia_prima(uuid, uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.superadmin_definir_cnpj_da_materia_prima(uuid, uuid, uuid, uuid) TO service_role;

DO $verifica$
DECLARE v_fn record; v_sig text;
BEGIN
  FOREACH v_sig IN ARRAY ARRAY['public.superadmin_gravar_cnpj_da_empresa(uuid, uuid, text, text, text, numeric)', 'public.superadmin_definir_cnpj_da_materia_prima(uuid, uuid, uuid, uuid)'] LOOP
    SELECT prosecdef, proconfig INTO v_fn FROM pg_proc WHERE oid = to_regprocedure(v_sig);
    IF NOT FOUND OR NOT v_fn.prosecdef OR v_fn.proconfig IS NULL OR NOT ('search_path=public, pg_temp' = ANY (v_fn.proconfig)) THEN
      RAISE EXCEPTION 'verificacao: % nao existe ou nao e SECURITY DEFINER com search_path fixo.', v_sig;
    END IF;
    IF has_function_privilege('anon', v_sig, 'EXECUTE') OR has_function_privilege('authenticated', v_sig, 'EXECUTE') OR NOT has_function_privilege('service_role', v_sig, 'EXECUTE') THEN
      RAISE EXCEPTION 'verificacao: o EXECUTE de % nao e so do service_role.', v_sig;
    END IF;
  END LOOP;
END
$verifica$;

NOTIFY pgrst, 'reload schema';

COMMIT;
