-- 20261229000002_guarda_do_xml.sql
--
-- A GUARDA DO ARQUIVO XML DE CADA NOTA RECEBIDA, POR EMPRESA, E OS TOTAIS DESTACADOS DA NOTA NO ACEITE (dono do produto, 29/12/2026):
--
--   "Sim, eu quero que voce inclua a guarda do arquivo XML do banco de dados para cada empresa, tenant." O destinatario e obrigado a guardar o
--   XML da NF-e por 5 anos, e a SEFAZ so disponibiliza o download completo por pouco tempo. E os destacados (vProd, vICMS, vPIS, vCOFINS, vIPI)
--   gravados no aceite, para o "Resumo da parcela" mostrar o ICMS, o PIS e a COFINS contidos e o IPI por fora, rateados a parcela.
--
-- A ESCOLHA DO ARMAZENAMENTO: UMA TABELA (nota_fiscal_xml), NAO UM BUCKET DO STORAGE. Por que:
--   * ATOMICIDADE: o arquivo entra na MESMA transacao da nota (estoque_registrar_nota_com_financeiro) e do documento da conta
--     (credito_registrar_documento_com_xml). Nao existe nota gravada sem arquivo nem arquivo sem nota, e nao ha compensacao a fazer (o bucket
--     comprovantes, no anexo do documento, precisa remover o objeto quando a funcao recusa; aqui nada fica orfao);
--   * O HASH CONFERIDO PELO BANCO: a CHECK nota_fiscal_xml_hash_confere recalcula o sha256 do conteudo guardado e o compara com o gravado, e o
--     gatilho nota_fiscal_xml_confere compara com o xml_sha256 da nota (e a chave com a da nota ou do documento). Ninguem grava um arquivo que
--     nao seja o da nota;
--   * A GUARDA DE 5 ANOS: o arquivo e imutavel (o gatilho nota_fiscal_xml_imutavel recusa UPDATE e DELETE direto; so o DELETE em cascata da
--     exclusao da empresa inteira passa), e ninguem tem UPDATE nem DELETE na tabela. No Storage, o objeto e apagavel por qualquer politica
--     de DELETE da storage.objects, uma tabela compartilhada por todos os buckets (anon e authenticated tem privilegio nela toda, medido em
--     19/10/2026 na 20261019000001);
--   * O TAMANHO: a NF-e tem dezenas de KB; o leitor seguro e as rotas ja limitam o arquivo a 1 MB (aqui, a CHECK de 1 a 1.048.576 bytes). O
--     text fica no TOAST, comprimido; nao ha listagem nem URL publica: a leitura e so pela rota, com a sessao, o tenant e o modulo.
--   O conteudo e o TEXTO do arquivo como o leitor o decodificou em UTF-8 (a NF-e e UTF-8 por leiaute), o mesmo texto cujo sha256 o aceite ja
--   grava em estoque_nota.xml_sha256 desde a 20261228000001; o download devolve esses bytes, e o sha256 do arquivo baixado e o gravado.
--
-- O QUE FAZ:
--   1. nota_fiscal_xml: tenant_id, a nota (estoque_nota_id) OU o documento da conta (documento_id), a chave, o sha256, o conteudo, os bytes, a
--      origem (ACEITE_DO_ESTOQUE | DOCUMENTO_DA_CONTA | ANEXADO), quem e quando. Um arquivo por nota e um por documento. RLS ligada, so SELECT
--      do tenant (ou do super admin); nada a anon/authenticated/PUBLIC; o service_role so SELECT e INSERT.
--   2. estoque_nota_financeiro ganha produtos_destacado, icms_destacado, pis_destacado, cofins_destacado e ipi_destacado (ADD COLUMN, nulos:
--      as notas anteriores ficam nulas, e o resumo omite as linhas; nada e inventado).
--   3. estoque_registrar_nota_com_financeiro: NOVA VERSAO, MESMA ASSINATURA. Grava os cinco destacados (p_nota.destacados) e, quando p_nota
--      traz o texto do arquivo (p_nota.xml), o guarda na mesma transacao, conferindo o hash e a chave. Sem p_nota.xml, faz o que fazia (a
--      compatibilidade com os harness da 20261228000002, 20261228000003 e 20261229000001); a rota do aceite SEMPRE manda o arquivo da nota XML.
--   4. credito_registrar_documento_com_xml(p_tenant, p_por, p_conta, p_doc, p_xml): o "Enviar XML" da secao Creditos. Chama a
--      credito_registrar_documento (inalterada) e guarda o arquivo do documento criado, na mesma transacao.
--   5. estoque_anexar_xml(p_tenant, p_por, p_nota, p_xml, p_destacados): o "Anexar XML" da nota importada antes desta migracao (so o hash).
--      Aceita o arquivo SO se o sha256 dele for o gravado na nota (e a chave estiver nele); guarda o arquivo e preenche os cinco destacados que
--      estiverem NULOS (fato historico do documento, que e o mesmo arquivo). Nao toca lote, movimento, parcela, conta nem credito.
--      SECURITY DEFINER (o service_role nao tem UPDATE na estoque_nota_financeiro), search_path fixo, EXECUTE so do service_role.
--
-- ==> NAO GRAVA DADO DE CONTA. So estrutura: uma tabela vazia, cinco colunas nulas, tres funcoes e dois gatilhos na tabela nova. Nenhum UPDATE,
--     nenhum INSERT de dado, nada apagado. A credito_registrar_documento, a estoque_registrar_nota e os gatilhos da cash_entries nao mudam.
-- ==> PRESSUPOE a 20261228000001, a 20261228000002 e a 20261228000003 (conferidas em producao em 29/12/2026, REST so leitura: as funcoes
--     estoque_registrar_nota_com_financeiro e credito_registrar_documento existem; estoque_nota, estoque_nota_financeiro e documento_fiscal
--     respondem 200, com 0 linhas). Sem esta migracao, o aceite da nota XML e o "Enviar XML" respondem 409 com o aviso nomeado e NAO gravam
--     (nada entra sem o arquivo); a lista das notas e a secao da conta continuam lendo, sem o botao do XML.
--
-- GUARDA (aborta, nada e alterado): falta uma tabela ou funcao pressuposta; o corpo da estoque_registrar_nota_com_financeiro nao e o da
-- 20261228000002 nem o desta (md5 do prosrc); a nota_fiscal_xml ja existe com outra forma; uma coluna nova ja existe com outro tipo.
-- VERIFICACAO (aborta): a forma da tabela, RLS, a politica unica, os privilegios, as CHECKs, os gatilhos, as colunas novas, o corpo novo (md5),
-- o EXECUTE e o SECURITY de cada funcao, e a tabela vazia.

BEGIN;

DO $guarda$
DECLARE v_falta text; v_forma text; v_md5 text;
  v_esperado text := 'bytes integer, chave text, conteudo text, created_at timestamp with time zone, criado_por uuid, documento_id uuid, estoque_nota_id uuid, id uuid, origem text, sha256 text, tenant_id uuid';
BEGIN
  SELECT string_agg(t, ', ') INTO v_falta
    FROM unnest(ARRAY['public.tenants', 'public.users', 'public.estoque_nota', 'public.estoque_nota_financeiro', 'public.documento_fiscal', 'public.despesa_documento']) t
   WHERE to_regclass(t) IS NULL;
  IF v_falta IS NOT NULL THEN
    RAISE EXCEPTION 'guarda: falta(m) % no banco % (usuario %). Nada foi alterado.', v_falta, current_database(), current_user;
  END IF;
  SELECT string_agg(f, ', ') INTO v_falta
    FROM unnest(ARRAY['public.estoque_registrar_nota(uuid,uuid,jsonb)', 'public.estoque_registrar_nota_com_financeiro(uuid,uuid,jsonb,jsonb)',
                      'public.credito_registrar_documento(uuid,uuid,uuid,jsonb)', 'public.get_auth_tenant_id()', 'public.is_super_admin()']) f
   WHERE to_regprocedure(f) IS NULL;
  IF v_falta IS NOT NULL THEN
    RAISE EXCEPTION 'guarda: falta(m) a(s) funcao(oes) % no banco % (usuario %). Nada foi alterado.', v_falta, current_database(), current_user;
  END IF;
  SELECT md5(prosrc) INTO v_md5 FROM pg_proc WHERE oid = 'public.estoque_registrar_nota_com_financeiro(uuid,uuid,jsonb,jsonb)'::regprocedure;
  IF v_md5 NOT IN ('394d03b97ea15530f22de1cb183f6fa9', '94f37fe43d49ffa0a1a1c3e54021e303') THEN
    RAISE EXCEPTION 'guarda: o corpo da estoque_registrar_nota_com_financeiro (md5 %) nao e o da 20261228000002 nem o desta migracao. Nada foi alterado.', v_md5;
  END IF;
  IF to_regclass('public.nota_fiscal_xml') IS NOT NULL THEN
    SELECT string_agg(column_name || ' ' || data_type, ', ' ORDER BY column_name) INTO v_forma FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'nota_fiscal_xml';
    IF v_forma IS DISTINCT FROM v_esperado THEN RAISE EXCEPTION 'guarda: a nota_fiscal_xml ja existe com outra forma (%). Nada foi alterado.', v_forma; END IF;
  END IF;
  SELECT string_agg(column_name || ' ' || data_type, ', ') INTO v_forma FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'estoque_nota_financeiro'
     AND column_name IN ('produtos_destacado', 'icms_destacado', 'pis_destacado', 'cofins_destacado', 'ipi_destacado') AND data_type <> 'numeric';
  IF v_forma IS NOT NULL THEN RAISE EXCEPTION 'guarda: a estoque_nota_financeiro ja tem coluna nova com outro tipo (%). Nada foi alterado.', v_forma; END IF;
END
$guarda$;

-- 1. O arquivo XML de cada nota recebida (o aceite do estoque, o documento da conta, ou o anexado depois)
CREATE TABLE IF NOT EXISTS public.nota_fiscal_xml (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  estoque_nota_id uuid,
  documento_id uuid,
  chave text NOT NULL CONSTRAINT nota_fiscal_xml_chave_forma CHECK (chave ~ '^[0-9]{44}$'),
  sha256 text NOT NULL CONSTRAINT nota_fiscal_xml_sha256_forma CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  conteudo text NOT NULL,
  bytes integer NOT NULL,
  origem text NOT NULL CONSTRAINT nota_fiscal_xml_origem_lista CHECK (origem IN ('ACEITE_DO_ESTOQUE', 'DOCUMENTO_DA_CONTA', 'ANEXADO')),
  criado_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- o banco recalcula: o sha256 gravado e o do conteudo guardado, e os bytes sao os dele (ate 1 MB)
  CONSTRAINT nota_fiscal_xml_hash_confere CHECK (sha256 = encode(sha256(convert_to(conteudo, 'UTF8')), 'hex')),
  CONSTRAINT nota_fiscal_xml_tamanho CHECK (bytes = octet_length(convert_to(conteudo, 'UTF8')) AND bytes BETWEEN 1 AND 1048576),
  CONSTRAINT nota_fiscal_xml_de_um_so CHECK ((estoque_nota_id IS NULL) <> (documento_id IS NULL)),
  CONSTRAINT nota_fiscal_xml_origem_do_dono CHECK ((origem = 'DOCUMENTO_DA_CONTA') = (documento_id IS NOT NULL)),
  CONSTRAINT nota_fiscal_xml_um_por_nota UNIQUE (estoque_nota_id),
  CONSTRAINT nota_fiscal_xml_um_por_documento UNIQUE (documento_id),
  CONSTRAINT nota_fiscal_xml_nota FOREIGN KEY (estoque_nota_id, tenant_id) REFERENCES public.estoque_nota(id, tenant_id),
  CONSTRAINT nota_fiscal_xml_documento FOREIGN KEY (documento_id, tenant_id) REFERENCES public.documento_fiscal(id, tenant_id)
);
CREATE INDEX IF NOT EXISTS nota_fiscal_xml_por_chave ON public.nota_fiscal_xml (tenant_id, chave);
COMMENT ON TABLE public.nota_fiscal_xml IS
  'O arquivo XML de cada NF-e recebida, por empresa (dono do produto, 29/12/2026: a guarda de 5 anos do destinatário). Um por nota do estoque (estoque_nota_id) ou por documento da conta (documento_id). O sha256 é conferido pelo banco contra o conteúdo e contra o da nota. Imutável: não se altera nem se apaga (só a exclusão da empresa inteira, em cascata). Leitura só pelas rotas, com a sessão, o tenant e o módulo.';

-- 2. O arquivo e o da nota (o hash e a chave) e, guardado, nao muda
CREATE OR REPLACE FUNCTION public.nota_fiscal_xml_confere()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $fn$
DECLARE v_sha text; v_chave text; v_achou boolean := false;
BEGIN
  IF NEW.estoque_nota_id IS NOT NULL THEN
    SELECT xml_sha256, chave, true INTO v_sha, v_chave, v_achou FROM estoque_nota WHERE id = NEW.estoque_nota_id AND tenant_id = NEW.tenant_id;
    IF NOT coalesce(v_achou, false) THEN RAISE EXCEPTION 'a nota % nao e desta empresa', NEW.estoque_nota_id USING ERRCODE = '23503'; END IF;
    IF v_sha IS DISTINCT FROM NEW.sha256 THEN
      RAISE EXCEPTION 'o arquivo nao e o desta nota: o sha256 do arquivo (%) difere do gravado no aceite (%)', NEW.sha256, coalesce(v_sha, 'nenhum') USING ERRCODE = '22023';
    END IF;
  ELSE
    SELECT chave, true INTO v_chave, v_achou FROM documento_fiscal WHERE id = NEW.documento_id AND tenant_id = NEW.tenant_id;
    IF NOT coalesce(v_achou, false) THEN RAISE EXCEPTION 'o documento % nao e desta empresa', NEW.documento_id USING ERRCODE = '23503'; END IF;
  END IF;
  IF v_chave IS DISTINCT FROM NEW.chave THEN
    RAISE EXCEPTION 'o arquivo e da chave %, e a nota e da chave %', NEW.chave, coalesce(v_chave, 'nenhuma') USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END
$fn$;
CREATE OR REPLACE FUNCTION public.nota_fiscal_xml_imutavel()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $fn$
BEGIN
  -- a exclusao da EMPRESA inteira (tenants ON DELETE CASCADE) chega aqui por dentro do gatilho da chave estrangeira: so ela passa
  IF TG_OP = 'DELETE' AND pg_trigger_depth() > 1 THEN RETURN OLD; END IF;
  RAISE EXCEPTION 'o arquivo XML da nota e guardado por 5 anos: nao se altera nem se apaga (chave %)', OLD.chave USING ERRCODE = '42501';
END
$fn$;
REVOKE ALL ON FUNCTION public.nota_fiscal_xml_confere() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.nota_fiscal_xml_imutavel() FROM PUBLIC, anon, authenticated, service_role;
DO $gatilhos$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.nota_fiscal_xml'::regclass AND tgname = 'nota_fiscal_xml_confere') THEN
    CREATE TRIGGER nota_fiscal_xml_confere BEFORE INSERT ON public.nota_fiscal_xml FOR EACH ROW EXECUTE FUNCTION public.nota_fiscal_xml_confere();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.nota_fiscal_xml'::regclass AND tgname = 'nota_fiscal_xml_imutavel') THEN
    CREATE TRIGGER nota_fiscal_xml_imutavel BEFORE UPDATE OR DELETE ON public.nota_fiscal_xml FOR EACH ROW EXECUTE FUNCTION public.nota_fiscal_xml_imutavel();
  END IF;
END
$gatilhos$;

DO $acesso$
BEGIN
  ALTER TABLE public.nota_fiscal_xml ENABLE ROW LEVEL SECURITY;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'nota_fiscal_xml' AND policyname = 'nota_fiscal_xml_select_tenant') THEN
    CREATE POLICY nota_fiscal_xml_select_tenant ON public.nota_fiscal_xml FOR SELECT USING (tenant_id = public.get_auth_tenant_id() OR public.is_super_admin());
  END IF;
  REVOKE ALL ON public.nota_fiscal_xml FROM PUBLIC, anon, authenticated;
  REVOKE ALL ON public.nota_fiscal_xml FROM service_role;
  GRANT SELECT, INSERT ON public.nota_fiscal_xml TO service_role;
END
$acesso$;

-- 3. Os totais destacados da nota (ICMSTot), gravados no aceite; nulos nas notas anteriores
ALTER TABLE public.estoque_nota_financeiro
  ADD COLUMN IF NOT EXISTS produtos_destacado numeric CONSTRAINT estoque_nota_financeiro_produtos CHECK (produtos_destacado IS NULL OR produtos_destacado >= 0),
  ADD COLUMN IF NOT EXISTS icms_destacado numeric CONSTRAINT estoque_nota_financeiro_icms CHECK (icms_destacado IS NULL OR icms_destacado >= 0),
  ADD COLUMN IF NOT EXISTS pis_destacado numeric CONSTRAINT estoque_nota_financeiro_pis CHECK (pis_destacado IS NULL OR pis_destacado >= 0),
  ADD COLUMN IF NOT EXISTS cofins_destacado numeric CONSTRAINT estoque_nota_financeiro_cofins CHECK (cofins_destacado IS NULL OR cofins_destacado >= 0),
  ADD COLUMN IF NOT EXISTS ipi_destacado numeric CONSTRAINT estoque_nota_financeiro_ipi CHECK (ipi_destacado IS NULL OR ipi_destacado >= 0);
COMMENT ON COLUMN public.estoque_nota_financeiro.produtos_destacado IS 'O valor dos produtos da nota (ICMSTot/vProd), como a nota o traz; nulo = não gravado (nota anterior à 20261229000002, ou manual).';

-- 4. O aceite: a nova versao, com os destacados e o arquivo
CREATE OR REPLACE FUNCTION public.estoque_registrar_nota_com_financeiro(p_tenant uuid, p_por uuid, p_nota jsonb, p_financeiro jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $fn$
DECLARE
  v_modo text := p_financeiro ->> 'modo'; v_r jsonb; v_nota uuid; v_total numeric; v_valor_nota numeric; v_soma numeric; v_n int;
  v_serie uuid := gen_random_uuid(); v_p record; v_lancamento uuid; v_data_entrada date; v_teste boolean; v_ja text; v_existente record;
  v_valor_parcela numeric; v_status text; v_competencia date; v_criadas int := 0;
  v_cbs numeric := (p_nota #>> '{destacados,cbs}')::numeric; v_ibs numeric := (p_nota #>> '{destacados,ibs}')::numeric;
  v_is numeric := (p_nota #>> '{destacados,is}')::numeric; v_acum_cbs numeric := 0; v_acum_ibs numeric := 0; v_fatia numeric;
  -- (20261229000002) os totais destacados da nota (ICMSTot) e o arquivo XML
  v_prod numeric := (p_nota #>> '{destacados,produtos}')::numeric; v_icms_d numeric := (p_nota #>> '{destacados,icms}')::numeric;
  v_pis_d numeric := (p_nota #>> '{destacados,pis}')::numeric; v_cofins_d numeric := (p_nota #>> '{destacados,cofins}')::numeric;
  v_ipi_d numeric := (p_nota #>> '{destacados,ipi}')::numeric; v_xml text := p_nota ->> 'xml';
BEGIN
  IF v_modo IS NULL OR v_modo NOT IN ('CONTAS_A_PAGAR', 'SEM_FINANCEIRO') THEN
    RAISE EXCEPTION 'a nota precisa da condicao de pagamento (contas a pagar) ou da escolha "lancar sem financeiro", com o motivo' USING ERRCODE = '22023';
  END IF;
  IF v_modo = 'SEM_FINANCEIRO' AND char_length(btrim(coalesce(p_financeiro ->> 'motivo', ''))) NOT BETWEEN 3 AND 500 THEN
    RAISE EXCEPTION 'lancar sem financeiro exige o motivo (3 a 500 caracteres)' USING ERRCODE = '22023';
  END IF;
  IF v_modo = 'CONTAS_A_PAGAR' THEN
    IF jsonb_typeof(p_financeiro -> 'parcelas') IS DISTINCT FROM 'array' OR jsonb_array_length(p_financeiro -> 'parcelas') NOT BETWEEN 1 AND 60 THEN
      RAISE EXCEPTION 'as contas a pagar precisam de 1 a 60 parcelas' USING ERRCODE = '22023';
    END IF;
    IF (p_financeiro ->> 'forma') IS NULL OR (p_financeiro ->> 'forma') NOT IN ('BOLETO', 'PIX', 'TRANSFERENCIA', 'DINHEIRO', 'CARTAO_CREDITO', 'CARTAO_DEBITO', 'CHEQUE', 'CHEQUE_PRE_DATADO') THEN
      RAISE EXCEPTION 'a forma de pagamento % nao e uma das do caixa', coalesce(p_financeiro ->> 'forma', '(nenhuma)') USING ERRCODE = '22023';
    END IF;
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_financeiro -> 'parcelas') x
                WHERE (x ->> 'lancamento_existente') IS NULL AND ((x ->> 'vencimento') IS NULL OR (x ->> 'valor') IS NULL OR (x ->> 'valor')::numeric <= 0
                   OR round((x ->> 'valor')::numeric, 2) <> (x ->> 'valor')::numeric OR (x ->> 'descricao') IS NULL)) THEN
      RAISE EXCEPTION 'toda parcela nova precisa do vencimento, da descricao e do valor positivo em centavos' USING ERRCODE = '22023';
    END IF;
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_financeiro -> 'parcelas') x
                WHERE (x ->> 'paga_em') IS NOT NULL AND ((x ->> 'lancamento_existente') IS NOT NULL
                   OR (x ->> 'paga_em')::date > (now() AT TIME ZONE 'America/Sao_Paulo')::date)) THEN
      RAISE EXCEPTION 'a data de pagamento nao pode estar no futuro, e a parcela vinculada herda o pagamento da conta existente' USING ERRCODE = '22023';
    END IF;
    IF (SELECT count(*) - count(DISTINCT x ->> 'lancamento_existente') FROM jsonb_array_elements(p_financeiro -> 'parcelas') x WHERE (x ->> 'lancamento_existente') IS NOT NULL) > 0 THEN
      RAISE EXCEPTION 'a mesma conta existente aparece em duas parcelas' USING ERRCODE = '22023';
    END IF;
    -- a conta existente: despesa ativa, sem estorno, desta empresa, e ainda sem nota; trava as linhas ate o fim da transacao
    FOR v_p IN SELECT (x ->> 'lancamento_existente')::uuid AS id FROM jsonb_array_elements(p_financeiro -> 'parcelas') x WHERE (x ->> 'lancamento_existente') IS NOT NULL LOOP
      PERFORM 1 FROM cash_entries WHERE id = v_p.id AND tenant_id = p_tenant AND type = 'EXPENSE' AND is_active IS NOT FALSE AND reversed_at IS NULL FOR UPDATE;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'o lancamento % nao pode ser vinculado: nao e uma despesa ativa e sem estorno desta empresa', v_p.id USING ERRCODE = '22023';
      END IF;
      SELECT n.numero || '-' || n.serie INTO v_ja FROM estoque_nota_parcela p JOIN estoque_nota n ON n.id = p.nota_id WHERE p.cash_entry_id = v_p.id;
      IF v_ja IS NOT NULL THEN
        RAISE EXCEPTION 'o lancamento % ja esta vinculado a NF %', v_p.id, v_ja USING ERRCODE = '23505';
      END IF;
    END LOOP;
  END IF;

  -- o estoque: a nota, o fornecedor, as ligacoes, os lotes e as entradas (a idempotencia da nota recusa aqui, antes de qualquer conta)
  v_r := estoque_registrar_nota(p_tenant, p_por, p_nota);
  v_nota := (v_r ->> 'nota_id')::uuid;
  -- (20261229000002) O ARQUIVO XML, guardado na MESMA transacao: o hash do arquivo tem de ser o gravado na nota, e a chave tem de estar nele
  IF v_xml IS NOT NULL THEN
    IF (p_nota ->> 'origem') IS DISTINCT FROM 'XML' THEN
      RAISE EXCEPTION 'so a nota que entrou pelo XML guarda o arquivo' USING ERRCODE = '22023';
    END IF;
    IF encode(sha256(convert_to(v_xml, 'UTF8')), 'hex') IS DISTINCT FROM (p_nota ->> 'xml_sha256') THEN
      RAISE EXCEPTION 'o arquivo XML nao confere com o hash da nota (%)', coalesce(p_nota ->> 'xml_sha256', 'nenhum') USING ERRCODE = '22023';
    END IF;
    IF strpos(v_xml, p_nota ->> 'chave') = 0 THEN
      RAISE EXCEPTION 'o arquivo XML nao traz a chave % da nota', p_nota ->> 'chave' USING ERRCODE = '22023';
    END IF;
    INSERT INTO nota_fiscal_xml (tenant_id, estoque_nota_id, chave, sha256, conteudo, bytes, origem, criado_por)
      VALUES (p_tenant, v_nota, p_nota ->> 'chave', p_nota ->> 'xml_sha256', v_xml, octet_length(convert_to(v_xml, 'UTF8')), 'ACEITE_DO_ESTOQUE', p_por);
  END IF;
  -- 2026 e o ano de teste do CBS e do IBS (LC 214/2025): gravados, sem efeito
  SELECT data_entrada, extract(year FROM emitida_em) = 2026 INTO v_data_entrada, v_teste FROM estoque_nota WHERE id = v_nota AND tenant_id = p_tenant;

  -- o credito da ENTRADA: ICMS, PIS, COFINS e IPI, a soma dos lotes da nota (calculados pela matriz), apropriados na data de entrada
  INSERT INTO credito_lancamento (tenant_id, tributo, valor, momento, status, competencia, ano_teste, documento_tipo, estoque_nota_id)
    SELECT p_tenant, t.tributo, t.valor, 'ENTRADA', 'APROPRIADO', v_data_entrada, false, 'NFE', v_nota
      FROM (SELECT 'ICMS' AS tributo, sum(credito_icms) AS valor FROM estoque_lote WHERE nota_id = v_nota
            UNION ALL SELECT 'PIS', sum(credito_pis) FROM estoque_lote WHERE nota_id = v_nota
            UNION ALL SELECT 'COFINS', sum(credito_cofins) FROM estoque_lote WHERE nota_id = v_nota
            UNION ALL SELECT 'IPI', sum(credito_ipi) FROM estoque_lote WHERE nota_id = v_nota) t
     WHERE t.valor > 0;

  IF v_modo = 'SEM_FINANCEIRO' THEN
    INSERT INTO estoque_nota_financeiro (nota_id, tenant_id, modo, motivo, cbs_destacado, ibs_destacado, is_destacado, produtos_destacado, icms_destacado,
                                         pis_destacado, cofins_destacado, ipi_destacado, criado_por)
      VALUES (v_nota, p_tenant, 'SEM_FINANCEIRO', btrim(p_financeiro ->> 'motivo'), v_cbs, v_ibs, v_is, v_prod, v_icms_d, v_pis_d, v_cofins_d, v_ipi_d, p_por);
    RETURN v_r || jsonb_build_object('financeiro', 'SEM_FINANCEIRO', 'contas', 0, 'xml_guardado', v_xml IS NOT NULL);
  END IF;

  v_total := (p_financeiro ->> 'valor_a_pagar')::numeric;
  SELECT valor_total INTO v_valor_nota FROM estoque_nota WHERE id = v_nota AND tenant_id = p_tenant;
  IF v_valor_nota IS NULL OR v_total IS DISTINCT FROM v_valor_nota THEN
    RAISE EXCEPTION 'o valor a pagar (%) nao e o total da nota (%)', coalesce(v_total::text, 'nenhum'), coalesce(v_valor_nota::text, 'nao informado') USING ERRCODE = '22023';
  END IF;
  -- a soma: a parcela nova pelo valor enviado; a vinculada pelo valor que a conta existente TEM (nunca o enviado)
  SELECT sum(CASE WHEN (x ->> 'lancamento_existente') IS NULL THEN (x ->> 'valor')::numeric
                  ELSE (SELECT c.amount FROM cash_entries c WHERE c.id = (x ->> 'lancamento_existente')::uuid AND c.tenant_id = p_tenant) END), count(*)
    INTO v_soma, v_n FROM jsonb_array_elements(p_financeiro -> 'parcelas') x;
  IF v_soma <> v_total THEN
    RAISE EXCEPTION 'a soma das parcelas (%) nao fecha o total da nota (%)', v_soma, v_total USING ERRCODE = '22023';
  END IF;

  INSERT INTO estoque_nota_financeiro (nota_id, tenant_id, modo, valor_a_pagar, forma, grupo, categoria, parcelas, cbs_destacado, ibs_destacado, is_destacado,
                                       produtos_destacado, icms_destacado, pis_destacado, cofins_destacado, ipi_destacado, criado_por)
    VALUES (v_nota, p_tenant, 'CONTAS_A_PAGAR', v_total, p_financeiro ->> 'forma', p_financeiro ->> 'grupo', p_financeiro ->> 'categoria', v_n, v_cbs, v_ibs, v_is,
            v_prod, v_icms_d, v_pis_d, v_cofins_d, v_ipi_d, p_por);
  FOR v_p IN SELECT x.valor AS p, x.ordem FROM jsonb_array_elements(p_financeiro -> 'parcelas') WITH ORDINALITY AS x(valor, ordem) ORDER BY x.ordem LOOP
    IF (v_p.p ->> 'lancamento_existente') IS NOT NULL THEN
      -- VINCULADA: so a ligacao; a conta existente nao e tocada, e o credito herda o status dela
      SELECT id, amount, paid_date INTO v_existente FROM cash_entries WHERE id = (v_p.p ->> 'lancamento_existente')::uuid AND tenant_id = p_tenant;
      v_lancamento := v_existente.id; v_valor_parcela := v_existente.amount;
      v_status := CASE WHEN v_existente.paid_date IS NOT NULL THEN 'APROPRIADO' ELSE 'A_APROPRIAR' END; v_competencia := v_existente.paid_date;
      INSERT INTO estoque_nota_parcela (tenant_id, nota_id, cash_entry_id, parcela, de, duplicata, origem)
        VALUES (p_tenant, v_nota, v_lancamento, v_p.ordem::int, v_n, nullif(v_p.p ->> 'duplicata', ''), 'VINCULADA');
    ELSE
      v_valor_parcela := (v_p.p ->> 'valor')::numeric; v_status := 'A_APROPRIAR'; v_competencia := NULL;
      INSERT INTO cash_entries (tenant_id, type, amount, due_date, description, origin_type, origin_id, recurrence_type, payment_method, expense_group,
                                expense_category, installment_group_id, installment_number, installment_total, is_active)
        VALUES (p_tenant, 'EXPENSE', v_valor_parcela, (v_p.p ->> 'vencimento')::date, v_p.p ->> 'descricao', 'ESTOQUE_NOTA', v_nota, 'ONCE',
                (p_financeiro ->> 'forma')::public.payment_method, p_financeiro ->> 'grupo', p_financeiro ->> 'categoria', v_serie, v_p.ordem::int, v_n, true)
        RETURNING id INTO v_lancamento;
      INSERT INTO estoque_nota_parcela (tenant_id, nota_id, cash_entry_id, parcela, de, duplicata, origem)
        VALUES (p_tenant, v_nota, v_lancamento, v_p.ordem::int, v_n, nullif(v_p.p ->> 'duplicata', ''), 'CRIADA');
      v_criadas := v_criadas + 1;
    END IF;
    -- o credito da LIQUIDACAO desta conta: a fatia do CBS e do IBS destacados, proporcional ao valor da parcela; a ultima leva a sobra
    FOREACH v_fatia IN ARRAY ARRAY[0, 1] LOOP
      DECLARE v_tributo text := CASE WHEN v_fatia = 0 THEN 'CBS' ELSE 'IBS' END; v_destacado numeric := CASE WHEN v_fatia = 0 THEN v_cbs ELSE v_ibs END; v_valor numeric;
      BEGIN
        IF coalesce(v_destacado, 0) > 0 THEN
          IF v_p.ordem = v_n THEN v_valor := v_destacado - CASE WHEN v_fatia = 0 THEN v_acum_cbs ELSE v_acum_ibs END;
          ELSE v_valor := round(v_destacado * v_valor_parcela / v_total, 2); END IF;
          IF v_fatia = 0 THEN v_acum_cbs := v_acum_cbs + v_valor; ELSE v_acum_ibs := v_acum_ibs + v_valor; END IF;
          IF v_valor > 0 THEN
            INSERT INTO credito_lancamento (tenant_id, tributo, valor, momento, status, competencia, ano_teste, cash_entry_id, documento_tipo, estoque_nota_id)
              VALUES (p_tenant, v_tributo, v_valor, 'LIQUIDACAO', v_status, v_competencia, v_teste, v_lancamento, 'NFE', v_nota);
          END IF;
        END IF;
      END;
    END LOOP;
    -- JA PAGA: a baixa da conta nova, pelo caminho da despesa no Fluxo de Caixa (o UPDATE de paid_date e da forma); o gatilho apropria o credito
    IF (v_p.p ->> 'lancamento_existente') IS NULL AND (v_p.p ->> 'paga_em') IS NOT NULL THEN
      UPDATE cash_entries SET paid_date = (v_p.p ->> 'paga_em')::date, payment_method = (p_financeiro ->> 'forma')::public.payment_method
       WHERE id = v_lancamento AND tenant_id = p_tenant AND paid_date IS NULL;
    END IF;
  END LOOP;
  RETURN v_r || jsonb_build_object('financeiro', 'CONTAS_A_PAGAR', 'contas', v_criadas, 'vinculadas', v_n - v_criadas, 'serie', v_serie, 'xml_guardado', v_xml IS NOT NULL);
END
$fn$;

REVOKE ALL ON FUNCTION public.estoque_registrar_nota_com_financeiro(uuid, uuid, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.estoque_registrar_nota_com_financeiro(uuid, uuid, jsonb, jsonb) TO service_role;
COMMENT ON FUNCTION public.estoque_registrar_nota_com_financeiro(uuid, uuid, jsonb, jsonb) IS
  'O aceite da nota de compra: o estoque (estoque_registrar_nota), as contas a pagar (cash_entries, origin_type ESTOQUE_NOTA) e, desde a 20261229000002, os totais destacados e o arquivo XML (nota_fiscal_xml), numa transação; ou "sem financeiro", com o motivo.';

-- 5. O "Enviar XML" da secao Creditos: o documento e o arquivo, numa transacao
CREATE OR REPLACE FUNCTION public.credito_registrar_documento_com_xml(p_tenant uuid, p_por uuid, p_conta uuid, p_doc jsonb, p_xml text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $fn$
DECLARE v_r jsonb; v_sha text;
BEGIN
  IF p_xml IS NULL OR (p_doc ->> 'origem') IS DISTINCT FROM 'XML' OR (p_doc ->> 'tipo') IS DISTINCT FROM 'NFE' OR (p_doc ->> 'chave') IS NULL THEN
    RAISE EXCEPTION 'so a NF-e lida do XML guarda o arquivo (origem XML, tipo NFE, com a chave e o texto do arquivo)' USING ERRCODE = '22023';
  END IF;
  IF strpos(p_xml, p_doc ->> 'chave') = 0 THEN
    RAISE EXCEPTION 'o arquivo XML nao traz a chave % do documento', p_doc ->> 'chave' USING ERRCODE = '22023';
  END IF;
  v_r := credito_registrar_documento(p_tenant, p_por, p_conta, p_doc);
  v_sha := encode(sha256(convert_to(p_xml, 'UTF8')), 'hex');
  INSERT INTO nota_fiscal_xml (tenant_id, documento_id, chave, sha256, conteudo, bytes, origem, criado_por)
    VALUES (p_tenant, (v_r ->> 'documento_id')::uuid, p_doc ->> 'chave', v_sha, p_xml, octet_length(convert_to(p_xml, 'UTF8')), 'DOCUMENTO_DA_CONTA', p_por);
  RETURN v_r || jsonb_build_object('xml_sha256', v_sha);
END
$fn$;
REVOKE ALL ON FUNCTION public.credito_registrar_documento_com_xml(uuid, uuid, uuid, jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.credito_registrar_documento_com_xml(uuid, uuid, uuid, jsonb, text) TO service_role;
COMMENT ON FUNCTION public.credito_registrar_documento_com_xml(uuid, uuid, uuid, jsonb, text) IS
  'O "Enviar XML" da seção Créditos: credito_registrar_documento e a guarda do arquivo XML do documento (nota_fiscal_xml), numa transação.';

-- 6. O "Anexar XML" da nota importada antes (so o hash): o arquivo so entra se o sha256 for o gravado
CREATE OR REPLACE FUNCTION public.estoque_anexar_xml(p_tenant uuid, p_por uuid, p_nota uuid, p_xml text, p_destacados jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $fn$
DECLARE v_n record; v_sha text; v_preenchidas int := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('estoque:' || p_tenant::text, 0));
  SELECT id, numero, serie, chave, xml_sha256, origem INTO v_n FROM estoque_nota WHERE id = p_nota AND tenant_id = p_tenant;
  IF NOT FOUND THEN RAISE EXCEPTION 'a nota % nao e desta empresa', p_nota USING ERRCODE = '22023'; END IF;
  IF v_n.origem <> 'XML' OR v_n.xml_sha256 IS NULL THEN
    RAISE EXCEPTION 'a NF %-% foi lancada a mao, sem XML: nao ha arquivo a anexar', v_n.numero, v_n.serie USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM nota_fiscal_xml WHERE estoque_nota_id = p_nota) THEN
    RAISE EXCEPTION 'a NF %-% ja tem o arquivo XML guardado', v_n.numero, v_n.serie USING ERRCODE = '23505';
  END IF;
  IF p_xml IS NULL THEN RAISE EXCEPTION 'falta o texto do arquivo XML' USING ERRCODE = '22023'; END IF;
  v_sha := encode(sha256(convert_to(p_xml, 'UTF8')), 'hex');
  IF v_sha <> v_n.xml_sha256 THEN
    RAISE EXCEPTION 'o arquivo nao e o desta nota: o sha256 do arquivo (%) difere do gravado no aceite (%)', v_sha, v_n.xml_sha256 USING ERRCODE = '22023';
  END IF;
  IF strpos(p_xml, v_n.chave) = 0 THEN RAISE EXCEPTION 'o arquivo XML nao traz a chave % da nota', v_n.chave USING ERRCODE = '22023'; END IF;
  INSERT INTO nota_fiscal_xml (tenant_id, estoque_nota_id, chave, sha256, conteudo, bytes, origem, criado_por)
    VALUES (p_tenant, p_nota, v_n.chave, v_sha, p_xml, octet_length(convert_to(p_xml, 'UTF8')), 'ANEXADO', p_por);
  -- os destacados lidos do arquivo, SO onde estao nulos (o arquivo e o mesmo do aceite: e fato historico do documento)
  UPDATE estoque_nota_financeiro SET
      produtos_destacado = coalesce(produtos_destacado, (p_destacados ->> 'produtos')::numeric),
      icms_destacado = coalesce(icms_destacado, (p_destacados ->> 'icms')::numeric),
      pis_destacado = coalesce(pis_destacado, (p_destacados ->> 'pis')::numeric),
      cofins_destacado = coalesce(cofins_destacado, (p_destacados ->> 'cofins')::numeric),
      ipi_destacado = coalesce(ipi_destacado, (p_destacados ->> 'ipi')::numeric)
   WHERE nota_id = p_nota AND tenant_id = p_tenant
     AND (produtos_destacado IS NULL OR icms_destacado IS NULL OR pis_destacado IS NULL OR cofins_destacado IS NULL OR ipi_destacado IS NULL);
  GET DIAGNOSTICS v_preenchidas = ROW_COUNT;
  RETURN jsonb_build_object('nota_id', p_nota, 'xml_sha256', v_sha, 'destacados_preenchidos', v_preenchidas > 0);
END
$fn$;
REVOKE ALL ON FUNCTION public.estoque_anexar_xml(uuid, uuid, uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.estoque_anexar_xml(uuid, uuid, uuid, text, jsonb) TO service_role;
COMMENT ON FUNCTION public.estoque_anexar_xml(uuid, uuid, uuid, text, jsonb) IS
  'O "Anexar XML" da nota importada antes da guarda do arquivo: aceita o arquivo só se o sha256 for o gravado no aceite; guarda o arquivo e preenche os totais destacados que estiverem nulos. Não toca lote, parcela, conta nem crédito.';

DO $verifica$
DECLARE v_txt text; v_f text;
BEGIN
  SELECT string_agg(column_name || ' ' || data_type, ', ' ORDER BY column_name) INTO v_txt FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'nota_fiscal_xml';
  IF v_txt IS DISTINCT FROM 'bytes integer, chave text, conteudo text, created_at timestamp with time zone, criado_por uuid, documento_id uuid, estoque_nota_id uuid, id uuid, origem text, sha256 text, tenant_id uuid' THEN
    RAISE EXCEPTION 'verificacao 1: a nota_fiscal_xml tem outra forma: %', v_txt;
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.nota_fiscal_xml'::regclass) THEN RAISE EXCEPTION 'verificacao 2: a RLS da nota_fiscal_xml esta desligada.'; END IF;
  SELECT string_agg(policyname || ':' || cmd, ', ') INTO v_txt FROM pg_policies WHERE schemaname = 'public' AND tablename = 'nota_fiscal_xml';
  IF v_txt IS DISTINCT FROM 'nota_fiscal_xml_select_tenant:SELECT' THEN RAISE EXCEPTION 'verificacao 3: as politicas da nota_fiscal_xml sao outras: %', v_txt; END IF;
  SELECT string_agg(DISTINCT grantee, ', ') INTO v_txt FROM information_schema.role_table_grants
   WHERE table_schema = 'public' AND table_name = 'nota_fiscal_xml' AND grantee IN ('PUBLIC', 'anon', 'authenticated');
  IF v_txt IS NOT NULL THEN RAISE EXCEPTION 'verificacao 4: a nota_fiscal_xml esta aberta a %.', v_txt; END IF;
  SELECT string_agg(privilege_type, ', ' ORDER BY privilege_type) INTO v_txt FROM information_schema.role_table_grants
   WHERE table_schema = 'public' AND table_name = 'nota_fiscal_xml' AND grantee = 'service_role';
  IF v_txt IS DISTINCT FROM 'INSERT, SELECT' THEN RAISE EXCEPTION 'verificacao 5: o service_role tem % na nota_fiscal_xml (esperado INSERT, SELECT).', v_txt; END IF;
  SELECT string_agg(conname, ', ' ORDER BY conname) INTO v_txt FROM pg_constraint
   WHERE conrelid = 'public.nota_fiscal_xml'::regclass AND conname IN ('nota_fiscal_xml_hash_confere', 'nota_fiscal_xml_tamanho', 'nota_fiscal_xml_de_um_so',
         'nota_fiscal_xml_um_por_nota', 'nota_fiscal_xml_um_por_documento', 'nota_fiscal_xml_nota', 'nota_fiscal_xml_documento');
  IF v_txt IS DISTINCT FROM 'nota_fiscal_xml_de_um_so, nota_fiscal_xml_documento, nota_fiscal_xml_hash_confere, nota_fiscal_xml_nota, nota_fiscal_xml_tamanho, nota_fiscal_xml_um_por_documento, nota_fiscal_xml_um_por_nota' THEN
    RAISE EXCEPTION 'verificacao 6: as restricoes da nota_fiscal_xml sao %.', coalesce(v_txt, 'nenhuma');
  END IF;
  SELECT string_agg(tgname, ', ' ORDER BY tgname) INTO v_txt FROM pg_trigger WHERE tgrelid = 'public.nota_fiscal_xml'::regclass AND NOT tgisinternal;
  IF v_txt IS DISTINCT FROM 'nota_fiscal_xml_confere, nota_fiscal_xml_imutavel' THEN RAISE EXCEPTION 'verificacao 7: os gatilhos da nota_fiscal_xml sao %.', coalesce(v_txt, 'nenhum'); END IF;
  SELECT string_agg(column_name, ', ' ORDER BY column_name) INTO v_txt FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'estoque_nota_financeiro' AND data_type = 'numeric' AND is_nullable = 'YES'
     AND column_name IN ('produtos_destacado', 'icms_destacado', 'pis_destacado', 'cofins_destacado', 'ipi_destacado');
  IF v_txt IS DISTINCT FROM 'cofins_destacado, icms_destacado, ipi_destacado, pis_destacado, produtos_destacado' THEN
    RAISE EXCEPTION 'verificacao 8: as colunas dos destacados sao %.', coalesce(v_txt, 'nenhuma');
  END IF;
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid = 'public.estoque_registrar_nota_com_financeiro(uuid,uuid,jsonb,jsonb)'::regprocedure) <> '94f37fe43d49ffa0a1a1c3e54021e303' THEN
    RAISE EXCEPTION 'verificacao 9: o corpo da estoque_registrar_nota_com_financeiro nao e o desta migracao.';
  END IF;
  FOREACH v_f IN ARRAY ARRAY['public.estoque_registrar_nota_com_financeiro(uuid,uuid,jsonb,jsonb)', 'public.credito_registrar_documento_com_xml(uuid,uuid,uuid,jsonb,text)',
                             'public.estoque_anexar_xml(uuid,uuid,uuid,text,jsonb)'] LOOP
    SELECT string_agg(DISTINCT r.rolname, ', ' ORDER BY r.rolname) INTO v_txt
      FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a JOIN pg_roles r ON r.oid = a.grantee
     WHERE p.oid = v_f::regprocedure AND a.privilege_type = 'EXECUTE' AND r.rolname <> 'postgres';
    IF v_txt IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'verificacao 10: o EXECUTE da % e de % (esperado so service_role).', v_f, coalesce(v_txt, 'ninguem'); END IF;
  END LOOP;
  IF (SELECT prosecdef FROM pg_proc WHERE oid = 'public.estoque_registrar_nota_com_financeiro(uuid,uuid,jsonb,jsonb)'::regprocedure)
     OR (SELECT prosecdef FROM pg_proc WHERE oid = 'public.credito_registrar_documento_com_xml(uuid,uuid,uuid,jsonb,text)'::regprocedure)
     OR NOT (SELECT prosecdef FROM pg_proc WHERE oid = 'public.estoque_anexar_xml(uuid,uuid,uuid,text,jsonb)'::regprocedure)
     OR (SELECT proconfig FROM pg_proc WHERE oid = 'public.estoque_anexar_xml(uuid,uuid,uuid,text,jsonb)'::regprocedure) IS DISTINCT FROM ARRAY['search_path=public, pg_temp'] THEN
    RAISE EXCEPTION 'verificacao 11: o aceite e o documento sao SECURITY INVOKER; o anexar e SECURITY DEFINER com o search_path fixo.';
  END IF;
  IF (SELECT count(*) FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a JOIN pg_roles r ON r.oid = a.grantee
       WHERE p.oid IN ('public.nota_fiscal_xml_confere()'::regprocedure, 'public.nota_fiscal_xml_imutavel()'::regprocedure) AND a.privilege_type = 'EXECUTE'
         AND r.rolname IN ('anon', 'authenticated', 'service_role')) > 0 THEN
    RAISE EXCEPTION 'verificacao 12: as funcoes dos gatilhos nao podem ser executaveis por anon, authenticated ou service_role.';
  END IF;
  IF (SELECT count(*) FROM public.nota_fiscal_xml) <> 0 THEN RAISE EXCEPTION 'verificacao 13: a nota_fiscal_xml deveria nascer vazia.'; END IF;
END
$verifica$;

NOTIFY pgrst, 'reload schema';

COMMIT;
