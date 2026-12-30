-- Os casos do harness da 20261231000600 (o CBS e o IBS em teste ate 28/02/2027), sobre a base com a migracao aplicada DUAS vezes. Cada caso:
-- NOTICE 'ok: ...' ou EXCEPTION 'FALHOU ...'. As funcoes rodam como o service_role (quem as chama em producao e a rota, pelo supabaseAdmin).
-- Notas, documentos, emitentes e valores ficticios. As datas sao as do teste do TS (teste-ate-fevereiro-2027.test.tsx): o TS e o SQL concordam.

\set DP '''20e08592-f957-4e72-b7eb-251387e34eb9'''

-- a nota de material de um numero e uma emissao, com CBS 9 e IBS 1 destacados
CREATE FUNCTION pg_temp.nota(p_numero text, p_emissao text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('origem', 'MANUAL', 'chave', null, 'numero', p_numero, 'serie', '1', 'emitida_em', p_emissao, 'data_entrada', p_emissao,
    'assinatura', 'SEM_XML', 'xml_sha256', null, 'regime', 'LUCRO_REAL', 'segmento', 'INDUSTRIALIZACAO', 'valor_total', 100,
    'destacados', jsonb_build_object('cbs', 9, 'ibs', 1, 'is', null),
    'fornecedor', jsonb_build_object('cnpj', '77777777000191', 'razao_social', 'Perfis Ficticios Ltda', 'uf', 'SP'),
    'itens', jsonb_build_array(jsonb_build_object('nota_item', 1, 'codigo_fornecedor', 'P-' || p_numero, 'unidade_comercial', 'UN', 'fator_conversao', 1,
      'quantidade_comercial', 1, 'quantidade', 1, 'custo_unitario', 100, 'valor_bruto', 100, 'credito_icms', 0, 'credito_pis', 0, 'credito_cofins', 0,
      'credito_ipi', 0, 'nao_recuperavel', 0, 'valor_liquido', 100,
      'ligacao', jsonb_build_object('novo', jsonb_build_object('descricao', 'PERFIL ' || p_numero, 'ncm', null, 'unidade_estoque', 'UN', 'codigo_ligado', null))))) $$;
CREATE FUNCTION pg_temp.uma_parcela(p_numero text, p_vencimento text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('modo', 'CONTAS_A_PAGAR', 'valor_a_pagar', 100, 'forma', 'BOLETO', 'grupo', 'CUSTO_PRODUTOS', 'categoria', 'Matéria Prima - Base dos produtos',
    'parcelas', jsonb_build_array(jsonb_build_object('numero', 1, 'vencimento', p_vencimento, 'valor', 100, 'duplicata', null, 'descricao', 'NF ' || p_numero || '-1 (1/1)'))) $$;
CREATE FUNCTION pg_temp.aceitar(p_nota jsonb, p_fin jsonb) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.estoque_registrar_nota_com_financeiro('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', p_nota, p_fin) $$;
CREATE FUNCTION pg_temp.reg(p_conta uuid, p_doc jsonb) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.credito_registrar_documento('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', p_conta, p_doc) $$;
-- o CBS e o IBS da liquidacao de uma nota (pelo numero), ou de uma conta: tributo:valor:status:competencia:ano_teste
CREATE FUNCTION pg_temp.da_nota(p_numero text) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(c.tributo || ':' || c.valor || ':' || c.status || ':' || coalesce(c.competencia::text, '-') || ':' || c.ano_teste, ',' ORDER BY c.tributo), '')
    FROM public.credito_lancamento c JOIN public.estoque_nota n ON n.id = c.estoque_nota_id WHERE n.numero = p_numero AND c.momento = 'LIQUIDACAO' $$;
CREATE FUNCTION pg_temp.da_conta(p_conta uuid) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(tributo || ':' || valor || ':' || status || ':' || coalesce(competencia::text, '-') || ':' || ano_teste, ',' ORDER BY tributo), '')
    FROM public.credito_lancamento WHERE cash_entry_id = p_conta AND momento = 'LIQUIDACAO' $$;

-- as datas da fronteira (as mesmas do teste do TS) e o que se espera em cada uma
CREATE TABLE public.h_data (k int PRIMARY KEY, emissao date NOT NULL, teste boolean NOT NULL);
GRANT SELECT ON public.h_data TO service_role;
INSERT INTO public.h_data VALUES (1, '2025-12-31', false), (2, '2026-01-01', true), (3, '2026-12-31', true), (4, '2027-01-15', true), (5, '2027-02-28', true),
                                 (6, '2027-03-01', false), (7, '2028-01-10', false);
-- uma despesa por data (para o documento novo) e uma por data (para a nota de material aceita sem financeiro), sem pagamento
INSERT INTO public.cash_entries (id, tenant_id, type, amount, due_date, paid_date, description, origin_type, is_active)
  SELECT ('d0000000-0000-0000-0000-00000000000' || k)::uuid, :DP::uuid, 'EXPENSE', 50, emissao + 10, NULL, 'Servico ' || k, 'MANUAL', true FROM public.h_data;
INSERT INTO public.cash_entries (id, tenant_id, type, amount, due_date, paid_date, description, origin_type, is_active)
  SELECT ('e0000000-0000-0000-0000-00000000000' || k)::uuid, :DP::uuid, 'EXPENSE', 100, emissao + 10, NULL, 'Ferragem sem financeiro ' || k, 'MANUAL', true FROM public.h_data;

SET ROLE service_role;

-- CASO 1: o aceite da nota com as contas a pagar (estoque_registrar_nota_com_financeiro): o CBS 9 e o IBS 1 a apropriar, em teste ate 28/02/2027
DO $c$ DECLARE r record; v text; v_falhas text := ''; BEGIN
  FOR r IN SELECT * FROM public.h_data ORDER BY k LOOP
    PERFORM pg_temp.aceitar(pg_temp.nota('10' || r.k, r.emissao::text), pg_temp.uma_parcela('10' || r.k, (r.emissao + 30)::text));
    v := pg_temp.da_nota('10' || r.k);
    IF v IS DISTINCT FROM format('CBS:9:A_APROPRIAR:-:%s,IBS:1:A_APROPRIAR:-:%s', r.teste::text, r.teste::text) THEN v_falhas := v_falhas || r.emissao || '=' || v || ' '; END IF;
  END LOOP;
  IF v_falhas = '' THEN RAISE NOTICE 'ok: caso 1 — o aceite: CBS/IBS de 01/01/2026, 31/12/2026, 15/01/2027 e 28/02/2027 em teste; 31/12/2025, 01/03/2027 e 2028 credito real (a apropriar)';
  ELSE RAISE EXCEPTION 'FALHOU caso 1: %', v_falhas; END IF;
END $c$;

-- CASO 2: a secao Creditos com DOCUMENTO NOVO (credito_registrar_documento, o p_doc): CBS 2 e IBS 1 a apropriar, mesma fronteira
DO $c$ DECLARE r record; v text; v_falhas text := ''; BEGIN
  FOR r IN SELECT * FROM public.h_data ORDER BY k LOOP
    PERFORM pg_temp.reg(('d0000000-0000-0000-0000-00000000000' || r.k)::uuid, jsonb_build_object('tipo', 'NFSE', 'chave', null, 'numero', '50' || r.k, 'serie', null,
      'emitente_cnpj', '66666666000191', 'emitente_nome', 'Servicos Ficticios', 'emitida_em', r.emissao, 'data_entrada', r.emissao, 'valor_total', 50,
      'destinacao', 'USO_CONSUMO', 'origem', 'MANUAL', 'creditos', jsonb_build_object('CBS', 2, 'IBS', 1)));
    v := pg_temp.da_conta(('d0000000-0000-0000-0000-00000000000' || r.k)::uuid);
    IF v IS DISTINCT FROM format('CBS:2:A_APROPRIAR:-:%s,IBS:1:A_APROPRIAR:-:%s', r.teste::text, r.teste::text) THEN v_falhas := v_falhas || r.emissao || '=' || v || ' '; END IF;
  END LOOP;
  IF v_falhas = '' THEN RAISE NOTICE 'ok: caso 2 — o documento novo da despesa: a mesma fronteira (as sete datas do teste do TS)';
  ELSE RAISE EXCEPTION 'FALHOU caso 2: %', v_falhas; END IF;
END $c$;

-- CASO 3: a secao Creditos com a NOTA DE MATERIAL aceita sem financeiro (credito_registrar_documento, o v_nota.emitida_em)
DO $c$ DECLARE r record; v text; v_falhas text := ''; BEGIN
  FOR r IN SELECT * FROM public.h_data ORDER BY k LOOP
    PERFORM pg_temp.aceitar(pg_temp.nota('20' || r.k, r.emissao::text), '{"modo":"SEM_FINANCEIRO","motivo":"o pagamento ja estava no caixa"}'::jsonb);
    PERFORM pg_temp.reg(('e0000000-0000-0000-0000-00000000000' || r.k)::uuid, jsonb_build_object('estoque_nota_id', (SELECT id FROM public.estoque_nota WHERE numero = '20' || r.k)));
    v := pg_temp.da_conta(('e0000000-0000-0000-0000-00000000000' || r.k)::uuid);
    IF v IS DISTINCT FROM format('CBS:9:A_APROPRIAR:-:%s,IBS:1:A_APROPRIAR:-:%s', r.teste::text, r.teste::text) THEN v_falhas := v_falhas || r.emissao || '=' || v || ' '; END IF;
  END LOOP;
  IF v_falhas = '' THEN RAISE NOTICE 'ok: caso 3 — a nota de material vinculada a despesa: a mesma fronteira';
  ELSE RAISE EXCEPTION 'FALHOU caso 3: %', v_falhas; END IF;
END $c$;

-- CASO 4: a baixa (o gatilho credito_acompanha_a_baixa, inalterado) apropria na data do pagamento e NAO mexe na marca: a de 01/03/2027 vira
-- credito real apropriado; a de 15/01/2027 fica apropriada em teste; estornar a baixa volta a "a apropriar", com a mesma marca
RESET ROLE;
DO $c$ DECLARE v1 text; v2 text; v3 text; BEGIN
  UPDATE public.cash_entries SET paid_date = '2027-03-20', payment_method = 'BOLETO'
   WHERE id = (SELECT p.cash_entry_id FROM public.estoque_nota_parcela p JOIN public.estoque_nota n ON n.id = p.nota_id WHERE n.numero = '106');
  UPDATE public.cash_entries SET paid_date = '2027-02-10', payment_method = 'BOLETO'
   WHERE id = (SELECT p.cash_entry_id FROM public.estoque_nota_parcela p JOIN public.estoque_nota n ON n.id = p.nota_id WHERE n.numero = '104');
  v1 := pg_temp.da_nota('106'); v2 := pg_temp.da_nota('104');
  UPDATE public.cash_entries SET reversed_at = '2027-03-21'
   WHERE id = (SELECT p.cash_entry_id FROM public.estoque_nota_parcela p JOIN public.estoque_nota n ON n.id = p.nota_id WHERE n.numero = '106');
  v3 := pg_temp.da_nota('106');
  IF v1 = 'CBS:9:APROPRIADO:2027-03-20:false,IBS:1:APROPRIADO:2027-03-20:false' AND v2 = 'CBS:9:APROPRIADO:2027-02-10:true,IBS:1:APROPRIADO:2027-02-10:true'
     AND v3 = 'CBS:9:A_APROPRIAR:-:false,IBS:1:A_APROPRIAR:-:false'
  THEN RAISE NOTICE 'ok: caso 4 — a baixa: 01/03/2027 apropriado como credito real em 20/03; 15/01/2027 apropriado em teste em 10/02; o estorno volta a "a apropriar" sem mudar a marca';
  ELSE RAISE EXCEPTION 'FALHOU caso 4: % | % | %', v1, v2, v3; END IF;
END $c$;

-- CASO 5: nada fora da LIQUIDACAO do CBS e do IBS e marcado; nenhum lancamento sem marca; o livro tem exatamente o que os casos gravaram
DO $c$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.credito_lancamento WHERE ano_teste AND (momento <> 'LIQUIDACAO' OR tributo NOT IN ('CBS', 'IBS')))
     AND NOT EXISTS (SELECT 1 FROM public.credito_lancamento WHERE ano_teste IS NULL)
     AND (SELECT count(*) FROM public.credito_lancamento) = 42 AND (SELECT count(*) FILTER (WHERE ano_teste) FROM public.credito_lancamento) = 24
  THEN RAISE NOTICE 'ok: caso 5 — so o CBS e o IBS da liquidacao sao marcados: 42 linhas, 24 em teste (4 datas x 2 tributos x 3 caminhos)';
  ELSE RAISE EXCEPTION 'FALHOU caso 5: % linhas, % em teste', (SELECT count(*) FROM public.credito_lancamento), (SELECT count(*) FILTER (WHERE ano_teste) FROM public.credito_lancamento); END IF;
END $c$;
