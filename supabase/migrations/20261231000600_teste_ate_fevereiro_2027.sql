-- 20261231000600_teste_ate_fevereiro_2027.sql
--
-- O CBS E O IBS EM TESTE ATE 28/02/2027 NO LIVRO DE CREDITOS (dono do produto, 30/12/2026):
--
--   "Janeiro e fevereiro de 2027 permanecem em teste, assim como esta sendo 2026."
--   Base oficial: Nota Conjunta RFB/CGIBS de 23/12/2026, item 1 ("O inicio definitivo e improrrogavel da incidencia e cobranca da CBS, do IBS e
--   do Imposto Seletivo [...] sera em 1o de marco de 2027") e item 3.2 ("O destaque da CBS e do IBS nesses documentos continuara como teste ate
--   28/02/2027, sem incidencia ou recolhimento dos tributos ate essa data"). No codigo, INICIO_DA_COBRANCA_DA_REFORMA = '2027-03-01'
--   (src/utils/matriz-fiscal.ts, PR #656).
--
-- O QUE MUDA: a marca ano_teste do CBS e do IBS gravados na LIQUIDACAO. Ate aqui, extract(year FROM emitida_em) = 2026 (a nota de 15/01/2027
-- tinha o CBS apropriado como credito real). Agora, a MESMA data (a emissao do documento) no intervalo [2026-01-01, 2027-03-01):
--   * 31/12/2026, 15/01/2027 e 28/02/2027 -> ano_teste = true (gravado, sem efeito no saldo);
--   * 01/03/2027 em diante -> ano_teste = false (a apropriar ate a baixa; apropriado na data do pagamento, como antes);
--   * antes de 2026 -> false (como antes). Emissao nula -> nula (como antes; a coluna e NOT NULL e a estoque_nota.emitida_em tambem).
-- O TS tem a mesma regra numa fonte so (src/utils/creditos/teste-da-reforma.ts, dentroDoTesteDaReforma), e o teste
-- teste-ate-fevereiro-2027.test.tsx confere que este arquivo traz as duas datas da constante.
--
-- O QUE FAZ: CREATE OR REPLACE, MESMA ASSINATURA, das duas funcoes que gravam a marca. Os corpos sao os de antes, byte a byte, salvo as linhas
-- do v_teste (e o comentario ao lado delas):
--   1. estoque_registrar_nota_com_financeiro(uuid, uuid, jsonb, jsonb): o corpo da 20261229000002 (md5 do prosrc 94f37fe43d49ffa0a1a1c3e54021e303);
--   2. credito_registrar_documento(uuid, uuid, uuid, jsonb): o corpo da 20261228000003 (md5 do prosrc 0ca6574ba701ac2741ee23e414b877c5), nos
--      dois pontos (a nota de material vinculada e o documento novo).
--   3. o COMMENT da tabela credito_lancamento passa a dizer o periodo do teste.
-- O gatilho credito_acompanha_a_baixa NAO muda: ele nao le nem escreve ano_teste (so status e competencia). A credito_registrar_documento_com_xml
-- chama a credito_registrar_documento e herda a regra.
--
-- ==> NAO GRAVA DADO DE CONTA. Nenhum UPDATE, INSERT ou DELETE de dado; os lancamentos ja gravados NAO sao regravados (fato historico:
--     fato-vs-referencia.md). Medido em producao em 30/12/2026, REST so leitura: credito_lancamento 0 linhas, estoque_nota 0, documento_fiscal 0
--     (nenhum lancamento teria data em 2027).
-- ==> PRESSUPOE a 20261228000002, a 20261228000003 e a 20261229000002.
--
-- GUARDA (aborta, nada e alterado): falta uma tabela ou funcao pressuposta; o corpo de alguma das duas funcoes nao e o anterior nem o desta
-- (md5 do prosrc).
-- VERIFICACAO (aborta): o md5 dos dois corpos novos, SECURITY INVOKER, o search_path, o EXECUTE so do service_role, e nenhuma extract(year no
-- corpo das duas.

BEGIN;

DO $guarda$
DECLARE v_falta text; v_md5 text;
BEGIN
  SELECT string_agg(t, ', ') INTO v_falta
    FROM unnest(ARRAY['public.credito_lancamento', 'public.estoque_nota', 'public.estoque_nota_financeiro', 'public.documento_fiscal', 'public.despesa_documento', 'public.nota_fiscal_xml']) t
   WHERE to_regclass(t) IS NULL;
  IF v_falta IS NOT NULL THEN RAISE EXCEPTION 'guarda: falta(m) % no banco. Nada foi alterado.', v_falta; END IF;
  SELECT string_agg(f, ', ') INTO v_falta
    FROM unnest(ARRAY['public.estoque_registrar_nota_com_financeiro(uuid,uuid,jsonb,jsonb)', 'public.credito_registrar_documento(uuid,uuid,uuid,jsonb)']) f
   WHERE to_regprocedure(f) IS NULL;
  IF v_falta IS NOT NULL THEN RAISE EXCEPTION 'guarda: falta(m) a(s) funcao(oes) % no banco. Nada foi alterado.', v_falta; END IF;
  SELECT md5(prosrc) INTO v_md5 FROM pg_proc WHERE oid = 'public.estoque_registrar_nota_com_financeiro(uuid,uuid,jsonb,jsonb)'::regprocedure;
  IF v_md5 NOT IN ('94f37fe43d49ffa0a1a1c3e54021e303', '7cf6d68fba26f20763a0f69e5a31db25') THEN
    RAISE EXCEPTION 'guarda: o corpo da estoque_registrar_nota_com_financeiro (md5 %) nao e o da 20261229000002 nem o desta migracao. Nada foi alterado.', v_md5;
  END IF;
  SELECT md5(prosrc) INTO v_md5 FROM pg_proc WHERE oid = 'public.credito_registrar_documento(uuid,uuid,uuid,jsonb)'::regprocedure;
  IF v_md5 NOT IN ('0ca6574ba701ac2741ee23e414b877c5', 'b45aa316cb040400481ddb1997af6420') THEN
    RAISE EXCEPTION 'guarda: o corpo da credito_registrar_documento (md5 %) nao e o da 20261228000003 nem o desta migracao. Nada foi alterado.', v_md5;
  END IF;
END
$guarda$;

-- 1. O aceite da nota: o corpo da 20261229000002, com o v_teste por intervalo
CREATE OR REPLACE FUNCTION public.estoque_registrar_nota_com_financeiro(p_tenant uuid, p_por uuid, p_nota jsonb, p_financeiro jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $fn$
DECLARE
  v_modo text := p_financeiro ->> 'modo'; v_r jsonb; v_nota uuid; v_total numeric; v_valor_nota numeric; v_soma numeric; v_n int;
  v_serie uuid := gen_random_uuid(); v_p record; v_lancamento uuid; v_data_entrada date; v_teste boolean; v_ja text; v_existente record;
  v_valor_parcela numeric; v_status text; v_competencia date; v_criadas int := 0;
  v_cbs numeric := (p_nota #>> '{destacados,cbs}')::numeric; v_ibs numeric := (p_nota #>> '{destacados,ibs}')::numeric;
  v_is numeric := (p_nota #>> '{destacados,is}')::numeric; v_acum_cbs numeric := 0; v_acum_ibs numeric := 0; v_fatia numeric;
  -- (20261229000002) os totais destacados da nota (ICMSTot) e o arquivo XML
  v_prod numeric := (p_nota #>> '{destacados,produtos}')::numeric; v_icms_d numeric := (p_nota #>> '{destacados,icms}')::numeric;
  v_pis_d numeric := (p_nota #>> '{destacados,pis}')::numeric; v_cofins_d numeric := (p_nota #>> '{destacados,cofins}')::numeric;
  v_ipi_d numeric := (p_nota #>> '{destacados,ipi}')::numeric; v_xml text := p_nota ->> 'xml';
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
  -- (20261229000002) O ARQUIVO XML, guardado na MESMA transacao: o hash do arquivo tem de ser o gravado na nota, e a chave tem de estar nele
  IF v_xml IS NOT NULL THEN
    IF (p_nota ->> 'origem') IS DISTINCT FROM 'XML' THEN
      RAISE EXCEPTION 'so a nota que entrou pelo XML guarda o arquivo' USING ERRCODE = '22023';
    END IF;
    IF encode(sha256(convert_to(v_xml, 'UTF8')), 'hex') IS DISTINCT FROM (p_nota ->> 'xml_sha256') THEN
      RAISE EXCEPTION 'o arquivo XML nao confere com o hash da nota (%)', coalesce(p_nota ->> 'xml_sha256', 'nenhum') USING ERRCODE = '22023';
    END IF;
    IF strpos(v_xml, p_nota ->> 'chave') = 0 THEN
      RAISE EXCEPTION 'o arquivo XML nao traz a chave % da nota', p_nota ->> 'chave' USING ERRCODE = '22023';
    END IF;
    INSERT INTO nota_fiscal_xml (tenant_id, estoque_nota_id, chave, sha256, conteudo, bytes, origem, criado_por)
      VALUES (p_tenant, v_nota, p_nota ->> 'chave', p_nota ->> 'xml_sha256', v_xml, octet_length(convert_to(v_xml, 'UTF8')), 'ACEITE_DO_ESTOQUE', p_por);
  END IF;
  -- o CBS e o IBS sao teste de 01/01/2026 a 28/02/2027 (LC 214/2025; Nota Conjunta RFB/CGIBS de 23/12/2026; 20261231000600): gravados, sem efeito
  SELECT data_entrada, emitida_em >= date '2026-01-01' AND emitida_em < date '2027-03-01' INTO v_data_entrada, v_teste FROM estoque_nota WHERE id = v_nota AND tenant_id = p_tenant;

  -- o credito da ENTRADA: ICMS, PIS, COFINS e IPI, a soma dos lotes da nota (calculados pela matriz), apropriados na data de entrada
  INSERT INTO credito_lancamento (tenant_id, tributo, valor, momento, status, competencia, ano_teste, documento_tipo, estoque_nota_id)
    SELECT p_tenant, t.tributo, t.valor, 'ENTRADA', 'APROPRIADO', v_data_entrada, false, 'NFE', v_nota
      FROM (SELECT 'ICMS' AS tributo, sum(credito_icms) AS valor FROM estoque_lote WHERE nota_id = v_nota
            UNION ALL SELECT 'PIS', sum(credito_pis) FROM estoque_lote WHERE nota_id = v_nota
            UNION ALL SELECT 'COFINS', sum(credito_cofins) FROM estoque_lote WHERE nota_id = v_nota
            UNION ALL SELECT 'IPI', sum(credito_ipi) FROM estoque_lote WHERE nota_id = v_nota) t
     WHERE t.valor > 0;

  IF v_modo = 'SEM_FINANCEIRO' THEN
    INSERT INTO estoque_nota_financeiro (nota_id, tenant_id, modo, motivo, cbs_destacado, ibs_destacado, is_destacado, produtos_destacado, icms_destacado,
                                         pis_destacado, cofins_destacado, ipi_destacado, criado_por)
      VALUES (v_nota, p_tenant, 'SEM_FINANCEIRO', btrim(p_financeiro ->> 'motivo'), v_cbs, v_ibs, v_is, v_prod, v_icms_d, v_pis_d, v_cofins_d, v_ipi_d, p_por);
    RETURN v_r || jsonb_build_object('financeiro', 'SEM_FINANCEIRO', 'contas', 0, 'xml_guardado', v_xml IS NOT NULL);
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

  INSERT INTO estoque_nota_financeiro (nota_id, tenant_id, modo, valor_a_pagar, forma, grupo, categoria, parcelas, cbs_destacado, ibs_destacado, is_destacado,
                                       produtos_destacado, icms_destacado, pis_destacado, cofins_destacado, ipi_destacado, criado_por)
    VALUES (v_nota, p_tenant, 'CONTAS_A_PAGAR', v_total, p_financeiro ->> 'forma', p_financeiro ->> 'grupo', p_financeiro ->> 'categoria', v_n, v_cbs, v_ibs, v_is,
            v_prod, v_icms_d, v_pis_d, v_cofins_d, v_ipi_d, p_por);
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
  RETURN v_r || jsonb_build_object('financeiro', 'CONTAS_A_PAGAR', 'contas', v_criadas, 'vinculadas', v_n - v_criadas, 'serie', v_serie, 'xml_guardado', v_xml IS NOT NULL);
END
$fn$;

REVOKE ALL ON FUNCTION public.estoque_registrar_nota_com_financeiro(uuid, uuid, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.estoque_registrar_nota_com_financeiro(uuid, uuid, jsonb, jsonb) TO service_role;

-- 2. A secao Creditos da conta: o corpo da 20261228000003, com o v_teste por intervalo nos dois pontos
CREATE OR REPLACE FUNCTION public.credito_registrar_documento(p_tenant uuid, p_por uuid, p_conta uuid, p_doc jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $fn$
DECLARE
  v_conta record; v_ids uuid[]; v_valores numeric[]; v_pagas date[]; v_soma numeric; v_n int; v_i int; v_ja text; v_doc uuid; v_nota record;
  v_fin record; v_tipo text; v_entrada date; v_teste boolean; v_tributo text; v_valor numeric; v_destacado numeric; v_acum numeric; v_fatia numeric;
  v_status text; v_creditos jsonb := coalesce(p_doc -> 'creditos', '{}'::jsonb); v_gravados int := 0; v_cnpj text; v_serie text; v_numero text; v_tipo_livro text;
BEGIN
  -- a conta: despesa ativa, sem estorno, desta empresa; a serie inteira (as parcelas ativas do mesmo grupo), travada ate o fim
  SELECT id, installment_group_id INTO v_conta FROM cash_entries
   WHERE id = p_conta AND tenant_id = p_tenant AND type = 'EXPENSE' AND is_active IS NOT FALSE AND reversed_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'o lancamento % nao e uma despesa ativa e sem estorno desta empresa', p_conta USING ERRCODE = '22023';
  END IF;
  SELECT array_agg(id ORDER BY installment_number NULLS LAST, due_date, id), array_agg(amount ORDER BY installment_number NULLS LAST, due_date, id),
         array_agg(CASE WHEN reversed_at IS NULL THEN paid_date END ORDER BY installment_number NULLS LAST, due_date, id), sum(amount), count(*)
    INTO v_ids, v_valores, v_pagas, v_soma, v_n
    FROM (SELECT * FROM cash_entries
           WHERE tenant_id = p_tenant AND type = 'EXPENSE' AND is_active IS NOT FALSE
             AND (id = p_conta OR (v_conta.installment_group_id IS NOT NULL AND installment_group_id = v_conta.installment_group_id))
           FOR UPDATE) s;

  -- uma conta, um documento: nenhuma parcela da serie pode ja ter documento (nota de compra antiga, parcela de nota, ou ligacao)
  SELECT string_agg(DISTINCT id::text, ', ') INTO v_ja FROM cash_entries WHERE id = ANY (v_ids) AND purchase_invoice_id IS NOT NULL;
  IF v_ja IS NOT NULL THEN
    RAISE EXCEPTION 'a conta ja tem os creditos na nota de compra do Fluxo de Caixa (Fiscal > Creditos), no lancamento %: o credito nao e gravado duas vezes', v_ja USING ERRCODE = '23505';
  END IF;
  -- o credito que o bloco fiscal antigo gravou na propria conta (valor_*, o que a DRE le) tambem e nota antiga: fica onde esta
  SELECT string_agg(DISTINCT id::text, ', ') INTO v_ja FROM cash_entries WHERE id = ANY (v_ids)
     AND (coalesce(valor_icms, 0) <> 0 OR coalesce(valor_pis, 0) <> 0 OR coalesce(valor_cofins, 0) <> 0 OR coalesce(valor_ipi, 0) <> 0
          OR coalesce(valor_cbs, 0) <> 0 OR coalesce(valor_ibs, 0) <> 0);
  IF v_ja IS NOT NULL THEN
    RAISE EXCEPTION 'a conta ja tem os creditos do bloco fiscal antigo do Fluxo de Caixa, no lancamento %: o credito nao e gravado duas vezes', v_ja USING ERRCODE = '23505';
  END IF;
  SELECT 'NF ' || n.numero || '-' || n.serie INTO v_ja FROM estoque_nota_parcela p JOIN estoque_nota n ON n.id = p.nota_id WHERE p.cash_entry_id = ANY (v_ids) LIMIT 1;
  IF v_ja IS NOT NULL THEN
    RAISE EXCEPTION 'a conta ja e parcela da % (o documento e os creditos vem dela)', v_ja USING ERRCODE = '23505';
  END IF;
  IF EXISTS (SELECT 1 FROM despesa_documento WHERE cash_entry_id = ANY (v_ids)) THEN
    RAISE EXCEPTION 'a conta ja tem documento fiscal vinculado' USING ERRCODE = '23505';
  END IF;

  IF (p_doc ->> 'estoque_nota_id') IS NOT NULL THEN
    -- A NOTA DE MATERIAL JA IMPORTADA: so a aceita "sem financeiro" (a que gerou as contas a pagar ja tem as parcelas dela)
    IF v_creditos <> '{}'::jsonb THEN
      RAISE EXCEPTION 'os creditos da nota de material vem da propria nota (os lotes e os destacados): nao sao informados aqui' USING ERRCODE = '22023';
    END IF;
    SELECT n.id, n.numero, n.serie, n.emitida_em, n.valor_total INTO v_nota FROM estoque_nota n WHERE n.id = (p_doc ->> 'estoque_nota_id')::uuid AND n.tenant_id = p_tenant;
    IF NOT FOUND THEN RAISE EXCEPTION 'a nota % nao e desta empresa', p_doc ->> 'estoque_nota_id' USING ERRCODE = '22023'; END IF;
    SELECT modo, cbs_destacado, ibs_destacado INTO v_fin FROM estoque_nota_financeiro WHERE nota_id = v_nota.id AND tenant_id = p_tenant;
    IF v_fin.modo = 'CONTAS_A_PAGAR' THEN
      RAISE EXCEPTION 'a NF %-% ja gerou as contas a pagar dela no aceite: esta despesa seria a mesma conta duas vezes', v_nota.numero, v_nota.serie USING ERRCODE = '23505';
    END IF;
    IF EXISTS (SELECT 1 FROM despesa_documento WHERE estoque_nota_id = v_nota.id) THEN
      RAISE EXCEPTION 'a NF %-% ja esta vinculada a outra despesa', v_nota.numero, v_nota.serie USING ERRCODE = '23505';
    END IF;
    IF v_nota.valor_total IS NULL OR v_soma <> v_nota.valor_total THEN
      RAISE EXCEPTION 'a conta soma % e a NF %-% tem o total %: vincule a conta que paga a nota inteira', v_soma, v_nota.numero, v_nota.serie,
        coalesce(v_nota.valor_total::text, 'nao informado') USING ERRCODE = '22023';
    END IF;
    INSERT INTO despesa_documento (cash_entry_id, tenant_id, estoque_nota_id, criado_por) SELECT x, p_tenant, v_nota.id, p_por FROM unnest(v_ids) x;
    v_teste := v_nota.emitida_em >= date '2026-01-01' AND v_nota.emitida_em < date '2027-03-01';  -- teste ate 28/02/2027 (20261231000600)
    -- o CBS e o IBS destacados na nota, fatiados pelas parcelas da conta (o ICMS, o PIS, a COFINS e o IPI ja entraram com a nota)
    FOREACH v_tributo IN ARRAY ARRAY['CBS', 'IBS'] LOOP
      v_destacado := CASE WHEN v_tributo = 'CBS' THEN v_fin.cbs_destacado ELSE v_fin.ibs_destacado END; v_acum := 0;
      IF coalesce(v_destacado, 0) > 0 THEN
        FOR v_i IN 1 .. v_n LOOP
          v_fatia := CASE WHEN v_i = v_n THEN v_destacado - v_acum ELSE round(v_destacado * v_valores[v_i] / v_soma, 2) END; v_acum := v_acum + v_fatia;
          IF v_fatia > 0 THEN
            INSERT INTO credito_lancamento (tenant_id, tributo, valor, momento, status, competencia, ano_teste, cash_entry_id, documento_tipo, estoque_nota_id)
              VALUES (p_tenant, v_tributo, v_fatia, 'LIQUIDACAO', CASE WHEN v_pagas[v_i] IS NULL THEN 'A_APROPRIAR' ELSE 'APROPRIADO' END, v_pagas[v_i], v_teste,
                      v_ids[v_i], 'NFE', v_nota.id);
            v_gravados := v_gravados + 1;
          END IF;
        END LOOP;
      END IF;
    END LOOP;
    RETURN jsonb_build_object('lancamentos', v_n, 'creditos', v_gravados, 'estoque_nota_id', v_nota.id);
  END IF;

  -- O DOCUMENTO NOVO
  v_tipo := p_doc ->> 'tipo'; v_cnpj := nullif(p_doc ->> 'emitente_cnpj', ''); v_serie := nullif(p_doc ->> 'serie', ''); v_numero := nullif(p_doc ->> 'numero', '');
  -- no livro, o comprovante que nao e nota fiscal e OUTRO (a lista de documento_tipo e a da 20261228000002); o tipo exato fica no documento
  v_tipo_livro := CASE WHEN v_tipo IN ('NFE', 'NFSE', 'NF3E', 'NFCOM') THEN v_tipo ELSE 'OUTRO' END;
  v_entrada := (p_doc ->> 'data_entrada')::date;
  IF v_creditos ? 'IS' THEN
    RAISE EXCEPTION 'o IS (Imposto Seletivo) nao gera credito: e custo da despesa' USING ERRCODE = '22023';
  END IF;
  SELECT string_agg(k, ', ') INTO v_ja FROM jsonb_object_keys(v_creditos) k WHERE k NOT IN ('ICMS', 'PIS', 'COFINS', 'CBS', 'IBS');
  IF v_ja IS NOT NULL THEN RAISE EXCEPTION 'tributo(s) fora da secao de creditos: %', v_ja USING ERRCODE = '22023'; END IF;
  SELECT string_agg(k, ', ') INTO v_ja FROM jsonb_each_text(v_creditos) e(k, v)
   WHERE v !~ '^[0-9]{1,13}(\.[0-9]{1,2})?$' OR v::numeric <= 0 OR v::numeric > v_soma;
  IF v_ja IS NOT NULL THEN
    RAISE EXCEPTION 'o credito de % tem de ser positivo, em centavos e nao maior que a conta (%)', v_ja, v_soma USING ERRCODE = '22023';
  END IF;
  -- a NF-e que ja entrou pelo estoque e vinculada pela nota, nunca registrada de novo
  SELECT 'NF ' || n.numero || '-' || n.serie INTO v_ja FROM estoque_nota n JOIN estoque_fornecedor f ON f.id = n.fornecedor_id
   WHERE n.tenant_id = p_tenant AND ((p_doc ->> 'chave') IS NOT NULL AND n.chave = p_doc ->> 'chave'
      OR (v_tipo = 'NFE' AND f.cnpj = v_cnpj AND n.serie = coalesce(v_serie, '') AND n.numero = v_numero)) LIMIT 1;
  IF v_ja IS NOT NULL THEN
    RAISE EXCEPTION 'o documento ja entrou pelo estoque como a %: vincule a conta a essa nota', v_ja USING ERRCODE = '23505';
  END IF;
  -- o MESMO documento nao gera credito duas vezes: a recusa nomeada antes dos indices unicos (pela chave; ou por tipo + CNPJ + serie + numero,
  -- quando ha CNPJ e numero: o comprovante sem eles nao e recusado aqui, e o aviso de possivel duplicidade e da tela)
  SELECT d.tipo || ' ' || d.numero || coalesce('-' || d.serie, '') || ' do emitente ' || d.emitente_cnpj INTO v_ja FROM documento_fiscal d
   WHERE d.tenant_id = p_tenant AND (((p_doc ->> 'chave') IS NOT NULL AND d.chave = p_doc ->> 'chave')
      OR (v_numero IS NOT NULL AND v_cnpj IS NOT NULL AND d.tipo = v_tipo AND d.emitente_cnpj = v_cnpj AND coalesce(d.serie, '') = coalesce(v_serie, '')
          AND d.numero = v_numero)) LIMIT 1;
  IF v_ja IS NOT NULL THEN
    RAISE EXCEPTION 'documento ja registrado: % (os creditos dele ja estao no livro; o mesmo documento nao gera credito duas vezes)', v_ja USING ERRCODE = '23505';
  END IF;
  INSERT INTO documento_fiscal (tenant_id, tipo, chave, numero, serie, emitente_cnpj, emitente_nome, emitida_em, data_entrada, valor_total, destinacao, origem,
                                anexo_path, anexo_nome, criado_por)
    VALUES (p_tenant, v_tipo, p_doc ->> 'chave', v_numero, v_serie, v_cnpj, nullif(btrim(p_doc ->> 'emitente_nome'), ''), (p_doc ->> 'emitida_em')::date, v_entrada,
            (p_doc ->> 'valor_total')::numeric, p_doc ->> 'destinacao', p_doc ->> 'origem', p_doc ->> 'anexo_path', p_doc ->> 'anexo_nome', p_por)
    RETURNING id INTO v_doc;
  INSERT INTO despesa_documento (cash_entry_id, tenant_id, documento_id, criado_por) SELECT x, p_tenant, v_doc, p_por FROM unnest(v_ids) x;

  -- ICMS, PIS e COFINS: na ENTRADA, apropriados na data de entrada do documento (o credito e do documento; a primeira parcela o carrega)
  INSERT INTO credito_lancamento (tenant_id, tributo, valor, momento, status, competencia, ano_teste, cash_entry_id, documento_tipo, documento_id)
    SELECT p_tenant, t, (v_creditos ->> t)::numeric, 'ENTRADA', 'APROPRIADO', v_entrada, false, v_ids[1], v_tipo_livro, v_doc
      FROM unnest(ARRAY['ICMS', 'PIS', 'COFINS']) t WHERE v_creditos ? t;
  GET DIAGNOSTICS v_i = ROW_COUNT; v_gravados := v_i;
  -- CBS e IBS: na LIQUIDACAO de cada parcela, a fatia proporcional ao valor dela (a ultima leva a sobra); teste de 01/01/2026 a 28/02/2027
  v_teste := (p_doc ->> 'emitida_em')::date >= date '2026-01-01' AND (p_doc ->> 'emitida_em')::date < date '2027-03-01';
  FOREACH v_tributo IN ARRAY ARRAY['CBS', 'IBS'] LOOP
    IF v_creditos ? v_tributo THEN
      v_valor := (v_creditos ->> v_tributo)::numeric; v_acum := 0;
      FOR v_i IN 1 .. v_n LOOP
        v_fatia := CASE WHEN v_i = v_n THEN v_valor - v_acum ELSE round(v_valor * v_valores[v_i] / v_soma, 2) END; v_acum := v_acum + v_fatia;
        IF v_fatia > 0 THEN
          v_status := CASE WHEN v_pagas[v_i] IS NULL THEN 'A_APROPRIAR' ELSE 'APROPRIADO' END;
          INSERT INTO credito_lancamento (tenant_id, tributo, valor, momento, status, competencia, ano_teste, cash_entry_id, documento_tipo, documento_id)
            VALUES (p_tenant, v_tributo, v_fatia, 'LIQUIDACAO', v_status, v_pagas[v_i], v_teste, v_ids[v_i], v_tipo_livro, v_doc);
          v_gravados := v_gravados + 1;
        END IF;
      END LOOP;
    END IF;
  END LOOP;
  RETURN jsonb_build_object('lancamentos', v_n, 'creditos', v_gravados, 'documento_id', v_doc);
END
$fn$;

REVOKE ALL ON FUNCTION public.credito_registrar_documento(uuid, uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.credito_registrar_documento(uuid, uuid, uuid, jsonb) TO service_role;

-- 3. O livro diz o periodo do teste
COMMENT ON TABLE public.credito_lancamento IS
  'O livro de créditos por momento (dono do produto, 28/12/2026). Genérico: a origem é a conta a pagar (cash_entry_id); o documento fiscal é opcional (estoque_nota_id na NF-e de material). ICMS, PIS, COFINS e IPI na ENTRADA (apropriados na data de entrada); CBS e IBS na LIQUIDAÇÃO de cada conta (a apropriar até a baixa; apropriados na data do pagamento). ano_teste = CBS e IBS de documento emitido de 01/01/2026 a 28/02/2027 (Nota Conjunta RFB/CGIBS de 23/12/2026; 20261231000600), sem efeito. O IS não credita.';

DO $verifica$
DECLARE v_f text; v_txt text;
BEGIN
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid = 'public.estoque_registrar_nota_com_financeiro(uuid,uuid,jsonb,jsonb)'::regprocedure) <> '7cf6d68fba26f20763a0f69e5a31db25' THEN
    RAISE EXCEPTION 'verificacao 1: o corpo da estoque_registrar_nota_com_financeiro nao e o desta migracao.';
  END IF;
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid = 'public.credito_registrar_documento(uuid,uuid,uuid,jsonb)'::regprocedure) <> 'b45aa316cb040400481ddb1997af6420' THEN
    RAISE EXCEPTION 'verificacao 2: o corpo da credito_registrar_documento nao e o desta migracao.';
  END IF;
  FOREACH v_f IN ARRAY ARRAY['public.estoque_registrar_nota_com_financeiro(uuid,uuid,jsonb,jsonb)', 'public.credito_registrar_documento(uuid,uuid,uuid,jsonb)'] LOOP
    IF (SELECT prosecdef FROM pg_proc WHERE oid = v_f::regprocedure) THEN RAISE EXCEPTION 'verificacao 3: a % ficou SECURITY DEFINER.', v_f; END IF;
    IF (SELECT array_to_string(proconfig, ',') FROM pg_proc WHERE oid = v_f::regprocedure) IS DISTINCT FROM 'search_path=public, pg_temp' THEN
      RAISE EXCEPTION 'verificacao 4: o search_path da % e outro.', v_f;
    END IF;
    SELECT string_agg(r, ', ' ORDER BY r) INTO v_txt FROM unnest(ARRAY['PUBLIC', 'anon', 'authenticated', 'service_role']) r
     WHERE CASE WHEN r = 'PUBLIC' THEN EXISTS (SELECT 1 FROM pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a WHERE p.oid = v_f::regprocedure AND a.grantee = 0 AND a.privilege_type = 'EXECUTE')
               ELSE has_function_privilege(r, v_f, 'EXECUTE') END;
    IF v_txt IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'verificacao 5: o EXECUTE da % e de: %.', v_f, v_txt; END IF;
    IF (SELECT prosrc ~* 'extract\s*\(\s*year' FROM pg_proc WHERE oid = v_f::regprocedure) THEN RAISE EXCEPTION 'verificacao 6: a % ainda tem a regra do ano.', v_f; END IF;
  END LOOP;
END
$verifica$;

NOTIFY pgrst, 'reload schema';

COMMIT;
