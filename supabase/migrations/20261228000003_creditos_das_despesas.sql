-- 20261228000003_creditos_das_despesas.sql
--
-- A SECAO "CREDITOS" EM QUALQUER CONTA A PAGAR DO FLUXO DE CAIXA (dono do produto, 28/12/2026):
--
--   "Tudo que tiver um pagamento teria que ter a secao de creditos recuperaveis [...] pagamento de agua, de luz, tudo isso vai conter o IBS,
--   CBS; de qualquer marketing possivelmente vai gerar IBS, CBS." E: "Nao pode impedir de ter um lancamento no fluxo financeiro sem nota,
--   porque existe aquilo." E: "Nao pode ocorrer duplicidade desses lancamentos." E: "O que passou nao tem muito o que fazer."
--
-- O QUE FAZ:
--   * documento_fiscal: o documento fiscal de uma despesa que NAO e nota de material do estoque (NF-e de servico ou de uso e consumo, NFS-e,
--     NF3e de energia, NFCom de telecom, ou outro), com a identificacao (chave; ou tipo + CNPJ do emitente + serie + numero), as datas
--     (emissao e entrada), o total, a destinacao (que decide, pela matriz, quem credita) e o anexo opcional (PDF ou imagem no bucket privado
--     comprovantes, no diretorio do tenant). O MESMO DOCUMENTO NAO ENTRA DUAS VEZES: dois indices unicos (chave; tipo + CNPJ + serie +
--     numero) e a recusa nomeada antes deles; e a NF-e que ja entrou pelo estoque e recusada aqui, nomeando a nota.
--   * OS COMPROVANTES QUE NAO SAO NOTA FISCAL (dono do produto, 28/12/2026: "Nao necessariamente precisa ser uma nota fiscal. Pode ser um valor
--     que estabeleca um custo, tipo uma conta de luz [...] e como um boleto, um cupom, que vai ser pago, mas dentro dele vai ter o beneficio do
--     credito."): os tipos FATURA (conta de consumo: luz, agua, telefone), BOLETO, CUPOM e RECIBO, alem de OUTRO, aceitam o documento SEM numero
--     e SEM CNPJ do emitente; a NF-e, a NFS-e, a NF3e e a NFCom continuam exigindo os dois. O credito digitado gera credito pela mesma regra. A
--     duplicidade: com CNPJ e numero, o indice unico e a recusa nomeada valem; sem eles, nada bloqueia (o aviso de possivel duplicidade, na tela,
--     pelo valor, pela data e pelo fornecedor). No livro, o documento_tipo desses comprovantes e OUTRO (a lista da 20261228000002, que esta nao
--     altera); o tipo exato fica no documento_fiscal.
--   * despesa_documento: a ligacao de cada lancamento (cash_entries) da conta ao seu documento: um documento_fiscal OU uma nota de material
--     ja importada (estoque_nota, so a aceita "sem financeiro": a que gerou as contas a pagar ja tem as parcelas dela). Um lancamento, um
--     documento; um documento, uma conta (a serie de parcelas inteira). O lancamento SEM linha aqui (e sem parcela de nota e sem nota de
--     compra antiga) e "sem documento": nenhum credito, e pode ser vinculado depois. Nada e gravado no lancamento.
--   * credito_lancamento ganha documento_id (o documento_fiscal) e o indice unico (documento, tributo) na entrada. O LIVRO E O MESMO
--     (copia-divergente.md): nenhuma tabela nova de creditos.
--   * credito_registrar_documento(p_tenant, p_por, p_conta, p_doc): numa transacao, liga a conta (a serie inteira) ao documento e grava os
--     creditos no livro pelo MOMENTO de cada tributo (dono do produto, 28/12/2026):
--       ICMS, PIS e COFINS -> ENTRADA, APROPRIADO na data de entrada do documento;
--       CBS e IBS          -> LIQUIDACAO, uma fatia por parcela (proporcional ao valor; a ultima leva a sobra do centavo), A_APROPRIAR ate a
--                             baixa (o gatilho da 20261228000002 apropria na data do pagamento); a parcela ja paga entra APROPRIADA;
--       IS                 -> nao credita (e custo): recusado com o nome;
--       2026               -> CBS e IBS marcados ano de teste, sem efeito (pela emissao do documento).
--     QUEM PODE CREDITAR O QUE (o regime e o segmento, pela matriz resolverFlagsDoItem) e conferido pela rota antes de chamar a funcao; aqui
--     ficam as recusas que nao dependem da matriz (a conta, a duplicidade, o IS, a forma dos valores).
--   * credito_acompanha_a_baixa (o gatilho da 20261228000002) passa a cuidar tambem do credito da ENTRADA de um documento_fiscal: a exclusao
--     ou a inativacao do lancamento que o carrega passa o credito a outra parcela ativa do mesmo documento, ou o ESTORNA se nao ha nenhuma; a
--     reativacao o devolve. O resto do gatilho (a liquidacao) e o mesmo, byte a byte na logica.
--
-- ==> NAO GRAVA DADO DE CONTA. So estrutura: duas tabelas vazias, uma coluna nula no livro, um indice, uma funcao nova e a troca do corpo da
--     funcao do gatilho. Nenhum lancamento existente e tocado (o gatilho so age em contas com linha no livro ou ligacao a documento, e nenhuma
--     tem ainda). purchase_invoices (as 327 notas de compra antigas, todas LEGADO, medidas em 28/12/2026) NAO e alterada, nem as colunas valor_*
--     da cash_entries (o credito que o bloco fiscal antigo gravou, e que a DRE le): "permanece o que foi identificado ja como credito das notas
--     antigas" (dono do produto, 28/12/2026). A conta que tem nota de compra antiga, ou credito no bloco fiscal antigo (algum valor_* diferente de
--     zero), e recusada aqui, nomeada, para que o credito nao exista nos dois lugares.
-- ==> PRESSUPOE A 20261228000002 (o livro de creditos, APLICADA em producao: credito_lancamento, estoque_nota_parcela e
--     estoque_nota_financeiro respondem pela API em 28/12/2026, vazias). A ordem: esta migracao e aplicada ANTES do merge do codigo que a usa
--     (as rotas /api/creditos/*); sem ela, as rotas respondem 409 com o aviso nomeado, nunca 500.
--
-- GUARDA (aborta, nada e alterado): falta a 20261228000002 (o livro, a parcela, o aceite, a funcao do gatilho), a cash_entries sem alguma
-- coluna lida (inclusive as valor_* do bloco fiscal antigo), o bucket comprovantes nao e conferido (o anexo e gravado pela rota com o service_role); uma das tabelas novas ja existe com
-- outra forma; o livro ja tem documento_id com outro tipo. Nomeia o banco e o usuario.
-- VERIFICACAO (aborta): a forma das tabelas novas, RLS ligada, a unica politica (SELECT do tenant), nada a anon/authenticated/PUBLIC,
-- service_role so SELECT e INSERT, as FKs compostas com o tenant, os indices unicos, a funcao so do service_role e SECURITY INVOKER, a funcao
-- do gatilho SECURITY DEFINER e fechada, as tabelas novas vazias, os tipos de comprovante na lista e o numero e o CNPJ obrigatorios so na nota.

BEGIN;

DO $guarda$
DECLARE v_falta text; v_t text; v_forma text;
  v_esperado jsonb := '{
    "documento_fiscal": "anexo_nome text, anexo_path text, chave text, created_at timestamp with time zone, criado_por uuid, data_entrada date, destinacao text, emitente_cnpj text, emitente_nome text, emitida_em date, id uuid, numero text, origem text, serie text, tenant_id uuid, tipo text, valor_total numeric",
    "despesa_documento": "cash_entry_id uuid, created_at timestamp with time zone, criado_por uuid, documento_id uuid, estoque_nota_id uuid, tenant_id uuid"
  }';
BEGIN
  SELECT string_agg(t, ', ') INTO v_falta
    FROM unnest(ARRAY['public.tenants', 'public.users', 'public.cash_entries', 'public.estoque_nota', 'public.estoque_fornecedor', 'public.estoque_nota_financeiro',
                      'public.estoque_nota_parcela', 'public.credito_lancamento']) t
   WHERE to_regclass(t) IS NULL;
  IF v_falta IS NULL THEN
    SELECT string_agg(f, ', ') INTO v_falta
      FROM unnest(ARRAY['public.get_auth_tenant_id()', 'public.is_super_admin()', 'public.credito_acompanha_a_baixa()']) f WHERE to_regprocedure(f) IS NULL;
  END IF;
  IF v_falta IS NULL THEN
    SELECT string_agg(c, ', ') INTO v_falta FROM unnest(ARRAY['tenant_id', 'type', 'amount', 'due_date', 'paid_date', 'installment_group_id', 'installment_number',
      'is_active', 'reversed_at', 'purchase_invoice_id', 'valor_icms', 'valor_pis', 'valor_cofins', 'valor_ipi', 'valor_cbs', 'valor_ibs']) c
     WHERE NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'cash_entries' AND column_name = c);
    IF v_falta IS NOT NULL THEN v_falta := 'public.cash_entries.(' || v_falta || ')'; END IF;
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
  SELECT data_type INTO v_forma FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'credito_lancamento' AND column_name = 'documento_id';
  IF v_forma IS NOT NULL AND v_forma <> 'uuid' THEN
    RAISE EXCEPTION 'guarda: a credito_lancamento.documento_id ja existe como %. Nada foi alterado.', v_forma;
  END IF;
END
$guarda$;

-- 1. O documento fiscal da despesa (o que nao e nota de material do estoque)
CREATE TABLE IF NOT EXISTS public.documento_fiscal (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  -- as notas fiscais (NFE, NFSE, NF3E, NFCOM) e os comprovantes que nao sao nota (FATURA de consumo, BOLETO, CUPOM, RECIBO, OUTRO)
  tipo text NOT NULL CONSTRAINT documento_fiscal_tipo_lista CHECK (tipo IN ('NFE', 'NFSE', 'NF3E', 'NFCOM', 'FATURA', 'BOLETO', 'CUPOM', 'RECIBO', 'OUTRO')),
  chave text CONSTRAINT documento_fiscal_chave_forma CHECK (chave IS NULL OR chave ~ '^[0-9]{44}$'),
  -- nulo = o comprovante nao tem numero (ausente-vs-falso.md); a nota fiscal sempre tem (documento_fiscal_nota_identificada)
  numero text CONSTRAINT documento_fiscal_numero_forma CHECK (numero IS NULL OR (numero = btrim(numero) AND char_length(numero) BETWEEN 1 AND 60)),
  serie text CONSTRAINT documento_fiscal_serie_forma CHECK (serie IS NULL OR (serie = btrim(serie) AND char_length(serie) BETWEEN 1 AND 10)),
  emitente_cnpj text CONSTRAINT documento_fiscal_cnpj_forma CHECK (emitente_cnpj IS NULL OR emitente_cnpj ~ '^([0-9]{11}|[0-9]{14})$'),
  emitente_nome text CONSTRAINT documento_fiscal_nome_forma CHECK (emitente_nome IS NULL OR char_length(btrim(emitente_nome)) BETWEEN 1 AND 200),
  emitida_em date NOT NULL,
  data_entrada date NOT NULL,
  -- nulo = o total nao foi informado (ausente-vs-falso.md); quando informado, positivo e em centavos
  valor_total numeric CONSTRAINT documento_fiscal_total_forma CHECK (valor_total IS NULL OR (valor_total > 0 AND round(valor_total, 2) = valor_total)),
  -- a destinacao decide, pela matriz (resolverFlagsDoItem), o padrao de cada credito: agua, luz e marketing sao USO_CONSUMO
  destinacao text NOT NULL CONSTRAINT documento_fiscal_destinacao_lista CHECK (destinacao IN ('REVENDA', 'INSUMO', 'USO_CONSUMO', 'ATIVO_IMOBILIZADO')),
  origem text NOT NULL CONSTRAINT documento_fiscal_origem_lista CHECK (origem IN ('XML', 'MANUAL')),
  -- o anexo (PDF ou imagem) no bucket privado comprovantes, no diretorio do tenant; nulo = sem anexo
  anexo_path text CONSTRAINT documento_fiscal_anexo_forma CHECK (anexo_path IS NULL OR anexo_path ~ ('^' || tenant_id::text || '/documentos-fiscais/[0-9a-f-]{36}\.(pdf|jpg|png)$')),
  anexo_nome text CONSTRAINT documento_fiscal_anexo_nome_forma CHECK (anexo_nome IS NULL OR char_length(anexo_nome) BETWEEN 1 AND 200),
  criado_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT documento_fiscal_entrada_depois CHECK (data_entrada >= emitida_em),
  CONSTRAINT documento_fiscal_chave_do_xml CHECK (origem = 'MANUAL' OR chave IS NOT NULL),
  CONSTRAINT documento_fiscal_nota_identificada CHECK (tipo NOT IN ('NFE', 'NFSE', 'NF3E', 'NFCOM') OR (numero IS NOT NULL AND emitente_cnpj IS NOT NULL)),
  CONSTRAINT documento_fiscal_anexo_com_nome CHECK ((anexo_path IS NULL) = (anexo_nome IS NULL)),
  CONSTRAINT documento_fiscal_id_tenant UNIQUE (id, tenant_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS documento_fiscal_uma_por_chave ON public.documento_fiscal (tenant_id, chave) WHERE chave IS NOT NULL;
-- o comprovante sem numero ou sem CNPJ nao entra no indice: a duplicidade dele e aviso na tela, nunca bloqueio (dono do produto, 28/12/2026)
CREATE UNIQUE INDEX IF NOT EXISTS documento_fiscal_uma_por_numero ON public.documento_fiscal (tenant_id, tipo, emitente_cnpj, coalesce(serie, ''), numero)
  WHERE numero IS NOT NULL AND emitente_cnpj IS NOT NULL;

-- 2. A ligacao de cada lancamento ao documento (um documento_fiscal OU uma nota de material aceita sem financeiro)
CREATE TABLE IF NOT EXISTS public.despesa_documento (
  cash_entry_id uuid PRIMARY KEY CONSTRAINT despesa_documento_lancamento REFERENCES public.cash_entries(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  documento_id uuid,
  estoque_nota_id uuid,
  criado_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT despesa_documento_um_dos_dois CHECK ((documento_id IS NULL) <> (estoque_nota_id IS NULL)),
  CONSTRAINT despesa_documento_documento FOREIGN KEY (documento_id, tenant_id) REFERENCES public.documento_fiscal(id, tenant_id),
  CONSTRAINT despesa_documento_nota FOREIGN KEY (estoque_nota_id, tenant_id) REFERENCES public.estoque_nota(id, tenant_id)
);
CREATE INDEX IF NOT EXISTS despesa_documento_por_documento ON public.despesa_documento (documento_id) WHERE documento_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS despesa_documento_por_nota ON public.despesa_documento (estoque_nota_id) WHERE estoque_nota_id IS NOT NULL;

-- 3. O livro ganha o documento_fiscal (a NF-e de material continua em estoque_nota_id)
ALTER TABLE public.credito_lancamento ADD COLUMN IF NOT EXISTS documento_id uuid;
DO $livro$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'credito_lancamento_documento_fiscal' AND conrelid = 'public.credito_lancamento'::regclass) THEN
    ALTER TABLE public.credito_lancamento ADD CONSTRAINT credito_lancamento_documento_fiscal FOREIGN KEY (documento_id, tenant_id) REFERENCES public.documento_fiscal(id, tenant_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'credito_lancamento_um_documento' AND conrelid = 'public.credito_lancamento'::regclass) THEN
    ALTER TABLE public.credito_lancamento ADD CONSTRAINT credito_lancamento_um_documento CHECK (documento_id IS NULL OR estoque_nota_id IS NULL);
  END IF;
END
$livro$;
CREATE UNIQUE INDEX IF NOT EXISTS credito_lancamento_um_por_documento ON public.credito_lancamento (documento_id, tributo) WHERE momento = 'ENTRADA' AND documento_id IS NOT NULL;

COMMENT ON TABLE public.documento_fiscal IS
  'O documento de uma despesa do Fluxo de Caixa que não é nota de material do estoque (dono do produto, 28/12/2026): NF-e, NFS-e, NF3e, NFCom, ou um comprovante que não é nota (fatura de consumo, boleto, cupom, recibo, outro), este sem número e sem CNPJ se não os tiver. Único por chave e por tipo + CNPJ + série + número, quando os há. Os créditos dele estão no livro (credito_lancamento.documento_id).';
COMMENT ON TABLE public.despesa_documento IS
  'Cada lançamento (cash_entries) ligado ao seu documento fiscal: documento_fiscal ou uma nota de material aceita sem financeiro (estoque_nota). Sem linha aqui, sem parcela de nota e sem nota de compra antiga, o lançamento é "sem documento" e não gera crédito.';
COMMENT ON COLUMN public.credito_lancamento.documento_id IS
  'O documento_fiscal que gerou o crédito (despesa do Fluxo de Caixa com documento). Nulo nos créditos das notas de material (estoque_nota_id).';

DO $acesso$
DECLARE v_t text;
BEGIN
  FOREACH v_t IN ARRAY ARRAY['documento_fiscal', 'despesa_documento'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_t);
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = v_t AND policyname = v_t || '_select_tenant') THEN
      EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT USING (tenant_id = public.get_auth_tenant_id() OR public.is_super_admin())', v_t || '_select_tenant', v_t);
    END IF;
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', v_t);
    EXECUTE format('REVOKE ALL ON public.%I FROM service_role', v_t);
    EXECUTE format('GRANT SELECT, INSERT ON public.%I TO service_role', v_t);
  END LOOP;
END
$acesso$;

-- 4. A gravacao: o documento (novo, ou a nota de material), a ligacao da conta inteira e os creditos no livro, numa transacao
CREATE OR REPLACE FUNCTION public.credito_registrar_documento(p_tenant uuid, p_por uuid, p_conta uuid, p_doc jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $fn$
DECLARE
  v_conta record; v_ids uuid[]; v_valores numeric[]; v_pagas date[]; v_soma numeric; v_n int; v_i int; v_ja text; v_doc uuid; v_nota record;
  v_fin record; v_tipo text; v_entrada date; v_teste boolean; v_tributo text; v_valor numeric; v_destacado numeric; v_acum numeric; v_fatia numeric;
  v_status text; v_creditos jsonb := coalesce(p_doc -> 'creditos', '{}'::jsonb); v_gravados int := 0; v_cnpj text; v_serie text; v_numero text; v_tipo_livro text;
BEGIN
  -- a conta: despesa ativa, sem estorno, desta empresa; a serie inteira (as parcelas ativas do mesmo grupo), travada ate o fim
  SELECT id, installment_group_id INTO v_conta FROM cash_entries
   WHERE id = p_conta AND tenant_id = p_tenant AND type = 'EXPENSE' AND is_active IS NOT FALSE AND reversed_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'o lancamento % nao e uma despesa ativa e sem estorno desta empresa', p_conta USING ERRCODE = '22023';
  END IF;
  SELECT array_agg(id ORDER BY installment_number NULLS LAST, due_date, id), array_agg(amount ORDER BY installment_number NULLS LAST, due_date, id),
         array_agg(CASE WHEN reversed_at IS NULL THEN paid_date END ORDER BY installment_number NULLS LAST, due_date, id), sum(amount), count(*)
    INTO v_ids, v_valores, v_pagas, v_soma, v_n
    FROM (SELECT * FROM cash_entries
           WHERE tenant_id = p_tenant AND type = 'EXPENSE' AND is_active IS NOT FALSE
             AND (id = p_conta OR (v_conta.installment_group_id IS NOT NULL AND installment_group_id = v_conta.installment_group_id))
           FOR UPDATE) s;

  -- uma conta, um documento: nenhuma parcela da serie pode ja ter documento (nota de compra antiga, parcela de nota, ou ligacao)
  SELECT string_agg(DISTINCT id::text, ', ') INTO v_ja FROM cash_entries WHERE id = ANY (v_ids) AND purchase_invoice_id IS NOT NULL;
  IF v_ja IS NOT NULL THEN
    RAISE EXCEPTION 'a conta ja tem os creditos na nota de compra do Fluxo de Caixa (Fiscal > Creditos), no lancamento %: o credito nao e gravado duas vezes', v_ja USING ERRCODE = '23505';
  END IF;
  -- o credito que o bloco fiscal antigo gravou na propria conta (valor_*, o que a DRE le) tambem e nota antiga: fica onde esta
  SELECT string_agg(DISTINCT id::text, ', ') INTO v_ja FROM cash_entries WHERE id = ANY (v_ids)
     AND (coalesce(valor_icms, 0) <> 0 OR coalesce(valor_pis, 0) <> 0 OR coalesce(valor_cofins, 0) <> 0 OR coalesce(valor_ipi, 0) <> 0
          OR coalesce(valor_cbs, 0) <> 0 OR coalesce(valor_ibs, 0) <> 0);
  IF v_ja IS NOT NULL THEN
    RAISE EXCEPTION 'a conta ja tem os creditos do bloco fiscal antigo do Fluxo de Caixa, no lancamento %: o credito nao e gravado duas vezes', v_ja USING ERRCODE = '23505';
  END IF;
  SELECT 'NF ' || n.numero || '-' || n.serie INTO v_ja FROM estoque_nota_parcela p JOIN estoque_nota n ON n.id = p.nota_id WHERE p.cash_entry_id = ANY (v_ids) LIMIT 1;
  IF v_ja IS NOT NULL THEN
    RAISE EXCEPTION 'a conta ja e parcela da % (o documento e os creditos vem dela)', v_ja USING ERRCODE = '23505';
  END IF;
  IF EXISTS (SELECT 1 FROM despesa_documento WHERE cash_entry_id = ANY (v_ids)) THEN
    RAISE EXCEPTION 'a conta ja tem documento fiscal vinculado' USING ERRCODE = '23505';
  END IF;

  IF (p_doc ->> 'estoque_nota_id') IS NOT NULL THEN
    -- A NOTA DE MATERIAL JA IMPORTADA: so a aceita "sem financeiro" (a que gerou as contas a pagar ja tem as parcelas dela)
    IF v_creditos <> '{}'::jsonb THEN
      RAISE EXCEPTION 'os creditos da nota de material vem da propria nota (os lotes e os destacados): nao sao informados aqui' USING ERRCODE = '22023';
    END IF;
    SELECT n.id, n.numero, n.serie, n.emitida_em, n.valor_total INTO v_nota FROM estoque_nota n WHERE n.id = (p_doc ->> 'estoque_nota_id')::uuid AND n.tenant_id = p_tenant;
    IF NOT FOUND THEN RAISE EXCEPTION 'a nota % nao e desta empresa', p_doc ->> 'estoque_nota_id' USING ERRCODE = '22023'; END IF;
    SELECT modo, cbs_destacado, ibs_destacado INTO v_fin FROM estoque_nota_financeiro WHERE nota_id = v_nota.id AND tenant_id = p_tenant;
    IF v_fin.modo = 'CONTAS_A_PAGAR' THEN
      RAISE EXCEPTION 'a NF %-% ja gerou as contas a pagar dela no aceite: esta despesa seria a mesma conta duas vezes', v_nota.numero, v_nota.serie USING ERRCODE = '23505';
    END IF;
    IF EXISTS (SELECT 1 FROM despesa_documento WHERE estoque_nota_id = v_nota.id) THEN
      RAISE EXCEPTION 'a NF %-% ja esta vinculada a outra despesa', v_nota.numero, v_nota.serie USING ERRCODE = '23505';
    END IF;
    IF v_nota.valor_total IS NULL OR v_soma <> v_nota.valor_total THEN
      RAISE EXCEPTION 'a conta soma % e a NF %-% tem o total %: vincule a conta que paga a nota inteira', v_soma, v_nota.numero, v_nota.serie,
        coalesce(v_nota.valor_total::text, 'nao informado') USING ERRCODE = '22023';
    END IF;
    INSERT INTO despesa_documento (cash_entry_id, tenant_id, estoque_nota_id, criado_por) SELECT x, p_tenant, v_nota.id, p_por FROM unnest(v_ids) x;
    v_teste := extract(year FROM v_nota.emitida_em) = 2026;
    -- o CBS e o IBS destacados na nota, fatiados pelas parcelas da conta (o ICMS, o PIS, a COFINS e o IPI ja entraram com a nota)
    FOREACH v_tributo IN ARRAY ARRAY['CBS', 'IBS'] LOOP
      v_destacado := CASE WHEN v_tributo = 'CBS' THEN v_fin.cbs_destacado ELSE v_fin.ibs_destacado END; v_acum := 0;
      IF coalesce(v_destacado, 0) > 0 THEN
        FOR v_i IN 1 .. v_n LOOP
          v_fatia := CASE WHEN v_i = v_n THEN v_destacado - v_acum ELSE round(v_destacado * v_valores[v_i] / v_soma, 2) END; v_acum := v_acum + v_fatia;
          IF v_fatia > 0 THEN
            INSERT INTO credito_lancamento (tenant_id, tributo, valor, momento, status, competencia, ano_teste, cash_entry_id, documento_tipo, estoque_nota_id)
              VALUES (p_tenant, v_tributo, v_fatia, 'LIQUIDACAO', CASE WHEN v_pagas[v_i] IS NULL THEN 'A_APROPRIAR' ELSE 'APROPRIADO' END, v_pagas[v_i], v_teste,
                      v_ids[v_i], 'NFE', v_nota.id);
            v_gravados := v_gravados + 1;
          END IF;
        END LOOP;
      END IF;
    END LOOP;
    RETURN jsonb_build_object('lancamentos', v_n, 'creditos', v_gravados, 'estoque_nota_id', v_nota.id);
  END IF;

  -- O DOCUMENTO NOVO
  v_tipo := p_doc ->> 'tipo'; v_cnpj := nullif(p_doc ->> 'emitente_cnpj', ''); v_serie := nullif(p_doc ->> 'serie', ''); v_numero := nullif(p_doc ->> 'numero', '');
  -- no livro, o comprovante que nao e nota fiscal e OUTRO (a lista de documento_tipo e a da 20261228000002); o tipo exato fica no documento
  v_tipo_livro := CASE WHEN v_tipo IN ('NFE', 'NFSE', 'NF3E', 'NFCOM') THEN v_tipo ELSE 'OUTRO' END;
  v_entrada := (p_doc ->> 'data_entrada')::date;
  IF v_creditos ? 'IS' THEN
    RAISE EXCEPTION 'o IS (Imposto Seletivo) nao gera credito: e custo da despesa' USING ERRCODE = '22023';
  END IF;
  SELECT string_agg(k, ', ') INTO v_ja FROM jsonb_object_keys(v_creditos) k WHERE k NOT IN ('ICMS', 'PIS', 'COFINS', 'CBS', 'IBS');
  IF v_ja IS NOT NULL THEN RAISE EXCEPTION 'tributo(s) fora da secao de creditos: %', v_ja USING ERRCODE = '22023'; END IF;
  SELECT string_agg(k, ', ') INTO v_ja FROM jsonb_each_text(v_creditos) e(k, v)
   WHERE v !~ '^[0-9]{1,13}(\.[0-9]{1,2})?$' OR v::numeric <= 0 OR v::numeric > v_soma;
  IF v_ja IS NOT NULL THEN
    RAISE EXCEPTION 'o credito de % tem de ser positivo, em centavos e nao maior que a conta (%)', v_ja, v_soma USING ERRCODE = '22023';
  END IF;
  -- a NF-e que ja entrou pelo estoque e vinculada pela nota, nunca registrada de novo
  SELECT 'NF ' || n.numero || '-' || n.serie INTO v_ja FROM estoque_nota n JOIN estoque_fornecedor f ON f.id = n.fornecedor_id
   WHERE n.tenant_id = p_tenant AND ((p_doc ->> 'chave') IS NOT NULL AND n.chave = p_doc ->> 'chave'
      OR (v_tipo = 'NFE' AND f.cnpj = v_cnpj AND n.serie = coalesce(v_serie, '') AND n.numero = v_numero)) LIMIT 1;
  IF v_ja IS NOT NULL THEN
    RAISE EXCEPTION 'o documento ja entrou pelo estoque como a %: vincule a conta a essa nota', v_ja USING ERRCODE = '23505';
  END IF;
  -- o MESMO documento nao gera credito duas vezes: a recusa nomeada antes dos indices unicos (pela chave; ou por tipo + CNPJ + serie + numero,
  -- quando ha CNPJ e numero: o comprovante sem eles nao e recusado aqui, e o aviso de possivel duplicidade e da tela)
  SELECT d.tipo || ' ' || d.numero || coalesce('-' || d.serie, '') || ' do emitente ' || d.emitente_cnpj INTO v_ja FROM documento_fiscal d
   WHERE d.tenant_id = p_tenant AND (((p_doc ->> 'chave') IS NOT NULL AND d.chave = p_doc ->> 'chave')
      OR (v_numero IS NOT NULL AND v_cnpj IS NOT NULL AND d.tipo = v_tipo AND d.emitente_cnpj = v_cnpj AND coalesce(d.serie, '') = coalesce(v_serie, '')
          AND d.numero = v_numero)) LIMIT 1;
  IF v_ja IS NOT NULL THEN
    RAISE EXCEPTION 'documento ja registrado: % (os creditos dele ja estao no livro; o mesmo documento nao gera credito duas vezes)', v_ja USING ERRCODE = '23505';
  END IF;
  INSERT INTO documento_fiscal (tenant_id, tipo, chave, numero, serie, emitente_cnpj, emitente_nome, emitida_em, data_entrada, valor_total, destinacao, origem,
                                anexo_path, anexo_nome, criado_por)
    VALUES (p_tenant, v_tipo, p_doc ->> 'chave', v_numero, v_serie, v_cnpj, nullif(btrim(p_doc ->> 'emitente_nome'), ''), (p_doc ->> 'emitida_em')::date, v_entrada,
            (p_doc ->> 'valor_total')::numeric, p_doc ->> 'destinacao', p_doc ->> 'origem', p_doc ->> 'anexo_path', p_doc ->> 'anexo_nome', p_por)
    RETURNING id INTO v_doc;
  INSERT INTO despesa_documento (cash_entry_id, tenant_id, documento_id, criado_por) SELECT x, p_tenant, v_doc, p_por FROM unnest(v_ids) x;

  -- ICMS, PIS e COFINS: na ENTRADA, apropriados na data de entrada do documento (o credito e do documento; a primeira parcela o carrega)
  INSERT INTO credito_lancamento (tenant_id, tributo, valor, momento, status, competencia, ano_teste, cash_entry_id, documento_tipo, documento_id)
    SELECT p_tenant, t, (v_creditos ->> t)::numeric, 'ENTRADA', 'APROPRIADO', v_entrada, false, v_ids[1], v_tipo_livro, v_doc
      FROM unnest(ARRAY['ICMS', 'PIS', 'COFINS']) t WHERE v_creditos ? t;
  GET DIAGNOSTICS v_i = ROW_COUNT; v_gravados := v_i;
  -- CBS e IBS: na LIQUIDACAO de cada parcela, a fatia proporcional ao valor dela (a ultima leva a sobra); 2026 e ano de teste
  v_teste := extract(year FROM (p_doc ->> 'emitida_em')::date) = 2026;
  FOREACH v_tributo IN ARRAY ARRAY['CBS', 'IBS'] LOOP
    IF v_creditos ? v_tributo THEN
      v_valor := (v_creditos ->> v_tributo)::numeric; v_acum := 0;
      FOR v_i IN 1 .. v_n LOOP
        v_fatia := CASE WHEN v_i = v_n THEN v_valor - v_acum ELSE round(v_valor * v_valores[v_i] / v_soma, 2) END; v_acum := v_acum + v_fatia;
        IF v_fatia > 0 THEN
          v_status := CASE WHEN v_pagas[v_i] IS NULL THEN 'A_APROPRIAR' ELSE 'APROPRIADO' END;
          INSERT INTO credito_lancamento (tenant_id, tributo, valor, momento, status, competencia, ano_teste, cash_entry_id, documento_tipo, documento_id)
            VALUES (p_tenant, v_tributo, v_fatia, 'LIQUIDACAO', v_status, v_pagas[v_i], v_teste, v_ids[v_i], v_tipo_livro, v_doc);
          v_gravados := v_gravados + 1;
        END IF;
      END LOOP;
    END IF;
  END LOOP;
  RETURN jsonb_build_object('lancamentos', v_n, 'creditos', v_gravados, 'documento_id', v_doc);
END
$fn$;

REVOKE ALL ON FUNCTION public.credito_registrar_documento(uuid, uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.credito_registrar_documento(uuid, uuid, uuid, jsonb) TO service_role;
COMMENT ON FUNCTION public.credito_registrar_documento(uuid, uuid, uuid, jsonb) IS
  'A seção Créditos da conta a pagar: liga a conta (a série inteira) ao documento (nota fiscal ou comprovante, novo, ou a nota de material aceita sem financeiro) e grava os créditos no livro pelo momento de cada tributo. Recusa nomeada: conta que já tem documento ou crédito de nota antiga, documento repetido (com CNPJ e número, ou a chave), IS.';

-- 5. O gatilho da baixa (20261228000002) passa a cuidar tambem do credito da ENTRADA de um documento_fiscal
CREATE OR REPLACE FUNCTION public.credito_acompanha_a_baixa()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $fn$
DECLARE v_id uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END; v_sai boolean; v_outra uuid; v_doc record;
BEGIN
  -- a ENTRADA de um documento_fiscal: sai com o lancamento que a carrega (passa a outra parcela ativa do documento, ou e estornada); volta na reativacao
  v_sai := TG_OP = 'DELETE' OR NEW.is_active IS FALSE;
  FOR v_doc IN SELECT DISTINCT documento_id FROM credito_lancamento WHERE momento = 'ENTRADA' AND documento_id IS NOT NULL
                  AND ((v_sai AND cash_entry_id = v_id AND status <> 'ESTORNADO')
                    OR (NOT v_sai AND status = 'ESTORNADO' AND documento_id IN (SELECT documento_id FROM despesa_documento WHERE cash_entry_id = v_id AND documento_id IS NOT NULL))) LOOP
    IF v_sai THEN
      SELECT d.cash_entry_id INTO v_outra FROM despesa_documento d JOIN cash_entries c ON c.id = d.cash_entry_id
       WHERE d.documento_id = v_doc.documento_id AND d.cash_entry_id <> v_id AND c.is_active IS NOT FALSE ORDER BY c.installment_number NULLS LAST, c.due_date, c.id LIMIT 1;
      IF v_outra IS NOT NULL THEN
        UPDATE credito_lancamento SET cash_entry_id = v_outra, atualizado_em = now() WHERE documento_id = v_doc.documento_id AND momento = 'ENTRADA' AND cash_entry_id = v_id;
      ELSE
        UPDATE credito_lancamento SET status = 'ESTORNADO', atualizado_em = now() WHERE documento_id = v_doc.documento_id AND momento = 'ENTRADA' AND status <> 'ESTORNADO';
      END IF;
    ELSE
      UPDATE credito_lancamento SET status = 'APROPRIADO', cash_entry_id = v_id, atualizado_em = now()
       WHERE documento_id = v_doc.documento_id AND momento = 'ENTRADA' AND status = 'ESTORNADO';
    END IF;
  END LOOP;
  -- a LIQUIDACAO daquela conta (como na 20261228000002)
  IF NOT EXISTS (SELECT 1 FROM credito_lancamento WHERE cash_entry_id = v_id AND momento = 'LIQUIDACAO') THEN
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  END IF;
  IF TG_OP = 'DELETE' OR NEW.is_active IS FALSE THEN
    UPDATE credito_lancamento SET status = 'ESTORNADO', atualizado_em = now()
     WHERE cash_entry_id = v_id AND momento = 'LIQUIDACAO' AND status <> 'ESTORNADO';
  ELSIF NEW.paid_date IS NOT NULL AND NEW.reversed_at IS NULL THEN
    UPDATE credito_lancamento SET status = 'APROPRIADO', competencia = NEW.paid_date, atualizado_em = now()
     WHERE cash_entry_id = v_id AND momento = 'LIQUIDACAO' AND (status <> 'APROPRIADO' OR competencia IS DISTINCT FROM NEW.paid_date);
  ELSE
    UPDATE credito_lancamento SET status = 'A_APROPRIAR', competencia = NULL, atualizado_em = now()
     WHERE cash_entry_id = v_id AND momento = 'LIQUIDACAO' AND status <> 'A_APROPRIAR';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END
$fn$;
REVOKE ALL ON FUNCTION public.credito_acompanha_a_baixa() FROM PUBLIC, anon, authenticated, service_role;
COMMENT ON FUNCTION public.credito_acompanha_a_baixa() IS
  'Gatilho da cash_entries: a baixa da conta apropria o crédito da liquidação (CBS e IBS) na data do pagamento; cancelar ou estornar volta a "a apropriar"; inativar ou excluir estorna. O crédito da entrada de um documento fiscal passa a outra parcela ativa do documento, ou é estornado; a reativação o devolve.';

DO $verifica$
DECLARE v_t text; v_txt text;
  v_esperado jsonb := '{
    "documento_fiscal": "anexo_nome text, anexo_path text, chave text, created_at timestamp with time zone, criado_por uuid, data_entrada date, destinacao text, emitente_cnpj text, emitente_nome text, emitida_em date, id uuid, numero text, origem text, serie text, tenant_id uuid, tipo text, valor_total numeric",
    "despesa_documento": "cash_entry_id uuid, created_at timestamp with time zone, criado_por uuid, documento_id uuid, estoque_nota_id uuid, tenant_id uuid"
  }';
BEGIN
  FOR v_t IN SELECT jsonb_object_keys(v_esperado) LOOP
    SELECT string_agg(column_name || ' ' || data_type, ', ' ORDER BY column_name) INTO v_txt FROM information_schema.columns WHERE table_schema = 'public' AND table_name = v_t;
    IF v_txt IS DISTINCT FROM v_esperado ->> v_t THEN RAISE EXCEPTION 'verificacao 1: a % tem outra forma: %', v_t, v_txt; END IF;
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = ('public.' || v_t)::regclass) THEN
      RAISE EXCEPTION 'verificacao 2: a RLS da % esta desligada.', v_t;
    END IF;
    SELECT string_agg(policyname || ':' || cmd, ', ') INTO v_txt FROM pg_policies WHERE schemaname = 'public' AND tablename = v_t;
    IF v_txt IS DISTINCT FROM v_t || '_select_tenant:SELECT' THEN
      RAISE EXCEPTION 'verificacao 3: as politicas da % sao outras: %', v_t, v_txt;
    END IF;
    SELECT string_agg(DISTINCT grantee, ', ') INTO v_txt FROM information_schema.role_table_grants
     WHERE table_schema = 'public' AND table_name = v_t AND grantee IN ('PUBLIC', 'anon', 'authenticated');
    IF v_txt IS NOT NULL THEN RAISE EXCEPTION 'verificacao 4: a % esta aberta a %.', v_t, v_txt; END IF;
    SELECT string_agg(privilege_type, ', ' ORDER BY privilege_type) INTO v_txt FROM information_schema.role_table_grants
     WHERE table_schema = 'public' AND table_name = v_t AND grantee = 'service_role';
    IF v_txt IS DISTINCT FROM 'INSERT, SELECT' THEN RAISE EXCEPTION 'verificacao 5: o service_role tem % na % (esperado INSERT, SELECT).', v_txt, v_t; END IF;
  END LOOP;
  SELECT count(*)::text INTO v_txt FROM pg_constraint
   WHERE contype = 'f' AND array_length(conkey, 1) = 2
     AND conname IN ('despesa_documento_documento', 'despesa_documento_nota', 'credito_lancamento_documento_fiscal');
  IF v_txt::int <> 3 THEN RAISE EXCEPTION 'verificacao 6: as FKs compostas com o tenant sao % (esperadas 3).', v_txt; END IF;
  IF (SELECT count(*) FROM pg_indexes WHERE schemaname = 'public' AND indexdef LIKE 'CREATE UNIQUE INDEX%'
       AND indexname IN ('documento_fiscal_uma_por_chave', 'documento_fiscal_uma_por_numero', 'credito_lancamento_um_por_documento')) <> 3 THEN
    RAISE EXCEPTION 'verificacao 7: faltam os indices unicos do documento (chave; tipo + CNPJ + serie + numero) e do livro (documento e tributo na entrada).';
  END IF;
  IF to_regprocedure('public.credito_registrar_documento(uuid,uuid,uuid,jsonb)') IS NULL THEN RAISE EXCEPTION 'verificacao 8: falta a funcao.'; END IF;
  SELECT string_agg(DISTINCT r.rolname, ', ' ORDER BY r.rolname) INTO v_txt
    FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a JOIN pg_roles r ON r.oid = a.grantee
   WHERE p.oid = 'public.credito_registrar_documento(uuid,uuid,uuid,jsonb)'::regprocedure AND a.privilege_type = 'EXECUTE' AND r.rolname <> 'postgres';
  IF v_txt IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'verificacao 9: o EXECUTE da funcao e de % (esperado so service_role).', coalesce(v_txt, 'ninguem'); END IF;
  IF EXISTS (SELECT 1 FROM pg_proc WHERE oid = 'public.credito_registrar_documento(uuid,uuid,uuid,jsonb)'::regprocedure AND prosecdef) THEN
    RAISE EXCEPTION 'verificacao 10: a funcao e SECURITY DEFINER (esperado INVOKER: quem chama e o service_role).';
  END IF;
  IF NOT (SELECT prosecdef FROM pg_proc WHERE oid = 'public.credito_acompanha_a_baixa()'::regprocedure)
     OR (SELECT count(*) FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a JOIN pg_roles r ON r.oid = a.grantee
          WHERE p.oid = 'public.credito_acompanha_a_baixa()'::regprocedure AND a.privilege_type = 'EXECUTE' AND r.rolname IN ('anon', 'authenticated', 'service_role')) > 0 THEN
    RAISE EXCEPTION 'verificacao 11: a funcao do gatilho tem de ser SECURITY DEFINER e nao executavel por anon, authenticated ou service_role.';
  END IF;
  SELECT string_agg(tgname, ', ' ORDER BY tgname) INTO v_txt FROM pg_trigger WHERE tgrelid = 'public.cash_entries'::regclass AND tgname LIKE 'credito\_%';
  IF v_txt IS DISTINCT FROM 'credito_acompanha_a_baixa, credito_acompanha_a_exclusao' THEN RAISE EXCEPTION 'verificacao 12: os gatilhos da cash_entries sao %.', coalesce(v_txt, 'nenhum'); END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'despesa_documento_lancamento' AND confdeltype = 'c') THEN
    RAISE EXCEPTION 'verificacao 13: a ligacao nao sai com o lancamento excluido (ON DELETE CASCADE).';
  END IF;
  IF (SELECT count(*) FROM public.documento_fiscal) + (SELECT count(*) FROM public.despesa_documento) <> 0 THEN
    RAISE EXCEPTION 'verificacao 14: as tabelas novas deveriam nascer vazias.';
  END IF;
  -- os comprovantes que nao sao nota: os quatro tipos na lista, e numero e CNPJ obrigatorios so para a nota fiscal
  SELECT pg_get_constraintdef(oid) INTO v_txt FROM pg_constraint WHERE conname = 'documento_fiscal_tipo_lista' AND conrelid = 'public.documento_fiscal'::regclass;
  IF v_txt IS NULL OR v_txt NOT LIKE '%''FATURA''%' OR v_txt NOT LIKE '%''BOLETO''%' OR v_txt NOT LIKE '%''CUPOM''%' OR v_txt NOT LIKE '%''RECIBO''%' THEN
    RAISE EXCEPTION 'verificacao 15: a lista de tipos do documento nao tem os comprovantes (FATURA, BOLETO, CUPOM, RECIBO): %.', coalesce(v_txt, 'sem a restricao');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'documento_fiscal_nota_identificada' AND conrelid = 'public.documento_fiscal'::regclass)
     OR EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'documento_fiscal' AND column_name IN ('numero', 'emitente_cnpj') AND is_nullable = 'NO') THEN
    RAISE EXCEPTION 'verificacao 16: o numero e o CNPJ do emitente tem de ser opcionais no comprovante e obrigatorios na nota fiscal (documento_fiscal_nota_identificada).';
  END IF;
END
$verifica$;

NOTIFY pgrst, 'reload schema';

COMMIT;
