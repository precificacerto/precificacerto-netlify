-- 20261208000100_estrutura_fiscal_para_emissao_e_sped
--
-- PEDIDO DO DONO DO PRODUTO, 08/12/2026: deixar o sistema pronto para ligar um provedor fiscal (a Tecnospeed: emissão de NF-e,
-- captura de XML de entrada e geração da EFD ICMS/IPI e da EFD-Contribuições). O contador da conta em Lucro Real pediu o SPED
-- Fiscal gerado pelo sistema, com o estoque dentro (Bloco H e Bloco K). Desenho e mapa campo → registro: docs/fiscal/estrutura-fiscal.md.
--
-- SÓ ACRESCENTA. Nenhuma coluna existente muda de tipo, nenhuma linha é gravada, nada sai. Toda coluna nova é NULÁVEL e sem
-- default: NULO = "não informado" (ausente-vs-falso.md); o código que gera nota ou SPED recusa com o nome do campo que falta.
--
-- O QUE CRIA
--   1. fiscal_estabelecimentos — o emitente: um por CNPJ da empresa (a De Paula tem dois). IE, endereço com código IBGE, CRT,
--      perfil da EFD, ambiente e a identificação no provedor. O CERTIFICADO NÃO É GUARDADO AQUI: o .pfx e a senha vão direto ao
--      provedor pela rota do servidor; aqui só a validade e o estado.
--   2. Participantes: código IBGE do município em customers e suppliers; IE e endereço estruturado em suppliers; indicador de IE
--      do destinatário em customers.
--   3. Item e produto fiscal: origem, CEST, GTIN, unidade fiscal e tipo do item na EFD (0200); CSTs no produto (o item já tem).
--   4. fiscal_unidade_conversao — o registro 0220 (ex.: a barra de 6 m vira 6 M).
--   5. Nota de entrada com itens: colunas fiscais em purchase_invoices e a tabela purchase_invoice_items (C170).
--   6. Nota de saída: fiscal_notas_saida, fiscal_notas_saida_itens e fiscal_nota_eventos (cancelamento, carta de correção).
--      Gravação só pelo servidor (service_role): o estado da nota vem do provedor, nunca do navegador.
--   7. Estoque por documento: stock_movements ganha a origem (nota, produção, ajuste), a data do fato, a unidade e o custo.
--   8. Inventário (Bloco H): fiscal_inventarios e fiscal_inventario_itens.
--   9. Produção (Bloco K): productions e production_items ganham estabelecimento, datas, situação e vínculo com pedido/venda.
--
-- RLS: toda tabela nova tem tenant_id e política por get_auth_tenant_id(), como purchase_invoices. Cadastro do estabelecimento e
-- inventário: escrita só de admin ou gerente (is_admin_or_manager()). Nota de saída e evento: o tenant LÊ; só o service_role grava.

BEGIN;

-- ── guarda: o estado medido em 08/12/2026 ────────────────────────────────────────────────────────────────────────────────────────────
DO $guarda$
BEGIN
    IF to_regclass('public.tenants') IS NULL OR to_regclass('public.items') IS NULL OR to_regclass('public.products') IS NULL
       OR to_regclass('public.customers') IS NULL OR to_regclass('public.suppliers') IS NULL OR to_regclass('public.purchase_invoices') IS NULL
       OR to_regclass('public.stock') IS NULL OR to_regclass('public.stock_movements') IS NULL OR to_regclass('public.productions') IS NULL
       OR to_regclass('public.production_items') IS NULL OR to_regclass('public.sales') IS NULL OR to_regclass('public.orcamentista_empresa_cnpj') IS NULL THEN
        RAISE EXCEPTION 'dependencia ausente: confira se este e o banco do Precifica Certo (banco=%, usuario=%)', current_database(), current_user;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'get_auth_tenant_id') OR NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'is_admin_or_manager') THEN
        RAISE EXCEPTION 'as funcoes get_auth_tenant_id() e is_admin_or_manager() que as politicas usam nao existem';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'items' AND column_name = 'cst_icms') THEN
        RAISE EXCEPTION 'items.cst_icms nao existe: o banco nao e o medido em 08/12/2026 (esta migracao pressupoe os CSTs do item)';
    END IF;
END
$guarda$;

-- ── 1. o estabelecimento emitente ──────────────────────────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.fiscal_estabelecimentos (
    id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id               uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    empresa_cnpj_id         uuid,
    cnpj                    text NOT NULL,
    razao_social            text NOT NULL,
    nome_fantasia           text,
    inscricao_estadual      text,
    inscricao_municipal     text,
    cnae                    text,
    crt                     smallint,
    regime_tributario       text,
    regime_tributario_especial smallint,
    contribuinte_ibs_cbs    boolean,
    tipo_empresa            text,
    cep                     text,
    logradouro              text,
    numero                  text,
    complemento             text,
    bairro                  text,
    municipio               text,
    codigo_municipio_ibge   text,
    uf                      char(2),
    telefone                text,
    email                   text,
    efd_perfil              char(1),
    efd_ind_ativ            smallint,
    efd_obrigado_bloco_k    text,
    contador_nome           text,
    contador_cpf            text,
    contador_crc            text,
    contador_email          text,
    contador_telefone       text,
    contador_endereco       text,
    contador_codigo_municipio_ibge text,
    nfe_ambiente            text,
    nfe_serie               integer,
    nfe_proximo_numero      integer,
    provedor                text,
    provedor_empresa_id     text,
    certificado_validade    date,
    certificado_situacao    text,
    ativo                   boolean NOT NULL DEFAULT true,
    criado_em               timestamptz NOT NULL DEFAULT now(),
    atualizado_em           timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT fiscal_estab_cnpj_forma CHECK (cnpj ~ '^[0-9]{14}$'),
    CONSTRAINT fiscal_estab_ibge_forma CHECK (codigo_municipio_ibge IS NULL OR codigo_municipio_ibge ~ '^[0-9]{7}$'),
    CONSTRAINT fiscal_estab_cep_forma CHECK (cep IS NULL OR cep ~ '^[0-9]{8}$'),
    CONSTRAINT fiscal_estab_crt_valido CHECK (crt IS NULL OR crt IN (1, 2, 3, 4)),
    CONSTRAINT fiscal_estab_regime_valido CHECK (regime_tributario IS NULL OR regime_tributario IN ('SIMPLES_NACIONAL', 'LUCRO_PRESUMIDO', 'LUCRO_REAL', 'MEI')),
    CONSTRAINT fiscal_estab_tipo_empresa_valido CHECK (tipo_empresa IS NULL OR tipo_empresa IN ('INDUSTRIA', 'ATACADO', 'VAREJO', 'SERVICO')),
    CONSTRAINT fiscal_estab_reg_especial_faixa CHECK (regime_tributario_especial IS NULL OR regime_tributario_especial BETWEEN 0 AND 11),
    CONSTRAINT fiscal_estab_contador_ibge_forma CHECK (contador_codigo_municipio_ibge IS NULL OR contador_codigo_municipio_ibge ~ '^[0-9]{7}$'),
    CONSTRAINT fiscal_estab_efd_perfil_valido CHECK (efd_perfil IS NULL OR efd_perfil IN ('A', 'B', 'C')),
    CONSTRAINT fiscal_estab_efd_ind_ativ_valido CHECK (efd_ind_ativ IS NULL OR efd_ind_ativ IN (0, 1)),
    CONSTRAINT fiscal_estab_bloco_k_valido CHECK (efd_obrigado_bloco_k IS NULL OR efd_obrigado_bloco_k IN ('NAO', 'SIMPLIFICADO', 'COMPLETO')),
    CONSTRAINT fiscal_estab_ambiente_valido CHECK (nfe_ambiente IS NULL OR nfe_ambiente IN ('HOMOLOGACAO', 'PRODUCAO')),
    CONSTRAINT fiscal_estab_serie_faixa CHECK (nfe_serie IS NULL OR nfe_serie BETWEEN 0 AND 999),
    CONSTRAINT fiscal_estab_numero_faixa CHECK (nfe_proximo_numero IS NULL OR nfe_proximo_numero BETWEEN 1 AND 999999999),
    CONSTRAINT fiscal_estab_cert_situacao_valida CHECK (certificado_situacao IS NULL OR certificado_situacao IN ('AUSENTE', 'VALIDO', 'VENCIDO', 'INVALIDO')),
    CONSTRAINT fiscal_estab_id_tenant_key UNIQUE (id, tenant_id),
    CONSTRAINT fiscal_estab_tenant_cnpj_key UNIQUE (tenant_id, cnpj)
);
COMMENT ON TABLE public.fiscal_estabelecimentos IS 'O emitente fiscal: um por CNPJ da empresa. Fonte do registro 0000/0005/0100 da EFD e do emitente da NF-e. O certificado A1 NAO mora aqui (vai ao provedor); so a validade e a situacao.';
COMMENT ON COLUMN public.fiscal_estabelecimentos.empresa_cnpj_id IS 'O CNPJ correspondente em orcamentista_empresa_cnpj, quando existe (regime e DAS do orcamentista). NULO = sem vinculo.';
COMMENT ON COLUMN public.fiscal_estabelecimentos.crt IS 'Codigo de Regime Tributario da NF-e: 1 Simples, 2 Simples com excesso, 3 Regime normal, 4 MEI. NULO = nao informado: a nota nao sai.';
COMMENT ON COLUMN public.fiscal_estabelecimentos.efd_perfil IS 'Perfil de apresentacao da EFD ICMS/IPI (A, B ou C), definido pela SEFAZ. NULO = nao informado: o SPED nao se gera.';
COMMENT ON COLUMN public.fiscal_estabelecimentos.efd_ind_ativ IS 'IND_ATIV do 0000: 0 industrial ou equiparado, 1 outros.';
COMMENT ON COLUMN public.fiscal_estabelecimentos.efd_obrigado_bloco_k IS 'Obrigacao do Bloco K informada pelo contador: NAO, SIMPLIFICADO (K200/K280) ou COMPLETO.';
COMMENT ON COLUMN public.fiscal_estabelecimentos.tipo_empresa IS 'tipoEmpresa do provedor do SPED: INDUSTRIA, ATACADO, VAREJO ou SERVICO.';
COMMENT ON COLUMN public.fiscal_estabelecimentos.contribuinte_ibs_cbs IS 'Contribuinte do IBS/CBS (reforma). NULO = nao informado.';
COMMENT ON COLUMN public.fiscal_estabelecimentos.provedor_empresa_id IS 'Identificacao da empresa no provedor fiscal (ex.: o cadastro na Tecnospeed).';

DO $fk$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fiscal_estab_empresa_cnpj_fk') THEN
        ALTER TABLE public.fiscal_estabelecimentos ADD CONSTRAINT fiscal_estab_empresa_cnpj_fk
            FOREIGN KEY (empresa_cnpj_id, tenant_id) REFERENCES public.orcamentista_empresa_cnpj (id, tenant_id) ON DELETE SET NULL (empresa_cnpj_id);
    END IF;
END
$fk$;

-- ── 2. participantes ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS codigo_municipio_ibge text;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS ind_ie_dest smallint;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS codigo_pais text;
COMMENT ON COLUMN public.customers.codigo_municipio_ibge IS 'Codigo IBGE do municipio (7 digitos): NF-e (cMun) e registro 0150 da EFD.';
COMMENT ON COLUMN public.customers.ind_ie_dest IS 'Indicador da IE do destinatario na NF-e: 1 contribuinte, 2 isento, 9 nao contribuinte. NULO = nao informado.';
COMMENT ON COLUMN public.customers.codigo_pais IS 'Codigo do pais (tabela BACEN). NULO = nao informado; Brasil e 1058.';

ALTER TABLE public.suppliers ADD COLUMN IF NOT EXISTS inscricao_estadual text;
ALTER TABLE public.suppliers ADD COLUMN IF NOT EXISTS cep text;
ALTER TABLE public.suppliers ADD COLUMN IF NOT EXISTS logradouro text;
ALTER TABLE public.suppliers ADD COLUMN IF NOT EXISTS numero text;
ALTER TABLE public.suppliers ADD COLUMN IF NOT EXISTS complemento text;
ALTER TABLE public.suppliers ADD COLUMN IF NOT EXISTS bairro text;
ALTER TABLE public.suppliers ADD COLUMN IF NOT EXISTS codigo_municipio_ibge text;
ALTER TABLE public.suppliers ADD COLUMN IF NOT EXISTS codigo_pais text;
COMMENT ON COLUMN public.suppliers.codigo_municipio_ibge IS 'Codigo IBGE do municipio (7 digitos): registro 0150 da EFD.';

DO $ck$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customers_ibge_forma') THEN
        ALTER TABLE public.customers ADD CONSTRAINT customers_ibge_forma CHECK (codigo_municipio_ibge IS NULL OR codigo_municipio_ibge ~ '^[0-9]{7}$');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customers_ind_ie_dest_valido') THEN
        ALTER TABLE public.customers ADD CONSTRAINT customers_ind_ie_dest_valido CHECK (ind_ie_dest IS NULL OR ind_ie_dest IN (1, 2, 9));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'suppliers_ibge_forma') THEN
        ALTER TABLE public.suppliers ADD CONSTRAINT suppliers_ibge_forma CHECK (codigo_municipio_ibge IS NULL OR codigo_municipio_ibge ~ '^[0-9]{7}$');
    END IF;
END
$ck$;

-- ── 3. item e produto fiscal ───────────────────────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.items ADD COLUMN IF NOT EXISTS origem_mercadoria smallint;
ALTER TABLE public.items ADD COLUMN IF NOT EXISTS cest text;
ALTER TABLE public.items ADD COLUMN IF NOT EXISTS gtin text;
ALTER TABLE public.items ADD COLUMN IF NOT EXISTS unidade_fiscal text;
ALTER TABLE public.items ADD COLUMN IF NOT EXISTS efd_tipo_item text;
COMMENT ON COLUMN public.items.origem_mercadoria IS 'Origem da mercadoria (0 a 8, tabela da NF-e). NULO = nao informada: a nota nao sai.';
COMMENT ON COLUMN public.items.unidade_fiscal IS 'Unidade do item na EFD (0190/0200) e na NF-e (uTrib). NULO = nao informada.';
COMMENT ON COLUMN public.items.efd_tipo_item IS 'TIPO_ITEM do registro 0200: 00 revenda, 01 materia-prima, 02 embalagem, 03 em processo, 04 acabado, 05 subproduto, 06 intermediario, 07 uso e consumo, 08 ativo, 09 servicos, 10 outros insumos, 99 outras.';

ALTER TABLE public.products ADD COLUMN IF NOT EXISTS origem_mercadoria smallint;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS cest text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS gtin text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS unidade_fiscal text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS efd_tipo_item text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS cst_icms text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS cst_ipi text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS cst_pis_cofins text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS ipi_enquadramento text;
COMMENT ON COLUMN public.products.cst_icms IS 'CST (regime normal, 2 digitos) ou CSOSN (Simples, 3 digitos) do ICMS na saida. NULO = nao informado: a nota nao sai.';
COMMENT ON COLUMN public.products.ipi_enquadramento IS 'Codigo de enquadramento legal do IPI (cEnq, 3 digitos). NULO = nao informado.';

DO $ck$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['items', 'products'] LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = t || '_origem_mercadoria_valida') THEN
            EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (origem_mercadoria IS NULL OR origem_mercadoria BETWEEN 0 AND 8)', t, t || '_origem_mercadoria_valida');
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = t || '_cest_forma') THEN
            EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (cest IS NULL OR cest ~ ''^[0-9]{7}$'')', t, t || '_cest_forma');
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = t || '_gtin_forma') THEN
            EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (gtin IS NULL OR gtin = ''SEM GTIN'' OR gtin ~ ''^([0-9]{8}|[0-9]{12,14})$'')', t, t || '_gtin_forma');
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = t || '_efd_tipo_item_valido') THEN
            EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (efd_tipo_item IS NULL OR efd_tipo_item IN (''00'',''01'',''02'',''03'',''04'',''05'',''06'',''07'',''08'',''09'',''10'',''99''))', t, t || '_efd_tipo_item_valido');
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = t || '_unidade_fiscal_forma') THEN
            EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (unidade_fiscal IS NULL OR unidade_fiscal ~ ''^\S{1,6}$'')', t, t || '_unidade_fiscal_forma');
        END IF;
    END LOOP;
END
$ck$;

-- ── 4. conversão de unidade (0220) ─────────────────────────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.fiscal_unidade_conversao (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id      uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    item_id        uuid REFERENCES public.items (id) ON DELETE CASCADE,
    product_id     uuid REFERENCES public.products (id) ON DELETE CASCADE,
    unidade        text NOT NULL,
    fator          numeric NOT NULL,
    gtin           text,
    criado_em      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT fiscal_conv_um_dono CHECK ((item_id IS NULL) <> (product_id IS NULL)),
    CONSTRAINT fiscal_conv_fator_positivo CHECK (fator > 0),
    CONSTRAINT fiscal_conv_unidade_forma CHECK (unidade ~ '^\S{1,6}$')
);
COMMENT ON TABLE public.fiscal_unidade_conversao IS 'Registro 0220: 1 <unidade> = <fator> unidades fiscais do item (ex.: 1 BR = 6 M). A nota de entrada em barra converte para metro por aqui.';
CREATE UNIQUE INDEX IF NOT EXISTS fiscal_conv_item_unidade_key ON public.fiscal_unidade_conversao (item_id, unidade) WHERE item_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS fiscal_conv_product_unidade_key ON public.fiscal_unidade_conversao (product_id, unidade) WHERE product_id IS NOT NULL;

-- ── 5. nota de entrada com itens ───────────────────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.purchase_invoices ADD COLUMN IF NOT EXISTS estabelecimento_id uuid;
ALTER TABLE public.purchase_invoices ADD COLUMN IF NOT EXISTS supplier_id uuid REFERENCES public.suppliers (id) ON DELETE SET NULL;
ALTER TABLE public.purchase_invoices ADD COLUMN IF NOT EXISTS modelo text;
ALTER TABLE public.purchase_invoices ADD COLUMN IF NOT EXISTS situacao_documento text;
ALTER TABLE public.purchase_invoices ADD COLUMN IF NOT EXISTS xml_path text;
ALTER TABLE public.purchase_invoices ADD COLUMN IF NOT EXISTS importada_de text;
ALTER TABLE public.purchase_invoices ADD COLUMN IF NOT EXISTS estoque_lancado_em timestamptz;
COMMENT ON COLUMN public.purchase_invoices.modelo IS 'Modelo do documento (55 NF-e, 65 NFC-e, 57 CT-e...). NULO = nao informado (nota legada).';
COMMENT ON COLUMN public.purchase_invoices.situacao_documento IS 'COD_SIT do C100: 00 regular, 02 cancelado, 06 complementar, 08 regime especial... NULO = nao informado.';
COMMENT ON COLUMN public.purchase_invoices.xml_path IS 'Caminho do XML no Storage, sob a pasta do tenant. Nunca URL livre.';
COMMENT ON COLUMN public.purchase_invoices.importada_de IS 'XML (arquivo enviado), PROVEDOR (capturado pelo provedor fiscal) ou MANUAL. NULO = legado.';
COMMENT ON COLUMN public.purchase_invoices.estoque_lancado_em IS 'Quando os itens desta nota entraram no estoque. NULO = ainda nao entraram.';

DO $ck$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'purchase_invoices_estab_fk') THEN
        ALTER TABLE public.purchase_invoices ADD CONSTRAINT purchase_invoices_estab_fk
            FOREIGN KEY (estabelecimento_id, tenant_id) REFERENCES public.fiscal_estabelecimentos (id, tenant_id) ON DELETE RESTRICT;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'purchase_invoices_access_key_forma') THEN
        ALTER TABLE public.purchase_invoices ADD CONSTRAINT purchase_invoices_access_key_forma CHECK (access_key IS NULL OR access_key ~ '^[0-9]{44}$') NOT VALID;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'purchase_invoices_importada_de_valida') THEN
        ALTER TABLE public.purchase_invoices ADD CONSTRAINT purchase_invoices_importada_de_valida CHECK (importada_de IS NULL OR importada_de IN ('XML', 'PROVEDOR', 'MANUAL'));
    END IF;
END
$ck$;
CREATE UNIQUE INDEX IF NOT EXISTS purchase_invoices_tenant_chave_key ON public.purchase_invoices (tenant_id, access_key) WHERE access_key IS NOT NULL AND reversed_at IS NULL AND deactivated_at IS NULL;

CREATE TABLE IF NOT EXISTS public.purchase_invoice_items (
    id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id             uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    purchase_invoice_id   uuid NOT NULL REFERENCES public.purchase_invoices (id) ON DELETE CASCADE,
    numero_item           integer NOT NULL,
    item_id               uuid REFERENCES public.items (id) ON DELETE SET NULL,
    product_id            uuid REFERENCES public.products (id) ON DELETE SET NULL,
    codigo_fornecedor     text,
    descricao             text NOT NULL,
    ncm                   text,
    cest                  text,
    cfop                  text,
    destinacao            text,
    unidade               text,
    quantidade            numeric NOT NULL,
    valor_unitario        numeric NOT NULL,
    valor_total           numeric NOT NULL,
    valor_desconto        numeric,
    valor_frete           numeric,
    valor_seguro          numeric,
    valor_outras          numeric,
    fator_conversao       numeric,
    quantidade_estoque    numeric,
    origem_mercadoria     smallint,
    cst_icms              text,
    icms_base             numeric,
    icms_aliquota         numeric,
    icms_valor            numeric,
    icms_st_base          numeric,
    icms_st_valor         numeric,
    cst_ipi               text,
    ipi_base              numeric,
    ipi_aliquota          numeric,
    ipi_valor             numeric,
    cst_pis               text,
    pis_base              numeric,
    pis_aliquota          numeric,
    pis_valor             numeric,
    cst_cofins            text,
    cofins_base           numeric,
    cofins_aliquota       numeric,
    cofins_valor          numeric,
    cst_ibs_cbs           text,
    cclass_trib           text,
    ibs_valor             numeric,
    cbs_valor             numeric,
    criado_em             timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT pii_numero_positivo CHECK (numero_item > 0),
    CONSTRAINT pii_quantidade_positiva CHECK (quantidade > 0),
    CONSTRAINT pii_fator_positivo CHECK (fator_conversao IS NULL OR fator_conversao > 0),
    CONSTRAINT pii_cfop_forma CHECK (cfop IS NULL OR cfop ~ '^[123][0-9]{3}$'),
    CONSTRAINT pii_destinacao_valida CHECK (destinacao IS NULL OR destinacao IN ('R', 'I', 'C', 'A', 'O')),
    CONSTRAINT pii_ncm_forma CHECK (ncm IS NULL OR ncm ~ '^[0-9]{8}$'),
    CONSTRAINT pii_nota_numero_key UNIQUE (purchase_invoice_id, numero_item)
);
COMMENT ON TABLE public.purchase_invoice_items IS 'Itens da nota de entrada (registro C170 e entrada no estoque). item_id/product_id e o vinculo com o cadastro; NULO = item ainda nao vinculado: nao entra no estoque.';
COMMENT ON COLUMN public.purchase_invoice_items.destinacao IS 'Destinacao da entrada para a regra DePara do SPED: R revenda, I industrializacao, C uso e consumo, A ativo imobilizado, O outras. NULO = nao classificada.';
COMMENT ON COLUMN public.purchase_invoice_items.quantidade_estoque IS 'Quantidade na unidade fiscal do item (quantidade x fator_conversao). NULO = conversao nao resolvida: nao entra no estoque.';
CREATE INDEX IF NOT EXISTS pii_tenant_nota_idx ON public.purchase_invoice_items (tenant_id, purchase_invoice_id);
CREATE INDEX IF NOT EXISTS pii_item_idx ON public.purchase_invoice_items (item_id) WHERE item_id IS NOT NULL;

-- ── 6. nota de saída ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.fiscal_notas_saida (
    id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id            uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    estabelecimento_id   uuid NOT NULL,
    sale_id              uuid REFERENCES public.sales (id) ON DELETE SET NULL,
    customer_id          uuid REFERENCES public.customers (id) ON DELETE SET NULL,
    destinatario         jsonb,
    modelo               text NOT NULL,
    serie                integer,
    numero               integer,
    chave_acesso         text,
    natureza_operacao    text,
    finalidade           smallint,
    tipo_operacao        smallint NOT NULL DEFAULT 1,
    consumidor_final     boolean,
    indicador_presenca   smallint,
    identificacao_destino smallint,
    modalidade_frete     smallint,
    pagamentos           jsonb,
    situacao             text NOT NULL DEFAULT 'RASCUNHO',
    ambiente             text,
    data_emissao         timestamptz,
    data_saida           timestamptz,
    protocolo            text,
    motivo_rejeicao      text,
    valor_produtos       numeric,
    valor_desconto       numeric,
    valor_frete          numeric,
    valor_seguro         numeric,
    valor_outras         numeric,
    valor_icms           numeric,
    valor_icms_st        numeric,
    valor_ipi            numeric,
    valor_pis            numeric,
    valor_cofins         numeric,
    valor_ibs            numeric,
    valor_cbs            numeric,
    valor_total          numeric,
    informacoes_complementares text,
    provedor             text,
    provedor_id          text,
    xml_path             text,
    pdf_path             text,
    estoque_lancado_em   timestamptz,
    criado_por           uuid REFERENCES public.users (id) ON DELETE SET NULL,
    criado_em            timestamptz NOT NULL DEFAULT now(),
    atualizado_em        timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT fns_modelo_valido CHECK (modelo IN ('55', '65')),
    CONSTRAINT fns_finalidade_valida CHECK (finalidade IS NULL OR finalidade IN (1, 2, 3, 4)),
    CONSTRAINT fns_tipo_operacao_valido CHECK (tipo_operacao IN (0, 1)),
    CONSTRAINT fns_destino_valido CHECK (identificacao_destino IS NULL OR identificacao_destino IN (1, 2, 3)),
    CONSTRAINT fns_frete_valido CHECK (modalidade_frete IS NULL OR modalidade_frete IN (0, 1, 2, 3, 4, 9)),
    CONSTRAINT fns_presenca_valida CHECK (indicador_presenca IS NULL OR indicador_presenca IN (0, 1, 2, 3, 4, 5, 9)),
    CONSTRAINT fns_pagamentos_lista CHECK (pagamentos IS NULL OR jsonb_typeof(pagamentos) = 'array'),
    CONSTRAINT fns_situacao_valida CHECK (situacao IN ('RASCUNHO', 'PROCESSANDO', 'AUTORIZADA', 'REJEITADA', 'DENEGADA', 'CANCELADA', 'INUTILIZADA')),
    CONSTRAINT fns_ambiente_valido CHECK (ambiente IS NULL OR ambiente IN ('HOMOLOGACAO', 'PRODUCAO')),
    CONSTRAINT fns_chave_forma CHECK (chave_acesso IS NULL OR chave_acesso ~ '^[0-9]{44}$'),
    CONSTRAINT fns_autorizada_tem_chave CHECK (situacao NOT IN ('AUTORIZADA', 'CANCELADA') OR (chave_acesso IS NOT NULL AND numero IS NOT NULL AND protocolo IS NOT NULL)),
    CONSTRAINT fns_estab_fk FOREIGN KEY (estabelecimento_id, tenant_id) REFERENCES public.fiscal_estabelecimentos (id, tenant_id) ON DELETE RESTRICT,
    CONSTRAINT fns_id_tenant_key UNIQUE (id, tenant_id)
);
COMMENT ON TABLE public.fiscal_notas_saida IS 'NF-e/NFC-e emitida pelo provedor fiscal. Gravada so pelo servidor: a situacao vem do provedor. destinatario guarda o cliente como foi na emissao (fato historico).';
COMMENT ON COLUMN public.fiscal_notas_saida.tipo_operacao IS 'tpNF da NF-e: 0 entrada (devolucao emitida pela empresa), 1 saida.';
CREATE UNIQUE INDEX IF NOT EXISTS fns_numero_key ON public.fiscal_notas_saida (estabelecimento_id, modelo, serie, numero, ambiente) WHERE numero IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS fns_chave_key ON public.fiscal_notas_saida (chave_acesso) WHERE chave_acesso IS NOT NULL;
CREATE INDEX IF NOT EXISTS fns_tenant_emissao_idx ON public.fiscal_notas_saida (tenant_id, data_emissao);
CREATE INDEX IF NOT EXISTS fns_sale_idx ON public.fiscal_notas_saida (sale_id) WHERE sale_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.fiscal_notas_saida_itens (
    id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id            uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    nota_id              uuid NOT NULL REFERENCES public.fiscal_notas_saida (id) ON DELETE CASCADE,
    numero_item          integer NOT NULL,
    product_id           uuid REFERENCES public.products (id) ON DELETE SET NULL,
    item_id              uuid REFERENCES public.items (id) ON DELETE SET NULL,
    codigo               text NOT NULL,
    descricao            text NOT NULL,
    ncm                  text NOT NULL,
    cest                 text,
    gtin                 text,
    cfop                 text NOT NULL,
    codigo_beneficio_fiscal text,
    unidade              text NOT NULL,
    quantidade           numeric NOT NULL,
    valor_unitario       numeric NOT NULL,
    valor_total          numeric NOT NULL,
    valor_desconto       numeric,
    valor_frete          numeric,
    valor_seguro         numeric,
    valor_outras         numeric,
    origem_mercadoria    smallint NOT NULL,
    cst_icms             text NOT NULL,
    icms_base            numeric,
    icms_aliquota        numeric,
    icms_valor           numeric,
    icms_st_base         numeric,
    icms_st_aliquota     numeric,
    icms_st_valor        numeric,
    fcp_valor            numeric,
    cst_ipi              text,
    ipi_enquadramento    text,
    ipi_base             numeric,
    ipi_aliquota         numeric,
    ipi_valor            numeric,
    cst_pis              text NOT NULL,
    pis_base             numeric,
    pis_aliquota         numeric,
    pis_valor            numeric,
    cst_cofins           text NOT NULL,
    cofins_base          numeric,
    cofins_aliquota      numeric,
    cofins_valor         numeric,
    cst_ibs_cbs          text,
    cclass_trib          text,
    ibs_base             numeric,
    ibs_aliquota         numeric,
    ibs_valor            numeric,
    cbs_aliquota         numeric,
    cbs_valor            numeric,
    criado_em            timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT fnsi_numero_positivo CHECK (numero_item > 0),
    CONSTRAINT fnsi_quantidade_positiva CHECK (quantidade > 0),
    CONSTRAINT fnsi_cfop_forma CHECK (cfop ~ '^[567][0-9]{3}$' OR cfop ~ '^[123][0-9]{3}$'),
    CONSTRAINT fnsi_ncm_forma CHECK (ncm ~ '^[0-9]{8}$'),
    CONSTRAINT fnsi_origem_valida CHECK (origem_mercadoria BETWEEN 0 AND 8),
    CONSTRAINT fnsi_nota_numero_key UNIQUE (nota_id, numero_item)
);
COMMENT ON TABLE public.fiscal_notas_saida_itens IS 'Itens da nota de saida como foram emitidos (fato historico: nao reler o cadastro). Fonte do C170/C190 e da baixa de estoque.';
CREATE INDEX IF NOT EXISTS fnsi_tenant_nota_idx ON public.fiscal_notas_saida_itens (tenant_id, nota_id);

CREATE TABLE IF NOT EXISTS public.fiscal_nota_eventos (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id        uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    nota_id          uuid NOT NULL REFERENCES public.fiscal_notas_saida (id) ON DELETE CASCADE,
    tipo             text NOT NULL,
    sequencia        integer NOT NULL DEFAULT 1,
    justificativa    text,
    situacao         text NOT NULL DEFAULT 'PROCESSANDO',
    protocolo        text,
    motivo_rejeicao  text,
    xml_path         text,
    criado_por       uuid REFERENCES public.users (id) ON DELETE SET NULL,
    criado_em        timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT fne_tipo_valido CHECK (tipo IN ('CANCELAMENTO', 'CARTA_CORRECAO')),
    CONSTRAINT fne_situacao_valida CHECK (situacao IN ('PROCESSANDO', 'REGISTRADO', 'REJEITADO')),
    CONSTRAINT fne_justificativa_tamanho CHECK (justificativa IS NULL OR char_length(justificativa) BETWEEN 15 AND 1000),
    CONSTRAINT fne_nota_tipo_seq_key UNIQUE (nota_id, tipo, sequencia)
);
COMMENT ON TABLE public.fiscal_nota_eventos IS 'Eventos da NF-e (cancelamento e carta de correcao), com o protocolo da SEFAZ. Justificativa de 15 a 1000 caracteres, como a SEFAZ exige.';

-- ── 7. estoque por documento ───────────────────────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.stock_movements ADD COLUMN IF NOT EXISTS origem_tipo text;
ALTER TABLE public.stock_movements ADD COLUMN IF NOT EXISTS data_movimento date;
ALTER TABLE public.stock_movements ADD COLUMN IF NOT EXISTS unidade text;
ALTER TABLE public.stock_movements ADD COLUMN IF NOT EXISTS custo_unitario numeric;
ALTER TABLE public.stock_movements ADD COLUMN IF NOT EXISTS purchase_invoice_item_id uuid REFERENCES public.purchase_invoice_items (id) ON DELETE RESTRICT;
ALTER TABLE public.stock_movements ADD COLUMN IF NOT EXISTS nota_saida_item_id uuid REFERENCES public.fiscal_notas_saida_itens (id) ON DELETE RESTRICT;
ALTER TABLE public.stock_movements ADD COLUMN IF NOT EXISTS production_id uuid REFERENCES public.productions (id) ON DELETE RESTRICT;
ALTER TABLE public.stock_movements ADD COLUMN IF NOT EXISTS production_item_id uuid REFERENCES public.production_items (id) ON DELETE RESTRICT;
COMMENT ON COLUMN public.stock_movements.origem_tipo IS 'De onde veio o movimento: NOTA_ENTRADA, NOTA_SAIDA, PRODUCAO_ENTRADA (acabado), PRODUCAO_CONSUMO (insumo), AJUSTE, INVENTARIO, VENDA_SEM_NOTA, AGENDA. NULO = movimento antigo, sem origem registrada.';
COMMENT ON COLUMN public.stock_movements.data_movimento IS 'Data do fato (entrada da nota, emissao, producao). NULO = movimento antigo: vale created_at.';
COMMENT ON COLUMN public.stock_movements.custo_unitario IS 'Custo unitario do movimento na unidade do estoque (base do Bloco H). NULO = nao informado.';

DO $ck$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'stock_movements_origem_valida') THEN
        ALTER TABLE public.stock_movements ADD CONSTRAINT stock_movements_origem_valida CHECK (origem_tipo IS NULL OR origem_tipo IN
            ('NOTA_ENTRADA', 'NOTA_SAIDA', 'PRODUCAO_ENTRADA', 'PRODUCAO_CONSUMO', 'AJUSTE', 'INVENTARIO', 'VENDA_SEM_NOTA', 'AGENDA'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'stock_movements_origem_coerente') THEN
        ALTER TABLE public.stock_movements ADD CONSTRAINT stock_movements_origem_coerente CHECK (
            (origem_tipo IS DISTINCT FROM 'NOTA_ENTRADA' OR purchase_invoice_item_id IS NOT NULL)
            AND (origem_tipo IS DISTINCT FROM 'NOTA_SAIDA' OR nota_saida_item_id IS NOT NULL)
            AND (origem_tipo NOT IN ('PRODUCAO_ENTRADA', 'PRODUCAO_CONSUMO') OR origem_tipo IS NULL OR production_id IS NOT NULL)
            AND (num_nonnulls(purchase_invoice_item_id, nota_saida_item_id, production_id) <= 1));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'stock_movements_custo_nao_negativo') THEN
        ALTER TABLE public.stock_movements ADD CONSTRAINT stock_movements_custo_nao_negativo CHECK (custo_unitario IS NULL OR custo_unitario >= 0);
    END IF;
END
$ck$;
CREATE UNIQUE INDEX IF NOT EXISTS stock_movements_pii_key ON public.stock_movements (purchase_invoice_item_id) WHERE purchase_invoice_item_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS stock_movements_nsi_key ON public.stock_movements (nota_saida_item_id) WHERE nota_saida_item_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS stock_movements_data_idx ON public.stock_movements (stock_id, data_movimento);

-- ── 8. inventário (Bloco H) ────────────────────────────────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.fiscal_inventarios (
    id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id            uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    estabelecimento_id   uuid NOT NULL,
    data_inventario      date NOT NULL,
    motivo               text NOT NULL,
    situacao             text NOT NULL DEFAULT 'ABERTO',
    valor_total          numeric,
    observacao           text,
    fechado_por          uuid REFERENCES public.users (id) ON DELETE SET NULL,
    fechado_em           timestamptz,
    criado_em            timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT finv_motivo_valido CHECK (motivo IN ('01', '02', '03', '04', '05', '06')),
    CONSTRAINT finv_situacao_valida CHECK (situacao IN ('ABERTO', 'FECHADO')),
    CONSTRAINT finv_fechado_coerente CHECK (situacao = 'ABERTO' OR (fechado_em IS NOT NULL AND valor_total IS NOT NULL)),
    CONSTRAINT finv_estab_fk FOREIGN KEY (estabelecimento_id, tenant_id) REFERENCES public.fiscal_estabelecimentos (id, tenant_id) ON DELETE RESTRICT,
    CONSTRAINT finv_id_tenant_key UNIQUE (id, tenant_id),
    CONSTRAINT finv_estab_data_motivo_key UNIQUE (estabelecimento_id, data_inventario, motivo)
);
COMMENT ON TABLE public.fiscal_inventarios IS 'Inventario do Bloco H (H005). motivo: 01 final do periodo, 02 mudanca de tributacao, 03 baixa cadastral, 04 alteracao de regime, 05 determinacao do fisco, 06 controle das mercadorias sujeitas a ST. FECHADO e fato historico: nao se recalcula.';

CREATE TABLE IF NOT EXISTS public.fiscal_inventario_itens (
    id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id            uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
    inventario_id        uuid NOT NULL REFERENCES public.fiscal_inventarios (id) ON DELETE CASCADE,
    item_id              uuid REFERENCES public.items (id) ON DELETE RESTRICT,
    product_id           uuid REFERENCES public.products (id) ON DELETE RESTRICT,
    unidade              text NOT NULL,
    quantidade           numeric NOT NULL,
    valor_unitario       numeric NOT NULL,
    valor_total          numeric NOT NULL,
    ind_prop             smallint NOT NULL DEFAULT 0,
    participante_doc     text,
    valor_ir             numeric,
    CONSTRAINT finvi_um_dono CHECK ((item_id IS NULL) <> (product_id IS NULL)),
    CONSTRAINT finvi_quantidade_nao_negativa CHECK (quantidade >= 0),
    CONSTRAINT finvi_valor_nao_negativo CHECK (valor_unitario >= 0 AND valor_total >= 0),
    CONSTRAINT finvi_ind_prop_valido CHECK (ind_prop IN (0, 1, 2)),
    CONSTRAINT finvi_participante_quando_terceiro CHECK (ind_prop = 0 OR participante_doc IS NOT NULL)
);
COMMENT ON TABLE public.fiscal_inventario_itens IS 'H010. ind_prop: 0 do informante em seu poder, 1 do informante em poder de terceiros, 2 de terceiros em poder do informante (participante_doc e o CNPJ/CPF do terceiro).';
CREATE INDEX IF NOT EXISTS finvi_tenant_inv_idx ON public.fiscal_inventario_itens (tenant_id, inventario_id);

-- ── 9. produção (Bloco K) ──────────────────────────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.productions ADD COLUMN IF NOT EXISTS estabelecimento_id uuid;
ALTER TABLE public.productions ADD COLUMN IF NOT EXISTS codigo_ordem text;
ALTER TABLE public.productions ADD COLUMN IF NOT EXISTS situacao text;
ALTER TABLE public.productions ADD COLUMN IF NOT EXISTS data_inicio date;
ALTER TABLE public.productions ADD COLUMN IF NOT EXISTS data_fim date;
ALTER TABLE public.productions ADD COLUMN IF NOT EXISTS sale_id uuid REFERENCES public.sales (id) ON DELETE SET NULL;
ALTER TABLE public.production_items ADD COLUMN IF NOT EXISTS consumido_em date;
ALTER TABLE public.production_items ADD COLUMN IF NOT EXISTS unidade_fiscal text;
COMMENT ON COLUMN public.productions.situacao IS 'ABERTA ou CONCLUIDA (K230: ordem com data de fim). NULO = registro antigo, sem situacao.';
COMMENT ON COLUMN public.productions.codigo_ordem IS 'COD_DOC_OP do K230: o codigo da ordem de producao.';
COMMENT ON COLUMN public.production_items.consumido_em IS 'Data do consumo do insumo (K235). NULO = nao informada.';

DO $ck$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'productions_situacao_valida') THEN
        ALTER TABLE public.productions ADD CONSTRAINT productions_situacao_valida CHECK (situacao IS NULL OR situacao IN ('ABERTA', 'CONCLUIDA'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'productions_concluida_tem_fim') THEN
        ALTER TABLE public.productions ADD CONSTRAINT productions_concluida_tem_fim CHECK (situacao IS DISTINCT FROM 'CONCLUIDA' OR data_fim IS NOT NULL);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'productions_datas_ordenadas') THEN
        ALTER TABLE public.productions ADD CONSTRAINT productions_datas_ordenadas CHECK (data_inicio IS NULL OR data_fim IS NULL OR data_fim >= data_inicio);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'productions_estab_fk') THEN
        ALTER TABLE public.productions ADD CONSTRAINT productions_estab_fk
            FOREIGN KEY (estabelecimento_id, tenant_id) REFERENCES public.fiscal_estabelecimentos (id, tenant_id) ON DELETE RESTRICT;
    END IF;
END
$ck$;

-- ── RLS e grants das tabelas novas ─────────────────────────────────────────────────────────────────────────────────────────────────
DO $rls$
DECLARE
    t text;
BEGIN
    -- leitura pelo tenant; escrita de admin ou gerente do tenant
    FOREACH t IN ARRAY ARRAY['fiscal_estabelecimentos', 'fiscal_unidade_conversao', 'fiscal_inventarios', 'fiscal_inventario_itens', 'purchase_invoice_items'] LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
        IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = t AND policyname = t || '_select') THEN
            EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT USING (tenant_id = (SELECT get_auth_tenant_id()))', t || '_select', t);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = t AND policyname = t || '_insert') THEN
            EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT WITH CHECK (tenant_id = (SELECT get_auth_tenant_id()) AND (SELECT is_admin_or_manager()) = true)', t || '_insert', t);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = t AND policyname = t || '_update') THEN
            EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE USING (tenant_id = (SELECT get_auth_tenant_id()) AND (SELECT is_admin_or_manager()) = true) WITH CHECK (tenant_id = (SELECT get_auth_tenant_id()))', t || '_update', t);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = t AND policyname = t || '_delete') THEN
            EXECUTE format('CREATE POLICY %I ON public.%I FOR DELETE USING (tenant_id = (SELECT get_auth_tenant_id()) AND (SELECT is_admin_or_manager()) = true)', t || '_delete', t);
        END IF;
        EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon', t);
        EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
        EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    END LOOP;

    -- nota de saída e evento: o tenant só lê; quem grava é o servidor (service_role), com o estado que o provedor devolve
    FOREACH t IN ARRAY ARRAY['fiscal_notas_saida', 'fiscal_notas_saida_itens', 'fiscal_nota_eventos'] LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
        IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = t AND policyname = t || '_select') THEN
            EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT USING (tenant_id = (SELECT get_auth_tenant_id()))', t || '_select', t);
        END IF;
        EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
        EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
        EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    END LOOP;
END
$rls$;

-- ── a verificação ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
DO $verifica$
DECLARE
    v_n int;
    t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['fiscal_estabelecimentos', 'fiscal_unidade_conversao', 'purchase_invoice_items', 'fiscal_notas_saida',
                             'fiscal_notas_saida_itens', 'fiscal_nota_eventos', 'fiscal_inventarios', 'fiscal_inventario_itens'] LOOP
        IF to_regclass('public.' || t) IS NULL THEN RAISE EXCEPTION 'verificacao: a tabela % nao existe', t; END IF;
        IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = ('public.' || t)::regclass) THEN RAISE EXCEPTION 'verificacao: RLS desligada em %', t; END IF;
        IF has_table_privilege('anon', 'public.' || t, 'SELECT') THEN RAISE EXCEPTION 'verificacao: anon le %', t; END IF;
        SELECT count(*) INTO v_n FROM pg_policies WHERE schemaname = 'public' AND tablename = t AND (qual IS NULL OR qual NOT LIKE '%get_auth_tenant_id%') AND cmd <> 'INSERT';
        IF v_n <> 0 THEN RAISE EXCEPTION 'verificacao: % tem % politica(s) sem o filtro por tenant', t, v_n; END IF;
    END LOOP;
    FOREACH t IN ARRAY ARRAY['fiscal_notas_saida', 'fiscal_notas_saida_itens', 'fiscal_nota_eventos'] LOOP
        IF has_table_privilege('authenticated', 'public.' || t, 'INSERT') OR has_table_privilege('authenticated', 'public.' || t, 'UPDATE') THEN
            RAISE EXCEPTION 'verificacao: authenticated grava em % (so o servidor grava nota)', t;
        END IF;
    END LOOP;
    SELECT count(*) INTO v_n FROM information_schema.columns WHERE table_schema = 'public' AND (
           (table_name = 'items' AND column_name IN ('origem_mercadoria', 'cest', 'gtin', 'unidade_fiscal', 'efd_tipo_item'))
        OR (table_name = 'products' AND column_name IN ('origem_mercadoria', 'cest', 'gtin', 'unidade_fiscal', 'efd_tipo_item', 'cst_icms', 'cst_ipi', 'cst_pis_cofins', 'ipi_enquadramento'))
        OR (table_name = 'customers' AND column_name IN ('codigo_municipio_ibge', 'ind_ie_dest', 'codigo_pais'))
        OR (table_name = 'suppliers' AND column_name IN ('inscricao_estadual', 'cep', 'logradouro', 'numero', 'complemento', 'bairro', 'codigo_municipio_ibge', 'codigo_pais'))
        OR (table_name = 'purchase_invoices' AND column_name IN ('estabelecimento_id', 'supplier_id', 'modelo', 'situacao_documento', 'xml_path', 'importada_de', 'estoque_lancado_em'))
        OR (table_name = 'stock_movements' AND column_name IN ('origem_tipo', 'data_movimento', 'unidade', 'custo_unitario', 'purchase_invoice_item_id', 'nota_saida_item_id', 'production_id', 'production_item_id'))
        OR (table_name = 'productions' AND column_name IN ('estabelecimento_id', 'codigo_ordem', 'situacao', 'data_inicio', 'data_fim', 'sale_id'))
        OR (table_name = 'production_items' AND column_name IN ('consumido_em', 'unidade_fiscal')));
    IF v_n <> 48 THEN RAISE EXCEPTION 'verificacao: esperadas 48 colunas novas nas tabelas existentes, achadas %', v_n; END IF;
    SELECT count(*) INTO v_n FROM information_schema.columns WHERE table_schema = 'public' AND is_nullable = 'NO' AND column_default IS NULL AND (
           (table_name IN ('items', 'products', 'customers', 'suppliers', 'purchase_invoices', 'stock_movements', 'productions', 'production_items')
            AND column_name IN ('origem_mercadoria', 'cest', 'gtin', 'unidade_fiscal', 'efd_tipo_item', 'cst_icms', 'cst_ipi', 'cst_pis_cofins', 'ipi_enquadramento',
                                'codigo_municipio_ibge', 'ind_ie_dest', 'codigo_pais', 'inscricao_estadual', 'estabelecimento_id', 'origem_tipo', 'custo_unitario', 'situacao')));
    IF v_n <> 0 THEN RAISE EXCEPTION 'verificacao: % coluna(s) nova(s) em tabela existente ficaram NOT NULL (deviam ser nulaveis)', v_n; END IF;
END
$verifica$;

COMMIT;
NOTIFY pgrst, 'reload schema';
