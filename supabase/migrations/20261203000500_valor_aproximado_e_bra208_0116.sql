-- 20261203000500 -- pedido 0116 (dono do produto, 03/12/2026): o VALOR APROXIMADO e o BRA-208 provisorio.
--
-- GRAVA DADO DE CONTA? Nao. Grava dado do CATALOGO (tabela do fornecedor ALUMICONTE FERRAGENS, sem tenant): 2 linhas. Nada e apagado, nada e
-- recalculado para tras.
--
-- 1) `orcamentista_orcamento_valor_aproximado`: o componente sem preco em nenhuma tabela vigente que entrou no calculo com o preco do mais proximo.
--    So INSERT, por calculo (como a falta e o material). O valor aproximado NAO e gravado na tabela do fornecedor: vive aqui, no calculo.
-- 2) A CHECK da resolucao do material ganha 'aproximado' (o material que usou o preco do mais proximo diz isso; nunca finge ter sido achado).
-- 3) BRA700C (PRETO, 27,21) e BRA700EBC (BRANCO, 28,38), referencia_perfil BRA-208, na ALUMICONTE FERRAGENS (8de15b1a-...): braco 400 mm BRA700 da
--    Alumiconte, ultima entrada no estoque do WVetro; PROVISORIO aprovado pelo dono do produto em 03/12/2026. Formato das linhas DOB751C/FEC170C.
--    So INSERT se nao existe. Preco BRUTO em `custo`; creditos em cascata (ICMS 12 + PIS/COFINS 9,25 sobre o saldo = 20,14%).
BEGIN;

DO $guarda$
DECLARE
  v_def text;
BEGIN
  IF to_regclass('public.orcamentista_orcamento_item') IS NULL OR to_regclass('public.orcamentista_orcamento_item_material') IS NULL OR to_regclass('public.tenants') IS NULL THEN
    RAISE EXCEPTION 'guarda: tabelas do orcamento ausentes. Nada foi alterado.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_tabela WHERE id = '8de15b1a-8593-571c-b204-355633a77f2d' AND categoria_chave = 'FERRAGENS' AND familia = 'ALUMINIO' AND vigente) THEN
    RAISE EXCEPTION 'guarda: a tabela ALUMICONTE FERRAGENS vigente (8de15b1a-...) nao existe como esperado. Nada foi alterado.';
  END IF;
  IF (SELECT count(*) FROM public.orcamentista_tabela_item WHERE tabela_id = '8de15b1a-8593-571c-b204-355633a77f2d' AND codigo IN ('DOB751C', 'FEC170C')) <> 2 THEN
    RAISE EXCEPTION 'guarda: DOB751C e FEC170C (o formato de referencia) nao estao na ALUMICONTE FERRAGENS. Nada foi alterado.';
  END IF;
  SELECT pg_get_constraintdef(oid) INTO v_def FROM pg_constraint WHERE conrelid = 'public.orcamentista_orcamento_item_material'::regclass AND conname = 'orcamentista_orcamento_item_material_resolucao_check';
  IF v_def NOT IN ('CHECK ((resolucao = ANY (ARRAY[''ponte''::text, ''exato''::text, ''cor''::text, ''nome_tecnico''::text, ''vidro_escolhido''::text, ''vidro_traduzido''::text, ''vidro_padrao''::text, ''referencia''::text])))',
                   'CHECK ((resolucao = ANY (ARRAY[''ponte''::text, ''exato''::text, ''cor''::text, ''nome_tecnico''::text, ''vidro_escolhido''::text, ''vidro_traduzido''::text, ''vidro_padrao''::text, ''referencia''::text, ''aproximado''::text])))') THEN
    RAISE EXCEPTION 'guarda: a CHECK da resolucao esta com outra definicao (%). Nada foi alterado.', v_def;
  END IF;
END
$guarda$;

-- 2) a CHECK da resolucao
ALTER TABLE public.orcamentista_orcamento_item_material DROP CONSTRAINT orcamentista_orcamento_item_material_resolucao_check;
ALTER TABLE public.orcamentista_orcamento_item_material ADD CONSTRAINT orcamentista_orcamento_item_material_resolucao_check
  CHECK (resolucao IN ('ponte', 'exato', 'cor', 'nome_tecnico', 'vidro_escolhido', 'vidro_traduzido', 'vidro_padrao', 'referencia', 'aproximado'));

-- 1) a tabela dos valores aproximados
CREATE TABLE IF NOT EXISTS public.orcamentista_orcamento_valor_aproximado (
  id                 uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id          uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  orcamento_item_id  uuid        NOT NULL,
  calculo_id         uuid        NOT NULL,
  ordem              integer     NOT NULL CONSTRAINT orcamentista_orcamento_valor_aproximado_ordem_positiva CHECK (ordem >= 1),
  caminho            text        NOT NULL CONSTRAINT orcamentista_orcamento_valor_aproximado_caminho_valido CHECK (caminho IN ('perfil', 'insumo', 'vidro')),
  codigo_do_motor    text        NOT NULL CONSTRAINT orcamentista_orcamento_valor_aproximado_codigo_forma CHECK (codigo_do_motor ~ '^\S(.*\S)?$' AND char_length(codigo_do_motor) <= 60),
  descricao_do_motor text        NULL     CONSTRAINT orcamentista_orcamento_valor_aproximado_descricao_forma CHECK (descricao_do_motor IS NULL OR (descricao_do_motor ~ '^\S(.*\S)?$' AND char_length(descricao_do_motor) <= 300)),
  cor                text        NULL     CONSTRAINT orcamentista_orcamento_valor_aproximado_cor_forma CHECK (cor IS NULL OR (cor ~ '^\S(.*\S)?$' AND char_length(cor) <= 80)),
  tipologia          text        NOT NULL CONSTRAINT orcamentista_orcamento_valor_aproximado_tipologia_forma CHECK (tipologia ~ '^\S(.*\S)?$' AND char_length(tipologia) <= 60),
  esquadria          integer     NOT NULL CONSTRAINT orcamentista_orcamento_valor_aproximado_esquadria_positiva CHECK (esquadria >= 1),
  regra              text        NOT NULL CONSTRAINT orcamentista_orcamento_valor_aproximado_regra_valida CHECK (regra IN ('mesmo_codigo', 'mesmo_tipo')),
  codigo_usado       text        NOT NULL CONSTRAINT orcamentista_orcamento_valor_aproximado_usado_forma CHECK (codigo_usado ~ '^\S(.*\S)?$' AND char_length(codigo_usado) <= 60),
  descricao_usada    text        NULL     CONSTRAINT orcamentista_orcamento_valor_aproximado_descricao_usada_forma CHECK (descricao_usada IS NULL OR (descricao_usada ~ '^\S(.*\S)?$' AND char_length(descricao_usada) <= 300)),
  valor_usado        numeric     NOT NULL CONSTRAINT orcamentista_orcamento_valor_aproximado_valor_positivo CHECK (valor_usado > 0),
  frase              text        NOT NULL CONSTRAINT orcamentista_orcamento_valor_aproximado_frase_forma CHECK (frase ~ '^\S(.*\S)?$' AND char_length(frase) <= 1000),
  criado_em          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT orcamentista_orcamento_valor_aproximado_item_fkey FOREIGN KEY (orcamento_item_id, tenant_id)
    REFERENCES public.orcamentista_orcamento_item(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT orcamentista_orcamento_valor_aproximado_ordem_key UNIQUE (orcamento_item_id, calculo_id, ordem)
);
CREATE INDEX IF NOT EXISTS orcamentista_orcamento_valor_aproximado_calculo_idx ON public.orcamentista_orcamento_valor_aproximado (orcamento_item_id, calculo_id);
ALTER TABLE public.orcamentista_orcamento_valor_aproximado ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.orcamentista_orcamento_valor_aproximado FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON public.orcamentista_orcamento_valor_aproximado TO service_role;
COMMENT ON TABLE public.orcamentista_orcamento_valor_aproximado IS
  'O componente sem preco em nenhuma tabela vigente que entrou no calculo com o preco do mais proximo (20261203000500, pedido 0116). So INSERT, por calculo. NAO e gravado na tabela do fornecedor.';

-- 3) BRA-208 provisorio na ALUMICONTE FERRAGENS (so INSERT se nao existe)
INSERT INTO public.orcamentista_tabela_item
  (tabela_id, codigo, descricao, unidade, segmento, secao, vendido_por, cor, custo, cred_icms_pct, cred_pis_cofins_pct, cred_ipi_pct, credito_pct, credito_valor, custo_liquido, referencia_perfil)
SELECT '8de15b1a-8593-571c-b204-355633a77f2d', v.codigo, U&'BRA\00C7O MAXIM-AR 400 L-25 (PAR)', 'UN', 'Ferragem',
       'PO 03/12/2026 (provisorio: braco 400 mm BRA700 da Alumiconte, ultima entrada no estoque do WVetro)', 'unidade', v.cor, v.custo, 12, 9.25, 0, 20.14,
       round(v.custo * 20.14 / 100, 6), round(v.custo - v.custo * 20.14 / 100, 6), 'BRA-208'
  FROM (VALUES ('BRA700C', 'PRETO', 27.21::numeric), ('BRA700EBC', 'BRANCO', 28.38::numeric)) AS v(codigo, cor, custo)
 WHERE NOT EXISTS (SELECT 1 FROM public.orcamentista_tabela_item i WHERE i.tabela_id = '8de15b1a-8593-571c-b204-355633a77f2d' AND (i.codigo = v.codigo OR (i.referencia_perfil = 'BRA-208' AND i.cor = v.cor)));

DO $verifica$
DECLARE
  v_n integer;
  quem text;
BEGIN
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item
   WHERE tabela_id = '8de15b1a-8593-571c-b204-355633a77f2d' AND referencia_perfil = 'BRA-208' AND unidade = 'UN' AND vendido_por = 'unidade' AND cred_icms_pct = 12 AND cred_pis_cofins_pct = 9.25 AND credito_pct = 20.14
     AND ((codigo = 'BRA700C' AND cor = 'PRETO' AND custo = 27.21) OR (codigo = 'BRA700EBC' AND cor = 'BRANCO' AND custo = 28.38))
     AND abs(credito_valor - custo * credito_pct / 100) < 0.00005 AND abs(custo_liquido - (custo - credito_valor)) < 0.00005;
  IF v_n <> 2 THEN RAISE EXCEPTION 'verifica: as 2 linhas BRA-208 da ALUMICONTE, achei %', v_n; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.orcamentista_orcamento_item_material'::regclass AND conname = 'orcamentista_orcamento_item_material_resolucao_check' AND pg_get_constraintdef(oid) LIKE '%aproximado%') THEN
    RAISE EXCEPTION 'verifica: a CHECK da resolucao sem o aproximado';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.orcamentista_orcamento_valor_aproximado'::regclass) THEN RAISE EXCEPTION 'verifica: RLS desligada'; END IF;
  SELECT string_agg(grantee || ':' || privilege_type, ',' ORDER BY grantee, privilege_type) INTO quem FROM information_schema.role_table_grants
   WHERE table_schema = 'public' AND table_name = 'orcamentista_orcamento_valor_aproximado' AND grantee IN ('PUBLIC', 'anon', 'authenticated', 'service_role');
  IF quem IS DISTINCT FROM 'service_role:INSERT,service_role:SELECT' THEN RAISE EXCEPTION 'verifica: grants da tabela nova: %', quem; END IF;
END
$verifica$;

NOTIFY pgrst, 'reload schema';

COMMIT;
