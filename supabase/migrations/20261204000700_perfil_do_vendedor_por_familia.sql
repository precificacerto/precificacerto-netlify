-- 20261204000700_perfil_do_vendedor_por_familia.sql
--
-- O PERFIL DO VENDEDOR POR FAMILIA (dono do produto, 04/12/2026): "cada familia tem, em tese, a sua comissao, a sua margem de lucro. E cada
-- vendedor pode ter o seu formato de comissao e a sua margem de lucro [...] Quando ja sabe qual e o vendedor, vai criar sobre o levantamento e
-- sobre PVC, ou aluminio, ou porta interna, ele ja puxa as informacoes daquele vendedor com aquela familia." Decisoes do mesmo dia: o perfil unico
-- do vendedor SOME (so por familia); o levantamento com duas familias tem as condicoes de cada familia (um orcamento por familia).
--
-- ==> ESTA MIGRACAO GRAVA DADO DE CONTA: o semeio copia o perfil unico de cada vendedor para cada familia da empresa dele. Medido em
--     04/12/2026 (so leitura): 1 perfil (De Paula, tenant 20e08592, funcionario a4d39679: comissao 5, PROPORCIONAL, RT 1, lucro 10) x 4 familias
--     (ALUMINIO, PORTA_INTERNA_MJ, PORTA_INTERNA_NV, PVC) = 4 LINHAS, cada uma com a sua linha no superadmin_alteracao_log.
--
-- O QUE FAZ:
--   1. a tabela orcamentista_vendedor_perfil_familia (empresa x funcionario x familia), com os mesmos quatro campos e as mesmas CHECKs do perfil
--      unico; RLS com as quatro politicas de super admin e os mesmos grants (so service_role), como a orcamentista_vendedor_perfil;
--   2. a funcao orcamentista_gravar_perfil_do_vendedor (uma familia por vez; chave ausente mantem, null limpa; o autor e super admin ou usuario
--      da propria empresa; a familia tem de ser do catalogo e usada pela empresa; log com antes e depois);
--   3. o semeio acima (reaplicar nao semeia nem loga de novo).
--   A familia NAO tem FK para o catalogo, de proposito: o arrasto da remocao de familia (20261031000003) apaga com a lista de passos dele, e uma FK
--   RESTRICT o travaria, uma CASCADE apagaria sem log. A linha de familia que saiu do catalogo fica, e o leitor so le a familia do item.
--   A orcamentista_vendedor_perfil (o perfil unico) FICA, sem leitor novo: apagar e DROP, e DROP e do dono do produto. O codigo so a le enquanto
--   esta tabela nao existir (a janela entre o merge e a aplicacao).
--
-- GUARDA (aborta, nada e alterado): falta tabela de que esta depende; a tabela nova ja existe com outra forma.
-- VERIFICACAO (aborta): RLS ligada, as quatro politicas, nenhum grant a anon/authenticated, a funcao fechada; cada perfil unico tem a sua linha
-- em cada familia da empresa, com os mesmos valores, quando foi semeado nesta aplicacao.

BEGIN;

DO $guarda$
DECLARE v_falta text;
BEGIN
  SELECT string_agg(t, ', ') INTO v_falta
    FROM unnest(ARRAY['public.orcamentista_vendedor_perfil', 'public.orcamentista_familia_catalogo', 'public.orcamentista_materia_prima',
                      'public.employees', 'public.tenants', 'public.users', 'public.superadmin_alteracao_log']) t
   WHERE to_regclass(t) IS NULL;
  IF v_falta IS NOT NULL THEN
    RAISE EXCEPTION 'guarda: falta(m) % no banco % (usuario %). Nada foi alterado.', v_falta, current_database(), current_user;
  END IF;
  IF to_regclass('public.orcamentista_vendedor_perfil_familia') IS NOT NULL
     AND (SELECT string_agg(column_name || ' ' || data_type, ', ' ORDER BY column_name) FROM information_schema.columns
           WHERE table_schema = 'public' AND table_name = 'orcamentista_vendedor_perfil_familia')
         IS DISTINCT FROM 'atualizado_em timestamp with time zone, atualizado_por uuid, comissao_modo text, comissao_percentual numeric, employee_id uuid, familia text, lucro_projetado_percentual numeric, reserva_tecnica_percentual numeric, tenant_id uuid' THEN
    RAISE EXCEPTION 'guarda: a orcamentista_vendedor_perfil_familia ja existe com outra forma. Nada foi alterado.';
  END IF;
END
$guarda$;

CREATE TABLE IF NOT EXISTS public.orcamentista_vendedor_perfil_familia (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL,
  familia text NOT NULL CONSTRAINT orcamentista_vendedor_perfil_familia_familia_forma CHECK (familia ~ '^[A-Z][A-Z0-9_]{0,39}$'),
  comissao_percentual numeric CHECK (comissao_percentual IS NULL OR (comissao_percentual >= 0 AND comissao_percentual <= 100)),
  comissao_modo text CHECK (comissao_modo IS NULL OR comissao_modo IN ('PROPORCIONAL', 'CONGELADA')),
  reserva_tecnica_percentual numeric CHECK (reserva_tecnica_percentual IS NULL OR (reserva_tecnica_percentual >= 0 AND reserva_tecnica_percentual <= 100)),
  lucro_projetado_percentual numeric CHECK (lucro_projetado_percentual IS NULL OR (lucro_projetado_percentual >= 0 AND lucro_projetado_percentual <= 100)),
  atualizado_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, employee_id, familia),
  FOREIGN KEY (employee_id, tenant_id) REFERENCES public.employees(id, tenant_id) ON DELETE CASCADE
);
COMMENT ON TABLE public.orcamentista_vendedor_perfil_familia IS
  'O perfil do vendedor em cada familia (dono do produto, 04/12/2026): comissao, modo, reserva tecnica e lucro projetado. Substitui o perfil unico.';

ALTER TABLE public.orcamentista_vendedor_perfil_familia ENABLE ROW LEVEL SECURITY;
DO $politicas$
DECLARE v_cmd text; v_nome text;
BEGIN
  FOREACH v_cmd IN ARRAY ARRAY['select', 'insert', 'update', 'delete'] LOOP
    v_nome := 'orcamentista_vendedor_perfil_familia_' || v_cmd || '_super_admin';
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'orcamentista_vendedor_perfil_familia' AND policyname = v_nome) THEN
      EXECUTE format('CREATE POLICY %I ON public.orcamentista_vendedor_perfil_familia FOR %s %s', v_nome, upper(v_cmd),
        CASE v_cmd WHEN 'insert' THEN 'WITH CHECK (is_super_admin())'
                   WHEN 'update' THEN 'USING (is_super_admin()) WITH CHECK (is_super_admin())'
                   ELSE 'USING (is_super_admin())' END);
    END IF;
  END LOOP;
END
$politicas$;

-- os grants do perfil unico (medidos em 04/12/2026): so service_role; o privilegio padrao de producao daria a anon e authenticated
REVOKE ALL ON public.orcamentista_vendedor_perfil_familia FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.orcamentista_vendedor_perfil_familia TO service_role;

CREATE OR REPLACE FUNCTION public.orcamentista_gravar_perfil_do_vendedor(
  p_tenant uuid, p_por uuid, p_employee uuid, p_familia text, p_valores jsonb
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_chave text;
  v_antes jsonb;
  v_depois jsonb;
  v_linha public.orcamentista_vendedor_perfil_familia%ROWTYPE;
BEGIN
  -- o autor: super admin, ou usuario ativo da propria empresa (a rota ja conferiu a permissao do modulo)
  IF p_por IS NULL OR NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id = p_por AND (u.is_super_admin IS TRUE OR (u.tenant_id = p_tenant AND u.is_active IS NOT FALSE))) THEN
    RAISE EXCEPTION 'perfil do vendedor: o autor nao e desta empresa.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_tenant IS NULL OR p_employee IS NULL OR p_familia IS NULL OR p_valores IS NULL OR jsonb_typeof(p_valores) <> 'object' THEN
    RAISE EXCEPTION 'perfil do vendedor: a empresa, o funcionario, a familia e os valores sao obrigatorios.' USING ERRCODE = '22023';
  END IF;
  SELECT k INTO v_chave FROM jsonb_object_keys(p_valores) k
   WHERE k NOT IN ('comissao_percentual', 'comissao_modo', 'reserva_tecnica_percentual', 'lucro_projetado_percentual') LIMIT 1;
  IF v_chave IS NOT NULL THEN
    RAISE EXCEPTION 'perfil do vendedor: campo desconhecido "%".', v_chave USING ERRCODE = '22023';
  END IF;
  -- o funcionario de outra empresa e o inexistente recebem a mesma frase
  IF NOT EXISTS (SELECT 1 FROM public.employees e WHERE e.id = p_employee AND e.tenant_id = p_tenant) THEN
    RAISE EXCEPTION 'perfil do vendedor: funcionario nao encontrado nesta empresa.' USING ERRCODE = 'no_data_found';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_familia_catalogo f WHERE f.chave = p_familia) THEN
    RAISE EXCEPTION 'perfil do vendedor: a familia % nao existe no catalogo.', p_familia USING ERRCODE = 'no_data_found';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_materia_prima m WHERE m.tenant_id = p_tenant AND m.familia = p_familia) THEN
    RAISE EXCEPTION 'perfil do vendedor: a familia % nao e usada por esta empresa.', p_familia USING ERRCODE = 'no_data_found';
  END IF;
  -- o tipo de cada valor: numero ou null nos percentuais; texto ou null no modo (as CHECKs da tabela conferem a faixa e a lista)
  SELECT k INTO v_chave FROM jsonb_each(p_valores) e(k, v)
   WHERE jsonb_typeof(v) <> 'null'
     AND ((k = 'comissao_modo' AND jsonb_typeof(v) <> 'string') OR (k <> 'comissao_modo' AND jsonb_typeof(v) <> 'number')) LIMIT 1;
  IF v_chave IS NOT NULL THEN
    RAISE EXCEPTION 'perfil do vendedor: o valor de % esta no formato errado.', v_chave USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_linha FROM public.orcamentista_vendedor_perfil_familia x
   WHERE x.tenant_id = p_tenant AND x.employee_id = p_employee AND x.familia = p_familia FOR UPDATE;
  v_antes := CASE WHEN FOUND THEN to_jsonb(v_linha) - 'tenant_id' ELSE NULL END;

  INSERT INTO public.orcamentista_vendedor_perfil_familia AS t
         (tenant_id, employee_id, familia, comissao_percentual, comissao_modo, reserva_tecnica_percentual, lucro_projetado_percentual, atualizado_por, atualizado_em)
  VALUES (p_tenant, p_employee, p_familia,
          CASE WHEN p_valores ? 'comissao_percentual' THEN (p_valores ->> 'comissao_percentual')::numeric ELSE v_linha.comissao_percentual END,
          CASE WHEN p_valores ? 'comissao_modo' THEN p_valores ->> 'comissao_modo' ELSE v_linha.comissao_modo END,
          CASE WHEN p_valores ? 'reserva_tecnica_percentual' THEN (p_valores ->> 'reserva_tecnica_percentual')::numeric ELSE v_linha.reserva_tecnica_percentual END,
          CASE WHEN p_valores ? 'lucro_projetado_percentual' THEN (p_valores ->> 'lucro_projetado_percentual')::numeric ELSE v_linha.lucro_projetado_percentual END,
          p_por, now())
  ON CONFLICT (tenant_id, employee_id, familia) DO UPDATE
     SET comissao_percentual = EXCLUDED.comissao_percentual, comissao_modo = EXCLUDED.comissao_modo,
         reserva_tecnica_percentual = EXCLUDED.reserva_tecnica_percentual, lucro_projetado_percentual = EXCLUDED.lucro_projetado_percentual,
         atualizado_por = EXCLUDED.atualizado_por, atualizado_em = EXCLUDED.atualizado_em
  RETURNING to_jsonb(t) - 'tenant_id' INTO v_depois;

  INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
  VALUES (p_tenant, 'orcamentista_vendedor_perfil_familia', p_employee::text || '/' || p_familia, v_antes, v_depois, p_por);
  RETURN v_depois;
END
$fn$;

REVOKE ALL ON FUNCTION public.orcamentista_gravar_perfil_do_vendedor(uuid, uuid, uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.orcamentista_gravar_perfil_do_vendedor(uuid, uuid, uuid, text, jsonb) TO service_role;

-- O SEMEIO: o perfil unico de cada vendedor vai para cada familia da empresa dele; o que ja existe nao e tocado
CREATE TEMP TABLE _semeio_000700 (tenant_id uuid, employee_id uuid, familia text) ON COMMIT DELETE ROWS;
WITH semeadas AS (
  INSERT INTO public.orcamentista_vendedor_perfil_familia
         (tenant_id, employee_id, familia, comissao_percentual, comissao_modo, reserva_tecnica_percentual, lucro_projetado_percentual, atualizado_por, atualizado_em)
  SELECT p.tenant_id, p.employee_id, f.familia, p.comissao_percentual, p.comissao_modo, p.reserva_tecnica_percentual, p.lucro_projetado_percentual,
         p.atualizado_por, now()
    FROM public.orcamentista_vendedor_perfil p
    JOIN (SELECT DISTINCT tenant_id, familia FROM public.orcamentista_materia_prima WHERE familia IS NOT NULL) f ON f.tenant_id = p.tenant_id
  ON CONFLICT (tenant_id, employee_id, familia) DO NOTHING
  RETURNING *
), logadas AS (
  INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
  SELECT s.tenant_id, 'orcamentista_vendedor_perfil_familia', s.employee_id::text || '/' || s.familia, NULL,
         (to_jsonb(s) - 'tenant_id') || jsonb_build_object('origem', 'semeio 20261204000700: copia do perfil unico'), NULL
    FROM semeadas s
  RETURNING 1
)
INSERT INTO _semeio_000700 SELECT tenant_id, employee_id, familia FROM semeadas;

DO $verifica$
DECLARE v_n int; v_txt text;
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.orcamentista_vendedor_perfil_familia'::regclass) THEN
    RAISE EXCEPTION 'verificacao 1: a RLS da tabela nova esta desligada.';
  END IF;
  SELECT count(*) INTO v_n FROM pg_policies WHERE schemaname = 'public' AND tablename = 'orcamentista_vendedor_perfil_familia' AND qual IS NOT DISTINCT FROM CASE cmd WHEN 'INSERT' THEN NULL ELSE 'is_super_admin()' END;
  IF v_n <> 4 THEN RAISE EXCEPTION 'verificacao 2: a tabela nova tem % politica(s) de super admin, e nao 4.', v_n; END IF;
  SELECT string_agg(DISTINCT grantee, ', ') INTO v_txt FROM information_schema.role_table_grants
   WHERE table_schema = 'public' AND table_name = 'orcamentista_vendedor_perfil_familia' AND grantee IN ('anon', 'authenticated', 'PUBLIC');
  IF v_txt IS NOT NULL THEN RAISE EXCEPTION 'verificacao 3: a tabela nova esta aberta a %.', v_txt; END IF;
  SELECT string_agg(r, ', ') INTO v_txt FROM unnest(ARRAY['anon', 'authenticated', 'public']) r
   WHERE has_function_privilege(CASE r WHEN 'public' THEN 'anon' ELSE r END, 'public.orcamentista_gravar_perfil_do_vendedor(uuid, uuid, uuid, text, jsonb)', 'EXECUTE');
  IF v_txt IS NOT NULL THEN RAISE EXCEPTION 'verificacao 4: a funcao esta aberta a %.', v_txt; END IF;
  IF NOT (SELECT prosecdef AND proconfig @> ARRAY['search_path=public, pg_temp'] FROM pg_proc WHERE oid = 'public.orcamentista_gravar_perfil_do_vendedor(uuid, uuid, uuid, text, jsonb)'::regprocedure) THEN
    RAISE EXCEPTION 'verificacao 5: a funcao nao e SECURITY DEFINER com o search_path fixo.';
  END IF;
  -- cada perfil unico tem a sua linha em cada familia da empresa (semeada agora ou antes)
  SELECT count(*) INTO v_n
    FROM public.orcamentista_vendedor_perfil p
    JOIN (SELECT DISTINCT tenant_id, familia FROM public.orcamentista_materia_prima WHERE familia IS NOT NULL) f ON f.tenant_id = p.tenant_id
   WHERE NOT EXISTS (SELECT 1 FROM public.orcamentista_vendedor_perfil_familia x WHERE x.tenant_id = p.tenant_id AND x.employee_id = p.employee_id AND x.familia = f.familia);
  IF v_n > 0 THEN RAISE EXCEPTION 'verificacao 6: % par(es) vendedor x familia sem o perfil.', v_n; END IF;
  -- o que foi semeado agora tem os valores do perfil unico, um a um
  SELECT count(*) INTO v_n FROM _semeio_000700 s
    JOIN public.orcamentista_vendedor_perfil p ON p.tenant_id = s.tenant_id AND p.employee_id = s.employee_id
    JOIN public.orcamentista_vendedor_perfil_familia x ON x.tenant_id = s.tenant_id AND x.employee_id = s.employee_id AND x.familia = s.familia
   WHERE (x.comissao_percentual, x.comissao_modo, x.reserva_tecnica_percentual, x.lucro_projetado_percentual)
         IS DISTINCT FROM (p.comissao_percentual, p.comissao_modo, p.reserva_tecnica_percentual, p.lucro_projetado_percentual);
  IF v_n > 0 THEN RAISE EXCEPTION 'verificacao 7: % linha(s) semeada(s) com valores diferentes do perfil unico.', v_n; END IF;
  SELECT count(*) INTO v_n FROM _semeio_000700;
  IF v_n <> (SELECT count(*) FROM public.superadmin_alteracao_log l WHERE l.tabela = 'orcamentista_vendedor_perfil_familia' AND l.depois ->> 'origem' = 'semeio 20261204000700: copia do perfil unico'
                AND EXISTS (SELECT 1 FROM _semeio_000700 s WHERE l.chave = s.employee_id::text || '/' || s.familia AND l.tenant_id = s.tenant_id)) THEN
    RAISE EXCEPTION 'verificacao 8: as linhas semeadas e as do log nao fecham.';
  END IF;
  RAISE NOTICE 'perfil do vendedor por familia: % linha(s) semeada(s) agora; % no total.', v_n, (SELECT count(*) FROM public.orcamentista_vendedor_perfil_familia);
END
$verifica$;

NOTIFY pgrst, 'reload schema';

COMMIT;
