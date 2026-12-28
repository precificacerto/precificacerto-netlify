-- 20261228000002_contas_a_pagar_da_nota.sql
--
-- O ACEITE DA NOTA DE COMPRA COM A CONDICAO DE PAGAMENTO: a nota que entra no estoque (XML ou manual) gera, NA MESMA TRANSACAO, as contas a
-- pagar no Fluxo de Caixa (dono do produto, 28/12/2026):
--
--   "As condicoes de pagamento estao atreladas a cada XML. O arquivo precisa de uma confirmacao, um ACEITE de entrada, e pode gerar um pop-up
--   para inserir a condicao de pagamento acordada, com os vencimentos. [...] A pessoa compra os materiais, vem o XML, ele e lancado e ja
--   nutre o fluxo de caixa e o estoque." E: "As parcelas que vierem com a nota carregam as credenciais de identificacao da nota e do
--   fornecedor, bem como o valor."
--
-- ==> NAO GRAVA DADO DE CONTA. So estrutura: duas tabelas vazias e uma funcao. Nenhum UPDATE, nenhum INSERT de dado, nada apagado, e nada
--     muda nas tabelas e funcoes que ja existem (a estoque_registrar_nota continua como esta; a funcao nova a chama).
-- ==> PRESSUPOE A 20261228000001 (o estoque por lotes, APLICADA em producao: versao 20261228000001 em schema_migrations, conferida em
--     28/12/2026) e a cash_entries como esta em producao (as colunas conferidas na guarda).
--
-- O DESENHO:
--   * AS CONTAS A PAGAR SAO cash_entries (a tabela do Fluxo de Caixa; nenhuma segunda tabela de contas a pagar, copia-divergente.md):
--     type EXPENSE, uma linha por parcela, em aberto (paid_date nulo: a baixa continua sendo do Financeiro), com o vencimento, o valor, a forma
--     (payment_method), o grupo e a categoria da despesa, a serie (installment_group_id, installment_number, installment_total) e a ORIGEM pela
--     convencao que a venda ja usa (origin_type + origin_id): origin_type = 'ESTOQUE_NOTA', origin_id = estoque_nota.id.
--   * A IDENTIFICACAO DA PARCELA e o VINCULO, nao uma copia: estoque_nota_parcela liga cada lancamento a nota (parcela i de n e o numero da
--     duplicata). A chave, o numero, a serie, a emissao, o total, o CNPJ, a razao social e a UF sao LIDOS de estoque_nota e estoque_fornecedor
--     pelo vinculo. O valor e o vencimento sao os do lancamento (o Financeiro pode mexer neles; a ligacao nao os duplica). A descricao em texto
--     ("NF 124-1 · Dup 001 (1/3) · Fornecedor · CNPJ ...") e so o que a tela e a exportacao antigas ja mostram.
--     O lancamento excluido no Financeiro deixa a ligacao com cash_entry_id nulo (ON DELETE SET NULL): a nota continua dizendo que a parcela
--     existiu e foi excluida la.
--   * A DECISAO DO ACEITE fica na nota (estoque_nota_financeiro, uma por nota): CONTAS_A_PAGAR (o valor a pagar, a forma, a categoria e a
--     quantidade de parcelas) ou SEM_FINANCEIRO, so com o motivo escrito ("lancar sem financeiro"). Nota aceita sem uma das duas nao existe:
--     a funcao recusa antes de gravar o estoque.
--   * ATOMICIDADE: estoque_registrar_nota_com_financeiro chama estoque_registrar_nota e grava as contas na MESMA transacao. Qualquer recusa
--     (a soma que nao fecha, a forma fora da lista, o valor que nao e o total da nota) desfaz tudo: nao fica lote sem conta a pagar nem conta
--     sem lote. A idempotencia continua a da nota (chave; fornecedor + serie + numero): a segunda vez e recusada antes de qualquer conta.
--   * O VALOR A PAGAR e o total da nota (estoque_nota.valor_total, o vNF do XML ou o total informado na manual); a soma das parcelas o fecha
--     ao centavo. Medido: a nota de compra digitada no Fluxo de Caixa ja grava o "TOTAL DA NOTA" como o que o caixa registra.
--   * NAO CRIA purchase_invoices: a nota de compra do Fluxo de Caixa leva o CREDITO para o quadro de apuracao; ligar o XML a ela muda a
--     apuracao e fica para decisao do dono do produto (citado no PR).
--
-- AS TABELAS (tenant_id, RLS ligada, so SELECT do tenant ou do super admin; nada a anon/authenticated; o service_role so SELECT e INSERT,
-- pela funcao, chamada pelas rotas depois de conferir sessao, tenant e os modulos stock e cash_flow):
--   estoque_nota_financeiro   a decisao do aceite: CONTAS_A_PAGAR ou SEM_FINANCEIRO (com o motivo).
--   estoque_nota_parcela      lancamento <-> nota: parcela i de n, o numero da duplicata.
--
-- GUARDA (aborta, nada e alterado): falta a 20261228000001 (as tabelas e a funcao do estoque), a cash_entries sem alguma coluna que a funcao
-- grava, o tipo payment_method sem os valores da lista, get_auth_tenant_id() ou is_super_admin(); ou uma das tabelas novas ja existe com outra
-- forma. Nomeia o banco e o usuario.
-- VERIFICACAO (aborta): a forma das duas tabelas, RLS ligada, a unica politica (SELECT do tenant), nada a anon/authenticated/PUBLIC,
-- service_role so SELECT e INSERT, as FKs compostas com o tenant, a FK do lancamento com ON DELETE SET NULL, a funcao com EXECUTE so do
-- service_role e SECURITY INVOKER.

BEGIN;

DO $guarda$
DECLARE v_falta text; v_t text; v_forma text;
  v_esperado jsonb := '{
    "estoque_nota_financeiro": "categoria text, created_at timestamp with time zone, criado_por uuid, forma text, grupo text, modo text, motivo text, nota_id uuid, parcelas integer, tenant_id uuid, valor_a_pagar numeric",
    "estoque_nota_parcela": "cash_entry_id uuid, created_at timestamp with time zone, de integer, duplicata text, id uuid, nota_id uuid, parcela integer, tenant_id uuid"
  }';
BEGIN
  SELECT string_agg(t, ', ') INTO v_falta
    FROM unnest(ARRAY['public.tenants', 'public.users', 'public.cash_entries', 'public.estoque_nota', 'public.estoque_fornecedor', 'public.estoque_lote']) t
   WHERE to_regclass(t) IS NULL;
  IF v_falta IS NULL THEN
    SELECT string_agg(f, ', ') INTO v_falta
      FROM unnest(ARRAY['public.get_auth_tenant_id()', 'public.is_super_admin()', 'public.estoque_registrar_nota(uuid,uuid,jsonb)']) f WHERE to_regprocedure(f) IS NULL;
  END IF;
  IF v_falta IS NULL THEN
    SELECT string_agg(c, ', ') INTO v_falta FROM unnest(ARRAY['tenant_id', 'type', 'amount', 'due_date', 'paid_date', 'description', 'origin_type',
      'origin_id', 'recurrence_type', 'payment_method', 'expense_group', 'expense_category', 'installment_group_id', 'installment_number',
      'installment_total', 'is_active']) c
     WHERE NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'cash_entries' AND column_name = c);
    IF v_falta IS NOT NULL THEN v_falta := 'public.cash_entries.(' || v_falta || ')'; END IF;
  END IF;
  IF v_falta IS NULL THEN
    SELECT string_agg(e, ', ') INTO v_falta
      FROM unnest(ARRAY['BOLETO', 'PIX', 'TRANSFERENCIA', 'DINHEIRO', 'CARTAO_CREDITO', 'CARTAO_DEBITO', 'CHEQUE', 'CHEQUE_PRE_DATADO']) e
     WHERE NOT EXISTS (SELECT 1 FROM pg_enum x JOIN pg_type t ON t.oid = x.enumtypid JOIN pg_namespace n ON n.oid = t.typnamespace
                        WHERE n.nspname = 'public' AND t.typname = 'payment_method' AND x.enumlabel = e);
    IF v_falta IS NOT NULL THEN v_falta := 'public.payment_method.(' || v_falta || ')'; END IF;
  END IF;
  IF v_falta IS NOT NULL THEN
    RAISE EXCEPTION 'guarda: falta(m) % no banco % (usuario %). Nada foi alterado.', v_falta, current_database(), current_user;
  END IF;
  FOR v_t IN SELECT jsonb_object_keys(v_esperado) LOOP
    IF to_regclass('public.' || v_t) IS NOT NULL THEN
      SELECT string_agg(column_name || ' ' || data_type, ', ' ORDER BY column_name) INTO v_forma
        FROM information_schema.columns WHERE table_schema = 'public' AND table_name = v_t;
      IF v_forma IS DISTINCT FROM v_esperado ->> v_t THEN
        RAISE EXCEPTION 'guarda: a % ja existe com outra forma (%). Nada foi alterado.', v_t, v_forma;
      END IF;
    END IF;
  END LOOP;
END
$guarda$;

-- 1. A decisao do aceite (uma por nota)
CREATE TABLE IF NOT EXISTS public.estoque_nota_financeiro (
  nota_id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  modo text NOT NULL CONSTRAINT estoque_nota_financeiro_modo_lista CHECK (modo IN ('CONTAS_A_PAGAR', 'SEM_FINANCEIRO')),
  valor_a_pagar numeric,
  forma text,
  grupo text,
  categoria text,
  parcelas integer,
  motivo text,
  criado_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT estoque_nota_financeiro_forma_do_modo CHECK (
    (modo = 'CONTAS_A_PAGAR' AND valor_a_pagar > 0 AND forma IS NOT NULL AND grupo IS NOT NULL AND categoria IS NOT NULL
      AND parcelas BETWEEN 1 AND 60 AND motivo IS NULL)
    OR (modo = 'SEM_FINANCEIRO' AND valor_a_pagar IS NULL AND forma IS NULL AND grupo IS NULL AND categoria IS NULL AND parcelas IS NULL
      AND char_length(btrim(motivo)) BETWEEN 3 AND 500)),
  CONSTRAINT estoque_nota_financeiro_id_tenant UNIQUE (nota_id, tenant_id),
  CONSTRAINT estoque_nota_financeiro_nota FOREIGN KEY (nota_id, tenant_id) REFERENCES public.estoque_nota(id, tenant_id)
);

-- 2. A parcela: o lancamento do Fluxo de Caixa ligado a nota
CREATE TABLE IF NOT EXISTS public.estoque_nota_parcela (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  nota_id uuid NOT NULL,
  cash_entry_id uuid CONSTRAINT estoque_nota_parcela_lancamento REFERENCES public.cash_entries(id) ON DELETE SET NULL,
  parcela integer NOT NULL CONSTRAINT estoque_nota_parcela_numero_positivo CHECK (parcela >= 1),
  de integer NOT NULL,
  duplicata text CONSTRAINT estoque_nota_parcela_duplicata_forma CHECK (duplicata IS NULL OR (duplicata = btrim(duplicata) AND char_length(duplicata) BETWEEN 1 AND 60)),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT estoque_nota_parcela_de_cobre CHECK (de >= parcela AND de <= 60),
  CONSTRAINT estoque_nota_parcela_uma_por_numero UNIQUE (nota_id, parcela),
  CONSTRAINT estoque_nota_parcela_uma_por_lancamento UNIQUE (cash_entry_id),
  CONSTRAINT estoque_nota_parcela_financeiro FOREIGN KEY (nota_id, tenant_id) REFERENCES public.estoque_nota_financeiro(nota_id, tenant_id)
);

COMMENT ON TABLE public.estoque_nota_financeiro IS
  'O aceite da nota de compra (dono do produto, 28/12/2026): CONTAS_A_PAGAR (as parcelas em cash_entries, origin_type ESTOQUE_NOTA) ou SEM_FINANCEIRO, com o motivo. Uma por nota; imutável.';
COMMENT ON TABLE public.estoque_nota_parcela IS
  'Cada conta a pagar gerada pela nota: o lançamento (cash_entries), a parcela i de n e o número da duplicata. A identificação da nota e do fornecedor é lida pelo vínculo (estoque_nota, estoque_fornecedor), nunca copiada.';

DO $acesso$
DECLARE v_t text;
BEGIN
  FOREACH v_t IN ARRAY ARRAY['estoque_nota_financeiro', 'estoque_nota_parcela'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_t);
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = v_t AND policyname = v_t || '_select_tenant') THEN
      EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT USING (tenant_id = public.get_auth_tenant_id() OR public.is_super_admin())', v_t || '_select_tenant', v_t);
    END IF;
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', v_t);
    EXECUTE format('REVOKE ALL ON public.%I FROM service_role', v_t);
    EXECUTE format('GRANT SELECT, INSERT ON public.%I TO service_role', v_t);
  END LOOP;
END
$acesso$;

-- 3. A gravacao atomica: o estoque (a funcao que ja existe) + o aceite + as contas a pagar
CREATE OR REPLACE FUNCTION public.estoque_registrar_nota_com_financeiro(p_tenant uuid, p_por uuid, p_nota jsonb, p_financeiro jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $fn$
DECLARE
  v_modo text := p_financeiro ->> 'modo'; v_r jsonb; v_nota uuid; v_total numeric; v_valor_nota numeric; v_soma numeric; v_n int;
  v_serie uuid := gen_random_uuid(); v_p record; v_lancamento uuid;
BEGIN
  IF v_modo IS NULL OR v_modo NOT IN ('CONTAS_A_PAGAR', 'SEM_FINANCEIRO') THEN
    RAISE EXCEPTION 'a nota precisa da condicao de pagamento (contas a pagar) ou da escolha "lancar sem financeiro", com o motivo' USING ERRCODE = '22023';
  END IF;
  IF v_modo = 'SEM_FINANCEIRO' AND char_length(btrim(coalesce(p_financeiro ->> 'motivo', ''))) NOT BETWEEN 3 AND 500 THEN
    RAISE EXCEPTION 'lancar sem financeiro exige o motivo (3 a 500 caracteres)' USING ERRCODE = '22023';
  END IF;
  IF v_modo = 'CONTAS_A_PAGAR' THEN
    IF jsonb_typeof(p_financeiro -> 'parcelas') IS DISTINCT FROM 'array' OR jsonb_array_length(p_financeiro -> 'parcelas') NOT BETWEEN 1 AND 60 THEN
      RAISE EXCEPTION 'as contas a pagar precisam de 1 a 60 parcelas' USING ERRCODE = '22023';
    END IF;
    IF (p_financeiro ->> 'forma') IS NULL OR (p_financeiro ->> 'forma') NOT IN ('BOLETO', 'PIX', 'TRANSFERENCIA', 'DINHEIRO', 'CARTAO_CREDITO', 'CARTAO_DEBITO', 'CHEQUE', 'CHEQUE_PRE_DATADO') THEN
      RAISE EXCEPTION 'a forma de pagamento % nao e uma das do caixa', coalesce(p_financeiro ->> 'forma', '(nenhuma)') USING ERRCODE = '22023';
    END IF;
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_financeiro -> 'parcelas') x
                WHERE (x ->> 'vencimento') IS NULL OR (x ->> 'valor') IS NULL OR (x ->> 'valor')::numeric <= 0
                   OR round((x ->> 'valor')::numeric, 2) <> (x ->> 'valor')::numeric OR (x ->> 'descricao') IS NULL) THEN
      RAISE EXCEPTION 'toda parcela precisa do vencimento, da descricao e do valor positivo em centavos' USING ERRCODE = '22023';
    END IF;
  END IF;

  -- o estoque: a nota, o fornecedor, as ligacoes, os lotes e as entradas (a idempotencia da nota recusa aqui, antes de qualquer conta)
  v_r := estoque_registrar_nota(p_tenant, p_por, p_nota);
  v_nota := (v_r ->> 'nota_id')::uuid;

  IF v_modo = 'SEM_FINANCEIRO' THEN
    INSERT INTO estoque_nota_financeiro (nota_id, tenant_id, modo, motivo, criado_por) VALUES (v_nota, p_tenant, 'SEM_FINANCEIRO', btrim(p_financeiro ->> 'motivo'), p_por);
    RETURN v_r || jsonb_build_object('financeiro', 'SEM_FINANCEIRO', 'contas', 0);
  END IF;

  v_total := (p_financeiro ->> 'valor_a_pagar')::numeric;
  SELECT valor_total INTO v_valor_nota FROM estoque_nota WHERE id = v_nota AND tenant_id = p_tenant;
  IF v_valor_nota IS NULL OR v_total IS DISTINCT FROM v_valor_nota THEN
    RAISE EXCEPTION 'o valor a pagar (%) nao e o total da nota (%)', coalesce(v_total::text, 'nenhum'), coalesce(v_valor_nota::text, 'nao informado') USING ERRCODE = '22023';
  END IF;
  SELECT sum((x ->> 'valor')::numeric), count(*) INTO v_soma, v_n FROM jsonb_array_elements(p_financeiro -> 'parcelas') x;
  IF v_soma <> v_total THEN
    RAISE EXCEPTION 'a soma das parcelas (%) nao fecha o total da nota (%)', v_soma, v_total USING ERRCODE = '22023';
  END IF;

  INSERT INTO estoque_nota_financeiro (nota_id, tenant_id, modo, valor_a_pagar, forma, grupo, categoria, parcelas, criado_por)
    VALUES (v_nota, p_tenant, 'CONTAS_A_PAGAR', v_total, p_financeiro ->> 'forma', p_financeiro ->> 'grupo', p_financeiro ->> 'categoria', v_n, p_por);
  FOR v_p IN SELECT x.valor AS p, x.ordem FROM jsonb_array_elements(p_financeiro -> 'parcelas') WITH ORDINALITY AS x(valor, ordem) ORDER BY x.ordem LOOP
    INSERT INTO cash_entries (tenant_id, type, amount, due_date, description, origin_type, origin_id, recurrence_type, payment_method, expense_group,
                              expense_category, installment_group_id, installment_number, installment_total, is_active)
      VALUES (p_tenant, 'EXPENSE', (v_p.p ->> 'valor')::numeric, (v_p.p ->> 'vencimento')::date, v_p.p ->> 'descricao', 'ESTOQUE_NOTA', v_nota, 'ONCE',
              (p_financeiro ->> 'forma')::public.payment_method, p_financeiro ->> 'grupo', p_financeiro ->> 'categoria', v_serie, v_p.ordem::int, v_n, true)
      RETURNING id INTO v_lancamento;
    INSERT INTO estoque_nota_parcela (tenant_id, nota_id, cash_entry_id, parcela, de, duplicata)
      VALUES (p_tenant, v_nota, v_lancamento, v_p.ordem::int, v_n, nullif(v_p.p ->> 'duplicata', ''));
  END LOOP;
  RETURN v_r || jsonb_build_object('financeiro', 'CONTAS_A_PAGAR', 'contas', v_n, 'serie', v_serie);
END
$fn$;

REVOKE ALL ON FUNCTION public.estoque_registrar_nota_com_financeiro(uuid, uuid, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.estoque_registrar_nota_com_financeiro(uuid, uuid, jsonb, jsonb) TO service_role;
COMMENT ON FUNCTION public.estoque_registrar_nota_com_financeiro(uuid, uuid, jsonb, jsonb) IS
  'O aceite da nota de compra: o estoque (estoque_registrar_nota) e as contas a pagar (cash_entries, origin_type ESTOQUE_NOTA) numa transação; ou "sem financeiro", com o motivo.';

DO $verifica$
DECLARE v_t text; v_txt text;
  v_esperado jsonb := '{
    "estoque_nota_financeiro": "categoria text, created_at timestamp with time zone, criado_por uuid, forma text, grupo text, modo text, motivo text, nota_id uuid, parcelas integer, tenant_id uuid, valor_a_pagar numeric",
    "estoque_nota_parcela": "cash_entry_id uuid, created_at timestamp with time zone, de integer, duplicata text, id uuid, nota_id uuid, parcela integer, tenant_id uuid"
  }';
BEGIN
  FOR v_t IN SELECT jsonb_object_keys(v_esperado) LOOP
    SELECT string_agg(column_name || ' ' || data_type, ', ' ORDER BY column_name) INTO v_txt FROM information_schema.columns WHERE table_schema = 'public' AND table_name = v_t;
    IF v_txt IS DISTINCT FROM v_esperado ->> v_t THEN RAISE EXCEPTION 'verificacao 1: a % tem outra forma: %', v_t, v_txt; END IF;
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = ('public.' || v_t)::regclass) THEN
      RAISE EXCEPTION 'verificacao 2: a RLS da % esta desligada.', v_t;
    END IF;
    SELECT string_agg(policyname || ':' || cmd, ', ') INTO v_txt FROM pg_policies WHERE schemaname = 'public' AND tablename = v_t;
    IF v_txt IS DISTINCT FROM v_t || '_select_tenant:SELECT' THEN
      RAISE EXCEPTION 'verificacao 3: as politicas da % sao outras: %', v_t, v_txt;
    END IF;
    SELECT string_agg(DISTINCT grantee, ', ') INTO v_txt FROM information_schema.role_table_grants
     WHERE table_schema = 'public' AND table_name = v_t AND grantee IN ('PUBLIC', 'anon', 'authenticated');
    IF v_txt IS NOT NULL THEN RAISE EXCEPTION 'verificacao 4: a % esta aberta a %.', v_t, v_txt; END IF;
    SELECT string_agg(privilege_type, ', ' ORDER BY privilege_type) INTO v_txt FROM information_schema.role_table_grants
     WHERE table_schema = 'public' AND table_name = v_t AND grantee = 'service_role';
    IF v_txt IS DISTINCT FROM 'INSERT, SELECT' THEN RAISE EXCEPTION 'verificacao 5: o service_role tem % na % (esperado INSERT, SELECT).', v_txt, v_t; END IF;
  END LOOP;
  SELECT count(*)::text INTO v_txt FROM pg_constraint
   WHERE contype = 'f' AND conrelid IN ('public.estoque_nota_financeiro'::regclass, 'public.estoque_nota_parcela'::regclass) AND array_length(conkey, 1) = 2;
  IF v_txt::int <> 2 THEN RAISE EXCEPTION 'verificacao 6: as FKs compostas com o tenant sao % (esperadas 2).', v_txt; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'estoque_nota_parcela_lancamento' AND conrelid = 'public.estoque_nota_parcela'::regclass
                  AND confrelid = 'public.cash_entries'::regclass AND confdeltype = 'n') THEN
    RAISE EXCEPTION 'verificacao 7: a parcela nao aponta o lancamento com ON DELETE SET NULL (excluir no Financeiro nao pode ser barrado nem apagar a ligacao).';
  END IF;
  IF to_regprocedure('public.estoque_registrar_nota_com_financeiro(uuid,uuid,jsonb,jsonb)') IS NULL THEN RAISE EXCEPTION 'verificacao 8: falta a funcao.'; END IF;
  SELECT string_agg(DISTINCT r.rolname, ', ' ORDER BY r.rolname) INTO v_txt
    FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a JOIN pg_roles r ON r.oid = a.grantee
   WHERE p.oid = 'public.estoque_registrar_nota_com_financeiro(uuid,uuid,jsonb,jsonb)'::regprocedure AND a.privilege_type = 'EXECUTE' AND r.rolname <> 'postgres';
  IF v_txt IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'verificacao 9: o EXECUTE da funcao e de % (esperado so service_role).', coalesce(v_txt, 'ninguem'); END IF;
  IF EXISTS (SELECT 1 FROM pg_proc WHERE oid = 'public.estoque_registrar_nota_com_financeiro(uuid,uuid,jsonb,jsonb)'::regprocedure AND prosecdef) THEN
    RAISE EXCEPTION 'verificacao 10: a funcao e SECURITY DEFINER (esperado INVOKER: quem chama e o service_role).';
  END IF;
  IF (SELECT count(*) FROM public.estoque_nota_financeiro) + (SELECT count(*) FROM public.estoque_nota_parcela) <> 0 THEN
    RAISE EXCEPTION 'verificacao 11: as tabelas novas deveriam nascer vazias.';
  END IF;
END
$verifica$;

NOTIFY pgrst, 'reload schema';

COMMIT;
