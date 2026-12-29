-- Os casos do harness da 20261230000100, sobre a base com a migracao aplicada DUAS vezes. Cada caso: NOTICE 'ok: ...' ou EXCEPTION 'FALHOU ...'.
-- A escrita roda como o service_role (quem grava em producao e a rota, pelo supabaseAdmin). A = De Paula (20e08592..., CNPJ 11222333000181),
-- B = Outra (14363adf..., CNPJ 11444777000161). Usuario a...01 admin de A. Os XML sao textos ficticios: o banco confere o hash, o tamanho, a
-- chave (forma, modelo 55 e o CNPJ do emitente) e o mes; o conteudo da NF-e e conferido pela rota (lerNotaDeSaida).

CREATE OR REPLACE FUNCTION pg_temp.chave(p_cnpj text, p_numero int, p_aamm text DEFAULT '2611') RETURNS text LANGUAGE sql AS
$$ SELECT '35' || p_aamm || p_cnpj || '55' || '001' || lpad(p_numero::text, 9, '0') || '1' || lpad(p_numero::text, 8, '0') || '0' $$;
CREATE OR REPLACE FUNCTION pg_temp.nota(p_tenant uuid, p_chave text, p_numero int, p_emitida date, p_competencia date) RETURNS void LANGUAGE sql AS $$
  INSERT INTO public.sped_nota_saida (tenant_id, chave, numero, serie, emitida_em, competencia, valor_total, sha256, conteudo, bytes, criado_por)
  SELECT p_tenant, p_chave, p_numero::text, '1', p_emitida, p_competencia, 100, encode(sha256(convert_to(x, 'UTF8')), 'hex'), x, octet_length(convert_to(x, 'UTF8')), NULL
    FROM (SELECT '<nfeProc><NFe><infNFe Id="NFe' || p_chave || '">saída fictícia ' || p_numero || '</infNFe></NFe></nfeProc>' AS x) t $$;

SET ROLE service_role;

-- CASO 1: a nota de saida de A, com o CNPJ de A na chave, entra em novembro
DO $c$ BEGIN
  PERFORM pg_temp.nota('20e08592-f957-4e72-b7eb-251387e34eb9', pg_temp.chave('11222333000181', 101), 101, '2026-11-10', '2026-11-01');
  IF (SELECT count(*) FROM public.sped_nota_saida WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND competencia = '2026-11-01') = 1
  THEN RAISE NOTICE 'ok: caso 1 — a NF-e de saida de A entra em novembro, com o hash conferido pelo banco';
  ELSE RAISE EXCEPTION 'FALHOU caso 1: %', (SELECT count(*) FROM public.sped_nota_saida); END IF;
END $c$;

-- CASO 2: a mesma chave nao entra duas vezes
DO $c$ BEGIN
  BEGIN
    PERFORM pg_temp.nota('20e08592-f957-4e72-b7eb-251387e34eb9', pg_temp.chave('11222333000181', 101), 101, '2026-11-10', '2026-11-01');
    RAISE EXCEPTION 'FALHOU caso 2: a chave entrou duas vezes';
  EXCEPTION WHEN unique_violation THEN
    IF SQLERRM LIKE '%sped_nota_saida_uma_por_chave%' THEN RAISE NOTICE 'ok: caso 2 — a mesma chave e recusada (UNIQUE tenant + chave)';
    ELSE RAISE EXCEPTION 'FALHOU caso 2: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 3: a nota de OUTRO EMITENTE (o CNPJ da chave nao e o de A) e recusada pelo gatilho, e nada entra
DO $c$ BEGIN
  BEGIN
    PERFORM pg_temp.nota('20e08592-f957-4e72-b7eb-251387e34eb9', pg_temp.chave('22333444000181', 102), 102, '2026-11-11', '2026-11-01');
    RAISE EXCEPTION 'FALHOU caso 3: a nota de outro emitente entrou';
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM LIKE 'a nota % e de outro emitente (CNPJ 22333444000181)%(CNPJ 11222333000181)' AND (SELECT count(*) FROM public.sped_nota_saida) = 1
    THEN RAISE NOTICE 'ok: caso 3 — a nota de outro emitente e recusada (22023), e nada entra';
    ELSE RAISE EXCEPTION 'FALHOU caso 3: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 4: B nao grava a nota de A (o CNPJ da chave e conferido contra o da empresa da linha)
DO $c$ BEGIN
  BEGIN
    PERFORM pg_temp.nota('14363adf-857e-48fe-9b18-1bceb7856ee9', pg_temp.chave('11222333000181', 103), 103, '2026-11-11', '2026-11-01');
    RAISE EXCEPTION 'FALHOU caso 4: B gravou nota com o CNPJ de A';
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM LIKE '%(CNPJ 11444777000161)' THEN RAISE NOTICE 'ok: caso 4 — a empresa B nao grava nota emitida por A';
    ELSE RAISE EXCEPTION 'FALHOU caso 4: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 5: a competencia que nao e o mes da emissao e recusada (CHECK)
DO $c$ BEGIN
  BEGIN
    PERFORM pg_temp.nota('20e08592-f957-4e72-b7eb-251387e34eb9', pg_temp.chave('11222333000181', 104), 104, '2026-11-30', '2026-12-01');
    RAISE EXCEPTION 'FALHOU caso 5: entrou com a competencia errada';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM LIKE '%sped_nota_saida_competencia_da_emissao%' THEN RAISE NOTICE 'ok: caso 5 — a competencia e a do mes da emissao (CHECK)';
    ELSE RAISE EXCEPTION 'FALHOU caso 5: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 6: o sha256 que nao e o do conteudo e recusado
DO $c$ BEGIN
  BEGIN
    INSERT INTO public.sped_nota_saida (tenant_id, chave, numero, serie, emitida_em, competencia, sha256, conteudo, bytes)
      VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', pg_temp.chave('11222333000181', 105), '105', '1', '2026-11-12', '2026-11-01', repeat('a', 64), '<x/>', 4);
    RAISE EXCEPTION 'FALHOU caso 6: o hash errado entrou';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM LIKE '%sped_nota_saida_hash_confere%' THEN RAISE NOTICE 'ok: caso 6 — o sha256 e recalculado pelo banco';
    ELSE RAISE EXCEPTION 'FALHOU caso 6: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 7: declarar novembro sem saidas e recusado (o mes tem nota)
DO $c$ BEGIN
  BEGIN
    INSERT INTO public.sped_declaracao_sem_saidas (tenant_id, competencia, declarado_por) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', '2026-11-01', 'a0000000-0000-0000-0000-000000000001');
    RAISE EXCEPTION 'FALHOU caso 7: declarou sem saidas um mes com nota';
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM = 'o mes 11/2026 tem nota de saida importada: nao se declara sem saidas' THEN RAISE NOTICE 'ok: caso 7 — o mes com nota de saida nao se declara sem saidas';
    ELSE RAISE EXCEPTION 'FALHOU caso 7: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 8: outubro declarado sem saidas (quem e quando); a nota de outubro, depois, e recusada
DO $c$ BEGIN
  INSERT INTO public.sped_declaracao_sem_saidas (tenant_id, competencia, declarado_por) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', '2026-10-01', 'a0000000-0000-0000-0000-000000000001');
  BEGIN
    PERFORM pg_temp.nota('20e08592-f957-4e72-b7eb-251387e34eb9', pg_temp.chave('11222333000181', 90, '2610'), 90, '2026-10-15', '2026-10-01');
    RAISE EXCEPTION 'FALHOU caso 8: a nota entrou num mes declarado sem saidas';
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM LIKE 'o mes 10/2026 esta declarado sem saidas%' AND (SELECT declarado_por FROM public.sped_declaracao_sem_saidas WHERE competencia = '2026-10-01') = 'a0000000-0000-0000-0000-000000000001'
    THEN RAISE NOTICE 'ok: caso 8 — outubro declarado sem saidas (com quem), e a nota de outubro e recusada';
    ELSE RAISE EXCEPTION 'FALHOU caso 8: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 9: duas declaracoes ativas do mesmo mes nao cabem
DO $c$ BEGIN
  BEGIN
    INSERT INTO public.sped_declaracao_sem_saidas (tenant_id, competencia) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', '2026-10-01');
    RAISE EXCEPTION 'FALHOU caso 9: duas declaracoes ativas';
  EXCEPTION WHEN unique_violation THEN RAISE NOTICE 'ok: caso 9 — uma declaracao ativa por mes';
  END;
END $c$;

-- CASO 10: desfazer grava quem e quando (nada e apagado), e a nota de outubro entra
DO $c$ BEGIN
  UPDATE public.sped_declaracao_sem_saidas SET desfeito_em = now(), desfeito_por = 'a0000000-0000-0000-0000-000000000001' WHERE competencia = '2026-10-01';
  PERFORM pg_temp.nota('20e08592-f957-4e72-b7eb-251387e34eb9', pg_temp.chave('11222333000181', 90, '2610'), 90, '2026-10-15', '2026-10-01');
  IF (SELECT count(*) FROM public.sped_declaracao_sem_saidas WHERE competencia = '2026-10-01' AND desfeito_em IS NOT NULL) = 1
     AND (SELECT count(*) FROM public.sped_nota_saida WHERE competencia = '2026-10-01') = 1
  THEN RAISE NOTICE 'ok: caso 10 — desfeita (a linha fica, com quem e quando), a nota de outubro entra';
  ELSE RAISE EXCEPTION 'FALHOU caso 10'; END IF;
END $c$;

-- CASO 11: o service_role nao muda a competencia da declaracao (UPDATE so em desfeito_*), nem altera ou apaga a nota
DO $c$ DECLARE n int := 0; BEGIN
  BEGIN UPDATE public.sped_declaracao_sem_saidas SET competencia = '2026-09-01'; EXCEPTION WHEN insufficient_privilege THEN n := n + 1; END;
  BEGIN UPDATE public.sped_nota_saida SET valor_total = 1; EXCEPTION WHEN insufficient_privilege THEN n := n + 1; END;
  BEGIN DELETE FROM public.sped_nota_saida; EXCEPTION WHEN insufficient_privilege THEN n := n + 1; END;
  IF n = 3 THEN RAISE NOTICE 'ok: caso 11 — o service_role so desfaz a declaracao; nao altera nem apaga a nota';
  ELSE RAISE EXCEPTION 'FALHOU caso 11: % de 3 recusas', n; END IF;
END $c$;

RESET ROLE;

-- CASO 12: nem o dono da tabela altera ou apaga a nota guardada (o gatilho), mas a exclusao da empresa inteira leva a nota junto
DO $c$ DECLARE n int := 0; BEGIN
  BEGIN UPDATE public.sped_nota_saida SET valor_total = 1; EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM LIKE 'o XML da nota de saida e guardado%' THEN n := n + 1; END IF; END;
  BEGIN DELETE FROM public.sped_nota_saida; EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM LIKE 'o XML da nota de saida e guardado%' THEN n := n + 1; END IF; END;
  INSERT INTO public.tenants (id, name, cnpj_cpf) VALUES ('c0000000-0000-4000-8000-000000000001', 'Terceira Ficticia', '11.555.888/0001-07');
  PERFORM pg_temp.nota('c0000000-0000-4000-8000-000000000001', pg_temp.chave('11555888000107', 1), 1, '2026-11-03', '2026-11-01');
  DELETE FROM public.tenants WHERE id = 'c0000000-0000-4000-8000-000000000001';
  IF n = 2 AND (SELECT count(*) FROM public.sped_nota_saida WHERE tenant_id = 'c0000000-0000-4000-8000-000000000001') = 0 AND (SELECT count(*) FROM public.sped_nota_saida) = 2
  THEN RAISE NOTICE 'ok: caso 12 — a nota e imutavel (UPDATE e DELETE recusados pelo gatilho); a exclusao da empresa a leva em cascata';
  ELSE RAISE EXCEPTION 'FALHOU caso 12: % recusas, % notas', n, (SELECT count(*) FROM public.sped_nota_saida); END IF;
END $c$;

-- CASO 13: anon e authenticated nao leem nem gravam as tabelas novas
DO $c$ BEGIN
  IF NOT has_table_privilege('authenticated', 'public.sped_nota_saida', 'SELECT') AND NOT has_table_privilege('anon', 'public.sped_nota_saida', 'SELECT')
     AND NOT has_table_privilege('authenticated', 'public.sped_declaracao_sem_saidas', 'INSERT') AND NOT has_table_privilege('authenticated', 'public.sped_nota_saida', 'INSERT')
  THEN RAISE NOTICE 'ok: caso 13 — nada a anon e authenticated nas tabelas novas';
  ELSE RAISE EXCEPTION 'FALHOU caso 13'; END IF;
END $c$;

SET ROLE service_role;

-- CASO 14: as respostas do 1010 so S ou N, e nulas por padrao; o saldo inicial nao e negativo; o dia do vencimento entre 1 e 31
DO $c$ DECLARE n int := 0; BEGIN
  INSERT INTO public.sped_configuracao (tenant_id) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9');
  BEGIN UPDATE public.sped_configuracao SET ind_exp = 'X'; EXCEPTION WHEN check_violation THEN n := n + 1; END;
  BEGIN UPDATE public.sped_configuracao SET icms_saldo_credor_inicial = -1; EXCEPTION WHEN check_violation THEN n := n + 1; END;
  BEGIN UPDATE public.sped_configuracao SET icms_dia_vencimento = 32; EXCEPTION WHEN check_violation THEN n := n + 1; END;
  BEGIN UPDATE public.sped_configuracao SET saldo_inicial_competencia = '2026-11-15'; EXCEPTION WHEN check_violation THEN n := n + 1; END;
  UPDATE public.sped_configuracao SET ind_exp = 'N', icms_saldo_credor_inicial = 0, icms_dia_vencimento = 20, saldo_inicial_competencia = '2026-11-01', icms_cod_receita = '046-2';
  IF n = 4 AND (SELECT ind_ccrf IS NULL AND ipi_saldo_credor_inicial IS NULL AND ind_exp = 'N' FROM public.sped_configuracao)
  THEN RAISE NOTICE 'ok: caso 14 — o 1010 so S/N e nulo sem resposta; saldo, dia e mes conferidos; zero so quando gravado';
  ELSE RAISE EXCEPTION 'FALHOU caso 14: % recusas', n; END IF;
END $c$;

-- CASO 15: o saldo a transportar da geracao nao e negativo, e a geracao antiga fica nula
DO $c$ DECLARE n int := 0; BEGIN
  INSERT INTO public.sped_geracao (tenant_id, competencia, cod_ver, sha256, linhas, bytes, contagem) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', '2026-10-01', '020', repeat('b', 64), 10, 100, '{}');
  BEGIN
    INSERT INTO public.sped_geracao (tenant_id, competencia, cod_ver, sha256, linhas, bytes, contagem, icms_saldo_credor_transportar) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', '2026-11-01', '020', repeat('c', 64), 10, 100, '{}', -5);
  EXCEPTION WHEN check_violation THEN n := 1; END;
  IF n = 1 AND (SELECT icms_saldo_credor_transportar IS NULL AND ipi_saldo_credor_transportar IS NULL FROM public.sped_geracao WHERE competencia = '2026-10-01')
  THEN RAISE NOTICE 'ok: caso 15 — o saldo a transportar nao e negativo; sem ele, a geracao fica nula';
  ELSE RAISE EXCEPTION 'FALHOU caso 15'; END IF;
END $c$;

RESET ROLE;
