-- 20261229000100_fechamento_do_mes_e_sped.sql
--
-- O FECHAMENTO DO MES DO ESTOQUE E O ARQUIVO EFD ICMS/IPI (dono do produto, 29/12/2026: "a prioridade e o SPED e os blocos que a contabilidade
-- costuma usar"; antes, 28/12/2026: "retroativo livre ate o fechamento").
--
-- ==> NAO GRAVA DADO DE CONTA. So estrutura: cinco tabelas vazias, um gatilho e duas funcoes. Nenhum UPDATE ou INSERT de dado, nada apagado.
-- ==> PRESSUPOE A 20261228000001 (o estoque por lotes: estoque_item e estoque_movimento). Nenhuma tabela existente muda de forma.
--
-- O DESENHO:
--   * O FECHAMENTO congela o saldo de cada item no ULTIMO DIA do mes (a base do K200 e do H010). A quantidade e conferida AQUI, somando os
--     movimentos gravados; o valor vem do PEPS reproduzido na leitura (src/utils/estoque/peps.ts) e e gravado como fato (fato-vs-referencia).
--     O fechamento so aceita mes ja terminado (o ultimo dia antes de hoje, em Sao Paulo) e confere que nenhum movimento entrou entre a leitura
--     do servidor e a gravacao (a contagem enviada e a do banco, sob a trava da empresa).
--   * DEPOIS DE FECHADO, nenhum movimento com data naquele mes ou antes dele entra (gatilho BEFORE INSERT em estoque_movimento): nota, ajuste,
--     baixa, estorno e pendencia resolvida, por qualquer caminho. A recusa e 22023 com o texto 'mes fechado: ...' (as rotas ja traduzem 22023).
--   * REABRIR so o ULTIMO mes fechado (reabrir um do meio mudaria o saldo de abertura do seguinte, que continua fechado), so por administrador
--     da empresa (ou super admin), com o motivo. Nada e apagado: a linha ganha reaberto_em/por/motivo, e o proximo fechamento e uma linha nova.
--   * A CONFIGURACAO DO ARQUIVO (perfil, leiaute do Bloco K, contador, inventario, municipio) e uma linha por empresa, toda nula ate o
--     preenchimento: o gerador recusa com o nome do campo, nunca preenche com padrao (faltou-dado-recusa-nomeada, ausente-vs-falso).
--   * O TIPO DO ITEM (0200, TIPO_ITEM) mora numa tabela ao lado do item (estoque_item_fiscal), para nao mudar a forma da estoque_item.
--   * O HISTORICO DAS GERACOES guarda quem, quando, o competencia, a versao do leiaute, o sha256 e a contagem por registro. Imutavel.
--
-- AS TABELAS (todas com tenant_id, RLS ligada, so SELECT do tenant ou do super admin; nada a anon/authenticated; escrita so pelo service_role):
--   estoque_fechamento        um fechamento (competencia = 1o dia do mes), quem/quando; reaberto_em/por/motivo.   service_role: SELECT, INSERT
--   estoque_fechamento_saldo  o saldo congelado de cada item: quantidade, valor, custo unitario.                  service_role: SELECT, INSERT
--   estoque_item_fiscal       o TIPO_ITEM do 0200 de cada item do estoque.                                       service_role: SELECT, INSERT, UPDATE
--   sped_configuracao         a configuracao do arquivo, uma linha por empresa.                                 service_role: SELECT, INSERT, UPDATE
--   sped_geracao              o historico das geracoes (quem, quando, sha256, contagem).                        service_role: SELECT, INSERT
--   (a reabertura e o UPDATE que a funcao faz como INVOKER: o service_role ganha UPDATE SO nas tres colunas reaberto_* da estoque_fechamento)
--
-- AS FUNCOES (plpgsql, SECURITY INVOKER, search_path fixo, EXECUTE so do service_role; a MESMA trava de aviso por empresa do estoque):
--   estoque_fechar_mes(tenant, por, competencia, movimentos, saldos jsonb)   confere e grava o fechamento e os saldos.
--   estoque_reabrir_mes(tenant, por, competencia, motivo)                    so o ultimo fechado, so administrador, com motivo.
--   e o gatilho estoque_movimento_mes_fechado (funcao estoque_recusar_mes_fechado, INVOKER, ninguem a executa por RPC).
--
-- GUARDA (aborta, nada e alterado): falta a estoque_item, a estoque_movimento, a users ou as funcoes de RLS; alguma tabela nova ja existe com
-- outra forma. VERIFICACAO (aborta): a forma das cinco tabelas, RLS, a politica unica, nada a anon/authenticated, os privilegios exatos do
-- service_role, as FKs compostas com o tenant, o gatilho, e as tres funcoes sem EXECUTE de anon/authenticated.

BEGIN;

DO $guarda$
DECLARE v_falta text; v_t text; v_forma text;
  v_esperado jsonb := '{
    "estoque_fechamento": "competencia date, created_at timestamp with time zone, fechado_em timestamp with time zone, fechado_por uuid, id uuid, movimentos integer, reaberto_em timestamp with time zone, reaberto_motivo text, reaberto_por uuid, tenant_id uuid",
    "estoque_fechamento_saldo": "custo_unitario numeric, fechamento_id uuid, id uuid, item_id uuid, quantidade numeric, tenant_id uuid, valor numeric",
    "estoque_item_fiscal": "atualizado_por uuid, item_id uuid, tenant_id uuid, tipo_item text, updated_at timestamp with time zone",
    "sped_configuracao": "atualizado_por uuid, clas_estab_ind text, cod_mun text, conta_contabil_estoque text, contador_bairro text, contador_cep text, contador_cnpj text, contador_cod_mun text, contador_compl text, contador_cpf text, contador_crc text, contador_email text, contador_end text, contador_fone text, contador_nome text, contador_num text, fantasia text, ind_ativ text, inscricao_municipal text, inventario_mes integer, inventario_motivo text, leiaute_bloco_k text, perfil text, tenant_id uuid, updated_at timestamp with time zone",
    "sped_geracao": "bytes integer, cod_ver text, competencia date, contagem jsonb, gerado_em timestamp with time zone, gerado_por uuid, id uuid, linhas integer, sha256 text, tenant_id uuid"
  }';
BEGIN
  SELECT string_agg(t, ', ') INTO v_falta
    FROM unnest(ARRAY['public.tenants', 'public.users', 'public.estoque_item', 'public.estoque_movimento']) t WHERE to_regclass(t) IS NULL;
  IF v_falta IS NULL THEN
    SELECT string_agg(f, ', ') INTO v_falta FROM unnest(ARRAY['public.get_auth_tenant_id()', 'public.is_super_admin()']) f WHERE to_regprocedure(f) IS NULL;
  END IF;
  IF v_falta IS NULL AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'estoque_item_id_tenant') THEN
    v_falta := 'a UNIQUE estoque_item_id_tenant (a 20261228000001)';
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

-- 1. O fechamento do mes
CREATE TABLE IF NOT EXISTS public.estoque_fechamento (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  competencia date NOT NULL CONSTRAINT estoque_fechamento_competencia_dia_1 CHECK (extract(day FROM competencia) = 1),
  movimentos integer NOT NULL CONSTRAINT estoque_fechamento_movimentos_nao_negativo CHECK (movimentos >= 0),
  fechado_em timestamptz NOT NULL DEFAULT now(),
  fechado_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  reaberto_em timestamptz,
  reaberto_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  reaberto_motivo text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT estoque_fechamento_reabertura_completa CHECK ((reaberto_em IS NULL) = (reaberto_motivo IS NULL)
    AND (reaberto_motivo IS NULL OR char_length(btrim(reaberto_motivo)) BETWEEN 5 AND 500)),
  CONSTRAINT estoque_fechamento_id_tenant UNIQUE (id, tenant_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS estoque_fechamento_um_ativo ON public.estoque_fechamento (tenant_id, competencia) WHERE reaberto_em IS NULL;

-- 2. O saldo congelado de cada item
CREATE TABLE IF NOT EXISTS public.estoque_fechamento_saldo (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  fechamento_id uuid NOT NULL,
  item_id uuid NOT NULL,
  quantidade numeric NOT NULL,
  valor numeric NOT NULL,
  custo_unitario numeric,
  CONSTRAINT estoque_fechamento_saldo_um_por_item UNIQUE (fechamento_id, item_id),
  CONSTRAINT estoque_fechamento_saldo_fechamento FOREIGN KEY (fechamento_id, tenant_id) REFERENCES public.estoque_fechamento(id, tenant_id),
  CONSTRAINT estoque_fechamento_saldo_item FOREIGN KEY (item_id, tenant_id) REFERENCES public.estoque_item(id, tenant_id)
);

-- 3. O tipo do item (0200, TIPO_ITEM: Guia Pratico EFD ICMS/IPI 3.2.5, valores validos 00 a 10 e 99)
CREATE TABLE IF NOT EXISTS public.estoque_item_fiscal (
  item_id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  tipo_item text NOT NULL CONSTRAINT estoque_item_fiscal_tipo_lista CHECK (tipo_item IN ('00', '01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '99')),
  atualizado_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT estoque_item_fiscal_item FOREIGN KEY (item_id, tenant_id) REFERENCES public.estoque_item(id, tenant_id)
);

-- 4. A configuracao do arquivo (uma linha por empresa; tudo nulo ate preencher)
CREATE TABLE IF NOT EXISTS public.sped_configuracao (
  tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  perfil text CONSTRAINT sped_configuracao_perfil_lista CHECK (perfil IS NULL OR perfil IN ('A', 'B', 'C')),
  leiaute_bloco_k text CONSTRAINT sped_configuracao_leiaute_lista CHECK (leiaute_bloco_k IS NULL OR leiaute_bloco_k IN ('0', '1', '2', 'SEM_BLOCO_K')),
  ind_ativ text CONSTRAINT sped_configuracao_ind_ativ_lista CHECK (ind_ativ IS NULL OR ind_ativ IN ('0', '1')),
  clas_estab_ind text CONSTRAINT sped_configuracao_clas_lista CHECK (clas_estab_ind IS NULL OR clas_estab_ind ~ '^0[0-9]$'),
  cod_mun text CONSTRAINT sped_configuracao_cod_mun_forma CHECK (cod_mun IS NULL OR cod_mun ~ '^[0-9]{7}$'),
  fantasia text CONSTRAINT sped_configuracao_fantasia_forma CHECK (fantasia IS NULL OR char_length(btrim(fantasia)) BETWEEN 1 AND 60),
  inscricao_municipal text CONSTRAINT sped_configuracao_im_forma CHECK (inscricao_municipal IS NULL OR char_length(btrim(inscricao_municipal)) BETWEEN 1 AND 30),
  contador_nome text CONSTRAINT sped_configuracao_contador_nome_forma CHECK (contador_nome IS NULL OR char_length(btrim(contador_nome)) BETWEEN 1 AND 100),
  contador_cpf text CONSTRAINT sped_configuracao_contador_cpf_forma CHECK (contador_cpf IS NULL OR contador_cpf ~ '^[0-9]{11}$'),
  contador_crc text CONSTRAINT sped_configuracao_contador_crc_forma CHECK (contador_crc IS NULL OR char_length(btrim(contador_crc)) BETWEEN 1 AND 15),
  contador_cnpj text CONSTRAINT sped_configuracao_contador_cnpj_forma CHECK (contador_cnpj IS NULL OR contador_cnpj ~ '^[0-9]{14}$'),
  contador_cep text CONSTRAINT sped_configuracao_contador_cep_forma CHECK (contador_cep IS NULL OR contador_cep ~ '^[0-9]{8}$'),
  contador_end text CONSTRAINT sped_configuracao_contador_end_forma CHECK (contador_end IS NULL OR char_length(contador_end) <= 60),
  contador_num text CONSTRAINT sped_configuracao_contador_num_forma CHECK (contador_num IS NULL OR char_length(contador_num) <= 10),
  contador_compl text CONSTRAINT sped_configuracao_contador_compl_forma CHECK (contador_compl IS NULL OR char_length(contador_compl) <= 60),
  contador_bairro text CONSTRAINT sped_configuracao_contador_bairro_forma CHECK (contador_bairro IS NULL OR char_length(contador_bairro) <= 60),
  contador_fone text CONSTRAINT sped_configuracao_contador_fone_forma CHECK (contador_fone IS NULL OR contador_fone ~ '^[0-9]{10,11}$'),
  contador_email text CONSTRAINT sped_configuracao_contador_email_forma CHECK (contador_email IS NULL OR (char_length(contador_email) <= 120 AND contador_email ~ '^[^@| ]+@[^@| ]+$')),
  contador_cod_mun text CONSTRAINT sped_configuracao_contador_cod_mun_forma CHECK (contador_cod_mun IS NULL OR contador_cod_mun ~ '^[0-9]{7}$'),
  inventario_mes integer CONSTRAINT sped_configuracao_inventario_mes_faixa CHECK (inventario_mes IS NULL OR inventario_mes BETWEEN 1 AND 12),
  inventario_motivo text CONSTRAINT sped_configuracao_inventario_motivo_lista CHECK (inventario_motivo IS NULL OR inventario_motivo IN ('01', '02', '03', '04', '05', '06')),
  conta_contabil_estoque text CONSTRAINT sped_configuracao_conta_forma CHECK (conta_contabil_estoque IS NULL OR char_length(btrim(conta_contabil_estoque)) BETWEEN 1 AND 60),
  atualizado_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 5. O historico das geracoes
CREATE TABLE IF NOT EXISTS public.sped_geracao (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  competencia date NOT NULL CONSTRAINT sped_geracao_competencia_dia_1 CHECK (extract(day FROM competencia) = 1),
  cod_ver text NOT NULL CONSTRAINT sped_geracao_cod_ver_forma CHECK (cod_ver ~ '^[0-9]{3}$'),
  sha256 text NOT NULL CONSTRAINT sped_geracao_sha_forma CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  linhas integer NOT NULL CONSTRAINT sped_geracao_linhas_positivas CHECK (linhas > 0),
  bytes integer NOT NULL CONSTRAINT sped_geracao_bytes_positivos CHECK (bytes > 0),
  contagem jsonb NOT NULL CONSTRAINT sped_geracao_contagem_objeto CHECK (jsonb_typeof(contagem) = 'object'),
  gerado_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  gerado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sped_geracao_por_competencia ON public.sped_geracao (tenant_id, competencia, gerado_em DESC);

COMMENT ON TABLE public.estoque_fechamento IS
  'O fechamento do mês do estoque (dono do produto, 28 e 29/12/2026): congela o saldo de cada item no último dia (base do K200 e do H010) e bloqueia movimento com data naquele mês ou antes. Reabrir: só o último, só administrador, com motivo; nada é apagado.';
COMMENT ON TABLE public.estoque_fechamento_saldo IS
  'O saldo de cada item no último dia do mês fechado: a quantidade conferida pelo banco (soma dos movimentos) e o valor do PEPS reproduzido na leitura. Fato histórico, imutável.';
COMMENT ON TABLE public.sped_configuracao IS
  'A configuração do arquivo EFD ICMS/IPI da empresa. Campo nulo = não informado: o gerador recusa com o nome do campo, nunca preenche com padrão.';
COMMENT ON TABLE public.sped_geracao IS
  'O histórico das gerações do arquivo EFD ICMS/IPI: quem, quando, a competência, a versão do leiaute, o sha256 do arquivo (ISO-8859-1) e a contagem por registro.';

-- RLS e privilegios das cinco tabelas
DO $acesso$
DECLARE v_t text;
BEGIN
  FOREACH v_t IN ARRAY ARRAY['estoque_fechamento', 'estoque_fechamento_saldo', 'estoque_item_fiscal', 'sped_configuracao', 'sped_geracao'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_t);
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = v_t AND policyname = v_t || '_select_tenant') THEN
      EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT USING (tenant_id = public.get_auth_tenant_id() OR public.is_super_admin())', v_t || '_select_tenant', v_t);
    END IF;
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', v_t);
    EXECUTE format('REVOKE ALL ON public.%I FROM service_role', v_t);
    IF v_t IN ('estoque_item_fiscal', 'sped_configuracao') THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.%I TO service_role', v_t);
    ELSE
      EXECUTE format('GRANT SELECT, INSERT ON public.%I TO service_role', v_t);
    END IF;
  END LOOP;
  -- a reabertura: so as tres colunas reaberto_* (o competencia, os saldos e quem fechou nunca mudam)
  GRANT UPDATE (reaberto_em, reaberto_por, reaberto_motivo) ON public.estoque_fechamento TO service_role;
END
$acesso$;

-- AS FUNCOES ------------------------------------------------------------------------------------------------------------------------------------

-- O gatilho: movimento com data num mes fechado (ou antes do ultimo fechado) nao entra, por nenhum caminho.
CREATE OR REPLACE FUNCTION public.estoque_recusar_mes_fechado()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $fn$
DECLARE v_comp date;
BEGIN
  SELECT max(competencia) INTO v_comp FROM estoque_fechamento
   WHERE tenant_id = NEW.tenant_id AND reaberto_em IS NULL AND competencia >= date_trunc('month', NEW.data)::date;
  IF v_comp IS NOT NULL THEN
    RAISE EXCEPTION 'mes fechado: o movimento de % cai no estoque fechado ate %; reabra o mes (administrador, com o motivo) antes de lancar',
      to_char(NEW.data, 'DD/MM/YYYY'), to_char((v_comp + interval '1 month' - interval '1 day')::date, 'DD/MM/YYYY') USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END
$fn$;
CREATE OR REPLACE TRIGGER estoque_movimento_mes_fechado BEFORE INSERT ON public.estoque_movimento
  FOR EACH ROW EXECUTE FUNCTION public.estoque_recusar_mes_fechado();

-- O fechamento: a quantidade de cada item e conferida contra a soma dos movimentos; o valor vem do PEPS do servidor.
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
  SELECT count(*) INTO v_contagem FROM estoque_movimento WHERE tenant_id = p_tenant AND data <= v_fim;
  IF v_contagem <> p_movimentos THEN
    RAISE EXCEPTION 'o estoque mudou durante o fechamento (% movimentos ate %, a leitura tinha %): feche de novo', v_contagem, to_char(v_fim, 'DD/MM/YYYY'), p_movimentos USING ERRCODE = '40001';
  END IF;
  -- a quantidade de cada item no ultimo dia, pela soma dos fatos; o saldo enviado tem de bater item a item (e nenhum pode faltar ou sobrar)
  WITH banco AS (
    SELECT item_id, sum(CASE WHEN tipo IN ('ENTRADA', 'AJUSTE_ENTRADA', 'ESTORNO') THEN quantidade ELSE -quantidade END) AS q
      FROM estoque_movimento WHERE tenant_id = p_tenant AND data <= v_fim GROUP BY item_id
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

-- A reabertura: so o ultimo mes fechado, so administrador da empresa (ou super admin), com o motivo.
CREATE OR REPLACE FUNCTION public.estoque_reabrir_mes(p_tenant uuid, p_por uuid, p_competencia date, p_motivo text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $fn$
DECLARE v_fech uuid; v_ultimo date;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('estoque:' || p_tenant::text, 0));
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = p_por AND ((tenant_id = p_tenant AND role IN ('admin', 'super_admin')) OR is_super_admin IS TRUE)) THEN
    RAISE EXCEPTION 'sem permissao: so o administrador da empresa reabre um mes fechado' USING ERRCODE = '42501';
  END IF;
  IF p_motivo IS NULL OR char_length(btrim(p_motivo)) < 5 THEN
    RAISE EXCEPTION 'informe o motivo da reabertura (pelo menos 5 letras)' USING ERRCODE = '22023';
  END IF;
  SELECT id INTO v_fech FROM estoque_fechamento WHERE tenant_id = p_tenant AND competencia = p_competencia AND reaberto_em IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'o mes % nao esta fechado', to_char(p_competencia, 'MM/YYYY') USING ERRCODE = '22023'; END IF;
  SELECT max(competencia) INTO v_ultimo FROM estoque_fechamento WHERE tenant_id = p_tenant AND reaberto_em IS NULL;
  IF v_ultimo > p_competencia THEN
    RAISE EXCEPTION 'reabra antes %: so o ultimo mes fechado se reabre (o saldo de % abre o mes seguinte)', to_char(v_ultimo, 'MM/YYYY'), to_char(p_competencia, 'MM/YYYY') USING ERRCODE = '22023';
  END IF;
  UPDATE estoque_fechamento SET reaberto_em = now(), reaberto_por = p_por, reaberto_motivo = btrim(p_motivo) WHERE id = v_fech;
  RETURN jsonb_build_object('fechamento_id', v_fech, 'reaberto', true);
END
$fn$;

DO $execute$
DECLARE v_f text;
BEGIN
  FOREACH v_f IN ARRAY ARRAY[
    'public.estoque_recusar_mes_fechado()',
    'public.estoque_fechar_mes(uuid, uuid, date, integer, jsonb)',
    'public.estoque_reabrir_mes(uuid, uuid, date, text)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_f);
  END LOOP;
  GRANT EXECUTE ON FUNCTION public.estoque_fechar_mes(uuid, uuid, date, integer, jsonb) TO service_role;
  GRANT EXECUTE ON FUNCTION public.estoque_reabrir_mes(uuid, uuid, date, text) TO service_role;
  REVOKE ALL ON FUNCTION public.estoque_recusar_mes_fechado() FROM service_role;
END
$execute$;

DO $verifica$
DECLARE v_t text; v_txt text; v_f text;
  v_esperado jsonb := '{
    "estoque_fechamento": "competencia date, created_at timestamp with time zone, fechado_em timestamp with time zone, fechado_por uuid, id uuid, movimentos integer, reaberto_em timestamp with time zone, reaberto_motivo text, reaberto_por uuid, tenant_id uuid",
    "estoque_fechamento_saldo": "custo_unitario numeric, fechamento_id uuid, id uuid, item_id uuid, quantidade numeric, tenant_id uuid, valor numeric",
    "estoque_item_fiscal": "atualizado_por uuid, item_id uuid, tenant_id uuid, tipo_item text, updated_at timestamp with time zone",
    "sped_configuracao": "atualizado_por uuid, clas_estab_ind text, cod_mun text, conta_contabil_estoque text, contador_bairro text, contador_cep text, contador_cnpj text, contador_cod_mun text, contador_compl text, contador_cpf text, contador_crc text, contador_email text, contador_end text, contador_fone text, contador_nome text, contador_num text, fantasia text, ind_ativ text, inscricao_municipal text, inventario_mes integer, inventario_motivo text, leiaute_bloco_k text, perfil text, tenant_id uuid, updated_at timestamp with time zone",
    "sped_geracao": "bytes integer, cod_ver text, competencia date, contagem jsonb, gerado_em timestamp with time zone, gerado_por uuid, id uuid, linhas integer, sha256 text, tenant_id uuid"
  }';
  v_privilegios jsonb := '{"estoque_item_fiscal": "INSERT, SELECT, UPDATE", "sped_configuracao": "INSERT, SELECT, UPDATE"}';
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
  -- a reabertura so mexe nas tres colunas reaberto_*
  SELECT string_agg(column_name, ', ' ORDER BY column_name) INTO v_txt FROM information_schema.column_privileges
   WHERE table_schema = 'public' AND table_name = 'estoque_fechamento' AND grantee = 'service_role' AND privilege_type = 'UPDATE';
  IF v_txt IS DISTINCT FROM 'reaberto_em, reaberto_motivo, reaberto_por' THEN
    RAISE EXCEPTION 'verificacao 6: o UPDATE do service_role na estoque_fechamento vale para % (esperado so reaberto_em, reaberto_motivo, reaberto_por).', v_txt;
  END IF;
  SELECT count(*) INTO v_txt FROM pg_constraint
   WHERE contype = 'f' AND array_length(conkey, 1) = 2 AND conname IN ('estoque_fechamento_saldo_fechamento', 'estoque_fechamento_saldo_item', 'estoque_item_fiscal_item');
  IF v_txt::int <> 3 THEN RAISE EXCEPTION 'verificacao 7: as FKs compostas com o tenant sao % (esperadas 3).', v_txt; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'estoque_fechamento_um_ativo'
                  AND indexdef LIKE '%UNIQUE%(tenant_id, competencia) WHERE (reaberto_em IS NULL)%') THEN
    RAISE EXCEPTION 'verificacao 8: falta o indice unico parcial estoque_fechamento_um_ativo (um fechamento ativo por mes).';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'estoque_movimento_mes_fechado' AND tgrelid = 'public.estoque_movimento'::regclass
                  AND tgfoid = 'public.estoque_recusar_mes_fechado()'::regprocedure AND tgenabled = 'O') THEN
    RAISE EXCEPTION 'verificacao 9: falta o gatilho estoque_movimento_mes_fechado (o mes fechado nao estaria bloqueado).';
  END IF;
  FOREACH v_f IN ARRAY ARRAY['public.estoque_fechar_mes(uuid, uuid, date, integer, jsonb)', 'public.estoque_reabrir_mes(uuid, uuid, date, text)'] LOOP
    IF to_regprocedure(v_f) IS NULL THEN RAISE EXCEPTION 'verificacao 10: falta a funcao %.', v_f; END IF;
    IF has_function_privilege('anon', v_f, 'EXECUTE') OR has_function_privilege('authenticated', v_f, 'EXECUTE')
       OR NOT has_function_privilege('service_role', v_f, 'EXECUTE') THEN
      RAISE EXCEPTION 'verificacao 11: a % nao e so do service_role.', v_f;
    END IF;
    IF (SELECT prosecdef FROM pg_proc WHERE oid = to_regprocedure(v_f)) THEN
      RAISE EXCEPTION 'verificacao 12: a % e SECURITY DEFINER (esperado INVOKER: quem chama e o service_role).', v_f;
    END IF;
  END LOOP;
  IF has_function_privilege('anon', 'public.estoque_recusar_mes_fechado()', 'EXECUTE') OR has_function_privilege('authenticated', 'public.estoque_recusar_mes_fechado()', 'EXECUTE') THEN
    RAISE EXCEPTION 'verificacao 13: a funcao do gatilho esta aberta por RPC.';
  END IF;
  RAISE NOTICE 'fechamento do mes e SPED: cinco tabelas, o gatilho e duas funcoes conferidos; % fechamento(s).', (SELECT count(*) FROM public.estoque_fechamento);
END
$verifica$;

NOTIFY pgrst, 'reload schema';

COMMIT;
