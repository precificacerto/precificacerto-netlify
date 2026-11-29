-- 20261128000001_dicionario_do_agente.sql
--
-- O DICIONARIO DO AGENTE (dono do produto, pedido 0060, 28/11/2026): palavra do vendedor -> REFERENCIA UNICA do catalogo. O agente para de
-- interpretar o que e consulta: a expressao dita ("incolor 6 mm") e procurada aqui ANTES do modelo; achou = usa sem perguntar e diz o que
-- entendeu; nao achou = pergunta, nunca chuta.
--
-- ESTA MIGRACAO E SO ADITIVA: uma funcao, uma tabela, os indices, o gatilho e as politicas. Nao toca em nenhuma tabela existente, nao apaga, nao
-- altera nem grava dado (a CARGA do dicionario geral e a ENTREGA 2, um .sql a parte).
--
-- A TABELA public.orcamentista_dicionario:
--   tenant_id            uuid NULL   NULO = dicionario GERAL (da plataforma); preenchido = da EMPRESA. FK para tenants, ON DELETE RESTRICT.
--   tipo                 text        VIDRO | TIPOLOGIA | COR | ACIONAMENTO | ABERTURA (CHECK).
--   expressao            text        como foi escrita (aparada, 1 a 120 caracteres).
--   expressao_normalizada text       GERADA: sem acento, sem caixa, espacos colapsados (orcamentista_normalizar_expressao). E por ela que se procura.
--   referencia           text        a referencia unica do catalogo (vidro: codigo_wvetro, ex. VFIN06; tipologia: o codigo, ex. DP-02; cor: o nome
--                                    canonico da cor do fornecedor; acionamento e abertura: a chave do motor). EXISTIR no catalogo e conferido na
--                                    GRAVACAO (a rota, que oferece a lista do catalogo) e na carga - nao ha FK: a referencia e texto de catalogo,
--                                    nao chave, e o catalogo e removivel pelo arrasto soberano (20261031000003).
--   ativo                boolean     desativar, nunca apagar: o DELETE nao tem politica nem privilegio para quem nao e service_role.
--   criado_por/criado_em, atualizado_por/atualizado_em.
--   UNICIDADE: uma expressao ATIVA por (escopo, tipo): (coalesce(tenant_id, zeros), tipo, expressao_normalizada) WHERE ativo. A desativada libera a expressao.
--
-- ISOLAMENTO (inviolavel): o gatilho recusa trocar tenant_id, tipo, criado_por e criado_em depois de criada a linha. RLS:
--   SELECT  super admin; ou a linha GERAL; ou a da PROPRIA empresa (tenant_id = get_auth_tenant_id()).
--   INSERT/UPDATE  o GERAL so o super admin; o da EMPRESA so o admin DELA (is_tenant_admin() e tenant_id = get_auth_tenant_id()). Nenhuma politica de DELETE.
--   Privilegios: anon nada; authenticated SELECT, INSERT, UPDATE (nunca DELETE); service_role tudo (as rotas do servidor).
--
-- GUARDA (aborta, nada e alterado): faltam tenants, users ou as tres funcoes da RLS (is_super_admin, is_tenant_admin, get_auth_tenant_id); a
-- tabela ja existe com outra forma. VERIFICACAO (aborta): colunas e tipos, CHECKs, unicidade parcial, RLS ligada, as tres politicas e nenhuma de
-- DELETE, os privilegios, a funcao IMMUTABLE e seus casos, e o gatilho.
--
-- ASCII: tudo dentro dos corpos $fn$ e ASCII (a colagem pelo SQL Editor no Windows reescreve o que nao e ASCII - migracao.md, Parte III).
-- Os acentos da normalizacao vao como escapes U&'\00E1'.
--
-- APLICAR: pelo SQL Editor ou conector, inteiro. Idempotente. NAO APLICADA por quem a escreveu. O PR nomeia esta migracao e o que quebra sem ela
-- (sem a tabela o codigo le a AUSENCIA como dicionario vazio e segue como hoje).

BEGIN;

DO $guarda$
DECLARE
  f text;
BEGIN
  IF to_regclass('public.tenants') IS NULL OR to_regclass('public.users') IS NULL THEN
    RAISE EXCEPTION 'guarda: tenants ou users ausente em % (usuario %). Nada foi alterado.', current_database(), current_user;
  END IF;
  FOREACH f IN ARRAY ARRAY['public.is_super_admin()', 'public.is_tenant_admin()', 'public.get_auth_tenant_id()'] LOOP
    IF to_regprocedure(f) IS NULL THEN
      RAISE EXCEPTION 'guarda: a funcao % nao existe em % (usuario %). Nada foi alterado.', f, current_database(), current_user;
    END IF;
  END LOOP;
  IF to_regclass('public.orcamentista_dicionario') IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orcamentista_dicionario' AND column_name = 'expressao_normalizada') THEN
    RAISE EXCEPTION 'guarda: orcamentista_dicionario ja existe com outra forma em % (usuario %). Nada foi alterado.', current_database(), current_user;
  END IF;
END
$guarda$;

-- -- 1. a normalizacao: sem acento, sem caixa, espacos colapsados ------------------------------------------
CREATE OR REPLACE FUNCTION public.orcamentista_normalizar_expressao(p text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = pg_catalog, public
AS $fn$
  SELECT lower(btrim(regexp_replace(
    translate(p,
      U&'\00C1\00C0\00C2\00C3\00C4\00C9\00C8\00CA\00CB\00CD\00CC\00CE\00CF\00D3\00D2\00D4\00D5\00D6\00DA\00D9\00DB\00DC\00C7\00D1\00E1\00E0\00E2\00E3\00E4\00E9\00E8\00EA\00EB\00ED\00EC\00EE\00EF\00F3\00F2\00F4\00F5\00F6\00FA\00F9\00FB\00FC\00E7\00F1',
      'AAAAAEEEEIIIIOOOOOUUUUCNaaaaaeeeeiiiiooooouuuucn'),
    '\s+', ' ', 'g')))
$fn$;
REVOKE ALL ON FUNCTION public.orcamentista_normalizar_expressao(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.orcamentista_normalizar_expressao(text) TO authenticated, service_role;

-- -- 2. a tabela -----------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.orcamentista_dicionario (
  id                    uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             uuid        NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  tipo                  text        NOT NULL CONSTRAINT orcamentista_dicionario_tipo CHECK (tipo IN ('VIDRO', 'TIPOLOGIA', 'COR', 'ACIONAMENTO', 'ABERTURA')),
  expressao             text        NOT NULL CONSTRAINT orcamentista_dicionario_expressao_forma CHECK (expressao ~ '^\S(.*\S)?$' AND char_length(expressao) <= 120),
  expressao_normalizada text        GENERATED ALWAYS AS (public.orcamentista_normalizar_expressao(expressao)) STORED,
  referencia            text        NOT NULL CONSTRAINT orcamentista_dicionario_referencia_forma CHECK (referencia ~ '^\S(.*\S)?$' AND char_length(referencia) <= 120),
  ativo                 boolean     NOT NULL DEFAULT true,
  criado_por            uuid        NULL,
  criado_em             timestamptz NOT NULL DEFAULT now(),
  atualizado_por        uuid        NULL,
  atualizado_em         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT orcamentista_dicionario_normalizada_nao_vazia CHECK (expressao_normalizada <> '')
);
CREATE UNIQUE INDEX IF NOT EXISTS orcamentista_dicionario_expressao_ativa_key
  ON public.orcamentista_dicionario ((coalesce(tenant_id, '00000000-0000-0000-0000-000000000000'::uuid)), tipo, expressao_normalizada) WHERE ativo;
CREATE INDEX IF NOT EXISTS orcamentista_dicionario_busca_idx ON public.orcamentista_dicionario (tipo, expressao_normalizada) WHERE ativo;
CREATE INDEX IF NOT EXISTS orcamentista_dicionario_tenant_idx ON public.orcamentista_dicionario (tenant_id);

-- -- 3. o gatilho: o que identifica a linha nao muda; atualizado_em acompanha -------------------------------------
CREATE OR REPLACE FUNCTION public.orcamentista_dicionario_guarda()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $fn$
BEGIN
  IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id OR NEW.tipo IS DISTINCT FROM OLD.tipo
     OR NEW.criado_por IS DISTINCT FROM OLD.criado_por OR NEW.criado_em IS DISTINCT FROM OLD.criado_em THEN
    RAISE EXCEPTION 'dicionario: a empresa, o tipo e quem criou nao mudam (desative esta linha e crie outra)' USING ERRCODE = '23514';
  END IF;
  NEW.atualizado_em := now();
  RETURN NEW;
END
$fn$;
REVOKE ALL ON FUNCTION public.orcamentista_dicionario_guarda() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS orcamentista_dicionario_guarda ON public.orcamentista_dicionario;
CREATE TRIGGER orcamentista_dicionario_guarda BEFORE UPDATE ON public.orcamentista_dicionario FOR EACH ROW EXECUTE FUNCTION public.orcamentista_dicionario_guarda();

-- -- 4. RLS: o geral so o super admin escreve; o da empresa so o admin dela; ninguem apaga -----------------------
ALTER TABLE public.orcamentista_dicionario ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS orcamentista_dicionario_select ON public.orcamentista_dicionario;
DROP POLICY IF EXISTS orcamentista_dicionario_insert ON public.orcamentista_dicionario;
DROP POLICY IF EXISTS orcamentista_dicionario_update ON public.orcamentista_dicionario;
CREATE POLICY orcamentista_dicionario_select ON public.orcamentista_dicionario FOR SELECT
  USING (public.is_super_admin() OR tenant_id IS NULL OR tenant_id = public.get_auth_tenant_id());
CREATE POLICY orcamentista_dicionario_insert ON public.orcamentista_dicionario FOR INSERT
  WITH CHECK ((tenant_id IS NULL AND public.is_super_admin()) OR (tenant_id IS NOT NULL AND tenant_id = public.get_auth_tenant_id() AND public.is_tenant_admin()));
CREATE POLICY orcamentista_dicionario_update ON public.orcamentista_dicionario FOR UPDATE
  USING ((tenant_id IS NULL AND public.is_super_admin()) OR (tenant_id IS NOT NULL AND tenant_id = public.get_auth_tenant_id() AND public.is_tenant_admin()))
  WITH CHECK ((tenant_id IS NULL AND public.is_super_admin()) OR (tenant_id IS NOT NULL AND tenant_id = public.get_auth_tenant_id() AND public.is_tenant_admin()));
REVOKE ALL ON public.orcamentista_dicionario FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.orcamentista_dicionario TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.orcamentista_dicionario TO service_role;

-- -- 5. a verificacao: aborta se qualquer parte nao for a esperada -----------------------------------------------
DO $verifica$
DECLARE
  n int;
BEGIN
  SELECT count(*) INTO n FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orcamentista_dicionario'
    AND (column_name, data_type, is_nullable) IN (('id','uuid','NO'),('tenant_id','uuid','YES'),('tipo','text','NO'),('expressao','text','NO'),('expressao_normalizada','text','YES'),
      ('referencia','text','NO'),('ativo','boolean','NO'),('criado_por','uuid','YES'),('criado_em','timestamp with time zone','NO'),('atualizado_por','uuid','YES'),('atualizado_em','timestamp with time zone','NO'));
  IF n <> 11 THEN RAISE EXCEPTION 'verificacao 1: as colunas de orcamentista_dicionario nao sao as esperadas (%/11).', n; END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orcamentista_dicionario' AND column_name = 'expressao_normalizada' AND is_generated = 'ALWAYS') THEN
    RAISE EXCEPTION 'verificacao 2: expressao_normalizada nao e coluna gerada.';
  END IF;
  SELECT count(*) INTO n FROM pg_constraint WHERE conrelid = 'public.orcamentista_dicionario'::regclass AND conname IN
    ('orcamentista_dicionario_tipo', 'orcamentista_dicionario_expressao_forma', 'orcamentista_dicionario_referencia_forma', 'orcamentista_dicionario_normalizada_nao_vazia');
  IF n <> 4 THEN RAISE EXCEPTION 'verificacao 3: faltam CHECKs (%/4).', n; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'orcamentista_dicionario_expressao_ativa_key' AND indexdef ILIKE '%UNIQUE%' AND indexdef ILIKE '%WHERE%ativo%') THEN
    RAISE EXCEPTION 'verificacao 4: falta a unicidade parcial da expressao ativa.';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.orcamentista_dicionario'::regclass) THEN RAISE EXCEPTION 'verificacao 5: a RLS nao esta ligada.'; END IF;
  SELECT count(*) INTO n FROM pg_policies WHERE schemaname = 'public' AND tablename = 'orcamentista_dicionario';
  IF n <> 3 THEN RAISE EXCEPTION 'verificacao 6: as politicas sao % (esperado 3: select, insert, update).', n; END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'orcamentista_dicionario' AND cmd IN ('DELETE', 'ALL')) THEN
    RAISE EXCEPTION 'verificacao 7: ha politica de DELETE ou ALL: o dicionario desativa, nunca apaga.';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.role_table_grants WHERE table_schema = 'public' AND table_name = 'orcamentista_dicionario' AND grantee = 'anon')
     OR has_table_privilege('authenticated', 'public.orcamentista_dicionario', 'DELETE')
     OR NOT has_table_privilege('authenticated', 'public.orcamentista_dicionario', 'SELECT')
     OR NOT has_table_privilege('service_role', 'public.orcamentista_dicionario', 'DELETE') THEN
    RAISE EXCEPTION 'verificacao 8: os privilegios nao sao os esperados (anon nada; authenticated sem DELETE; service_role tudo).';
  END IF;
  IF (SELECT provolatile FROM pg_proc WHERE oid = 'public.orcamentista_normalizar_expressao(text)'::regprocedure) <> 'i' THEN RAISE EXCEPTION 'verificacao 9: a normalizacao nao e IMMUTABLE.'; END IF;
  IF public.orcamentista_normalizar_expressao('  Incolor   6 MM ') <> 'incolor 6 mm'
     OR public.orcamentista_normalizar_expressao(U&'Mini-Boreal \00C1\00E9\00E7\00E3o') <> 'mini-boreal aecao'
     OR public.orcamentista_normalizar_expressao(U&'JANELA DE CORRER 2 FOLHAS \00C7') <> 'janela de correr 2 folhas c' THEN
    RAISE EXCEPTION 'verificacao 10: a normalizacao nao deu o esperado nos casos.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.orcamentista_dicionario'::regclass AND tgname = 'orcamentista_dicionario_guarda' AND NOT tgisinternal) THEN
    RAISE EXCEPTION 'verificacao 11: falta o gatilho.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'orcamentista_dicionario' AND cmd = 'INSERT'
       AND with_check ILIKE '%is_super_admin%' AND with_check ILIKE '%is_tenant_admin%' AND with_check ILIKE '%get_auth_tenant_id%') THEN
    RAISE EXCEPTION 'verificacao 12: a politica de INSERT nao separa o geral (super admin) do da empresa (admin dela).';
  END IF;
  RAISE NOTICE 'ok: orcamentista_dicionario criada e verificada (colunas, CHECKs, unicidade parcial, RLS com 3 politicas, sem DELETE, privilegios, normalizacao, gatilho)';
END
$verifica$;

-- -- 6. o ledger: a aplicacao pelo SQL Editor tambem fica registrada (pedido 0060) ------------------------------
DO $ledger$
BEGIN
  IF to_regclass('supabase_migrations.schema_migrations') IS NOT NULL THEN
    INSERT INTO supabase_migrations.schema_migrations (version, name, created_by)
    VALUES ('20261128000001', '20261128000001_dicionario_do_agente', 'sql-editor') ON CONFLICT (version) DO NOTHING;
  END IF;
END
$ledger$;

COMMIT;
