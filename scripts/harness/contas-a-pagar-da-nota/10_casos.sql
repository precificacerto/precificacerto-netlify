-- Os casos do harness da 20261228000002, sobre a base com a migracao aplicada DUAS vezes. Cada caso: NOTICE 'ok: ...' ou EXCEPTION 'FALHOU ...'.
-- A funcao roda como o service_role (quem a chama em producao e a rota, pelo supabaseAdmin). Notas e fornecedores ficticios.

CREATE TABLE public.h_notas (nome text PRIMARY KEY, j jsonb NOT NULL);
CREATE TABLE public.h_fin (nome text PRIMARY KEY, j jsonb NOT NULL);
GRANT SELECT ON public.h_notas, public.h_fin TO service_role;
INSERT INTO public.h_notas VALUES
 ('A1', '{"origem":"XML","chave":"35261211111111000191550010000001231000001230","numero":"123","serie":"1","emitida_em":"2026-12-01","data_entrada":"2026-12-01",
   "assinatura":"NAO_VERIFICADA","xml_sha256":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","regime":"LUCRO_REAL","segmento":"INDUSTRIALIZACAO","valor_total":1240,
   "fornecedor":{"cnpj":"11111111000191","razao_social":"Perfis Ficticios Ltda","uf":"SP"},
   "itens":[{"nota_item":1,"codigo_fornecedor":"P-10","unidade_comercial":"BR","fator_conversao":1,"quantidade_comercial":10,"quantidade":10,
             "custo_unitario":100,"valor_bruto":1240,"credito_icms":144,"credito_pis":16.5,"credito_cofins":76,"credito_ipi":3.5,"nao_recuperavel":0,"valor_liquido":1000,
             "ligacao":{"novo":{"descricao":"PERFIL FICTICIO 10","ncm":"39162000","unidade_estoque":"BR","codigo_ligado":"P-10"}}}]}'),
 ('A2', '{"origem":"XML","chave":"35261211111111000191550010000001241000001240","numero":"124","serie":"1","emitida_em":"2026-12-05","data_entrada":"2026-12-05",
   "assinatura":"NAO_VERIFICADA","xml_sha256":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","regime":"LUCRO_REAL","segmento":"INDUSTRIALIZACAO","valor_total":1100,
   "fornecedor":{"cnpj":"11111111000191","razao_social":"Perfis Ficticios Ltda","uf":"SP"},
   "itens":[{"nota_item":1,"codigo_fornecedor":"P-20","unidade_comercial":"BR","fator_conversao":1,"quantidade_comercial":10,"quantidade":10,
             "custo_unitario":110,"valor_bruto":1100,"credito_icms":0,"credito_pis":0,"credito_cofins":0,"credito_ipi":0,"nao_recuperavel":0,"valor_liquido":1100,
             "ligacao":{"novo":{"descricao":"PERFIL FICTICIO 20","ncm":"39162000","unidade_estoque":"BR","codigo_ligado":"P-20"}}}]}'),
 ('M1', '{"origem":"MANUAL","chave":null,"numero":"555","serie":"1","emitida_em":"2026-12-10","data_entrada":"2026-12-10",
   "assinatura":"SEM_XML","xml_sha256":null,"regime":"LUCRO_REAL","segmento":"INDUSTRIALIZACAO","valor_total":300,
   "fornecedor":{"cnpj":"22222222000191","razao_social":"Ferragens de Papel Ltda","uf":"MG"},
   "itens":[{"nota_item":1,"codigo_fornecedor":"F-1","unidade_comercial":"UN","fator_conversao":1,"quantidade_comercial":3,"quantidade":3,
             "custo_unitario":100,"valor_bruto":300,"credito_icms":0,"credito_pis":0,"credito_cofins":0,"credito_ipi":0,"nao_recuperavel":0,"valor_liquido":300,
             "ligacao":{"novo":{"descricao":"FERRAGEM FICTICIA","ncm":null,"unidade_estoque":"UN","codigo_ligado":null}}}]}');
INSERT INTO public.h_fin VALUES
 ('TRES', '{"modo":"CONTAS_A_PAGAR","valor_a_pagar":1240,"forma":"BOLETO","grupo":"CUSTO_PRODUTOS","categoria":"Matéria Prima - Base dos produtos","parcelas":[
   {"numero":1,"vencimento":"2026-12-31","valor":413.33,"duplicata":"001","descricao":"NF 123-1 · Dup 001 (1/3) · Perfis Ficticios Ltda · CNPJ 11.111.111/0001-91"},
   {"numero":2,"vencimento":"2027-01-30","valor":413.33,"duplicata":"002","descricao":"NF 123-1 · Dup 002 (2/3) · Perfis Ficticios Ltda · CNPJ 11.111.111/0001-91"},
   {"numero":3,"vencimento":"2027-03-01","valor":413.34,"duplicata":"003","descricao":"NF 123-1 · Dup 003 (3/3) · Perfis Ficticios Ltda · CNPJ 11.111.111/0001-91"}]}'),
 ('UMA_1100', '{"modo":"CONTAS_A_PAGAR","valor_a_pagar":1100,"forma":"PIX","grupo":"CUSTO_PRODUTOS","categoria":"Matéria Prima - Base dos produtos","parcelas":[
   {"numero":1,"vencimento":"2027-01-04","valor":1100,"duplicata":null,"descricao":"NF 124-1 (1/1) · Perfis Ficticios Ltda · CNPJ 11.111.111/0001-91"}]}');

SET ROLE service_role;
\set DP '''20e08592-f957-4e72-b7eb-251387e34eb9'''
\set U '''a0000000-0000-0000-0000-000000000001'''

-- CASO 1: o XML com 3 duplicatas gera 3 contas a pagar em aberto, com os vencimentos, a serie, a origem e a ligacao (i de n, duplicata)
DO $c$ DECLARE r jsonb; BEGIN
  r := public.estoque_registrar_nota_com_financeiro('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001',
        (SELECT j FROM public.h_notas WHERE nome = 'A1'), (SELECT j FROM public.h_fin WHERE nome = 'TRES'));
  IF (r ->> 'contas')::int = 3 AND (r ->> 'lotes')::int = 1
     AND (SELECT string_agg(due_date::text || '=' || amount::text, ',' ORDER BY installment_number) FROM public.cash_entries) = '2026-12-31=413.33,2027-01-30=413.33,2027-03-01=413.34'
     AND (SELECT count(*) FROM public.cash_entries WHERE type = 'EXPENSE' AND paid_date IS NULL AND origin_type = 'ESTOQUE_NOTA' AND origin_id = (r ->> 'nota_id')::uuid
            AND payment_method = 'BOLETO' AND expense_group = 'CUSTO_PRODUTOS' AND expense_category = 'Matéria Prima - Base dos produtos' AND recurrence_type = 'ONCE'
            AND installment_total = 3 AND installment_group_id = (r ->> 'serie')::uuid AND is_active) = 3
     AND (SELECT string_agg(parcela || '/' || de || ':' || duplicata, ',' ORDER BY parcela) FROM public.estoque_nota_parcela) = '1/3:001,2/3:002,3/3:003'
     AND (SELECT modo || ':' || valor_a_pagar || ':' || parcelas FROM public.estoque_nota_financeiro) = 'CONTAS_A_PAGAR:1240:3'
  THEN RAISE NOTICE 'ok: caso 1 — 3 duplicatas viram 3 contas a pagar em aberto (31/12, 30/01, 01/03; 413,33 + 413,33 + 413,34), ligadas a nota';
  ELSE RAISE EXCEPTION 'FALHOU caso 1: %', r; END IF;
END $c$;

-- CASO 2: a identificacao de cada parcela e LIDA pelo vinculo (nota e fornecedor), nao de uma copia: chave, CNPJ, duplicata e valor
DO $c$ DECLARE v text; BEGIN
  SELECT string_agg(n.chave || '|' || f.cnpj || '|' || f.razao_social || '|' || f.uf || '|' || n.numero || '-' || n.serie || '|' || p.duplicata || '|' || c.amount || '|' || n.valor_total, ';' ORDER BY p.parcela)
    INTO v FROM public.cash_entries c JOIN public.estoque_nota_parcela p ON p.cash_entry_id = c.id
    JOIN public.estoque_nota n ON n.id = p.nota_id AND n.id = c.origin_id JOIN public.estoque_fornecedor f ON f.id = n.fornecedor_id;
  IF v = '35261211111111000191550010000001231000001230|11111111000191|Perfis Ficticios Ltda|SP|123-1|001|413.33|1240;'
       || '35261211111111000191550010000001231000001230|11111111000191|Perfis Ficticios Ltda|SP|123-1|002|413.33|1240;'
       || '35261211111111000191550010000001231000001230|11111111000191|Perfis Ficticios Ltda|SP|123-1|003|413.34|1240'
  THEN RAISE NOTICE 'ok: caso 2 — cada conta a pagar le a chave, o CNPJ, a razao social, a UF, a duplicata, o valor e o total pelo vinculo';
  ELSE RAISE EXCEPTION 'FALHOU caso 2: %', v; END IF;
END $c$;

-- CASO 3: a mesma chave de novo nao duplica nem o estoque nem o financeiro (a recusa da nota vem antes de qualquer conta)
DO $c$ BEGIN
  BEGIN
    PERFORM public.estoque_registrar_nota_com_financeiro('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001',
      (SELECT j FROM public.h_notas WHERE nome = 'A1'), (SELECT j FROM public.h_fin WHERE nome = 'TRES'));
    RAISE EXCEPTION 'FALHOU caso 3: a chave repetida entrou';
  EXCEPTION WHEN unique_violation THEN
    IF SQLERRM LIKE 'nota ja importada: chave 3526%' AND (SELECT count(*) FROM public.estoque_lote) = 1 AND (SELECT count(*) FROM public.cash_entries) = 3
       AND (SELECT count(*) FROM public.estoque_nota_parcela) = 3 AND (SELECT count(*) FROM public.estoque_nota_financeiro) = 1
    THEN RAISE NOTICE 'ok: caso 3 — a chave repetida e recusada (23505): 1 lote, 3 contas, 3 ligacoes, como antes';
    ELSE RAISE EXCEPTION 'FALHOU caso 3: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 4: a soma que nao fecha o total da nota e recusada, e nada fica (nem a nota, nem o lote, nem conta)
DO $c$ BEGIN
  BEGIN
    PERFORM public.estoque_registrar_nota_com_financeiro('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001',
      (SELECT j FROM public.h_notas WHERE nome = 'A2'), jsonb_set((SELECT j FROM public.h_fin WHERE nome = 'UMA_1100'), '{parcelas,0,valor}', '1099.99'));
    RAISE EXCEPTION 'FALHOU caso 4: a soma que nao fecha entrou';
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM = 'a soma das parcelas (1099.99) nao fecha o total da nota (1100)' AND (SELECT count(*) FROM public.estoque_nota) = 1
       AND (SELECT count(*) FROM public.estoque_lote) = 1 AND (SELECT count(*) FROM public.cash_entries) = 3 AND (SELECT count(*) FROM public.estoque_item) = 1
    THEN RAISE NOTICE 'ok: caso 4 — a soma 1.099,99 contra o total 1.100,00 e recusada com os dois valores, e a nota inteira se desfaz';
    ELSE RAISE EXCEPTION 'FALHOU caso 4: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 5: a falha NO MEIO (o estoque ja gravado, a conta a pagar recusada pelo banco: um grupo de despesa que a cash_entries nao aceita)
-- desfaz tudo: nenhum lote sem conta a pagar, nenhuma conta sem lote
DO $c$ BEGIN
  BEGIN
    PERFORM public.estoque_registrar_nota_com_financeiro('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001',
      (SELECT j FROM public.h_notas WHERE nome = 'A2'), jsonb_set((SELECT j FROM public.h_fin WHERE nome = 'UMA_1100'), '{grupo}', '"GRUPO_QUE_NAO_EXISTE"'));
    RAISE EXCEPTION 'FALHOU caso 5: entrou';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM LIKE '%cash_entries_expense_group_check%' AND (SELECT count(*) FROM public.estoque_nota) = 1 AND (SELECT count(*) FROM public.estoque_lote) = 1
       AND (SELECT count(*) FROM public.estoque_movimento) = 1 AND (SELECT count(*) FROM public.estoque_nota_financeiro) = 1 AND (SELECT count(*) FROM public.cash_entries) = 3
    THEN RAISE NOTICE 'ok: caso 5 — a conta a pagar recusada depois do estoque gravado desfaz a nota, o lote e a entrada (atomico)';
    ELSE RAISE EXCEPTION 'FALHOU caso 5: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 6: sem a condicao (nem contas a pagar nem "sem financeiro"), o valor a pagar diferente do total da nota, a forma fora do caixa e o
-- valor com mais de 2 casas sao recusados (22023), e nada fica
DO $c$ DECLARE v_recusas int := 0; v_f jsonb := (SELECT j FROM public.h_fin WHERE nome = 'UMA_1100'); v_n jsonb := (SELECT j FROM public.h_notas WHERE nome = 'A2'); BEGIN
  BEGIN PERFORM public.estoque_registrar_nota_com_financeiro('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, v_n, '{}');
  EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM LIKE 'a nota precisa da condicao de pagamento%' THEN v_recusas := v_recusas + 1; END IF; END;
  BEGIN PERFORM public.estoque_registrar_nota_com_financeiro('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, v_n, jsonb_set(v_f, '{valor_a_pagar}', '1000'));
  EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM = 'o valor a pagar (1000) nao e o total da nota (1100)' THEN v_recusas := v_recusas + 1; END IF; END;
  BEGIN PERFORM public.estoque_registrar_nota_com_financeiro('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, v_n, jsonb_set(v_f, '{forma}', '"LANCAMENTOS_A_RECEBER"'));
  EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM = 'a forma de pagamento LANCAMENTOS_A_RECEBER nao e uma das do caixa' THEN v_recusas := v_recusas + 1; END IF; END;
  BEGIN PERFORM public.estoque_registrar_nota_com_financeiro('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, v_n, jsonb_set(v_f, '{parcelas,0,valor}', '1100.001'));
  EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM LIKE 'toda parcela precisa%' THEN v_recusas := v_recusas + 1; END IF; END;
  BEGIN PERFORM public.estoque_registrar_nota_com_financeiro('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, v_n, '{"modo":"SEM_FINANCEIRO","motivo":"  "}');
  EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM LIKE 'lancar sem financeiro exige o motivo%' THEN v_recusas := v_recusas + 1; END IF; END;
  IF v_recusas = 5 AND (SELECT count(*) FROM public.estoque_nota) = 1 AND (SELECT count(*) FROM public.cash_entries) = 3
  THEN RAISE NOTICE 'ok: caso 6 — sem condicao, valor que nao e o total, forma fora do caixa, centavo partido e "sem financeiro" sem motivo: 5 recusas, nada gravado';
  ELSE RAISE EXCEPTION 'FALHOU caso 6: % recusas', v_recusas; END IF;
END $c$;

-- CASO 7: "lancar sem financeiro" com o motivo: a nota entra no estoque, sem conta a pagar, e a escolha fica marcada na nota
DO $c$ DECLARE r jsonb; BEGIN
  r := public.estoque_registrar_nota_com_financeiro('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001',
        (SELECT j FROM public.h_notas WHERE nome = 'A2'), '{"modo":"SEM_FINANCEIRO","motivo":"pago pelo socio, acerto depois"}');
  IF (r ->> 'contas')::int = 0 AND (SELECT count(*) FROM public.estoque_lote) = 2 AND (SELECT count(*) FROM public.cash_entries) = 3
     AND (SELECT modo || ':' || motivo FROM public.estoque_nota_financeiro WHERE nota_id = (r ->> 'nota_id')::uuid) = 'SEM_FINANCEIRO:pago pelo socio, acerto depois'
  THEN RAISE NOTICE 'ok: caso 7 — sem financeiro, com o motivo: o lote entra, nenhuma conta, e a nota fica marcada';
  ELSE RAISE EXCEPTION 'FALHOU caso 7: %', r; END IF;
END $c$;

-- CASO 8: a entrada MANUAL com a condicao (duas parcelas informadas, uma com o numero do boleto) grava o lote e as contas
DO $c$ DECLARE r jsonb; BEGIN
  r := public.estoque_registrar_nota_com_financeiro('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001',
        (SELECT j FROM public.h_notas WHERE nome = 'M1'),
        '{"modo":"CONTAS_A_PAGAR","valor_a_pagar":300,"forma":"CHEQUE_PRE_DATADO","grupo":"CUSTO_PRODUTOS","categoria":"Fornecedores - Produtos para Revenda","parcelas":[
          {"numero":1,"vencimento":"2027-01-07","valor":150,"duplicata":"CH-77","descricao":"NF 555-1 · Dup CH-77 (1/2) · Ferragens de Papel Ltda · CNPJ 22.222.222/0001-91"},
          {"numero":2,"vencimento":"2027-01-14","valor":150,"duplicata":null,"descricao":"NF 555-1 (2/2) · Ferragens de Papel Ltda · CNPJ 22.222.222/0001-91"}]}');
  IF (r ->> 'contas')::int = 2 AND (SELECT origem FROM public.estoque_nota WHERE id = (r ->> 'nota_id')::uuid) = 'MANUAL'
     AND (SELECT count(*) FROM public.cash_entries WHERE origin_id = (r ->> 'nota_id')::uuid AND payment_method = 'CHEQUE_PRE_DATADO') = 2
     AND (SELECT string_agg(coalesce(duplicata, '-'), ',' ORDER BY parcela) FROM public.estoque_nota_parcela WHERE nota_id = (r ->> 'nota_id')::uuid) = 'CH-77,-'
  THEN RAISE NOTICE 'ok: caso 8 — a nota manual com a condicao grava o lote (MANUAL) e as 2 contas a pagar';
  ELSE RAISE EXCEPTION 'FALHOU caso 8: %', r; END IF;
END $c$;

-- CASO 9: o aceite e as ligacoes sao imutaveis para o service_role (nem UPDATE, nem DELETE)
DO $c$ DECLARE v_recusas int := 0; BEGIN
  BEGIN UPDATE public.estoque_nota_parcela SET duplicata = 'X'; EXCEPTION WHEN insufficient_privilege THEN v_recusas := v_recusas + 1; END;
  BEGIN UPDATE public.estoque_nota_financeiro SET motivo = 'x'; EXCEPTION WHEN insufficient_privilege THEN v_recusas := v_recusas + 1; END;
  BEGIN DELETE FROM public.estoque_nota_parcela; EXCEPTION WHEN insufficient_privilege THEN v_recusas := v_recusas + 1; END;
  IF v_recusas = 3 THEN RAISE NOTICE 'ok: caso 9 — a ligacao e o aceite sao imutaveis (UPDATE e DELETE recusados ao service_role)';
  ELSE RAISE EXCEPTION 'FALHOU caso 9: % recusas', v_recusas; END IF;
END $c$;

RESET ROLE;

-- CASO 10: a baixa e a exclusao continuam no Financeiro: o usuario da empresa paga uma parcela (UPDATE em cash_entries) e exclui outra; a
-- exclusao nao e barrada pela ligacao e deixa a parcela com o lancamento nulo (a nota continua dizendo que ela existiu)
DO $c$ DECLARE v_paga uuid; v_excluida uuid; v_n int; BEGIN
  SELECT cash_entry_id INTO v_paga FROM public.estoque_nota_parcela WHERE parcela = 1 AND duplicata = '001';
  SELECT cash_entry_id INTO v_excluida FROM public.estoque_nota_parcela WHERE parcela = 3 AND duplicata = '003';
  PERFORM set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
  SET LOCAL ROLE authenticated;
  UPDATE public.cash_entries SET paid_date = '2026-12-31' WHERE id = v_paga;
  DELETE FROM public.cash_entries WHERE id = v_excluida;
  RESET ROLE;
  SELECT count(*) INTO v_n FROM public.estoque_nota_parcela WHERE duplicata = '003' AND cash_entry_id IS NULL;
  IF v_n = 1 AND (SELECT paid_date FROM public.cash_entries WHERE id = v_paga) = '2026-12-31' AND (SELECT count(*) FROM public.estoque_nota_parcela) = 5
  THEN RAISE NOTICE 'ok: caso 10 — pagar e excluir seguem no Financeiro; a parcela excluida fica com o lancamento nulo, sem sumir';
  ELSE RAISE EXCEPTION 'FALHOU caso 10'; END IF;
END $c$;

-- CASO 11: authenticated e anon nao leem nem escrevem as tabelas novas por grant e nao executam a funcao; a outra empresa nao ve nada (RLS)
DO $c$ DECLARE v_recusas int := 0; v_n int; BEGIN
  PERFORM set_config('request.jwt.claim.sub', 'b0000000-0000-0000-0000-000000000001', true);
  SET LOCAL ROLE authenticated;
  BEGIN SELECT count(*) INTO v_n FROM public.estoque_nota_parcela; EXCEPTION WHEN insufficient_privilege THEN v_recusas := v_recusas + 1; END;
  BEGIN INSERT INTO public.estoque_nota_financeiro (nota_id, tenant_id, modo, motivo) VALUES (gen_random_uuid(), '14363adf-857e-48fe-9b18-1bceb7856ee9', 'SEM_FINANCEIRO', 'abc');
  EXCEPTION WHEN insufficient_privilege THEN v_recusas := v_recusas + 1; END;
  BEGIN PERFORM public.estoque_registrar_nota_com_financeiro('14363adf-857e-48fe-9b18-1bceb7856ee9', NULL, '{}', '{}');
  EXCEPTION WHEN insufficient_privilege THEN v_recusas := v_recusas + 1; END;
  SELECT count(*) INTO v_n FROM public.cash_entries;
  IF v_n = 0 THEN v_recusas := v_recusas + 1; END IF;
  RESET ROLE;
  SET LOCAL ROLE anon;
  BEGIN SELECT count(*) INTO v_n FROM public.estoque_nota_financeiro; EXCEPTION WHEN insufficient_privilege THEN v_recusas := v_recusas + 1; END;
  RESET ROLE;
  IF v_recusas = 5 THEN RAISE NOTICE 'ok: caso 11 — authenticated e anon nao leem, nao escrevem e nao executam; a outra empresa nao ve as contas da De Paula (5 de 5)';
  ELSE RAISE EXCEPTION 'FALHOU caso 11: % recusas', v_recusas; END IF;
END $c$;

-- CASO 12: a POLITICA (o dia em que alguem der SELECT a authenticated, a RLS ainda separa as empresas)
DO $c$ DECLARE v_dp int; v_outra int; BEGIN
  GRANT SELECT ON public.estoque_nota_parcela TO authenticated;
  PERFORM set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
  SET LOCAL ROLE authenticated; SELECT count(*) INTO v_dp FROM public.estoque_nota_parcela; RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', 'b0000000-0000-0000-0000-000000000001', true);
  SET LOCAL ROLE authenticated; SELECT count(*) INTO v_outra FROM public.estoque_nota_parcela; RESET ROLE;
  REVOKE SELECT ON public.estoque_nota_parcela FROM authenticated;
  IF v_dp = 5 AND v_outra = 0 THEN RAISE NOTICE 'ok: caso 12 — com SELECT dado, a politica mostra as 5 parcelas a De Paula e 0 a outra empresa';
  ELSE RAISE EXCEPTION 'FALHOU caso 12: % e %', v_dp, v_outra; END IF;
END $c$;
