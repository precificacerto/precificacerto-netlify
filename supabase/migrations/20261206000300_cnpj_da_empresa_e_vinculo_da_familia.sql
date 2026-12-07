-- 20261206000300_cnpj_da_empresa_e_vinculo_da_familia
--
-- DECISÃO DO DONO DO PRODUTO, 06/12/2026 (Simples Nacional na revenda): a empresa trabalha com mais de um CNPJ, cada um com o seu regime. A
-- revenda de portas internas é do CNPJ do Simples Nacional; nele IRPJ, CSLL, ICMS e PIS/COFINS viram UMA linha, o DAS, na alíquota que o
-- onboarding grava. A família da empresa é VINCULADA a um CNPJ, e é por ele que a nota fiscal sai.
--
-- !!! ESTA MIGRAÇÃO GRAVA DADO DE CONTA — a De Paula (tenant 20e08592-f957-4e72-b7eb-251387e34eb9) !!!
--   - 2 linhas em orcamentista_empresa_cnpj: o CNPJ de hoje (94.328.960/0001-29, Lucro Real) e o do Simples (53.854.800/0001-36, DAS NULO: a
--     alíquota entra no onboarding, nunca por aqui);
--   - 2 matérias-primas vinculadas ao CNPJ do Simples: "Portas Internas MJ" (ba24efb7…) e "Portas Internas NV" (e6b0612d…). As de PVC e
--     Alumínio ficam SEM vínculo (nulo = vale o regime da empresa, como sempre). Nenhum dado é apagado.
--   Cada linha criada ou alterada vai ao superadmin_alteracao_log, com o tenant. O CNPJ do Simples e o regime vêm da nota fiscal que o dono do
--   produto enviou em 06/12/2026; o CNPJ de Lucro Real e o regime, de tenants.cnpj_cpf e tenant_settings.tax_regime (medidos hoje).
--
-- O QUE CRIA: a tabela (regime e alíquota por CNPJ; alíquota só no Simples e só em (0, 100); NULO = não informado, nunca zero) e a coluna
-- orcamentista_materia_prima.cnpj_id (FK composta com o tenant: a família só aponta CNPJ da própria empresa; ON DELETE RESTRICT).
-- RLS e grants espelham orcamentista_materia_prima (só super admin e service_role; nada a anon/authenticated).

BEGIN;

-- ── guarda: o estado medido em 06/12/2026 ────────────────────────────────────────────────────────────────────────────────────────────────
DO $guarda$
DECLARE
    v_n int;
BEGIN
    IF to_regclass('public.orcamentista_materia_prima') IS NULL OR to_regclass('public.tenants') IS NULL OR to_regclass('public.tenant_settings') IS NULL
       OR to_regclass('public.superadmin_alteracao_log') IS NULL THEN
        RAISE EXCEPTION 'dependencia ausente: confira se este e o banco do Precifica Certo (banco=%, usuario=%)', current_database(), current_user;
    END IF;
    IF to_regclass('public.orcamentista_empresa_cnpj') IS NOT NULL THEN
        RETURN; -- reaplicacao: a tabela ja existe, o resto e idempotente
    END IF;
    SELECT count(*) INTO v_n FROM public.tenants WHERE id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND regexp_replace(coalesce(cnpj_cpf, ''), '\D', '', 'g') = '94328960000129';
    IF v_n <> 1 THEN RAISE EXCEPTION 'a De Paula nao tem o CNPJ 94328960000129 em tenants.cnpj_cpf (achado: % linha(s)): nada foi alterado', v_n; END IF;
    SELECT count(*) INTO v_n FROM public.tenant_settings WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND tax_regime = 'LUCRO_REAL';
    IF v_n <> 1 THEN RAISE EXCEPTION 'o regime da De Paula em tenant_settings nao e LUCRO_REAL (achado: % linha(s) com ele): nada foi alterado', v_n; END IF;
    SELECT count(*) INTO v_n FROM public.orcamentista_materia_prima
     WHERE (id, tenant_id, familia) IN (('ba24efb7-e3d8-4a31-9dc9-daf80bb9acff'::uuid, '20e08592-f957-4e72-b7eb-251387e34eb9'::uuid, 'PORTA_INTERNA_MJ'),
                                         ('e6b0612d-5ffa-40df-a5d5-17ceeac218d8'::uuid, '20e08592-f957-4e72-b7eb-251387e34eb9'::uuid, 'PORTA_INTERNA_NV'));
    IF v_n <> 2 THEN RAISE EXCEPTION 'as materias-primas das portas internas MJ e NV da De Paula nao sao as duas medidas (achado: %): nada foi alterado', v_n; END IF;
END
$guarda$;

-- ── a tabela ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.orcamentista_empresa_cnpj (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id        uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    cnpj             text NOT NULL,
    nome             text,
    regime_tributario text NOT NULL,
    das_aliquota_pct numeric,
    atualizado_por   uuid REFERENCES public.users (id) ON DELETE SET NULL,
    criado_em        timestamptz NOT NULL DEFAULT now(),
    atualizado_em    timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT orcamentista_empresa_cnpj_cnpj_forma CHECK (cnpj ~ '^[0-9]{14}$'),
    CONSTRAINT orcamentista_empresa_cnpj_nome_forma CHECK (nome IS NULL OR (nome ~ '^\S(.*\S)?$' AND char_length(nome) <= 120)),
    CONSTRAINT orcamentista_empresa_cnpj_regime_valido CHECK (regime_tributario IN ('LUCRO_REAL', 'SIMPLES_NACIONAL')),
    -- a alíquota do DAS: só no Simples, e só entre 0 e 100 (exclusive). NULO = não informado; zero não existe.
    CONSTRAINT orcamentista_empresa_cnpj_das_na_faixa CHECK (das_aliquota_pct IS NULL OR (das_aliquota_pct > 0 AND das_aliquota_pct < 100)),
    CONSTRAINT orcamentista_empresa_cnpj_das_so_no_simples CHECK (das_aliquota_pct IS NULL OR regime_tributario = 'SIMPLES_NACIONAL'),
    CONSTRAINT orcamentista_empresa_cnpj_id_tenant_key UNIQUE (id, tenant_id),
    CONSTRAINT orcamentista_empresa_cnpj_tenant_cnpj_key UNIQUE (tenant_id, cnpj)
);
COMMENT ON TABLE public.orcamentista_empresa_cnpj IS 'Os CNPJs da empresa, cada um com o seu regime. A familia (orcamentista_materia_prima.cnpj_id) aponta o CNPJ por onde compra, precifica e emite.';
COMMENT ON COLUMN public.orcamentista_empresa_cnpj.das_aliquota_pct IS 'Aliquota unica do DAS (%), do onboarding. So no Simples Nacional. NULO = nao informado: o preco da familia nao se forma. Zero nao existe.';

ALTER TABLE public.orcamentista_empresa_cnpj ENABLE ROW LEVEL SECURITY;
DO $p$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'orcamentista_empresa_cnpj' AND policyname = 'orcamentista_empresa_cnpj_select_super_admin') THEN CREATE POLICY orcamentista_empresa_cnpj_select_super_admin ON public.orcamentista_empresa_cnpj FOR SELECT USING (is_super_admin()); END IF; END $p$;
DO $p$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'orcamentista_empresa_cnpj' AND policyname = 'orcamentista_empresa_cnpj_insert_super_admin') THEN CREATE POLICY orcamentista_empresa_cnpj_insert_super_admin ON public.orcamentista_empresa_cnpj FOR INSERT WITH CHECK (is_super_admin()); END IF; END $p$;
DO $p$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'orcamentista_empresa_cnpj' AND policyname = 'orcamentista_empresa_cnpj_update_super_admin') THEN CREATE POLICY orcamentista_empresa_cnpj_update_super_admin ON public.orcamentista_empresa_cnpj FOR UPDATE USING (is_super_admin()) WITH CHECK (is_super_admin()); END IF; END $p$;
DO $p$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'orcamentista_empresa_cnpj' AND policyname = 'orcamentista_empresa_cnpj_delete_super_admin') THEN CREATE POLICY orcamentista_empresa_cnpj_delete_super_admin ON public.orcamentista_empresa_cnpj FOR DELETE USING (is_super_admin()); END IF; END $p$;
REVOKE ALL ON public.orcamentista_empresa_cnpj FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE, REFERENCES, TRIGGER ON public.orcamentista_empresa_cnpj TO service_role;

-- ── o vínculo da família ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.orcamentista_materia_prima ADD COLUMN IF NOT EXISTS cnpj_id uuid;
COMMENT ON COLUMN public.orcamentista_materia_prima.cnpj_id IS 'O CNPJ da empresa a que a familia pertence (regime, DAS e emissao da nota). NULO = nao vinculada: vale o regime da empresa, como sempre.';
DO $fk$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orcamentista_materia_prima_cnpj_fk' AND conrelid = 'public.orcamentista_materia_prima'::regclass) THEN
        ALTER TABLE public.orcamentista_materia_prima
            ADD CONSTRAINT orcamentista_materia_prima_cnpj_fk FOREIGN KEY (cnpj_id, tenant_id)
            REFERENCES public.orcamentista_empresa_cnpj (id, tenant_id) ON DELETE RESTRICT;
    END IF;
END
$fk$;
CREATE INDEX IF NOT EXISTS orcamentista_materia_prima_cnpj_idx ON public.orcamentista_materia_prima (cnpj_id) WHERE cnpj_id IS NOT NULL;

-- ── o preenchimento autorizado: a De Paula ──────────────────────────────────────────────────────────────────────────────────────────────
DO $preenche$
DECLARE
    t constant uuid := '20e08592-f957-4e72-b7eb-251387e34eb9';
    v_real uuid; v_simples uuid; v_ant jsonb; v_mp record;
BEGIN
    INSERT INTO public.orcamentista_empresa_cnpj (tenant_id, cnpj, nome, regime_tributario)
    VALUES (t, '94328960000129', 'Esquadrias de Paula Ltda', 'LUCRO_REAL')
    ON CONFLICT (tenant_id, cnpj) DO NOTHING RETURNING id INTO v_real;
    IF v_real IS NOT NULL THEN
        INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois)
        SELECT t, 'orcamentista_empresa_cnpj', id::text, NULL, to_jsonb(c) FROM public.orcamentista_empresa_cnpj c WHERE id = v_real;
    END IF;
    INSERT INTO public.orcamentista_empresa_cnpj (tenant_id, cnpj, nome, regime_tributario)
    VALUES (t, '53854800000136', 'De Paula Comercio e Servico Ltda', 'SIMPLES_NACIONAL')
    ON CONFLICT (tenant_id, cnpj) DO NOTHING RETURNING id INTO v_simples;
    IF v_simples IS NOT NULL THEN
        INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois)
        SELECT t, 'orcamentista_empresa_cnpj', id::text, NULL, to_jsonb(c) FROM public.orcamentista_empresa_cnpj c WHERE id = v_simples;
    END IF;
    SELECT id INTO v_simples FROM public.orcamentista_empresa_cnpj WHERE tenant_id = t AND cnpj = '53854800000136';
    FOR v_mp IN SELECT id, to_jsonb(m) AS antes FROM public.orcamentista_materia_prima m
                 WHERE tenant_id = t AND id IN ('ba24efb7-e3d8-4a31-9dc9-daf80bb9acff', 'e6b0612d-5ffa-40df-a5d5-17ceeac218d8') AND cnpj_id IS NULL LOOP
        UPDATE public.orcamentista_materia_prima SET cnpj_id = v_simples, atualizado_em = now() WHERE id = v_mp.id AND tenant_id = t;
        INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois)
        SELECT t, 'orcamentista_materia_prima', v_mp.id::text, v_mp.antes, to_jsonb(m) FROM public.orcamentista_materia_prima m WHERE id = v_mp.id;
    END LOOP;
END
$preenche$;

-- ── a verificação: o que a migração diz que fez, o banco confere ────────────────────────────────────────────────────────────────────────
DO $verifica$
DECLARE
    v_n int;
BEGIN
    SELECT count(*) INTO v_n FROM public.orcamentista_empresa_cnpj WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9';
    IF v_n < 2 THEN RAISE EXCEPTION 'verificacao: a De Paula deveria ter 2 CNPJs, tem %', v_n; END IF;
    SELECT count(*) INTO v_n FROM public.orcamentista_materia_prima m JOIN public.orcamentista_empresa_cnpj c ON c.id = m.cnpj_id AND c.tenant_id = m.tenant_id
     WHERE m.id IN ('ba24efb7-e3d8-4a31-9dc9-daf80bb9acff', 'e6b0612d-5ffa-40df-a5d5-17ceeac218d8') AND c.cnpj = '53854800000136' AND c.regime_tributario = 'SIMPLES_NACIONAL';
    IF v_n <> 2 THEN RAISE EXCEPTION 'verificacao: as duas familias de portas internas deveriam estar no CNPJ do Simples, estao % ', v_n; END IF;
    SELECT count(*) INTO v_n FROM public.orcamentista_materia_prima WHERE cnpj_id IS NOT NULL AND id NOT IN ('ba24efb7-e3d8-4a31-9dc9-daf80bb9acff', 'e6b0612d-5ffa-40df-a5d5-17ceeac218d8');
    IF v_n <> 0 THEN RAISE EXCEPTION 'verificacao: % familia(s) fora das duas autorizadas ficaram vinculadas', v_n; END IF;
    SELECT count(*) INTO v_n FROM public.orcamentista_empresa_cnpj WHERE das_aliquota_pct IS NOT NULL;
    IF v_n <> 0 THEN RAISE EXCEPTION 'verificacao: a migracao nao grava aliquota do DAS (vem do onboarding), mas % linha(s) a tem', v_n; END IF;
    IF has_table_privilege('anon', 'public.orcamentista_empresa_cnpj', 'SELECT') OR has_table_privilege('authenticated', 'public.orcamentista_empresa_cnpj', 'SELECT') THEN
        RAISE EXCEPTION 'verificacao: anon ou authenticated enxerga orcamentista_empresa_cnpj';
    END IF;
END
$verifica$;

COMMIT;
NOTIFY pgrst, 'reload schema';
