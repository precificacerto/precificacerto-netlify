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
-- E O LIVRO DE CREDITOS POR MOMENTO (dono do produto, 28/12/2026): ICMS, PIS, COFINS e IPI se apropriam na DATA DE ENTRADA da nota, integrais
-- (os creditos ja calculados nos lotes); CBS e IBS (LC 214/2025) ficam CONDICIONADOS A LIQUIDACAO: cada parcela carrega a sua fatia (o
-- destacado na nota x o valor da parcela / o total, o centavo da sobra na ultima), "a apropriar" ate a baixa no Financeiro, "apropriado" com
-- a data do pagamento, e de volta a "a apropriar" se a baixa for cancelada ou estornada. O IS nao gera credito (e custo do lote; aqui so a
-- informacao do destacado). Em 2026 CBS e IBS sao ano de teste: as fatias e os status sao gravados, marcados "ano de teste, sem efeito".
-- O LIVRO E GENERICO (dono do produto, 28/12/2026: "os creditos vao vir de QUALQUER pagamento: agua, luz, telefone, marketing, servicos"): a
-- origem e a conta a pagar do Fluxo de Caixa (cash_entry_id), e o documento fiscal e opcional (estoque_nota_id quando vem da NF-e de material;
-- no futuro NFS-e, NF3e, NFCom). Nada no livro depende do estoque alem dessa coluna opcional. Neste PR, so as notas de material o preenchem.
--
-- ==> NAO GRAVA DADO DE CONTA. So estrutura: tres tabelas vazias, duas funcoes e dois gatilhos na cash_entries (que so agem nos lancamentos
--     que tem linha no livro: nenhum lancamento existente e tocado). Nenhum UPDATE, nenhum INSERT de dado, nada apagado, e nada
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
--   * NAO CRIA purchase_invoices: a nota de compra do Fluxo de Caixa leva o CREDITO para o quadro de apuracao de hoje (a aba Creditos); o
--     livro novo (credito_lancamento) e o que a tela "Creditos de impostos" do PR seguinte vai ler. Juntar os dois e decisao do dono do
--     produto (citada no PR).
--
-- AS TABELAS (tenant_id, RLS ligada, so SELECT do tenant ou do super admin; nada a anon/authenticated; o service_role so SELECT e INSERT,
-- pela funcao, chamada pelas rotas depois de conferir sessao, tenant e os modulos stock e cash_flow):
--   estoque_nota_financeiro   a decisao do aceite: CONTAS_A_PAGAR ou SEM_FINANCEIRO (com o motivo).
--   estoque_nota_parcela      lancamento <-> nota: parcela i de n, o numero da duplicata.
--   credito_lancamento        o LIVRO de creditos: tributo, valor, momento (ENTRADA | LIQUIDACAO), status (A_APROPRIAR | APROPRIADO |
--                             ESTORNADO), competencia, ano de teste, a ORIGEM (a conta a pagar, cash_entry_id) e o DOCUMENTO opcional
--                             (documento_tipo, estoque_nota_id). Indices unicos: um por (documento, tributo) na entrada e um por (conta a
--                             pagar, tributo) na liquidacao. Os valores vem dos lotes e da parcela, nunca de texto.
-- O PASSADO (dono do produto, 28/12/2026: "quando a pessoa comecar a usar o sistema, ela ja tera pago algumas notas e alguns boletos, e outros
-- nao. Se importar uma nota de 2 ou 3 meses atras, nao pode criar tudo de novo. Sempre vai existir um passado."). Cada parcela do aceite e
-- uma de tres:
--   * NOVA EM ABERTO: a conta nasce em aberto (como antes);
--   * NOVA JA PAGA ("ja paga em dd/mm/aaaa"): a conta nasce e recebe a BAIXA pelo caminho que o Fluxo de Caixa usa na despesa (o UPDATE de
--     paid_date e payment_method; medido em producao: dar_baixa_simples e _baixa_simples_na_operacao so baixam RECEITA, type = 'INCOME'), na
--     mesma transacao; o gatilho do livro apropria o CBS/IBS dela na data do pagamento. Data no futuro e recusada;
--   * VINCULADA a uma conta que JA EXISTE no Fluxo de Caixa (despesa ativa, sem estorno, da mesma empresa): nenhuma conta nova; a ligacao
--     (estoque_nota_parcela, origem VINCULADA) e a unica escrita. A conta existente NAO e alterada (nem valor, nem data, nem categoria, nem
--     origin_type: medido, as despesas usam origin_type MANUAL, FIXED_EXPENSE e RECURRING_EXPENSE, que a recorrencia le); ela entra na soma
--     com o valor que tem, e o credito de CBS/IBS herda o status dela (paga -> apropriado na data do pagamento; em aberto -> a apropriar).
--     Uma conta so se liga a UMA parcela de UMA nota (estoque_nota_parcela_uma_por_lancamento), com recusa nomeada antes do indice.
-- OS GATILHOS (cash_entries, AFTER UPDATE OF paid_date, reversed_at, is_active; BEFORE DELETE): a baixa gravada por QUALQUER caminho que existe
-- (as rotas /api/cash-entries/baixa e baixa-em-lote, pelas funcoes _baixa_simples_na_operacao e dar_baixa_com_valor_diferente, medidas em
-- producao em 28/12/2026; o "cancelar pagamento" e o "estornar" da tela do Fluxo de Caixa, que gravam direto) move o status do credito da
-- LIQUIDACAO daquela conta na MESMA transacao do UPDATE: paid_date preenchido e sem estorno -> APROPRIADO na data do pagamento; paid_date nulo
-- ou reversed_at preenchido -> A_APROPRIAR; lancamento inativado ou excluido -> ESTORNADO. A funcao do gatilho e SECURITY DEFINER (quem paga
-- pela tela e o authenticated, que nao toca o livro), com search_path fixo, e ninguem a executa diretamente. Ela so age quando a conta tem
-- linha no livro: e por isso que ja serve as despesas que ganharem a secao "Creditos" no PR seguinte.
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
    "estoque_nota_financeiro": "categoria text, cbs_destacado numeric, created_at timestamp with time zone, criado_por uuid, forma text, grupo text, ibs_destacado numeric, is_destacado numeric, modo text, motivo text, nota_id uuid, parcelas integer, tenant_id uuid, valor_a_pagar numeric",
    "estoque_nota_parcela": "cash_entry_id uuid, created_at timestamp with time zone, de integer, duplicata text, id uuid, nota_id uuid, origem text, parcela integer, tenant_id uuid",
    "credito_lancamento": "ano_teste boolean, atualizado_em timestamp with time zone, cash_entry_id uuid, competencia date, created_at timestamp with time zone, documento_tipo text, estoque_nota_id uuid, id uuid, momento text, status text, tenant_id uuid, tributo text, valor numeric"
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
      'installment_total', 'is_active', 'reversed_at']) c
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
  -- o CBS, o IBS e o IS DESTACADOS na nota (a soma dos itens do XML); nulo = a nota nao destaca (ou e manual)
  cbs_destacado numeric CONSTRAINT estoque_nota_financeiro_cbs CHECK (cbs_destacado IS NULL OR cbs_destacado >= 0),
  ibs_destacado numeric CONSTRAINT estoque_nota_financeiro_ibs CHECK (ibs_destacado IS NULL OR ibs_destacado >= 0),
  is_destacado numeric CONSTRAINT estoque_nota_financeiro_is CHECK (is_destacado IS NULL OR is_destacado >= 0),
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
  -- CRIADA: a conta a pagar nasceu desta nota; VINCULADA: a conta ja existia no Fluxo de Caixa (o passado) e foi ligada a nota, sem mudar
  origem text NOT NULL CONSTRAINT estoque_nota_parcela_origem_lista CHECK (origem IN ('CRIADA', 'VINCULADA')),
  duplicata text CONSTRAINT estoque_nota_parcela_duplicata_forma CHECK (duplicata IS NULL OR (duplicata = btrim(duplicata) AND char_length(duplicata) BETWEEN 1 AND 60)),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT estoque_nota_parcela_de_cobre CHECK (de >= parcela AND de <= 60),
  CONSTRAINT estoque_nota_parcela_uma_por_numero UNIQUE (nota_id, parcela),
  CONSTRAINT estoque_nota_parcela_uma_por_lancamento UNIQUE (cash_entry_id),
  CONSTRAINT estoque_nota_parcela_financeiro FOREIGN KEY (nota_id, tenant_id) REFERENCES public.estoque_nota_financeiro(nota_id, tenant_id)
);

-- 3. O livro de creditos (generico: a origem e a conta a pagar; o documento fiscal e opcional)
CREATE TABLE IF NOT EXISTS public.credito_lancamento (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  tributo text NOT NULL CONSTRAINT credito_lancamento_tributo_lista CHECK (tributo IN ('ICMS', 'PIS', 'COFINS', 'IPI', 'CBS', 'IBS')),
  valor numeric NOT NULL CONSTRAINT credito_lancamento_valor_positivo CHECK (valor > 0 AND round(valor, 2) = valor),
  momento text NOT NULL CONSTRAINT credito_lancamento_momento_lista CHECK (momento IN ('ENTRADA', 'LIQUIDACAO')),
  status text NOT NULL CONSTRAINT credito_lancamento_status_lista CHECK (status IN ('A_APROPRIAR', 'APROPRIADO', 'ESTORNADO')),
  competencia date,
  ano_teste boolean NOT NULL,
  -- a ORIGEM: a conta a pagar do Fluxo de Caixa (a excluida deixa a linha ESTORNADA, com a origem nula)
  cash_entry_id uuid CONSTRAINT credito_lancamento_conta REFERENCES public.cash_entries(id) ON DELETE SET NULL,
  -- o DOCUMENTO fiscal, opcional: NFE (estoque_nota_id, a nota de material); NFSE, NF3E e NFCOM ficam para a secao das demais despesas
  documento_tipo text CONSTRAINT credito_lancamento_documento_lista CHECK (documento_tipo IS NULL OR documento_tipo IN ('NFE', 'NFSE', 'NF3E', 'NFCOM', 'OUTRO')),
  estoque_nota_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  -- CBS e IBS so se apropriam na liquidacao; a liquidacao nasce com a conta a pagar; a entrada nasce com um documento ou uma conta
  CONSTRAINT credito_lancamento_cbs_ibs_na_liquidacao CHECK (tributo NOT IN ('CBS', 'IBS') OR momento = 'LIQUIDACAO'),
  CONSTRAINT credito_lancamento_origem CHECK (status = 'ESTORNADO' OR (momento = 'LIQUIDACAO' AND cash_entry_id IS NOT NULL)
    OR (momento = 'ENTRADA' AND (estoque_nota_id IS NOT NULL OR cash_entry_id IS NOT NULL))),
  CONSTRAINT credito_lancamento_documento CHECK ((estoque_nota_id IS NULL) OR documento_tipo = 'NFE'),
  -- apropriado tem a competencia (a data de entrada ou a do pagamento); a apropriar nao tem
  CONSTRAINT credito_lancamento_competencia_do_status CHECK (status = 'ESTORNADO' OR (status = 'APROPRIADO') = (competencia IS NOT NULL)),
  CONSTRAINT credito_lancamento_nota FOREIGN KEY (estoque_nota_id, tenant_id) REFERENCES public.estoque_nota(id, tenant_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS credito_lancamento_um_na_entrada ON public.credito_lancamento (estoque_nota_id, tributo) WHERE momento = 'ENTRADA';
CREATE UNIQUE INDEX IF NOT EXISTS credito_lancamento_um_por_conta ON public.credito_lancamento (cash_entry_id, tributo) WHERE momento = 'LIQUIDACAO';
CREATE INDEX IF NOT EXISTS credito_lancamento_competencia ON public.credito_lancamento (tenant_id, competencia);

COMMENT ON TABLE public.credito_lancamento IS
  'O livro de créditos por momento (dono do produto, 28/12/2026). Genérico: a origem é a conta a pagar (cash_entry_id); o documento fiscal é opcional (estoque_nota_id na NF-e de material). ICMS, PIS, COFINS e IPI na ENTRADA (apropriados na data de entrada); CBS e IBS na LIQUIDAÇÃO de cada conta (a apropriar até a baixa; apropriados na data do pagamento). ano_teste = 2026, sem efeito. O IS não credita.';
COMMENT ON TABLE public.estoque_nota_financeiro IS
  'O aceite da nota de compra (dono do produto, 28/12/2026): CONTAS_A_PAGAR (as parcelas em cash_entries, origin_type ESTOQUE_NOTA) ou SEM_FINANCEIRO, com o motivo. Uma por nota; imutável.';
COMMENT ON TABLE public.estoque_nota_parcela IS
  'Cada conta a pagar gerada pela nota: o lançamento (cash_entries), a parcela i de n e o número da duplicata. A identificação da nota e do fornecedor é lida pelo vínculo (estoque_nota, estoque_fornecedor), nunca copiada.';

DO $acesso$
DECLARE v_t text;
BEGIN
  FOREACH v_t IN ARRAY ARRAY['estoque_nota_financeiro', 'estoque_nota_parcela', 'credito_lancamento'] LOOP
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
  v_serie uuid := gen_random_uuid(); v_p record; v_lancamento uuid; v_data_entrada date; v_teste boolean; v_ja text; v_existente record;
  v_valor_parcela numeric; v_status text; v_competencia date; v_criadas int := 0;
  v_cbs numeric := (p_nota #>> '{destacados,cbs}')::numeric; v_ibs numeric := (p_nota #>> '{destacados,ibs}')::numeric;
  v_is numeric := (p_nota #>> '{destacados,is}')::numeric; v_acum_cbs numeric := 0; v_acum_ibs numeric := 0; v_fatia numeric;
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
                WHERE (x ->> 'lancamento_existente') IS NULL AND ((x ->> 'vencimento') IS NULL OR (x ->> 'valor') IS NULL OR (x ->> 'valor')::numeric <= 0
                   OR round((x ->> 'valor')::numeric, 2) <> (x ->> 'valor')::numeric OR (x ->> 'descricao') IS NULL)) THEN
      RAISE EXCEPTION 'toda parcela nova precisa do vencimento, da descricao e do valor positivo em centavos' USING ERRCODE = '22023';
    END IF;
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_financeiro -> 'parcelas') x
                WHERE (x ->> 'paga_em') IS NOT NULL AND ((x ->> 'lancamento_existente') IS NOT NULL
                   OR (x ->> 'paga_em')::date > (now() AT TIME ZONE 'America/Sao_Paulo')::date)) THEN
      RAISE EXCEPTION 'a data de pagamento nao pode estar no futuro, e a parcela vinculada herda o pagamento da conta existente' USING ERRCODE = '22023';
    END IF;
    IF (SELECT count(*) - count(DISTINCT x ->> 'lancamento_existente') FROM jsonb_array_elements(p_financeiro -> 'parcelas') x WHERE (x ->> 'lancamento_existente') IS NOT NULL) > 0 THEN
      RAISE EXCEPTION 'a mesma conta existente aparece em duas parcelas' USING ERRCODE = '22023';
    END IF;
    -- a conta existente: despesa ativa, sem estorno, desta empresa, e ainda sem nota; trava as linhas ate o fim da transacao
    FOR v_p IN SELECT (x ->> 'lancamento_existente')::uuid AS id FROM jsonb_array_elements(p_financeiro -> 'parcelas') x WHERE (x ->> 'lancamento_existente') IS NOT NULL LOOP
      PERFORM 1 FROM cash_entries WHERE id = v_p.id AND tenant_id = p_tenant AND type = 'EXPENSE' AND is_active IS NOT FALSE AND reversed_at IS NULL FOR UPDATE;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'o lancamento % nao pode ser vinculado: nao e uma despesa ativa e sem estorno desta empresa', v_p.id USING ERRCODE = '22023';
      END IF;
      SELECT n.numero || '-' || n.serie INTO v_ja FROM estoque_nota_parcela p JOIN estoque_nota n ON n.id = p.nota_id WHERE p.cash_entry_id = v_p.id;
      IF v_ja IS NOT NULL THEN
        RAISE EXCEPTION 'o lancamento % ja esta vinculado a NF %', v_p.id, v_ja USING ERRCODE = '23505';
      END IF;
    END LOOP;
  END IF;

  -- o estoque: a nota, o fornecedor, as ligacoes, os lotes e as entradas (a idempotencia da nota recusa aqui, antes de qualquer conta)
  v_r := estoque_registrar_nota(p_tenant, p_por, p_nota);
  v_nota := (v_r ->> 'nota_id')::uuid;
  -- 2026 e o ano de teste do CBS e do IBS (LC 214/2025): gravados, sem efeito
  SELECT data_entrada, extract(year FROM emitida_em) = 2026 INTO v_data_entrada, v_teste FROM estoque_nota WHERE id = v_nota AND tenant_id = p_tenant;

  -- o credito da ENTRADA: ICMS, PIS, COFINS e IPI, a soma dos lotes da nota (calculados pela matriz), apropriados na data de entrada
  INSERT INTO credito_lancamento (tenant_id, tributo, valor, momento, status, competencia, ano_teste, documento_tipo, estoque_nota_id)
    SELECT p_tenant, t.tributo, t.valor, 'ENTRADA', 'APROPRIADO', v_data_entrada, false, 'NFE', v_nota
      FROM (SELECT 'ICMS' AS tributo, sum(credito_icms) AS valor FROM estoque_lote WHERE nota_id = v_nota
            UNION ALL SELECT 'PIS', sum(credito_pis) FROM estoque_lote WHERE nota_id = v_nota
            UNION ALL SELECT 'COFINS', sum(credito_cofins) FROM estoque_lote WHERE nota_id = v_nota
            UNION ALL SELECT 'IPI', sum(credito_ipi) FROM estoque_lote WHERE nota_id = v_nota) t
     WHERE t.valor > 0;

  IF v_modo = 'SEM_FINANCEIRO' THEN
    INSERT INTO estoque_nota_financeiro (nota_id, tenant_id, modo, motivo, cbs_destacado, ibs_destacado, is_destacado, criado_por)
      VALUES (v_nota, p_tenant, 'SEM_FINANCEIRO', btrim(p_financeiro ->> 'motivo'), v_cbs, v_ibs, v_is, p_por);
    RETURN v_r || jsonb_build_object('financeiro', 'SEM_FINANCEIRO', 'contas', 0);
  END IF;

  v_total := (p_financeiro ->> 'valor_a_pagar')::numeric;
  SELECT valor_total INTO v_valor_nota FROM estoque_nota WHERE id = v_nota AND tenant_id = p_tenant;
  IF v_valor_nota IS NULL OR v_total IS DISTINCT FROM v_valor_nota THEN
    RAISE EXCEPTION 'o valor a pagar (%) nao e o total da nota (%)', coalesce(v_total::text, 'nenhum'), coalesce(v_valor_nota::text, 'nao informado') USING ERRCODE = '22023';
  END IF;
  -- a soma: a parcela nova pelo valor enviado; a vinculada pelo valor que a conta existente TEM (nunca o enviado)
  SELECT sum(CASE WHEN (x ->> 'lancamento_existente') IS NULL THEN (x ->> 'valor')::numeric
                  ELSE (SELECT c.amount FROM cash_entries c WHERE c.id = (x ->> 'lancamento_existente')::uuid AND c.tenant_id = p_tenant) END), count(*)
    INTO v_soma, v_n FROM jsonb_array_elements(p_financeiro -> 'parcelas') x;
  IF v_soma <> v_total THEN
    RAISE EXCEPTION 'a soma das parcelas (%) nao fecha o total da nota (%)', v_soma, v_total USING ERRCODE = '22023';
  END IF;

  INSERT INTO estoque_nota_financeiro (nota_id, tenant_id, modo, valor_a_pagar, forma, grupo, categoria, parcelas, cbs_destacado, ibs_destacado, is_destacado, criado_por)
    VALUES (v_nota, p_tenant, 'CONTAS_A_PAGAR', v_total, p_financeiro ->> 'forma', p_financeiro ->> 'grupo', p_financeiro ->> 'categoria', v_n, v_cbs, v_ibs, v_is, p_por);
  FOR v_p IN SELECT x.valor AS p, x.ordem FROM jsonb_array_elements(p_financeiro -> 'parcelas') WITH ORDINALITY AS x(valor, ordem) ORDER BY x.ordem LOOP
    IF (v_p.p ->> 'lancamento_existente') IS NOT NULL THEN
      -- VINCULADA: so a ligacao; a conta existente nao e tocada, e o credito herda o status dela
      SELECT id, amount, paid_date INTO v_existente FROM cash_entries WHERE id = (v_p.p ->> 'lancamento_existente')::uuid AND tenant_id = p_tenant;
      v_lancamento := v_existente.id; v_valor_parcela := v_existente.amount;
      v_status := CASE WHEN v_existente.paid_date IS NOT NULL THEN 'APROPRIADO' ELSE 'A_APROPRIAR' END; v_competencia := v_existente.paid_date;
      INSERT INTO estoque_nota_parcela (tenant_id, nota_id, cash_entry_id, parcela, de, duplicata, origem)
        VALUES (p_tenant, v_nota, v_lancamento, v_p.ordem::int, v_n, nullif(v_p.p ->> 'duplicata', ''), 'VINCULADA');
    ELSE
      v_valor_parcela := (v_p.p ->> 'valor')::numeric; v_status := 'A_APROPRIAR'; v_competencia := NULL;
      INSERT INTO cash_entries (tenant_id, type, amount, due_date, description, origin_type, origin_id, recurrence_type, payment_method, expense_group,
                                expense_category, installment_group_id, installment_number, installment_total, is_active)
        VALUES (p_tenant, 'EXPENSE', v_valor_parcela, (v_p.p ->> 'vencimento')::date, v_p.p ->> 'descricao', 'ESTOQUE_NOTA', v_nota, 'ONCE',
                (p_financeiro ->> 'forma')::public.payment_method, p_financeiro ->> 'grupo', p_financeiro ->> 'categoria', v_serie, v_p.ordem::int, v_n, true)
        RETURNING id INTO v_lancamento;
      INSERT INTO estoque_nota_parcela (tenant_id, nota_id, cash_entry_id, parcela, de, duplicata, origem)
        VALUES (p_tenant, v_nota, v_lancamento, v_p.ordem::int, v_n, nullif(v_p.p ->> 'duplicata', ''), 'CRIADA');
      v_criadas := v_criadas + 1;
    END IF;
    -- o credito da LIQUIDACAO desta conta: a fatia do CBS e do IBS destacados, proporcional ao valor da parcela; a ultima leva a sobra
    FOREACH v_fatia IN ARRAY ARRAY[0, 1] LOOP
      DECLARE v_tributo text := CASE WHEN v_fatia = 0 THEN 'CBS' ELSE 'IBS' END; v_destacado numeric := CASE WHEN v_fatia = 0 THEN v_cbs ELSE v_ibs END; v_valor numeric;
      BEGIN
        IF coalesce(v_destacado, 0) > 0 THEN
          IF v_p.ordem = v_n THEN v_valor := v_destacado - CASE WHEN v_fatia = 0 THEN v_acum_cbs ELSE v_acum_ibs END;
          ELSE v_valor := round(v_destacado * v_valor_parcela / v_total, 2); END IF;
          IF v_fatia = 0 THEN v_acum_cbs := v_acum_cbs + v_valor; ELSE v_acum_ibs := v_acum_ibs + v_valor; END IF;
          IF v_valor > 0 THEN
            INSERT INTO credito_lancamento (tenant_id, tributo, valor, momento, status, competencia, ano_teste, cash_entry_id, documento_tipo, estoque_nota_id)
              VALUES (p_tenant, v_tributo, v_valor, 'LIQUIDACAO', v_status, v_competencia, v_teste, v_lancamento, 'NFE', v_nota);
          END IF;
        END IF;
      END;
    END LOOP;
    -- JA PAGA: a baixa da conta nova, pelo caminho da despesa no Fluxo de Caixa (o UPDATE de paid_date e da forma); o gatilho apropria o credito
    IF (v_p.p ->> 'lancamento_existente') IS NULL AND (v_p.p ->> 'paga_em') IS NOT NULL THEN
      UPDATE cash_entries SET paid_date = (v_p.p ->> 'paga_em')::date, payment_method = (p_financeiro ->> 'forma')::public.payment_method
       WHERE id = v_lancamento AND tenant_id = p_tenant AND paid_date IS NULL;
    END IF;
  END LOOP;
  RETURN v_r || jsonb_build_object('financeiro', 'CONTAS_A_PAGAR', 'contas', v_criadas, 'vinculadas', v_n - v_criadas, 'serie', v_serie);
END
$fn$;

REVOKE ALL ON FUNCTION public.estoque_registrar_nota_com_financeiro(uuid, uuid, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.estoque_registrar_nota_com_financeiro(uuid, uuid, jsonb, jsonb) TO service_role;
COMMENT ON FUNCTION public.estoque_registrar_nota_com_financeiro(uuid, uuid, jsonb, jsonb) IS
  'O aceite da nota de compra: o estoque (estoque_registrar_nota) e as contas a pagar (cash_entries, origin_type ESTOQUE_NOTA) numa transação; ou "sem financeiro", com o motivo.';

-- 4. Os gatilhos: a baixa (por qualquer caminho) move o credito da liquidacao daquela conta, na mesma transacao
CREATE OR REPLACE FUNCTION public.credito_acompanha_a_baixa()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $fn$
DECLARE v_id uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM credito_lancamento WHERE cash_entry_id = v_id AND momento = 'LIQUIDACAO') THEN
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  END IF;
  IF TG_OP = 'DELETE' OR NEW.is_active IS FALSE THEN
    UPDATE credito_lancamento SET status = 'ESTORNADO', atualizado_em = now()
     WHERE cash_entry_id = v_id AND momento = 'LIQUIDACAO' AND status <> 'ESTORNADO';
  ELSIF NEW.paid_date IS NOT NULL AND NEW.reversed_at IS NULL THEN
    UPDATE credito_lancamento SET status = 'APROPRIADO', competencia = NEW.paid_date, atualizado_em = now()
     WHERE cash_entry_id = v_id AND momento = 'LIQUIDACAO' AND (status <> 'APROPRIADO' OR competencia IS DISTINCT FROM NEW.paid_date);
  ELSE
    UPDATE credito_lancamento SET status = 'A_APROPRIAR', competencia = NULL, atualizado_em = now()
     WHERE cash_entry_id = v_id AND momento = 'LIQUIDACAO' AND status <> 'A_APROPRIAR';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END
$fn$;
REVOKE ALL ON FUNCTION public.credito_acompanha_a_baixa() FROM PUBLIC, anon, authenticated, service_role;
COMMENT ON FUNCTION public.credito_acompanha_a_baixa() IS
  'Gatilho da cash_entries: a baixa da conta apropria o crédito da liquidação (CBS e IBS) na data do pagamento; cancelar ou estornar volta a "a apropriar"; inativar ou excluir estorna. Só age nas contas com linha no livro.';
DO $gatilhos$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.cash_entries'::regclass AND tgname = 'credito_acompanha_a_baixa') THEN
    CREATE TRIGGER credito_acompanha_a_baixa AFTER UPDATE OF paid_date, reversed_at, is_active ON public.cash_entries
      FOR EACH ROW EXECUTE FUNCTION public.credito_acompanha_a_baixa();
  END IF;
  -- BEFORE: a FK do livro (ON DELETE SET NULL) roda como gatilho AFTER; antes dela, a linha ainda aponta a conta
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.cash_entries'::regclass AND tgname = 'credito_acompanha_a_exclusao') THEN
    CREATE TRIGGER credito_acompanha_a_exclusao BEFORE DELETE ON public.cash_entries
      FOR EACH ROW EXECUTE FUNCTION public.credito_acompanha_a_baixa();
  END IF;
END
$gatilhos$;

DO $verifica$
DECLARE v_t text; v_txt text;
  v_esperado jsonb := '{
    "estoque_nota_financeiro": "categoria text, cbs_destacado numeric, created_at timestamp with time zone, criado_por uuid, forma text, grupo text, ibs_destacado numeric, is_destacado numeric, modo text, motivo text, nota_id uuid, parcelas integer, tenant_id uuid, valor_a_pagar numeric",
    "estoque_nota_parcela": "cash_entry_id uuid, created_at timestamp with time zone, de integer, duplicata text, id uuid, nota_id uuid, origem text, parcela integer, tenant_id uuid",
    "credito_lancamento": "ano_teste boolean, atualizado_em timestamp with time zone, cash_entry_id uuid, competencia date, created_at timestamp with time zone, documento_tipo text, estoque_nota_id uuid, id uuid, momento text, status text, tenant_id uuid, tributo text, valor numeric"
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
   WHERE contype = 'f' AND conrelid IN ('public.estoque_nota_financeiro'::regclass, 'public.estoque_nota_parcela'::regclass, 'public.credito_lancamento'::regclass) AND array_length(conkey, 1) = 2;
  IF v_txt::int <> 3 THEN RAISE EXCEPTION 'verificacao 6: as FKs compostas com o tenant sao % (esperadas 3).', v_txt; END IF;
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
  SELECT string_agg(tgname, ', ' ORDER BY tgname) INTO v_txt FROM pg_trigger WHERE tgrelid = 'public.cash_entries'::regclass AND tgname LIKE 'credito\_%';
  IF v_txt IS DISTINCT FROM 'credito_acompanha_a_baixa, credito_acompanha_a_exclusao' THEN RAISE EXCEPTION 'verificacao 12: os gatilhos da cash_entries sao %.', coalesce(v_txt, 'nenhum'); END IF;
  IF NOT (SELECT prosecdef FROM pg_proc WHERE oid = 'public.credito_acompanha_a_baixa()'::regprocedure)
     OR (SELECT count(*) FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a JOIN pg_roles r ON r.oid = a.grantee
          WHERE p.oid = 'public.credito_acompanha_a_baixa()'::regprocedure AND a.privilege_type = 'EXECUTE' AND r.rolname IN ('anon', 'authenticated', 'service_role')) > 0 THEN
    RAISE EXCEPTION 'verificacao 13: a funcao do gatilho tem de ser SECURITY DEFINER e nao executavel por anon, authenticated ou service_role.';
  END IF;
  IF (SELECT count(*) FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'credito_lancamento' AND indexname IN ('credito_lancamento_um_na_entrada', 'credito_lancamento_um_por_conta')
       AND indexdef LIKE 'CREATE UNIQUE INDEX%') <> 2 THEN
    RAISE EXCEPTION 'verificacao 14: faltam os indices unicos do livro (um por documento e tributo na entrada; um por conta e tributo na liquidacao).';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'credito_lancamento_conta' AND confdeltype = 'n') THEN
    RAISE EXCEPTION 'verificacao 15: o livro nao aponta a conta a pagar com ON DELETE SET NULL.';
  END IF;
  IF (SELECT count(*) FROM public.estoque_nota_financeiro) + (SELECT count(*) FROM public.estoque_nota_parcela) + (SELECT count(*) FROM public.credito_lancamento) <> 0 THEN
    RAISE EXCEPTION 'verificacao 11: as tabelas novas deveriam nascer vazias.';
  END IF;
END
$verifica$;

NOTIFY pgrst, 'reload schema';

COMMIT;
