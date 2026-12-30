-- 20261231000500_itens_reprecificados_e_nota_por_cliente.sql
--
-- OS ITENS REPRECIFICADOS DA VENDA (o 2o degrau da cascata do desconto) E A NOTA POR CLIENTE E FAMILIA (dono do produto, 30/12/2026).
--   "Apos o desconto, a decupagem, e como se os itens tivessem um novo preco [...] uma secao onde fique registrado os itens reprecificados, prontos
--   para a emissao da nota fiscal." E: "Clico no cliente, abrem todos os pedidos precificados dele, por familia; seleciono os itens e envio para a
--   nota fiscal; vou na outra familia, seleciono, envio. Abro a nota: esta tudo la dentro." E um botao para construir a nota manualmente.
--
-- ==> NAO GRAVA DADO DE CONTA. So estrutura: uma tabela nova vazia, tres colunas novas na fiscal_nfe_rascunho (com o padrao que preserva o que a
--     20261231000300 ja fazia: origem VENDA, nenhuma venda listada, nenhum cliente), dois indices e duas funcoes de gatilho. Nada e apagado: sem
--     DROP, sem DELETE, sem TRUNCATE, sem ALTER ... DROP.
-- ==> A NOTA NAO MOVE O ESTOQUE (#649) e NAO ALTERA A VENDA nem o caixa: nada aqui le ou escreve estoque_*, sales, sale_items ou cash_entries.
-- ==> PRESSUPOE a 20261231000300 (a fiscal_nfe_rascunho, na forma dela: a guarda confere coluna a coluna). Sem esta migracao, a gravacao dos itens
--     reprecificados responde 409 com o aviso nomeado e a tela calcula na hora (marcado "calculado agora, nao gravado"); a nota por cliente e a
--     manual respondem 409 com o aviso. Nunca 500.
--
-- 1. public.sale_item_reprecificado — FATO HISTORICO (fato-vs-referencia): gravado quando a venda e efetivada, pelo mesmo caminho que reparte o
--    desconto entre as linhas; NAO MUDA DEPOIS (nenhum UPDATE: o gatilho recusa, e o service_role so tem SELECT e INSERT). Uma linha por item da
--    Precificacao (a familia IA-<n> repartida) e uma por linha comum da venda: a familia, o item, a quantidade, o unitario de ANTES do desconto, o
--    fator da familia, o unitario e o total REPRECIFICADOS (operacao por dentro), os tributos por dentro (ICMS, PIS, COFINS contidos) e por fora
--    (IPI, IBS, CBS, IS), o total com o por fora, a origem (PRECIFICACAO, LINHA ou LINHA_INTEIRA) e os avisos nomeados. Apagar a venda ou o item
--    apaga o que dependia deles (ON DELETE CASCADE, a acao da chave estrangeira, nao um DELETE desta migracao).
-- 2. public.fiscal_nfe_rascunho ganha:
--      origem      text NOT NULL DEFAULT 'VENDA'   VENDA (a venda inteira, como ate hoje), SELECAO (itens escolhidos por cliente e familia, de um ou
--                                                  mais pedidos do MESMO cliente) ou MANUAL (a nota construida do zero);
--      customer_id uuid                            o cliente da nota (SELECAO e MANUAL); conferido pelo gatilho (mesma empresa); sem FK para nao travar
--                                                  a exclusao do cliente (a nota guarda o destinatario congelado nos dados);
--      vendas      uuid[] NOT NULL DEFAULT '{}'    os pedidos de onde os itens vieram (SELECAO): o saldo a faturar de cada venda le as notas por
--                                                  sale_id OU por esta lista. O gatilho confere que cada venda e da empresa e do cliente da nota.
--    A NF-e leva o pedido POR ITEM (I60 xPed / I61 nItemPed): uma nota junta itens de mais de um pedido do mesmo cliente.
--
-- GUARDA (aborta, nada e alterado): falta a tenants, users, sales, sale_items, customers, a fiscal_nfe_rascunho na forma da 20261231000300, ou as
-- funcoes de RLS; a sale_item_reprecificado ja existe com outra forma; uma das colunas novas ja existe com outro tipo.
-- VERIFICACAO (aborta): a forma das duas tabelas, RLS, a politica unica, nada a anon/authenticated, os privilegios exatos do service_role (SELECT e
-- INSERT na nova; SELECT, INSERT e UPDATE no rascunho), as CHECKs, o UNIQUE da chave por venda, os indices, os dois gatilhos e as funcoes fechadas
-- por RPC, as chaves estrangeiras, nenhuma ligacao com estoque/caixa nas funcoes, e nenhum dado gravado por esta migracao.

BEGIN;

DO $guarda$
DECLARE v_falta text; v_forma text;
  v_rascunho_0300 text := 'atualizado_em timestamp with time zone, atualizado_por uuid, criado_em timestamp with time zone, criado_por uuid, dados jsonb, destinatario_nome text, escolhas jsonb, historico jsonb, id uuid, nota_saida_id uuid, pendencias jsonb, sale_id uuid, situacao text, tenant_id uuid, valor_total numeric';
  v_rascunho_0500 text := 'atualizado_em timestamp with time zone, atualizado_por uuid, criado_em timestamp with time zone, criado_por uuid, customer_id uuid, dados jsonb, destinatario_nome text, escolhas jsonb, historico jsonb, id uuid, nota_saida_id uuid, origem text, pendencias jsonb, sale_id uuid, situacao text, tenant_id uuid, valor_total numeric, vendas ARRAY';
  v_nova text := 'avisos jsonb, chave text, codigo text, criado_em timestamp with time zone, criado_por uuid, desconto numeric, descricao text, familia_codigo text, familia_descricao text, familia_ordem integer, fator numeric, frete numeric, id uuid, item_ordem integer, n_item_ped integer, origem text, outras numeric, quantidade numeric, sale_id uuid, sale_item_id uuid, servico boolean, tenant_id uuid, tributos_por_dentro jsonb, tributos_por_fora jsonb, unidade text, valor_por_fora numeric, valor_total numeric, valor_total_com_por_fora numeric, valor_unitario numeric, valor_unitario_antes numeric';
BEGIN
  SELECT string_agg(t, ', ') INTO v_falta
    FROM unnest(ARRAY['public.tenants', 'public.users', 'public.sales', 'public.sale_items', 'public.customers', 'public.fiscal_nfe_rascunho']) t WHERE to_regclass(t) IS NULL;
  IF v_falta IS NULL THEN
    SELECT string_agg(f, ', ') INTO v_falta FROM unnest(ARRAY['public.get_auth_tenant_id()', 'public.is_super_admin()', 'public.fiscal_nfe_rascunho_confere()']) f WHERE to_regprocedure(f) IS NULL;
  END IF;
  IF v_falta IS NOT NULL THEN
    RAISE EXCEPTION 'guarda: falta(m) % no banco % (usuario %). A 20261231000300 vem antes desta. Nada foi alterado.', v_falta, current_database(), current_user;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'customers' AND column_name = 'tenant_id' AND data_type = 'uuid')
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'sale_items' AND column_name = 'sale_id' AND data_type = 'uuid') THEN
    RAISE EXCEPTION 'guarda: customers.tenant_id ou sale_items.sale_id nao existem como uuid neste banco. Nada foi alterado.';
  END IF;
  SELECT string_agg(column_name || ' ' || data_type, ', ' ORDER BY column_name) INTO v_forma
    FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'fiscal_nfe_rascunho';
  IF v_forma IS DISTINCT FROM v_rascunho_0300 AND v_forma IS DISTINCT FROM v_rascunho_0500 THEN
    RAISE EXCEPTION 'guarda: a fiscal_nfe_rascunho tem outra forma (%): esta migracao pressupoe a da 20261231000300. Nada foi alterado.', v_forma;
  END IF;
  IF to_regclass('public.sale_item_reprecificado') IS NOT NULL THEN
    SELECT string_agg(column_name || ' ' || data_type, ', ' ORDER BY column_name) INTO v_forma
      FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'sale_item_reprecificado';
    IF v_forma IS DISTINCT FROM v_nova THEN
      RAISE EXCEPTION 'guarda: a sale_item_reprecificado ja existe com outra forma (%). Nada foi alterado.', v_forma;
    END IF;
  END IF;
END
$guarda$;

-- 1. Os itens reprecificados (fato historico)
CREATE TABLE IF NOT EXISTS public.sale_item_reprecificado (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  sale_id uuid NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  sale_item_id uuid NOT NULL REFERENCES public.sale_items(id) ON DELETE CASCADE,
  chave text NOT NULL CONSTRAINT sale_item_reprecificado_chave_forma CHECK (chave ~ '^[A-Za-z0-9_-]{1,64}$'),
  n_item_ped integer NOT NULL CONSTRAINT sale_item_reprecificado_n_item_ped_faixa CHECK (n_item_ped BETWEEN 1 AND 999999),
  familia_ordem integer NOT NULL CONSTRAINT sale_item_reprecificado_familia_ordem_faixa CHECK (familia_ordem >= 1),
  familia_codigo text,
  familia_descricao text NOT NULL,
  item_ordem integer,
  codigo text,
  descricao text NOT NULL,
  quantidade numeric NOT NULL CONSTRAINT sale_item_reprecificado_quantidade_positiva CHECK (quantidade > 0),
  unidade text,
  valor_unitario_antes numeric,
  fator numeric,
  valor_unitario numeric NOT NULL,
  valor_total numeric NOT NULL CONSTRAINT sale_item_reprecificado_total_ao_centavo CHECK (valor_total = round(valor_total, 2)),
  desconto numeric,
  frete numeric,
  outras numeric,
  tributos_por_dentro jsonb CONSTRAINT sale_item_reprecificado_por_dentro_lista CHECK (tributos_por_dentro IS NULL OR jsonb_typeof(tributos_por_dentro) = 'array'),
  tributos_por_fora jsonb CONSTRAINT sale_item_reprecificado_por_fora_lista CHECK (tributos_por_fora IS NULL OR jsonb_typeof(tributos_por_fora) = 'array'),
  valor_por_fora numeric,
  valor_total_com_por_fora numeric NOT NULL,
  origem text NOT NULL CONSTRAINT sale_item_reprecificado_origem_lista CHECK (origem IN ('PRECIFICACAO', 'LINHA', 'LINHA_INTEIRA')),
  servico boolean NOT NULL,
  avisos jsonb NOT NULL CONSTRAINT sale_item_reprecificado_avisos_lista CHECK (jsonb_typeof(avisos) = 'array'),
  criado_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sale_item_reprecificado_item_da_precificacao CHECK ((origem = 'PRECIFICACAO') = (item_ordem IS NOT NULL)),
  CONSTRAINT sale_item_reprecificado_chave_por_venda UNIQUE (tenant_id, sale_id, chave)
);
CREATE INDEX IF NOT EXISTS sale_item_reprecificado_por_venda ON public.sale_item_reprecificado (tenant_id, sale_id, n_item_ped);
COMMENT ON TABLE public.sale_item_reprecificado IS
  'Os itens reprecificados da venda (dono do produto, 30/12/2026): o 2o degrau da cascata do desconto (a familia IA-<n> repartida entre os itens da Precificacao pelo maior resto; a linha comum como um item), com a operacao por dentro, os tributos por dentro e por fora e o total. Fato historico gravado na efetivacao da venda: nao muda depois. Escrita so pelo service_role.';

-- 2. A nota por cliente e familia, e a manual
ALTER TABLE public.fiscal_nfe_rascunho
  ADD COLUMN IF NOT EXISTS origem text NOT NULL DEFAULT 'VENDA',
  ADD COLUMN IF NOT EXISTS customer_id uuid,
  ADD COLUMN IF NOT EXISTS vendas uuid[] NOT NULL DEFAULT '{}'::uuid[];
DO $chk$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.fiscal_nfe_rascunho'::regclass AND conname = 'fiscal_nfe_rascunho_origem_lista') THEN
    ALTER TABLE public.fiscal_nfe_rascunho ADD CONSTRAINT fiscal_nfe_rascunho_origem_lista CHECK (origem IN ('VENDA', 'SELECAO', 'MANUAL'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.fiscal_nfe_rascunho'::regclass AND conname = 'fiscal_nfe_rascunho_origem_coerente') THEN
    -- a nota por cliente nao e de UMA venda (sale_id vazio; os pedidos estao em vendas); a manual nao vem de pedido nenhum
    ALTER TABLE public.fiscal_nfe_rascunho ADD CONSTRAINT fiscal_nfe_rascunho_origem_coerente CHECK (
      (origem <> 'SELECAO' OR (sale_id IS NULL AND customer_id IS NOT NULL)) AND (origem <> 'MANUAL' OR (sale_id IS NULL AND cardinality(vendas) = 0)));
  END IF;
END
$chk$;
CREATE INDEX IF NOT EXISTS fiscal_nfe_rascunho_por_cliente ON public.fiscal_nfe_rascunho (tenant_id, customer_id) WHERE customer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS fiscal_nfe_rascunho_por_vendas ON public.fiscal_nfe_rascunho USING gin (vendas);
COMMENT ON COLUMN public.fiscal_nfe_rascunho.origem IS 'VENDA (a venda inteira), SELECAO (itens escolhidos por cliente e familia, de um ou mais pedidos do mesmo cliente) ou MANUAL (construida do zero). 20261231000500.';
COMMENT ON COLUMN public.fiscal_nfe_rascunho.vendas IS 'Os pedidos (vendas) de onde vieram os itens da nota por cliente; o saldo a faturar de cada venda le as notas por sale_id ou por esta lista. 20261231000500.';

-- RLS e privilegios da tabela nova (a fiscal_nfe_rascunho ja os tem, da 20261231000300, e nao muda)
ALTER TABLE public.sale_item_reprecificado ENABLE ROW LEVEL SECURITY;
DO $pol$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'sale_item_reprecificado' AND policyname = 'sale_item_reprecificado_select_tenant') THEN
    CREATE POLICY sale_item_reprecificado_select_tenant ON public.sale_item_reprecificado FOR SELECT USING (tenant_id = public.get_auth_tenant_id() OR public.is_super_admin());
  END IF;
END
$pol$;
REVOKE ALL ON public.sale_item_reprecificado FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.sale_item_reprecificado FROM service_role;
GRANT SELECT, INSERT ON public.sale_item_reprecificado TO service_role;

-- O gatilho dos itens reprecificados: a venda e da empresa, o item e da venda; nada muda depois (fato historico).
CREATE OR REPLACE FUNCTION public.sale_item_reprecificado_confere()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $fn$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'o item reprecificado % e fato historico da venda %: nao muda depois de gravado', OLD.id, OLD.sale_id USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM sales WHERE id = NEW.sale_id AND tenant_id = NEW.tenant_id) THEN
    RAISE EXCEPTION 'a venda % nao e desta empresa: os itens reprecificados nao se gravam com venda de outra', NEW.sale_id USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM sale_items WHERE id = NEW.sale_item_id AND sale_id = NEW.sale_id) THEN
    RAISE EXCEPTION 'o item % nao e da venda %', NEW.sale_item_id, NEW.sale_id USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END
$fn$;
REVOKE ALL ON FUNCTION public.sale_item_reprecificado_confere() FROM PUBLIC, anon, authenticated, service_role;
CREATE OR REPLACE TRIGGER sale_item_reprecificado_confere BEFORE INSERT OR UPDATE ON public.sale_item_reprecificado
  FOR EACH ROW EXECUTE FUNCTION public.sale_item_reprecificado_confere();

-- O gatilho da nota por cliente: o cliente e cada venda listada sao da empresa; cada venda e do cliente da nota; a origem e o cliente nao trocam.
CREATE OR REPLACE FUNCTION public.fiscal_nfe_rascunho_confere_cliente()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $fn$
DECLARE v_fora uuid;
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.origem IS DISTINCT FROM OLD.origem OR NEW.customer_id IS DISTINCT FROM OLD.customer_id) THEN
    RAISE EXCEPTION 'o rascunho % nao troca de origem nem de cliente', OLD.id USING ERRCODE = '42501';
  END IF;
  IF NEW.customer_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM customers WHERE id = NEW.customer_id AND tenant_id = NEW.tenant_id) THEN
    RAISE EXCEPTION 'o cliente % nao e desta empresa', NEW.customer_id USING ERRCODE = '22023';
  END IF;
  IF cardinality(NEW.vendas) > 0 AND (TG_OP = 'INSERT' OR NEW.vendas IS DISTINCT FROM OLD.vendas) THEN
    SELECT v INTO v_fora FROM unnest(NEW.vendas) v
     WHERE NOT EXISTS (SELECT 1 FROM sales s WHERE s.id = v AND s.tenant_id = NEW.tenant_id AND s.customer_id IS NOT DISTINCT FROM NEW.customer_id) LIMIT 1;
    IF v_fora IS NOT NULL THEN
      RAISE EXCEPTION 'a venda % nao e desta empresa ou nao e do cliente da nota: a nota por cliente junta so pedidos do mesmo cliente', v_fora USING ERRCODE = '22023';
    END IF;
  END IF;
  RETURN NEW;
END
$fn$;
REVOKE ALL ON FUNCTION public.fiscal_nfe_rascunho_confere_cliente() FROM PUBLIC, anon, authenticated, service_role;
CREATE OR REPLACE TRIGGER fiscal_nfe_rascunho_confere_cliente BEFORE INSERT OR UPDATE ON public.fiscal_nfe_rascunho
  FOR EACH ROW EXECUTE FUNCTION public.fiscal_nfe_rascunho_confere_cliente();

DO $verifica$
DECLARE v_txt text;
BEGIN
  SELECT string_agg(column_name || ' ' || data_type, ', ' ORDER BY column_name) INTO v_txt FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'sale_item_reprecificado';
  IF v_txt IS DISTINCT FROM 'avisos jsonb, chave text, codigo text, criado_em timestamp with time zone, criado_por uuid, desconto numeric, descricao text, familia_codigo text, familia_descricao text, familia_ordem integer, fator numeric, frete numeric, id uuid, item_ordem integer, n_item_ped integer, origem text, outras numeric, quantidade numeric, sale_id uuid, sale_item_id uuid, servico boolean, tenant_id uuid, tributos_por_dentro jsonb, tributos_por_fora jsonb, unidade text, valor_por_fora numeric, valor_total numeric, valor_total_com_por_fora numeric, valor_unitario numeric, valor_unitario_antes numeric' THEN
    RAISE EXCEPTION 'verificacao 1: a sale_item_reprecificado tem outra forma: %', v_txt;
  END IF;
  SELECT string_agg(column_name || ' ' || data_type || ' ' || is_nullable || ' ' || coalesce(column_default, '-'), '; ' ORDER BY column_name) INTO v_txt
    FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'fiscal_nfe_rascunho' AND column_name IN ('origem', 'customer_id', 'vendas');
  IF v_txt IS DISTINCT FROM 'customer_id uuid YES -; origem text NO ''VENDA''::text; vendas ARRAY NO ''{}''::uuid[]' THEN
    RAISE EXCEPTION 'verificacao 2: as colunas novas do rascunho sao outras: %', v_txt;
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.sale_item_reprecificado'::regclass) THEN RAISE EXCEPTION 'verificacao 3: a RLS da sale_item_reprecificado esta desligada.'; END IF;
  SELECT string_agg(policyname || ' ' || cmd || ' ' || coalesce(qual, '-') || ' ' || coalesce(with_check, '-'), '; ') INTO v_txt FROM pg_policies WHERE schemaname = 'public' AND tablename = 'sale_item_reprecificado';
  IF v_txt IS DISTINCT FROM 'sale_item_reprecificado_select_tenant SELECT ((tenant_id = get_auth_tenant_id()) OR is_super_admin()) -' THEN
    RAISE EXCEPTION 'verificacao 4: as politicas da sale_item_reprecificado sao outras: %', v_txt;
  END IF;
  SELECT string_agg(DISTINCT grantee, ', ') INTO v_txt FROM information_schema.role_table_grants
   WHERE table_schema = 'public' AND table_name IN ('sale_item_reprecificado', 'fiscal_nfe_rascunho') AND grantee IN ('anon', 'authenticated', 'PUBLIC');
  IF v_txt IS NOT NULL THEN RAISE EXCEPTION 'verificacao 5: as tabelas estao abertas a %.', v_txt; END IF;
  SELECT string_agg(DISTINCT a.privilege_type, ', ' ORDER BY a.privilege_type) INTO v_txt
    FROM pg_class c, aclexplode(c.relacl) a WHERE c.oid = 'public.sale_item_reprecificado'::regclass AND a.grantee = 'service_role'::regrole;
  IF v_txt IS DISTINCT FROM 'INSERT, SELECT' THEN RAISE EXCEPTION 'verificacao 6: o service_role tem % na sale_item_reprecificado (esperado INSERT, SELECT: fato historico, nada muda nem se apaga).', v_txt; END IF;
  SELECT string_agg(DISTINCT a.privilege_type, ', ' ORDER BY a.privilege_type) INTO v_txt
    FROM pg_class c, aclexplode(c.relacl) a WHERE c.oid = 'public.fiscal_nfe_rascunho'::regclass AND a.grantee = 'service_role'::regrole;
  IF v_txt IS DISTINCT FROM 'INSERT, SELECT, UPDATE' THEN RAISE EXCEPTION 'verificacao 7: o service_role tem % na fiscal_nfe_rascunho (esperado INSERT, SELECT, UPDATE).', v_txt; END IF;
  SELECT string_agg(conname, ', ' ORDER BY conname) INTO v_txt FROM pg_constraint WHERE conrelid = 'public.sale_item_reprecificado'::regclass AND contype IN ('c', 'u');
  IF v_txt IS DISTINCT FROM 'sale_item_reprecificado_avisos_lista, sale_item_reprecificado_chave_forma, sale_item_reprecificado_chave_por_venda, sale_item_reprecificado_familia_ordem_faixa, sale_item_reprecificado_item_da_precificacao, sale_item_reprecificado_n_item_ped_faixa, sale_item_reprecificado_origem_lista, sale_item_reprecificado_por_dentro_lista, sale_item_reprecificado_por_fora_lista, sale_item_reprecificado_quantidade_positiva, sale_item_reprecificado_total_ao_centavo' THEN
    RAISE EXCEPTION 'verificacao 8: as CHECKs e o UNIQUE da sale_item_reprecificado sao outros: %', v_txt;
  END IF;
  IF (SELECT count(*) FROM pg_constraint WHERE conrelid = 'public.fiscal_nfe_rascunho'::regclass AND conname IN ('fiscal_nfe_rascunho_origem_lista', 'fiscal_nfe_rascunho_origem_coerente')) <> 2 THEN
    RAISE EXCEPTION 'verificacao 9: as CHECKs da origem do rascunho nao estao la.';
  END IF;
  IF (SELECT count(*) FROM pg_indexes WHERE schemaname = 'public' AND indexname IN ('sale_item_reprecificado_por_venda', 'fiscal_nfe_rascunho_por_cliente', 'fiscal_nfe_rascunho_por_vendas')) <> 3 THEN
    RAISE EXCEPTION 'verificacao 10: os indices novos nao estao todos la.';
  END IF;
  IF (SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal AND tgenabled = 'O'
        AND ((tgrelid = 'public.sale_item_reprecificado'::regclass AND tgname = 'sale_item_reprecificado_confere' AND tgfoid = 'public.sale_item_reprecificado_confere()'::regprocedure)
          OR (tgrelid = 'public.fiscal_nfe_rascunho'::regclass AND tgname = 'fiscal_nfe_rascunho_confere_cliente' AND tgfoid = 'public.fiscal_nfe_rascunho_confere_cliente()'::regprocedure)
          OR (tgrelid = 'public.fiscal_nfe_rascunho'::regclass AND tgname = 'fiscal_nfe_rascunho_confere' AND tgfoid = 'public.fiscal_nfe_rascunho_confere()'::regprocedure))) <> 3 THEN
    RAISE EXCEPTION 'verificacao 11: os gatilhos nao estao todos ligados (o novo dos itens, o novo do cliente e o da 20261231000300).';
  END IF;
  IF has_function_privilege('anon', 'public.sale_item_reprecificado_confere()', 'EXECUTE') OR has_function_privilege('authenticated', 'public.sale_item_reprecificado_confere()', 'EXECUTE')
     OR has_function_privilege('service_role', 'public.sale_item_reprecificado_confere()', 'EXECUTE')
     OR has_function_privilege('anon', 'public.fiscal_nfe_rascunho_confere_cliente()', 'EXECUTE') OR has_function_privilege('authenticated', 'public.fiscal_nfe_rascunho_confere_cliente()', 'EXECUTE')
     OR has_function_privilege('service_role', 'public.fiscal_nfe_rascunho_confere_cliente()', 'EXECUTE') THEN
    RAISE EXCEPTION 'verificacao 12: uma funcao de gatilho esta aberta por RPC.';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc WHERE oid IN ('public.sale_item_reprecificado_confere()'::regprocedure, 'public.fiscal_nfe_rascunho_confere_cliente()'::regprocedure) AND prosecdef) THEN
    RAISE EXCEPTION 'verificacao 13: uma funcao de gatilho e SECURITY DEFINER.';
  END IF;
  SELECT string_agg(c.confrelid::regclass::text || ' ' || c.confdeltype::text, ', ' ORDER BY c.confrelid::regclass::text) INTO v_txt FROM pg_constraint c
   WHERE c.conrelid = 'public.sale_item_reprecificado'::regclass AND c.contype = 'f';
  IF v_txt IS DISTINCT FROM 'sale_items c, sales c, tenants c, users n' THEN
    RAISE EXCEPTION 'verificacao 14: as chaves estrangeiras da sale_item_reprecificado sao outras (%).', v_txt;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc WHERE oid IN ('public.sale_item_reprecificado_confere()'::regprocedure, 'public.fiscal_nfe_rascunho_confere_cliente()'::regprocedure)
              AND prosrc ~* '(estoque|cash_entries|insert\s+into|update\s+\w+\s+set|delete\s+from)') THEN
    RAISE EXCEPTION 'verificacao 15: uma funcao de gatilho escreve ou menciona estoque/caixa (a nota nao altera a venda, o caixa nem o estoque).';
  END IF;
  IF (SELECT count(*) FROM public.sale_item_reprecificado) > 0 THEN
    RAISE NOTICE 'itens reprecificados: a tabela ja tinha linhas (reaplicacao); nada foi gravado por esta migracao.';
  END IF;
  RAISE NOTICE 'itens reprecificados e nota por cliente: tabela, colunas, RLS, privilegios, CHECKs, indices e gatilhos conferidos; % item(ns) reprecificado(s), % rascunho(s).',
    (SELECT count(*) FROM public.sale_item_reprecificado), (SELECT count(*) FROM public.fiscal_nfe_rascunho);
END
$verifica$;

NOTIFY pgrst, 'reload schema';

COMMIT;
