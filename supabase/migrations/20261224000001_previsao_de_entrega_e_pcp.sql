-- 20261224000001_previsao_de_entrega_e_pcp.sql
--
-- A PREVISAO DE ENTREGA E O PCP (dono do produto, 24/12/2026): "abaixo deles, acima da observacao, nos vamos ter ali mais uma forma de
-- previsao de entrega, que tambem deve ter o asterisco de obrigatorio preencher. Essa data ela vai ser inserida posteriormente numa secao
-- chamada PCP, Programa de Controle de Producao [...] Cada coluna representa uma categoria de componente, ferragem, vidro, acessorios e coisas
-- desse tipo, e cada uma tem a sua data, limite de compra, que referencia a data limite de recebimento." Decisoes do mesmo dia: as colunas do PCP
-- sao as CATEGORIAS DO CATALOGO (orcamentista_categoria_catalogo), cada uma com os seus dias por EMPRESA; tudo no mesmo PR, num merge so.
--
-- ==> NAO GRAVA DADO DE CONTA. So estrutura: uma coluna nula e uma tabela vazia. Nenhum UPDATE, nenhum INSERT, nada apagado.
--
-- O QUE FAZ:
--   1. budgets.delivery_forecast date, NULA (nula = nao informada). O obrigatorio e da TELA, nao CHECK: ha orcamentos de antes sem a data, e
--      uma CHECK os recusaria em qualquer UPDATE (ausente-vs-falso.md: sem data e "nao informada", nunca uma data inventada).
--      A VENDA NAO GANHA COPIA: o PCP le a data do orcamento pela ligacao sales.budget_id -> budgets(id) (sales_budget_id_fkey). Medido em
--      producao em 24/12/2026: as 20 vendas efetivadas (COMPLETED, ativas, FROM_BUDGET) tem budget_id, e em 20 de 20 o orcamento aponta a
--      venda de volta (budgets.sale_id) e e do mesmo tenant; os 21 orcamentos PAID tem sale_id. Copiar seria a segunda copia da mesma data
--      (copia-divergente.md): editar a previsao depois da venda deixaria duas verdades.
--   2. pcp_prazo_categoria: por empresa e categoria do catalogo, quantos dias ANTES da entrega e o limite de compra, o de recebimento e o de
--      preparo (o "encaixilhado 5 dias antes", opcional). Cada um nulo = nao configurado (nunca 0: 0 e "no dia da entrega"). Faixa 0..365;
--      compra >= recebimento >= preparo quando os dois lados estao preenchidos. Uma linha por (empresa, categoria).
--      A categoria NAO tem FK para orcamentista_categoria_catalogo, de proposito (o mesmo motivo da 20261204001200 com a familia): a remocao
--      de categoria do catalogo e o arrasto declarado da 20261102000002, que so apaga o que os passos dele conhecem. Uma FK RESTRICT travaria a
--      remocao; uma CASCADE apagaria sem log; e o fecho da proxima migracao do arrasto abortaria por uma FK que os passos nao conhecem. A rota
--      confere que a categoria existe no catalogo ao gravar, e o leitor ignora a linha cuja categoria saiu do catalogo.
--      RLS ligada; a leitura direta so pelo tenant (get_auth_tenant_id(), a mesma condicao de tenant_expense_config, medida em 24/12/2026) ou
--      pelo super admin; NENHUMA politica de escrita e nenhum grant a anon/authenticated: a permissao por modulo (pcp) nao existe no RLS, entao
--      quem grava e a rota, pelo service_role, depois de conferir o modulo. O privilegio padrao de producao daria tudo a authenticated (medido:
--      pg_default_acl do postgres no schema public), por isso o REVOKE e de PUBLIC, anon e authenticated.
--
-- GUARDA (aborta, nada e alterado): falta tabela ou funcao de que esta depende (budgets, sales, tenants, users, o catalogo de categorias,
-- get_auth_tenant_id(), is_super_admin(), a FK sales_budget_id_fkey que o PCP le); a coluna ja existe com outro tipo; a tabela ja existe com
-- outra forma. Nomeia o banco e o usuario (a licao da 20261102000002 colada no projeto errado).
-- VERIFICACAO (aborta): a coluna date, nula, sem default; a tabela com as colunas, as CHECKs e a UNIQUE; RLS ligada; a unica politica, de
-- SELECT, com a condicao de tenant; nenhum privilegio a anon, authenticated ou PUBLIC; o service_role le, insere e atualiza, e nao apaga.

BEGIN;

DO $guarda$
DECLARE v_falta text; v_forma text;
BEGIN
  SELECT string_agg(t, ', ') INTO v_falta
    FROM unnest(ARRAY['public.budgets', 'public.sales', 'public.tenants', 'public.users', 'public.orcamentista_categoria_catalogo']) t
   WHERE to_regclass(t) IS NULL;
  IF v_falta IS NULL THEN
    SELECT string_agg(f, ', ') INTO v_falta FROM unnest(ARRAY['public.get_auth_tenant_id()', 'public.is_super_admin()']) f WHERE to_regprocedure(f) IS NULL;
  END IF;
  IF v_falta IS NULL AND NOT EXISTS (SELECT 1 FROM pg_constraint c WHERE c.conname = 'sales_budget_id_fkey' AND c.contype = 'f'
                                      AND c.conrelid = 'public.sales'::regclass AND c.confrelid = 'public.budgets'::regclass) THEN
    v_falta := 'a FK sales_budget_id_fkey (sales.budget_id -> budgets.id), que o PCP le';
  END IF;
  IF v_falta IS NOT NULL THEN
    RAISE EXCEPTION 'guarda: falta(m) % no banco % (usuario %). Nada foi alterado.', v_falta, current_database(), current_user;
  END IF;
  SELECT data_type INTO v_forma FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'budgets' AND column_name = 'delivery_forecast';
  IF v_forma IS NOT NULL AND v_forma <> 'date' THEN
    RAISE EXCEPTION 'guarda: budgets.delivery_forecast ja existe como %, e nao date. Nada foi alterado.', v_forma;
  END IF;
  IF to_regclass('public.pcp_prazo_categoria') IS NOT NULL
     AND (SELECT string_agg(column_name || ' ' || data_type, ', ' ORDER BY column_name) FROM information_schema.columns
           WHERE table_schema = 'public' AND table_name = 'pcp_prazo_categoria')
         IS DISTINCT FROM 'atualizado_por uuid, categoria_chave text, created_at timestamp with time zone, dias_compra_antes integer, dias_preparo_antes integer, dias_recebimento_antes integer, id uuid, tenant_id uuid, updated_at timestamp with time zone' THEN
    RAISE EXCEPTION 'guarda: a pcp_prazo_categoria ja existe com outra forma. Nada foi alterado.';
  END IF;
END
$guarda$;

-- 1. A previsao de entrega do orcamento
ALTER TABLE public.budgets ADD COLUMN IF NOT EXISTS delivery_forecast date;
COMMENT ON COLUMN public.budgets.delivery_forecast IS
  'Previsão de entrega (dono do produto, 24/12/2026): obrigatória na tela do orçamento; nula = não informada (orçamentos de antes). O PCP a lê pela venda (sales.budget_id).';

-- 2. Os prazos do PCP por empresa e categoria
CREATE TABLE IF NOT EXISTS public.pcp_prazo_categoria (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  categoria_chave text NOT NULL CONSTRAINT pcp_prazo_categoria_chave_forma CHECK (categoria_chave ~ '^[A-Z][A-Z0-9_]{0,39}$'),
  dias_compra_antes integer CONSTRAINT pcp_prazo_categoria_compra_faixa CHECK (dias_compra_antes IS NULL OR dias_compra_antes BETWEEN 0 AND 365),
  dias_recebimento_antes integer CONSTRAINT pcp_prazo_categoria_recebimento_faixa CHECK (dias_recebimento_antes IS NULL OR dias_recebimento_antes BETWEEN 0 AND 365),
  dias_preparo_antes integer CONSTRAINT pcp_prazo_categoria_preparo_faixa CHECK (dias_preparo_antes IS NULL OR dias_preparo_antes BETWEEN 0 AND 365),
  atualizado_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pcp_prazo_categoria_ordem CHECK (
        (dias_compra_antes IS NULL OR dias_recebimento_antes IS NULL OR dias_compra_antes >= dias_recebimento_antes)
    AND (dias_recebimento_antes IS NULL OR dias_preparo_antes IS NULL OR dias_recebimento_antes >= dias_preparo_antes)
    AND (dias_compra_antes IS NULL OR dias_preparo_antes IS NULL OR dias_compra_antes >= dias_preparo_antes)),
  CONSTRAINT pcp_prazo_categoria_uma_por_categoria UNIQUE (tenant_id, categoria_chave)
);
COMMENT ON TABLE public.pcp_prazo_categoria IS
  'PCP (dono do produto, 24/12/2026): por empresa e categoria do catálogo, os dias antes da entrega do limite de compra, de recebimento e de preparo. Nulo = prazo não configurado, nunca 0.';

ALTER TABLE public.pcp_prazo_categoria ENABLE ROW LEVEL SECURITY;
DO $politicas$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'pcp_prazo_categoria' AND policyname = 'pcp_prazo_categoria_select_tenant') THEN
    CREATE POLICY pcp_prazo_categoria_select_tenant ON public.pcp_prazo_categoria FOR SELECT
      USING (tenant_id = public.get_auth_tenant_id() OR public.is_super_admin());
  END IF;
END
$politicas$;

REVOKE ALL ON public.pcp_prazo_categoria FROM PUBLIC, anon, authenticated;
-- o service_role le, insere e atualiza, e so: limpar um prazo e grava-lo nulo, e a rota nao tem caminho de apagar. O privilegio padrao de
-- producao lhe daria tudo; tirado aqui e devolvido so o que a rota usa (a linha da empresa apagada sai pela FK do tenant, sem grant).
REVOKE ALL ON public.pcp_prazo_categoria FROM service_role;
GRANT SELECT, INSERT, UPDATE ON public.pcp_prazo_categoria TO service_role;

DO $verifica$
DECLARE v_n int; v_txt text;
BEGIN
  SELECT count(*) INTO v_n FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'budgets' AND column_name = 'delivery_forecast'
     AND data_type = 'date' AND is_nullable = 'YES' AND column_default IS NULL;
  IF v_n <> 1 THEN RAISE EXCEPTION 'verificacao 1: budgets.delivery_forecast nao e date, nula e sem default.'; END IF;
  SELECT string_agg(column_name || ' ' || data_type || ' ' || is_nullable, ', ' ORDER BY column_name) INTO v_txt FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'pcp_prazo_categoria';
  IF v_txt IS DISTINCT FROM 'atualizado_por uuid YES, categoria_chave text NO, created_at timestamp with time zone NO, dias_compra_antes integer YES, dias_preparo_antes integer YES, dias_recebimento_antes integer YES, id uuid NO, tenant_id uuid NO, updated_at timestamp with time zone NO' THEN
    RAISE EXCEPTION 'verificacao 2: a pcp_prazo_categoria tem outra forma: %', v_txt;
  END IF;
  SELECT string_agg(conname, ', ' ORDER BY conname) INTO v_txt FROM pg_constraint
   WHERE conrelid = 'public.pcp_prazo_categoria'::regclass AND contype IN ('c', 'u');
  IF v_txt IS DISTINCT FROM 'pcp_prazo_categoria_chave_forma, pcp_prazo_categoria_compra_faixa, pcp_prazo_categoria_ordem, pcp_prazo_categoria_preparo_faixa, pcp_prazo_categoria_recebimento_faixa, pcp_prazo_categoria_uma_por_categoria' THEN
    RAISE EXCEPTION 'verificacao 3: as CHECKs e a UNIQUE da pcp_prazo_categoria sao outras: %', v_txt;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.pcp_prazo_categoria'::regclass AND contype = 'f'
              AND confrelid = 'public.orcamentista_categoria_catalogo'::regclass) THEN
    RAISE EXCEPTION 'verificacao 4: a pcp_prazo_categoria aponta o catalogo de categorias por FK (o arrasto da remocao nao a conhece).';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.pcp_prazo_categoria'::regclass) THEN
    RAISE EXCEPTION 'verificacao 5: a RLS da pcp_prazo_categoria esta desligada.';
  END IF;
  SELECT string_agg(policyname || ' ' || cmd || ' ' || coalesce(qual, '-') || ' ' || coalesce(with_check, '-'), '; ') INTO v_txt
    FROM pg_policies WHERE schemaname = 'public' AND tablename = 'pcp_prazo_categoria';
  IF v_txt IS DISTINCT FROM 'pcp_prazo_categoria_select_tenant SELECT ((tenant_id = get_auth_tenant_id()) OR is_super_admin()) -' THEN
    RAISE EXCEPTION 'verificacao 6: as politicas da pcp_prazo_categoria sao outras: %', v_txt;
  END IF;
  SELECT string_agg(DISTINCT grantee, ', ') INTO v_txt FROM information_schema.role_table_grants
   WHERE table_schema = 'public' AND table_name = 'pcp_prazo_categoria' AND grantee IN ('anon', 'authenticated', 'PUBLIC');
  IF v_txt IS NOT NULL THEN RAISE EXCEPTION 'verificacao 7: a pcp_prazo_categoria esta aberta a %.', v_txt; END IF;
  IF NOT (has_table_privilege('service_role', 'public.pcp_prazo_categoria', 'SELECT')
          AND has_table_privilege('service_role', 'public.pcp_prazo_categoria', 'INSERT')
          AND has_table_privilege('service_role', 'public.pcp_prazo_categoria', 'UPDATE')
          AND NOT EXISTS (SELECT 1 FROM pg_class c, aclexplode(c.relacl) a
                           WHERE c.oid = 'public.pcp_prazo_categoria'::regclass AND a.grantee = 'service_role'::regrole
                             AND a.privilege_type NOT IN ('SELECT', 'INSERT', 'UPDATE'))) THEN
    RAISE EXCEPTION 'verificacao 8: o service_role nao le, insere e atualiza (e so isso) a pcp_prazo_categoria.';
  END IF;
  RAISE NOTICE 'previsao de entrega e PCP: a coluna e a tabela conferidas; % prazo(s) gravado(s).', (SELECT count(*) FROM public.pcp_prazo_categoria);
END
$verifica$;

NOTIFY pgrst, 'reload schema';

COMMIT;
