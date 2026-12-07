-- 20261206000500_cnpj_da_conta_anexo_e_faturamento
--
-- O CNPJ da empresa passa a ser cadastrado PELA PROPRIA CONTA (Configuracoes), nao pelo super admin (dono do produto, 06/12/2026), e a aliquota do DAS
-- passa a ser CALCULADA do Anexo e do faturamento dos ultimos 12 meses (a mesma formula do onboarding: (RBT12 x aliquota - deducao) / RBT12, nas faixas
-- de simples_nacional_brackets), em vez de digitada. Esta migracao NAO grava dado de conta: so acrescenta duas colunas e uma funcao. Depende da 000300.
--
--   orcamentista_empresa_cnpj.simples_anexo        'I' a 'V' (o formato das faixas); so no Simples Nacional; nulo = nao informado.
--   orcamentista_empresa_cnpj.simples_receita_12m  faturamento de 12 meses em R$, maior que zero; so no Simples Nacional; nulo = nao informado.
--   das_aliquota_pct (da 000300) fica sem uso: o DAS nao e mais digitado. A coluna nao e apagada (apagar exige AUTORIZADO-PO).
--
--   gravar_cnpj_da_conta(p_tenant, p_por, p_cnpj, p_nome, p_regime, p_anexo, p_receita_12m)
--       Cria ou atualiza o CNPJ da empresa (chave: tenant + cnpj, so digitos). Anexo e faturamento so no Simples Nacional; vazios = nao informados
--       (nunca zero). Mesmo valor nao grava nem loga; a troca loga antes e depois em superadmin_alteracao_log (por = o usuario da conta).
-- SECURITY DEFINER, search_path fixo, EXECUTE so do service_role (REVOKE de PUBLIC, anon, authenticated). Arquivo ASCII.

BEGIN;

DO $guarda$
BEGIN
  IF to_regclass('public.orcamentista_empresa_cnpj') IS NULL OR to_regclass('public.superadmin_alteracao_log') IS NULL THEN
    RAISE EXCEPTION 'guarda: falta a 20261206000300 (orcamentista_empresa_cnpj) no banco %. Nada foi alterado.', current_database();
  END IF;
END
$guarda$;

ALTER TABLE public.orcamentista_empresa_cnpj ADD COLUMN IF NOT EXISTS simples_anexo text;
ALTER TABLE public.orcamentista_empresa_cnpj ADD COLUMN IF NOT EXISTS simples_receita_12m numeric;

DO $c$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.orcamentista_empresa_cnpj'::regclass AND conname = 'orcamentista_empresa_cnpj_simples_chk') THEN
    ALTER TABLE public.orcamentista_empresa_cnpj ADD CONSTRAINT orcamentista_empresa_cnpj_simples_chk CHECK (
      (simples_anexo IS NULL OR simples_anexo IN ('I', 'II', 'III', 'IV', 'V'))
      AND (simples_receita_12m IS NULL OR simples_receita_12m > 0)
      AND ((simples_anexo IS NULL AND simples_receita_12m IS NULL) OR regime_tributario = 'SIMPLES_NACIONAL')
    );
  END IF;
END
$c$;

CREATE OR REPLACE FUNCTION public.gravar_cnpj_da_conta(p_tenant uuid, p_por uuid, p_cnpj text, p_nome text, p_regime text, p_anexo text, p_receita_12m numeric)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_cnpj text;
  v_nome text;
  v_regime text;
  v_anexo text;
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
  v_anexo := nullif(upper(btrim(coalesce(p_anexo, ''))), '');
  IF v_anexo IS NOT NULL AND (v_regime <> 'SIMPLES_NACIONAL' OR v_anexo NOT IN ('I', 'II', 'III', 'IV', 'V')) THEN
    RAISE EXCEPTION 'cnpj da empresa: o Anexo e so do Simples Nacional, de I a V (vazio = nao informado). Nada foi gravado.' USING ERRCODE = '22023';
  END IF;
  IF p_receita_12m IS NOT NULL AND (v_regime <> 'SIMPLES_NACIONAL' OR p_receita_12m <= 0) THEN
    RAISE EXCEPTION 'cnpj da empresa: o faturamento de 12 meses e so do Simples Nacional e maior que zero (vazio = nao informado). Nada foi gravado.' USING ERRCODE = '22023';
  END IF;
  v_nome := nullif(btrim(coalesce(p_nome, '')), '');
  IF v_nome IS NOT NULL AND char_length(v_nome) > 120 THEN
    RAISE EXCEPTION 'cnpj da empresa: o nome tem no maximo 120 caracteres. Nada foi gravado.' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_antes FROM public.orcamentista_empresa_cnpj WHERE tenant_id = p_tenant AND cnpj = v_cnpj FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.orcamentista_empresa_cnpj (tenant_id, cnpj, nome, regime_tributario, simples_anexo, simples_receita_12m, atualizado_por)
    VALUES (p_tenant, v_cnpj, v_nome, v_regime, v_anexo, p_receita_12m, p_por) RETURNING * INTO v_depois;
    INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
    VALUES (p_tenant, 'orcamentista_empresa_cnpj', v_depois.id::text, NULL, to_jsonb(v_depois) || jsonb_build_object('funcao', 'gravar_cnpj_da_conta'), p_por);
    RETURN jsonb_build_object('resultado', 'criado', 'id', v_depois.id);
  END IF;
  IF v_antes.nome IS NOT DISTINCT FROM v_nome AND v_antes.regime_tributario = v_regime
     AND v_antes.simples_anexo IS NOT DISTINCT FROM v_anexo AND v_antes.simples_receita_12m IS NOT DISTINCT FROM p_receita_12m THEN
    RETURN jsonb_build_object('resultado', 'igual', 'id', v_antes.id);
  END IF;
  UPDATE public.orcamentista_empresa_cnpj
     SET nome = v_nome, regime_tributario = v_regime, simples_anexo = v_anexo, simples_receita_12m = p_receita_12m, atualizado_por = p_por, atualizado_em = now()
   WHERE id = v_antes.id RETURNING * INTO v_depois;
  INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
  VALUES (p_tenant, 'orcamentista_empresa_cnpj', v_antes.id::text, to_jsonb(v_antes), to_jsonb(v_depois) || jsonb_build_object('funcao', 'gravar_cnpj_da_conta'), p_por);
  RETURN jsonb_build_object('resultado', 'trocado', 'id', v_antes.id);
END
$fn$;
REVOKE ALL ON FUNCTION public.gravar_cnpj_da_conta(uuid, uuid, text, text, text, text, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gravar_cnpj_da_conta(uuid, uuid, text, text, text, text, numeric) TO service_role;

DO $verifica$
DECLARE v_fn record; v_sig text := 'public.gravar_cnpj_da_conta(uuid, uuid, text, text, text, text, numeric)';
BEGIN
  SELECT prosecdef, proconfig INTO v_fn FROM pg_proc WHERE oid = to_regprocedure(v_sig);
  IF NOT FOUND OR NOT v_fn.prosecdef OR v_fn.proconfig IS NULL OR NOT ('search_path=public, pg_temp' = ANY (v_fn.proconfig)) THEN
    RAISE EXCEPTION 'verificacao: % nao existe ou nao e SECURITY DEFINER com search_path fixo.', v_sig;
  END IF;
  IF has_function_privilege('anon', v_sig, 'EXECUTE') OR has_function_privilege('authenticated', v_sig, 'EXECUTE') OR NOT has_function_privilege('service_role', v_sig, 'EXECUTE') THEN
    RAISE EXCEPTION 'verificacao: o EXECUTE de % nao e so do service_role.', v_sig;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orcamentista_empresa_cnpj' AND column_name = 'simples_anexo')
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orcamentista_empresa_cnpj' AND column_name = 'simples_receita_12m') THEN
    RAISE EXCEPTION 'verificacao: faltam as colunas simples_anexo e simples_receita_12m.';
  END IF;
END
$verifica$;

NOTIFY pgrst, 'reload schema';

COMMIT;
