-- 20261216000100 — A SERIE DO MOTOR E O NOME DOS DOIS MOTORES (dono do produto, 15/12/2026).
-- "O fornecedor e uma pasta. Dentro dessa pasta, as pastas das linhas. Dentro da pasta da linha, as tabelas: a serie 40, a serie 65, a serie 80.
--  Nessa serie, que e a tabela, teremos abas, que serao as tipologias." E: "A VEZA fica aluminio e fica Wolf PVC."
-- 1. orcamentista_motor_tipologia ganha duas colunas GERADAS a partir de `linha` (o texto do arquivo do motor, "VEZA | BELISSIMA 40"):
--    pasta_linha (a pasta da linha, sem o fornecedor e sem o numero: BELISSIMA) e serie (o numero no fim: 40; nula quando a linha nao termina em
--    numero — "LINHA 45 EURO DOOR", "MAXIM-AR", "DESIGN" —, e a tabela e a propria linha). GERADA, nao copiada: a importacao do arquivo do motor
--    (importar_conteudo_da_tabela e superadmin_criar_motor) apaga e regrava a tipologia com lista explicita de colunas, e a gerada se recalcula
--    na regravacao, sem funcao nenhuma mudar (tabela-que-a-importacao-apaga.md). Nenhuma tabela nova aponta o motor: o arrasto do catalogo
--    (orcamentista_arrasto_passos) nao muda e a remocao de motor continua como esta.
-- 2. Os dois motores ganham o nome da familia: "VEZA Aluminio v2" (f0c69f9a) -> "VEZA Alumínio" e "Motor_Wolf_PVC_rev2026-11-17 (7)" (259035a9) ->
--    "Wolf PVC". Uma linha de log por motor, com antes e depois. Os outros motores (o v1 da VEZA e as versoes arquivadas da Wolff) NAO mudam:
--    a remocao deles e decisao do dono do produto, so depois de esta migracao estar aplicada e funcionando.
-- CATALOGO GLOBAL: ADD COLUMN e UPDATE do nome por id. Sem DELETE, sem DROP. Nenhum dado de conta.
-- GUARDA: as colunas ausentes; os dois motores ativos, com os nomes e os fornecedores medidos; os nomes novos livres; as contagens de tipologias
-- medidas em 15/12/2026 (VEZA v2 263, VEZA v1 98, Wolf 170) e nenhuma tipologia sem linha. VERIFICA: a serie de cada linha, nos tres motores.

BEGIN;

DO $guarda$
DECLARE
  v_n integer;
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orcamentista_motor_tipologia' AND column_name IN ('pasta_linha', 'serie')) THEN
    RAISE EXCEPTION 'serie guarda: pasta_linha ou serie ja existe em orcamentista_motor_tipologia (a migracao ja foi aplicada?) no banco %. Nada foi gravado.', current_database();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_motor WHERE id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND fornecedor_id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20'
                    AND nome = 'VEZA Alumínio v2' AND arquivado_em IS NULL) THEN
    RAISE EXCEPTION 'serie guarda: o motor "VEZA Alumínio v2" (f0c69f9a) nao esta ativo com o nome e o fornecedor medidos. Nada foi gravado.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_motor WHERE id = '259035a9-2448-4b2a-81fa-5626e5fa985b' AND fornecedor_id = '44c5c0fe-a0d3-4aab-802d-20a6eff3f654'
                    AND nome = 'Motor_Wolf_PVC_rev2026-11-17 (7)' AND arquivado_em IS NULL) THEN
    RAISE EXCEPTION 'serie guarda: o motor "Motor_Wolf_PVC_rev2026-11-17 (7)" (259035a9) nao esta ativo com o nome e o fornecedor medidos. Nada foi gravado.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_motor WHERE arquivado_em IS NULL AND (
        (fornecedor_id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20' AND nome = 'VEZA Alumínio')
     OR (fornecedor_id = '44c5c0fe-a0d3-4aab-802d-20a6eff3f654' AND nome = 'Wolf PVC'))) THEN
    RAISE EXCEPTION 'serie guarda: ja existe motor ativo com o nome "VEZA Alumínio" ou "Wolf PVC" no mesmo fornecedor. Nada foi gravado.';
  END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia WHERE motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f';
  IF v_n <> 263 THEN RAISE EXCEPTION 'serie guarda: % tipologias no VEZA v2 (medido 263 em 15/12/2026). Nada foi gravado.', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia WHERE motor_id = '822cd509-532a-4a6d-b250-1f34b05102c2';
  IF v_n <> 98 THEN RAISE EXCEPTION 'serie guarda: % tipologias no VEZA v1 (medido 98 em 15/12/2026). Nada foi gravado.', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia WHERE motor_id = '259035a9-2448-4b2a-81fa-5626e5fa985b';
  IF v_n <> 170 THEN RAISE EXCEPTION 'serie guarda: % tipologias no Wolf (medido 170 em 15/12/2026). Nada foi gravado.', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia WHERE linha IS NULL OR btrim(linha) = '';
  IF v_n <> 0 THEN RAISE EXCEPTION 'serie guarda: % tipologias sem linha (medido 0 em 15/12/2026). Nada foi gravado.', v_n; END IF;
END
$guarda$;

-- A linha do arquivo, sem o fornecedor ("VEZA |"): o que vem depois da primeira barra. Sem barra (a Wolff: "EUROPA 42"), e a linha inteira.
-- A serie e o numero no FIM, separado por espaco, depois de ao menos um caractere da linha; a pasta e o que sobra antes dele.
ALTER TABLE public.orcamentista_motor_tipologia
  ADD COLUMN pasta_linha text GENERATED ALWAYS AS (
    NULLIF(CASE WHEN (CASE WHEN position(' |' in btrim(linha)) > 0 THEN btrim(substr(btrim(linha), position(' |' in btrim(linha)) + 2)) ELSE btrim(linha) END) ~ '^.*\S\s+\d+$'
                THEN regexp_replace(CASE WHEN position(' |' in btrim(linha)) > 0 THEN btrim(substr(btrim(linha), position(' |' in btrim(linha)) + 2)) ELSE btrim(linha) END, '\s+\d+$', '')
                ELSE CASE WHEN position(' |' in btrim(linha)) > 0 THEN btrim(substr(btrim(linha), position(' |' in btrim(linha)) + 2)) ELSE btrim(linha) END END, '')
  ) STORED,
  ADD COLUMN serie text GENERATED ALWAYS AS (
    substring(CASE WHEN position(' |' in btrim(linha)) > 0 THEN btrim(substr(btrim(linha), position(' |' in btrim(linha)) + 2)) ELSE btrim(linha) END from '^.*\S\s+(\d+)$')
  ) STORED;
COMMENT ON COLUMN public.orcamentista_motor_tipologia.pasta_linha IS
  'A pasta da linha (dono do produto, 15/12/2026): a coluna linha sem o fornecedor e sem o numero da serie. GERADA de linha: se recalcula quando a importacao regrava a tipologia.';
COMMENT ON COLUMN public.orcamentista_motor_tipologia.serie IS
  'A serie, a TABELA que tem as tipologias como abas (dono do produto, 15/12/2026): o numero no fim da linha ("BELISSIMA 40" -> 40). Nula = a linha nao termina em numero e a tabela e a propria linha. GERADA de linha.';

DO $carga$
DECLARE
  r record;
  v_antes jsonb;
BEGIN
  FOR r IN SELECT * FROM (VALUES
      ('f0c69f9a-a650-49d7-a430-0401bb72779f'::uuid, 'VEZA Alumínio'),
      ('259035a9-2448-4b2a-81fa-5626e5fa985b'::uuid, 'Wolf PVC')) AS x(id, nome_novo) LOOP
    SELECT to_jsonb(m) INTO v_antes FROM public.orcamentista_motor m WHERE m.id = r.id;
    UPDATE public.orcamentista_motor SET nome = r.nome_novo WHERE id = r.id;
    INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
    VALUES (NULL, 'orcamentista_motor', r.id::text,
            jsonb_build_object('orcamentista_motor', v_antes, 'migracao', '20261216000100_serie_do_motor_e_nome_dos_motores'),
            jsonb_build_object('orcamentista_motor', (SELECT to_jsonb(m) FROM public.orcamentista_motor m WHERE m.id = r.id)), NULL);
  END LOOP;
END
$carga$;

DO $verifica$
DECLARE
  v_n integer;
  v_atual text;
  v_esperado text;
BEGIN
  -- a serie de cada linha, por motor: "pasta/serie=quantas" (serie nula escrita como "-")
  SELECT string_agg(pasta_linha || '/' || coalesce(serie, '-') || '=' || n, ', ' ORDER BY pasta_linha, serie::integer NULLS FIRST) INTO v_atual
    FROM (SELECT pasta_linha, serie, count(*) n FROM public.orcamentista_motor_tipologia WHERE motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' GROUP BY 1, 2) s;
  v_esperado := 'ACOPLE/-=6, BELÍSSIMA/40=17, BELÍSSIMA/65=30, BELÍSSIMA/80=2, FIXO/-=9, LINHA/25=10, LINHA/30=33, LINHA/42=8, LINHA 45 EURO DOOR/-=99, MAXIM-AR/-=10, '
             || 'PIVOTANTE MINIMALISTA/-=2, PORTÃO CONTRA PESO/-=3, PORTÃO DE CORRER/-=1, PORTÃO DE GIRO/-=1, REVESTIMENTO/-=4, ROMANA/60=20, ROMANA/80=6, ROMANA/125=1, '
             || 'STRONG LINE MINIMALISTA/-=1';
  IF v_atual IS DISTINCT FROM v_esperado THEN RAISE EXCEPTION 'serie verifica: VEZA v2 = % (esperado %)', v_atual, v_esperado; END IF;
  SELECT string_agg(pasta_linha || '/' || coalesce(serie, '-') || '=' || n, ', ' ORDER BY pasta_linha, serie::integer NULLS FIRST) INTO v_atual
    FROM (SELECT pasta_linha, serie, count(*) n FROM public.orcamentista_motor_tipologia WHERE motor_id = '259035a9-2448-4b2a-81fa-5626e5fa985b' GROUP BY 1, 2) s;
  v_esperado := 'DESIGN/-=1, EUROPA/42=111, EUROPA/60=58';
  IF v_atual IS DISTINCT FROM v_esperado THEN RAISE EXCEPTION 'serie verifica: Wolf = % (esperado %)', v_atual, v_esperado; END IF;
  SELECT string_agg(pasta_linha || '/' || coalesce(serie, '-') || '=' || n, ', ' ORDER BY pasta_linha, serie::integer NULLS FIRST) INTO v_atual
    FROM (SELECT pasta_linha, serie, count(*) n FROM public.orcamentista_motor_tipologia WHERE motor_id = '822cd509-532a-4a6d-b250-1f34b05102c2' GROUP BY 1, 2) s;
  v_esperado := 'ACOPLE/-=2, BELÍSSIMA/40=3, BELÍSSIMA/65=12, LINHA/25=7, LINHA/30=37, LINHA/42=3, MAXIM-AR BELÍSSIMA/-=2, MINIMALISTA/-=1, PORTÕES/-=2, REVESTIMENTO/-=8, ROMANA/60=19, ROMANA/80=2';
  IF v_atual IS DISTINCT FROM v_esperado THEN RAISE EXCEPTION 'serie verifica: VEZA v1 = % (esperado %)', v_atual, v_esperado; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia WHERE pasta_linha IS NULL;
  IF v_n <> 0 THEN RAISE EXCEPTION 'serie verifica: % tipologias sem pasta_linha', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor WHERE (id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND nome = 'VEZA Alumínio')
                                                              OR (id = '259035a9-2448-4b2a-81fa-5626e5fa985b' AND nome = 'Wolf PVC');
  IF v_n <> 2 THEN RAISE EXCEPTION 'serie verifica: % dos 2 motores com o nome novo', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor WHERE id = '822cd509-532a-4a6d-b250-1f34b05102c2' AND nome = 'VEZA Alumínio v1';
  IF v_n <> 1 THEN RAISE EXCEPTION 'serie verifica: o motor v1 mudou de nome'; END IF;
  SELECT count(*) INTO v_n FROM public.superadmin_alteracao_log WHERE tabela = 'orcamentista_motor' AND antes ->> 'migracao' = '20261216000100_serie_do_motor_e_nome_dos_motores';
  IF v_n <> 2 THEN RAISE EXCEPTION 'serie verifica: % linhas de log (esperado 2)', v_n; END IF;
  RAISE NOTICE 'serie: 3 motores, 19 + 3 + 12 linhas lidas; VEZA Alumínio e Wolf PVC renomeados';
END
$verifica$;

COMMIT;
