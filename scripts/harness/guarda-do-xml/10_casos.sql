-- Os casos do harness da 20261229000002 (a guarda do XML e os destacados), sobre a base com a migracao aplicada DUAS vezes. Cada caso: NOTICE
-- 'ok: ...' ou EXCEPTION 'FALHOU ...'. As funcoes rodam como o service_role (quem as chama em producao e a rota, pelo supabaseAdmin). Notas,
-- fornecedores, chaves e valores ficticios; o "XML" e um texto com a chave e um acento (os bytes UTF-8 contam).


-- o XML fictício de uma chave (o acento faz os bytes UTF-8 diferirem dos caracteres)
CREATE FUNCTION pg_temp.xml(p_chave text, p_extra text DEFAULT '') RETURNS text LANGUAGE sql AS $$
  SELECT '<?xml version="1.0" encoding="UTF-8"?><nfeProc><NFe><infNFe Id="NFe' || p_chave || '"><emit><xNome>PERFIS DE AÇO FICTÍCIOS</xNome></emit>'
      || p_extra || '</infNFe></NFe></nfeProc>' $$;
CREATE FUNCTION pg_temp.sha(p text) RETURNS text LANGUAGE sql AS $$ SELECT encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;
-- a nota XML (p_xml nulo = como antes desta migracao: so o hash); os destacados da nota inteira (vProd 1.000, ICMS 120, PIS 16,50, COFINS 76, IPI 50)
CREATE FUNCTION pg_temp.nota(p_chave text, p_numero text, p_sha text, p_xml text, p_cnpj text DEFAULT '77777777000191', p_destacados jsonb DEFAULT
  '{"cbs":9,"ibs":1,"is":null,"produtos":1000,"icms":120,"pis":16.5,"cofins":76,"ipi":50}') RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_strip_nulls(jsonb_build_object('xml', p_xml)) || jsonb_build_object(
    'origem', 'XML', 'chave', p_chave, 'numero', p_numero, 'serie', '1', 'emitida_em', '2026-12-01', 'data_entrada', '2026-12-01', 'assinatura', 'NAO_VERIFICADA',
    'xml_sha256', p_sha, 'regime', 'LUCRO_REAL', 'segmento', 'INDUSTRIALIZACAO', 'valor_total', 1050, 'destacados', p_destacados,
    'fornecedor', jsonb_build_object('cnpj', p_cnpj, 'razao_social', 'Perfis Ficticios Ltda', 'uf', 'SP'),
    'itens', jsonb_build_array(jsonb_build_object('nota_item', 1, 'codigo_fornecedor', 'P-' || p_numero, 'unidade_comercial', 'UN', 'fator_conversao', 1,
      'quantidade_comercial', 10, 'quantidade', 10, 'custo_unitario', 78.75, 'valor_bruto', 1050, 'credito_icms', 120, 'credito_pis', 16.5, 'credito_cofins', 76,
      'credito_ipi', 50, 'nao_recuperavel', 0, 'valor_liquido', 787.5,
      'ligacao', jsonb_build_object('novo', jsonb_build_object('descricao', 'PERFIL ' || p_numero, 'ncm', null, 'unidade_estoque', 'UN', 'codigo_ligado', null))))) $$;
-- o aceite em 5 parcelas desiguais (R$ 1.050)
CREATE FUNCTION pg_temp.cinco(p_numero text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('modo', 'CONTAS_A_PAGAR', 'valor_a_pagar', 1050, 'forma', 'BOLETO', 'grupo', 'CUSTO_PRODUTOS', 'categoria', 'Matéria Prima - Base dos produtos',
    'parcelas', jsonb_build_array(
      jsonb_build_object('vencimento', '2027-01-10', 'valor', 100, 'descricao', 'NF ' || p_numero || ' (1/5)'),
      jsonb_build_object('vencimento', '2027-02-10', 'valor', 333.33, 'descricao', 'NF ' || p_numero || ' (2/5)'),
      jsonb_build_object('vencimento', '2027-03-10', 'valor', 216.67, 'descricao', 'NF ' || p_numero || ' (3/5)'),
      jsonb_build_object('vencimento', '2027-04-10', 'valor', 250, 'descricao', 'NF ' || p_numero || ' (4/5)'),
      jsonb_build_object('vencimento', '2027-05-10', 'valor', 150, 'descricao', 'NF ' || p_numero || ' (5/5)'))) $$;
CREATE FUNCTION pg_temp.aceitar(p_nota jsonb, p_fin jsonb, p_tenant uuid DEFAULT '20e08592-f957-4e72-b7eb-251387e34eb9') RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.estoque_registrar_nota_com_financeiro(p_tenant, 'a0000000-0000-0000-0000-000000000001', p_nota, p_fin) $$;
-- o que uma gravacao toca: notas, lotes, movimentos, aceites, parcelas, contas, livro e arquivos
CREATE FUNCTION pg_temp.contagem() RETURNS text LANGUAGE sql AS $$
  SELECT (SELECT count(*) FROM public.estoque_nota) || '/' || (SELECT count(*) FROM public.estoque_lote) || '/' || (SELECT count(*) FROM public.estoque_movimento) || '/'
      || (SELECT count(*) FROM public.estoque_nota_financeiro) || '/' || (SELECT count(*) FROM public.estoque_nota_parcela) || '/' || (SELECT count(*) FROM public.cash_entries) || '/'
      || (SELECT count(*) FROM public.credito_lancamento) || '/' || (SELECT count(*) FROM public.documento_fiscal) || '/' || (SELECT count(*) FROM public.nota_fiscal_xml) $$;
-- o retrato de tudo o que o "Anexar XML" NAO pode tocar (lote, movimento, parcela, conta, livro e o aceite fora dos 5 destacados)
CREATE FUNCTION pg_temp.retrato() RETURNS text LANGUAGE sql AS $$
  SELECT md5(coalesce((SELECT string_agg(l::text, '|' ORDER BY l.id) FROM public.estoque_lote l), '') || coalesce((SELECT string_agg(m::text, '|' ORDER BY m.id) FROM public.estoque_movimento m), '')
      || coalesce((SELECT string_agg(p::text, '|' ORDER BY p.id) FROM public.estoque_nota_parcela p), '') || coalesce((SELECT string_agg(c::text, '|' ORDER BY c.id) FROM public.cash_entries c), '')
      || coalesce((SELECT string_agg(k::text, '|' ORDER BY k.id) FROM public.credito_lancamento k), '') || coalesce((SELECT string_agg(n::text, '|' ORDER BY n.id) FROM public.estoque_nota n), '')
      || coalesce((SELECT string_agg(concat_ws(',', f.nota_id, f.modo, f.valor_a_pagar, f.cbs_destacado, f.ibs_destacado, f.is_destacado), '|' ORDER BY f.nota_id) FROM public.estoque_nota_financeiro f), '')) $$;
CREATE FUNCTION pg_temp.recusa(p_sql text, p_estado text, p_frase text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v_antes text := pg_temp.contagem();
BEGIN
  BEGIN
    EXECUTE p_sql;
    RETURN 'entrou';
  EXCEPTION WHEN OTHERS THEN
    IF SQLSTATE = p_estado AND SQLERRM LIKE p_frase || '%' AND pg_temp.contagem() = v_antes THEN RETURN 'ok'; END IF;
    RETURN SQLSTATE || ' ' || SQLERRM || ' ' || pg_temp.contagem() || ' antes ' || v_antes;
  END;
END $$;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA pg_temp TO service_role, authenticated;


SET ROLE service_role;

-- CASO 1: o ACEITE grava o arquivo na mesma transacao: o conteudo e o texto enviado, o sha256 recalculado do que ficou guardado e o da nota, e os
-- bytes sao os UTF-8 (o acento conta 2); a origem e ACEITE_DO_ESTOQUE e o autor o de quem aceitou
DO $c$ DECLARE r jsonb; v_x text := pg_temp.xml('35261277777777000191550010000005011000005010'); g record; BEGIN
  r := pg_temp.aceitar(pg_temp.nota('35261277777777000191550010000005011000005010', '501', pg_temp.sha(v_x), v_x), pg_temp.cinco('501'));
  SELECT x.conteudo, x.sha256, x.bytes, x.origem, x.criado_por, x.chave, n.xml_sha256 AS da_nota, encode(sha256(convert_to(x.conteudo, 'UTF8')), 'hex') AS recalculado INTO g
    FROM public.nota_fiscal_xml x JOIN public.estoque_nota n ON n.id = x.estoque_nota_id WHERE x.estoque_nota_id = (r ->> 'nota_id')::uuid;
  IF g.conteudo = v_x AND g.sha256 = g.da_nota AND g.recalculado = g.sha256 AND g.bytes = octet_length(convert_to(v_x, 'UTF8')) AND g.bytes > char_length(v_x)
     AND g.origem = 'ACEITE_DO_ESTOQUE' AND g.criado_por = 'a0000000-0000-0000-0000-000000000001' AND g.chave = '35261277777777000191550010000005011000005010' AND (r ->> 'xml_guardado')::boolean AND (r ->> 'contas')::int = 5
  THEN RAISE NOTICE 'ok: caso 1 — o aceite guarda o arquivo: conteudo igual, sha256 recalculado = o da nota, % bytes UTF-8, a origem e o autor', g.bytes;
  ELSE RAISE EXCEPTION 'FALHOU caso 1: %', row_to_json(g); END IF;
END $c$;

-- CASO 2: os TOTAIS DESTACADOS da nota ficam no aceite (vProd, ICMS, PIS, COFINS, IPI), ao lado do CBS, IBS e IS de antes
DO $c$ DECLARE v text; BEGIN
  SELECT concat_ws(',', produtos_destacado, icms_destacado, pis_destacado, cofins_destacado, ipi_destacado, cbs_destacado, ibs_destacado, coalesce(is_destacado::text, 'nulo')) INTO v
    FROM public.estoque_nota_financeiro f JOIN public.estoque_nota n ON n.id = f.nota_id WHERE n.chave = '35261277777777000191550010000005011000005010';
  IF v = '1000,120,16.5,76,50,9,1,nulo' THEN RAISE NOTICE 'ok: caso 2 — os destacados da nota inteira gravados no aceite (vProd 1000, ICMS 120, PIS 16,50, COFINS 76, IPI 50)';
  ELSE RAISE EXCEPTION 'FALHOU caso 2: %', v; END IF;
END $c$;

-- CASO 3: o arquivo que NAO e o da nota (outro hash) e recusado com o nome, e NADA e gravado: nem a nota, nem o lote, nem as contas, nem o livro
DO $c$ DECLARE v text; BEGIN
  v := pg_temp.recusa(format('SELECT pg_temp.aceitar(pg_temp.nota(%L, %L, %L, %L), pg_temp.cinco(%L))', '35261277777777000191550010000005021000005020', '502', pg_temp.sha(pg_temp.xml('35261277777777000191550010000005021000005020')), pg_temp.xml('35261277777777000191550010000005021000005020', '<a/>'), '502'),
    '22023', 'o arquivo XML nao confere com o hash da nota');
  IF v = 'ok' THEN RAISE NOTICE 'ok: caso 3 — o arquivo com outro hash e recusado nomeando, e a nota inteira nao entra (lote, contas, livro)';
  ELSE RAISE EXCEPTION 'FALHOU caso 3: %', v; END IF;
END $c$;

-- CASO 4: o arquivo sem a chave da nota e recusado, e nada entra
DO $c$ DECLARE v text; v_x text := pg_temp.xml('35261277777777000191550010000005031000005030'); BEGIN
  v := pg_temp.recusa(format('SELECT pg_temp.aceitar(pg_temp.nota(%L, %L, %L, %L), pg_temp.cinco(%L))', '35261277777777000191550010000005021000005020', '502', pg_temp.sha(v_x), v_x, '502'),
    '22023', 'o arquivo XML nao traz a chave');
  IF v = 'ok' THEN RAISE NOTICE 'ok: caso 4 — o arquivo que nao traz a chave da nota e recusado, e nada entra';
  ELSE RAISE EXCEPTION 'FALHOU caso 4: %', v; END IF;
END $c$;

-- CASO 5: a NOTA ANTIGA (como antes desta migracao: so o hash, sem o arquivo e sem os destacados) continua entrando, sem arquivo e com os
-- destacados nulos (o resumo omite as linhas; nada e inventado)
DO $c$ DECLARE r jsonb; v text; n int; BEGIN
  r := pg_temp.aceitar(pg_temp.nota('35261277777777000191550010000005021000005020', '502', pg_temp.sha(pg_temp.xml('35261277777777000191550010000005021000005020')), NULL, '77777777000191', '{"cbs":9,"ibs":1,"is":null}'), pg_temp.cinco('502'));
  SELECT count(*) INTO n FROM public.nota_fiscal_xml WHERE estoque_nota_id = (r ->> 'nota_id')::uuid;
  SELECT concat_ws(',', coalesce(produtos_destacado::text, 'nulo'), coalesce(icms_destacado::text, 'nulo'), coalesce(ipi_destacado::text, 'nulo'), cbs_destacado) INTO v
    FROM public.estoque_nota_financeiro WHERE nota_id = (r ->> 'nota_id')::uuid;
  IF n = 0 AND v = 'nulo,nulo,nulo,9' AND NOT (r ->> 'xml_guardado')::boolean
  THEN RAISE NOTICE 'ok: caso 5 — a nota sem o arquivo (o caminho antigo) entra com os destacados nulos e sem arquivo';
  ELSE RAISE EXCEPTION 'FALHOU caso 5: n=% v=%', n, v; END IF;
END $c$;

-- CASO 6: "ANEXAR XML" com o arquivo de OUTRO hash (ou de outra chave) e recusado nomeando o sha256 e nada muda
DO $c$ DECLARE v1 text; v2 text; v_nota uuid; BEGIN
  SELECT id INTO v_nota FROM public.estoque_nota WHERE chave = '35261277777777000191550010000005021000005020';
  v1 := pg_temp.recusa(format('SELECT public.estoque_anexar_xml(%L, NULL, %L, %L, %L)', '20e08592-f957-4e72-b7eb-251387e34eb9', v_nota, pg_temp.xml('35261277777777000191550010000005021000005020', '<mudou/>'), '{"produtos":1000}'),
    '22023', 'o arquivo nao e o desta nota: o sha256 do arquivo');
  v2 := pg_temp.recusa(format('SELECT public.estoque_anexar_xml(%L, NULL, %L, %L, %L)', '20e08592-f957-4e72-b7eb-251387e34eb9', v_nota, pg_temp.xml('35261277777777000191550010000005031000005030'), '{"produtos":1000}'),
    '22023', 'o arquivo nao e o desta nota');
  IF v1 = 'ok' AND v2 = 'ok' THEN RAISE NOTICE 'ok: caso 6 — anexar com o hash diferente (ou de outra chave) e recusado nomeando, e nada muda';
  ELSE RAISE EXCEPTION 'FALHOU caso 6: % | %', v1, v2; END IF;
END $c$;

-- CASO 7: "ANEXAR XML" com o MESMO arquivo: guarda (origem ANEXADO, o hash e o da nota), preenche SO os destacados nulos, e nao toca lote,
-- movimento, parcela, conta, livro, a nota nem o aceite (o retrato e o mesmo); a segunda vez e recusada (23505)
RESET ROLE;
UPDATE public.estoque_nota_financeiro SET ipi_destacado = 7 WHERE nota_id = (SELECT id FROM public.estoque_nota WHERE chave = '35261277777777000191550010000005021000005020');
SET ROLE service_role;
DO $c$ DECLARE r jsonb; v_nota uuid; v_antes text := pg_temp.retrato(); v text; g record; v2 text; BEGIN
  SELECT id INTO v_nota FROM public.estoque_nota WHERE chave = '35261277777777000191550010000005021000005020';
  r := public.estoque_anexar_xml('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', v_nota, pg_temp.xml('35261277777777000191550010000005021000005020'), '{"produtos":1000,"icms":120,"pis":16.5,"cofins":76,"ipi":50}');
  SELECT x.origem, x.sha256, n.xml_sha256, x.conteudo = pg_temp.xml('35261277777777000191550010000005021000005020') AS igual INTO g FROM public.nota_fiscal_xml x JOIN public.estoque_nota n ON n.id = x.estoque_nota_id WHERE x.estoque_nota_id = v_nota;
  SELECT concat_ws(',', produtos_destacado, icms_destacado, pis_destacado, cofins_destacado, ipi_destacado) INTO v FROM public.estoque_nota_financeiro WHERE nota_id = v_nota;
  v2 := pg_temp.recusa(format('SELECT public.estoque_anexar_xml(%L, NULL, %L, %L, %L)', '20e08592-f957-4e72-b7eb-251387e34eb9', v_nota, pg_temp.xml('35261277777777000191550010000005021000005020'), '{}'), '23505', 'a NF 502-1 ja tem o arquivo XML guardado');
  IF g.origem = 'ANEXADO' AND g.sha256 = g.xml_sha256 AND g.igual AND v = '1000,120,16.5,76,7' AND pg_temp.retrato() = v_antes AND (r ->> 'destacados_preenchidos')::boolean AND v2 = 'ok'
  THEN RAISE NOTICE 'ok: caso 7 — anexar o mesmo arquivo guarda, preenche so os nulos (o IPI 7 fica), nao toca lote, parcela, conta nem credito; a segunda vez e recusada';
  ELSE RAISE EXCEPTION 'FALHOU caso 7: % | % | retrato % | %', row_to_json(g), v, pg_temp.retrato() = v_antes, v2; END IF;
END $c$;

-- CASO 8: anexar na nota de OUTRA empresa, ou na nota MANUAL (sem XML), e recusado, e nada muda
DO $c$ DECLARE v1 text; v2 text; v_nota uuid; v_manual uuid; BEGIN
  SELECT id INTO v_nota FROM public.estoque_nota WHERE chave = '35261277777777000191550010000005011000005010';
  v1 := pg_temp.recusa(format('SELECT public.estoque_anexar_xml(%L, NULL, %L, %L, %L)', '14363adf-857e-48fe-9b18-1bceb7856ee9', v_nota, pg_temp.xml('35261277777777000191550010000005011000005010'), '{}'), '22023', 'a nota % nao e desta empresa');
  PERFORM pg_temp.aceitar('{"origem":"MANUAL","chave":null,"numero":"77","serie":"1","emitida_em":"2026-12-01","data_entrada":"2026-12-01","assinatura":"SEM_XML","xml_sha256":null,
    "regime":"LUCRO_REAL","segmento":"INDUSTRIALIZACAO","valor_total":10,"destacados":{"cbs":null,"ibs":null,"is":null},
    "fornecedor":{"cnpj":"77777777000191","razao_social":"Perfis Ficticios Ltda","uf":"SP"},
    "itens":[{"nota_item":1,"codigo_fornecedor":"M-1","unidade_comercial":"UN","fator_conversao":1,"quantidade_comercial":1,"quantidade":1,"custo_unitario":10,
      "valor_bruto":10,"credito_icms":0,"credito_pis":0,"credito_cofins":0,"credito_ipi":0,"nao_recuperavel":0,"valor_liquido":10,
      "ligacao":{"novo":{"descricao":"MANUAL 1","ncm":null,"unidade_estoque":"UN","codigo_ligado":null}}}]}'::jsonb, '{"modo":"SEM_FINANCEIRO","motivo":"nota em papel"}'::jsonb);
  SELECT id INTO v_manual FROM public.estoque_nota WHERE numero = '77';
  v2 := pg_temp.recusa(format('SELECT public.estoque_anexar_xml(%L, NULL, %L, %L, %L)', '20e08592-f957-4e72-b7eb-251387e34eb9', v_manual, pg_temp.xml('35261277777777000191550010000005011000005010'), '{}'), '22023', 'a NF 77-1 foi lancada a mao, sem XML');
  IF v1 = 'ok' AND v2 = 'ok' THEN RAISE NOTICE 'ok: caso 8 — anexar na nota de outra empresa ou na manual e recusado, e nada muda';
  ELSE RAISE EXCEPTION 'FALHOU caso 8: % | %', v1, v2; END IF;
END $c$;

-- CASO 9: o "ENVIAR XML" da secao Creditos guarda o arquivo do documento criado, na mesma transacao (o hash e o do texto, a origem a do documento)
RESET ROLE;
INSERT INTO public.cash_entries (id, tenant_id, type, amount, due_date, description, origin_type, is_active) VALUES
 ('30000000-0000-0000-0000-000000000001', '20e08592-f957-4e72-b7eb-251387e34eb9', 'EXPENSE', 200, '2027-01-15', 'Material de escritorio', 'MANUAL', true),
 ('30000000-0000-0000-0000-000000000002', '20e08592-f957-4e72-b7eb-251387e34eb9', 'EXPENSE', 300, '2027-01-16', 'Outra compra', 'MANUAL', true);
SET ROLE service_role;
DO $c$ DECLARE r jsonb; g record; v_x text := pg_temp.xml('35261288888888000191550010000006011000006010'); BEGIN
  r := public.credito_registrar_documento_com_xml('20e08592-f957-4e72-b7eb-251387e34eb9', 'a0000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001',
    jsonb_build_object('tipo', 'NFE', 'chave', '35261288888888000191550010000006011000006010', 'numero', '601', 'serie', '1', 'emitente_cnpj', '88888888000191', 'emitente_nome', 'Papelaria Ficticia', 'emitida_em', '2026-12-10',
      'data_entrada', '2026-12-10', 'valor_total', 200, 'destinacao', 'USO_CONSUMO', 'origem', 'XML', 'creditos', '{}'::jsonb), v_x);
  SELECT x.origem, x.sha256, x.conteudo = v_x AS igual, x.chave, d.chave AS do_doc INTO g FROM public.nota_fiscal_xml x JOIN public.documento_fiscal d ON d.id = x.documento_id
   WHERE x.documento_id = (r ->> 'documento_id')::uuid;
  IF g.origem = 'DOCUMENTO_DA_CONTA' AND g.sha256 = pg_temp.sha(v_x) AND g.igual AND g.chave = g.do_doc AND r ->> 'xml_sha256' = g.sha256
  THEN RAISE NOTICE 'ok: caso 9 — o Enviar XML guarda o arquivo do documento, com o hash do texto, na mesma transacao';
  ELSE RAISE EXCEPTION 'FALHOU caso 9: %', row_to_json(g); END IF;
END $c$;

-- CASO 10: o "Enviar XML" com o arquivo sem a chave, ou com o documento recusado (a mesma chave de novo), nao grava nada: nem o documento, nem
-- a ligacao, nem o arquivo
DO $c$ DECLARE v1 text; v2 text; v_doc jsonb := jsonb_build_object('tipo', 'NFE', 'chave', '35261288888888000191550010000006011000006010', 'numero', '602', 'serie', '1', 'emitente_cnpj', '88888888000191',
  'emitente_nome', 'Papelaria Ficticia', 'emitida_em', '2026-12-10', 'data_entrada', '2026-12-10', 'valor_total', 300, 'destinacao', 'USO_CONSUMO', 'origem', 'XML', 'creditos', '{}'::jsonb); BEGIN
  v1 := pg_temp.recusa(format('SELECT public.credito_registrar_documento_com_xml(%L, NULL, %L, %L, %L)', '20e08592-f957-4e72-b7eb-251387e34eb9', '30000000-0000-0000-0000-000000000002', v_doc, pg_temp.xml('35261277777777000191550010000005041000005040')),
    '22023', 'o arquivo XML nao traz a chave');
  v2 := pg_temp.recusa(format('SELECT public.credito_registrar_documento_com_xml(%L, NULL, %L, %L, %L)', '20e08592-f957-4e72-b7eb-251387e34eb9', '30000000-0000-0000-0000-000000000002', v_doc, pg_temp.xml('35261288888888000191550010000006011000006010')),
    '23505', 'documento ja registrado');
  IF v1 = 'ok' AND v2 = 'ok' THEN RAISE NOTICE 'ok: caso 10 — o Enviar XML sem a chave, ou com o documento recusado, nao grava documento, ligacao nem arquivo';
  ELSE RAISE EXCEPTION 'FALHOU caso 10: % | %', v1, v2; END IF;
END $c$;

-- CASO 11: o BANCO confere o arquivo: o sha256 que nao e o do conteudo (CHECK), o arquivo de outra nota (o gatilho, pelo hash da nota) e o
-- arquivo maior que 1 MB sao recusados, mesmo gravando direto na tabela
DO $c$ DECLARE v1 text; v2 text; v3 text; v_nota uuid; v_grande text := pg_temp.xml('35261288888888000191550010000006011000006010', repeat('x', 1048576)); BEGIN
  SELECT id INTO v_nota FROM public.estoque_nota WHERE numero = '77';
  v1 := pg_temp.recusa(format('INSERT INTO public.nota_fiscal_xml (tenant_id, documento_id, chave, sha256, conteudo, bytes, origem) VALUES (%L, (SELECT id FROM public.documento_fiscal WHERE chave = %L), %L, %L, %L, 1, %L)',
    '20e08592-f957-4e72-b7eb-251387e34eb9', '35261288888888000191550010000006011000006010', '35261288888888000191550010000006011000006010', repeat('a', 64), 'x', 'DOCUMENTO_DA_CONTA'),
    '23514', 'new row for relation "nota_fiscal_xml" violates check constraint "nota_fiscal_xml_hash_confere"');
  RESET ROLE;
  INSERT INTO public.estoque_nota (tenant_id, fornecedor_id, origem, chave, numero, serie, emitida_em, data_entrada, assinatura, xml_sha256, regime, segmento)
    SELECT '20e08592-f957-4e72-b7eb-251387e34eb9', fornecedor_id, 'XML', '35261277777777000191550010000005041000005040', '504', '1', '2026-12-01', '2026-12-01', 'AUSENTE', repeat('b', 64), 'LUCRO_REAL', 'INDUSTRIALIZACAO' FROM public.estoque_nota WHERE chave = '35261277777777000191550010000005011000005010';
  SET LOCAL ROLE service_role;
  v2 := pg_temp.recusa(format('INSERT INTO public.nota_fiscal_xml (tenant_id, estoque_nota_id, chave, sha256, conteudo, bytes, origem) VALUES (%L, (SELECT id FROM public.estoque_nota WHERE chave = %L), %L, %L, %L, %s, %L)',
    '20e08592-f957-4e72-b7eb-251387e34eb9', '35261277777777000191550010000005041000005040', '35261277777777000191550010000005041000005040', pg_temp.sha(pg_temp.xml('35261277777777000191550010000005041000005040')), pg_temp.xml('35261277777777000191550010000005041000005040'), octet_length(convert_to(pg_temp.xml('35261277777777000191550010000005041000005040'), 'UTF8')), 'ANEXADO'), '22023', 'o arquivo nao e o desta nota');
  v3 := pg_temp.recusa(format('INSERT INTO public.nota_fiscal_xml (tenant_id, documento_id, chave, sha256, conteudo, bytes, origem) VALUES (%L, (SELECT id FROM public.documento_fiscal WHERE chave = %L), %L, %L, %L, %s, %L)',
    '20e08592-f957-4e72-b7eb-251387e34eb9', '35261288888888000191550010000006011000006010', '35261288888888000191550010000006011000006010', pg_temp.sha(v_grande), v_grande,
    octet_length(convert_to(v_grande, 'UTF8')), 'DOCUMENTO_DA_CONTA'), '23514', 'new row for relation "nota_fiscal_xml" violates check constraint "nota_fiscal_xml_tamanho"');
  IF v1 = 'ok' AND v2 = 'ok' AND v3 = 'ok' THEN RAISE NOTICE 'ok: caso 11 — o banco recusa o hash que nao e do conteudo, o arquivo de outra nota e o maior que 1 MB';
  ELSE RAISE EXCEPTION 'FALHOU caso 11: % | % | %', v1, v2, v3; END IF;
END $c$;
RESET ROLE;
DELETE FROM public.estoque_nota WHERE chave = '35261277777777000191550010000005041000005040';
SET ROLE service_role;

-- CASO 12: GUARDA DE 5 ANOS: o service_role nao altera nem apaga (sem o privilegio), e nem o dono da tabela (o gatilho recusa nomeando)
DO $c$ DECLARE u1 text := 'alterou'; d1 text := 'apagou'; u2 text; d2 text; BEGIN
  BEGIN UPDATE public.nota_fiscal_xml SET conteudo = conteudo; EXCEPTION WHEN insufficient_privilege THEN u1 := 'negado'; END;
  BEGIN DELETE FROM public.nota_fiscal_xml; EXCEPTION WHEN insufficient_privilege THEN d1 := 'negado'; END;
  RESET ROLE;
  u2 := pg_temp.recusa('UPDATE public.nota_fiscal_xml SET conteudo = conteudo', '42501', 'o arquivo XML da nota e guardado por 5 anos');
  d2 := pg_temp.recusa('DELETE FROM public.nota_fiscal_xml', '42501', 'o arquivo XML da nota e guardado por 5 anos');
  SET LOCAL ROLE service_role;
  IF u1 = 'negado' AND d1 = 'negado' AND u2 = 'ok' AND d2 = 'ok' THEN RAISE NOTICE 'ok: caso 12 — ninguem altera nem apaga o arquivo: o service_role sem privilegio, o dono pelo gatilho';
  ELSE RAISE EXCEPTION 'FALHOU caso 12: % % % %', u1, d1, u2, d2; END IF;
END $c$;
RESET ROLE;

-- CASO 13: FECHADA ao authenticated e ao anon (ler, gravar e as funcoes: so pelas rotas, com o service_role); e a politica, se um dia houver
-- GRANT, prende cada empresa aos seus arquivos (a OUTRA empresa nao le nenhum; a prova concede o SELECT so dentro do caso e o tira no fim)
DO $c$ DECLARE a int; b int; le text := 'leu'; an text := 'leu'; ins text := 'gravou'; fn text := 'chamou'; fd text := 'chamou'; BEGIN
  PERFORM set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
  SET LOCAL ROLE authenticated;
  BEGIN PERFORM 1 FROM public.nota_fiscal_xml; EXCEPTION WHEN insufficient_privilege THEN le := 'negado'; END;
  BEGIN INSERT INTO public.nota_fiscal_xml (tenant_id, documento_id, chave, sha256, conteudo, bytes, origem) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, '1', '1', '1', 1, 'ANEXADO');
  EXCEPTION WHEN insufficient_privilege THEN ins := 'negado'; END;
  BEGIN PERFORM public.estoque_anexar_xml('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, gen_random_uuid(), 'x', '{}'); EXCEPTION WHEN insufficient_privilege THEN fn := 'negado'; END;
  BEGIN PERFORM public.credito_registrar_documento_com_xml('20e08592-f957-4e72-b7eb-251387e34eb9', NULL, gen_random_uuid(), '{}', 'x'); EXCEPTION WHEN insufficient_privilege THEN fd := 'negado'; END;
  RESET ROLE;
  SET LOCAL ROLE anon;
  BEGIN PERFORM 1 FROM public.nota_fiscal_xml; EXCEPTION WHEN insufficient_privilege THEN an := 'negado'; END;
  RESET ROLE;
  GRANT SELECT ON public.nota_fiscal_xml TO authenticated;
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO a FROM public.nota_fiscal_xml;
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', 'b0000000-0000-0000-0000-000000000001', true);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO b FROM public.nota_fiscal_xml;
  RESET ROLE;
  REVOKE SELECT ON public.nota_fiscal_xml FROM authenticated;
  IF a = 3 AND b = 0 AND le = 'negado' AND an = 'negado' AND ins = 'negado' AND fn = 'negado' AND fd = 'negado'
  THEN RAISE NOTICE 'ok: caso 13 — fechada ao authenticated e ao anon (ler, gravar, as funcoes); com GRANT, a politica da a empresa os seus 3 arquivos e a outra nenhum';
  ELSE RAISE EXCEPTION 'FALHOU caso 13: a=% b=% le=% an=% ins=% fn=% fd=%', a, b, le, an, ins, fn, fd; END IF;
END $c$;

-- CASO 14: a exclusao da EMPRESA inteira (a cascata de tenants) leva os arquivos dela; a outra empresa fica intacta (a prova e desfeita no fim)
DO $c$ DECLARE v_antes int; v_depois int; v_outra int; BEGIN
  PERFORM public.estoque_registrar_nota_com_financeiro('14363adf-857e-48fe-9b18-1bceb7856ee9', NULL, pg_temp.nota('35261277777777000191550010000005031000005030', '503', pg_temp.sha(pg_temp.xml('35261277777777000191550010000005031000005030')), pg_temp.xml('35261277777777000191550010000005031000005030'), '66666666000191'),
    '{"modo":"SEM_FINANCEIRO","motivo":"prova da cascata"}'::jsonb);
  SELECT count(*) INTO v_antes FROM public.nota_fiscal_xml WHERE tenant_id = '14363adf-857e-48fe-9b18-1bceb7856ee9';
  BEGIN
    DELETE FROM public.estoque_nota_financeiro WHERE tenant_id = '14363adf-857e-48fe-9b18-1bceb7856ee9';
    DELETE FROM public.users WHERE tenant_id = '14363adf-857e-48fe-9b18-1bceb7856ee9';
    DELETE FROM public.tenants WHERE id = '14363adf-857e-48fe-9b18-1bceb7856ee9';
    SELECT count(*) INTO v_depois FROM public.nota_fiscal_xml WHERE tenant_id = '14363adf-857e-48fe-9b18-1bceb7856ee9';
    SELECT count(*) INTO v_outra FROM public.nota_fiscal_xml WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9';
    RAISE EXCEPTION 'desfazer' USING ERRCODE = 'P0001';
  EXCEPTION WHEN raise_exception THEN NULL;
  END;
  IF v_antes = 1 AND v_depois = 0 AND v_outra = 3 THEN RAISE NOTICE 'ok: caso 14 — a exclusao da empresa leva os arquivos dela (1 -> 0); os 3 da outra ficam';
  ELSE RAISE EXCEPTION 'FALHOU caso 14: antes=% depois=% outra=%', v_antes, v_depois, v_outra; END IF;
END $c$;

-- CASO 15: o aceite SEM FINANCEIRO tambem guarda o arquivo e os totais destacados
SET ROLE service_role;
DO $c$ DECLARE r jsonb; v text; n int; v_x text := pg_temp.xml('35261277777777000191550010000005041000005040'); BEGIN
  r := pg_temp.aceitar(pg_temp.nota('35261277777777000191550010000005041000005040', '504', pg_temp.sha(v_x), v_x), '{"modo":"SEM_FINANCEIRO","motivo":"amostra gratis"}'::jsonb);
  SELECT count(*) INTO n FROM public.nota_fiscal_xml WHERE estoque_nota_id = (r ->> 'nota_id')::uuid AND sha256 = pg_temp.sha(v_x);
  SELECT concat_ws(',', modo, produtos_destacado, icms_destacado, pis_destacado, cofins_destacado, ipi_destacado) INTO v FROM public.estoque_nota_financeiro WHERE nota_id = (r ->> 'nota_id')::uuid;
  IF n = 1 AND v = 'SEM_FINANCEIRO,1000,120,16.5,76,50' AND (r ->> 'xml_guardado')::boolean
  THEN RAISE NOTICE 'ok: caso 15 — o aceite sem financeiro guarda o arquivo e os destacados';
  ELSE RAISE EXCEPTION 'FALHOU caso 15: n=% v=%', n, v; END IF;
END $c$;
RESET ROLE;
