-- 20261230000100_apuracao_e_saidas_do_sped.sql
--
-- A APURACAO DO ICMS E DO IPI (BLOCO E), A DECLARACAO DO BLOCO 1 (1010) E AS NOTAS DE SAIDA NO ARQUIVO EFD ICMS/IPI (dono do produto,
-- 30/12/2026: "Resolva esses erros que voce me apresentou, da apuracao, da declaracao."). O PVA 6.2.1 apontava, em todo arquivo do #646:
-- "Contribuinte de IPI deve apresentar registros E500 e registros filhos" (E500), "Registro filho obrigatorio nao foi informado" (E100 e 1010).
--
-- ==> NAO GRAVA DADO DE CONTA. So estrutura: duas tabelas vazias, colunas NULAS novas em duas tabelas, tres funcoes de gatilho e quatro
--     gatilhos nas tabelas novas. Nenhum UPDATE ou INSERT de dado, nada apagado (sem DROP, sem DELETE). Nenhuma coluna existente muda.
-- ==> PRESSUPOE A 20261229000100 (sped_configuracao e sped_geracao). Sem esta migracao, as rotas novas do SPED respondem 409 com o aviso
--     nomeado e a geracao do arquivo responde 409 (a leitura das colunas novas falha como estrutura ausente), nunca 500.
--
-- O DESENHO:
--   * AS NOTAS DE SAIDA (sped_nota_saida): o XML da NF-e emitida pela PROPRIA EMPRESA em outro emissor, importado em Fiscal > SPED. Uma linha
--     por nota (UNIQUE tenant + chave: a mesma chave nao entra duas vezes). A guarda e a da nota_fiscal_xml (20261229000002): o banco
--     recalcula o sha256 do conteudo e o tamanho (ate 1 MB), e o arquivo e IMUTAVEL (nem UPDATE nem DELETE; so a exclusao da empresa inteira,
--     em cascata). NAO e a propria nota_fiscal_xml porque as CHECKs dela fixam os dois donos possiveis (a nota do estoque ou o documento da
--     conta) e a lista da origem: acrescentar um terceiro exigiria ALTER TABLE ... DROP CONSTRAINT, que e do dono do produto (AUTORIZADO-PO).
--     O gatilho confere, no banco, que o CNPJ da chave (posicoes 7 a 20) e o da empresa (tenants.cnpj_cpf): nota de outro emitente nao entra
--     por nenhum caminho. A competencia e o mes da emissao (CHECK).
--   * A DECLARACAO "NAO HOUVE SAIDAS NESTE MES" (sped_declaracao_sem_saidas): quem e quando. Desfazer nao apaga: grava desfeito_em/por (o
--     service_role so tem UPDATE nessas duas colunas). Uma declaracao ativa por mes (indice unico parcial). Os gatilhos das duas tabelas, sob
--     a mesma trava por empresa e mes, recusam a nota num mes declarado sem saidas e a declaracao num mes que ja tem nota.
--   * A CONFIGURACAO ganha, todas NULAS (sem padrao: o gerador recusa com o nome enquanto nao respondidas):
--       - as 13 respostas S/N do 1010 (Guia Pratico 3.2.5, pags. 289 e 290): ind_exp ... ind_rest_ressarc_compl_icms;
--       - o primeiro mes apurado pelo sistema e os saldos credores de ICMS e de IPI transportados para ele (zero so se o usuario digitar zero);
--       - o codigo de receita do ICMS na UF e o dia do vencimento no mes seguinte (o E116, so quando ha ICMS a recolher).
--   * O HISTORICO DAS GERACOES ganha o saldo credor a transportar do ICMS (E110 campo 14) e do IPI (E520 VL_SC_IPI): o saldo anterior do mes
--     seguinte vem da ultima geracao do mes anterior. Geracoes antigas ficam nulas (nada e inventado; o mes seguinte pede gerar de novo).
--
-- AS TABELAS NOVAS (tenant_id, RLS ligada, so SELECT do tenant ou do super admin; nada a anon/authenticated; escrita so pelo service_role):
--   sped_nota_saida              o XML da NF-e de saida da empresa.                         service_role: SELECT, INSERT
--   sped_declaracao_sem_saidas   a declaracao do mes sem saidas, quem/quando e o desfazer.  service_role: SELECT, INSERT, UPDATE (desfeito_em, desfeito_por)
--
-- GUARDA (aborta, nada e alterado): falta a sped_configuracao, a sped_geracao, a tenants, a users ou as funcoes de RLS; uma tabela nova ja
-- existe com outra forma; uma coluna nova ja existe com outro tipo.
-- VERIFICACAO (aborta): a forma das tabelas novas e das colunas novas, RLS, a politica unica, nada a anon/authenticated, os privilegios exatos
-- do service_role, o UNIQUE da chave, o indice da declaracao ativa, os quatro gatilhos, as funcoes de gatilho fechadas, e as tabelas vazias.

BEGIN;

DO $guarda$
DECLARE v_falta text; v_t text; v_forma text;
  v_esperado jsonb := '{
    "sped_nota_saida": "bytes integer, chave text, competencia date, conteudo text, created_at timestamp with time zone, criado_por uuid, emitida_em date, id uuid, numero text, serie text, sha256 text, tenant_id uuid, valor_total numeric",
    "sped_declaracao_sem_saidas": "competencia date, declarado_em timestamp with time zone, declarado_por uuid, desfeito_em timestamp with time zone, desfeito_por uuid, id uuid, tenant_id uuid"
  }';
BEGIN
  SELECT string_agg(t, ', ') INTO v_falta
    FROM unnest(ARRAY['public.tenants', 'public.users', 'public.sped_configuracao', 'public.sped_geracao']) t WHERE to_regclass(t) IS NULL;
  IF v_falta IS NULL THEN
    SELECT string_agg(f, ', ') INTO v_falta FROM unnest(ARRAY['public.get_auth_tenant_id()', 'public.is_super_admin()']) f WHERE to_regprocedure(f) IS NULL;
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
  SELECT string_agg(table_name || '.' || column_name || ' ' || data_type, ', ') INTO v_forma FROM information_schema.columns
   WHERE table_schema = 'public' AND (
         (table_name = 'sped_configuracao' AND ((column_name LIKE 'ind\_%' AND column_name <> 'ind_ativ' AND data_type <> 'text')
            OR (column_name = 'saldo_inicial_competencia' AND data_type <> 'date')
            OR (column_name IN ('icms_saldo_credor_inicial', 'ipi_saldo_credor_inicial') AND data_type <> 'numeric')
            OR (column_name = 'icms_cod_receita' AND data_type <> 'text') OR (column_name = 'icms_dia_vencimento' AND data_type <> 'integer')))
      OR (table_name = 'sped_geracao' AND column_name IN ('icms_saldo_credor_transportar', 'ipi_saldo_credor_transportar') AND data_type <> 'numeric'));
  IF v_forma IS NOT NULL THEN RAISE EXCEPTION 'guarda: coluna nova ja existe com outro tipo (%). Nada foi alterado.', v_forma; END IF;
END
$guarda$;

-- 1. As NF-e de saida da empresa (o XML guardado)
CREATE TABLE IF NOT EXISTS public.sped_nota_saida (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  chave text NOT NULL CONSTRAINT sped_nota_saida_chave_forma CHECK (chave ~ '^[0-9]{44}$' AND substr(chave, 21, 2) = '55'),
  numero text NOT NULL CONSTRAINT sped_nota_saida_numero_forma CHECK (numero ~ '^[0-9]{1,9}$'),
  serie text NOT NULL CONSTRAINT sped_nota_saida_serie_forma CHECK (serie ~ '^[0-9]{1,3}$'),
  emitida_em date NOT NULL,
  competencia date NOT NULL,
  valor_total numeric,
  sha256 text NOT NULL CONSTRAINT sped_nota_saida_sha256_forma CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  conteudo text NOT NULL,
  bytes integer NOT NULL,
  criado_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sped_nota_saida_competencia_da_emissao CHECK (competencia = date_trunc('month', emitida_em)::date),
  CONSTRAINT sped_nota_saida_hash_confere CHECK (sha256 = encode(sha256(convert_to(conteudo, 'UTF8')), 'hex')),
  CONSTRAINT sped_nota_saida_tamanho CHECK (bytes = octet_length(convert_to(conteudo, 'UTF8')) AND bytes BETWEEN 1 AND 1048576),
  CONSTRAINT sped_nota_saida_uma_por_chave UNIQUE (tenant_id, chave)
);
CREATE INDEX IF NOT EXISTS sped_nota_saida_por_competencia ON public.sped_nota_saida (tenant_id, competencia);

-- 2. A declaracao "Nao houve saidas neste mes"
CREATE TABLE IF NOT EXISTS public.sped_declaracao_sem_saidas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  competencia date NOT NULL CONSTRAINT sped_declaracao_sem_saidas_dia_1 CHECK (extract(day FROM competencia) = 1),
  declarado_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  declarado_em timestamptz NOT NULL DEFAULT now(),
  desfeito_em timestamptz,
  desfeito_por uuid REFERENCES public.users(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS sped_declaracao_sem_saidas_uma_ativa ON public.sped_declaracao_sem_saidas (tenant_id, competencia) WHERE desfeito_em IS NULL;

COMMENT ON TABLE public.sped_nota_saida IS
  'O XML de cada NF-e de saída emitida pela própria empresa em outro emissor e importada em Fiscal › SPED (dono do produto, 30/12/2026): o C100/C190 de saída e a apuração do Bloco E. O sha256 e o tamanho são conferidos pelo banco; o CNPJ da chave é o da empresa (gatilho). Imutável: não se altera nem se apaga (só a exclusão da empresa inteira, em cascata).';
COMMENT ON TABLE public.sped_declaracao_sem_saidas IS
  'A declaração "Não houve saídas neste mês" (quem e quando). Desfazer grava desfeito_em/por; nada é apagado. Uma ativa por mês; recusada se o mês tem nota de saída.';

-- 3. A configuracao: as respostas do 1010, o saldo inicial e o recolhimento do ICMS (todas nulas: sem padrao)
ALTER TABLE public.sped_configuracao
  ADD COLUMN IF NOT EXISTS ind_exp text CONSTRAINT sped_configuracao_ind_exp_sn CHECK (ind_exp IN ('S', 'N')),
  ADD COLUMN IF NOT EXISTS ind_ccrf text CONSTRAINT sped_configuracao_ind_ccrf_sn CHECK (ind_ccrf IN ('S', 'N')),
  ADD COLUMN IF NOT EXISTS ind_comb text CONSTRAINT sped_configuracao_ind_comb_sn CHECK (ind_comb IN ('S', 'N')),
  ADD COLUMN IF NOT EXISTS ind_usina text CONSTRAINT sped_configuracao_ind_usina_sn CHECK (ind_usina IN ('S', 'N')),
  ADD COLUMN IF NOT EXISTS ind_va text CONSTRAINT sped_configuracao_ind_va_sn CHECK (ind_va IN ('S', 'N')),
  ADD COLUMN IF NOT EXISTS ind_ee text CONSTRAINT sped_configuracao_ind_ee_sn CHECK (ind_ee IN ('S', 'N')),
  ADD COLUMN IF NOT EXISTS ind_cart text CONSTRAINT sped_configuracao_ind_cart_sn CHECK (ind_cart IN ('S', 'N')),
  ADD COLUMN IF NOT EXISTS ind_form text CONSTRAINT sped_configuracao_ind_form_sn CHECK (ind_form IN ('S', 'N')),
  ADD COLUMN IF NOT EXISTS ind_aer text CONSTRAINT sped_configuracao_ind_aer_sn CHECK (ind_aer IN ('S', 'N')),
  ADD COLUMN IF NOT EXISTS ind_giaf1 text CONSTRAINT sped_configuracao_ind_giaf1_sn CHECK (ind_giaf1 IN ('S', 'N')),
  ADD COLUMN IF NOT EXISTS ind_giaf3 text CONSTRAINT sped_configuracao_ind_giaf3_sn CHECK (ind_giaf3 IN ('S', 'N')),
  ADD COLUMN IF NOT EXISTS ind_giaf4 text CONSTRAINT sped_configuracao_ind_giaf4_sn CHECK (ind_giaf4 IN ('S', 'N')),
  ADD COLUMN IF NOT EXISTS ind_rest_ressarc_compl_icms text CONSTRAINT sped_configuracao_ind_rest_sn CHECK (ind_rest_ressarc_compl_icms IN ('S', 'N')),
  ADD COLUMN IF NOT EXISTS saldo_inicial_competencia date CONSTRAINT sped_configuracao_saldo_inicial_dia_1 CHECK (extract(day FROM saldo_inicial_competencia) = 1),
  ADD COLUMN IF NOT EXISTS icms_saldo_credor_inicial numeric CONSTRAINT sped_configuracao_icms_saldo_nao_negativo CHECK (icms_saldo_credor_inicial >= 0),
  ADD COLUMN IF NOT EXISTS ipi_saldo_credor_inicial numeric CONSTRAINT sped_configuracao_ipi_saldo_nao_negativo CHECK (ipi_saldo_credor_inicial >= 0),
  ADD COLUMN IF NOT EXISTS icms_cod_receita text CONSTRAINT sped_configuracao_icms_cod_receita_forma CHECK (icms_cod_receita ~ '^[0-9A-Za-z.\-]{1,20}$'),
  ADD COLUMN IF NOT EXISTS icms_dia_vencimento integer CONSTRAINT sped_configuracao_icms_dia_vencimento_faixa CHECK (icms_dia_vencimento BETWEEN 1 AND 31);

-- 4. O historico: o saldo credor a transportar de cada geracao
ALTER TABLE public.sped_geracao
  ADD COLUMN IF NOT EXISTS icms_saldo_credor_transportar numeric CONSTRAINT sped_geracao_icms_transportar_nao_negativo CHECK (icms_saldo_credor_transportar >= 0),
  ADD COLUMN IF NOT EXISTS ipi_saldo_credor_transportar numeric CONSTRAINT sped_geracao_ipi_transportar_nao_negativo CHECK (ipi_saldo_credor_transportar >= 0);

-- RLS e privilegios das duas tabelas novas
DO $acesso$
DECLARE v_t text;
BEGIN
  FOREACH v_t IN ARRAY ARRAY['sped_nota_saida', 'sped_declaracao_sem_saidas'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_t);
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = v_t AND policyname = v_t || '_select_tenant') THEN
      EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT USING (tenant_id = public.get_auth_tenant_id() OR public.is_super_admin())', v_t || '_select_tenant', v_t);
    END IF;
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', v_t);
    EXECUTE format('REVOKE ALL ON public.%I FROM service_role', v_t);
    EXECUTE format('GRANT SELECT, INSERT ON public.%I TO service_role', v_t);
  END LOOP;
  GRANT UPDATE (desfeito_em, desfeito_por) ON public.sped_declaracao_sem_saidas TO service_role;
END
$acesso$;

-- AS FUNCOES DE GATILHO -------------------------------------------------------------------------------------------------------------------------

-- A nota de saida: o CNPJ da chave e o da empresa, e o mes nao esta declarado sem saidas (sob a trava da empresa e do mes).
CREATE OR REPLACE FUNCTION public.sped_nota_saida_confere()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $fn$
DECLARE v_cnpj text;
BEGIN
  SELECT regexp_replace(coalesce(cnpj_cpf, ''), '[^0-9]', '', 'g') INTO v_cnpj FROM tenants WHERE id = NEW.tenant_id;
  IF v_cnpj IS NULL OR substr(NEW.chave, 7, 14) <> v_cnpj THEN
    RAISE EXCEPTION 'a nota % e de outro emitente (CNPJ %): so entram as notas emitidas pela empresa (CNPJ %)', NEW.chave, substr(NEW.chave, 7, 14), coalesce(nullif(v_cnpj, ''), 'nao cadastrado') USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('sped-saidas:' || NEW.tenant_id::text || ':' || NEW.competencia::text, 0));
  IF EXISTS (SELECT 1 FROM sped_declaracao_sem_saidas WHERE tenant_id = NEW.tenant_id AND competencia = NEW.competencia AND desfeito_em IS NULL) THEN
    RAISE EXCEPTION 'o mes % esta declarado sem saidas: desfaca a declaracao antes de importar a nota %', to_char(NEW.competencia, 'MM/YYYY'), NEW.chave USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END
$fn$;

-- A declaracao: o mes nao tem nota de saida (sob a mesma trava).
CREATE OR REPLACE FUNCTION public.sped_declaracao_sem_saidas_confere()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $fn$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('sped-saidas:' || NEW.tenant_id::text || ':' || NEW.competencia::text, 0));
  IF EXISTS (SELECT 1 FROM sped_nota_saida WHERE tenant_id = NEW.tenant_id AND competencia = NEW.competencia) THEN
    RAISE EXCEPTION 'o mes % tem nota de saida importada: nao se declara sem saidas', to_char(NEW.competencia, 'MM/YYYY') USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END
$fn$;

-- A nota guardada nao muda nem se apaga (so a exclusao da empresa inteira, por dentro do gatilho da chave estrangeira).
CREATE OR REPLACE FUNCTION public.sped_nota_saida_imutavel()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $fn$
BEGIN
  IF TG_OP = 'DELETE' AND pg_trigger_depth() > 1 THEN RETURN OLD; END IF;
  RAISE EXCEPTION 'o XML da nota de saida e guardado: nao se altera nem se apaga (chave %)', OLD.chave USING ERRCODE = '42501';
END
$fn$;

REVOKE ALL ON FUNCTION public.sped_nota_saida_confere() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.sped_declaracao_sem_saidas_confere() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.sped_nota_saida_imutavel() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE TRIGGER sped_nota_saida_confere BEFORE INSERT ON public.sped_nota_saida FOR EACH ROW EXECUTE FUNCTION public.sped_nota_saida_confere();
CREATE OR REPLACE TRIGGER sped_nota_saida_imutavel BEFORE UPDATE OR DELETE ON public.sped_nota_saida FOR EACH ROW EXECUTE FUNCTION public.sped_nota_saida_imutavel();
CREATE OR REPLACE TRIGGER sped_declaracao_sem_saidas_confere BEFORE INSERT ON public.sped_declaracao_sem_saidas FOR EACH ROW EXECUTE FUNCTION public.sped_declaracao_sem_saidas_confere();

DO $verifica$
DECLARE v_t text; v_txt text; v_f text;
  v_esperado jsonb := '{
    "sped_nota_saida": "bytes integer, chave text, competencia date, conteudo text, created_at timestamp with time zone, criado_por uuid, emitida_em date, id uuid, numero text, serie text, sha256 text, tenant_id uuid, valor_total numeric",
    "sped_declaracao_sem_saidas": "competencia date, declarado_em timestamp with time zone, declarado_por uuid, desfeito_em timestamp with time zone, desfeito_por uuid, id uuid, tenant_id uuid"
  }';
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
    IF v_txt IS DISTINCT FROM 'INSERT, SELECT' THEN RAISE EXCEPTION 'verificacao 5: o service_role tem % na % (esperado INSERT, SELECT).', v_txt, v_t; END IF;
  END LOOP;
  SELECT string_agg(column_name, ', ' ORDER BY column_name) INTO v_txt FROM information_schema.column_privileges
   WHERE table_schema = 'public' AND table_name = 'sped_declaracao_sem_saidas' AND grantee = 'service_role' AND privilege_type = 'UPDATE';
  IF v_txt IS DISTINCT FROM 'desfeito_em, desfeito_por' THEN
    RAISE EXCEPTION 'verificacao 6: o UPDATE do service_role na declaracao vale para % (esperado so desfeito_em, desfeito_por).', v_txt;
  END IF;
  SELECT string_agg(column_name || ' ' || data_type, ', ' ORDER BY column_name) INTO v_txt FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'sped_configuracao' AND column_name IN ('ind_exp', 'ind_ccrf', 'ind_comb', 'ind_usina', 'ind_va', 'ind_ee', 'ind_cart',
     'ind_form', 'ind_aer', 'ind_giaf1', 'ind_giaf3', 'ind_giaf4', 'ind_rest_ressarc_compl_icms', 'saldo_inicial_competencia', 'icms_saldo_credor_inicial',
     'ipi_saldo_credor_inicial', 'icms_cod_receita', 'icms_dia_vencimento') AND is_nullable = 'YES' AND column_default IS NULL;
  IF v_txt IS DISTINCT FROM 'icms_cod_receita text, icms_dia_vencimento integer, icms_saldo_credor_inicial numeric, ind_aer text, ind_cart text, ind_ccrf text, ind_comb text, ind_ee text, ind_exp text, ind_form text, ind_giaf1 text, ind_giaf3 text, ind_giaf4 text, ind_rest_ressarc_compl_icms text, ind_usina text, ind_va text, ipi_saldo_credor_inicial numeric, saldo_inicial_competencia date' THEN
    RAISE EXCEPTION 'verificacao 7: as colunas novas da sped_configuracao (nulas, sem padrao) sao outras: %', v_txt;
  END IF;
  SELECT string_agg(column_name || ' ' || data_type, ', ' ORDER BY column_name) INTO v_txt FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'sped_geracao' AND column_name IN ('icms_saldo_credor_transportar', 'ipi_saldo_credor_transportar') AND is_nullable = 'YES' AND column_default IS NULL;
  IF v_txt IS DISTINCT FROM 'icms_saldo_credor_transportar numeric, ipi_saldo_credor_transportar numeric' THEN
    RAISE EXCEPTION 'verificacao 8: as colunas novas da sped_geracao sao outras: %', v_txt;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sped_nota_saida_uma_por_chave' AND contype = 'u' AND conrelid = 'public.sped_nota_saida'::regclass) THEN
    RAISE EXCEPTION 'verificacao 9: falta o UNIQUE (tenant_id, chave) da sped_nota_saida (a mesma chave entraria duas vezes).';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'sped_declaracao_sem_saidas_uma_ativa'
                  AND indexdef LIKE '%UNIQUE%(tenant_id, competencia) WHERE (desfeito_em IS NULL)%') THEN
    RAISE EXCEPTION 'verificacao 10: falta o indice unico parcial da declaracao ativa por mes.';
  END IF;
  SELECT count(*) INTO v_txt FROM pg_trigger WHERE NOT tgisinternal AND tgenabled = 'O' AND (
       (tgrelid = 'public.sped_nota_saida'::regclass AND tgname = 'sped_nota_saida_confere' AND tgfoid = 'public.sped_nota_saida_confere()'::regprocedure)
    OR (tgrelid = 'public.sped_nota_saida'::regclass AND tgname = 'sped_nota_saida_imutavel' AND tgfoid = 'public.sped_nota_saida_imutavel()'::regprocedure)
    OR (tgrelid = 'public.sped_declaracao_sem_saidas'::regclass AND tgname = 'sped_declaracao_sem_saidas_confere' AND tgfoid = 'public.sped_declaracao_sem_saidas_confere()'::regprocedure));
  IF v_txt::int <> 3 THEN RAISE EXCEPTION 'verificacao 11: os gatilhos das tabelas novas sao % (esperados 3).', v_txt; END IF;
  FOREACH v_f IN ARRAY ARRAY['public.sped_nota_saida_confere()', 'public.sped_declaracao_sem_saidas_confere()', 'public.sped_nota_saida_imutavel()'] LOOP
    IF has_function_privilege('anon', v_f, 'EXECUTE') OR has_function_privilege('authenticated', v_f, 'EXECUTE') OR has_function_privilege('service_role', v_f, 'EXECUTE') THEN
      RAISE EXCEPTION 'verificacao 12: a funcao de gatilho % esta aberta por RPC.', v_f;
    END IF;
    IF (SELECT prosecdef FROM pg_proc WHERE oid = to_regprocedure(v_f)) THEN RAISE EXCEPTION 'verificacao 13: a % e SECURITY DEFINER.', v_f; END IF;
  END LOOP;
  RAISE NOTICE 'apuracao e saidas do SPED: duas tabelas, as colunas novas e os gatilhos conferidos; % nota(s) de saida, % declaracao(oes).',
    (SELECT count(*) FROM public.sped_nota_saida), (SELECT count(*) FROM public.sped_declaracao_sem_saidas);
END
$verifica$;

NOTIFY pgrst, 'reload schema';

COMMIT;
