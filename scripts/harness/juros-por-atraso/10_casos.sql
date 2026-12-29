-- Os casos do harness da 20261229000001 (os juros e a multa por atraso), sobre a base com a migracao aplicada DUAS vezes. Cada caso: NOTICE 'ok: ...' ou EXCEPTION 'FALHOU ...'.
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
CREATE FUNCTION pg_temp.pagar(p_conta uuid, p_pago date, p_juros numeric, p_tenant uuid DEFAULT '20e08592-f957-4e72-b7eb-251387e34eb9', p_multa numeric DEFAULT NULL)
RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.registrar_pagamento_com_acrescimos(p_tenant, 'a0000000-0000-0000-0000-000000000001', p_conta, p_pago, 'PIX', NULL, NULL, p_juros, p_multa) $$;
CREATE FUNCTION pg_temp.livro(p_conta uuid) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(tributo || ':' || valor || ':' || momento || ':' || status || ':' || coalesce(competencia::text, '-'), ',' ORDER BY tributo, momento), '')
    FROM public.credito_lancamento
   WHERE cash_entry_id = p_conta
      OR (cash_entry_id IS NULL AND estoque_nota_id = (SELECT origin_id FROM public.cash_entries WHERE id = p_conta AND origin_type = 'ESTOQUE_NOTA')) $$;
CREATE FUNCTION pg_temp.juros(p_conta uuid) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(amount || ':' || coalesce(paid_date::text, '-') || ':' || coalesce(due_date::text, '-') || ':' || coalesce(payment_method::text, '-') || ':'
         || expense_group || ':' || expense_category || ':' || is_active || ':' || coalesce(reversed_at::text, '-'), ',' ORDER BY created_at, id), '')
    FROM public.cash_entries WHERE origin_type = 'JUROS_POR_ATRASO' AND origin_id = p_conta $$;
CREATE FUNCTION pg_temp.multa(p_conta uuid) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(amount || ':' || coalesce(paid_date::text, '-') || ':' || coalesce(due_date::text, '-') || ':' || coalesce(payment_method::text, '-') || ':'
         || expense_group || ':' || expense_category || ':' || is_active || ':' || coalesce(reversed_at::text, '-'), ',' ORDER BY created_at, id), '')
    FROM public.cash_entries WHERE origin_type = 'MULTA_POR_ATRASO' AND origin_id = p_conta $$;
CREATE FUNCTION pg_temp.contagem() RETURNS text LANGUAGE sql AS $$
  SELECT (SELECT count(*) FROM public.cash_entries) || '/' || (SELECT count(*) FROM public.credito_lancamento) || '/'
      || (SELECT count(*) FROM public.cash_entries WHERE paid_date IS NOT NULL) $$;
CREATE FUNCTION pg_temp.recusa(p_conta uuid, p_juros numeric, p_estado text, p_frase text, p_tenant uuid DEFAULT '20e08592-f957-4e72-b7eb-251387e34eb9',
  p_multa numeric DEFAULT NULL) RETURNS text
LANGUAGE plpgsql AS $$
DECLARE v_antes text := pg_temp.contagem();
BEGIN
  BEGIN
    PERFORM pg_temp.pagar(p_conta, '2026-12-20', p_juros, p_tenant, p_multa);
    RETURN 'entrou';
  EXCEPTION WHEN OTHERS THEN
    IF SQLSTATE = p_estado AND SQLERRM LIKE p_frase || '%' AND pg_temp.contagem() = v_antes THEN RETURN 'ok'; END IF;
    RETURN SQLSTATE || ' ' || SQLERRM || ' ' || pg_temp.contagem() || ' antes ' || v_antes;
  END;
END $$;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA pg_temp TO service_role;
SET ROLE service_role;

-- CASO 1: a parcela de R$ 1.000 vencida em 10/12 e paga em 20/12 com R$ 25 de juros e R$ 10 de multa: a parcela segue R$ 1.000, paga em 20/12, o
-- vencimento intacto; dois lancamentos proprios, pagos em 20/12 na mesma forma: Despesa Financeira > Juros R$ 25 e > Multa por atraso R$ 10, com a
-- descricao da parcela de origem
DO $c$ DECLARE r jsonb; v text; d text; BEGIN
  IF pg_temp.livro(pg_temp.parcela()) <> 'CBS:9:LIQUIDACAO:A_APROPRIAR:-,IBS:1:LIQUIDACAO:A_APROPRIAR:-,ICMS:120:ENTRADA:APROPRIADO:2026-12-01' THEN
    RAISE EXCEPTION 'FALHOU caso 1 (o livro antes da baixa nao e o esperado): %', pg_temp.livro(pg_temp.parcela());
  END IF;
  r := pg_temp.pagar(pg_temp.parcela(), '2026-12-20', 25, p_multa => 10);
  SELECT amount || ':' || paid_date || ':' || due_date || ':' || payment_method INTO v FROM public.cash_entries WHERE id = pg_temp.parcela();
  SELECT description INTO d FROM public.cash_entries WHERE id = (r ->> 'juros_id')::uuid;
  IF v = '1000:2026-12-20:2026-12-10:PIX' AND (r ->> 'juros')::numeric = 25
     AND pg_temp.juros(pg_temp.parcela()) = '25:2026-12-20:2026-12-20:PIX:DESPESA_FINANCEIRA:Juros:true:-'
     AND d = 'Juros por atraso · NF 124-1 · Dup 001 (1/1) · Perfis Ficticios Ltda'
     AND pg_temp.multa(pg_temp.parcela()) = '10:2026-12-20:2026-12-20:PIX:DESPESA_FINANCEIRA:Multa por atraso:true:-'
     AND (SELECT description FROM public.cash_entries WHERE id = (r ->> 'multa_id')::uuid) = 'Multa por atraso · NF 124-1 · Dup 001 (1/1) · Perfis Ficticios Ltda'
     AND (r ->> 'multa')::numeric = 10
  THEN RAISE NOTICE 'ok: caso 1 — parcela de R$ 1.000 vencida, paga com R$ 25 de juros e R$ 10 de multa: a parcela segue R$ 1.000 (vencimento 10/12 intacto); Juros R$ 25 e Multa por atraso R$ 10 na despesa financeira, pagos em 20/12, com a NF na descricao';
  ELSE RAISE EXCEPTION 'FALHOU caso 1: parcela=% juros=% multa=% descricao=%', v, pg_temp.juros(pg_temp.parcela()), pg_temp.multa(pg_temp.parcela()), d; END IF;
END $c$;

-- CASO 2: o CBS e o IBS da parcela sao apropriados na data do pagamento sobre R$ 1.000 (as fatias 9 e 1, nao 9,23 e 1,03); o ICMS continua na
-- entrada (01/12); e os juros nao tem linha nenhuma no livro (nao geram credito) e nascem com o bloco antigo em zero
DO $c$ DECLARE v text; z text; BEGIN
  v := pg_temp.livro(pg_temp.parcela());
  SELECT string_agg(coalesce(valor_icms, -1) || ':' || coalesce(valor_pis, -1) || ':' || coalesce(valor_cofins, -1) || ':' || coalesce(valor_ipi, -1) || ':'
         || coalesce(valor_cbs, -1) || ':' || coalesce(valor_ibs, -1), ',') INTO z FROM public.cash_entries WHERE origin_type IN ('JUROS_POR_ATRASO', 'MULTA_POR_ATRASO');
  IF v = 'CBS:9:LIQUIDACAO:APROPRIADO:2026-12-20,IBS:1:LIQUIDACAO:APROPRIADO:2026-12-20,ICMS:120:ENTRADA:APROPRIADO:2026-12-01'
     AND NOT EXISTS (SELECT 1 FROM public.credito_lancamento c JOIN public.cash_entries e ON e.id = c.cash_entry_id WHERE e.origin_type IN ('JUROS_POR_ATRASO', 'MULTA_POR_ATRASO'))
     AND z = '0:0:0:0:0:0,0:0:0:0:0:0'
  THEN RAISE NOTICE 'ok: caso 2 — CBS 9 e IBS 1 apropriados em 20/12 sobre os R$ 1.000 da parcela; ICMS 120 na entrada (01/12); os juros e a multa sem credito';
  ELSE RAISE EXCEPTION 'FALHOU caso 2: livro=% bloco antigo dos juros=%', v, z; END IF;
END $c$;

-- CASO 3: juros de novo na mesma conta: recusado (23505), com o valor e a data dos que ja existem, e nada gravado
DO $c$ DECLARE v text; BEGIN
  v := pg_temp.recusa(pg_temp.parcela(), 5, '23505', 'acrescimos por atraso: a conta ' || pg_temp.parcela() || ' ja tem juros lancados (R$ 25 pagos em 2026-12-20)');
  IF v = 'ok' THEN RAISE NOTICE 'ok: caso 3 — juros de novo na mesma conta: recusado com o valor e a data dos que ja existem, nada gravado';
  ELSE RAISE EXCEPTION 'FALHOU caso 3: %', v; END IF;
END $c$;

-- CASO 4: "Cancelar pagamento" (a tela grava paid_date nulo): os juros sao inativados, nao apagados; o CBS/IBS volta a apropriar; o ICMS fica
DO $c$ DECLARE n int; BEGIN
  UPDATE public.cash_entries SET paid_date = NULL, payment_method = NULL WHERE id = pg_temp.parcela();
  SELECT count(*) INTO n FROM public.cash_entries WHERE origin_type IN ('JUROS_POR_ATRASO', 'MULTA_POR_ATRASO');
  IF pg_temp.juros(pg_temp.parcela()) = '25:2026-12-20:2026-12-20:PIX:DESPESA_FINANCEIRA:Juros:false:-' AND n = 2
     AND pg_temp.multa(pg_temp.parcela()) = '10:2026-12-20:2026-12-20:PIX:DESPESA_FINANCEIRA:Multa por atraso:false:-'
     AND pg_temp.livro(pg_temp.parcela()) = 'CBS:9:LIQUIDACAO:A_APROPRIAR:-,IBS:1:LIQUIDACAO:A_APROPRIAR:-,ICMS:120:ENTRADA:APROPRIADO:2026-12-01'
  THEN RAISE NOTICE 'ok: caso 4 — cancelar o pagamento inativa os juros e a multa (os lancamentos ficam, inativos); CBS/IBS voltam a apropriar; o ICMS fica na entrada';
  ELSE RAISE EXCEPTION 'FALHOU caso 4: juros=% n=% livro=%', pg_temp.juros(pg_temp.parcela()), n, pg_temp.livro(pg_temp.parcela()); END IF;
END $c$;

-- CASO 5: pagar de novo, agora com R$ 30 de juros, depois do cancelamento: aceito (os de antes estao inativos)
DO $c$ BEGIN
  PERFORM pg_temp.pagar(pg_temp.parcela(), '2026-12-22', 30, p_multa => 12);
  IF pg_temp.juros(pg_temp.parcela()) = '25:2026-12-20:2026-12-20:PIX:DESPESA_FINANCEIRA:Juros:false:-,30:2026-12-22:2026-12-22:PIX:DESPESA_FINANCEIRA:Juros:true:-'
     AND pg_temp.multa(pg_temp.parcela()) = '10:2026-12-20:2026-12-20:PIX:DESPESA_FINANCEIRA:Multa por atraso:false:-,12:2026-12-22:2026-12-22:PIX:DESPESA_FINANCEIRA:Multa por atraso:true:-'
  THEN RAISE NOTICE 'ok: caso 5 — depois de cancelar, a nova baixa lanca os juros novos; os antigos seguem inativos';
  ELSE RAISE EXCEPTION 'FALHOU caso 5: %', pg_temp.juros(pg_temp.parcela()); END IF;
END $c$;

-- CASO 6: estornar a parcela (como a tela: o espelho dela e o reversed_at): os juros sao estornados do mesmo jeito (espelho INCOME de R$ 30 na data
-- do estorno, origin ESTORNO; o original com reversed_at e o ponteiro), e o mes original fica intacto (os juros continuam pagos em 22/12)
DO $c$ DECLARE v text; w text; j uuid; m uuid; BEGIN
  SELECT id INTO j FROM public.cash_entries WHERE origin_type = 'JUROS_POR_ATRASO' AND is_active;
  SELECT id INTO m FROM public.cash_entries WHERE origin_type = 'MULTA_POR_ATRASO' AND is_active;
  UPDATE public.cash_entries SET reversed_at = '2027-01-05' WHERE id = pg_temp.parcela();
  SELECT string_agg(type || ':' || amount || ':' || paid_date || ':' || expense_category || ':' || description, ',') INTO v
    FROM public.cash_entries WHERE origin_type = 'ESTORNO' AND origin_id = j AND reversal_of_entry_id = j;
  SELECT string_agg(type || ':' || amount || ':' || paid_date || ':' || expense_category, ',') INTO w
    FROM public.cash_entries WHERE origin_type = 'ESTORNO' AND origin_id = m AND reversal_of_entry_id = m;
  IF v = 'INCOME:30:2027-01-05:Juros:Estorno — Juros por atraso · NF 124-1 · Dup 001 (1/1) · Perfis Ficticios Ltda'
     AND (SELECT reversal_entry_id IS NOT NULL AND reversed_at = '2027-01-05' AND paid_date = '2026-12-22' AND is_active FROM public.cash_entries WHERE id = j)
     AND w = 'INCOME:12:2027-01-05:Multa por atraso'
     AND (SELECT reversal_entry_id IS NOT NULL AND reversed_at = '2027-01-05' FROM public.cash_entries WHERE id = m)
  THEN RAISE NOTICE 'ok: caso 6 — estornar a parcela estorna tudo: os juros (espelho de R$ 30 em 05/01) e a multa (espelho de R$ 12; o original continua pago em 22/12)';
  ELSE RAISE EXCEPTION 'FALHOU caso 6: espelho=% multa=% juros=%', v, w, pg_temp.juros(pg_temp.parcela()); END IF;
END $c$;

-- CASO 7: inativar a conta (excluir pela tela) inativa os juros dela; excluir a linha (DELETE) tambem; e os juros ja estornados nao sao tocados
DO $c$ DECLARE a text; b text; BEGIN
  PERFORM pg_temp.pagar('20000000-0000-0000-0000-000000000001', '2026-12-20', 12.5);
  PERFORM pg_temp.pagar('20000000-0000-0000-0000-000000000002', '2026-12-20', NULL, p_multa => 4);
  UPDATE public.cash_entries SET is_active = false WHERE id = '20000000-0000-0000-0000-000000000001';
  a := pg_temp.juros('20000000-0000-0000-0000-000000000001');
  RESET ROLE;
  DELETE FROM public.cash_entries WHERE id = '20000000-0000-0000-0000-000000000002';
  SET LOCAL ROLE service_role;
  b := pg_temp.multa('20000000-0000-0000-0000-000000000002');
  IF a = '12.5:2026-12-20:2026-12-20:PIX:DESPESA_FINANCEIRA:Juros:false:-' AND b = '4:2026-12-20:2026-12-20:PIX:DESPESA_FINANCEIRA:Multa por atraso:false:-'
     AND (SELECT is_active FROM public.cash_entries WHERE origin_type = 'JUROS_POR_ATRASO' AND amount = 30)
  THEN RAISE NOTICE 'ok: caso 7 — inativar ou excluir a conta inativa os juros e a multa dela (a excluida so com multa) (o lancamento fica); os juros ja estornados nao sao tocados';
  ELSE RAISE EXCEPTION 'FALHOU caso 7: inativada=% excluida=%', a, b; END IF;
END $c$;

-- CASO 8: as recusas nomeadas (22023), sem nada gravado: juros vazio, zero, negativo e meio centavo; outra empresa; receita; conta inativa;
-- conta estornada; a propria conta de juros; o espelho de estorno
DO $c$ DECLARE v text[]; j uuid; e uuid; BEGIN
  SELECT id INTO j FROM public.cash_entries WHERE origin_type = 'JUROS_POR_ATRASO' AND amount = 30;
  SELECT id INTO e FROM public.cash_entries WHERE origin_type = 'ESTORNO' LIMIT 1;
  v := ARRAY[
    pg_temp.recusa('20000000-0000-0000-0000-000000000003', NULL, '22023', 'acrescimos por atraso: informe os juros, a multa ou os dois'),
    pg_temp.recusa('20000000-0000-0000-0000-000000000003', 0, '22023', 'juros por atraso: informe um valor maior que zero'),
    pg_temp.recusa('20000000-0000-0000-0000-000000000003', -3, '22023', 'juros por atraso: informe um valor maior que zero'),
    pg_temp.recusa('20000000-0000-0000-0000-000000000003', 1.005, '22023', 'juros por atraso: informe um valor maior que zero, em centavos (recebido: 1.005)'),
    pg_temp.recusa('20000000-0000-0000-0000-000000000003', NULL, '22023', 'multa por atraso: informe um valor maior que zero, em centavos (recebido: 0.005)', p_multa => 0.005),
    pg_temp.recusa('20000000-0000-0000-0000-000000000003', 5, '22023', 'multa por atraso: informe um valor maior que zero', p_multa => 0),
    pg_temp.recusa('20000000-0000-0000-0000-000000000005', 5, '22023', 'acrescimos por atraso: a conta 20000000-0000-0000-0000-000000000005 nao existe nesta empresa'),
    pg_temp.recusa('20000000-0000-0000-0000-000000000004', 5, '22023', 'acrescimos por atraso: a conta 20000000-0000-0000-0000-000000000004 e uma receita'),
    pg_temp.recusa('20000000-0000-0000-0000-000000000001', 5, '22023', 'acrescimos por atraso: a conta 20000000-0000-0000-0000-000000000001 esta inativa ou estornada'),
    pg_temp.recusa(pg_temp.parcela(), 5, '22023', 'acrescimos por atraso: a conta ' || pg_temp.parcela() || ' esta inativa ou estornada'),
    pg_temp.recusa(j, 5, '22023', 'acrescimos por atraso: a conta ' || j || ' esta inativa ou estornada'),
    pg_temp.recusa(e, 5, '22023', 'acrescimos por atraso: a conta ' || e || ' e uma receita')];
  IF v = ARRAY['ok','ok','ok','ok','ok','ok','ok','ok','ok','ok','ok','ok'] THEN RAISE NOTICE 'ok: caso 8 — as doze recusas nomeadas (a multa com meio centavo e zero entre elas), e nada gravado em nenhuma';
  ELSE RAISE EXCEPTION 'FALHOU caso 8: %', v; END IF;
END $c$;

-- CASO 9: a conta de juros ativa nao recebe juros (nem o espelho de estorno de uma despesa); a parcela nunca recebe o valor dos juros
DO $c$ DECLARE r jsonb; v text; BEGIN
  r := pg_temp.pagar('20000000-0000-0000-0000-000000000003', '2026-12-20', 2, p_multa => 3);
  v := pg_temp.recusa((r ->> 'juros_id')::uuid, 1, '22023', 'acrescimos por atraso: a conta ' || (r ->> 'juros_id') || ' ja e um lancamento de juros e nao recebe acrescimos');
  IF v = 'ok' AND pg_temp.recusa((r ->> 'multa_id')::uuid, 1, '22023', 'acrescimos por atraso: a conta ' || (r ->> 'multa_id') || ' ja e um lancamento de multa e nao recebe acrescimos') = 'ok' AND (SELECT amount FROM public.cash_entries WHERE id = '20000000-0000-0000-0000-000000000003') = 150
  THEN RAISE NOTICE 'ok: caso 9 — as contas de juros e de multa nao recebem acrescimos; a agua segue R$ 150';
  ELSE RAISE EXCEPTION 'FALHOU caso 9: %', v; END IF;
END $c$;

-- CASO 10: o valor e o vencimento que a tela manda (corrigir valor, reagendar) entram na baixa; sem eles, ficam como estavam
DO $c$ DECLARE v text; BEGIN
  RESET ROLE;
  INSERT INTO public.cash_entries (id, tenant_id, type, amount, due_date, description, origin_type, is_active)
    VALUES ('20000000-0000-0000-0000-000000000006', '20e08592-f957-4e72-b7eb-251387e34eb9', 'EXPENSE', 80, '2026-12-01', 'Telefone', 'MANUAL', true);
  SET LOCAL ROLE service_role;
  PERFORM public.registrar_pagamento_com_acrescimos('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, '20000000-0000-0000-0000-000000000006', '2026-12-15', NULL, 82, '2026-12-03', 1.1, NULL);
  SELECT amount || ':' || due_date || ':' || paid_date || ':' || coalesce(payment_method::text, '-') INTO v FROM public.cash_entries WHERE id = '20000000-0000-0000-0000-000000000006';
  IF v = '82:2026-12-03:2026-12-15:-' AND pg_temp.juros('20000000-0000-0000-0000-000000000006') = '1.1:2026-12-15:2026-12-15:-:DESPESA_FINANCEIRA:Juros:true:-'
  THEN RAISE NOTICE 'ok: caso 10 — o valor e o vencimento da tela entram na baixa; sem forma, a conta e os juros ficam sem forma';
  ELSE RAISE EXCEPTION 'FALHOU caso 10: % | %', v, pg_temp.juros('20000000-0000-0000-0000-000000000006'); END IF;
END $c$;

-- CASO 12: os juros estornados sozinhos (o botao Estornar da propria conta de juros) nao sao inativados quando o pagamento da conta e cancelado:
-- o espelho deles continua valendo, e inativar so o original deixaria o espelho sem par
DO $c$ DECLARE j uuid; BEGIN
  SELECT id INTO j FROM public.cash_entries WHERE origin_type = 'JUROS_POR_ATRASO' AND origin_id = '20000000-0000-0000-0000-000000000006';
  UPDATE public.cash_entries SET reversed_at = '2026-12-31' WHERE id = j;
  UPDATE public.cash_entries SET paid_date = NULL WHERE id = '20000000-0000-0000-0000-000000000006';
  IF pg_temp.juros('20000000-0000-0000-0000-000000000006') = '1.1:2026-12-15:2026-12-15:-:DESPESA_FINANCEIRA:Juros:true:2026-12-31'
  THEN RAISE NOTICE 'ok: caso 12 — os juros ja estornados sozinhos ficam como estao quando o pagamento da conta e cancelado';
  ELSE RAISE EXCEPTION 'FALHOU caso 12: %', pg_temp.juros('20000000-0000-0000-0000-000000000006'); END IF;
END $c$;

RESET ROLE;

-- CASO 11: a funcao e fechada ao authenticated (so pela rota, com o service_role), e o gatilho a ninguem
DO $c$ DECLARE fn text := 'chamou'; gt text := 'chamou'; BEGIN
  PERFORM set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
  SET LOCAL ROLE authenticated;
  BEGIN PERFORM public.registrar_pagamento_com_acrescimos('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, '20000000-0000-0000-0000-000000000003', '2026-12-20', NULL, NULL, NULL, 1, NULL);
  EXCEPTION WHEN insufficient_privilege THEN fn := 'negado'; END;
  RESET ROLE;
  SET LOCAL ROLE service_role;
  BEGIN PERFORM public.acrescimos_acompanham_a_conta(); EXCEPTION WHEN insufficient_privilege THEN gt := 'negado'; WHEN OTHERS THEN gt := 'outro: ' || SQLERRM; END;
  RESET ROLE;
  IF fn = 'negado' AND gt = 'negado' THEN RAISE NOTICE 'ok: caso 11 — a funcao negada ao authenticated; a do gatilho negada ao service_role';
  ELSE RAISE EXCEPTION 'FALHOU caso 11: fn=% gatilho=%', fn, gt; END IF;
END $c$;
