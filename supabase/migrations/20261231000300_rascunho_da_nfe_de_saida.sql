-- 20261231000300_rascunho_da_nfe_de_saida.sql
--
-- O RASCUNHO DA NF-e DE SAIDA E A NUMERACAO DA EMPRESA (dono do produto, 29/12/2026: "a ideia e contratar uma API de emissao e fazer a
-- integracao. So que para o display, independente disso, eu tenho que ter a tela feita aqui no sistema"). A tela de emissao (Fiscal > Notas
-- fiscais) monta o rascunho a partir da venda; a API de emissao entra depois, pelo ponto de integracao EmissorDeNfe.
--
-- ==> NAO GRAVA DADO DE CONTA. So estrutura: duas tabelas vazias e uma funcao de gatilho. Nenhum UPDATE ou INSERT de dado, nada apagado (sem
--     DROP, sem DELETE, sem TRUNCATE). Nenhuma tabela existente muda de forma.
-- ==> A NOTA NAO MOVE O ESTOQUE (dono do produto, 31/12/2026, #649): nada aqui le ou escreve estoque_*; a unica baixa continua sendo a
--     finalizacao da producao em Pedidos.
-- ==> PRESSUPOE a 20261208000100 (fiscal_notas_saida, para o vinculo futuro da nota emitida). Sem esta migracao, as rotas /api/fiscal/nfe/*
--     respondem 409 com o aviso nomeado (AVISO_NFE_SEM_ESTRUTURA), nunca 500.
--
-- AS TABELAS (tenant_id, RLS ligada, so SELECT do tenant ou do super admin; nada a anon/authenticated; escrita so pelo service_role, nas rotas
-- que conferem o modulo fiscal):
--   fiscal_nfe_configuracao  a serie e o proximo numero da NF-e da empresa (NULOS, sem padrao: o rascunho recusa com o nome enquanto faltam;
--                            o numero definitivo e confirmado pela API).                                    service_role: SELECT, INSERT, UPDATE
--   fiscal_nfe_rascunho      o rascunho: o vinculo com a venda, os DADOS congelados na criacao (emitente, destinatario, itens e impostos da
--                            venda, numeracao), as ESCOLHAS da tela (inclusive as quantidades por item e os ajustes manuais com motivo), as
--                            PENDENCIAS nomeadas, a situacao e o HISTORICO (a auditoria da edicao manual: quem, quando, de, para, motivo; so
--                            cresce, o gatilho confere).                                                    service_role: SELECT, INSERT, UPDATE
--
-- A CONFECCAO DA NOTA (dono do produto, 29/12/2026: "alterar as quantidades, excluir itens e alterar manualmente o valor de cada item e os
-- valores dos impostos"; e, no ajuste: "nao necessariamente precisa ter varias notas ... a nota e a ultima instancia"): a nota abre com todos os
-- itens da venda e as quantidades cheias, e quem a confecciona ajusta. UMA VENDA PODE GERAR VARIAS NOTAS: nao ha indice unico por venda. O saldo
-- a faturar (vendido menos as notas nao descartadas) e so informativo, calculado pelo servidor; passar dele e aviso, nao bloqueio. O indice por
-- venda (nao unico) serve a essa leitura. A nota nao altera a venda, os boletos do caixa nem a DRE.
--
-- A SITUACAO: RASCUNHO (com pendencia), PRONTA (sem pendencia: CHECK), DESCARTADA (descartar nao apaga e devolve o saldo) e EMITIDA (reservada
-- para a API: exige o vinculo com a fiscal_notas_saida, CHECK). O gatilho confere que a venda e da mesma empresa (nenhuma empresa monta rascunho
-- com venda de outra), que DESCARTADA e EMITIDA nao mudam mais e que o historico so cresce (nada e apagado nem reescrito).
--
-- GUARDA (aborta, nada e alterado): falta a tenants, a users, a sales, a fiscal_notas_saida (com o UNIQUE (id, tenant_id)) ou as funcoes de
-- RLS; uma tabela nova ja existe com outra forma.
-- VERIFICACAO (aborta): a forma das tabelas, RLS, a politica unica, nada a anon/authenticated, os privilegios exatos do service_role, as
-- CHECKs da situacao e do historico, o indice por venda e NENHUM indice unico por venda (o faturamento parcial), o gatilho e a funcao fechada
-- por RPC, as chaves estrangeiras, nenhuma ligacao com o estoque, e as tabelas vazias.

BEGIN;

DO $guarda$
DECLARE v_falta text; v_t text; v_forma text;
  v_esperado jsonb := '{
    "fiscal_nfe_configuracao": "atualizado_por uuid, proximo_numero integer, serie integer, tenant_id uuid, updated_at timestamp with time zone",
    "fiscal_nfe_rascunho": "atualizado_em timestamp with time zone, atualizado_por uuid, criado_em timestamp with time zone, criado_por uuid, dados jsonb, destinatario_nome text, escolhas jsonb, historico jsonb, id uuid, nota_saida_id uuid, pendencias jsonb, sale_id uuid, situacao text, tenant_id uuid, valor_total numeric"
  }';
BEGIN
  SELECT string_agg(t, ', ') INTO v_falta
    FROM unnest(ARRAY['public.tenants', 'public.users', 'public.sales', 'public.fiscal_notas_saida']) t WHERE to_regclass(t) IS NULL;
  IF v_falta IS NULL THEN
    SELECT string_agg(f, ', ') INTO v_falta FROM unnest(ARRAY['public.get_auth_tenant_id()', 'public.is_super_admin()']) f WHERE to_regprocedure(f) IS NULL;
  END IF;
  IF v_falta IS NOT NULL THEN
    RAISE EXCEPTION 'guarda: falta(m) % no banco % (usuario %). Nada foi alterado.', v_falta, current_database(), current_user;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.fiscal_notas_saida'::regclass AND contype = 'u'
                  AND pg_get_constraintdef(oid) = 'UNIQUE (id, tenant_id)') THEN
    RAISE EXCEPTION 'guarda: a fiscal_notas_saida nao tem o UNIQUE (id, tenant_id) que o vinculo da nota emitida usa. Nada foi alterado.';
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

-- 1. A numeracao da NF-e da empresa (sem padrao)
CREATE TABLE IF NOT EXISTS public.fiscal_nfe_configuracao (
  tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  serie integer CONSTRAINT fiscal_nfe_configuracao_serie_faixa CHECK (serie BETWEEN 0 AND 999),
  proximo_numero integer CONSTRAINT fiscal_nfe_configuracao_numero_faixa CHECK (proximo_numero BETWEEN 1 AND 999999999),
  atualizado_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. O rascunho
CREATE TABLE IF NOT EXISTS public.fiscal_nfe_rascunho (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  sale_id uuid REFERENCES public.sales(id) ON DELETE SET NULL,
  situacao text NOT NULL CONSTRAINT fiscal_nfe_rascunho_situacao_lista CHECK (situacao IN ('RASCUNHO', 'PRONTA', 'DESCARTADA', 'EMITIDA')),
  dados jsonb NOT NULL CONSTRAINT fiscal_nfe_rascunho_dados_objeto CHECK (jsonb_typeof(dados) = 'object'),
  escolhas jsonb NOT NULL CONSTRAINT fiscal_nfe_rascunho_escolhas_objeto CHECK (jsonb_typeof(escolhas) = 'object'),
  pendencias jsonb NOT NULL CONSTRAINT fiscal_nfe_rascunho_pendencias_lista CHECK (jsonb_typeof(pendencias) = 'array'),
  historico jsonb NOT NULL DEFAULT '[]'::jsonb CONSTRAINT fiscal_nfe_rascunho_historico_lista CHECK (jsonb_typeof(historico) = 'array'),
  valor_total numeric,
  destinatario_nome text,
  nota_saida_id uuid,
  criado_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fiscal_nfe_rascunho_pronta_sem_pendencia CHECK (situacao <> 'PRONTA' OR jsonb_array_length(pendencias) = 0),
  CONSTRAINT fiscal_nfe_rascunho_emitida_com_nota CHECK ((situacao = 'EMITIDA') = (nota_saida_id IS NOT NULL)),
  CONSTRAINT fiscal_nfe_rascunho_nota_da_empresa FOREIGN KEY (nota_saida_id, tenant_id) REFERENCES public.fiscal_notas_saida(id, tenant_id) ON DELETE RESTRICT
);
-- o faturamento parcial: varias notas por venda; o indice NAO e unico (serve a leitura do saldo a faturar)
CREATE INDEX IF NOT EXISTS fiscal_nfe_rascunho_por_venda ON public.fiscal_nfe_rascunho (tenant_id, sale_id) WHERE sale_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS fiscal_nfe_rascunho_por_empresa ON public.fiscal_nfe_rascunho (tenant_id, atualizado_em DESC);

COMMENT ON TABLE public.fiscal_nfe_configuracao IS
  'A serie e o proximo numero da NF-e da empresa (dono do produto, 29/12/2026). Nulos = nao informados: o rascunho recusa com o nome. O numero definitivo e confirmado pela API de emissao.';
COMMENT ON TABLE public.fiscal_nfe_rascunho IS
  'O rascunho da NF-e de saida (dono do produto, 29/12/2026): dados congelados da venda (itens, impostos gravados na formacao de preco, parcelas), emitente e destinatario, as escolhas da tela (quantidades por item e ajustes manuais com motivo), as pendencias nomeadas e o historico da edicao manual. Uma venda gera varias notas (faturamento parcial). Nao move o estoque (#649) nem altera a venda. Escrita so pelo service_role.';

-- RLS e privilegios
DO $acesso$
DECLARE v_t text;
BEGIN
  FOREACH v_t IN ARRAY ARRAY['fiscal_nfe_configuracao', 'fiscal_nfe_rascunho'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_t);
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = v_t AND policyname = v_t || '_select_tenant') THEN
      EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT USING (tenant_id = public.get_auth_tenant_id() OR public.is_super_admin())', v_t || '_select_tenant', v_t);
    END IF;
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', v_t);
    EXECUTE format('REVOKE ALL ON public.%I FROM service_role', v_t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.%I TO service_role', v_t);
  END LOOP;
END
$acesso$;

-- O gatilho: a venda e da mesma empresa; DESCARTADA e EMITIDA nao mudam mais; a empresa e a venda de um rascunho nao trocam; o historico so cresce.
CREATE OR REPLACE FUNCTION public.fiscal_nfe_rascunho_confere()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $fn$
BEGIN
  -- a venda apagada: a chave estrangeira (ON DELETE SET NULL) zera o vinculo por dentro do gatilho dela; so isso passa por aqui
  IF TG_OP = 'UPDATE' AND pg_trigger_depth() > 1 AND NEW.sale_id IS NULL AND OLD.sale_id IS NOT NULL
     AND (to_jsonb(NEW) - 'sale_id') = (to_jsonb(OLD) - 'sale_id') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF OLD.situacao IN ('DESCARTADA', 'EMITIDA') THEN
      RAISE EXCEPTION 'o rascunho % esta %: nao muda mais', OLD.id, lower(OLD.situacao) USING ERRCODE = '42501';
    END IF;
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id OR NEW.sale_id IS DISTINCT FROM OLD.sale_id THEN
      RAISE EXCEPTION 'o rascunho % nao troca de empresa nem de venda', OLD.id USING ERRCODE = '42501';
    END IF;
    -- a auditoria: as entradas antigas ficam como estavam, na mesma ordem; so se acrescenta no fim
    IF jsonb_array_length(NEW.historico) < jsonb_array_length(OLD.historico)
       OR coalesce((SELECT jsonb_agg(x.e ORDER BY x.i) FROM jsonb_array_elements(NEW.historico) WITH ORDINALITY x(e, i)
                     WHERE x.i <= jsonb_array_length(OLD.historico)), '[]'::jsonb) IS DISTINCT FROM OLD.historico THEN
      RAISE EXCEPTION 'o historico do rascunho % so cresce: nada e apagado nem reescrito', OLD.id USING ERRCODE = '42501';
    END IF;
  END IF;
  IF NEW.sale_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sales WHERE id = NEW.sale_id AND tenant_id = NEW.tenant_id) THEN
    RAISE EXCEPTION 'a venda % nao e desta empresa: o rascunho nao se monta com venda de outra', NEW.sale_id USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END
$fn$;
REVOKE ALL ON FUNCTION public.fiscal_nfe_rascunho_confere() FROM PUBLIC, anon, authenticated, service_role;
CREATE OR REPLACE TRIGGER fiscal_nfe_rascunho_confere BEFORE INSERT OR UPDATE ON public.fiscal_nfe_rascunho
  FOR EACH ROW EXECUTE FUNCTION public.fiscal_nfe_rascunho_confere();

DO $verifica$
DECLARE v_t text; v_txt text;
  v_esperado jsonb := '{
    "fiscal_nfe_configuracao": "atualizado_por uuid, proximo_numero integer, serie integer, tenant_id uuid, updated_at timestamp with time zone",
    "fiscal_nfe_rascunho": "atualizado_em timestamp with time zone, atualizado_por uuid, criado_em timestamp with time zone, criado_por uuid, dados jsonb, destinatario_nome text, escolhas jsonb, historico jsonb, id uuid, nota_saida_id uuid, pendencias jsonb, sale_id uuid, situacao text, tenant_id uuid, valor_total numeric"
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
    IF v_txt IS DISTINCT FROM 'INSERT, SELECT, UPDATE' THEN RAISE EXCEPTION 'verificacao 5: o service_role tem % na % (esperado INSERT, SELECT, UPDATE).', v_txt, v_t; END IF;
  END LOOP;
  SELECT string_agg(conname, ', ' ORDER BY conname) INTO v_txt FROM pg_constraint
   WHERE conrelid = 'public.fiscal_nfe_rascunho'::regclass AND contype = 'c'
     AND conname IN ('fiscal_nfe_rascunho_situacao_lista', 'fiscal_nfe_rascunho_pronta_sem_pendencia', 'fiscal_nfe_rascunho_emitida_com_nota', 'fiscal_nfe_rascunho_historico_lista');
  IF v_txt IS DISTINCT FROM 'fiscal_nfe_rascunho_emitida_com_nota, fiscal_nfe_rascunho_historico_lista, fiscal_nfe_rascunho_pronta_sem_pendencia, fiscal_nfe_rascunho_situacao_lista' THEN
    RAISE EXCEPTION 'verificacao 6: as CHECKs da situacao e do historico sao outras: %', v_txt;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'fiscal_nfe_rascunho_por_venda' AND indexdef LIKE '%(tenant_id, sale_id)%')
     OR EXISTS (SELECT 1 FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid WHERE i.indrelid = 'public.fiscal_nfe_rascunho'::regclass AND i.indisunique
                 AND pg_get_indexdef(i.indexrelid) LIKE '%sale_id%') THEN
    RAISE EXCEPTION 'verificacao 7: o indice da venda e outro (falta o fiscal_nfe_rascunho_por_venda, ou ha indice UNICO com a venda: o faturamento parcial pede varias notas por venda).';
  END IF;
  SELECT count(*) INTO v_txt FROM pg_trigger WHERE NOT tgisinternal AND tgenabled = 'O' AND tgrelid = 'public.fiscal_nfe_rascunho'::regclass
     AND tgname = 'fiscal_nfe_rascunho_confere' AND tgfoid = 'public.fiscal_nfe_rascunho_confere()'::regprocedure;
  IF v_txt::int <> 1 THEN RAISE EXCEPTION 'verificacao 8: o gatilho do rascunho nao esta ligado.'; END IF;
  IF has_function_privilege('anon', 'public.fiscal_nfe_rascunho_confere()', 'EXECUTE') OR has_function_privilege('authenticated', 'public.fiscal_nfe_rascunho_confere()', 'EXECUTE')
     OR has_function_privilege('service_role', 'public.fiscal_nfe_rascunho_confere()', 'EXECUTE') THEN
    RAISE EXCEPTION 'verificacao 9: a funcao do gatilho esta aberta por RPC.';
  END IF;
  IF (SELECT prosecdef FROM pg_proc WHERE oid = 'public.fiscal_nfe_rascunho_confere()'::regprocedure) THEN RAISE EXCEPTION 'verificacao 10: a funcao do gatilho e SECURITY DEFINER.'; END IF;
  SELECT string_agg(c.confrelid::regclass::text, ', ' ORDER BY c.confrelid::regclass::text) INTO v_txt FROM pg_constraint c
   WHERE c.conrelid IN ('public.fiscal_nfe_rascunho'::regclass, 'public.fiscal_nfe_configuracao'::regclass) AND c.contype = 'f';
  IF v_txt IS DISTINCT FROM 'fiscal_notas_saida, sales, tenants, tenants, users, users, users' THEN
    RAISE EXCEPTION 'verificacao 11: as chaves estrangeiras sao outras (%): o rascunho so se liga a empresa, a venda, aos usuarios e a nota emitida.', v_txt;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc WHERE oid = 'public.fiscal_nfe_rascunho_confere()'::regprocedure AND prosrc ~* 'estoque') THEN
    RAISE EXCEPTION 'verificacao 12: a funcao do gatilho menciona o estoque (a nota nao move o estoque, #649).';
  END IF;
  IF (SELECT count(*) FROM public.fiscal_nfe_rascunho) + (SELECT count(*) FROM public.fiscal_nfe_configuracao) > 0 THEN
    RAISE NOTICE 'rascunho da NF-e: as tabelas ja tinham linhas (reaplicacao); nada foi gravado por esta migracao.';
  END IF;
  RAISE NOTICE 'rascunho da NF-e: duas tabelas, RLS, privilegios, CHECKs, indice por venda (nao unico) e gatilho conferidos; % rascunho(s), % numeracao(oes).',
    (SELECT count(*) FROM public.fiscal_nfe_rascunho), (SELECT count(*) FROM public.fiscal_nfe_configuracao);
END
$verifica$;

NOTIFY pgrst, 'reload schema';

COMMIT;
