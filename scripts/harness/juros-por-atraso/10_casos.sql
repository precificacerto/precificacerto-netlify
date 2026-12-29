-- Os casos do harness da 20261229000001 (a multa por atraso), sobre a base com a migracao aplicada DUAS vezes. Cada caso: NOTICE 'ok: ...' ou EXCEPTION 'FALHOU ...'.
-- A funcao roda como o service_role (quem a chama em producao e a rota, pelo supabaseAdmin). Notas, fornecedores e valores ficticios.

\set DP '''20e08592-f957-4e72-b7eb-251387e34eb9'''
-- as contas a pagar lancadas a mao: tres despesas em aberto, uma receita, uma da outra empresa
INSERT INTO public.cash_entries (id, tenant_id, type, amount, due_date, paid_date, description, origin_type, is_active, expense_group, expense_category, contact_id) VALUES
 ('20000000-0000-0000-0000-000000000001', :DP, 'EXPENSE', 300, '2026-12-05', NULL, 'Aluguel — dezembro', 'MANUAL', true, 'DESPESA_FIXA', 'Aluguel', 'c0000000-0000-0000-0000-000000000001'),
 ('20000000-0000-0000-0000-000000000002', :DP, 'EXPENSE', 200, '2026-12-06', NULL, 'Internet — dezembro', 'MANUAL', true, 'DESPESA_FIXA', 'Internet', NULL),
 ('20000000-0000-0000-0000-000000000003', :DP, 'EXPENSE', 150, '2026-12-07', NULL, 'Agua — dezembro', 'MANUAL', true, 'DESPESA_FIXA', 'Agua', NULL),
 ('20000000-0000-0000-0000-000000000004', :DP, 'INCOME', 500, '2026-12-08', NULL, 'Uma receita', 'MANUAL', true, NULL, NULL, NULL),
 ('20000000-0000-0000-0000-000000000005', '14363adf-857e-48fe-9b18-1bceb7856ee9', 'EXPENSE', 90, '2026-12-08', NULL, 'Outra empresa', 'MANUAL', true, NULL, NULL, NULL);

-- a nota de material com contas a pagar: R$ 1.000 numa parcela vencida em 10/12/2026, ICMS 120 na entrada, CBS 9 e IBS 1 destacados
SET ROLE service_role;
DO $n$ BEGIN
  PERFORM public.estoque_registrar_nota_com_financeiro('20e08592-f957-4e72-b7eb-251387e34eb9', NULL,
   '{"origem":"MANUAL","chave":null,"numero":"124","serie":"1","emitida_em":"2026-12-01","data_entrada":"2026-12-01",
     "assinatura":"SEM_XML","xml_sha256":null,"regime":"LUCRO_REAL","segmento":"INDUSTRIALIZACAO","valor_total":1000,"destacados":{"cbs":9,"ibs":1,"is":null},
     "fornecedor":{"cnpj":"77777777000191","razao_social":"Perfis Ficticios Ltda","uf":"SP"},
     "itens":[{"nota_item":1,"codigo_fornecedor":"P-1","unidade_comercial":"UN","fator_conversao":1,"quantidade_comercial":10,"quantidade":10,
               "custo_unitario":88,"valor_bruto":1000,"credito_icms":120,"credito_pis":0,"credito_cofins":0,"credito_ipi":0,"nao_recuperavel":0,"valor_liquido":880,
               "ligacao":{"novo":{"descricao":"PERFIL 124","ncm":null,"unidade_estoque":"UN","codigo_ligado":null}}}]}'::jsonb,
   '{"modo":"CONTAS_A_PAGAR","valor_a_pagar":1000,"forma":"BOLETO","grupo":"CUSTO_PRODUTOS","categoria":"Matéria Prima - Base dos produtos","parcelas":[
     {"numero":1,"vencimento":"2026-12-10","valor":1000,"duplicata":"001","descricao":"NF 124-1 · Dup 001 (1/1) · Perfis Ficticios Ltda"}]}'::jsonb);
END $n$;
RESET ROLE;

CREATE FUNCTION pg_temp.parcela() RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM public.cash_entries WHERE origin_type = 'ESTOQUE_NOTA' LIMIT 1 $$;
CREATE FUNCTION pg_temp.pagar(p_conta uuid, p_pago date, p_multa numeric, p_tenant uuid DEFAULT '20e08592-f957-4e72-b7eb-251387e34eb9') RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.registrar_pagamento_com_multa(p_tenant, 'a0000000-0000-0000-0000-000000000001', p_conta, p_pago, 'PIX', NULL, NULL, p_multa) $$;
CREATE FUNCTION pg_temp.livro(p_conta uuid) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(tributo || ':' || valor || ':' || momento || ':' || status || ':' || coalesce(competencia::text, '-'), ',' ORDER BY tributo, momento), '')
    FROM public.credito_lancamento
   WHERE cash_entry_id = p_conta
      OR (cash_entry_id IS NULL AND estoque_nota_id = (SELECT origin_id FROM public.cash_entries WHERE id = p_conta AND origin_type = 'ESTOQUE_NOTA')) $$;
CREATE FUNCTION pg_temp.multa(p_conta uuid) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(amount || ':' || coalesce(paid_date::text, '-') || ':' || coalesce(due_date::text, '-') || ':' || coalesce(payment_method::text, '-') || ':'
         || expense_group || ':' || expense_category || ':' || is_active || ':' || coalesce(reversed_at::text, '-'), ',' ORDER BY created_at, id), '')
    FROM public.cash_entries WHERE origin_type = 'MULTA_POR_ATRASO' AND origin_id = p_conta $$;
CREATE FUNCTION pg_temp.contagem() RETURNS text LANGUAGE sql AS $$
  SELECT (SELECT count(*) FROM public.cash_entries) || '/' || (SELECT count(*) FROM public.credito_lancamento) || '/'
      || (SELECT count(*) FROM public.cash_entries WHERE paid_date IS NOT NULL) $$;
CREATE FUNCTION pg_temp.recusa(p_conta uuid, p_multa numeric, p_estado text, p_frase text, p_tenant uuid DEFAULT '20e08592-f957-4e72-b7eb-251387e34eb9') RETURNS text
LANGUAGE plpgsql AS $$
DECLARE v_antes text := pg_temp.contagem();
BEGIN
  BEGIN
    PERFORM pg_temp.pagar(p_conta, '2026-12-20', p_multa, p_tenant);
    RETURN 'entrou';
  EXCEPTION WHEN OTHERS THEN
    IF SQLSTATE = p_estado AND SQLERRM LIKE p_frase || '%' AND pg_temp.contagem() = v_antes THEN RETURN 'ok'; END IF;
    RETURN SQLSTATE || ' ' || SQLERRM || ' ' || pg_temp.contagem() || ' antes ' || v_antes;
  END;
END $$;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA pg_temp TO service_role;
SET ROLE service_role;

-- CASO 1: a parcela de R$ 1.000 vencida em 10/12 e paga em 20/12 com R$ 10 de multa: a parcela segue R$ 1.000, paga em 20/12, o vencimento
-- intacto; a multa e um lancamento proprio (UM so), pago em 20/12 na mesma forma, Despesa Financeira > Multa por atraso, com a descricao da parcela
DO $c$ DECLARE r jsonb; v text; d text; BEGIN
  IF pg_temp.livro(pg_temp.parcela()) <> 'CBS:9:LIQUIDACAO:A_APROPRIAR:-,IBS:1:LIQUIDACAO:A_APROPRIAR:-,ICMS:120:ENTRADA:APROPRIADO:2026-12-01' THEN
    RAISE EXCEPTION 'FALHOU caso 1 (o livro antes da baixa nao e o esperado): %', pg_temp.livro(pg_temp.parcela());
  END IF;
  r := pg_temp.pagar(pg_temp.parcela(), '2026-12-20', 10);
  SELECT amount || ':' || paid_date || ':' || due_date || ':' || payment_method INTO v FROM public.cash_entries WHERE id = pg_temp.parcela();
  SELECT description INTO d FROM public.cash_entries WHERE id = (r ->> 'multa_id')::uuid;
  IF v = '1000:2026-12-20:2026-12-10:PIX' AND (r ->> 'multa')::numeric = 10
     AND pg_temp.multa(pg_temp.parcela()) = '10:2026-12-20:2026-12-20:PIX:DESPESA_FINANCEIRA:Multa por atraso:true:-'
     AND d = 'Multa por atraso · NF 124-1 · Dup 001 (1/1) · Perfis Ficticios Ltda'
     AND (SELECT count(*) FROM public.cash_entries WHERE origin_id = pg_temp.parcela() AND origin_type <> 'ESTOQUE_NOTA') = 1
  THEN RAISE NOTICE 'ok: caso 1 — parcela de R$ 1.000 vencida, paga com R$ 10 de multa: a parcela segue R$ 1.000 (vencimento 10/12 intacto); UM lancamento, Multa por atraso R$ 10 na despesa financeira, pago em 20/12, com a NF na descricao';
  ELSE RAISE EXCEPTION 'FALHOU caso 1: parcela=% multa=% descricao=%', v, pg_temp.multa(pg_temp.parcela()), d; END IF;
END $c$;

-- CASO 2: o CBS e o IBS da parcela sao apropriados na data do pagamento sobre R$ 1.000 (as fatias 9 e 1); o ICMS continua na entrada (01/12);
-- e a multa nao tem linha nenhuma no livro (nao gera credito) e nasce com o bloco antigo em zero
DO $c$ DECLARE v text; z text; BEGIN
  v := pg_temp.livro(pg_temp.parcela());
  SELECT string_agg(coalesce(valor_icms, -1) || ':' || coalesce(valor_pis, -1) || ':' || coalesce(valor_cofins, -1) || ':' || coalesce(valor_ipi, -1) || ':'
         || coalesce(valor_cbs, -1) || ':' || coalesce(valor_ibs, -1), ',') INTO z FROM public.cash_entries WHERE origin_type = 'MULTA_POR_ATRASO';
  IF v = 'CBS:9:LIQUIDACAO:APROPRIADO:2026-12-20,IBS:1:LIQUIDACAO:APROPRIADO:2026-12-20,ICMS:120:ENTRADA:APROPRIADO:2026-12-01'
     AND NOT EXISTS (SELECT 1 FROM public.credito_lancamento c JOIN public.cash_entries e ON e.id = c.cash_entry_id WHERE e.origin_type = 'MULTA_POR_ATRASO')
     AND z = '0:0:0:0:0:0'
  THEN RAISE NOTICE 'ok: caso 2 — CBS 9 e IBS 1 apropriados em 20/12 sobre os R$ 1.000 da parcela; ICMS 120 na entrada (01/12); a multa sem credito';
  ELSE RAISE EXCEPTION 'FALHOU caso 2: livro=% bloco antigo da multa=%', v, z; END IF;
END $c$;

-- CASO 3: multa de novo na mesma conta: recusada (23505), com o valor e a data da que ja existe, e nada gravado
DO $c$ DECLARE v text; BEGIN
  v := pg_temp.recusa(pg_temp.parcela(), 5, '23505', 'multa por atraso: a conta ' || pg_temp.parcela() || ' ja tem multa lancada (R$ 10 paga em 2026-12-20)');
  IF v = 'ok' THEN RAISE NOTICE 'ok: caso 3 — multa de novo na mesma conta: recusada com o valor e a data da que ja existe, nada gravado';
  ELSE RAISE EXCEPTION 'FALHOU caso 3: %', v; END IF;
END $c$;

-- CASO 4: "Cancelar pagamento" (a tela grava paid_date nulo): a multa e inativada, nao apagada; o CBS/IBS volta a apropriar; o ICMS fica
DO $c$ DECLARE n int; BEGIN
  UPDATE public.cash_entries SET paid_date = NULL, payment_method = NULL WHERE id = pg_temp.parcela();
  SELECT count(*) INTO n FROM public.cash_entries WHERE origin_type = 'MULTA_POR_ATRASO';
  IF pg_temp.multa(pg_temp.parcela()) = '10:2026-12-20:2026-12-20:PIX:DESPESA_FINANCEIRA:Multa por atraso:false:-' AND n = 1
     AND pg_temp.livro(pg_temp.parcela()) = 'CBS:9:LIQUIDACAO:A_APROPRIAR:-,IBS:1:LIQUIDACAO:A_APROPRIAR:-,ICMS:120:ENTRADA:APROPRIADO:2026-12-01'
  THEN RAISE NOTICE 'ok: caso 4 — cancelar o pagamento inativa a multa (o lancamento fica, inativo); CBS/IBS voltam a apropriar; o ICMS fica na entrada';
  ELSE RAISE EXCEPTION 'FALHOU caso 4: multa=% n=% livro=%', pg_temp.multa(pg_temp.parcela()), n, pg_temp.livro(pg_temp.parcela()); END IF;
END $c$;

-- CASO 5: pagar de novo, agora com R$ 12 de multa, depois do cancelamento: aceito (a de antes esta inativa)
DO $c$ BEGIN
  PERFORM pg_temp.pagar(pg_temp.parcela(), '2026-12-22', 12);
  IF pg_temp.multa(pg_temp.parcela()) = '10:2026-12-20:2026-12-20:PIX:DESPESA_FINANCEIRA:Multa por atraso:false:-,12:2026-12-22:2026-12-22:PIX:DESPESA_FINANCEIRA:Multa por atraso:true:-'
  THEN RAISE NOTICE 'ok: caso 5 — depois de cancelar, a nova baixa lanca a multa nova; a antiga segue inativa';
  ELSE RAISE EXCEPTION 'FALHOU caso 5: %', pg_temp.multa(pg_temp.parcela()); END IF;
END $c$;

-- CASO 6: estornar a parcela (como a tela: o espelho dela e o reversed_at) estorna tudo: a multa e estornada do mesmo jeito (espelho INCOME de
-- R$ 12 na data do estorno, origin ESTORNO; o original com reversed_at e o ponteiro), e o mes original fica intacto (a multa continua paga em 22/12)
DO $c$ DECLARE v text; m uuid; BEGIN
  SELECT id INTO m FROM public.cash_entries WHERE origin_type = 'MULTA_POR_ATRASO' AND is_active;
  UPDATE public.cash_entries SET reversed_at = '2027-01-05' WHERE id = pg_temp.parcela();
  SELECT string_agg(type || ':' || amount || ':' || paid_date || ':' || expense_category || ':' || description, ',') INTO v
    FROM public.cash_entries WHERE origin_type = 'ESTORNO' AND origin_id = m AND reversal_of_entry_id = m;
  IF v = 'INCOME:12:2027-01-05:Multa por atraso:Estorno — Multa por atraso · NF 124-1 · Dup 001 (1/1) · Perfis Ficticios Ltda'
     AND (SELECT reversal_entry_id IS NOT NULL AND reversed_at = '2027-01-05' AND paid_date = '2026-12-22' AND is_active FROM public.cash_entries WHERE id = m)
  THEN RAISE NOTICE 'ok: caso 6 — estornar a parcela estorna a multa junto (espelho de R$ 12 em 05/01; o original continua pago em 22/12)';
  ELSE RAISE EXCEPTION 'FALHOU caso 6: espelho=% multa=%', v, pg_temp.multa(pg_temp.parcela()); END IF;
END $c$;

-- CASO 7: inativar a conta (excluir pela tela) inativa a multa dela; excluir a linha (DELETE) tambem; e a multa ja estornada nao e tocada
DO $c$ DECLARE a text; b text; BEGIN
  PERFORM pg_temp.pagar('20000000-0000-0000-0000-000000000001', '2026-12-20', 12.5);
  PERFORM pg_temp.pagar('20000000-0000-0000-0000-000000000002', '2026-12-20', 4);
  UPDATE public.cash_entries SET is_active = false WHERE id = '20000000-0000-0000-0000-000000000001';
  a := pg_temp.multa('20000000-0000-0000-0000-000000000001');
  RESET ROLE;
  DELETE FROM public.cash_entries WHERE id = '20000000-0000-0000-0000-000000000002';
  SET LOCAL ROLE service_role;
  b := pg_temp.multa('20000000-0000-0000-0000-000000000002');
  IF a = '12.5:2026-12-20:2026-12-20:PIX:DESPESA_FINANCEIRA:Multa por atraso:false:-' AND b = '4:2026-12-20:2026-12-20:PIX:DESPESA_FINANCEIRA:Multa por atraso:false:-'
     AND (SELECT is_active FROM public.cash_entries WHERE origin_type = 'MULTA_POR_ATRASO' AND amount = 12)
  THEN RAISE NOTICE 'ok: caso 7 — inativar ou excluir a conta inativa a multa dela (o lancamento fica); a multa ja estornada nao e tocada';
  ELSE RAISE EXCEPTION 'FALHOU caso 7: inativada=% excluida=%', a, b; END IF;
END $c$;

-- CASO 8: as recusas nomeadas (22023), sem nada gravado: multa vazia, zero, negativa e meio centavo; outra empresa; receita; conta inativa;
-- conta estornada; a propria conta de multa (estornada); o espelho de estorno
DO $c$ DECLARE v text[]; j uuid; e uuid; BEGIN
  SELECT id INTO j FROM public.cash_entries WHERE origin_type = 'MULTA_POR_ATRASO' AND amount = 12;
  SELECT id INTO e FROM public.cash_entries WHERE origin_type = 'ESTORNO' LIMIT 1;
  v := ARRAY[
    pg_temp.recusa('20000000-0000-0000-0000-000000000003', NULL, '22023', 'multa por atraso: informe um valor maior que zero, em centavos (recebido: vazio)'),
    pg_temp.recusa('20000000-0000-0000-0000-000000000003', 0, '22023', 'multa por atraso: informe um valor maior que zero'),
    pg_temp.recusa('20000000-0000-0000-0000-000000000003', -3, '22023', 'multa por atraso: informe um valor maior que zero'),
    pg_temp.recusa('20000000-0000-0000-0000-000000000003', 1.005, '22023', 'multa por atraso: informe um valor maior que zero, em centavos (recebido: 1.005)'),
    pg_temp.recusa('20000000-0000-0000-0000-000000000005', 5, '22023', 'multa por atraso: a conta 20000000-0000-0000-0000-000000000005 nao existe nesta empresa'),
    pg_temp.recusa('20000000-0000-0000-0000-000000000004', 5, '22023', 'multa por atraso: a conta 20000000-0000-0000-0000-000000000004 e uma receita'),
    pg_temp.recusa('20000000-0000-0000-0000-000000000001', 5, '22023', 'multa por atraso: a conta 20000000-0000-0000-0000-000000000001 esta inativa ou estornada'),
    pg_temp.recusa(pg_temp.parcela(), 5, '22023', 'multa por atraso: a conta ' || pg_temp.parcela() || ' esta inativa ou estornada'),
    pg_temp.recusa(j, 5, '22023', 'multa por atraso: a conta ' || j || ' esta inativa ou estornada'),
    pg_temp.recusa(e, 5, '22023', 'multa por atraso: a conta ' || e || ' e uma receita')];
  IF v = ARRAY['ok','ok','ok','ok','ok','ok','ok','ok','ok','ok'] THEN RAISE NOTICE 'ok: caso 8 — as dez recusas nomeadas, e nada gravado em nenhuma';
  ELSE RAISE EXCEPTION 'FALHOU caso 8: %', v; END IF;
END $c$;

-- CASO 9: a conta de multa ativa nao recebe multa; a parcela nunca recebe o valor da multa
DO $c$ DECLARE r jsonb; v text; BEGIN
  r := pg_temp.pagar('20000000-0000-0000-0000-000000000003', '2026-12-20', 2);
  v := pg_temp.recusa((r ->> 'multa_id')::uuid, 1, '22023', 'multa por atraso: a conta ' || (r ->> 'multa_id') || ' ja e um lancamento de multa e nao recebe multa');
  IF v = 'ok' AND (SELECT amount FROM public.cash_entries WHERE id = '20000000-0000-0000-0000-000000000003') = 150
  THEN RAISE NOTICE 'ok: caso 9 — a conta de multa nao recebe multa; a agua segue R$ 150';
  ELSE RAISE EXCEPTION 'FALHOU caso 9: %', v; END IF;
END $c$;

-- CASO 10: o valor e o vencimento que a tela manda (corrigir valor, reagendar) entram na baixa; sem forma, a conta e a multa ficam sem forma
DO $c$ DECLARE v text; BEGIN
  RESET ROLE;
  INSERT INTO public.cash_entries (id, tenant_id, type, amount, due_date, description, origin_type, is_active)
    VALUES ('20000000-0000-0000-0000-000000000006', '20e08592-f957-4e72-b7eb-251387e34eb9', 'EXPENSE', 80, '2026-12-01', 'Telefone', 'MANUAL', true);
  SET LOCAL ROLE service_role;
  PERFORM public.registrar_pagamento_com_multa('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, '20000000-0000-0000-0000-000000000006', '2026-12-15', NULL, 82, '2026-12-03', 1.1);
  SELECT amount || ':' || due_date || ':' || paid_date || ':' || coalesce(payment_method::text, '-') INTO v FROM public.cash_entries WHERE id = '20000000-0000-0000-0000-000000000006';
  IF v = '82:2026-12-03:2026-12-15:-' AND pg_temp.multa('20000000-0000-0000-0000-000000000006') = '1.1:2026-12-15:2026-12-15:-:DESPESA_FINANCEIRA:Multa por atraso:true:-'
  THEN RAISE NOTICE 'ok: caso 10 — o valor e o vencimento da tela entram na baixa; sem forma, a conta e a multa ficam sem forma';
  ELSE RAISE EXCEPTION 'FALHOU caso 10: % | %', v, pg_temp.multa('20000000-0000-0000-0000-000000000006'); END IF;
END $c$;

-- CASO 12: a multa estornada sozinha (o botao Estornar da propria conta de multa) nao e inativada quando o pagamento da conta e cancelado:
-- o espelho dela continua valendo, e inativar so o original deixaria o espelho sem par
DO $c$ DECLARE j uuid; BEGIN
  SELECT id INTO j FROM public.cash_entries WHERE origin_type = 'MULTA_POR_ATRASO' AND origin_id = '20000000-0000-0000-0000-000000000006';
  UPDATE public.cash_entries SET reversed_at = '2026-12-31' WHERE id = j;
  UPDATE public.cash_entries SET paid_date = NULL WHERE id = '20000000-0000-0000-0000-000000000006';
  IF pg_temp.multa('20000000-0000-0000-0000-000000000006') = '1.1:2026-12-15:2026-12-15:-:DESPESA_FINANCEIRA:Multa por atraso:true:2026-12-31'
  THEN RAISE NOTICE 'ok: caso 12 — a multa ja estornada sozinha fica como esta quando o pagamento da conta e cancelado';
  ELSE RAISE EXCEPTION 'FALHOU caso 12: %', pg_temp.multa('20000000-0000-0000-0000-000000000006'); END IF;
END $c$;

-- CASO 13: a nota de R$ 1.600 em 5 parcelas desiguais (333,33 / 333,33 / 333,34 / 500,00 / 100,00) com CBS 117 e IBS 13 destacados: o livro
-- fatia por parcela PROPORCIONAL ao valor dela, a ultima com o residuo (CBS 24,37 / 24,37 / 24,38 / 36,56 / 7,32; IBS 2,71 / 2,71 / 2,71 / 4,06 /
-- 0,81, os mesmos numeros que o resumo da parcela mostra, resumo-da-parcela.test.ts); e a baixa da 4a com multa apropria exatamente a fatia dela
DO $c$ DECLARE v_cbs text; v_ibs text; v_quarta uuid; BEGIN
  PERFORM public.estoque_registrar_nota_com_financeiro('20e08592-f957-4e72-b7eb-251387e34eb9', NULL,
   '{"origem":"MANUAL","chave":null,"numero":"555","serie":"1","emitida_em":"2026-12-01","data_entrada":"2026-12-01",
     "assinatura":"SEM_XML","xml_sha256":null,"regime":"LUCRO_REAL","segmento":"INDUSTRIALIZACAO","valor_total":1600,"destacados":{"cbs":117,"ibs":13,"is":null},
     "fornecedor":{"cnpj":"77777777000191","razao_social":"Perfis Ficticios Ltda","uf":"SP"},
     "itens":[{"nota_item":1,"codigo_fornecedor":"P-5","unidade_comercial":"UN","fator_conversao":1,"quantidade_comercial":16,"quantidade":16,
               "custo_unitario":100,"valor_bruto":1600,"credito_icms":0,"credito_pis":0,"credito_cofins":0,"credito_ipi":0,"nao_recuperavel":0,"valor_liquido":1600,
               "ligacao":{"novo":{"descricao":"PERFIL 555","ncm":null,"unidade_estoque":"UN","codigo_ligado":null}}}]}'::jsonb,
   '{"modo":"CONTAS_A_PAGAR","valor_a_pagar":1600,"forma":"BOLETO","grupo":"CUSTO_PRODUTOS","categoria":"Matéria Prima - Base dos produtos","parcelas":[
     {"numero":1,"vencimento":"2027-01-10","valor":333.33,"duplicata":"001","descricao":"NF 555-1 · Dup 001 (1/5)"},
     {"numero":2,"vencimento":"2027-02-10","valor":333.33,"duplicata":"002","descricao":"NF 555-1 · Dup 002 (2/5)"},
     {"numero":3,"vencimento":"2027-03-10","valor":333.34,"duplicata":"003","descricao":"NF 555-1 · Dup 003 (3/5)"},
     {"numero":4,"vencimento":"2027-04-10","valor":500,"duplicata":"004","descricao":"NF 555-1 · Dup 004 (4/5)"},
     {"numero":5,"vencimento":"2027-05-10","valor":100,"duplicata":"005","descricao":"NF 555-1 · Dup 005 (5/5)"}]}'::jsonb);
  SELECT string_agg(l.valor::text, ' / ' ORDER BY e.installment_number) FILTER (WHERE l.tributo = 'CBS'),
         string_agg(l.valor::text, ' / ' ORDER BY e.installment_number) FILTER (WHERE l.tributo = 'IBS')
    INTO v_cbs, v_ibs
    FROM public.credito_lancamento l JOIN public.cash_entries e ON e.id = l.cash_entry_id
   WHERE l.momento = 'LIQUIDACAO' AND e.description LIKE 'NF 555-1%';
  SELECT id INTO v_quarta FROM public.cash_entries WHERE description LIKE 'NF 555-1 · Dup 004%';
  PERFORM pg_temp.pagar(v_quarta, '2027-04-20', 7.5);
  IF v_cbs = '24.37 / 24.37 / 24.38 / 36.56 / 7.32' AND v_ibs = '2.71 / 2.71 / 2.71 / 4.06 / 0.81'
     AND pg_temp.livro(v_quarta) = 'CBS:36.56:LIQUIDACAO:APROPRIADO:2027-04-20,IBS:4.06:LIQUIDACAO:APROPRIADO:2027-04-20'
     AND (SELECT amount FROM public.cash_entries WHERE id = v_quarta) = 500
  THEN RAISE NOTICE 'ok: caso 13 — 5 parcelas desiguais: CBS e IBS fatiados proporcionais ao valor (a ultima com o residuo); a baixa da 4a (R$ 500 + multa R$ 7,50) apropria CBS 36,56 e IBS 4,06';
  ELSE RAISE EXCEPTION 'FALHOU caso 13: cbs=% ibs=% livro da 4a=%', v_cbs, v_ibs, pg_temp.livro(v_quarta); END IF;
END $c$;

-- CASO 14: o valor da parcela alterado a mao na baixa (dono do produto, 29/12/2026: "mantem a regra atual, o credito acompanha a nota"): a 5a
-- parcela da nota de 5 (R$ 100) paga com R$ 120 e multa, e a 3a (R$ 333,34) paga com R$ 300 pelo UPDATE da tela, sem multa: a fatia de CBS/IBS
-- apropriada e a ORIGINAL de cada uma (7,32 e 0,81; 24,38 e 2,71); nenhuma outra parcela muda; a soma do CBS da nota continua 117
DO $c$ DECLARE v_quinta uuid; v_terceira uuid; v_soma numeric; BEGIN
  SELECT id INTO v_quinta FROM public.cash_entries WHERE description LIKE 'NF 555-1 · Dup 005%';
  SELECT id INTO v_terceira FROM public.cash_entries WHERE description LIKE 'NF 555-1 · Dup 003%';
  PERFORM public.registrar_pagamento_com_multa('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, v_quinta, '2027-05-20', 'PIX', 120, NULL, 2);
  UPDATE public.cash_entries SET paid_date = '2027-03-15', amount = 300 WHERE id = v_terceira;
  SELECT sum(l.valor) INTO v_soma FROM public.credito_lancamento l JOIN public.cash_entries e ON e.id = l.cash_entry_id
   WHERE l.tributo = 'CBS' AND l.momento = 'LIQUIDACAO' AND e.description LIKE 'NF 555-1%';
  IF pg_temp.livro(v_quinta) = 'CBS:7.32:LIQUIDACAO:APROPRIADO:2027-05-20,IBS:0.81:LIQUIDACAO:APROPRIADO:2027-05-20'
     AND pg_temp.livro(v_terceira) = 'CBS:24.38:LIQUIDACAO:APROPRIADO:2027-03-15,IBS:2.71:LIQUIDACAO:APROPRIADO:2027-03-15'
     AND (SELECT amount FROM public.cash_entries WHERE id = v_quinta) = 120 AND v_soma = 117
  THEN RAISE NOTICE 'ok: caso 14 — o valor alterado a mao (R$ 120 no lugar de 100; R$ 300 no lugar de 333,34) apropria a fatia ORIGINAL (7,32 e 24,38 de CBS); a soma da nota continua 117';
  ELSE RAISE EXCEPTION 'FALHOU caso 14: 5a=% 3a=% soma=%', pg_temp.livro(v_quinta), pg_temp.livro(v_terceira), v_soma; END IF;
END $c$;

RESET ROLE;

-- CASO 11: a funcao e fechada ao authenticated (so pela rota, com o service_role), e o gatilho a ninguem
DO $c$ DECLARE fn text := 'chamou'; gt text := 'chamou'; BEGIN
  PERFORM set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
  SET LOCAL ROLE authenticated;
  BEGIN PERFORM public.registrar_pagamento_com_multa('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, '20000000-0000-0000-0000-000000000003', '2026-12-20', NULL, NULL, NULL, 1);
  EXCEPTION WHEN insufficient_privilege THEN fn := 'negado'; END;
  RESET ROLE;
  SET LOCAL ROLE service_role;
  BEGIN PERFORM public.multa_acompanha_a_conta(); EXCEPTION WHEN insufficient_privilege THEN gt := 'negado'; WHEN OTHERS THEN gt := 'outro: ' || SQLERRM; END;
  RESET ROLE;
  IF fn = 'negado' AND gt = 'negado' THEN RAISE NOTICE 'ok: caso 11 — a funcao negada ao authenticated; a do gatilho negada ao service_role';
  ELSE RAISE EXCEPTION 'FALHOU caso 11: fn=% gatilho=%', fn, gt; END IF;
END $c$;
