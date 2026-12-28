-- Os casos do harness da 20261228000003, sobre a base com a migracao aplicada DUAS vezes. Cada caso: NOTICE 'ok: ...' ou EXCEPTION 'FALHOU ...'.
-- A funcao roda como o service_role (quem a chama em producao e a rota, pelo supabaseAdmin). Documentos, emitentes e notas ficticios.

\set DP '''20e08592-f957-4e72-b7eb-251387e34eb9'''
-- as despesas do Fluxo de Caixa (lancadas a mao, como a tela faz): a conta de luz em 2 parcelas, uma despesa sem documento ja paga, ...
INSERT INTO public.cash_entries (id, tenant_id, type, amount, due_date, paid_date, description, origin_type, installment_group_id, installment_number, installment_total, is_active, purchase_invoice_id) VALUES
 ('10000000-0000-0000-0000-000000000001', :DP, 'EXPENSE', 150, '2027-01-10', NULL, 'Energia — conta de dezembro (1/2)', 'MANUAL', '9a000000-0000-0000-0000-000000000001', 1, 2, true, NULL),
 ('10000000-0000-0000-0000-000000000002', :DP, 'EXPENSE', 150, '2027-02-10', NULL, 'Energia — conta de dezembro (2/2)', 'MANUAL', '9a000000-0000-0000-0000-000000000001', 2, 2, true, NULL),
 ('10000000-0000-0000-0000-000000000003', :DP, 'EXPENSE', 99.9, '2026-12-15', '2026-12-15', 'Marketing — anúncio', 'MANUAL', NULL, NULL, NULL, true, NULL),
 ('10000000-0000-0000-0000-000000000004', :DP, 'EXPENSE', 80, '2027-01-05', NULL, 'Internet — janeiro', 'MANUAL', NULL, NULL, NULL, true, NULL),
 ('10000000-0000-0000-0000-000000000005', :DP, 'EXPENSE', 80, '2027-01-06', NULL, 'Internet — janeiro (de novo)', 'MANUAL', NULL, NULL, NULL, true, NULL),
 ('10000000-0000-0000-0000-000000000006', :DP, 'EXPENSE', 250, '2026-12-20', '2026-12-20', 'Ferragens (1/2)', 'MANUAL', '9a000000-0000-0000-0000-000000000006', 1, 2, true, NULL),
 ('10000000-0000-0000-0000-000000000007', :DP, 'EXPENSE', 250, '2027-01-20', NULL, 'Ferragens (2/2)', 'MANUAL', '9a000000-0000-0000-0000-000000000006', 2, 2, true, NULL),
 ('10000000-0000-0000-0000-000000000008', :DP, 'EXPENSE', 500, '2026-12-21', NULL, 'Ferragens de novo', 'MANUAL', NULL, NULL, NULL, true, NULL),
 ('10000000-0000-0000-0000-000000000009', :DP, 'EXPENSE', 300, '2026-12-22', NULL, 'Vidro (parcial)', 'MANUAL', NULL, NULL, NULL, true, NULL),
 ('10000000-0000-0000-0000-000000000010', :DP, 'EXPENSE', 120, '2026-12-23', NULL, 'Compra com nota antiga', 'MANUAL', NULL, NULL, NULL, true, 'fa000000-0000-0000-0000-000000000001'),
 ('10000000-0000-0000-0000-000000000011', '14363adf-857e-48fe-9b18-1bceb7856ee9', 'EXPENSE', 40, '2026-12-23', NULL, 'Outra empresa', 'MANUAL', NULL, NULL, NULL, true, NULL),
 ('10000000-0000-0000-0000-000000000012', :DP, 'INCOME', 40, '2026-12-23', NULL, 'Uma receita', 'MANUAL', NULL, NULL, NULL, true, NULL),
 ('10000000-0000-0000-0000-000000000013', '14363adf-857e-48fe-9b18-1bceb7856ee9', 'EXPENSE', 80, '2027-01-05', NULL, 'Internet da outra empresa', 'MANUAL', NULL, NULL, NULL, true, NULL);

-- os comprovantes que nao sao nota fiscal (dono do produto, 28/12/2026): a conta de agua, dois boletos iguais de manutencao, um servico sem
-- numero; e a compra com o credito no BLOCO FISCAL ANTIGO (valor_icms na propria conta, sem purchase_invoices: o que a DRE le)
INSERT INTO public.cash_entries (id, tenant_id, type, amount, due_date, paid_date, description, origin_type, is_active, expense_group, valor_icms, valor_pis) VALUES
 ('10000000-0000-0000-0000-000000000014', :DP, 'EXPENSE', 180, '2026-12-28', NULL, 'Agua — dezembro', 'MANUAL', true, 'DESPESA_FIXA', NULL, NULL),
 ('10000000-0000-0000-0000-000000000015', :DP, 'EXPENSE', 350, '2026-12-27', NULL, 'Manutencao do ar — boleto', 'MANUAL', true, 'DESPESA_FIXA', NULL, NULL),
 ('10000000-0000-0000-0000-000000000016', :DP, 'EXPENSE', 350, '2026-12-27', NULL, 'Manutencao do ar — boleto (de novo)', 'MANUAL', true, 'DESPESA_FIXA', NULL, NULL),
 ('10000000-0000-0000-0000-000000000017', :DP, 'EXPENSE', 90, '2026-12-26', NULL, 'Servico sem numero', 'MANUAL', true, 'DESPESA_FIXA', NULL, NULL),
 ('10000000-0000-0000-0000-000000000018', :DP, 'EXPENSE', 600, '2026-12-10', '2026-12-10', 'Perfis — bloco fiscal antigo', 'MANUAL', true, 'CUSTO_PRODUTOS', 72, 0),
 ('10000000-0000-0000-0000-000000000019', :DP, 'EXPENSE', 610, '2026-12-11', '2026-12-11', 'Perfis — bloco antigo com zeros', 'MANUAL', true, 'CUSTO_PRODUTOS', 0, 0);

CREATE TABLE public.h_doc (nome text PRIMARY KEY, j jsonb NOT NULL);
GRANT SELECT ON public.h_doc TO service_role, authenticated;
INSERT INTO public.h_doc VALUES
 ('LUZ', '{"tipo":"NF3E","chave":null,"numero":"778899","serie":"1","emitente_cnpj":"44444444000191","emitente_nome":"Energia Ficticia SA","emitida_em":"2026-12-05",
   "data_entrada":"2026-12-06","valor_total":300,"destinacao":"USO_CONSUMO","origem":"MANUAL","creditos":{"ICMS":30,"CBS":10,"IBS":20.01}}'),
 ('LUZ_DE_NOVO', '{"tipo":"NF3E","chave":null,"numero":"778899","serie":"1","emitente_cnpj":"44444444000191","emitente_nome":"Energia Ficticia SA","emitida_em":"2026-12-05",
   "data_entrada":"2026-12-06","valor_total":300,"destinacao":"USO_CONSUMO","origem":"MANUAL","creditos":{"CBS":1}}'),
 ('NET', '{"tipo":"NFCOM","chave":"35270155555555000191620010000000011000000010","numero":"1","serie":"1","emitente_cnpj":"55555555000191","emitente_nome":"Telecom Ficticia",
   "emitida_em":"2027-01-02","data_entrada":"2027-01-02","valor_total":80,"destinacao":"USO_CONSUMO","origem":"XML","creditos":{"CBS":2}}'),
 ('NET_MESMA_CHAVE', '{"tipo":"NFCOM","chave":"35270155555555000191620010000000011000000010","numero":"2","serie":"1","emitente_cnpj":"55555555000191","emitente_nome":"Telecom Ficticia",
   "emitida_em":"2027-01-02","data_entrada":"2027-01-02","valor_total":80,"destinacao":"USO_CONSUMO","origem":"XML","creditos":{"CBS":2}}'),
 ('COM_IS', '{"tipo":"OUTRO","chave":null,"numero":"9","serie":null,"emitente_cnpj":"66666666000191","emitida_em":"2026-12-01","data_entrada":"2026-12-01",
   "valor_total":null,"destinacao":"USO_CONSUMO","origem":"MANUAL","creditos":{"IS":1}}'),
 ('COM_IPI', '{"tipo":"OUTRO","chave":null,"numero":"9","serie":null,"emitente_cnpj":"66666666000191","emitida_em":"2026-12-01","data_entrada":"2026-12-01",
   "valor_total":null,"destinacao":"USO_CONSUMO","origem":"MANUAL","creditos":{"IPI":1}}'),
 ('DEMAIS', '{"tipo":"OUTRO","chave":null,"numero":"9","serie":null,"emitente_cnpj":"66666666000191","emitida_em":"2026-12-01","data_entrada":"2026-12-01",
   "valor_total":null,"destinacao":"USO_CONSUMO","origem":"MANUAL","creditos":{"CBS":99.91}}'),
 ('MEIO_CENTAVO', '{"tipo":"OUTRO","chave":null,"numero":"9","serie":null,"emitente_cnpj":"66666666000191","emitida_em":"2026-12-01","data_entrada":"2026-12-01",
   "valor_total":null,"destinacao":"USO_CONSUMO","origem":"MANUAL","creditos":{"CBS":1.005}}'),
 ('ANUNCIO', '{"tipo":"NFSE","chave":null,"numero":"321","serie":null,"emitente_cnpj":"66666666000191","emitente_nome":"Agencia Ficticia","emitida_em":"2026-12-10",
   "data_entrada":"2026-12-10","valor_total":99.9,"destinacao":"USO_CONSUMO","origem":"MANUAL","creditos":{"CBS":1.5}}'),
 ('NFE_DO_ESTOQUE', '{"tipo":"NFE","chave":"35261277777777000191550010000007001000007000","numero":"700","serie":"1","emitente_cnpj":"77777777000191","emitida_em":"2026-12-01",
   "data_entrada":"2026-12-01","valor_total":100,"destinacao":"INSUMO","origem":"XML","creditos":{"ICMS":12}}'),
 ('AGUA_FATURA', '{"tipo":"FATURA","chave":null,"numero":null,"serie":null,"emitente_cnpj":null,"emitente_nome":"Saneamento Ficticio","emitida_em":"2026-12-03",
   "data_entrada":"2026-12-04","valor_total":180,"destinacao":"USO_CONSUMO","origem":"MANUAL","creditos":{"PIS":2.97,"CBS":1.8}}'),
 ('BOLETO_SEM_CNPJ', '{"tipo":"BOLETO","chave":null,"numero":null,"serie":null,"emitente_cnpj":null,"emitente_nome":"Manutencao Ficticia","emitida_em":"2026-12-20",
   "data_entrada":"2026-12-20","valor_total":350,"destinacao":"USO_CONSUMO","origem":"MANUAL","creditos":{"COFINS":5.25}}'),
 ('NFSE_SEM_NUMERO', '{"tipo":"NFSE","chave":null,"numero":null,"serie":null,"emitente_cnpj":"66666666000191","emitida_em":"2026-12-20","data_entrada":"2026-12-20",
   "valor_total":90,"destinacao":"USO_CONSUMO","origem":"MANUAL","creditos":{"CBS":1}}'),
 ('NF3E_SEM_CNPJ', '{"tipo":"NF3E","chave":null,"numero":"5","serie":null,"emitente_cnpj":null,"emitida_em":"2026-12-20","data_entrada":"2026-12-20",
   "valor_total":90,"destinacao":"USO_CONSUMO","origem":"MANUAL","creditos":{"CBS":1}}'),
 ('QUALQUER', '{"tipo":"OUTRO","chave":null,"numero":"55","serie":null,"emitente_cnpj":"66666666000191","emitida_em":"2026-12-01","data_entrada":"2026-12-01",
   "valor_total":null,"destinacao":"USO_CONSUMO","origem":"MANUAL","creditos":{}}');

-- as notas de material: N1 aceita com as contas a pagar; N2 e N3 aceitas "sem financeiro" (o pagamento ja estava no caixa)
CREATE TABLE public.h_nota (nome text PRIMARY KEY, j jsonb NOT NULL, f jsonb NOT NULL);
GRANT SELECT ON public.h_nota TO service_role;
INSERT INTO public.h_nota VALUES
 ('N1', '{"origem":"XML","chave":"35261277777777000191550010000007001000007000","numero":"700","serie":"1","emitida_em":"2026-12-01","data_entrada":"2026-12-01",
   "assinatura":"NAO_VERIFICADA","xml_sha256":"eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee","regime":"LUCRO_REAL","segmento":"INDUSTRIALIZACAO","valor_total":100,
   "fornecedor":{"cnpj":"77777777000191","razao_social":"Perfis Ficticios Ltda","uf":"SP"},
   "itens":[{"nota_item":1,"codigo_fornecedor":"P-1","unidade_comercial":"UN","fator_conversao":1,"quantidade_comercial":1,"quantidade":1,
             "custo_unitario":100,"valor_bruto":100,"credito_icms":0,"credito_pis":0,"credito_cofins":0,"credito_ipi":0,"nao_recuperavel":0,"valor_liquido":100,
             "ligacao":{"novo":{"descricao":"PERFIL N1","ncm":null,"unidade_estoque":"UN","codigo_ligado":null}}}]}',
  '{"modo":"CONTAS_A_PAGAR","valor_a_pagar":100,"forma":"PIX","grupo":"CUSTO_PRODUTOS","categoria":"Matéria Prima - Base dos produtos","parcelas":[
    {"numero":1,"vencimento":"2027-01-04","valor":100,"duplicata":null,"descricao":"NF 700-1 (1/1) · Perfis Ficticios Ltda"}]}'),
 ('N2', '{"origem":"MANUAL","chave":null,"numero":"800","serie":"1","emitida_em":"2026-12-18","data_entrada":"2026-12-18",
   "assinatura":"SEM_XML","xml_sha256":null,"regime":"LUCRO_REAL","segmento":"INDUSTRIALIZACAO","valor_total":500,"destacados":{"cbs":9,"ibs":1,"is":null},
   "fornecedor":{"cnpj":"88888888000191","razao_social":"Ferragens de Papel Ltda","uf":"MG"},
   "itens":[{"nota_item":1,"codigo_fornecedor":"F-1","unidade_comercial":"UN","fator_conversao":1,"quantidade_comercial":5,"quantidade":5,
             "custo_unitario":100,"valor_bruto":500,"credito_icms":0,"credito_pis":0,"credito_cofins":0,"credito_ipi":0,"nao_recuperavel":0,"valor_liquido":500,
             "ligacao":{"novo":{"descricao":"FERRAGEM N2","ncm":null,"unidade_estoque":"UN","codigo_ligado":null}}}]}',
  '{"modo":"SEM_FINANCEIRO","motivo":"o pagamento ja estava lancado no caixa"}'),
 ('N3', '{"origem":"MANUAL","chave":null,"numero":"801","serie":"1","emitida_em":"2026-12-18","data_entrada":"2026-12-18",
   "assinatura":"SEM_XML","xml_sha256":null,"regime":"LUCRO_REAL","segmento":"INDUSTRIALIZACAO","valor_total":400,"destacados":{"cbs":3,"ibs":null,"is":null},
   "fornecedor":{"cnpj":"88888888000191","razao_social":"Ferragens de Papel Ltda","uf":"MG"},
   "itens":[{"nota_item":1,"codigo_fornecedor":"F-2","unidade_comercial":"UN","fator_conversao":1,"quantidade_comercial":4,"quantidade":4,
             "custo_unitario":100,"valor_bruto":400,"credito_icms":0,"credito_pis":0,"credito_cofins":0,"credito_ipi":0,"nao_recuperavel":0,"valor_liquido":400,
             "ligacao":{"novo":{"descricao":"FERRAGEM N3","ncm":null,"unidade_estoque":"UN","codigo_ligado":null}}}]}',
  '{"modo":"SEM_FINANCEIRO","motivo":"o pagamento ja estava lancado no caixa"}');

SET ROLE service_role;
DO $n$ DECLARE r record; BEGIN
  FOR r IN SELECT j, f FROM public.h_nota ORDER BY nome LOOP
    PERFORM public.estoque_registrar_nota_com_financeiro('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, r.j, r.f);
  END LOOP;
END $n$;

CREATE FUNCTION pg_temp.reg(p_conta text, p_doc jsonb) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.credito_registrar_documento('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', p_conta::uuid, p_doc) $$;
CREATE FUNCTION pg_temp.doc(p text) RETURNS jsonb LANGUAGE sql AS $$ SELECT j FROM public.h_doc WHERE nome = p $$;
CREATE FUNCTION pg_temp.livro(p_conta text) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(tributo || ':' || valor || ':' || momento || ':' || status || ':' || coalesce(competencia::text, '-') || ':' || ano_teste, ',' ORDER BY tributo, momento), '')
    FROM public.credito_lancamento WHERE cash_entry_id = p_conta::uuid $$;
CREATE FUNCTION pg_temp.contagem() RETURNS text LANGUAGE sql AS $$
  SELECT (SELECT count(*) FROM public.documento_fiscal) || '/' || (SELECT count(*) FROM public.despesa_documento) || '/' || (SELECT count(*) FROM public.credito_lancamento) $$;
-- a recusa esperada: o codigo, o comeco da frase, e nada gravado
CREATE FUNCTION pg_temp.recusa(p_conta text, p_doc jsonb, p_estado text, p_frase text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v_antes text := pg_temp.contagem();
BEGIN
  BEGIN
    PERFORM pg_temp.reg(p_conta, p_doc);
    RETURN 'entrou';
  EXCEPTION WHEN OTHERS THEN
    IF SQLSTATE = p_estado AND SQLERRM LIKE p_frase || '%' AND pg_temp.contagem() = v_antes THEN RETURN 'ok'; END IF;
    RETURN SQLSTATE || ' ' || SQLERRM || ' ' || pg_temp.contagem() || ' antes ' || v_antes;
  END;
END $$;

-- CASO 1: a conta de luz em 2 parcelas com ICMS, CBS e IBS lancados a mao: o ICMS na ENTRADA (apropriado na data de entrada, na 1a parcela);
-- CBS e IBS na LIQUIDACAO, uma fatia por parcela (a ultima com a sobra), a apropriar, ano de teste (emitida em 2026); a serie inteira ligada
DO $c$ DECLARE r jsonb; BEGIN
  r := pg_temp.reg('10000000-0000-0000-0000-000000000001', pg_temp.doc('LUZ'));
  IF (r ->> 'lancamentos')::int = 2 AND (r ->> 'creditos')::int = 5
     AND pg_temp.livro('10000000-0000-0000-0000-000000000001') = 'CBS:5.00:LIQUIDACAO:A_APROPRIAR:-:true,IBS:10.01:LIQUIDACAO:A_APROPRIAR:-:true,ICMS:30:ENTRADA:APROPRIADO:2026-12-06:false'
     AND pg_temp.livro('10000000-0000-0000-0000-000000000002') = 'CBS:5.00:LIQUIDACAO:A_APROPRIAR:-:true,IBS:10.00:LIQUIDACAO:A_APROPRIAR:-:true'
     AND (SELECT count(*) FROM public.despesa_documento WHERE documento_id = (r ->> 'documento_id')::uuid) = 2
     AND (SELECT count(*) FROM public.credito_lancamento WHERE documento_id = (r ->> 'documento_id')::uuid AND documento_tipo = 'NF3E' AND estoque_nota_id IS NULL) = 5
     AND (SELECT tipo || ':' || numero || ':' || emitente_cnpj || ':' || destinacao || ':' || data_entrada FROM public.documento_fiscal) = 'NF3E:778899:44444444000191:USO_CONSUMO:2026-12-06'
  THEN RAISE NOTICE 'ok: caso 1 — a luz em 2 parcelas: ICMS 30 na entrada (06/12), CBS 5 + 5 e IBS 10,01 + 10,00 a apropriar, ano de teste; 2 ligacoes';
  ELSE RAISE EXCEPTION 'FALHOU caso 1: % | % | %', r, pg_temp.livro('10000000-0000-0000-0000-000000000001'), pg_temp.livro('10000000-0000-0000-0000-000000000002'); END IF;
END $c$;

-- CASO 2: a baixa de cada parcela apropria a fatia DELA na data do pagamento; a outra continua a apropriar
DO $c$ DECLARE v1 text; v2 text; BEGIN
  UPDATE public.cash_entries SET paid_date = '2027-01-09' WHERE id = '10000000-0000-0000-0000-000000000001';
  v1 := pg_temp.livro('10000000-0000-0000-0000-000000000002');
  UPDATE public.cash_entries SET paid_date = '2027-02-11' WHERE id = '10000000-0000-0000-0000-000000000002';
  v2 := pg_temp.livro('10000000-0000-0000-0000-000000000002');
  IF pg_temp.livro('10000000-0000-0000-0000-000000000001') = 'CBS:5.00:LIQUIDACAO:APROPRIADO:2027-01-09:true,IBS:10.01:LIQUIDACAO:APROPRIADO:2027-01-09:true,ICMS:30:ENTRADA:APROPRIADO:2026-12-06:false'
     AND v1 = 'CBS:5.00:LIQUIDACAO:A_APROPRIAR:-:true,IBS:10.00:LIQUIDACAO:A_APROPRIAR:-:true'
     AND v2 = 'CBS:5.00:LIQUIDACAO:APROPRIADO:2027-02-11:true,IBS:10.00:LIQUIDACAO:APROPRIADO:2027-02-11:true'
  THEN RAISE NOTICE 'ok: caso 2 — a baixa da 1a apropria so a fatia dela (09/01); a 2a fica a apropriar ate a baixa dela (11/02)';
  ELSE RAISE EXCEPTION 'FALHOU caso 2: % | %', v1, v2; END IF;
END $c$;

-- CASO 3: o MESMO documento (tipo + CNPJ + serie + numero) em outra conta e recusado com o nome, e nada e gravado
DO $c$ DECLARE v text; BEGIN
  v := pg_temp.recusa('10000000-0000-0000-0000-000000000004', pg_temp.doc('LUZ_DE_NOVO'), '23505', 'documento ja registrado: NF3E 778899-1 do emitente 44444444000191');
  IF v = 'ok' THEN RAISE NOTICE 'ok: caso 3 — o mesmo documento em outra conta e recusado (23505, nomeado), e nada muda';
  ELSE RAISE EXCEPTION 'FALHOU caso 3: %', v; END IF;
END $c$;

-- CASO 4: a MESMA chave com outro numero tambem e recusada; o documento de 2027 nao e ano de teste
DO $c$ DECLARE r jsonb; v text; BEGIN
  r := pg_temp.reg('10000000-0000-0000-0000-000000000004', pg_temp.doc('NET'));
  v := pg_temp.recusa('10000000-0000-0000-0000-000000000005', pg_temp.doc('NET_MESMA_CHAVE'), '23505', 'documento ja registrado: NFCOM 1-1');
  IF v = 'ok' AND pg_temp.livro('10000000-0000-0000-0000-000000000004') = 'CBS:2:LIQUIDACAO:A_APROPRIAR:-:false'
  THEN RAISE NOTICE 'ok: caso 4 — a mesma chave com outro numero e recusada; a NFCom de 2027 nao e ano de teste';
  ELSE RAISE EXCEPTION 'FALHOU caso 4: % | %', v, pg_temp.livro('10000000-0000-0000-0000-000000000004'); END IF;
END $c$;

-- CASO 5: a conta que ja tem documento (qualquer parcela da serie) e recusada
DO $c$ DECLARE v text; BEGIN
  v := pg_temp.recusa('10000000-0000-0000-0000-000000000002', pg_temp.doc('QUALQUER'), '23505', 'a conta ja tem documento fiscal vinculado');
  IF v = 'ok' THEN RAISE NOTICE 'ok: caso 5 — a 2a parcela da luz (a serie ja tem documento) e recusada';
  ELSE RAISE EXCEPTION 'FALHOU caso 5: %', v; END IF;
END $c$;

-- CASO 6: o IS nao gera credito: e recusado com o nome
DO $c$ DECLARE v text; BEGIN
  v := pg_temp.recusa('10000000-0000-0000-0000-000000000005', pg_temp.doc('COM_IS'), '22023', 'o IS (Imposto Seletivo) nao gera credito');
  IF v = 'ok' THEN RAISE NOTICE 'ok: caso 6 — o IS e recusado (nao gera credito: e custo)';
  ELSE RAISE EXCEPTION 'FALHOU caso 6: %', v; END IF;
END $c$;

-- CASO 7: tributo fora da secao (IPI) e recusado, nomeado
DO $c$ DECLARE v text; BEGIN
  v := pg_temp.recusa('10000000-0000-0000-0000-000000000005', pg_temp.doc('COM_IPI'), '22023', 'tributo(s) fora da secao de creditos: IPI');
  IF v = 'ok' THEN RAISE NOTICE 'ok: caso 7 — o IPI fora da secao e recusado, nomeado';
  ELSE RAISE EXCEPTION 'FALHOU caso 7: %', v; END IF;
END $c$;

-- CASO 8: o credito maior que a conta e o meio centavo sao recusados
DO $c$ DECLARE v text; w text; BEGIN
  v := pg_temp.recusa('10000000-0000-0000-0000-000000000003', pg_temp.doc('DEMAIS'), '22023', 'o credito de CBS tem de ser positivo, em centavos e nao maior que a conta (99.9)');
  w := pg_temp.recusa('10000000-0000-0000-0000-000000000003', pg_temp.doc('MEIO_CENTAVO'), '22023', 'o credito de CBS tem de ser positivo');
  IF v = 'ok' AND w = 'ok' THEN RAISE NOTICE 'ok: caso 8 — o credito maior que a conta e o meio centavo sao recusados';
  ELSE RAISE EXCEPTION 'FALHOU caso 8: % | %', v, w; END IF;
END $c$;

-- CASO 9: a despesa SEM documento nao tem credito; vinculada DEPOIS, gera; ja paga, a fatia entra apropriada na data do pagamento
DO $c$ DECLARE antes text; BEGIN
  antes := pg_temp.livro('10000000-0000-0000-0000-000000000003');
  PERFORM pg_temp.reg('10000000-0000-0000-0000-000000000003', pg_temp.doc('ANUNCIO'));
  IF antes = '' AND pg_temp.livro('10000000-0000-0000-0000-000000000003') = 'CBS:1.5:LIQUIDACAO:APROPRIADO:2026-12-15:true'
  THEN RAISE NOTICE 'ok: caso 9 — sem documento, nenhum credito; vinculada depois (ja paga em 15/12), o CBS 1,50 entra apropriado em 15/12';
  ELSE RAISE EXCEPTION 'FALHOU caso 9: % | %', antes, pg_temp.livro('10000000-0000-0000-0000-000000000003'); END IF;
END $c$;

-- CASO 10: a nota de material aceita "sem financeiro" (o pagamento ja estava no caixa) e vinculada a conta que a paga: o CBS e o IBS destacados
-- se fatiam pelas parcelas (a paga entra apropriada; a outra a apropriar), com a nota como documento; nenhum credito de entrada novo
DO $c$ DECLARE r jsonb; BEGIN
  r := pg_temp.reg('10000000-0000-0000-0000-000000000006', jsonb_build_object('estoque_nota_id', (SELECT id FROM public.estoque_nota WHERE numero = '800')));
  IF (r ->> 'creditos')::int = 4
     AND pg_temp.livro('10000000-0000-0000-0000-000000000006') = 'CBS:4.50:LIQUIDACAO:APROPRIADO:2026-12-20:true,IBS:0.50:LIQUIDACAO:APROPRIADO:2026-12-20:true'
     AND pg_temp.livro('10000000-0000-0000-0000-000000000007') = 'CBS:4.50:LIQUIDACAO:A_APROPRIAR:-:true,IBS:0.50:LIQUIDACAO:A_APROPRIAR:-:true'
     AND (SELECT count(*) FROM public.credito_lancamento WHERE estoque_nota_id = (r ->> 'estoque_nota_id')::uuid AND documento_tipo = 'NFE' AND momento = 'LIQUIDACAO') = 4
     AND (SELECT count(*) FROM public.despesa_documento WHERE estoque_nota_id = (r ->> 'estoque_nota_id')::uuid) = 2
  THEN RAISE NOTICE 'ok: caso 10 — a NF 800 sem financeiro, vinculada a conta 250 + 250: CBS 4,50 + 4,50 e IBS 0,50 + 0,50 (a paga apropriada)';
  ELSE RAISE EXCEPTION 'FALHOU caso 10: % | %', r, pg_temp.livro('10000000-0000-0000-0000-000000000006'); END IF;
END $c$;

-- CASO 11: a nota ja vinculada nao se vincula a outra despesa
DO $c$ DECLARE v text; BEGIN
  v := pg_temp.recusa('10000000-0000-0000-0000-000000000008', jsonb_build_object('estoque_nota_id', (SELECT id FROM public.estoque_nota WHERE numero = '800')), '23505', 'a NF 800-1 ja esta vinculada a outra despesa');
  IF v = 'ok' THEN RAISE NOTICE 'ok: caso 11 — a NF 800 ja vinculada e recusada para outra despesa';
  ELSE RAISE EXCEPTION 'FALHOU caso 11: %', v; END IF;
END $c$;

-- CASO 12: a nota que gerou as contas a pagar no aceite nao se vincula a outra despesa (seria a mesma conta duas vezes)
DO $c$ DECLARE v text; BEGIN
  v := pg_temp.recusa('10000000-0000-0000-0000-000000000008', jsonb_build_object('estoque_nota_id', (SELECT id FROM public.estoque_nota WHERE numero = '700')), '23505', 'a NF 700-1 ja gerou as contas a pagar dela');
  IF v = 'ok' THEN RAISE NOTICE 'ok: caso 12 — a NF 700 (com contas a pagar) e recusada: seria a mesma conta duas vezes';
  ELSE RAISE EXCEPTION 'FALHOU caso 12: %', v; END IF;
END $c$;

-- CASO 13: a conta que nao paga a nota inteira e recusada (o credito seria da nota inteira)
DO $c$ DECLARE v text; BEGIN
  v := pg_temp.recusa('10000000-0000-0000-0000-000000000009', jsonb_build_object('estoque_nota_id', (SELECT id FROM public.estoque_nota WHERE numero = '801')), '22023', 'a conta soma 300 e a NF 801-1 tem o total 400');
  IF v = 'ok' THEN RAISE NOTICE 'ok: caso 13 — a conta de 300 para a NF 801 de 400 e recusada, nomeando os dois valores';
  ELSE RAISE EXCEPTION 'FALHOU caso 13: %', v; END IF;
END $c$;

-- CASO 14: a NF-e que ja entrou pelo estoque nao vira documento novo: a recusa nomeia a nota
DO $c$ DECLARE v text; BEGIN
  v := pg_temp.recusa('10000000-0000-0000-0000-000000000008', pg_temp.doc('NFE_DO_ESTOQUE'), '23505', 'o documento ja entrou pelo estoque como a NF 700-1');
  IF v = 'ok' THEN RAISE NOTICE 'ok: caso 14 — a NF-e do estoque (mesma chave) e recusada como documento novo, nomeando a NF 700-1';
  ELSE RAISE EXCEPTION 'FALHOU caso 14: %', v; END IF;
END $c$;

-- CASO 15: a parcela de uma nota (a conta nasceu da nota) ja tem o documento: recusada
DO $c$ DECLARE v text; BEGIN
  v := pg_temp.recusa((SELECT cash_entry_id::text FROM public.estoque_nota_parcela LIMIT 1), pg_temp.doc('QUALQUER'), '23505', 'a conta ja e parcela da NF 700-1');
  IF v = 'ok' THEN RAISE NOTICE 'ok: caso 15 — a parcela da NF 700 e recusada (o documento e os creditos vem da nota)';
  ELSE RAISE EXCEPTION 'FALHOU caso 15: %', v; END IF;
END $c$;

-- CASO 16: a conta com nota de compra antiga (purchase_invoices, Fiscal > Creditos) e recusada: o credito nao existe nos dois lugares
DO $c$ DECLARE v text; BEGIN
  v := pg_temp.recusa('10000000-0000-0000-0000-000000000010', pg_temp.doc('QUALQUER'), '23505', 'a conta ja tem os creditos na nota de compra do Fluxo de Caixa');
  IF v = 'ok' THEN RAISE NOTICE 'ok: caso 16 — a conta com nota de compra antiga e recusada';
  ELSE RAISE EXCEPTION 'FALHOU caso 16: %', v; END IF;
END $c$;

-- CASO 17: a despesa de outra empresa e a receita nao sao contas a pagar desta empresa
DO $c$ DECLARE v text; w text; BEGIN
  v := pg_temp.recusa('10000000-0000-0000-0000-000000000011', pg_temp.doc('QUALQUER'), '22023', 'o lancamento 10000000-0000-0000-0000-000000000011 nao e uma despesa ativa');
  w := pg_temp.recusa('10000000-0000-0000-0000-000000000012', pg_temp.doc('QUALQUER'), '22023', 'o lancamento 10000000-0000-0000-0000-000000000012 nao e uma despesa ativa');
  IF v = 'ok' AND w = 'ok' THEN RAISE NOTICE 'ok: caso 17 — a despesa de outra empresa e a receita sao recusadas';
  ELSE RAISE EXCEPTION 'FALHOU caso 17: % | %', v, w; END IF;
END $c$;

-- CASO 18: o documento de outra empresa nao conta como repetido (a unicidade e por empresa)
DO $c$ DECLARE r jsonb; BEGIN
  r := public.credito_registrar_documento('14363adf-857e-48fe-9b18-1bceb7856ee9', NULL, '10000000-0000-0000-0000-000000000013', pg_temp.doc('NET'));
  IF (r ->> 'creditos')::int = 1 THEN RAISE NOTICE 'ok: caso 18 — a mesma NFCom na outra empresa entra (a unicidade e por empresa)';
  ELSE RAISE EXCEPTION 'FALHOU caso 18: %', r; END IF;
END $c$;

-- CASO 19: excluir a parcela que carrega o ICMS passa o credito da entrada a outra parcela ativa do documento; a liquidacao dela e estornada
DO $c$ DECLARE v text; BEGIN
  DELETE FROM public.cash_entries WHERE id = '10000000-0000-0000-0000-000000000001';
  SELECT string_agg(tributo || ':' || status || ':' || coalesce(cash_entry_id::text, '-'), ',' ORDER BY tributo) INTO v
    FROM public.credito_lancamento WHERE documento_id = (SELECT id FROM public.documento_fiscal WHERE numero = '778899') AND (momento = 'ENTRADA' OR cash_entry_id IS NULL);
  IF v = 'CBS:ESTORNADO:-,IBS:ESTORNADO:-,ICMS:APROPRIADO:10000000-0000-0000-0000-000000000002'
     AND (SELECT count(*) FROM public.despesa_documento WHERE documento_id = (SELECT id FROM public.documento_fiscal WHERE numero = '778899')) = 1
  THEN RAISE NOTICE 'ok: caso 19 — excluida a 1a parcela, o ICMS passa a 2a (apropriado) e a fatia da 1a e estornada';
  ELSE RAISE EXCEPTION 'FALHOU caso 19: %', v; END IF;
END $c$;

-- CASO 20: inativar a ultima parcela estorna o ICMS e a liquidacao dela; reativar devolve os dois
DO $c$ DECLARE v1 text; v2 text; BEGIN
  UPDATE public.cash_entries SET is_active = false WHERE id = '10000000-0000-0000-0000-000000000002';
  v1 := pg_temp.livro('10000000-0000-0000-0000-000000000002');
  UPDATE public.cash_entries SET is_active = true WHERE id = '10000000-0000-0000-0000-000000000002';
  v2 := pg_temp.livro('10000000-0000-0000-0000-000000000002');
  IF v1 = 'CBS:5.00:LIQUIDACAO:ESTORNADO:2027-02-11:true,IBS:10.00:LIQUIDACAO:ESTORNADO:2027-02-11:true,ICMS:30:ENTRADA:ESTORNADO:2026-12-06:false'
     AND v2 = 'CBS:5.00:LIQUIDACAO:APROPRIADO:2027-02-11:true,IBS:10.00:LIQUIDACAO:APROPRIADO:2027-02-11:true,ICMS:30:ENTRADA:APROPRIADO:2026-12-06:false'
  THEN RAISE NOTICE 'ok: caso 20 — inativar estorna o ICMS e a liquidacao; reativar devolve os dois';
  ELSE RAISE EXCEPTION 'FALHOU caso 20: % | %', v1, v2; END IF;
END $c$;

RESET ROLE;

-- CASO 21: fechadas ao authenticated (ler, gravar e a funcao: so pelas rotas, com o service_role); e a politica, se um dia houver GRANT, prende
-- cada empresa aos seus documentos e ligacoes (a prova concede o SELECT so dentro do caso e o tira no fim)
DO $c$ DECLARE a int; b int; c int; le text := 'leu'; ins text := 'gravou'; fn text := 'chamou'; BEGIN
  PERFORM set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
  SET LOCAL ROLE authenticated;
  BEGIN PERFORM 1 FROM public.documento_fiscal; EXCEPTION WHEN insufficient_privilege THEN le := 'negado'; END;
  BEGIN INSERT INTO public.documento_fiscal (tenant_id, tipo, numero, emitente_cnpj, emitida_em, data_entrada, destinacao, origem)
    VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'OUTRO', '1', '11111111000191', '2026-12-01', '2026-12-01', 'USO_CONSUMO', 'MANUAL');
  EXCEPTION WHEN insufficient_privilege THEN ins := 'negado'; END;
  BEGIN PERFORM public.credito_registrar_documento('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, '10000000-0000-0000-0000-000000000005', '{}'::jsonb);
  EXCEPTION WHEN insufficient_privilege THEN fn := 'negado'; END;
  RESET ROLE;
  GRANT SELECT ON public.documento_fiscal, public.despesa_documento TO authenticated;
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO a FROM public.documento_fiscal;
  SELECT count(*) INTO c FROM public.despesa_documento;
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', 'b0000000-0000-0000-0000-000000000001', true);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO b FROM public.documento_fiscal;
  RESET ROLE;
  REVOKE SELECT ON public.documento_fiscal, public.despesa_documento FROM authenticated;
  IF a = 3 AND b = 1 AND c = 5 AND le = 'negado' AND ins = 'negado' AND fn = 'negado'
  THEN RAISE NOTICE 'ok: caso 21 — fechadas ao authenticated (ler, gravar, a funcao); a politica prende cada empresa aos seus (3 documentos e 5 ligacoes; a outra, 1)';
  ELSE RAISE EXCEPTION 'FALHOU caso 21: a=% b=% c=% le=% ins=% fn=%', a, b, c, le, ins, fn; END IF;
END $c$;

SET ROLE service_role;

-- CASO 22: a CONTA DE CONSUMO (fatura) sem numero e sem CNPJ credita pela mesma regra: o PIS na entrada, o CBS na liquidacao (2026, ano de
-- teste); o documento guarda o tipo FATURA sem numero e sem CNPJ (nulos, nunca um default), e o livro o chama OUTRO
DO $c$ DECLARE r jsonb; BEGIN
  r := pg_temp.reg('10000000-0000-0000-0000-000000000014', pg_temp.doc('AGUA_FATURA'));
  IF (r ->> 'creditos')::int = 2
     AND pg_temp.livro('10000000-0000-0000-0000-000000000014') = 'CBS:1.8:LIQUIDACAO:A_APROPRIAR:-:true,PIS:2.97:ENTRADA:APROPRIADO:2026-12-04:false'
     AND (SELECT tipo || ':' || coalesce(numero, 'nulo') || ':' || coalesce(emitente_cnpj, 'nulo') || ':' || emitente_nome FROM public.documento_fiscal WHERE id = (r ->> 'documento_id')::uuid)
         = 'FATURA:nulo:nulo:Saneamento Ficticio'
     AND (SELECT string_agg(DISTINCT documento_tipo, ',') FROM public.credito_lancamento WHERE documento_id = (r ->> 'documento_id')::uuid) = 'OUTRO'
  THEN RAISE NOTICE 'ok: caso 22 — a fatura de agua sem numero e sem CNPJ credita: PIS 2,97 na entrada (04/12), CBS 1,80 a apropriar (ano de teste)';
  ELSE RAISE EXCEPTION 'FALHOU caso 22: % | %', r, pg_temp.livro('10000000-0000-0000-0000-000000000014'); END IF;
END $c$;

-- CASO 23: o BOLETO repetido sem CNPJ e sem numero NAO e bloqueado (o aviso de possivel duplicidade e da tela, pelo valor, data e fornecedor):
-- as duas contas iguais ganham cada uma o seu documento e o seu credito
DO $c$ DECLARE r1 jsonb; r2 jsonb; BEGIN
  r1 := pg_temp.reg('10000000-0000-0000-0000-000000000015', pg_temp.doc('BOLETO_SEM_CNPJ'));
  r2 := pg_temp.reg('10000000-0000-0000-0000-000000000016', pg_temp.doc('BOLETO_SEM_CNPJ'));
  IF (r1 ->> 'creditos')::int = 1 AND (r2 ->> 'creditos')::int = 1 AND r1 ->> 'documento_id' <> r2 ->> 'documento_id'
     AND pg_temp.livro('10000000-0000-0000-0000-000000000016') = 'COFINS:5.25:ENTRADA:APROPRIADO:2026-12-20:false'
     AND (SELECT count(*) FROM public.documento_fiscal WHERE tipo = 'BOLETO' AND numero IS NULL AND emitente_cnpj IS NULL) = 2
  THEN RAISE NOTICE 'ok: caso 23 — o boleto repetido sem CNPJ nao e bloqueado: as duas contas gravam (o aviso e da tela)';
  ELSE RAISE EXCEPTION 'FALHOU caso 23: % | %', r1, r2; END IF;
END $c$;

-- CASO 24: a NOTA FISCAL continua exigindo numero e CNPJ: a NFS-e sem numero e a NF3e sem CNPJ sao recusadas pela restricao, e nada e gravado
DO $c$ DECLARE v text; w text; BEGIN
  v := pg_temp.recusa('10000000-0000-0000-0000-000000000017', pg_temp.doc('NFSE_SEM_NUMERO'), '23514', 'new row for relation "documento_fiscal" violates check constraint "documento_fiscal_nota_identificada"');
  w := pg_temp.recusa('10000000-0000-0000-0000-000000000017', pg_temp.doc('NF3E_SEM_CNPJ'), '23514', 'new row for relation "documento_fiscal" violates check constraint "documento_fiscal_nota_identificada"');
  IF v = 'ok' AND w = 'ok' THEN RAISE NOTICE 'ok: caso 24 — a NFS-e sem numero e a NF3e sem CNPJ sao recusadas (a nota fiscal exige os dois), e nada muda';
  ELSE RAISE EXCEPTION 'FALHOU caso 24: % | %', v, w; END IF;
END $c$;

-- CASO 25: a NOTA ANTIGA nao duplica: a conta com credito no bloco fiscal antigo (valor_icms 72 na propria conta) e recusada, nomeada; a conta
-- do bloco antigo com os tributos em ZERO nao tem credito antigo, e recebe o documento
DO $c$ DECLARE v text; r jsonb; BEGIN
  v := pg_temp.recusa('10000000-0000-0000-0000-000000000018', pg_temp.doc('QUALQUER'), '23505',
    'a conta ja tem os creditos do bloco fiscal antigo do Fluxo de Caixa, no lancamento 10000000-0000-0000-0000-000000000018');
  r := pg_temp.reg('10000000-0000-0000-0000-000000000019', pg_temp.doc('BOLETO_SEM_CNPJ'));
  IF v = 'ok' AND (r ->> 'creditos')::int = 1 AND (SELECT valor_icms FROM public.cash_entries WHERE id = '10000000-0000-0000-0000-000000000018') = 72
  THEN RAISE NOTICE 'ok: caso 25 — a conta com credito no bloco fiscal antigo e recusada (o credito fica onde esta); a de zeros recebe o documento';
  ELSE RAISE EXCEPTION 'FALHOU caso 25: % | %', v, r; END IF;
END $c$;

RESET ROLE;
