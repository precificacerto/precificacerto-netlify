-- 20261231000100_saidas_no_estoque.sql
--
-- AS SAIDAS NO ESTOQUE (dono do produto, 31/12/2026: "Saidas no estoque"). Ate aqui, a NF-e de saida importada no SPED (sped_nota_saida, a
-- 20261230000100) nao baixava o estoque, e o K200/H010 ficavam com saldo maior que o real para a mercadoria de revenda.
--
-- ==> NAO GRAVA DADO DE CONTA. So estrutura: tres tabelas vazias, um UNIQUE (id, tenant_id) na sped_nota_saida (vazia em producao), dois
--     gatilhos com a funcao que ja existe (estoque_recusar_mes_fechado), tres funcoes novas e a estoque_fechar_mes REESCRITA (mesma assinatura)
--     para contar e somar tambem as saidas. Sem DROP, sem DELETE, sem TRUNCATE; nenhuma coluna existente muda.
-- ==> PRESSUPOE A 20261229000100 (o fechamento do mes) E A 20261230000100 (a sped_nota_saida).
--
-- O CUIDADO CENTRAL (medido no codigo): a empresa tipica fabrica esquadrias por obra; os componentes JA SAO BAIXADOS na finalizacao da obra
-- (estoque_finalizar_obra, K230/K235). A NF-e de saida dessa obra lista o produto acabado, que nao e item de estoque: baixar de novo seria
-- DUPLICAR. Por isso nada baixa sem a classificacao do usuario, por CODIGO DO PRODUTO na nota da propria empresa (cProd, cru, sem normalizar):
--   ESTOQUE      mercadoria/insumo controlado no estoque: baixa PEPS na data de saida (dhSaiEnt, senao dhEmi), ligada a um item;
--   OBRA         produto da obra, ja baixado na producao: nao baixa;
--   SEM_ESTOQUE  nao controla estoque (servico, frete etc.): nao baixa.
-- Sem classificacao, o item fica PENDENTE (a rota nomeia; o SPED do mes recusa gerar e o fechamento recusa fechar ate resolver).
--
-- O DESENHO (o porque de cada escolha):
--   * A SAIDA NAO VAI NA estoque_movimento: as CHECKs dela fixam a lista de tipos e origens (estoque_movimento_tipo_lista, _origem_lista e
--     _forma_do_tipo), e o ESTORNO la exige a baixa da obra. Acrescentar um tipo exigiria ALTER TABLE ... DROP CONSTRAINT, que e do dono do
--     produto (AUTORIZADO-PO). Gravar como AJUSTE_SAIDA/INVENTARIO seria rotular errado a origem e nao permitiria o estorno aos mesmos lotes.
--     A saida mora em estoque_saida (o fato: item, data, quantidade na unidade do estoque, a quantidade e a unidade da nota e o fator), e o
--     estorno em estoque_saida_estorno. Quem le os movimentos le as tres (lerMovimentacoes, o fechamento e a contagem do fechamento).
--   * O CONSUMO DOS LOTES CONTINUA NAO GRAVADO: o PEPS e reproduzido na leitura (src/utils/estoque/peps.ts, tipo SAIDA_NFE); o estorno devolve
--     aos MESMOS lotes. Tudo imutavel: o service_role so le e insere (o vinculo, que o usuario pode corrigir, tem UPDATE em quatro colunas).
--   * SALDO INSUFICIENTE E RECUSA (diferente da baixa da obra, que admite saldo negativo): a funcao confere, sob a trava da empresa, que o
--     saldo no fim do dia da saida e no fim de cada dia depois dele (a saida retroativa nao pode deixar um dia seguinte negativo) cobre a
--     quantidade; senao 22023 com o item, o disponivel e o que falta. Nenhum lote e inventado.
--   * A QUANTIDADE NA UNIDADE DO ESTOQUE e calculada AQUI (quantidade da nota x fator); o fator vem do servidor (a mesma unidade = 1; senao o
--     fator do 0220, a ligacao do fornecedor com essa unidade). Sem fator, a rota recusa com o nome e nada chega aqui.
--   * O MES FECHADO recusa a saida e o estorno (o gatilho estoque_recusar_mes_fechado, o mesmo da estoque_movimento; na saida, so a classe
--     ESTOQUE, que e a que move o saldo).
--   * O FECHAMENTO (estoque_fechar_mes) passa a contar e somar as saidas e os estornos: o saldo congelado do K200/H010 reflete a saida.
--
-- AS TABELAS (tenant_id, RLS ligada, so SELECT do tenant ou do super admin; nada a anon/authenticated; escrita so pelo service_role):
--   estoque_saida_vinculo  a classificacao lembrada de cada codigo (cProd) da empresa.   service_role: SELECT, INSERT, UPDATE (classe, item_id, alterado_por, updated_at)
--   estoque_saida          cada item de NF-e de saida aplicado (classe congelada).       service_role: SELECT, INSERT
--   estoque_saida_estorno  o estorno de uma saida baixada (a nota cancelada).            service_role: SELECT, INSERT
--
-- AS FUNCOES (plpgsql, SECURITY INVOKER, search_path fixo, EXECUTE so do service_role; a MESMA trava de aviso por empresa do estoque):
--   estoque_classificar_saida(tenant, por, codigo, classe, item, descricao)   grava (ou corrige) o vinculo do codigo.
--   estoque_registrar_saida(tenant, por, nota, item jsonb)                     aplica UM item da nota pelo vinculo (baixa so a classe ESTOQUE).
--   estoque_estornar_saida(tenant, por, saida, data, motivo)                   devolve aos lotes a saida baixada (sem tela: a nota cancelada).
--   estoque_fechar_mes(...)                                                    a mesma assinatura; conta e soma tambem as saidas e os estornos.
--
-- GUARDA (aborta, nada e alterado): falta a estoque_item, a estoque_movimento, a estoque_fechamento, a sped_nota_saida, a funcao do gatilho
-- do mes fechado ou a estoque_fechar_mes; o corpo da estoque_fechar_mes nao e o da 20261229000100 nem o desta; uma tabela nova ja existe com
-- outra forma. VERIFICACAO (aborta): a forma das tabelas, RLS, a politica unica, nada a anon/authenticated, os privilegios exatos do
-- service_role (com as colunas do UPDATE), as FKs compostas com o tenant, os dois gatilhos, as quatro funcoes so do service_role e INVOKER,
-- e o corpo novo da estoque_fechar_mes.

BEGIN;

DO $guarda$
DECLARE v_falta text; v_t text; v_forma text; v_md5 text;
  v_esperado jsonb := '{
    "estoque_saida_vinculo": "alterado_por uuid, classe text, codigo text, created_at timestamp with time zone, criado_por uuid, descricao text, id uuid, item_id uuid, tenant_id uuid, updated_at timestamp with time zone",
    "estoque_saida": "classe text, codigo text, created_at timestamp with time zone, criado_por uuid, data date, fator_conversao numeric, id uuid, item_id uuid, n_item integer, nota_saida_id uuid, quantidade numeric, quantidade_comercial numeric, tenant_id uuid, unidade_comercial text",
    "estoque_saida_estorno": "created_at timestamp with time zone, criado_por uuid, data date, id uuid, item_id uuid, motivo text, quantidade numeric, saida_id uuid, tenant_id uuid"
  }';
BEGIN
  SELECT string_agg(t, ', ') INTO v_falta
    FROM unnest(ARRAY['public.tenants', 'public.users', 'public.estoque_item', 'public.estoque_movimento', 'public.estoque_fechamento', 'public.sped_nota_saida']) t
   WHERE to_regclass(t) IS NULL;
  IF v_falta IS NULL THEN
    SELECT string_agg(f, ', ') INTO v_falta FROM unnest(ARRAY['public.get_auth_tenant_id()', 'public.is_super_admin()', 'public.estoque_recusar_mes_fechado()',
      'public.estoque_fechar_mes(uuid, uuid, date, integer, jsonb)']) f WHERE to_regprocedure(f) IS NULL;
  END IF;
  IF v_falta IS NOT NULL THEN
    RAISE EXCEPTION 'guarda: falta(m) % no banco % (usuario %). Nada foi alterado.', v_falta, current_database(), current_user;
  END IF;
  -- o corpo da estoque_fechar_mes: o da 20261229000100 (78e7d4f4...) ou o desta (a reaplicacao); outro corpo e mudanca que esta nao conhece
  SELECT md5(prosrc) INTO v_md5 FROM pg_proc WHERE oid = 'public.estoque_fechar_mes(uuid, uuid, date, integer, jsonb)'::regprocedure;
  IF v_md5 NOT IN ('78e7d4f4f0d1a7224090a60222ad5f01', '1efe62ca1e9c2439c898d5352415bcf2') THEN
    RAISE EXCEPTION 'guarda: a estoque_fechar_mes tem um corpo que esta migracao nao conhece (md5 %). Nada foi alterado.', v_md5;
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

-- 0. A nota de saida ganha o par (id, tenant_id) unico: a FK composta da saida prende a nota a empresa
DO $par$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sped_nota_saida_id_tenant' AND conrelid = 'public.sped_nota_saida'::regclass) THEN
    ALTER TABLE public.sped_nota_saida ADD CONSTRAINT sped_nota_saida_id_tenant UNIQUE (id, tenant_id);
  END IF;
END
$par$;

-- 1. A classificacao lembrada de cada codigo do produto (cProd) da empresa
CREATE TABLE IF NOT EXISTS public.estoque_saida_vinculo (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  codigo text NOT NULL CONSTRAINT estoque_saida_vinculo_codigo_forma CHECK (char_length(codigo) BETWEEN 1 AND 60),
  classe text NOT NULL CONSTRAINT estoque_saida_vinculo_classe_lista CHECK (classe IN ('ESTOQUE', 'OBRA', 'SEM_ESTOQUE')),
  item_id uuid,
  descricao text CONSTRAINT estoque_saida_vinculo_descricao_forma CHECK (descricao IS NULL OR char_length(descricao) BETWEEN 1 AND 300),
  criado_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  alterado_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT estoque_saida_vinculo_item_da_classe CHECK ((classe = 'ESTOQUE') = (item_id IS NOT NULL)),
  CONSTRAINT estoque_saida_vinculo_um_por_codigo UNIQUE (tenant_id, codigo),
  CONSTRAINT estoque_saida_vinculo_item FOREIGN KEY (item_id, tenant_id) REFERENCES public.estoque_item(id, tenant_id)
);

-- 2. Cada item de NF-e de saida aplicado: a classe congelada; a classe ESTOQUE e um movimento de saida (o fato)
CREATE TABLE IF NOT EXISTS public.estoque_saida (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  nota_saida_id uuid NOT NULL,
  n_item integer NOT NULL CONSTRAINT estoque_saida_n_item_faixa CHECK (n_item BETWEEN 1 AND 990),
  codigo text NOT NULL CONSTRAINT estoque_saida_codigo_forma CHECK (char_length(codigo) BETWEEN 1 AND 60),
  classe text NOT NULL CONSTRAINT estoque_saida_classe_lista CHECK (classe IN ('ESTOQUE', 'OBRA', 'SEM_ESTOQUE')),
  item_id uuid,
  data date NOT NULL,
  quantidade_comercial numeric NOT NULL CONSTRAINT estoque_saida_quantidade_comercial_positiva CHECK (quantidade_comercial > 0),
  unidade_comercial text NOT NULL CONSTRAINT estoque_saida_unidade_forma CHECK (char_length(unidade_comercial) BETWEEN 1 AND 6),
  fator_conversao numeric CONSTRAINT estoque_saida_fator_positivo CHECK (fator_conversao IS NULL OR fator_conversao > 0),
  quantidade numeric CONSTRAINT estoque_saida_quantidade_positiva CHECK (quantidade IS NULL OR quantidade > 0),
  criado_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT estoque_saida_forma_da_classe CHECK ((classe = 'ESTOQUE') = (item_id IS NOT NULL AND quantidade IS NOT NULL AND fator_conversao IS NOT NULL)
    AND (classe = 'ESTOQUE' OR (item_id IS NULL AND quantidade IS NULL AND fator_conversao IS NULL))),
  CONSTRAINT estoque_saida_quantidade_fecha CHECK (quantidade IS NULL OR abs(quantidade - quantidade_comercial * fator_conversao) <= 0.000001),
  CONSTRAINT estoque_saida_um_por_item UNIQUE (tenant_id, nota_saida_id, n_item),
  CONSTRAINT estoque_saida_id_tenant UNIQUE (id, tenant_id),
  CONSTRAINT estoque_saida_nota FOREIGN KEY (nota_saida_id, tenant_id) REFERENCES public.sped_nota_saida(id, tenant_id),
  CONSTRAINT estoque_saida_item FOREIGN KEY (item_id, tenant_id) REFERENCES public.estoque_item(id, tenant_id)
);
CREATE INDEX IF NOT EXISTS estoque_saida_por_item ON public.estoque_saida (tenant_id, item_id, data) WHERE classe = 'ESTOQUE';

-- 3. O estorno de uma saida baixada: devolve aos mesmos lotes (o PEPS da leitura)
CREATE TABLE IF NOT EXISTS public.estoque_saida_estorno (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  saida_id uuid NOT NULL,
  item_id uuid NOT NULL,
  data date NOT NULL,
  quantidade numeric NOT NULL CONSTRAINT estoque_saida_estorno_quantidade_positiva CHECK (quantidade > 0),
  motivo text NOT NULL CONSTRAINT estoque_saida_estorno_motivo_forma CHECK (char_length(btrim(motivo)) BETWEEN 3 AND 500),
  criado_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT estoque_saida_estorno_um_por_saida UNIQUE (saida_id),
  CONSTRAINT estoque_saida_estorno_saida FOREIGN KEY (saida_id, tenant_id) REFERENCES public.estoque_saida(id, tenant_id),
  CONSTRAINT estoque_saida_estorno_item FOREIGN KEY (item_id, tenant_id) REFERENCES public.estoque_item(id, tenant_id)
);

COMMENT ON TABLE public.estoque_saida_vinculo IS
  'A classificação lembrada de cada código do produto (cProd, cru) das NF-e de saída da empresa: ESTOQUE (baixa PEPS no item ligado), OBRA (produto da obra, já baixado na produção) ou SEM_ESTOQUE (serviço, frete etc.).';
COMMENT ON TABLE public.estoque_saida IS
  'Cada item de NF-e de saída aplicado ao estoque, com a classe congelada. A classe ESTOQUE é um movimento de saída (o consumo PEPS é reproduzido na leitura). Imutável.';
COMMENT ON TABLE public.estoque_saida_estorno IS
  'O estorno de uma saída baixada (a nota cancelada): devolve aos mesmos lotes. Imutável.';

-- RLS e privilegios das tres tabelas
DO $acesso$
DECLARE v_t text;
BEGIN
  FOREACH v_t IN ARRAY ARRAY['estoque_saida_vinculo', 'estoque_saida', 'estoque_saida_estorno'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_t);
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = v_t AND policyname = v_t || '_select_tenant') THEN
      EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT USING (tenant_id = public.get_auth_tenant_id() OR public.is_super_admin())', v_t || '_select_tenant', v_t);
    END IF;
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', v_t);
    EXECUTE format('REVOKE ALL ON public.%I FROM service_role', v_t);
    EXECUTE format('GRANT SELECT, INSERT ON public.%I TO service_role', v_t);
  END LOOP;
  -- o vinculo se corrige: so a classe, o item e quem/quando (o codigo e a empresa nunca mudam)
  GRANT UPDATE (classe, item_id, alterado_por, updated_at) ON public.estoque_saida_vinculo TO service_role;
END
$acesso$;

-- OS GATILHOS DO MES FECHADO (a funcao da 20261229000100: NEW.tenant_id e NEW.data) ----------------------------------------------------------
CREATE OR REPLACE TRIGGER estoque_saida_mes_fechado BEFORE INSERT ON public.estoque_saida
  FOR EACH ROW WHEN (NEW.classe = 'ESTOQUE') EXECUTE FUNCTION public.estoque_recusar_mes_fechado();
CREATE OR REPLACE TRIGGER estoque_saida_estorno_mes_fechado BEFORE INSERT ON public.estoque_saida_estorno
  FOR EACH ROW EXECUTE FUNCTION public.estoque_recusar_mes_fechado();

-- AS FUNCOES ------------------------------------------------------------------------------------------------------------------------------------

-- O vinculo: grava ou corrige a classificacao do codigo. O que ja foi aplicado fica como esta (fato).
CREATE OR REPLACE FUNCTION public.estoque_classificar_saida(p_tenant uuid, p_por uuid, p_codigo text, p_classe text, p_item uuid, p_descricao text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $fn$
DECLARE v_id uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('estoque:' || p_tenant::text, 0));
  IF p_classe NOT IN ('ESTOQUE', 'OBRA', 'SEM_ESTOQUE') THEN RAISE EXCEPTION 'classe da saida invalida: %', p_classe USING ERRCODE = '22023'; END IF;
  IF (p_classe = 'ESTOQUE') <> (p_item IS NOT NULL) THEN
    RAISE EXCEPTION 'a classe ESTOQUE exige o item do estoque, e as outras nao recebem item' USING ERRCODE = '22023';
  END IF;
  INSERT INTO estoque_saida_vinculo AS v (tenant_id, codigo, classe, item_id, descricao, criado_por, alterado_por)
    VALUES (p_tenant, p_codigo, p_classe, p_item, nullif(left(p_descricao, 300), ''), p_por, p_por)
    ON CONFLICT (tenant_id, codigo) DO UPDATE SET classe = EXCLUDED.classe, item_id = EXCLUDED.item_id, alterado_por = EXCLUDED.alterado_por, updated_at = now()
    RETURNING v.id INTO v_id;
  RETURN jsonb_build_object('vinculo_id', v_id);
END
$fn$;

-- Um item da NF-e de saida, pelo vinculo gravado. p_item: n_item, codigo, data, quantidade_comercial, unidade_comercial, fator (so ESTOQUE).
CREATE OR REPLACE FUNCTION public.estoque_registrar_saida(p_tenant uuid, p_por uuid, p_nota uuid, p_item jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $fn$
DECLARE v_v record; v_q numeric; v_qcom numeric := (p_item ->> 'quantidade_comercial')::numeric; v_fator numeric := (p_item ->> 'fator')::numeric;
  v_data date := (p_item ->> 'data')::date; v_disp numeric; v_desc text; v_un text; v_id uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('estoque:' || p_tenant::text, 0));
  IF NOT EXISTS (SELECT 1 FROM sped_nota_saida WHERE id = p_nota AND tenant_id = p_tenant) THEN
    RAISE EXCEPTION 'nota de saida nao encontrada nesta empresa' USING ERRCODE = '42501';
  END IF;
  SELECT classe, item_id INTO v_v FROM estoque_saida_vinculo WHERE tenant_id = p_tenant AND codigo = p_item ->> 'codigo';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'sem classificacao: o codigo % da NF-e de saida nao esta classificado no estoque', p_item ->> 'codigo' USING ERRCODE = '22023';
  END IF;
  IF v_v.classe = 'ESTOQUE' THEN
    SELECT descricao, unidade_estoque INTO v_desc, v_un FROM estoque_item WHERE id = v_v.item_id AND tenant_id = p_tenant;
    IF v_fator IS NULL OR v_fator <= 0 THEN
      RAISE EXCEPTION 'sem fator: a saida em % do item % (%) pede o fator de conversao para %', p_item ->> 'unidade_comercial', v_desc, p_item ->> 'codigo', v_un USING ERRCODE = '22023';
    END IF;
    v_q := round(v_qcom * v_fator, 6);
    -- o menor saldo do dia da saida em diante (o fim de cada dia): a saida retroativa nao deixa um dia seguinte negativo
    WITH mov AS (
      SELECT data, CASE WHEN tipo IN ('ENTRADA', 'AJUSTE_ENTRADA', 'ESTORNO') THEN quantidade ELSE -quantidade END AS q
        FROM estoque_movimento WHERE tenant_id = p_tenant AND item_id = v_v.item_id
      UNION ALL SELECT data, -quantidade FROM estoque_saida WHERE tenant_id = p_tenant AND item_id = v_v.item_id AND classe = 'ESTOQUE'
      UNION ALL SELECT data, quantidade FROM estoque_saida_estorno WHERE tenant_id = p_tenant AND item_id = v_v.item_id
    ), dia AS (
      SELECT data, sum(sum(q)) OVER (ORDER BY data) AS saldo FROM mov GROUP BY data
    )
    SELECT least(coalesce((SELECT saldo FROM dia WHERE data <= v_data ORDER BY data DESC LIMIT 1), 0),
                 coalesce((SELECT min(saldo) FROM dia WHERE data > v_data), 'Infinity'::numeric)) INTO v_disp;
    IF v_disp < v_q THEN
      RAISE EXCEPTION 'saldo insuficiente: o item % tem % % disponivel(is) a partir de % e a NF-e de saida pede %; faltam % %',
        v_desc, trim_scale(greatest(v_disp, 0)), v_un, to_char(v_data, 'DD/MM/YYYY'), trim_scale(v_q), trim_scale(v_q - greatest(v_disp, 0)), v_un USING ERRCODE = '22023';
    END IF;
  END IF;
  INSERT INTO estoque_saida (tenant_id, nota_saida_id, n_item, codigo, classe, item_id, data, quantidade_comercial, unidade_comercial, fator_conversao, quantidade, criado_por)
    VALUES (p_tenant, p_nota, (p_item ->> 'n_item')::int, p_item ->> 'codigo', v_v.classe, v_v.item_id, v_data, v_qcom, p_item ->> 'unidade_comercial',
            CASE WHEN v_v.classe = 'ESTOQUE' THEN v_fator END, v_q, p_por)
    RETURNING id INTO v_id;
  RETURN jsonb_build_object('saida_id', v_id, 'classe', v_v.classe, 'item_id', v_v.item_id, 'quantidade', v_q);
END
$fn$;

-- O estorno da saida baixada (a nota cancelada): uma vez, na data informada (nunca antes da saida), com o motivo.
CREATE OR REPLACE FUNCTION public.estoque_estornar_saida(p_tenant uuid, p_por uuid, p_saida uuid, p_data date, p_motivo text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $fn$
DECLARE v_s record; v_id uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('estoque:' || p_tenant::text, 0));
  SELECT id, classe, item_id, data, quantidade INTO v_s FROM estoque_saida WHERE id = p_saida AND tenant_id = p_tenant;
  IF NOT FOUND THEN RAISE EXCEPTION 'saida nao encontrada nesta empresa' USING ERRCODE = '42501'; END IF;
  IF v_s.classe <> 'ESTOQUE' THEN RAISE EXCEPTION 'a saida da classe % nao baixou o estoque: nada a estornar', v_s.classe USING ERRCODE = '22023'; END IF;
  IF p_data IS NULL OR p_data < v_s.data THEN
    RAISE EXCEPTION 'o estorno e de % ou depois (a data da saida)', to_char(v_s.data, 'DD/MM/YYYY') USING ERRCODE = '22023';
  END IF;
  IF p_motivo IS NULL OR char_length(btrim(p_motivo)) < 3 THEN RAISE EXCEPTION 'informe o motivo do estorno' USING ERRCODE = '22023'; END IF;
  INSERT INTO estoque_saida_estorno (tenant_id, saida_id, item_id, data, quantidade, motivo, criado_por)
    VALUES (p_tenant, p_saida, v_s.item_id, p_data, v_s.quantidade, btrim(p_motivo), p_por) RETURNING id INTO v_id;
  RETURN jsonb_build_object('estorno_id', v_id, 'quantidade', v_s.quantidade);
END
$fn$;

-- O fechamento (a mesma assinatura da 20261229000100): a contagem e a soma por item incluem as saidas baixadas e os estornos delas.
CREATE OR REPLACE FUNCTION public.estoque_fechar_mes(p_tenant uuid, p_por uuid, p_competencia date, p_movimentos integer, p_saldos jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $fn$
DECLARE v_fim date; v_hoje date; v_contagem int; v_fech uuid; v_diverge text; v_n int := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('estoque:' || p_tenant::text, 0));
  IF p_competencia IS NULL OR extract(day FROM p_competencia) <> 1 THEN
    RAISE EXCEPTION 'competencia invalida: informe o primeiro dia do mes' USING ERRCODE = '22023';
  END IF;
  v_fim := (p_competencia + interval '1 month' - interval '1 day')::date;
  v_hoje := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  IF v_fim >= v_hoje THEN
    RAISE EXCEPTION 'o mes % ainda nao terminou: o fechamento congela o saldo de %, e so entra depois desse dia', to_char(p_competencia, 'MM/YYYY'), to_char(v_fim, 'DD/MM/YYYY') USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM estoque_fechamento WHERE tenant_id = p_tenant AND competencia = p_competencia AND reaberto_em IS NULL) THEN
    RAISE EXCEPTION 'o mes % ja esta fechado', to_char(p_competencia, 'MM/YYYY') USING ERRCODE = '23505';
  END IF;
  IF jsonb_typeof(p_saldos) <> 'array' THEN RAISE EXCEPTION 'os saldos devem ser uma lista' USING ERRCODE = '22023'; END IF;
  SELECT (SELECT count(*) FROM estoque_movimento WHERE tenant_id = p_tenant AND data <= v_fim)
       + (SELECT count(*) FROM estoque_saida WHERE tenant_id = p_tenant AND classe = 'ESTOQUE' AND data <= v_fim)
       + (SELECT count(*) FROM estoque_saida_estorno WHERE tenant_id = p_tenant AND data <= v_fim) INTO v_contagem;
  IF v_contagem <> p_movimentos THEN
    RAISE EXCEPTION 'o estoque mudou durante o fechamento (% movimentos ate %, a leitura tinha %): feche de novo', v_contagem, to_char(v_fim, 'DD/MM/YYYY'), p_movimentos USING ERRCODE = '40001';
  END IF;
  -- a quantidade de cada item no ultimo dia, pela soma dos fatos (movimentos, saidas e estornos delas); o saldo enviado tem de bater item a item
  WITH fatos AS (
    SELECT item_id, CASE WHEN tipo IN ('ENTRADA', 'AJUSTE_ENTRADA', 'ESTORNO') THEN quantidade ELSE -quantidade END AS q
      FROM estoque_movimento WHERE tenant_id = p_tenant AND data <= v_fim
    UNION ALL SELECT item_id, -quantidade FROM estoque_saida WHERE tenant_id = p_tenant AND classe = 'ESTOQUE' AND data <= v_fim
    UNION ALL SELECT item_id, quantidade FROM estoque_saida_estorno WHERE tenant_id = p_tenant AND data <= v_fim
  ), banco AS (
    SELECT item_id, sum(q) AS q FROM fatos GROUP BY item_id
  ), enviado AS (
    SELECT (s ->> 'item_id')::uuid AS item_id, (s ->> 'quantidade')::numeric AS q FROM jsonb_array_elements(p_saldos) s
  )
  SELECT string_agg(coalesce(b.item_id, e.item_id)::text || ' (banco ' || coalesce(b.q, 0) || ', enviado ' || coalesce(e.q::text, 'nada') || ')', '; ')
    INTO v_diverge
    FROM banco b FULL JOIN enviado e ON e.item_id = b.item_id
   WHERE abs(coalesce(b.q, 0) - coalesce(e.q, 0)) > 0.000001 OR (b.item_id IS NOT NULL AND e.item_id IS NULL);
  IF v_diverge IS NOT NULL THEN
    RAISE EXCEPTION 'o saldo enviado difere da soma dos movimentos: %', v_diverge USING ERRCODE = '22023';
  END IF;
  INSERT INTO estoque_fechamento (tenant_id, competencia, movimentos, fechado_por) VALUES (p_tenant, p_competencia, v_contagem, p_por) RETURNING id INTO v_fech;
  INSERT INTO estoque_fechamento_saldo (tenant_id, fechamento_id, item_id, quantidade, valor, custo_unitario)
    SELECT p_tenant, v_fech, (s ->> 'item_id')::uuid, (s ->> 'quantidade')::numeric, (s ->> 'valor')::numeric, (s ->> 'custo_unitario')::numeric
      FROM jsonb_array_elements(p_saldos) s;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN jsonb_build_object('fechamento_id', v_fech, 'itens', v_n, 'movimentos', v_contagem);
END
$fn$;

DO $execute$
DECLARE v_f text;
BEGIN
  FOREACH v_f IN ARRAY ARRAY[
    'public.estoque_classificar_saida(uuid, uuid, text, text, uuid, text)',
    'public.estoque_registrar_saida(uuid, uuid, uuid, jsonb)',
    'public.estoque_estornar_saida(uuid, uuid, uuid, date, text)',
    'public.estoque_fechar_mes(uuid, uuid, date, integer, jsonb)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_f);
  END LOOP;
END
$execute$;

DO $verifica$
DECLARE v_t text; v_txt text; v_f text;
  v_esperado jsonb := '{
    "estoque_saida_vinculo": "alterado_por uuid, classe text, codigo text, created_at timestamp with time zone, criado_por uuid, descricao text, id uuid, item_id uuid, tenant_id uuid, updated_at timestamp with time zone",
    "estoque_saida": "classe text, codigo text, created_at timestamp with time zone, criado_por uuid, data date, fator_conversao numeric, id uuid, item_id uuid, n_item integer, nota_saida_id uuid, quantidade numeric, quantidade_comercial numeric, tenant_id uuid, unidade_comercial text",
    "estoque_saida_estorno": "created_at timestamp with time zone, criado_por uuid, data date, id uuid, item_id uuid, motivo text, quantidade numeric, saida_id uuid, tenant_id uuid"
  }';
  v_privilegios jsonb := '{"estoque_saida_vinculo": "INSERT, SELECT, UPDATE"}';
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
    IF v_txt IS DISTINCT FROM 'INSERT, SELECT' THEN
      RAISE EXCEPTION 'verificacao 5: o service_role tem % na % (esperado INSERT, SELECT na tabela).', v_txt, v_t;
    END IF;
  END LOOP;
  -- o UPDATE do vinculo so nas quatro colunas
  SELECT string_agg(column_name, ', ' ORDER BY column_name) INTO v_txt FROM information_schema.column_privileges
   WHERE table_schema = 'public' AND table_name = 'estoque_saida_vinculo' AND grantee = 'service_role' AND privilege_type = 'UPDATE';
  IF v_txt IS DISTINCT FROM 'alterado_por, classe, item_id, updated_at' THEN
    RAISE EXCEPTION 'verificacao 6: o UPDATE do service_role no vinculo vale para % (esperado alterado_por, classe, item_id, updated_at).', v_txt;
  END IF;
  SELECT string_agg(DISTINCT column_name, ', ') INTO v_txt FROM information_schema.column_privileges
   WHERE table_schema = 'public' AND table_name IN ('estoque_saida', 'estoque_saida_estorno') AND grantee = 'service_role' AND privilege_type IN ('UPDATE', 'DELETE');
  IF v_txt IS NOT NULL THEN RAISE EXCEPTION 'verificacao 6: a saida ou o estorno tem UPDATE do service_role (%): sao imutaveis.', v_txt; END IF;
  SELECT count(*) INTO v_txt FROM pg_constraint
   WHERE contype = 'f' AND array_length(conkey, 1) = 2 AND conname IN ('estoque_saida_vinculo_item', 'estoque_saida_nota', 'estoque_saida_item',
     'estoque_saida_estorno_saida', 'estoque_saida_estorno_item');
  IF v_txt::int <> 5 THEN RAISE EXCEPTION 'verificacao 7: as FKs compostas com o tenant sao % (esperadas 5).', v_txt; END IF;
  SELECT count(*) INTO v_txt FROM pg_trigger
   WHERE tgname IN ('estoque_saida_mes_fechado', 'estoque_saida_estorno_mes_fechado') AND tgfoid = 'public.estoque_recusar_mes_fechado()'::regprocedure AND tgenabled = 'O'
     AND tgrelid IN ('public.estoque_saida'::regclass, 'public.estoque_saida_estorno'::regclass);
  IF v_txt::int <> 2 THEN RAISE EXCEPTION 'verificacao 8: os gatilhos do mes fechado nas saidas sao % (esperados 2).', v_txt; END IF;
  FOREACH v_f IN ARRAY ARRAY[
    'public.estoque_classificar_saida(uuid, uuid, text, text, uuid, text)',
    'public.estoque_registrar_saida(uuid, uuid, uuid, jsonb)',
    'public.estoque_estornar_saida(uuid, uuid, uuid, date, text)',
    'public.estoque_fechar_mes(uuid, uuid, date, integer, jsonb)'] LOOP
    IF to_regprocedure(v_f) IS NULL THEN RAISE EXCEPTION 'verificacao 9: falta a funcao %.', v_f; END IF;
    IF has_function_privilege('anon', v_f, 'EXECUTE') OR has_function_privilege('authenticated', v_f, 'EXECUTE')
       OR NOT has_function_privilege('service_role', v_f, 'EXECUTE') THEN
      RAISE EXCEPTION 'verificacao 10: a % nao e so do service_role.', v_f;
    END IF;
    IF (SELECT prosecdef FROM pg_proc WHERE oid = to_regprocedure(v_f)) THEN
      RAISE EXCEPTION 'verificacao 11: a % e SECURITY DEFINER (esperado INVOKER: quem chama e o service_role).', v_f;
    END IF;
  END LOOP;
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid = 'public.estoque_fechar_mes(uuid, uuid, date, integer, jsonb)'::regprocedure) <> '1efe62ca1e9c2439c898d5352415bcf2' THEN
    RAISE EXCEPTION 'verificacao 12: o corpo da estoque_fechar_mes nao e o desta migracao (as saidas nao entrariam no fechamento).';
  END IF;
  RAISE NOTICE 'saidas no estoque: tres tabelas, dois gatilhos e quatro funcoes conferidos; % saida(s) aplicada(s).', (SELECT count(*) FROM public.estoque_saida);
END
$verifica$;

NOTIFY pgrst, 'reload schema';

COMMIT;
