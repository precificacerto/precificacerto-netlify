-- 20261224000002_parcelamento_e_pedidos_de_compra.sql
--
-- O PARCELAMENTO DO ORCAMENTO E OS PEDIDOS DE COMPRA (dono do produto, 24/12/2026).
--
--   Parcelamento: "fazer a definicao primeiro do formato de pagamento, se e dinheiro, se e cartao, se e boleto, e depois a gente tem uma secao
--   dentro do metodo de pagamento que e parcelamento. Vai ser com entrada ou sem entrada, e depois em quantidade de vezes."
--   Pedidos: "Esses pedidos, eles vao existir a partir do PCP. Entao, efetivou a venda [...] foi para o PCP ja definiu ali as datas de
--   necessidade de compra [...] e essas datas de necessidade para a entrega devem estar vinculadas aos pedidos, aos componentes, aos perfis
--   daquele cliente". E: "Dentro de pedidos, que vai ser o local onde vamos guardar a informacao das compras: em que momento tem que estar o
--   limite de compra, limite de receber o material e limite de efetivar a compra."
--
--   Cotacao (o mesmo dia): "eu preciso de 5 dias para fazer um orcamento de vidro" — o inicio da cotacao = limite de compra - dias de cotacao.
--   Instalacao (25/12/2026): "uma coluna da INSTALACAO: a quantidade de dias que levara para finalizar aquela obra".
--
-- ==> NAO GRAVA DADO DE CONTA. So estrutura: tres colunas nulas e uma tabela vazia. Nenhum UPDATE, nenhum INSERT, nada apagado.
--
-- O QUE FAZ:
--   1. budgets.parcelamento_com_entrada boolean, NULA. Nula = nao se aplica (formato sem tabela de parcelas) ou orcamento de antes; nunca um
--      "falso" inventado (ausente-vs-falso.md). As parcelas continuam em budget_installment_rows (a tabela que a efetivacao da venda ja le) e a
--      quantidade em budgets.installments: a coluna nova guarda so o que nao tinha onde morar — se a primeira parcela e a ENTRADA.
--   3. pcp_prazo_categoria.dias_cotacao integer, NULA (nula = nao configurado, nunca 0: 0 e "a cotacao comeca no dia do limite de compra").
--      Quantos dias ANTES DO LIMITE DE COMPRA a cotacao comeca (nao e "dias antes da entrega"). Faixa 0..365; so com a compra configurada
--      (sem limite de compra nao ha de onde contar). As tres colunas de antes e as CHECKs delas nao mudam. A tabela e da 20261224000001
--      (aplicada); a coluna e as duas CHECKs entram aqui, condicionais (a reaplicacao nao duplica).
--   4. budgets.dias_instalacao integer, NULA (nula = nao informado, nunca um default: ausente-vs-falso.md). Quantos dias a instalacao da obra
--      leva a partir da entrega; preenchida no orcamento, ao lado da previsao de entrega, e opcional. Faixa 1..365 (CHECK
--      budgets_dias_instalacao_faixa, condicional: a reaplicacao nao duplica). Nenhum processo apaga e regrava budgets (o orcamento e editado
--      por UPDATE), entao a coluna nao se perde numa regravacao (tabela-que-a-importacao-apaga.md).
--   2. pcp_pedido_de_compra: as CELULAS do pedido de compra. O pedido e a venda efetivada inteira ("um pedido por cada venda fechada [...]
--      deve ser considerado inteiro", dono do produto, 24/12/2026); cada linha desta tabela e uma categoria do catalogo daquele pedido
--      (sales.id x categoria), com o ciclo
--      ABERTO -> COMPRADO -> RECEBIDO e os FATOS: a data em que a compra foi efetivada e a do recebimento. AS DATAS LIMITE NAO SAO GRAVADAS:
--      sao a referencia viva do PCP (entrega do orcamento - dias da categoria em pcp_prazo_categoria), relidas na hora (fato-vs-referencia.md);
--      gravar copia deixaria o pedido com um limite velho quando a previsao de entrega ou o prazo mudasse (copia-divergente.md).
--      O pedido em aberto nao precisa de linha: obra x categoria sem linha e ABERTO; a linha nasce na primeira acao (comprado), pela rota.
--      CHECK (uma so, que tambem limita o status aos tres): aberto sem datas; comprado com a data da compra e sem a do recebimento; recebido com as duas e o
--      recebimento nao antes da compra. Uma linha por (empresa, venda, categoria). A venda tem FK (ON DELETE CASCADE: o pedido de uma venda
--      apagada de vez nao tem obra a que pertencer; a venda CANCELADA continua existindo e o pedido fica). A categoria NAO tem FK para o
--      catalogo, pelo mesmo motivo da 20261224000001 (o arrasto da remocao de categoria, 20261102000002, so apaga o que conhece).
--      A empresa do pedido e a da venda: a rota confere (a venda e lida no tenant do chamador antes de gravar); o banco nao tem uma UNIQUE
--      (id, tenant_id) em sales para uma FK composta, e esta migracao nao mexe em sales.
--      RLS ligada; leitura direta so pelo tenant (get_auth_tenant_id()) ou pelo super admin; NENHUMA politica de escrita e nenhum grant a
--      anon/authenticated (a permissao por modulo, orders, nao existe no RLS: quem grava e a rota, pelo service_role, depois de conferir o
--      modulo). O service_role le, insere e atualiza, e nao apaga (reabrir e voltar a ABERTO, nao apagar a linha).
--      O ADICIONAL (dono do produto, 26/12/2026: "e interessante para que eu consiga escrever alguma coisa importante que eu sei que aquele pedido
--      tem. E ai a gente consegue mensurar com a data"): a categoria ADICIONAL e um item LIVRE do pedido, escrito a mao, com a data limite de
--      compra (e a de recebimento, opcional) informadas a mao — nao ha prazo de catalogo de onde conta-las. Por isso tres colunas NULAS, usadas
--      SO no ADICIONAL: descricao text (1 a 500 caracteres, sem so espacos), limite_compra date e limite_recebimento date (nao antes da compra;
--      nula = a de compra). A CHECK pcp_pedido_de_compra_adicional exige as duas primeiras no ADICIONAL e as tres nulas fora dele. Um item por
--      pedido (a UNIQUE de empresa, venda e categoria ja garante). Aqui as datas limite SAO gravadas: sao o dado que o usuario informou, nao uma
--      referencia que se possa reler (fato-vs-referencia.md).
--   5. pcp_obra: o FIM DA PRODUCAO MANUAL de cada obra (dono do produto, 26/12/2026: "essa data pode ser alterada manualmente"). Uma linha por
--      (empresa, venda), com fim_producao_manual date NULA: nula = a calculada (entrega - dias de instalacao - 1), sem default
--      (ausente-vs-falso.md). A linha nasce na primeira gravacao, pela rota; "voltar a calculada" grava nulo (nao apaga). A data manual
--      substitui a calculada e toda a engenharia reversa das compras daquela obra conta dela (o mesmo motor, cronogramaDaObra). Nao fica em
--      pcp_pedido_de_compra (e por categoria) nem em budgets (o orcamento e gravado pelo navegador; esta so o service_role grava). A regra
--      "nao depois do termino da instalacao" e da rota: a entrega mora no orcamento e muda depois, e uma CHECK aqui nao a enxerga.
--      Mesma forma de acesso da pcp_pedido_de_compra: RLS ligada, so SELECT do tenant ou do super admin, nada a anon/authenticated, o
--      service_role le, insere e atualiza. FK da venda ON DELETE CASCADE.
--      A PRODUCAO FINALIZADA (dono do produto, 27/12/2026: "um botao de finalizar producao [...] quando finaliza aqui no quadro [...] ele vai la para
--      os finalizados"): producao_finalizada_em timestamptz e producao_finalizada_por uuid, NULAS, sem default. Nula = a producao nao foi
--      finalizada (o pedido esta no quadro); preenchida = o instante e quem finalizou (o pedido esta em Finalizados). "Reabrir" grava nulo nas
--      duas (nao apaga a linha). O "por" vira nulo se o usuario for apagado (ON DELETE SET NULL): por isso nao ha CHECK de par entre as duas.
--      O PROXIMO PASSO (registrado, NAO feito aqui): os finalizados vao baixar do estoque automaticamente.
--
-- GUARDA (aborta, nada e alterado): falta tabela ou funcao de que esta depende (budgets, sales, tenants, users, budget_installment_rows,
-- pcp_prazo_categoria — a 20261224000001 —, get_auth_tenant_id(), is_super_admin()); a coluna ja existe com outro tipo; a tabela ja existe com
-- outra forma; a pcp_obra ja existe com outra forma; pcp_prazo_categoria.dias_cotacao ou budgets.dias_instalacao ja existem com outro tipo. Nomeia o banco e o usuario.
-- VERIFICACAO (aborta): a coluna boolean, nula, sem default; a coluna da cotacao integer, nula, sem default, com as duas CHECKs; a coluna
-- da instalacao integer, nula, sem default, com a CHECK 1..365; a tabela com as colunas, as CHECKs, a UNIQUE e a FK da venda; RLS ligada; a unica
-- politica, de SELECT, com a condicao de tenant; nenhum privilegio a anon, authenticated ou PUBLIC; o service_role le, insere e atualiza, e so.
-- E o mesmo para a pcp_obra (verificacoes 13 a 16): as colunas (com a finalizacao e a FK de quem finalizou), a UNIQUE e a FK, a RLS e a
-- politica, e os privilegios.

BEGIN;

DO $guarda$
DECLARE v_falta text; v_forma text;
BEGIN
  SELECT string_agg(t, ', ') INTO v_falta
    FROM unnest(ARRAY['public.budgets', 'public.sales', 'public.tenants', 'public.users', 'public.budget_installment_rows', 'public.pcp_prazo_categoria']) t
   WHERE to_regclass(t) IS NULL;
  IF v_falta IS NULL THEN
    SELECT string_agg(f, ', ') INTO v_falta FROM unnest(ARRAY['public.get_auth_tenant_id()', 'public.is_super_admin()']) f WHERE to_regprocedure(f) IS NULL;
  END IF;
  IF v_falta IS NOT NULL THEN
    RAISE EXCEPTION 'guarda: falta(m) % no banco % (usuario %). Nada foi alterado.', v_falta, current_database(), current_user;
  END IF;
  SELECT data_type INTO v_forma FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'budgets' AND column_name = 'parcelamento_com_entrada';
  IF v_forma IS NOT NULL AND v_forma <> 'boolean' THEN
    RAISE EXCEPTION 'guarda: budgets.parcelamento_com_entrada ja existe como %, e nao boolean. Nada foi alterado.', v_forma;
  END IF;
  SELECT data_type INTO v_forma FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'pcp_prazo_categoria' AND column_name = 'dias_cotacao';
  IF v_forma IS NOT NULL AND v_forma <> 'integer' THEN
    RAISE EXCEPTION 'guarda: pcp_prazo_categoria.dias_cotacao ja existe como %, e nao integer. Nada foi alterado.', v_forma;
  END IF;
  SELECT data_type INTO v_forma FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'budgets' AND column_name = 'dias_instalacao';
  IF v_forma IS NOT NULL AND v_forma <> 'integer' THEN
    RAISE EXCEPTION 'guarda: budgets.dias_instalacao ja existe como %, e nao integer. Nada foi alterado.', v_forma;
  END IF;
  IF to_regclass('public.pcp_pedido_de_compra') IS NOT NULL
     AND (SELECT string_agg(column_name || ' ' || data_type, ', ' ORDER BY column_name) FROM information_schema.columns
           WHERE table_schema = 'public' AND table_name = 'pcp_pedido_de_compra')
         IS DISTINCT FROM 'atualizado_por uuid, categoria_chave text, comprado_em date, created_at timestamp with time zone, descricao text, id uuid, limite_compra date, limite_recebimento date, recebido_em date, sale_id uuid, status text, tenant_id uuid, updated_at timestamp with time zone' THEN
    RAISE EXCEPTION 'guarda: a pcp_pedido_de_compra ja existe com outra forma. Nada foi alterado.';
  END IF;
  IF to_regclass('public.pcp_obra') IS NOT NULL
     AND (SELECT string_agg(column_name || ' ' || data_type, ', ' ORDER BY column_name) FROM information_schema.columns
           WHERE table_schema = 'public' AND table_name = 'pcp_obra')
         IS DISTINCT FROM 'atualizado_por uuid, created_at timestamp with time zone, fim_producao_manual date, id uuid, producao_finalizada_em timestamp with time zone, producao_finalizada_por uuid, sale_id uuid, tenant_id uuid, updated_at timestamp with time zone' THEN
    RAISE EXCEPTION 'guarda: a pcp_obra ja existe com outra forma. Nada foi alterado.';
  END IF;
END
$guarda$;

-- 1. A entrada do parcelamento do orcamento
ALTER TABLE public.budgets ADD COLUMN IF NOT EXISTS parcelamento_com_entrada boolean;
COMMENT ON COLUMN public.budgets.parcelamento_com_entrada IS
  'Parcelamento (dono do produto, 24/12/2026): a 1ª parcela de budget_installment_rows é a ENTRADA (no ato). Nula = não se aplica (formato sem tabela) ou orçamento de antes.';

-- 3. Os dias de cotacao por categoria
ALTER TABLE public.pcp_prazo_categoria ADD COLUMN IF NOT EXISTS dias_cotacao integer;
DO $cotacao$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.pcp_prazo_categoria'::regclass AND conname = 'pcp_prazo_categoria_cotacao_faixa') THEN
    ALTER TABLE public.pcp_prazo_categoria ADD CONSTRAINT pcp_prazo_categoria_cotacao_faixa CHECK (dias_cotacao IS NULL OR dias_cotacao BETWEEN 0 AND 365);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.pcp_prazo_categoria'::regclass AND conname = 'pcp_prazo_categoria_cotacao_com_compra') THEN
    ALTER TABLE public.pcp_prazo_categoria ADD CONSTRAINT pcp_prazo_categoria_cotacao_com_compra CHECK (dias_cotacao IS NULL OR dias_compra_antes IS NOT NULL);
  END IF;
END
$cotacao$;
COMMENT ON COLUMN public.pcp_prazo_categoria.dias_cotacao IS
  'PCP (dono do produto, 24/12/2026): dias ANTES DO LIMITE DE COMPRA em que a cotação começa. Nulo = não configurado; só com a compra configurada.';

-- 4. Os dias de instalacao da obra
ALTER TABLE public.budgets ADD COLUMN IF NOT EXISTS dias_instalacao integer;
DO $instalacao$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.budgets'::regclass AND conname = 'budgets_dias_instalacao_faixa') THEN
    ALTER TABLE public.budgets ADD CONSTRAINT budgets_dias_instalacao_faixa CHECK (dias_instalacao IS NULL OR dias_instalacao BETWEEN 1 AND 365);
  END IF;
END
$instalacao$;
COMMENT ON COLUMN public.budgets.dias_instalacao IS
  'PCP (dono do produto, 25/12/2026): quantos dias a instalação da obra leva, a partir da entrega. Nulo = não informado.';

-- 2. Os pedidos de compra: obra (venda efetivada) x categoria do catalogo
CREATE TABLE IF NOT EXISTS public.pcp_pedido_de_compra (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  sale_id uuid NOT NULL CONSTRAINT pcp_pedido_de_compra_venda REFERENCES public.sales(id) ON DELETE CASCADE,
  categoria_chave text NOT NULL CONSTRAINT pcp_pedido_de_compra_chave_forma CHECK (categoria_chave ~ '^[A-Z][A-Z0-9_]{0,39}$'),
  status text NOT NULL DEFAULT 'ABERTO',
  comprado_em date,
  recebido_em date,
  descricao text,
  limite_compra date,
  limite_recebimento date,
  atualizado_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pcp_pedido_de_compra_adicional CHECK (
        (categoria_chave = 'ADICIONAL' AND descricao IS NOT NULL AND char_length(btrim(descricao)) BETWEEN 1 AND 500 AND limite_compra IS NOT NULL
         AND (limite_recebimento IS NULL OR limite_recebimento >= limite_compra))
     OR (categoria_chave <> 'ADICIONAL' AND descricao IS NULL AND limite_compra IS NULL AND limite_recebimento IS NULL)),
  CONSTRAINT pcp_pedido_de_compra_datas_do_status CHECK (
        (status = 'ABERTO' AND comprado_em IS NULL AND recebido_em IS NULL)
     OR (status = 'COMPRADO' AND comprado_em IS NOT NULL AND recebido_em IS NULL)
     OR (status = 'RECEBIDO' AND comprado_em IS NOT NULL AND recebido_em IS NOT NULL AND recebido_em >= comprado_em)),
  CONSTRAINT pcp_pedido_de_compra_um_por_obra_e_categoria UNIQUE (tenant_id, sale_id, categoria_chave)
);
COMMENT ON TABLE public.pcp_pedido_de_compra IS
  'Pedidos de compra (dono do produto, 24/12/2026): obra (venda efetivada) × categoria; ABERTO → COMPRADO → RECEBIDO com as datas efetivas. As datas limite são do PCP, relidas na hora (não gravadas) — fora o ADICIONAL, o item livre, que grava a descrição e as datas informadas.';
COMMENT ON COLUMN public.pcp_pedido_de_compra.descricao IS
  'Só no ADICIONAL (dono do produto, 26/12/2026): o item livre do pedido, escrito à mão (1 a 500 caracteres). Nula nas outras categorias.';
COMMENT ON COLUMN public.pcp_pedido_de_compra.limite_compra IS
  'Só no ADICIONAL: a data limite de compra informada à mão. Nula nas outras categorias (o limite delas é do PCP, relido).';
COMMENT ON COLUMN public.pcp_pedido_de_compra.limite_recebimento IS
  'Só no ADICIONAL: a data limite de recebimento, opcional (nula = a de compra); não antes da compra. Nula nas outras categorias.';

ALTER TABLE public.pcp_pedido_de_compra ENABLE ROW LEVEL SECURITY;
DO $politicas$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'pcp_pedido_de_compra' AND policyname = 'pcp_pedido_de_compra_select_tenant') THEN
    CREATE POLICY pcp_pedido_de_compra_select_tenant ON public.pcp_pedido_de_compra FOR SELECT
      USING (tenant_id = public.get_auth_tenant_id() OR public.is_super_admin());
  END IF;
END
$politicas$;

REVOKE ALL ON public.pcp_pedido_de_compra FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.pcp_pedido_de_compra FROM service_role;
GRANT SELECT, INSERT, UPDATE ON public.pcp_pedido_de_compra TO service_role;

-- 5. O fim da producao manual, por obra
CREATE TABLE IF NOT EXISTS public.pcp_obra (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  sale_id uuid NOT NULL CONSTRAINT pcp_obra_venda REFERENCES public.sales(id) ON DELETE CASCADE,
  fim_producao_manual date,
  producao_finalizada_em timestamptz,
  producao_finalizada_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  atualizado_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pcp_obra_uma_por_venda UNIQUE (tenant_id, sale_id)
);
COMMENT ON TABLE public.pcp_obra IS
  'PCP (dono do produto, 26/12/2026): o que é da obra (venda efetivada) inteira. fim_producao_manual nulo = o fim da produção calculado (entrega − dias de instalação − 1).';
COMMENT ON COLUMN public.pcp_obra.producao_finalizada_em IS
  'O instante em que a produção da obra foi finalizada (Pedidos, 27/12/2026): preenchido = a obra está em Finalizados; nulo = no quadro. Reabrir grava nulo.';
COMMENT ON COLUMN public.pcp_obra.producao_finalizada_por IS
  'Quem finalizou a produção. Nulo com producao_finalizada_em nulo, ou se o usuário foi apagado depois.';
COMMENT ON COLUMN public.pcp_obra.fim_producao_manual IS
  'O fim da produção informado à mão; substitui o calculado, e as compras da obra contam dele. Nulo = o calculado. Não depois da entrega (a rota confere).';

ALTER TABLE public.pcp_obra ENABLE ROW LEVEL SECURITY;
DO $politicas_obra$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'pcp_obra' AND policyname = 'pcp_obra_select_tenant') THEN
    CREATE POLICY pcp_obra_select_tenant ON public.pcp_obra FOR SELECT
      USING (tenant_id = public.get_auth_tenant_id() OR public.is_super_admin());
  END IF;
END
$politicas_obra$;

REVOKE ALL ON public.pcp_obra FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.pcp_obra FROM service_role;
GRANT SELECT, INSERT, UPDATE ON public.pcp_obra TO service_role;

DO $verifica$
DECLARE v_n int; v_txt text;
BEGIN
  SELECT count(*) INTO v_n FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'budgets' AND column_name = 'parcelamento_com_entrada'
     AND data_type = 'boolean' AND is_nullable = 'YES' AND column_default IS NULL;
  IF v_n <> 1 THEN RAISE EXCEPTION 'verificacao 1: budgets.parcelamento_com_entrada nao e boolean, nula e sem default.'; END IF;
  SELECT string_agg(column_name || ' ' || data_type || ' ' || is_nullable, ', ' ORDER BY column_name) INTO v_txt FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'pcp_pedido_de_compra';
  IF v_txt IS DISTINCT FROM 'atualizado_por uuid YES, categoria_chave text NO, comprado_em date YES, created_at timestamp with time zone NO, descricao text YES, id uuid NO, limite_compra date YES, limite_recebimento date YES, recebido_em date YES, sale_id uuid NO, status text NO, tenant_id uuid NO, updated_at timestamp with time zone NO' THEN
    RAISE EXCEPTION 'verificacao 2: a pcp_pedido_de_compra tem outra forma: %', v_txt;
  END IF;
  SELECT string_agg(conname, ', ' ORDER BY conname) INTO v_txt FROM pg_constraint
   WHERE conrelid = 'public.pcp_pedido_de_compra'::regclass AND contype IN ('c', 'u');
  IF v_txt IS DISTINCT FROM 'pcp_pedido_de_compra_adicional, pcp_pedido_de_compra_chave_forma, pcp_pedido_de_compra_datas_do_status, pcp_pedido_de_compra_um_por_obra_e_categoria' THEN
    RAISE EXCEPTION 'verificacao 3: as CHECKs e a UNIQUE da pcp_pedido_de_compra sao outras: %', v_txt;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pcp_pedido_de_compra_venda' AND contype = 'f' AND confdeltype = 'c'
                  AND conrelid = 'public.pcp_pedido_de_compra'::regclass AND confrelid = 'public.sales'::regclass) THEN
    RAISE EXCEPTION 'verificacao 4: a pcp_pedido_de_compra nao aponta a venda (sales) com ON DELETE CASCADE.';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.pcp_pedido_de_compra'::regclass) THEN
    RAISE EXCEPTION 'verificacao 5: a RLS da pcp_pedido_de_compra esta desligada.';
  END IF;
  SELECT string_agg(policyname || ' ' || cmd || ' ' || coalesce(qual, '-') || ' ' || coalesce(with_check, '-'), '; ') INTO v_txt
    FROM pg_policies WHERE schemaname = 'public' AND tablename = 'pcp_pedido_de_compra';
  IF v_txt IS DISTINCT FROM 'pcp_pedido_de_compra_select_tenant SELECT ((tenant_id = get_auth_tenant_id()) OR is_super_admin()) -' THEN
    RAISE EXCEPTION 'verificacao 6: as politicas da pcp_pedido_de_compra sao outras: %', v_txt;
  END IF;
  SELECT string_agg(DISTINCT grantee, ', ') INTO v_txt FROM information_schema.role_table_grants
   WHERE table_schema = 'public' AND table_name = 'pcp_pedido_de_compra' AND grantee IN ('anon', 'authenticated', 'PUBLIC');
  IF v_txt IS NOT NULL THEN RAISE EXCEPTION 'verificacao 7: a pcp_pedido_de_compra esta aberta a %.', v_txt; END IF;
  IF NOT (has_table_privilege('service_role', 'public.pcp_pedido_de_compra', 'SELECT')
          AND has_table_privilege('service_role', 'public.pcp_pedido_de_compra', 'INSERT')
          AND has_table_privilege('service_role', 'public.pcp_pedido_de_compra', 'UPDATE')
          AND NOT EXISTS (SELECT 1 FROM pg_class c, aclexplode(c.relacl) a
                           WHERE c.oid = 'public.pcp_pedido_de_compra'::regclass AND a.grantee = 'service_role'::regrole
                             AND a.privilege_type NOT IN ('SELECT', 'INSERT', 'UPDATE'))) THEN
    RAISE EXCEPTION 'verificacao 8: o service_role nao le, insere e atualiza (e so isso) a pcp_pedido_de_compra.';
  END IF;
  SELECT count(*) INTO v_n FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'pcp_prazo_categoria' AND column_name = 'dias_cotacao'
     AND data_type = 'integer' AND is_nullable = 'YES' AND column_default IS NULL;
  IF v_n <> 1 THEN RAISE EXCEPTION 'verificacao 9: pcp_prazo_categoria.dias_cotacao nao e integer, nula e sem default.'; END IF;
  SELECT string_agg(conname, ', ' ORDER BY conname) INTO v_txt FROM pg_constraint
   WHERE conrelid = 'public.pcp_prazo_categoria'::regclass AND contype IN ('c', 'u');
  IF v_txt IS DISTINCT FROM 'pcp_prazo_categoria_chave_forma, pcp_prazo_categoria_compra_faixa, pcp_prazo_categoria_cotacao_com_compra, pcp_prazo_categoria_cotacao_faixa, pcp_prazo_categoria_ordem, pcp_prazo_categoria_preparo_faixa, pcp_prazo_categoria_recebimento_faixa, pcp_prazo_categoria_uma_por_categoria' THEN
    RAISE EXCEPTION 'verificacao 10: as CHECKs da pcp_prazo_categoria sao outras: %', v_txt;
  END IF;
  SELECT count(*) INTO v_n FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'budgets' AND column_name = 'dias_instalacao'
     AND data_type = 'integer' AND is_nullable = 'YES' AND column_default IS NULL;
  IF v_n <> 1 THEN RAISE EXCEPTION 'verificacao 11: budgets.dias_instalacao nao e integer, nula e sem default.'; END IF;
  SELECT pg_get_constraintdef(oid) INTO v_txt FROM pg_constraint
   WHERE conrelid = 'public.budgets'::regclass AND conname = 'budgets_dias_instalacao_faixa' AND contype = 'c';
  IF v_txt IS DISTINCT FROM 'CHECK (((dias_instalacao IS NULL) OR ((dias_instalacao >= 1) AND (dias_instalacao <= 365))))' THEN
    RAISE EXCEPTION 'verificacao 12: a CHECK budgets_dias_instalacao_faixa e outra: %', v_txt;
  END IF;
  SELECT string_agg(column_name || ' ' || data_type || ' ' || is_nullable || ' ' || coalesce(column_default, '-'), ', ' ORDER BY column_name) INTO v_txt
    FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'pcp_obra' AND column_name <> 'id' AND column_name NOT LIKE '%_at';
  IF v_txt IS DISTINCT FROM 'atualizado_por uuid YES -, fim_producao_manual date YES -, producao_finalizada_em timestamp with time zone YES -, producao_finalizada_por uuid YES -, sale_id uuid NO -, tenant_id uuid NO -' THEN
    RAISE EXCEPTION 'verificacao 13: a pcp_obra tem outra forma (o fim manual e date, a finalizacao timestamptz e uuid, nulos, sem default): %', v_txt;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE contype = 'f' AND conrelid = 'public.pcp_obra'::regclass AND confrelid = 'public.users'::regclass
                  AND confdeltype = 'n' AND conkey = ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid = 'public.pcp_obra'::regclass AND attname = 'producao_finalizada_por')]) THEN
    RAISE EXCEPTION 'verificacao 13: quem finalizou (producao_finalizada_por) nao aponta public.users com ON DELETE SET NULL.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pcp_obra_uma_por_venda' AND contype = 'u' AND conrelid = 'public.pcp_obra'::regclass)
     OR NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pcp_obra_venda' AND contype = 'f' AND confdeltype = 'c'
                     AND conrelid = 'public.pcp_obra'::regclass AND confrelid = 'public.sales'::regclass) THEN
    RAISE EXCEPTION 'verificacao 14: a pcp_obra nao tem a UNIQUE (empresa, venda) ou a FK da venda com ON DELETE CASCADE.';
  END IF;
  SELECT string_agg(policyname || ' ' || cmd || ' ' || coalesce(qual, '-') || ' ' || coalesce(with_check, '-'), '; ') INTO v_txt
    FROM pg_policies WHERE schemaname = 'public' AND tablename = 'pcp_obra';
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.pcp_obra'::regclass)
     OR v_txt IS DISTINCT FROM 'pcp_obra_select_tenant SELECT ((tenant_id = get_auth_tenant_id()) OR is_super_admin()) -' THEN
    RAISE EXCEPTION 'verificacao 15: a RLS ou as politicas da pcp_obra sao outras: %', v_txt;
  END IF;
  SELECT string_agg(DISTINCT grantee, ', ') INTO v_txt FROM information_schema.role_table_grants
   WHERE table_schema = 'public' AND table_name = 'pcp_obra' AND grantee IN ('anon', 'authenticated', 'PUBLIC');
  IF v_txt IS NOT NULL THEN RAISE EXCEPTION 'verificacao 16: a pcp_obra esta aberta a %.', v_txt; END IF;
  IF NOT (has_table_privilege('service_role', 'public.pcp_obra', 'SELECT')
          AND has_table_privilege('service_role', 'public.pcp_obra', 'INSERT')
          AND has_table_privilege('service_role', 'public.pcp_obra', 'UPDATE')
          AND NOT EXISTS (SELECT 1 FROM pg_class c, aclexplode(c.relacl) a
                           WHERE c.oid = 'public.pcp_obra'::regclass AND a.grantee = 'service_role'::regrole
                             AND a.privilege_type NOT IN ('SELECT', 'INSERT', 'UPDATE'))) THEN
    RAISE EXCEPTION 'verificacao 16: o service_role nao le, insere e atualiza (e so isso) a pcp_obra.';
  END IF;
  RAISE NOTICE 'parcelamento e pedidos de compra: a coluna e a tabela conferidas; % pedido(s) gravado(s); % fim(ns) manual(is); % producao(oes) finalizada(s).',
    (SELECT count(*) FROM public.pcp_pedido_de_compra), (SELECT count(*) FROM public.pcp_obra WHERE fim_producao_manual IS NOT NULL),
    (SELECT count(*) FROM public.pcp_obra WHERE producao_finalizada_em IS NOT NULL);
END
$verifica$;

NOTIFY pgrst, 'reload schema';

COMMIT;
