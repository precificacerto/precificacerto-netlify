-- 20261228000001_estoque_por_lotes.sql
--
-- O ESTOQUE POR LOTES, A ENTRADA PELA NOTA (XML OU MANUAL) E A BAIXA NA FINALIZACAO DA OBRA (dono do produto, 27 e 28/12/2026).
--
--   "A TABELA DO FORNECEDOR serve SO para a precificacao [...] O ESTOQUE tem cadastro proprio com a identidade fiscal [...] CUSTO por LOTES,
--   PEPS/FIFO [...] ENTRADA pelo XML da NF-e, sem certificado digital e sem plataforma de terceiros [...] BAIXA na FINALIZACAO da obra."
--
-- ==> NAO GRAVA DADO DE CONTA. So estrutura: oito tabelas vazias e cinco funcoes. Nenhum UPDATE, nenhum INSERT de dado, nada apagado.
-- ==> PRESSUPOE A 20261224000002 (a pcp_obra, com producao_finalizada_em): a finalizacao da obra e a baixa sao a MESMA transacao.
--
-- O DESENHO (o porque de cada escolha):
--   * O CONSUMO DOS LOTES NAO E GRAVADO. Gravado e so o FATO: a entrada (o lote, com a quantidade e o custo unitario liquido), a saida (a
--     quantidade) e o estorno (apontando a saida). O PEPS e reproduzido na leitura (src/utils/estoque/peps.ts), na ordem das datas: o lancamento
--     RETROATIVO recalcula sozinho, e nada precisa ser apagado nem regravado (tabela-que-a-importacao-apaga.md: nenhuma tabela daqui e apagada).
--   * LOTE, MOVIMENTO E NOTA SAO IMUTAVEIS: o service_role so le e insere (nem UPDATE). O estorno e um movimento oposto, nunca uma edicao.
--   * SALDO NEGATIVO E PERMITIDO: nada aqui confere saldo; a saida sem lote fica "sem custo" na leitura.
--   * O FORNECEDOR do estoque e pelo CNPJ (estoque_fornecedor), separado do fornecedor da tabela de preco (orcamentista_fornecedor): a tabela de
--     preco so serve a precificacao (decisao 1). O ITEM (estoque_item) tem a identidade fiscal (NCM, CEST, EAN), a unidade de estoque e a LIGACAO
--     opcional ao codigo da tabela de preco que o calculo fotografa (codigo_ligado = orcamentista_orcamento_item_material.codigo_na_tabela), que
--     e a ponte da baixa. A ligacao (CNPJ + cProd + uCom -> item, com o fator) e estoque_item_fornecedor: ligada uma vez, a proxima nota entra
--     sozinha.
--   * IDEMPOTENCIA: a nota por chave (XML) e por fornecedor + serie + numero (XML e manual); a baixa por venda + geracao, com uma so ATIVA por
--     venda (indice parcial). Reabrir estorna (movimentos opostos) e marca a baixa como estornada; a proxima finalizacao e a geracao seguinte.
--   * TODA FK QUE CRUZA TABELAS DO ESTOQUE E COMPOSTA COM O tenant_id: o item de uma empresa nunca recebe lote, movimento ou ligacao de outra,
--     e isso e do catalogo do banco, nao de uma conferencia em codigo.
--   * A venda apagada (delete_sale_cascade) NAO apaga o historico do estoque: estoque_baixa.sale_id e ON DELETE SET NULL.
--
-- AS TABELAS (todas com tenant_id, RLS ligada, so SELECT do tenant ou do super admin; nada a anon/authenticated; escrita so pelo service_role,
-- pelas funcoes, chamadas pelas rotas depois de conferir sessao, tenant e o modulo stock/orders):
--   estoque_fornecedor        CNPJ (14 digitos), razao social, UF.                                   service_role: SELECT, INSERT
--   estoque_item              descricao, NCM, CEST, EAN, unidade de estoque, codigo_ligado.          service_role: SELECT, INSERT, UPDATE
--   estoque_item_fornecedor   (fornecedor, cProd, uCom) -> item, com o fator de conversao.           service_role: SELECT, INSERT
--   estoque_nota              a nota (XML ou manual): chave, numero, serie, datas, regime e
--                             segmento CONGELADOS (o credito e fato historico, fato-vs-referencia).  service_role: SELECT, INSERT
--   estoque_lote              a entrada: quantidade, custo unitario liquido, bruto, credito por
--                             tributo, nao recuperavel, liquido; CHECK de que as contas fecham.       service_role: SELECT, INSERT
--   estoque_movimento         ENTRADA, BAIXA, ESTORNO, AJUSTE_ENTRADA, AJUSTE_SAIDA.                 service_role: SELECT, INSERT
--   estoque_baixa             a baixa de uma obra (venda + geracao), com os calculo_id congelados.   service_role: SELECT, INSERT, UPDATE
--   estoque_pendencia         o material sem item ligado (ou sem unidade que converta), para ligar.  service_role: SELECT, INSERT, UPDATE
--
-- AS FUNCOES (plpgsql, SECURITY INVOKER, search_path fixo, EXECUTE so do service_role; uma trava de aviso por empresa serializa as escritas):
--   estoque_registrar_nota(tenant, por, nota jsonb)        a nota, o fornecedor, os itens novos, as ligacoes, os lotes e as entradas.
--   estoque_finalizar_obra(tenant, por, venda, em, data, calculos, itens, pendencias)   a pcp_obra finalizada + a baixa (idempotente).
--   estoque_reabrir_obra(tenant, por, venda, em, data)     a pcp_obra reaberta + o estorno da baixa ativa (nos mesmos lotes, na leitura).
--   estoque_ajustar(tenant, por, item, data, tipo, quantidade, custo, motivo)           o ajuste de inventario, com motivo.
--   estoque_resolver_pendencia(tenant, por, pendencia, item, quantidade)                liga o codigo ao item e baixa a pendencia.
--
-- FORA DESTA MIGRACAO (desenho pronto, citado no PR): o fechamento do mes (travar o periodo), o Bloco K do SPED (K200/K230/K235 + 0190/0200/
-- 0220), a busca de notas na SEFAZ com certificado e a consulta de cancelamento.
--
-- GUARDA (aborta, nada e alterado): falta tabela ou funcao de que esta depende (tenants, users, sales, pcp_obra com producao_finalizada_em,
-- get_auth_tenant_id(), is_super_admin()); alguma tabela estoque_* ja existe com outra forma. Nomeia o banco e o usuario.
-- VERIFICACAO (aborta): a forma das oito tabelas, RLS ligada, a unica politica (SELECT do tenant), nada a anon/authenticated/PUBLIC, os
-- privilegios exatos do service_role, as FKs compostas, as cinco funcoes com EXECUTE so do service_role.

BEGIN;

DO $guarda$
DECLARE v_falta text; v_t text; v_forma text;
  v_esperado jsonb := '{
    "estoque_fornecedor": "cnpj text, created_at timestamp with time zone, criado_por uuid, id uuid, razao_social text, tenant_id uuid, uf text",
    "estoque_item": "cest text, codigo_ligado text, created_at timestamp with time zone, criado_por uuid, descricao text, ean text, id uuid, ncm text, tenant_id uuid, unidade_estoque text, updated_at timestamp with time zone",
    "estoque_item_fornecedor": "codigo_fornecedor text, created_at timestamp with time zone, criado_por uuid, fator_conversao numeric, fornecedor_id uuid, id uuid, item_id uuid, tenant_id uuid, unidade_comercial text",
    "estoque_nota": "assinatura text, chave text, created_at timestamp with time zone, criado_por uuid, data_entrada date, emitida_em date, fornecedor_id uuid, id uuid, numero text, origem text, regime text, segmento text, serie text, tenant_id uuid, valor_total numeric, xml_sha256 text",
    "estoque_lote": "created_at timestamp with time zone, credito_cofins numeric, credito_icms numeric, credito_ipi numeric, credito_pis numeric, custo_unitario numeric, data date, fator_conversao numeric, id uuid, item_id uuid, nao_recuperavel numeric, nota_id uuid, nota_item integer, origem text, quantidade numeric, quantidade_comercial numeric, tenant_id uuid, unidade_comercial text, valor_bruto numeric, valor_liquido numeric",
    "estoque_movimento": "baixa_id uuid, created_at timestamp with time zone, criado_por uuid, data date, estorno_de uuid, id uuid, item_id uuid, lote_id uuid, motivo text, origem text, quantidade numeric, tenant_id uuid, tipo text",
    "estoque_baixa": "calculos jsonb, created_at timestamp with time zone, criado_por uuid, data date, estornada_em timestamp with time zone, estornada_por uuid, geracao integer, id uuid, sale_id uuid, tenant_id uuid",
    "estoque_pendencia": "baixa_id uuid, codigo text, created_at timestamp with time zone, descricao text, detalhe text, id uuid, motivo text, movimento_id uuid, plano jsonb, quantidade numeric, resolvida_em timestamp with time zone, resolvida_por uuid, tenant_id uuid, unidade text, unidade_compra text"
  }';
BEGIN
  SELECT string_agg(t, ', ') INTO v_falta
    FROM unnest(ARRAY['public.tenants', 'public.users', 'public.sales', 'public.pcp_obra']) t WHERE to_regclass(t) IS NULL;
  IF v_falta IS NULL THEN
    SELECT string_agg(f, ', ') INTO v_falta FROM unnest(ARRAY['public.get_auth_tenant_id()', 'public.is_super_admin()']) f WHERE to_regprocedure(f) IS NULL;
  END IF;
  IF v_falta IS NULL AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'pcp_obra'
                                      AND column_name = 'producao_finalizada_em' AND data_type = 'timestamp with time zone') THEN
    v_falta := 'public.pcp_obra.producao_finalizada_em (a 20261224000002)';
  END IF;
  IF v_falta IS NOT NULL THEN
    RAISE EXCEPTION 'guarda: falta(m) % no banco % (usuario %). Nada foi alterado.', v_falta, current_database(), current_user;
  END IF;
  FOR v_t IN SELECT jsonb_object_keys(v_esperado) LOOP
    IF to_regclass('public.' || v_t) IS NOT NULL THEN
      SELECT string_agg(column_name || ' ' || data_type, ', ' ORDER BY column_name) INTO v_forma
        FROM information_schema.columns WHERE table_schema = 'public' AND table_name = v_t;
      IF v_forma IS DISTINCT FROM v_esperado ->> v_t THEN
        RAISE EXCEPTION 'guarda: a % ja existe com outra forma (%). Nada foi alterado.', v_t, v_forma;
      END IF;
    END IF;
  END LOOP;
END
$guarda$;

-- 1. O fornecedor do estoque (pelo CNPJ)
CREATE TABLE IF NOT EXISTS public.estoque_fornecedor (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  cnpj text NOT NULL CONSTRAINT estoque_fornecedor_cnpj_forma CHECK (cnpj ~ '^[0-9]{14}$'),
  razao_social text NOT NULL CONSTRAINT estoque_fornecedor_razao_forma CHECK (char_length(btrim(razao_social)) BETWEEN 1 AND 200),
  uf text CONSTRAINT estoque_fornecedor_uf_forma CHECK (uf IS NULL OR uf ~ '^[A-Z]{2}$'),
  criado_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT estoque_fornecedor_um_por_cnpj UNIQUE (tenant_id, cnpj),
  CONSTRAINT estoque_fornecedor_id_tenant UNIQUE (id, tenant_id)
);

-- 2. O item do estoque (a identidade fiscal e a ligacao ao codigo da tabela de preco)
CREATE TABLE IF NOT EXISTS public.estoque_item (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  descricao text NOT NULL CONSTRAINT estoque_item_descricao_forma CHECK (char_length(btrim(descricao)) BETWEEN 1 AND 300),
  ncm text CONSTRAINT estoque_item_ncm_forma CHECK (ncm IS NULL OR ncm ~ '^[0-9]{8}$'),
  cest text CONSTRAINT estoque_item_cest_forma CHECK (cest IS NULL OR cest ~ '^[0-9]{7}$'),
  ean text CONSTRAINT estoque_item_ean_forma CHECK (ean IS NULL OR ean ~ '^[0-9]{8,14}$'),
  unidade_estoque text NOT NULL CONSTRAINT estoque_item_unidade_lista CHECK (unidade_estoque IN ('UN', 'PC', 'PAR', 'M', 'M2', 'BR', 'KG', 'CX', 'RL', 'L', 'JG')),
  codigo_ligado text CONSTRAINT estoque_item_codigo_ligado_forma CHECK (codigo_ligado IS NULL OR (codigo_ligado = btrim(codigo_ligado) AND char_length(codigo_ligado) BETWEEN 1 AND 60)),
  criado_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT estoque_item_um_por_codigo UNIQUE (tenant_id, codigo_ligado),
  CONSTRAINT estoque_item_id_tenant UNIQUE (id, tenant_id)
);

-- 3. A ligacao CNPJ + cProd + uCom -> item (com o fator para a unidade de estoque)
CREATE TABLE IF NOT EXISTS public.estoque_item_fornecedor (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  fornecedor_id uuid NOT NULL,
  codigo_fornecedor text NOT NULL CONSTRAINT estoque_item_fornecedor_codigo_forma CHECK (char_length(codigo_fornecedor) BETWEEN 1 AND 60),
  unidade_comercial text NOT NULL CONSTRAINT estoque_item_fornecedor_unidade_forma CHECK (char_length(unidade_comercial) BETWEEN 1 AND 6),
  item_id uuid NOT NULL,
  fator_conversao numeric NOT NULL CONSTRAINT estoque_item_fornecedor_fator_positivo CHECK (fator_conversao > 0),
  criado_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT estoque_item_fornecedor_uma_ligacao UNIQUE (tenant_id, fornecedor_id, codigo_fornecedor, unidade_comercial),
  CONSTRAINT estoque_item_fornecedor_fornecedor FOREIGN KEY (fornecedor_id, tenant_id) REFERENCES public.estoque_fornecedor(id, tenant_id),
  CONSTRAINT estoque_item_fornecedor_item FOREIGN KEY (item_id, tenant_id) REFERENCES public.estoque_item(id, tenant_id)
);

-- 4. A nota (XML ou manual)
CREATE TABLE IF NOT EXISTS public.estoque_nota (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  fornecedor_id uuid NOT NULL,
  origem text NOT NULL CONSTRAINT estoque_nota_origem_lista CHECK (origem IN ('XML', 'MANUAL')),
  chave text CONSTRAINT estoque_nota_chave_forma CHECK (chave IS NULL OR chave ~ '^[0-9]{44}$'),
  numero text NOT NULL CONSTRAINT estoque_nota_numero_forma CHECK (numero ~ '^[0-9]{1,9}$'),
  serie text NOT NULL CONSTRAINT estoque_nota_serie_forma CHECK (serie ~ '^[0-9]{1,3}$'),
  emitida_em date NOT NULL,
  data_entrada date NOT NULL,
  assinatura text NOT NULL CONSTRAINT estoque_nota_assinatura_lista CHECK (assinatura IN ('NAO_VERIFICADA', 'AUSENTE', 'SEM_XML')),
  xml_sha256 text CONSTRAINT estoque_nota_xml_forma CHECK (xml_sha256 IS NULL OR xml_sha256 ~ '^[0-9a-f]{64}$'),
  regime text NOT NULL,
  segmento text NOT NULL,
  valor_total numeric,
  criado_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT estoque_nota_origem_e_xml CHECK ((origem = 'XML') = (chave IS NOT NULL AND xml_sha256 IS NOT NULL AND assinatura <> 'SEM_XML')),
  CONSTRAINT estoque_nota_uma_por_chave UNIQUE (tenant_id, chave),
  CONSTRAINT estoque_nota_uma_por_numero UNIQUE (tenant_id, fornecedor_id, serie, numero),
  CONSTRAINT estoque_nota_id_tenant UNIQUE (id, tenant_id),
  CONSTRAINT estoque_nota_fornecedor FOREIGN KEY (fornecedor_id, tenant_id) REFERENCES public.estoque_fornecedor(id, tenant_id)
);

-- 5. O lote (a entrada, com o custo)
CREATE TABLE IF NOT EXISTS public.estoque_lote (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  item_id uuid NOT NULL,
  nota_id uuid,
  nota_item integer,
  origem text NOT NULL CONSTRAINT estoque_lote_origem_lista CHECK (origem IN ('NOTA_XML', 'NOTA_MANUAL', 'AJUSTE')),
  data date NOT NULL,
  quantidade numeric NOT NULL CONSTRAINT estoque_lote_quantidade_positiva CHECK (quantidade > 0),
  quantidade_comercial numeric,
  unidade_comercial text,
  fator_conversao numeric,
  custo_unitario numeric NOT NULL CONSTRAINT estoque_lote_custo_nao_negativo CHECK (custo_unitario >= 0),
  valor_bruto numeric NOT NULL,
  credito_icms numeric NOT NULL CONSTRAINT estoque_lote_icms CHECK (credito_icms >= 0),
  credito_pis numeric NOT NULL CONSTRAINT estoque_lote_pis CHECK (credito_pis >= 0),
  credito_cofins numeric NOT NULL CONSTRAINT estoque_lote_cofins CHECK (credito_cofins >= 0),
  credito_ipi numeric NOT NULL CONSTRAINT estoque_lote_ipi CHECK (credito_ipi >= 0),
  nao_recuperavel numeric NOT NULL,
  valor_liquido numeric NOT NULL CONSTRAINT estoque_lote_liquido_nao_negativo CHECK (valor_liquido >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT estoque_lote_nota_e_origem CHECK ((origem = 'AJUSTE') = (nota_id IS NULL) AND (nota_id IS NULL) = (nota_item IS NULL)
    AND (origem = 'AJUSTE') = (fator_conversao IS NULL AND quantidade_comercial IS NULL AND unidade_comercial IS NULL)),
  CONSTRAINT estoque_lote_liquido_fecha CHECK (abs(valor_liquido - (valor_bruto - credito_icms - credito_pis - credito_cofins - credito_ipi)) < 0.005),
  CONSTRAINT estoque_lote_unitario_fecha CHECK (abs(custo_unitario * quantidade - valor_liquido) <= 0.01 + quantidade * 0.000001),
  CONSTRAINT estoque_lote_um_por_item_da_nota UNIQUE (nota_id, nota_item),
  CONSTRAINT estoque_lote_id_tenant UNIQUE (id, tenant_id),
  CONSTRAINT estoque_lote_item FOREIGN KEY (item_id, tenant_id) REFERENCES public.estoque_item(id, tenant_id),
  CONSTRAINT estoque_lote_nota FOREIGN KEY (nota_id, tenant_id) REFERENCES public.estoque_nota(id, tenant_id)
);

-- 6. A baixa de uma obra (antes do movimento, que a aponta)
CREATE TABLE IF NOT EXISTS public.estoque_baixa (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  sale_id uuid CONSTRAINT estoque_baixa_venda REFERENCES public.sales(id) ON DELETE SET NULL,
  geracao integer NOT NULL CONSTRAINT estoque_baixa_geracao_positiva CHECK (geracao >= 1),
  data date NOT NULL,
  calculos jsonb NOT NULL CONSTRAINT estoque_baixa_calculos_lista CHECK (jsonb_typeof(calculos) = 'array'),
  criado_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  estornada_em timestamptz,
  estornada_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  CONSTRAINT estoque_baixa_uma_por_geracao UNIQUE (tenant_id, sale_id, geracao),
  CONSTRAINT estoque_baixa_id_tenant UNIQUE (id, tenant_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS estoque_baixa_uma_ativa ON public.estoque_baixa (tenant_id, sale_id) WHERE estornada_em IS NULL;

-- 7. O movimento
CREATE TABLE IF NOT EXISTS public.estoque_movimento (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  item_id uuid NOT NULL,
  data date NOT NULL,
  tipo text NOT NULL CONSTRAINT estoque_movimento_tipo_lista CHECK (tipo IN ('ENTRADA', 'BAIXA', 'ESTORNO', 'AJUSTE_ENTRADA', 'AJUSTE_SAIDA')),
  origem text NOT NULL CONSTRAINT estoque_movimento_origem_lista CHECK (origem IN ('XML', 'MANUAL', 'PRODUCAO', 'INVENTARIO')),
  quantidade numeric NOT NULL CONSTRAINT estoque_movimento_quantidade_positiva CHECK (quantidade > 0),
  lote_id uuid,
  baixa_id uuid,
  estorno_de uuid,
  motivo text CONSTRAINT estoque_movimento_motivo_forma CHECK (motivo IS NULL OR char_length(btrim(motivo)) BETWEEN 3 AND 500),
  criado_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT estoque_movimento_forma_do_tipo CHECK (
    (tipo IN ('ENTRADA', 'AJUSTE_ENTRADA')) = (lote_id IS NOT NULL)
    AND (tipo = 'ESTORNO') = (estorno_de IS NOT NULL)
    AND (tipo IN ('BAIXA', 'ESTORNO')) = (baixa_id IS NOT NULL)
    AND (tipo LIKE 'AJUSTE%') = (motivo IS NOT NULL)
    AND (tipo LIKE 'AJUSTE%') = (origem = 'INVENTARIO')
    AND (tipo IN ('BAIXA', 'ESTORNO')) = (origem = 'PRODUCAO')
    AND (tipo <> 'ENTRADA' OR origem IN ('XML', 'MANUAL'))),
  CONSTRAINT estoque_movimento_um_por_lote UNIQUE (lote_id),
  CONSTRAINT estoque_movimento_um_estorno UNIQUE (estorno_de),
  CONSTRAINT estoque_movimento_id_tenant UNIQUE (id, tenant_id),
  CONSTRAINT estoque_movimento_item FOREIGN KEY (item_id, tenant_id) REFERENCES public.estoque_item(id, tenant_id),
  CONSTRAINT estoque_movimento_lote FOREIGN KEY (lote_id, tenant_id) REFERENCES public.estoque_lote(id, tenant_id),
  CONSTRAINT estoque_movimento_baixa FOREIGN KEY (baixa_id, tenant_id) REFERENCES public.estoque_baixa(id, tenant_id),
  CONSTRAINT estoque_movimento_estornado FOREIGN KEY (estorno_de, tenant_id) REFERENCES public.estoque_movimento(id, tenant_id)
);
CREATE INDEX IF NOT EXISTS estoque_movimento_item_data ON public.estoque_movimento (tenant_id, item_id, data);

-- 8. A pendencia da baixa
CREATE TABLE IF NOT EXISTS public.estoque_pendencia (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  baixa_id uuid NOT NULL,
  codigo text NOT NULL CONSTRAINT estoque_pendencia_codigo_forma CHECK (char_length(codigo) BETWEEN 1 AND 60),
  descricao text,
  unidade text NOT NULL CONSTRAINT estoque_pendencia_unidade_lista CHECK (unidade IN ('m', 'un', 'm²')),
  unidade_compra text,
  quantidade numeric NOT NULL CONSTRAINT estoque_pendencia_quantidade_positiva CHECK (quantidade > 0),
  motivo text NOT NULL CONSTRAINT estoque_pendencia_motivo_lista CHECK (motivo IN ('SEM_ITEM', 'SEM_CODIGO', 'UNIDADE', 'SEM_PLANO')),
  detalhe text NOT NULL,
  plano jsonb CONSTRAINT estoque_pendencia_plano_lista CHECK (plano IS NULL OR jsonb_typeof(plano) = 'array'),
  resolvida_em timestamptz,
  resolvida_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  movimento_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT estoque_pendencia_resolvida_com_movimento CHECK ((resolvida_em IS NULL) = (movimento_id IS NULL)),
  CONSTRAINT estoque_pendencia_uma_por_codigo UNIQUE (baixa_id, codigo, unidade),
  CONSTRAINT estoque_pendencia_baixa FOREIGN KEY (baixa_id, tenant_id) REFERENCES public.estoque_baixa(id, tenant_id),
  CONSTRAINT estoque_pendencia_movimento FOREIGN KEY (movimento_id, tenant_id) REFERENCES public.estoque_movimento(id, tenant_id)
);

COMMENT ON TABLE public.estoque_lote IS
  'Estoque por lotes (dono do produto, 28/12/2026): cada entrada é um lote com o custo unitário LÍQUIDO na unidade de estoque. Imutável. O consumo PEPS é reproduzido na leitura (src/utils/estoque/peps.ts).';
COMMENT ON TABLE public.estoque_movimento IS
  'Os fatos do estoque: ENTRADA (nota XML ou manual), BAIXA (finalização da obra), ESTORNO (reabrir: devolve aos mesmos lotes), AJUSTE_ENTRADA e AJUSTE_SAIDA (inventário, com motivo). Imutável; saldo negativo permitido.';
COMMENT ON COLUMN public.estoque_item.codigo_ligado IS
  'O código da tabela de preço que o cálculo fotografa (orcamentista_orcamento_item_material.codigo_na_tabela), comparado cru: a ponte da baixa da produção. Nulo = sem ligação.';
COMMENT ON COLUMN public.estoque_nota.regime IS 'O regime tributário da empresa no dia da entrada (o crédito é fato histórico).';

-- RLS e privilegios das oito tabelas
DO $acesso$
DECLARE v_t text;
BEGIN
  FOREACH v_t IN ARRAY ARRAY['estoque_fornecedor', 'estoque_item', 'estoque_item_fornecedor', 'estoque_nota', 'estoque_lote', 'estoque_movimento', 'estoque_baixa', 'estoque_pendencia'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_t);
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = v_t AND policyname = v_t || '_select_tenant') THEN
      EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT USING (tenant_id = public.get_auth_tenant_id() OR public.is_super_admin())', v_t || '_select_tenant', v_t);
    END IF;
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', v_t);
    EXECUTE format('REVOKE ALL ON public.%I FROM service_role', v_t);
    IF v_t IN ('estoque_item', 'estoque_baixa', 'estoque_pendencia') THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.%I TO service_role', v_t);
    ELSE
      EXECUTE format('GRANT SELECT, INSERT ON public.%I TO service_role', v_t);
    END IF;
  END LOOP;
END
$acesso$;

-- AS FUNCOES ------------------------------------------------------------------------------------------------------------------------------------

-- A trava por empresa: as escritas do estoque de uma empresa se enfileiram (a nota, a baixa, o estorno e o ajuste nunca se cruzam).
CREATE OR REPLACE FUNCTION public.estoque_registrar_nota(p_tenant uuid, p_por uuid, p_nota jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $fn$
DECLARE
  v_fornecedor uuid; v_nota uuid; v_item uuid; v_lote uuid; v_i jsonb; v_lig jsonb; v_novo jsonb; v_existente record; v_n int := 0;
  v_origem text := p_nota ->> 'origem';
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('estoque:' || p_tenant::text, 0));
  IF v_origem NOT IN ('XML', 'MANUAL') THEN RAISE EXCEPTION 'origem da nota invalida: %', v_origem USING ERRCODE = '22023'; END IF;
  IF jsonb_typeof(p_nota -> 'itens') <> 'array' OR jsonb_array_length(p_nota -> 'itens') = 0 THEN
    RAISE EXCEPTION 'a nota nao tem itens' USING ERRCODE = '22023';
  END IF;
  IF v_origem = 'XML' AND EXISTS (SELECT 1 FROM estoque_nota WHERE tenant_id = p_tenant AND chave = p_nota ->> 'chave') THEN
    RAISE EXCEPTION 'nota ja importada: chave %', p_nota ->> 'chave' USING ERRCODE = '23505';
  END IF;
  INSERT INTO estoque_fornecedor (tenant_id, cnpj, razao_social, uf, criado_por)
    VALUES (p_tenant, p_nota #>> '{fornecedor,cnpj}', btrim(p_nota #>> '{fornecedor,razao_social}'), p_nota #>> '{fornecedor,uf}', p_por)
    ON CONFLICT (tenant_id, cnpj) DO NOTHING;
  SELECT id INTO v_fornecedor FROM estoque_fornecedor WHERE tenant_id = p_tenant AND cnpj = p_nota #>> '{fornecedor,cnpj}';
  IF EXISTS (SELECT 1 FROM estoque_nota WHERE tenant_id = p_tenant AND fornecedor_id = v_fornecedor
              AND serie = p_nota ->> 'serie' AND numero = p_nota ->> 'numero') THEN
    RAISE EXCEPTION 'nota ja lancada: fornecedor %, serie %, numero %', p_nota #>> '{fornecedor,cnpj}', p_nota ->> 'serie', p_nota ->> 'numero' USING ERRCODE = '23505';
  END IF;
  INSERT INTO estoque_nota (tenant_id, fornecedor_id, origem, chave, numero, serie, emitida_em, data_entrada, assinatura, xml_sha256, regime, segmento, valor_total, criado_por)
    VALUES (p_tenant, v_fornecedor, v_origem, p_nota ->> 'chave', p_nota ->> 'numero', p_nota ->> 'serie', (p_nota ->> 'emitida_em')::date,
            (p_nota ->> 'data_entrada')::date, p_nota ->> 'assinatura', p_nota ->> 'xml_sha256', p_nota ->> 'regime', p_nota ->> 'segmento',
            (p_nota ->> 'valor_total')::numeric, p_por)
    RETURNING id INTO v_nota;
  FOR v_i IN SELECT * FROM jsonb_array_elements(p_nota -> 'itens') LOOP
    v_lig := v_i -> 'ligacao';
    v_novo := v_lig -> 'novo';
    -- a ligacao ja gravada (CNPJ + cProd + uCom) vence: o item e o fator dela, e a que veio no corpo tem de concordar
    SELECT item_id, fator_conversao INTO v_existente FROM estoque_item_fornecedor
     WHERE tenant_id = p_tenant AND fornecedor_id = v_fornecedor AND codigo_fornecedor = v_i ->> 'codigo_fornecedor' AND unidade_comercial = v_i ->> 'unidade_comercial';
    IF FOUND THEN
      -- (a segunda linha do mesmo item novo, na mesma nota, chega sem item e sem novo: vale a ligacao que a primeira acabou de gravar)
      IF v_novo IS NOT NULL OR ((v_lig ->> 'item_id') IS NOT NULL AND (v_lig ->> 'item_id') <> v_existente.item_id::text)
         OR (v_i ->> 'fator_conversao')::numeric <> v_existente.fator_conversao THEN
        RAISE EXCEPTION 'item % da nota: a ligacao enviada difere da gravada (item %, fator %)', v_i ->> 'nota_item', v_existente.item_id, v_existente.fator_conversao USING ERRCODE = '22023';
      END IF;
      v_item := v_existente.item_id;
    ELSE
      IF v_novo IS NOT NULL THEN
        INSERT INTO estoque_item (tenant_id, descricao, ncm, cest, ean, unidade_estoque, codigo_ligado, criado_por)
          VALUES (p_tenant, btrim(v_novo ->> 'descricao'), v_novo ->> 'ncm', v_novo ->> 'cest', v_novo ->> 'ean', v_novo ->> 'unidade_estoque', v_novo ->> 'codigo_ligado', p_por)
          RETURNING id INTO v_item;
      ELSE
        v_item := (v_lig ->> 'item_id')::uuid;
        IF v_item IS NULL THEN RAISE EXCEPTION 'item % da nota sem ligacao', v_i ->> 'nota_item' USING ERRCODE = '22023'; END IF;
      END IF;
      INSERT INTO estoque_item_fornecedor (tenant_id, fornecedor_id, codigo_fornecedor, unidade_comercial, item_id, fator_conversao, criado_por)
        VALUES (p_tenant, v_fornecedor, v_i ->> 'codigo_fornecedor', v_i ->> 'unidade_comercial', v_item, (v_i ->> 'fator_conversao')::numeric, p_por);
    END IF;
    INSERT INTO estoque_lote (tenant_id, item_id, nota_id, nota_item, origem, data, quantidade, quantidade_comercial, unidade_comercial, fator_conversao,
                              custo_unitario, valor_bruto, credito_icms, credito_pis, credito_cofins, credito_ipi, nao_recuperavel, valor_liquido)
      VALUES (p_tenant, v_item, v_nota, (v_i ->> 'nota_item')::int, 'NOTA_' || v_origem, (p_nota ->> 'data_entrada')::date,
              (v_i ->> 'quantidade')::numeric, (v_i ->> 'quantidade_comercial')::numeric, v_i ->> 'unidade_comercial', (v_i ->> 'fator_conversao')::numeric,
              (v_i ->> 'custo_unitario')::numeric, (v_i ->> 'valor_bruto')::numeric, (v_i ->> 'credito_icms')::numeric, (v_i ->> 'credito_pis')::numeric,
              (v_i ->> 'credito_cofins')::numeric, (v_i ->> 'credito_ipi')::numeric, (v_i ->> 'nao_recuperavel')::numeric, (v_i ->> 'valor_liquido')::numeric)
      RETURNING id INTO v_lote;
    INSERT INTO estoque_movimento (tenant_id, item_id, data, tipo, origem, quantidade, lote_id, criado_por)
      VALUES (p_tenant, v_item, (p_nota ->> 'data_entrada')::date, 'ENTRADA', v_origem, (v_i ->> 'quantidade')::numeric, v_lote, p_por);
    v_n := v_n + 1;
  END LOOP;
  RETURN jsonb_build_object('nota_id', v_nota, 'fornecedor_id', v_fornecedor, 'lotes', v_n);
END
$fn$;

CREATE OR REPLACE FUNCTION public.estoque_finalizar_obra(p_tenant uuid, p_por uuid, p_venda uuid, p_em timestamptz, p_data date,
  p_calculos jsonb, p_itens jsonb, p_pendencias jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $fn$
DECLARE v_baixa uuid; v_geracao int; v_i jsonb; v_m int := 0; v_p int := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('estoque:' || p_tenant::text, 0));
  IF NOT EXISTS (SELECT 1 FROM sales WHERE id = p_venda AND tenant_id = p_tenant) THEN
    RAISE EXCEPTION 'a venda nao e desta empresa' USING ERRCODE = '42501';
  END IF;
  INSERT INTO pcp_obra (tenant_id, sale_id, producao_finalizada_em, producao_finalizada_por, atualizado_por, updated_at)
    VALUES (p_tenant, p_venda, p_em, p_por, p_por, now())
    ON CONFLICT (tenant_id, sale_id) DO UPDATE SET producao_finalizada_em = EXCLUDED.producao_finalizada_em,
      producao_finalizada_por = EXCLUDED.producao_finalizada_por, atualizado_por = EXCLUDED.atualizado_por, updated_at = EXCLUDED.updated_at;
  SELECT id, geracao INTO v_baixa, v_geracao FROM estoque_baixa WHERE tenant_id = p_tenant AND sale_id = p_venda AND estornada_em IS NULL;
  IF FOUND THEN
    RETURN jsonb_build_object('baixa_id', v_baixa, 'geracao', v_geracao, 'ja_existia', true, 'movimentos', 0, 'pendencias', 0);
  END IF;
  SELECT coalesce(max(geracao), 0) + 1 INTO v_geracao FROM estoque_baixa WHERE tenant_id = p_tenant AND sale_id = p_venda;
  INSERT INTO estoque_baixa (tenant_id, sale_id, geracao, data, calculos, criado_por)
    VALUES (p_tenant, p_venda, v_geracao, p_data, coalesce(p_calculos, '[]'::jsonb), p_por) RETURNING id INTO v_baixa;
  FOR v_i IN SELECT * FROM jsonb_array_elements(coalesce(p_itens, '[]'::jsonb)) LOOP
    INSERT INTO estoque_movimento (tenant_id, item_id, data, tipo, origem, quantidade, baixa_id, criado_por)
      VALUES (p_tenant, (v_i ->> 'item_id')::uuid, p_data, 'BAIXA', 'PRODUCAO', (v_i ->> 'quantidade')::numeric, v_baixa, p_por);
    v_m := v_m + 1;
  END LOOP;
  FOR v_i IN SELECT * FROM jsonb_array_elements(coalesce(p_pendencias, '[]'::jsonb)) LOOP
    INSERT INTO estoque_pendencia (tenant_id, baixa_id, codigo, descricao, unidade, unidade_compra, quantidade, motivo, detalhe, plano)
      VALUES (p_tenant, v_baixa, v_i ->> 'codigo', v_i ->> 'descricao', v_i ->> 'unidade', v_i ->> 'unidade_compra', (v_i ->> 'quantidade')::numeric,
              v_i ->> 'motivo', v_i ->> 'detalhe', CASE WHEN jsonb_typeof(v_i -> 'plano') = 'array' THEN v_i -> 'plano' END);
    v_p := v_p + 1;
  END LOOP;
  RETURN jsonb_build_object('baixa_id', v_baixa, 'geracao', v_geracao, 'ja_existia', false, 'movimentos', v_m, 'pendencias', v_p);
END
$fn$;

CREATE OR REPLACE FUNCTION public.estoque_reabrir_obra(p_tenant uuid, p_por uuid, p_venda uuid, p_em timestamptz, p_data date)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $fn$
DECLARE v_baixa uuid; v_n int := 0; v_m record;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('estoque:' || p_tenant::text, 0));
  IF NOT EXISTS (SELECT 1 FROM sales WHERE id = p_venda AND tenant_id = p_tenant) THEN
    RAISE EXCEPTION 'a venda nao e desta empresa' USING ERRCODE = '42501';
  END IF;
  INSERT INTO pcp_obra (tenant_id, sale_id, producao_finalizada_em, producao_finalizada_por, atualizado_por, updated_at)
    VALUES (p_tenant, p_venda, NULL, NULL, p_por, p_em)
    ON CONFLICT (tenant_id, sale_id) DO UPDATE SET producao_finalizada_em = NULL, producao_finalizada_por = NULL,
      atualizado_por = EXCLUDED.atualizado_por, updated_at = EXCLUDED.updated_at;
  SELECT id INTO v_baixa FROM estoque_baixa WHERE tenant_id = p_tenant AND sale_id = p_venda AND estornada_em IS NULL FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('baixa_id', NULL, 'estornos', 0); END IF;
  FOR v_m IN SELECT m.id, m.item_id, m.quantidade FROM estoque_movimento m
              WHERE m.tenant_id = p_tenant AND m.baixa_id = v_baixa AND m.tipo = 'BAIXA'
                AND NOT EXISTS (SELECT 1 FROM estoque_movimento e WHERE e.estorno_de = m.id) ORDER BY m.created_at, m.id LOOP
    INSERT INTO estoque_movimento (tenant_id, item_id, data, tipo, origem, quantidade, baixa_id, estorno_de, criado_por)
      VALUES (p_tenant, v_m.item_id, p_data, 'ESTORNO', 'PRODUCAO', v_m.quantidade, v_baixa, v_m.id, p_por);
    v_n := v_n + 1;
  END LOOP;
  UPDATE estoque_baixa SET estornada_em = p_em, estornada_por = p_por WHERE id = v_baixa;
  RETURN jsonb_build_object('baixa_id', v_baixa, 'estornos', v_n);
END
$fn$;

CREATE OR REPLACE FUNCTION public.estoque_ajustar(p_tenant uuid, p_por uuid, p_item uuid, p_data date, p_tipo text, p_quantidade numeric,
  p_custo_unitario numeric, p_motivo text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $fn$
DECLARE v_lote uuid; v_mov uuid; v_valor numeric;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('estoque:' || p_tenant::text, 0));
  IF p_tipo NOT IN ('AJUSTE_ENTRADA', 'AJUSTE_SAIDA') THEN RAISE EXCEPTION 'tipo de ajuste invalido: %', p_tipo USING ERRCODE = '22023'; END IF;
  IF p_tipo = 'AJUSTE_ENTRADA' THEN
    IF p_custo_unitario IS NULL THEN RAISE EXCEPTION 'o ajuste de entrada exige o custo unitario' USING ERRCODE = '22023'; END IF;
    v_valor := round(p_quantidade * p_custo_unitario, 2);
    INSERT INTO estoque_lote (tenant_id, item_id, origem, data, quantidade, custo_unitario, valor_bruto, credito_icms, credito_pis, credito_cofins, credito_ipi, nao_recuperavel, valor_liquido)
      VALUES (p_tenant, p_item, 'AJUSTE', p_data, p_quantidade, p_custo_unitario, v_valor, 0, 0, 0, 0, 0, v_valor) RETURNING id INTO v_lote;
  ELSIF p_custo_unitario IS NOT NULL THEN
    RAISE EXCEPTION 'o ajuste de saida nao recebe custo: o custo sai dos lotes (PEPS)' USING ERRCODE = '22023';
  END IF;
  INSERT INTO estoque_movimento (tenant_id, item_id, data, tipo, origem, quantidade, lote_id, motivo, criado_por)
    VALUES (p_tenant, p_item, p_data, p_tipo, 'INVENTARIO', p_quantidade, v_lote, btrim(p_motivo), p_por) RETURNING id INTO v_mov;
  RETURN jsonb_build_object('movimento_id', v_mov, 'lote_id', v_lote);
END
$fn$;

CREATE OR REPLACE FUNCTION public.estoque_resolver_pendencia(p_tenant uuid, p_por uuid, p_pendencia uuid, p_item uuid, p_quantidade numeric)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $fn$
DECLARE v_p record; v_codigo text; v_mov uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('estoque:' || p_tenant::text, 0));
  SELECT p.id, p.codigo, p.resolvida_em, b.id AS baixa_id, b.data, b.estornada_em INTO v_p
    FROM estoque_pendencia p JOIN estoque_baixa b ON b.id = p.baixa_id
   WHERE p.id = p_pendencia AND p.tenant_id = p_tenant FOR UPDATE OF p;
  IF NOT FOUND THEN RAISE EXCEPTION 'pendencia nao encontrada nesta empresa' USING ERRCODE = '42501'; END IF;
  IF v_p.resolvida_em IS NOT NULL THEN RAISE EXCEPTION 'a pendencia ja foi resolvida' USING ERRCODE = '23505'; END IF;
  IF v_p.estornada_em IS NOT NULL THEN RAISE EXCEPTION 'a baixa desta pendencia foi estornada (a obra foi reaberta)' USING ERRCODE = '22023'; END IF;
  SELECT codigo_ligado INTO v_codigo FROM estoque_item WHERE id = p_item AND tenant_id = p_tenant FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'item nao encontrado nesta empresa' USING ERRCODE = '42501'; END IF;
  IF v_codigo IS NOT NULL AND v_codigo <> v_p.codigo THEN
    RAISE EXCEPTION 'o item ja esta ligado ao codigo % (a pendencia e do %)', v_codigo, v_p.codigo USING ERRCODE = '22023';
  END IF;
  IF v_codigo IS NULL THEN UPDATE estoque_item SET codigo_ligado = v_p.codigo, updated_at = now() WHERE id = p_item; END IF;
  INSERT INTO estoque_movimento (tenant_id, item_id, data, tipo, origem, quantidade, baixa_id, criado_por)
    VALUES (p_tenant, p_item, v_p.data, 'BAIXA', 'PRODUCAO', p_quantidade, v_p.baixa_id, p_por) RETURNING id INTO v_mov;
  UPDATE estoque_pendencia SET resolvida_em = now(), resolvida_por = p_por, movimento_id = v_mov WHERE id = p_pendencia;
  RETURN jsonb_build_object('movimento_id', v_mov);
END
$fn$;

DO $execute$
DECLARE v_f text;
BEGIN
  FOREACH v_f IN ARRAY ARRAY[
    'public.estoque_registrar_nota(uuid, uuid, jsonb)',
    'public.estoque_finalizar_obra(uuid, uuid, uuid, timestamptz, date, jsonb, jsonb, jsonb)',
    'public.estoque_reabrir_obra(uuid, uuid, uuid, timestamptz, date)',
    'public.estoque_ajustar(uuid, uuid, uuid, date, text, numeric, numeric, text)',
    'public.estoque_resolver_pendencia(uuid, uuid, uuid, uuid, numeric)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_f);
  END LOOP;
END
$execute$;

DO $verifica$
DECLARE v_t text; v_txt text; v_f text;
  v_esperado jsonb := '{
    "estoque_fornecedor": "cnpj text, created_at timestamp with time zone, criado_por uuid, id uuid, razao_social text, tenant_id uuid, uf text",
    "estoque_item": "cest text, codigo_ligado text, created_at timestamp with time zone, criado_por uuid, descricao text, ean text, id uuid, ncm text, tenant_id uuid, unidade_estoque text, updated_at timestamp with time zone",
    "estoque_item_fornecedor": "codigo_fornecedor text, created_at timestamp with time zone, criado_por uuid, fator_conversao numeric, fornecedor_id uuid, id uuid, item_id uuid, tenant_id uuid, unidade_comercial text",
    "estoque_nota": "assinatura text, chave text, created_at timestamp with time zone, criado_por uuid, data_entrada date, emitida_em date, fornecedor_id uuid, id uuid, numero text, origem text, regime text, segmento text, serie text, tenant_id uuid, valor_total numeric, xml_sha256 text",
    "estoque_lote": "created_at timestamp with time zone, credito_cofins numeric, credito_icms numeric, credito_ipi numeric, credito_pis numeric, custo_unitario numeric, data date, fator_conversao numeric, id uuid, item_id uuid, nao_recuperavel numeric, nota_id uuid, nota_item integer, origem text, quantidade numeric, quantidade_comercial numeric, tenant_id uuid, unidade_comercial text, valor_bruto numeric, valor_liquido numeric",
    "estoque_movimento": "baixa_id uuid, created_at timestamp with time zone, criado_por uuid, data date, estorno_de uuid, id uuid, item_id uuid, lote_id uuid, motivo text, origem text, quantidade numeric, tenant_id uuid, tipo text",
    "estoque_baixa": "calculos jsonb, created_at timestamp with time zone, criado_por uuid, data date, estornada_em timestamp with time zone, estornada_por uuid, geracao integer, id uuid, sale_id uuid, tenant_id uuid",
    "estoque_pendencia": "baixa_id uuid, codigo text, created_at timestamp with time zone, descricao text, detalhe text, id uuid, motivo text, movimento_id uuid, plano jsonb, quantidade numeric, resolvida_em timestamp with time zone, resolvida_por uuid, tenant_id uuid, unidade text, unidade_compra text"
  }';
  v_privilegios jsonb := '{"estoque_item": "INSERT, SELECT, UPDATE", "estoque_baixa": "INSERT, SELECT, UPDATE", "estoque_pendencia": "INSERT, SELECT, UPDATE"}';
BEGIN
  FOR v_t IN SELECT jsonb_object_keys(v_esperado) LOOP
    SELECT string_agg(column_name || ' ' || data_type, ', ' ORDER BY column_name) INTO v_txt
      FROM information_schema.columns WHERE table_schema = 'public' AND table_name = v_t;
    IF v_txt IS DISTINCT FROM v_esperado ->> v_t THEN RAISE EXCEPTION 'verificacao 1: a % tem outra forma: %', v_t, v_txt; END IF;
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = ('public.' || v_t)::regclass) THEN
      RAISE EXCEPTION 'verificacao 2: a RLS da % esta desligada.', v_t;
    END IF;
    SELECT string_agg(policyname || ' ' || cmd || ' ' || coalesce(qual, '-') || ' ' || coalesce(with_check, '-'), '; ') INTO v_txt
      FROM pg_policies WHERE schemaname = 'public' AND tablename = v_t;
    IF v_txt IS DISTINCT FROM v_t || '_select_tenant SELECT ((tenant_id = get_auth_tenant_id()) OR is_super_admin()) -' THEN
      RAISE EXCEPTION 'verificacao 3: as politicas da % sao outras: %', v_t, v_txt;
    END IF;
    SELECT string_agg(DISTINCT grantee, ', ') INTO v_txt FROM information_schema.role_table_grants
     WHERE table_schema = 'public' AND table_name = v_t AND grantee IN ('anon', 'authenticated', 'PUBLIC');
    IF v_txt IS NOT NULL THEN RAISE EXCEPTION 'verificacao 4: a % esta aberta a %.', v_t, v_txt; END IF;
    SELECT string_agg(DISTINCT a.privilege_type, ', ' ORDER BY a.privilege_type) INTO v_txt
      FROM pg_class c, aclexplode(c.relacl) a WHERE c.oid = ('public.' || v_t)::regclass AND a.grantee = 'service_role'::regrole;
    IF v_txt IS DISTINCT FROM coalesce(v_privilegios ->> v_t, 'INSERT, SELECT') THEN
      RAISE EXCEPTION 'verificacao 5: o service_role tem % na % (esperado %).', v_txt, v_t, coalesce(v_privilegios ->> v_t, 'INSERT, SELECT');
    END IF;
  END LOOP;
  -- as FKs compostas que prendem o tenant (o item, o lote, a nota, a baixa e o estornado de uma empresa nunca se misturam com os de outra)
  SELECT count(*) INTO v_txt FROM pg_constraint
   WHERE contype = 'f' AND array_length(conkey, 1) = 2 AND conname IN ('estoque_item_fornecedor_fornecedor', 'estoque_item_fornecedor_item',
     'estoque_nota_fornecedor', 'estoque_lote_item', 'estoque_lote_nota', 'estoque_movimento_item', 'estoque_movimento_lote', 'estoque_movimento_baixa',
     'estoque_movimento_estornado', 'estoque_pendencia_baixa', 'estoque_pendencia_movimento');
  IF v_txt::int <> 11 THEN RAISE EXCEPTION 'verificacao 6: as FKs compostas com o tenant sao % (esperadas 11).', v_txt; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'estoque_baixa_venda' AND confdeltype = 'n' AND confrelid = 'public.sales'::regclass) THEN
    RAISE EXCEPTION 'verificacao 7: a baixa nao aponta a venda com ON DELETE SET NULL (o historico do estoque nao pode sumir com a venda).';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'estoque_baixa_uma_ativa'
                  AND indexdef LIKE '%UNIQUE%(tenant_id, sale_id) WHERE (estornada_em IS NULL)%') THEN
    RAISE EXCEPTION 'verificacao 8: falta o indice unico parcial estoque_baixa_uma_ativa (uma baixa ativa por venda).';
  END IF;
  FOREACH v_f IN ARRAY ARRAY[
    'public.estoque_registrar_nota(uuid, uuid, jsonb)',
    'public.estoque_finalizar_obra(uuid, uuid, uuid, timestamptz, date, jsonb, jsonb, jsonb)',
    'public.estoque_reabrir_obra(uuid, uuid, uuid, timestamptz, date)',
    'public.estoque_ajustar(uuid, uuid, uuid, date, text, numeric, numeric, text)',
    'public.estoque_resolver_pendencia(uuid, uuid, uuid, uuid, numeric)'] LOOP
    IF to_regprocedure(v_f) IS NULL THEN RAISE EXCEPTION 'verificacao 9: falta a funcao %.', v_f; END IF;
    IF has_function_privilege('anon', v_f, 'EXECUTE') OR has_function_privilege('authenticated', v_f, 'EXECUTE')
       OR NOT has_function_privilege('service_role', v_f, 'EXECUTE') THEN
      RAISE EXCEPTION 'verificacao 10: a % nao e so do service_role.', v_f;
    END IF;
    IF (SELECT prosecdef FROM pg_proc WHERE oid = to_regprocedure(v_f)) THEN
      RAISE EXCEPTION 'verificacao 11: a % e SECURITY DEFINER (esperado INVOKER: quem chama e o service_role).', v_f;
    END IF;
  END LOOP;
  RAISE NOTICE 'estoque por lotes: oito tabelas e cinco funcoes conferidas; % lote(s), % movimento(s).',
    (SELECT count(*) FROM public.estoque_lote), (SELECT count(*) FROM public.estoque_movimento);
END
$verifica$;

NOTIFY pgrst, 'reload schema';

COMMIT;
