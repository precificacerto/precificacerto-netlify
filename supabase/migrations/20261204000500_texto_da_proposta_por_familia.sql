-- 20261204000500_texto_da_proposta_por_familia.sql
--
-- AS OBSERVACOES DA PROPOSTA POR FAMILIA E POR TIPOLOGIA (dono do produto, 04/12/2026): "as observacoes gerais que vao no final da proposta,
-- em vez de estar no superadmin, tem que estar dentro da familia e, por ultimo, nas tipologias. [...] Padrao da empresa, para PVC, o padrao para
-- aluminio." E a resposta dele: o texto do super admin e o PADRAO COPIADO para a familia (a base propria da empresa).
--
-- GRAVA DADO DE CONTA: o semeio copia `tenant_settings.orcamento_observacoes` de cada empresa que tem esse texto para UMA linha por familia das
-- materias-primas dela (medido em 04/12/2026: 1 empresa, a De Paula 20e08592..., 4 familias - ALUMINIO, PORTA_INTERNA_MJ, PORTA_INTERNA_NV, PVC - ,
-- 4 linhas). Cada linha copiada vai ao `superadmin_alteracao_log`. `tenant_settings` NAO muda: continua sendo o padrao do super admin.
--
-- O QUE FAZ:
--   1. `orcamentista_texto_da_proposta`: por EMPRESA, o texto do fim da proposta de uma FAMILIA (tipologia NULL) ou de uma TIPOLOGIA da familia.
--      Uma linha por (empresa, familia, tipologia). `texto` NULL = a empresa limpou (nada sai daquela linha); sem linha, vale o padrao do
--      super admin. Com texto: sem espaco nas pontas, 1 a 3.000 caracteres. SEM FK para o catalogo de familias (o arrasto do catalogo confere o
--      que apaga; uma cascata nova sairia sem log - a mesma razao da `orcamentista_texto_do_caminho`). A FK da empresa, CASCADE.
--   2. `superadmin_gravar_texto_da_proposta(p_tenant, p_por, p_alvo jsonb)` - `p_alvo = { familia, tipologia?, texto }`: a familia tem de ser de
--      uma materia-prima da empresa; apara; vazio grava NULL (limpar nao apaga a linha); acima de 3.000 recusa nomeando o numero; o mesmo texto
--      nao grava nem loga; cada mudanca vai ao log com o antes e o depois; chave desconhecida e recusa nomeada; trava de aviso pela chave.
--      SECURITY DEFINER, search_path fixo, EXECUTE so do service_role (a rota da empresa e a do super admin chamam pelo servidor).
--   3. O semeio acima.
--
-- Nenhum DROP, TRUNCATE ou DELETE. Corpo da funcao em ASCII (o prosrc e o artefato - migracao.md, Parte III).
--
-- GUARDA (aborta, nada e criado): faltam as dependencias; a tabela ja existe com outra forma.
-- VERIFICACAO (aborta): RLS ligada com as 4 politicas; anon e authenticated sem privilegio; a funcao SECURITY DEFINER com search_path fixo e
-- EXECUTE so do service_role; cada (empresa, familia) com texto no tenant_settings tem a sua linha de familia.

BEGIN;

DO $guarda$
BEGIN
  IF to_regclass('public.tenants') IS NULL OR to_regclass('public.users') IS NULL OR to_regclass('public.tenant_settings') IS NULL
     OR to_regclass('public.orcamentista_materia_prima') IS NULL OR to_regclass('public.superadmin_alteracao_log') IS NULL
     OR to_regprocedure('public.is_super_admin()') IS NULL THEN
    RAISE EXCEPTION 'guarda: dependencia ausente no banco % (usuario %). Nada foi alterado.', current_database(), current_user;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'tenant_settings' AND column_name = 'orcamento_observacoes') THEN
    RAISE EXCEPTION 'guarda: tenant_settings.orcamento_observacoes nao existe no banco %. Nada foi alterado.', current_database();
  END IF;
  IF to_regclass('public.orcamentista_texto_da_proposta') IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orcamentista_texto_da_proposta_uma_por_chave' AND contype = 'u') THEN
    RAISE EXCEPTION 'guarda: orcamentista_texto_da_proposta ja existe com outra forma. Nada foi alterado.';
  END IF;
END
$guarda$;

CREATE TABLE IF NOT EXISTS public.orcamentista_texto_da_proposta (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  familia        text        NOT NULL,
  tipologia      text,
  texto          text,
  criado_em      timestamptz NOT NULL DEFAULT now(),
  atualizado_por uuid        REFERENCES public.users(id) ON DELETE SET NULL,
  atualizado_em  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT orcamentista_texto_da_proposta_familia_forma CHECK (familia ~ '^[A-Z][A-Z0-9_]{0,39}$'),
  CONSTRAINT orcamentista_texto_da_proposta_tipologia_forma CHECK (tipologia IS NULL OR (tipologia = btrim(tipologia) AND char_length(tipologia) BETWEEN 1 AND 60)),
  CONSTRAINT orcamentista_texto_da_proposta_texto_forma CHECK (texto IS NULL OR (texto = btrim(texto) AND char_length(texto) BETWEEN 1 AND 3000)),
  CONSTRAINT orcamentista_texto_da_proposta_uma_por_chave UNIQUE NULLS NOT DISTINCT (tenant_id, familia, tipologia)
);
COMMENT ON TABLE public.orcamentista_texto_da_proposta IS
  'O texto do fim da proposta, por empresa: o da familia (tipologia nula) e o de cada tipologia. Sem linha, vale o padrao do super admin (tenant_settings.orcamento_observacoes). 20261204000500.';
COMMENT ON COLUMN public.orcamentista_texto_da_proposta.texto IS 'NULL = a empresa limpou. Gravado so por superadmin_gravar_texto_da_proposta; limpar grava NULL, nunca apaga a linha.';

ALTER TABLE public.orcamentista_texto_da_proposta ENABLE ROW LEVEL SECURITY;
DO $politicas$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'orcamentista_texto_da_proposta' AND policyname = 'orcamentista_texto_da_proposta_select_super_admin') THEN
    CREATE POLICY orcamentista_texto_da_proposta_select_super_admin ON public.orcamentista_texto_da_proposta FOR SELECT USING (public.is_super_admin());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'orcamentista_texto_da_proposta' AND policyname = 'orcamentista_texto_da_proposta_insert_super_admin') THEN
    CREATE POLICY orcamentista_texto_da_proposta_insert_super_admin ON public.orcamentista_texto_da_proposta FOR INSERT WITH CHECK (public.is_super_admin());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'orcamentista_texto_da_proposta' AND policyname = 'orcamentista_texto_da_proposta_update_super_admin') THEN
    CREATE POLICY orcamentista_texto_da_proposta_update_super_admin ON public.orcamentista_texto_da_proposta FOR UPDATE USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'orcamentista_texto_da_proposta' AND policyname = 'orcamentista_texto_da_proposta_delete_super_admin') THEN
    CREATE POLICY orcamentista_texto_da_proposta_delete_super_admin ON public.orcamentista_texto_da_proposta FOR DELETE USING (public.is_super_admin());
  END IF;
END
$politicas$;
REVOKE ALL ON public.orcamentista_texto_da_proposta FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.orcamentista_texto_da_proposta TO service_role;

CREATE OR REPLACE FUNCTION public.superadmin_gravar_texto_da_proposta(p_tenant uuid, p_por uuid, p_alvo jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_chave text;
  v_familia text;
  v_tipologia text;
  v_texto text;
  v_antes public.orcamentista_texto_da_proposta%ROWTYPE;
  v_depois public.orcamentista_texto_da_proposta%ROWTYPE;
BEGIN
  IF p_tenant IS NULL OR p_alvo IS NULL OR jsonb_typeof(p_alvo) <> 'object' THEN
    RAISE EXCEPTION 'texto da proposta: a empresa e o alvo sao obrigatorios.' USING ERRCODE = '22023';
  END IF;
  -- chave desconhecida e recusa nomeada, nunca ignorada
  SELECT k INTO v_chave FROM jsonb_object_keys(p_alvo) k WHERE k NOT IN ('familia', 'tipologia', 'texto') LIMIT 1;
  IF v_chave IS NOT NULL THEN
    RAISE EXCEPTION 'texto da proposta: chave desconhecida "%".', v_chave USING ERRCODE = '22023';
  END IF;
  IF p_alvo ? 'texto' AND jsonb_typeof(p_alvo->'texto') NOT IN ('string', 'null') THEN
    RAISE EXCEPTION 'texto da proposta: o texto tem de ser texto ou nulo.' USING ERRCODE = '22023';
  END IF;
  v_familia := NULLIF(btrim(coalesce(p_alvo->>'familia', '')), '');
  v_tipologia := NULLIF(btrim(coalesce(p_alvo->>'tipologia', '')), '');
  IF v_familia IS NULL THEN
    RAISE EXCEPTION 'texto da proposta: diga a familia.' USING ERRCODE = '22023';
  END IF;
  IF v_tipologia IS NOT NULL AND char_length(v_tipologia) > 60 THEN
    RAISE EXCEPTION 'texto da proposta: o codigo da tipologia passa de 60 caracteres.' USING ERRCODE = '22023';
  END IF;
  v_texto := NULLIF(btrim(coalesce(p_alvo->>'texto', '')), '');
  IF v_texto IS NOT NULL AND char_length(v_texto) > 3000 THEN
    RAISE EXCEPTION 'texto da proposta: o texto tem % caracteres; o limite e 3000. Nada foi gravado.', char_length(v_texto) USING ERRCODE = '22023';
  END IF;
  -- a familia de uma materia-prima da empresa; fora disso, a mesma frase do inexistente
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_materia_prima WHERE tenant_id = p_tenant AND familia = v_familia) THEN
    RAISE EXCEPTION 'texto da proposta: a familia % nao e de nenhuma materia-prima desta empresa.', v_familia USING ERRCODE = '22023';
  END IF;

  -- duas gravacoes da mesma chave se enfileiram
  PERFORM pg_advisory_xact_lock(hashtext('orcamentista_texto_da_proposta:' || p_tenant::text || ':' || v_familia || ':' || coalesce(v_tipologia, '')));

  SELECT * INTO v_antes FROM public.orcamentista_texto_da_proposta
   WHERE tenant_id = p_tenant AND familia = v_familia AND tipologia IS NOT DISTINCT FROM v_tipologia
   FOR UPDATE;

  IF FOUND THEN
    IF v_antes.texto IS NOT DISTINCT FROM v_texto THEN
      RETURN jsonb_build_object('resultado', 'igual', 'linha', to_jsonb(v_antes) - 'tenant_id');
    END IF;
    UPDATE public.orcamentista_texto_da_proposta SET texto = v_texto, atualizado_por = p_por, atualizado_em = now()
     WHERE id = v_antes.id RETURNING * INTO v_depois;
  ELSE
    -- sem linha, limpar a familia grava a linha NULA: e a decisao da empresa de nao ter texto (diferente de nunca ter escrito, que e o padrao);
    -- limpar a tipologia sem linha nao cria nada (a tipologia sem linha ja nao tem texto)
    IF v_texto IS NULL AND v_tipologia IS NOT NULL THEN
      RETURN jsonb_build_object('resultado', 'igual', 'linha', NULL);
    END IF;
    INSERT INTO public.orcamentista_texto_da_proposta (tenant_id, familia, tipologia, texto, atualizado_por)
    VALUES (p_tenant, v_familia, v_tipologia, v_texto, p_por) RETURNING * INTO v_depois;
  END IF;

  INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
  VALUES (p_tenant, 'orcamentista_texto_da_proposta', v_depois.id::text,
          CASE WHEN v_antes.id IS NULL THEN NULL ELSE to_jsonb(v_antes) - 'tenant_id' END,
          (to_jsonb(v_depois) - 'tenant_id') || jsonb_build_object('funcao', 'superadmin_gravar_texto_da_proposta'), p_por);
  RETURN jsonb_build_object('resultado', CASE WHEN v_antes.id IS NULL THEN 'criada' ELSE 'trocada' END, 'linha', to_jsonb(v_depois) - 'tenant_id');
END
$fn$;
REVOKE ALL ON FUNCTION public.superadmin_gravar_texto_da_proposta(uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.superadmin_gravar_texto_da_proposta(uuid, uuid, jsonb) TO service_role;

-- O SEMEIO: o padrao do super admin copiado para cada familia da empresa (so onde a linha da familia ainda nao existe), com log
WITH copiadas AS (
  INSERT INTO public.orcamentista_texto_da_proposta (tenant_id, familia, tipologia, texto)
  SELECT DISTINCT s.tenant_id, m.familia, NULL::text, btrim(s.orcamento_observacoes)
    FROM public.tenant_settings s
    JOIN public.orcamentista_materia_prima m ON m.tenant_id = s.tenant_id AND m.familia IS NOT NULL
   WHERE s.orcamento_observacoes IS NOT NULL AND btrim(s.orcamento_observacoes) <> '' AND char_length(btrim(s.orcamento_observacoes)) <= 3000
  ON CONFLICT ON CONSTRAINT orcamentista_texto_da_proposta_uma_por_chave DO NOTHING
  RETURNING *
)
INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
SELECT c.tenant_id, 'orcamentista_texto_da_proposta', c.id::text, NULL,
       (to_jsonb(c) - 'tenant_id') || jsonb_build_object('origem', 'semeio 20261204000500: copia de tenant_settings.orcamento_observacoes'), NULL
  FROM copiadas c;

DO $verifica$
DECLARE v_fn record; v_faltam int; v_longos int;
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.orcamentista_texto_da_proposta'::regclass)
     OR (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'orcamentista_texto_da_proposta') <> 4 THEN
    RAISE EXCEPTION 'verificacao 1: a RLS nao esta ligada com as 4 politicas.';
  END IF;
  IF has_table_privilege('anon', 'public.orcamentista_texto_da_proposta', 'SELECT,INSERT,UPDATE,DELETE')
     OR has_table_privilege('authenticated', 'public.orcamentista_texto_da_proposta', 'SELECT,INSERT,UPDATE,DELETE') THEN
    RAISE EXCEPTION 'verificacao 2: anon ou authenticated tem privilegio na tabela.';
  END IF;
  SELECT prosecdef, proconfig INTO v_fn FROM pg_proc WHERE oid = to_regprocedure('public.superadmin_gravar_texto_da_proposta(uuid, uuid, jsonb)');
  IF NOT FOUND OR NOT v_fn.prosecdef OR v_fn.proconfig IS NULL OR NOT ('search_path=public, pg_temp' = ANY (v_fn.proconfig)) THEN
    RAISE EXCEPTION 'verificacao 3: a funcao nao existe ou nao e SECURITY DEFINER com search_path fixo.';
  END IF;
  IF has_function_privilege('anon', 'public.superadmin_gravar_texto_da_proposta(uuid, uuid, jsonb)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.superadmin_gravar_texto_da_proposta(uuid, uuid, jsonb)', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.superadmin_gravar_texto_da_proposta(uuid, uuid, jsonb)', 'EXECUTE') THEN
    RAISE EXCEPTION 'verificacao 4: o EXECUTE da funcao nao e so do service_role.';
  END IF;
  -- o texto acima de 3000 nao cabe na familia: aborta nomeando, em vez de deixar a familia sem o padrao em silencio
  SELECT count(*) INTO v_longos FROM public.tenant_settings WHERE orcamento_observacoes IS NOT NULL AND char_length(btrim(orcamento_observacoes)) > 3000;
  IF v_longos > 0 THEN
    RAISE EXCEPTION 'verificacao 5: % empresa(s) tem o texto do super admin acima de 3000 caracteres; nao foi copiado.', v_longos;
  END IF;
  SELECT count(*) INTO v_faltam
    FROM (SELECT DISTINCT s.tenant_id, m.familia FROM public.tenant_settings s
            JOIN public.orcamentista_materia_prima m ON m.tenant_id = s.tenant_id AND m.familia IS NOT NULL
           WHERE s.orcamento_observacoes IS NOT NULL AND btrim(s.orcamento_observacoes) <> '') e
   WHERE NOT EXISTS (SELECT 1 FROM public.orcamentista_texto_da_proposta t WHERE t.tenant_id = e.tenant_id AND t.familia = e.familia AND t.tipologia IS NULL);
  IF v_faltam > 0 THEN
    RAISE EXCEPTION 'verificacao 6: % familia(s) de empresa com o padrao do super admin ficaram sem a linha copiada.', v_faltam;
  END IF;
  RAISE NOTICE 'texto da proposta: tabela e funcao prontas; % linha(s) de familia', (SELECT count(*) FROM public.orcamentista_texto_da_proposta WHERE tipologia IS NULL);
END
$verifica$;

NOTIFY pgrst, 'reload schema';

COMMIT;
