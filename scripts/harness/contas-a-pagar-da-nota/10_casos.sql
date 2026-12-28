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
  EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM LIKE 'toda parcela nova precisa%' THEN v_recusas := v_recusas + 1; END IF; END;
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

-- ── O LIVRO DE CREDITOS ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
INSERT INTO public.h_notas VALUES
 ('C1', '{"origem":"XML","chave":"35261233333333000191550010000003001000003000","numero":"300","serie":"1","emitida_em":"2026-12-20","data_entrada":"2026-12-20",
   "assinatura":"NAO_VERIFICADA","xml_sha256":"cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc","regime":"LUCRO_REAL","segmento":"INDUSTRIALIZACAO","valor_total":3000,
   "destacados":{"cbs":270,"ibs":10,"is":5},
   "fornecedor":{"cnpj":"33333333000191","razao_social":"Vidros Ficticios Ltda","uf":"PR"},
   "itens":[{"nota_item":1,"codigo_fornecedor":"V-1","unidade_comercial":"M2","fator_conversao":1,"quantidade_comercial":10,"quantidade":10,
             "custo_unitario":264,"valor_bruto":3000,"credito_icms":360,"credito_pis":0,"credito_cofins":0,"credito_ipi":0,"nao_recuperavel":5,"valor_liquido":2640,
             "ligacao":{"novo":{"descricao":"VIDRO FICTICIO","ncm":null,"unidade_estoque":"M2","codigo_ligado":null}}}]}'),
 ('C2', '{"origem":"XML","chave":"35270133333333000191550010000003011000003010","numero":"301","serie":"1","emitida_em":"2027-01-10","data_entrada":"2027-01-10",
   "assinatura":"NAO_VERIFICADA","xml_sha256":"dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd","regime":"LUCRO_REAL","segmento":"INDUSTRIALIZACAO","valor_total":100,
   "destacados":{"cbs":9,"ibs":null,"is":null},
   "fornecedor":{"cnpj":"33333333000191","razao_social":"Vidros Ficticios Ltda","uf":"PR"},
   "itens":[{"nota_item":1,"codigo_fornecedor":"V-2","unidade_comercial":"M2","fator_conversao":1,"quantidade_comercial":1,"quantidade":1,
             "custo_unitario":100,"valor_bruto":100,"credito_icms":0,"credito_pis":0,"credito_cofins":0,"credito_ipi":0,"nao_recuperavel":0,"valor_liquido":100,
             "ligacao":{"novo":{"descricao":"VIDRO FICTICIO 2","ncm":null,"unidade_estoque":"M2","codigo_ligado":null}}}]}');
INSERT INTO public.h_fin VALUES
 ('C1_TRES', '{"modo":"CONTAS_A_PAGAR","valor_a_pagar":3000,"forma":"BOLETO","grupo":"CUSTO_PRODUTOS","categoria":"Matéria Prima - Base dos produtos","parcelas":[
   {"numero":1,"vencimento":"2027-01-19","valor":1000,"duplicata":"1","descricao":"NF 300-1 · Dup 1 (1/3) · Vidros Ficticios Ltda · CNPJ 33.333.333/0001-91"},
   {"numero":2,"vencimento":"2027-02-18","valor":1000,"duplicata":"2","descricao":"NF 300-1 · Dup 2 (2/3) · Vidros Ficticios Ltda · CNPJ 33.333.333/0001-91"},
   {"numero":3,"vencimento":"2027-03-20","valor":1000,"duplicata":"3","descricao":"NF 300-1 · Dup 3 (3/3) · Vidros Ficticios Ltda · CNPJ 33.333.333/0001-91"}]}'),
 ('C2_UMA', '{"modo":"CONTAS_A_PAGAR","valor_a_pagar":100,"forma":"PIX","grupo":"CUSTO_PRODUTOS","categoria":"Matéria Prima - Base dos produtos","parcelas":[
   {"numero":1,"vencimento":"2027-02-10","valor":100,"duplicata":null,"descricao":"NF 301-1 (1/1) · Vidros Ficticios Ltda · CNPJ 33.333.333/0001-91"}]}');

SET ROLE service_role;

-- CASO 13: a nota de R$ 3.000 com CBS de R$ 270 em 3 parcelas: 90/90/90 "a apropriar", uma por conta a pagar, marcadas ano de teste (2026);
-- o IBS de R$ 10 vira 3,33 + 3,33 + 3,34 (o centavo na ultima); o IS nao vira credito (fica so no destacado da nota)
DO $c$ DECLARE r jsonb; BEGIN
  r := public.estoque_registrar_nota_com_financeiro('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, (SELECT j FROM public.h_notas WHERE nome = 'C1'), (SELECT j FROM public.h_fin WHERE nome = 'C1_TRES'));
  IF (SELECT string_agg(c.valor || ':' || c.status || ':' || c.ano_teste || ':' || coalesce(c.competencia::text, '-'), ',' ORDER BY e.installment_number)
        FROM public.credito_lancamento c JOIN public.cash_entries e ON e.id = c.cash_entry_id WHERE c.tributo = 'CBS' AND c.estoque_nota_id = (r ->> 'nota_id')::uuid) = '90.00:A_APROPRIAR:true:-,90.00:A_APROPRIAR:true:-,90.00:A_APROPRIAR:true:-'
     AND (SELECT string_agg(c.valor::text, ',' ORDER BY e.installment_number) FROM public.credito_lancamento c JOIN public.cash_entries e ON e.id = c.cash_entry_id
           WHERE c.tributo = 'IBS' AND c.momento = 'LIQUIDACAO' AND c.documento_tipo = 'NFE') = '3.33,3.33,3.34'
     AND (SELECT count(*) FROM public.credito_lancamento WHERE tributo NOT IN ('ICMS', 'PIS', 'COFINS', 'IPI', 'CBS', 'IBS')) = 0
     AND (SELECT is_destacado FROM public.estoque_nota_financeiro WHERE nota_id = (r ->> 'nota_id')::uuid) = 5
  THEN RAISE NOTICE 'ok: caso 13 — CBS 270 em 3 parcelas: 90/90/90 a apropriar (ano de teste); IBS 10 = 3,33 + 3,33 + 3,34; o IS nao credita';
  ELSE RAISE EXCEPTION 'FALHOU caso 13: %', r; END IF;
END $c$;

-- CASO 14: o ICMS (e PIS, COFINS, IPI) se apropria na DATA DE ENTRADA, integral, pela soma dos lotes, com o documento da nota
DO $c$ BEGIN
  IF (SELECT string_agg(c.tributo || '=' || c.valor || '@' || c.competencia, ',' ORDER BY c.tributo) FROM public.credito_lancamento c JOIN public.estoque_nota n ON n.id = c.estoque_nota_id
        WHERE n.numero = '300' AND c.momento = 'ENTRADA' AND c.status = 'APROPRIADO' AND c.cash_entry_id IS NULL AND NOT c.ano_teste) = 'ICMS=360@2026-12-20'
     AND (SELECT string_agg(c.tributo || '=' || c.valor || '@' || c.competencia, ',' ORDER BY c.tributo) FROM public.credito_lancamento c JOIN public.estoque_nota n ON n.id = c.estoque_nota_id
        WHERE n.numero = '123' AND c.momento = 'ENTRADA') = 'COFINS=76@2026-12-01,ICMS=144@2026-12-01,IPI=3.5@2026-12-01,PIS=16.5@2026-12-01'
  THEN RAISE NOTICE 'ok: caso 14 — ICMS 360 apropriado na entrada (20/12/2026); a nota 123 leva ICMS, PIS, COFINS e IPI na data de entrada';
  ELSE RAISE EXCEPTION 'FALHOU caso 14'; END IF;
END $c$;

RESET ROLE;

-- CASO 15: a BAIXA da 1a parcela pelo Financeiro (o usuario da empresa grava paid_date) deixa os 90 da 1a "apropriado" na data do pagamento,
-- e as outras duas continuam "a apropriar"
DO $c$ DECLARE v_e uuid; BEGIN
  SELECT e.id INTO v_e FROM public.cash_entries e JOIN public.estoque_nota n ON n.id = e.origin_id WHERE n.numero = '300' AND e.installment_number = 1;
  PERFORM set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
  SET LOCAL ROLE authenticated;
  UPDATE public.cash_entries SET paid_date = '2027-01-18', payment_method = 'BOLETO' WHERE id = v_e;
  RESET ROLE;
  IF (SELECT status || '@' || competencia FROM public.credito_lancamento WHERE cash_entry_id = v_e AND tributo = 'CBS') = 'APROPRIADO@2027-01-18'
     AND (SELECT status || '@' || competencia FROM public.credito_lancamento WHERE cash_entry_id = v_e AND tributo = 'IBS') = 'APROPRIADO@2027-01-18'
     AND (SELECT count(*) FROM public.credito_lancamento c JOIN public.cash_entries e ON e.id = c.cash_entry_id JOIN public.estoque_nota n ON n.id = e.origin_id
           WHERE n.numero = '300' AND c.status = 'A_APROPRIAR') = 4
  THEN RAISE NOTICE 'ok: caso 15 — a baixa da 1a parcela apropria os 90 de CBS (e os 3,33 de IBS) em 18/01/2027; as outras seguem a apropriar';
  ELSE RAISE EXCEPTION 'FALHOU caso 15'; END IF;
END $c$;

-- CASO 16: o ESTORNO da baixa (reversed_at, como a tela grava) volta a "a apropriar"; pagar de novo apropria; CANCELAR o pagamento
-- (paid_date nulo) volta a "a apropriar"; EXCLUIR a conta deixa o credito ESTORNADO, com a origem nula
DO $c$ DECLARE v_e uuid; v_e2 uuid; v1 text; v2 text; v3 text; v4 text; BEGIN
  SELECT e.id INTO v_e FROM public.cash_entries e JOIN public.estoque_nota n ON n.id = e.origin_id WHERE n.numero = '300' AND e.installment_number = 1;
  SELECT e.id INTO v_e2 FROM public.cash_entries e JOIN public.estoque_nota n ON n.id = e.origin_id WHERE n.numero = '300' AND e.installment_number = 2;
  PERFORM set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
  SET LOCAL ROLE authenticated;
  UPDATE public.cash_entries SET reversed_at = '2027-01-20' WHERE id = v_e;
  RESET ROLE;
  SELECT status || '@' || coalesce(competencia::text, '-') INTO v1 FROM public.credito_lancamento WHERE cash_entry_id = v_e AND tributo = 'CBS';
  SET LOCAL ROLE authenticated;
  UPDATE public.cash_entries SET paid_date = '2027-02-17' WHERE id = v_e2;
  RESET ROLE;
  IF (SELECT status FROM public.credito_lancamento WHERE cash_entry_id = v_e2 AND tributo = 'CBS') <> 'APROPRIADO' THEN RAISE EXCEPTION 'FALHOU caso 16: pagar nao apropriou'; END IF;
  SET LOCAL ROLE authenticated;
  UPDATE public.cash_entries SET paid_date = NULL WHERE id = v_e2;
  RESET ROLE;
  SELECT status || '@' || coalesce(competencia::text, '-') INTO v2 FROM public.credito_lancamento WHERE cash_entry_id = v_e2 AND tributo = 'CBS';
  SET LOCAL ROLE authenticated;
  DELETE FROM public.cash_entries WHERE id = v_e2;
  RESET ROLE;
  SELECT string_agg(status || ':' || coalesce(cash_entry_id::text, 'nula'), ',') INTO v3 FROM public.credito_lancamento c JOIN public.estoque_nota n ON n.id = c.estoque_nota_id
   WHERE n.numero = '300' AND c.momento = 'LIQUIDACAO' AND c.tributo = 'CBS' AND c.status = 'ESTORNADO';
  SELECT count(*)::text INTO v4 FROM public.credito_lancamento c JOIN public.estoque_nota n ON n.id = c.estoque_nota_id WHERE n.numero = '300' AND c.momento = 'LIQUIDACAO';
  IF v1 = 'A_APROPRIAR@-' AND v2 = 'A_APROPRIAR@-' AND v3 = 'ESTORNADO:nula' AND v4 = '6'
  THEN RAISE NOTICE 'ok: caso 16 — estornar a baixa e cancelar o pagamento voltam a "a apropriar"; excluir a conta estorna o credito (a linha fica, sem a origem)';
  ELSE RAISE EXCEPTION 'FALHOU caso 16: % | % | % | %', v1, v2, v3, v4; END IF;
END $c$;

-- CASO 17: a nota de 2027 nao e ano de teste; os lancamentos sem credito (os da nota 123, sem CBS/IBS) nao sao tocados pelo gatilho
SET ROLE service_role;
DO $c$ DECLARE r jsonb; BEGIN
  r := public.estoque_registrar_nota_com_financeiro('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, (SELECT j FROM public.h_notas WHERE nome = 'C2'), (SELECT j FROM public.h_fin WHERE nome = 'C2_UMA'));
  IF (SELECT valor || ':' || ano_teste FROM public.credito_lancamento WHERE estoque_nota_id = (r ->> 'nota_id')::uuid AND tributo = 'CBS') = '9:false'
     AND NOT EXISTS (SELECT 1 FROM public.credito_lancamento WHERE estoque_nota_id = (r ->> 'nota_id')::uuid AND tributo = 'IBS')
  THEN RAISE NOTICE 'ok: caso 17 — a nota de 2027 grava o CBS sem a marca de ano de teste; sem IBS destacado, nenhuma linha de IBS';
  ELSE RAISE EXCEPTION 'FALHOU caso 17: %', r; END IF;
END $c$;

-- CASO 18: a idempotencia do livro: a nota repetida nao cria credito; a linha repetida (mesmo documento e tributo na entrada; mesma conta e
-- tributo na liquidacao) e recusada pelos indices unicos; o service_role nao altera o livro
RESET ROLE;
DO $c$ DECLARE v_antes int; v_recusas int := 0; v_nota uuid; v_conta uuid; BEGIN
  SELECT count(*) INTO v_antes FROM public.credito_lancamento;
  SELECT id INTO v_nota FROM public.estoque_nota WHERE numero = '300';
  SELECT cash_entry_id INTO v_conta FROM public.credito_lancamento WHERE tributo = 'CBS' AND status = 'A_APROPRIAR' LIMIT 1;
  SET LOCAL ROLE service_role;
  BEGIN PERFORM public.estoque_registrar_nota_com_financeiro('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, (SELECT j FROM public.h_notas WHERE nome = 'C1'), (SELECT j FROM public.h_fin WHERE nome = 'C1_TRES'));
  EXCEPTION WHEN unique_violation THEN v_recusas := v_recusas + 1; END;
  BEGIN INSERT INTO public.credito_lancamento (tenant_id, tributo, valor, momento, status, competencia, ano_teste, documento_tipo, estoque_nota_id)
    VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'ICMS', 1, 'ENTRADA', 'APROPRIADO', '2026-12-20', false, 'NFE', v_nota);
  EXCEPTION WHEN unique_violation THEN v_recusas := v_recusas + 1; END;
  BEGIN INSERT INTO public.credito_lancamento (tenant_id, tributo, valor, momento, status, ano_teste, cash_entry_id)
    VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'CBS', 1, 'LIQUIDACAO', 'A_APROPRIAR', true, v_conta);
  EXCEPTION WHEN unique_violation THEN v_recusas := v_recusas + 1; END;
  BEGIN UPDATE public.credito_lancamento SET status = 'APROPRIADO', competencia = current_date; EXCEPTION WHEN insufficient_privilege THEN v_recusas := v_recusas + 1; END;
  BEGIN INSERT INTO public.credito_lancamento (tenant_id, tributo, valor, momento, status, competencia, ano_teste, documento_tipo, estoque_nota_id)
    VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'CBS', 1, 'ENTRADA', 'APROPRIADO', current_date, false, 'NFE', v_nota);
  EXCEPTION WHEN check_violation THEN v_recusas := v_recusas + 1; END;
  RESET ROLE;
  IF v_recusas = 5 AND (SELECT count(*) FROM public.credito_lancamento) = v_antes
  THEN RAISE NOTICE 'ok: caso 18 — nota repetida, linha repetida (entrada e liquidacao), UPDATE do service_role e CBS na entrada: 5 recusas, o livro igual';
  ELSE RAISE EXCEPTION 'FALHOU caso 18: % recusas', v_recusas; END IF;
END $c$;

-- ── O PASSADO: a parcela ja paga e a conta que ja existe ───────────────────────────────────────────────────────────────────────────────────
INSERT INTO public.h_notas VALUES
 ('D1', '{"origem":"XML","chave":"35261044444444000191550010000004001000004000","numero":"400","serie":"1","emitida_em":"2026-10-01","data_entrada":"2026-10-01",
   "assinatura":"NAO_VERIFICADA","xml_sha256":"eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee","regime":"LUCRO_REAL","segmento":"INDUSTRIALIZACAO","valor_total":3000,
   "destacados":{"cbs":270,"ibs":null,"is":null},
   "fornecedor":{"cnpj":"44444444000191","razao_social":"Ferragens Antigas Ltda","uf":"SC"},
   "itens":[{"nota_item":1,"codigo_fornecedor":"FA-1","unidade_comercial":"UN","fator_conversao":1,"quantidade_comercial":10,"quantidade":10,
             "custo_unitario":300,"valor_bruto":3000,"credito_icms":0,"credito_pis":0,"credito_cofins":0,"credito_ipi":0,"nao_recuperavel":0,"valor_liquido":3000,
             "ligacao":{"novo":{"descricao":"FERRAGEM ANTIGA","ncm":null,"unidade_estoque":"UN","codigo_ligado":null}}}]}'),
 ('D2', '{"origem":"XML","chave":"35261044444444000191550010000004011000004010","numero":"401","serie":"1","emitida_em":"2026-10-05","data_entrada":"2026-10-05",
   "assinatura":"NAO_VERIFICADA","xml_sha256":"ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff","regime":"LUCRO_REAL","segmento":"INDUSTRIALIZACAO","valor_total":3000,
   "destacados":{"cbs":270,"ibs":null,"is":null},
   "fornecedor":{"cnpj":"44444444000191","razao_social":"Ferragens Antigas Ltda","uf":"SC"},
   "itens":[{"nota_item":1,"codigo_fornecedor":"FA-2","unidade_comercial":"UN","fator_conversao":1,"quantidade_comercial":10,"quantidade":10,
             "custo_unitario":300,"valor_bruto":3000,"credito_icms":0,"credito_pis":0,"credito_cofins":0,"credito_ipi":0,"nao_recuperavel":0,"valor_liquido":3000,
             "ligacao":{"novo":{"descricao":"FERRAGEM ANTIGA 2","ncm":null,"unidade_estoque":"UN","codigo_ligado":null}}}]}');
-- o passado no Fluxo de Caixa: dois boletos do fornecedor lancados a mao, um pago e um em aberto, e uma receita
INSERT INTO public.cash_entries (id, tenant_id, type, amount, due_date, paid_date, description, origin_type, recurrence_type, payment_method, expense_group, expense_category, is_active) VALUES
 ('f0000000-0000-0000-0000-000000000001', '20e08592-f957-4e72-b7eb-251387e34eb9', 'EXPENSE', 1000, '2026-11-04', '2026-11-03', 'Boleto Ferragens Antigas 1/3', 'MANUAL', 'ONCE', 'BOLETO', 'CUSTO_PRODUTOS', 'Matéria Prima - Base dos produtos', true),
 ('f0000000-0000-0000-0000-000000000002', '20e08592-f957-4e72-b7eb-251387e34eb9', 'EXPENSE', 1000, '2026-12-04', NULL, 'Boleto Ferragens Antigas 2/3', 'RECURRING_EXPENSE', 'ONCE', 'BOLETO', 'CUSTO_PRODUTOS', 'Matéria Prima - Base dos produtos', true),
 ('f0000000-0000-0000-0000-000000000003', '20e08592-f957-4e72-b7eb-251387e34eb9', 'INCOME', 1000, '2026-11-04', NULL, 'Receita qualquer', 'MANUAL', 'ONCE', 'PIX', NULL, NULL, true),
 ('f0000000-0000-0000-0000-000000000004', '14363adf-857e-48fe-9b18-1bceb7856ee9', 'EXPENSE', 1000, '2026-11-04', NULL, 'Boleto de outra empresa', 'MANUAL', 'ONCE', 'BOLETO', 'CUSTO_PRODUTOS', 'Matéria Prima - Base dos produtos', true);
CREATE TABLE public.h_antes AS SELECT id, amount, due_date, paid_date, description, origin_type, origin_id, expense_category, installment_group_id, payment_method FROM public.cash_entries WHERE id::text LIKE 'f0000000%';
GRANT SELECT ON public.h_antes TO service_role;

SET ROLE service_role;

-- CASO 19: a nota antiga de 3 parcelas, 2 ja pagas (datas no passado) e 1 em aberto: 2 contas pagas nas datas, 1 aberta; o CBS das pagas
-- apropriado nas datas do pagamento, o da aberta a apropriar
DO $c$ DECLARE r jsonb; BEGIN
  r := public.estoque_registrar_nota_com_financeiro('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, (SELECT j FROM public.h_notas WHERE nome = 'D1'),
    '{"modo":"CONTAS_A_PAGAR","valor_a_pagar":3000,"forma":"BOLETO","grupo":"CUSTO_PRODUTOS","categoria":"Matéria Prima - Base dos produtos","parcelas":[
      {"numero":1,"vencimento":"2026-10-31","valor":1000,"duplicata":"1","paga_em":"2026-10-30","descricao":"NF 400-1 · Dup 1 (1/3) · Ferragens Antigas Ltda · CNPJ 44.444.444/0001-91"},
      {"numero":2,"vencimento":"2026-11-30","valor":1000,"duplicata":"2","paga_em":"2026-11-29","descricao":"NF 400-1 · Dup 2 (2/3) · Ferragens Antigas Ltda · CNPJ 44.444.444/0001-91"},
      {"numero":3,"vencimento":"2026-12-30","valor":1000,"duplicata":"3","descricao":"NF 400-1 · Dup 3 (3/3) · Ferragens Antigas Ltda · CNPJ 44.444.444/0001-91"}]}');
  IF (SELECT string_agg(e.installment_number || ':' || coalesce(e.paid_date::text, 'aberta') || ':' || c.status || ':' || coalesce(c.competencia::text, '-'), ',' ORDER BY e.installment_number)
        FROM public.cash_entries e JOIN public.credito_lancamento c ON c.cash_entry_id = e.id AND c.tributo = 'CBS'
       WHERE e.origin_id = (r ->> 'nota_id')::uuid) = '1:2026-10-30:APROPRIADO:2026-10-30,2:2026-11-29:APROPRIADO:2026-11-29,3:aberta:A_APROPRIAR:-'
     AND (r ->> 'contas')::int = 3 AND (r ->> 'vinculadas')::int = 0
  THEN RAISE NOTICE 'ok: caso 19 — a nota antiga: 2 parcelas ja pagas (30/10 e 29/11) com o CBS apropriado nessas datas, 1 em aberto a apropriar';
  ELSE RAISE EXCEPTION 'FALHOU caso 19: %', r; END IF;
END $c$;

-- CASO 20: VINCULAR a 1a parcela ao boleto pago que ja existe e a 2a ao em aberto: nenhuma conta nova para elas; o credito herda o status
-- (apropriado em 03/11, a data do pagamento existente; a apropriar); a soma usa o valor que a conta TEM (o enviado, 999, e ignorado); a
-- conta existente continua igual (valor, datas, descricao, categoria, origem, serie, forma)
DO $c$ DECLARE r jsonb; v_antes int; BEGIN
  SELECT count(*) INTO v_antes FROM public.cash_entries;
  r := public.estoque_registrar_nota_com_financeiro('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, (SELECT j FROM public.h_notas WHERE nome = 'D2'),
    '{"modo":"CONTAS_A_PAGAR","valor_a_pagar":3000,"forma":"BOLETO","grupo":"CUSTO_PRODUTOS","categoria":"Matéria Prima - Base dos produtos","parcelas":[
      {"numero":1,"vencimento":"2026-11-04","valor":999,"duplicata":"1","lancamento_existente":"f0000000-0000-0000-0000-000000000001"},
      {"numero":2,"vencimento":"2026-12-04","valor":1000,"duplicata":"2","lancamento_existente":"f0000000-0000-0000-0000-000000000002"},
      {"numero":3,"vencimento":"2027-01-04","valor":1000,"duplicata":"3","descricao":"NF 401-1 · Dup 3 (3/3) · Ferragens Antigas Ltda · CNPJ 44.444.444/0001-91"}]}');
  IF (SELECT count(*) FROM public.cash_entries) = v_antes + 1 AND (r ->> 'contas')::int = 1 AND (r ->> 'vinculadas')::int = 2
     AND (SELECT status || '@' || competencia FROM public.credito_lancamento WHERE cash_entry_id = 'f0000000-0000-0000-0000-000000000001' AND tributo = 'CBS') = 'APROPRIADO@2026-11-03'
     AND (SELECT status FROM public.credito_lancamento WHERE cash_entry_id = 'f0000000-0000-0000-0000-000000000002' AND tributo = 'CBS') = 'A_APROPRIAR'
     AND (SELECT string_agg(p.parcela || ':' || p.origem, ',' ORDER BY p.parcela) FROM public.estoque_nota_parcela p WHERE p.nota_id = (r ->> 'nota_id')::uuid) = '1:VINCULADA,2:VINCULADA,3:CRIADA'
     AND NOT EXISTS (SELECT 1 FROM public.h_antes a JOIN public.cash_entries e ON e.id = a.id
                      WHERE (e.amount, e.due_date, e.paid_date, e.description, e.origin_type, e.origin_id, e.expense_category, e.installment_group_id, e.payment_method)
                            IS DISTINCT FROM (a.amount, a.due_date, a.paid_date, a.description, a.origin_type, a.origin_id, a.expense_category, a.installment_group_id, a.payment_method))
  THEN RAISE NOTICE 'ok: caso 20 — 2 parcelas vinculadas ao passado (nenhuma conta nova; credito apropriado em 03/11 e a apropriar), 1 criada; as contas existentes intactas';
  ELSE RAISE EXCEPTION 'FALHOU caso 20: %', r; END IF;
END $c$;

-- CASO 21: a conta ja vinculada nao se vincula de novo (recusa nomeada com a nota), nem a receita, nem a de outra empresa; a mesma conta em
-- duas parcelas, a data de pagamento no futuro e a parcela vinculada com pagamento proprio sao recusadas; nada muda
DO $c$ DECLARE v_recusas int := 0; v_contas int; v_ligacoes int; v_n jsonb;
  v_f text := '{"modo":"CONTAS_A_PAGAR","valor_a_pagar":3000,"forma":"BOLETO","grupo":"CUSTO_PRODUTOS","categoria":"Matéria Prima - Base dos produtos","parcelas":[%s,
    {"numero":2,"vencimento":"2027-01-04","valor":2000,"duplicata":"2","descricao":"x"}]}';
BEGIN
  SELECT count(*) INTO v_contas FROM public.cash_entries; SELECT count(*) INTO v_ligacoes FROM public.estoque_nota_parcela;
  v_n := jsonb_set(jsonb_set((SELECT j FROM public.h_notas WHERE nome = 'D2'), '{numero}', '"402"'), '{chave}', '"35261044444444000191550010000004021000004020"');
  BEGIN PERFORM public.estoque_registrar_nota_com_financeiro('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, v_n, format(v_f, '{"numero":1,"vencimento":"2026-11-04","valor":1000,"lancamento_existente":"f0000000-0000-0000-0000-000000000001"}')::jsonb);
  EXCEPTION WHEN unique_violation THEN IF SQLERRM = 'o lancamento f0000000-0000-0000-0000-000000000001 ja esta vinculado a NF 401-1' THEN v_recusas := v_recusas + 1; END IF; END;
  BEGIN PERFORM public.estoque_registrar_nota_com_financeiro('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, v_n, format(v_f, '{"numero":1,"vencimento":"2026-11-04","valor":1000,"lancamento_existente":"f0000000-0000-0000-0000-000000000003"}')::jsonb);
  EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM LIKE 'o lancamento f0000000-0000-0000-0000-000000000003 nao pode ser vinculado%' THEN v_recusas := v_recusas + 1; END IF; END;
  BEGIN PERFORM public.estoque_registrar_nota_com_financeiro('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, v_n, format(v_f, '{"numero":1,"vencimento":"2026-11-04","valor":1000,"lancamento_existente":"f0000000-0000-0000-0000-000000000004"}')::jsonb);
  EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM LIKE 'o lancamento f0000000-0000-0000-0000-000000000004 nao pode ser vinculado%' THEN v_recusas := v_recusas + 1; END IF; END;
  BEGIN PERFORM public.estoque_registrar_nota_com_financeiro('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, v_n,
    format(v_f, '{"numero":1,"vencimento":"2026-11-04","valor":500,"lancamento_existente":"f0000000-0000-0000-0000-000000000004"},{"numero":9,"vencimento":"2026-11-04","valor":500,"lancamento_existente":"f0000000-0000-0000-0000-000000000004"}')::jsonb);
  EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM = 'a mesma conta existente aparece em duas parcelas' THEN v_recusas := v_recusas + 1; END IF; END;
  BEGIN PERFORM public.estoque_registrar_nota_com_financeiro('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, v_n, format(v_f, '{"numero":1,"vencimento":"2026-11-04","valor":1000,"descricao":"x","paga_em":"2999-01-01"}')::jsonb);
  EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM LIKE 'a data de pagamento nao pode estar no futuro%' THEN v_recusas := v_recusas + 1; END IF; END;
  BEGIN PERFORM public.estoque_registrar_nota_com_financeiro('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, v_n, format(v_f, '{"numero":1,"vencimento":"2026-11-04","valor":1000,"paga_em":"2026-11-01","lancamento_existente":"f0000000-0000-0000-0000-000000000002"}')::jsonb);
  EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM LIKE 'a data de pagamento nao pode estar no futuro, e a parcela vinculada%' THEN v_recusas := v_recusas + 1; END IF; END;
  IF v_recusas = 6 AND (SELECT count(*) FROM public.cash_entries) = v_contas AND (SELECT count(*) FROM public.estoque_nota_parcela) = v_ligacoes
     AND NOT EXISTS (SELECT 1 FROM public.estoque_nota WHERE numero = '402')
  THEN RAISE NOTICE 'ok: caso 21 — ja vinculada (nomeando a NF 401-1), receita, outra empresa, a mesma conta duas vezes, pagamento no futuro e vinculada com pagamento: 6 recusas, nada muda';
  ELSE RAISE EXCEPTION 'FALHOU caso 21: % recusas', v_recusas; END IF;
END $c$;
RESET ROLE;

-- CASO 22: o indice unico segura a segunda ligacao da mesma conta mesmo por escrita direta (o dia em que alguem pular a funcao)
DO $c$ BEGIN
  BEGIN
    INSERT INTO public.estoque_nota_parcela (tenant_id, nota_id, cash_entry_id, parcela, de, origem)
      SELECT tenant_id, nota_id, 'f0000000-0000-0000-0000-000000000001', 9, 9, 'VINCULADA' FROM public.estoque_nota_parcela WHERE origem = 'CRIADA' LIMIT 1;
    RAISE EXCEPTION 'FALHOU caso 22: entrou';
  EXCEPTION WHEN unique_violation THEN RAISE NOTICE 'ok: caso 22 — a mesma conta em duas parcelas e recusada pelo indice unico, tambem por escrita direta';
  END;
END $c$;

-- CASO 23: pagar a parcela vinculada em aberto PELO FINANCEIRO (a conta existente) apropria o credito dela, pelo mesmo gatilho
DO $c$ BEGIN
  PERFORM set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
  SET LOCAL ROLE authenticated;
  UPDATE public.cash_entries SET paid_date = '2026-12-03' WHERE id = 'f0000000-0000-0000-0000-000000000002';
  RESET ROLE;
  IF (SELECT status || '@' || competencia FROM public.credito_lancamento WHERE cash_entry_id = 'f0000000-0000-0000-0000-000000000002' AND tributo = 'CBS') = 'APROPRIADO@2026-12-03'
  THEN RAISE NOTICE 'ok: caso 23 — a baixa da conta vinculada (o passado) no Financeiro apropria o CBS em 03/12';
  ELSE RAISE EXCEPTION 'FALHOU caso 23'; END IF;
END $c$;
