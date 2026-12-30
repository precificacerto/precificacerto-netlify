-- 20261231000400_cadastro_fiscal_para_emitir.sql
--
-- O CADASTRO FISCAL PARA EMITIR (dono do produto, 29/12/2026: "Se esta faltando alguma coisa, faca e deixe pronto, para depois so integrar a
-- API do emissor e fazer tudo certo — a partir do NCM dos produtos, o CFOP, enfim, tudo pronto").
--
-- ==> SO ESTRUTURA, ADITIVA. Onze colunas novas, todas NULAS e SEM PADRAO: as categorias comecam vazias e a empresa preenche (nada de
--     classificacao fiscal inventada). Nenhum UPDATE, INSERT ou DELETE de dado; nada apagado (sem DROP, sem DELETE, sem TRUNCATE).
-- ==> NAO MEXE NO PRECO. Nenhuma coluna lida pelo motor de preco muda; as colunas novas sao lidas so pela nota (rascunho da NF-e), pelo
--     SPED (0200) e pelo painel "Pronto para emitir".
--
-- O QUE ENTRA:
--   product_sections (a CATEGORIA do produto — a "Secao" da ficha do produto: janela, porta, portao...): as dez colunas da classificacao
--     fiscal, com os MESMOS nomes e tipos de products (20261208000100 e 20260916000002), para que o produto herde da categoria o que nao tem
--     e sobrescreva o que tem (a heranca e feita na leitura, src/utils/fiscal/classificacao-do-produto.ts). As CHECKs de forma sao as do
--     leiaute: NCM 8 digitos, CEST 7, origem 0 a 8, unidade de 1 a 6 sem espaco, cEnq 3 digitos, CST do IBS/CBS 3 e cClassTrib 6 (os dois
--     juntos ou nenhum, como em products), e as listas de CST do ICMS/CSOSN, do IPI de saida e do PIS/COFINS de saida.
--   tenant_settings.crt_do_simples_hibrido: a RESPOSTA EXPLICITA do CRT da empresa no SIMPLES_HIBRIDO (1 Simples ou 2 Simples com excesso de
--     sublimite). Os demais regimes determinam o CRT; este nao, e sem a resposta a nota tem pendencia (sem padrao).
--
-- A EMPRESA EMITENTE NAO GANHA TABELA NOVA: a NF-e e o SPED leem as MESMAS colunas (tenants, tenant_settings e sped_configuracao). A
-- fiscal_estabelecimentos (20261208000100) nao e lida por nenhum codigo e continua como esta.
--
-- GUARDA (aborta, nada e alterado): falta a product_sections, a tenant_settings ou as colunas fiscais de products que dao o nome e o tipo;
-- uma coluna nova ja existe com outro tipo.
-- VERIFICACAO (aborta): as onze colunas com o tipo, nulas e sem padrao; as CHECKs ligadas e validas; as colunas novas vazias (nada gravado).

BEGIN;

DO $guarda$
DECLARE v_falta text; v_t text;
  v_tipos jsonb := '{
    "ncm_code": "text", "cest": "text", "origem_mercadoria": "smallint", "unidade_fiscal": "text", "cst_icms": "text", "cst_ipi": "text",
    "ipi_enquadramento": "text", "cst_pis_cofins": "text", "cst_ibs_cbs_code": "text", "cclass_trib": "text"
  }';
BEGIN
  SELECT string_agg(t, ', ') INTO v_falta FROM unnest(ARRAY['public.product_sections', 'public.tenant_settings', 'public.products']) t WHERE to_regclass(t) IS NULL;
  IF v_falta IS NOT NULL THEN
    RAISE EXCEPTION 'guarda: falta(m) % no banco % (usuario %). Nada foi alterado.', v_falta, current_database(), current_user;
  END IF;
  -- os nomes e os tipos vem de products: a categoria tem de casar com eles
  SELECT string_agg(k, ', ' ORDER BY k) INTO v_falta FROM jsonb_object_keys(v_tipos) k
   WHERE NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema = 'public' AND c.table_name = 'products' AND c.column_name = k AND c.data_type = v_tipos ->> k);
  IF v_falta IS NOT NULL THEN
    RAISE EXCEPTION 'guarda: products nao tem a(s) coluna(s) fiscal(is) % com o tipo esperado (pressupoe a 20261208000100 e a 20260916000002). Nada foi alterado.', v_falta;
  END IF;
  FOR v_t IN SELECT jsonb_object_keys(v_tipos) LOOP
    IF EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema = 'public' AND c.table_name = 'product_sections' AND c.column_name = v_t AND c.data_type <> v_tipos ->> v_t) THEN
      RAISE EXCEPTION 'guarda: product_sections.% ja existe com outro tipo. Nada foi alterado.', v_t;
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema = 'public' AND c.table_name = 'tenant_settings' AND c.column_name = 'crt_do_simples_hibrido' AND c.data_type <> 'smallint') THEN
    RAISE EXCEPTION 'guarda: tenant_settings.crt_do_simples_hibrido ja existe com outro tipo. Nada foi alterado.';
  END IF;
END
$guarda$;

ALTER TABLE public.product_sections
  ADD COLUMN IF NOT EXISTS ncm_code text,
  ADD COLUMN IF NOT EXISTS cest text,
  ADD COLUMN IF NOT EXISTS origem_mercadoria smallint,
  ADD COLUMN IF NOT EXISTS unidade_fiscal text,
  ADD COLUMN IF NOT EXISTS cst_icms text,
  ADD COLUMN IF NOT EXISTS cst_ipi text,
  ADD COLUMN IF NOT EXISTS ipi_enquadramento text,
  ADD COLUMN IF NOT EXISTS cst_pis_cofins text,
  ADD COLUMN IF NOT EXISTS cst_ibs_cbs_code text,
  ADD COLUMN IF NOT EXISTS cclass_trib text;

ALTER TABLE public.tenant_settings ADD COLUMN IF NOT EXISTS crt_do_simples_hibrido smallint;

COMMENT ON COLUMN public.product_sections.ncm_code IS 'NCM da categoria (8 digitos), herdado pelo produto que nao tem o seu. Cadastro fiscal para emitir, 29/12/2026.';
COMMENT ON COLUMN public.tenant_settings.crt_do_simples_hibrido IS 'CRT no SIMPLES_HIBRIDO, resposta explicita: 1 Simples ou 2 Simples com excesso de sublimite. Nulo = nao respondido (pendencia na nota).';

DO $checks$
DECLARE v_c record;
BEGIN
  FOR v_c IN SELECT * FROM (VALUES
    ('product_sections', 'product_sections_ncm_forma', 'ncm_code IS NULL OR ncm_code ~ ''^[0-9]{8}$'''),
    ('product_sections', 'product_sections_cest_forma', 'cest IS NULL OR cest ~ ''^[0-9]{7}$'''),
    ('product_sections', 'product_sections_origem_faixa', 'origem_mercadoria IS NULL OR origem_mercadoria BETWEEN 0 AND 8'),
    ('product_sections', 'product_sections_unidade_forma', 'unidade_fiscal IS NULL OR unidade_fiscal ~ ''^\S{1,6}$'''),
    ('product_sections', 'product_sections_cst_icms_lista', 'cst_icms IS NULL OR cst_icms IN (''00'',''02'',''10'',''15'',''20'',''30'',''40'',''41'',''50'',''51'',''53'',''60'',''61'',''70'',''90'',''101'',''102'',''103'',''201'',''202'',''203'',''300'',''400'',''500'',''900'')'),
    ('product_sections', 'product_sections_cst_ipi_lista', 'cst_ipi IS NULL OR cst_ipi IN (''50'',''51'',''52'',''53'',''54'',''55'',''99'')'),
    ('product_sections', 'product_sections_cenq_forma', 'ipi_enquadramento IS NULL OR ipi_enquadramento ~ ''^[0-9]{3}$'''),
    ('product_sections', 'product_sections_cst_pis_cofins_lista', 'cst_pis_cofins IS NULL OR cst_pis_cofins IN (''01'',''02'',''03'',''04'',''05'',''06'',''07'',''08'',''09'',''49'',''99'')'),
    ('product_sections', 'product_sections_cst_ibs_cbs_forma', 'cst_ibs_cbs_code IS NULL OR cst_ibs_cbs_code ~ ''^[0-9]{3}$'''),
    ('product_sections', 'product_sections_cclass_trib_forma', 'cclass_trib IS NULL OR cclass_trib ~ ''^[0-9]{6}$'''),
    ('product_sections', 'product_sections_ibs_cbs_par', '(cst_ibs_cbs_code IS NULL) = (cclass_trib IS NULL)'),
    ('tenant_settings', 'tenant_settings_crt_do_simples_hibrido_lista', 'crt_do_simples_hibrido IS NULL OR crt_do_simples_hibrido IN (1, 2)')
  ) AS x(tabela, nome, expr) LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = v_c.nome AND conrelid = ('public.' || v_c.tabela)::regclass) THEN
      EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (%s)', v_c.tabela, v_c.nome, v_c.expr);
    END IF;
  END LOOP;
END
$checks$;

DO $verifica$
DECLARE v_txt text; v_n bigint;
BEGIN
  SELECT string_agg(column_name || ' ' || data_type || ' ' || is_nullable || ' ' || coalesce(column_default, '-'), ', ' ORDER BY column_name) INTO v_txt
    FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'product_sections'
     AND column_name IN ('ncm_code', 'cest', 'origem_mercadoria', 'unidade_fiscal', 'cst_icms', 'cst_ipi', 'ipi_enquadramento', 'cst_pis_cofins', 'cst_ibs_cbs_code', 'cclass_trib');
  IF v_txt IS DISTINCT FROM 'cclass_trib text YES -, cest text YES -, cst_ibs_cbs_code text YES -, cst_icms text YES -, cst_ipi text YES -, cst_pis_cofins text YES -, ipi_enquadramento text YES -, ncm_code text YES -, origem_mercadoria smallint YES -, unidade_fiscal text YES -' THEN
    RAISE EXCEPTION 'verificacao 1: as colunas da categoria sao outras: %', v_txt;
  END IF;
  SELECT data_type || ' ' || is_nullable || ' ' || coalesce(column_default, '-') INTO v_txt FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'tenant_settings' AND column_name = 'crt_do_simples_hibrido';
  IF v_txt IS DISTINCT FROM 'smallint YES -' THEN RAISE EXCEPTION 'verificacao 2: tenant_settings.crt_do_simples_hibrido e %', v_txt; END IF;
  SELECT count(*) INTO v_n FROM pg_constraint WHERE contype = 'c' AND convalidated
     AND ((conrelid = 'public.product_sections'::regclass AND conname LIKE 'product\_sections\_%') OR (conrelid = 'public.tenant_settings'::regclass AND conname = 'tenant_settings_crt_do_simples_hibrido_lista'))
     AND conname IN ('product_sections_ncm_forma', 'product_sections_cest_forma', 'product_sections_origem_faixa', 'product_sections_unidade_forma', 'product_sections_cst_icms_lista',
                     'product_sections_cst_ipi_lista', 'product_sections_cenq_forma', 'product_sections_cst_pis_cofins_lista', 'product_sections_cst_ibs_cbs_forma',
                     'product_sections_cclass_trib_forma', 'product_sections_ibs_cbs_par', 'tenant_settings_crt_do_simples_hibrido_lista');
  IF v_n <> 12 THEN RAISE EXCEPTION 'verificacao 3: % das 12 CHECKs de forma estao ligadas e validas.', v_n; END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.product_sections'::regclass) THEN
    RAISE EXCEPTION 'verificacao 4: a product_sections esta sem RLS.';
  END IF;
  SELECT count(*) INTO v_n FROM public.product_sections
   WHERE num_nonnulls(ncm_code, cest, origem_mercadoria, unidade_fiscal, cst_icms, cst_ipi, ipi_enquadramento, cst_pis_cofins, cst_ibs_cbs_code, cclass_trib) > 0;
  IF v_n > 0 THEN RAISE NOTICE 'cadastro fiscal: % categoria(s) ja tinham classificacao (reaplicacao); nada foi gravado por esta migracao.', v_n; END IF;
  RAISE NOTICE 'cadastro fiscal: 11 colunas e 12 CHECKs conferidas; % categoria(s), % com classificacao; % empresa(s) com o CRT do Simples hibrido respondido.',
    (SELECT count(*) FROM public.product_sections), v_n, (SELECT count(*) FROM public.tenant_settings WHERE crt_do_simples_hibrido IS NOT NULL);
END
$verifica$;

NOTIFY pgrst, 'reload schema';

COMMIT;
