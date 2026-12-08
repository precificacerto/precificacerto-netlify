-- MÃOS DE OBRA PRODUTIVAS — as vertentes de produção (dono do produto, 08/12/2026).
-- A empresa tem UM escritório e VÁRIAS vertentes de produção (ex.: "Alumínio", "Vidro", "Serralheria"), cada uma com o
-- seu grupo de pessoas. Cada vertente tem rótulo próprio, o seu custo (os lançamentos do grupo de mão de obra produtiva
-- marcados com ela) e os seus minutos. O custo por minuto dela = média mensal do Hub ÷ minutos dela.
--
-- O QUE FAZ (só acrescenta; nada é apagado, nenhum dado existente é reescrito)
--   1. public.mao_de_obra_produtiva — as vertentes da empresa. Uma linha pode ser a PRINCIPAL (no máximo uma por empresa):
--      ela só guarda o RÓTULO, porque os minutos dela continuam em tenant_settings (monthly_workload, workload_unit,
--      num_productive_employees), como sempre foram. As outras guardam funcionários e horas por funcionário no mês.
--      Sem linha principal = a principal se chama "Principal" (a tela cria a linha quando alguém a renomeia).
--   2. cash_entries.mao_de_obra_id — a vertente do lançamento do grupo MAO_DE_OBRA_PRODUTIVA. NULL = a principal: tudo o
--      que já foi lançado continua sendo da principal, e o custo por minuto de hoje não muda.
--   3. orcamentista_materia_prima.mao_de_obra_id — a vertente da família da empresa no orçamentista. NULL = a principal.
--
-- ACESSO
--   mao_de_obra_produtiva: RLS ligada; SELECT pelo tenant da sessão (o Hub, o fluxo de caixa e o preço leem no navegador).
--   Sem política de INSERT/UPDATE/DELETE: grava só a rota /api/maos-de-obra (admin da empresa, conferido no servidor).
--   As duas colunas novas têm FK COMPOSTA (mao_de_obra_id, tenant_id): um lançamento não aponta vertente de outra empresa.
--   ON DELETE RESTRICT: vertente com lançamento ou família não se apaga; arquiva-se (arquivada_em).
BEGIN;

DO $guarda$
BEGIN
  IF to_regclass('public.cash_entries') IS NULL OR to_regclass('public.orcamentista_materia_prima') IS NULL
     OR to_regclass('public.tenants') IS NULL THEN
    RAISE EXCEPTION 'dependencia ausente: cash_entries, orcamentista_materia_prima ou tenants. Nada foi criado.';
  END IF;
  IF to_regprocedure('public.get_auth_tenant_id()') IS NULL THEN
    RAISE EXCEPTION 'dependencia ausente: public.get_auth_tenant_id(). Nada foi criado.';
  END IF;
  -- Rodar de novo é permitido (IF NOT EXISTS); uma tabela de mesmo nome com OUTRO desenho, não.
  IF to_regclass('public.mao_de_obra_produtiva') IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
                       AND table_name = 'mao_de_obra_produtiva' AND column_name = 'horas_mensais_por_funcionario') THEN
    RAISE EXCEPTION 'mao_de_obra_produtiva ja existe e nao e desta migracao. Nada foi criado.';
  END IF;
END
$guarda$;

-- 1. as vertentes ----------------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.mao_de_obra_produtiva (
  id                             uuid        NOT NULL DEFAULT gen_random_uuid(),
  tenant_id                      uuid        NOT NULL,
  nome                           text        NOT NULL,
  principal                      boolean     NOT NULL DEFAULT false,
  ordem                          integer     NOT NULL DEFAULT 1,
  funcionarios                   integer,
  horas_mensais_por_funcionario  numeric(10,2),
  arquivada_em                   timestamptz,
  criado_em                      timestamptz NOT NULL DEFAULT now(),
  atualizado_em                  timestamptz NOT NULL DEFAULT now(),
  atualizado_por                 uuid,
  CONSTRAINT mao_de_obra_produtiva_pkey             PRIMARY KEY (id),
  CONSTRAINT mao_de_obra_produtiva_id_tenant_key    UNIQUE (id, tenant_id),
  CONSTRAINT mao_de_obra_produtiva_tenant_fkey      FOREIGN KEY (tenant_id) REFERENCES public.tenants (id) ON DELETE CASCADE,
  CONSTRAINT mao_de_obra_produtiva_nome_forma       CHECK (nome = btrim(nome) AND char_length(nome) BETWEEN 1 AND 60),
  CONSTRAINT mao_de_obra_produtiva_ordem_positiva   CHECK (ordem >= 1),
  -- A principal lê os minutos de tenant_settings; as outras são obrigadas a ter os seus. O IS NOT NULL é explícito:
  -- num CHECK, NULL não reprova, e "horas > 0" com horas vazias passaria (o caso 2 do harness pegou isso).
  CONSTRAINT mao_de_obra_produtiva_minutos_de_quem  CHECK (
    (principal AND funcionarios IS NULL AND horas_mensais_por_funcionario IS NULL)
    OR (NOT principal AND funcionarios IS NOT NULL AND horas_mensais_por_funcionario IS NOT NULL
        AND funcionarios >= 1 AND horas_mensais_por_funcionario > 0)
  ),
  CONSTRAINT mao_de_obra_produtiva_principal_ativa  CHECK (NOT (principal AND arquivada_em IS NOT NULL))
);
COMMENT ON TABLE public.mao_de_obra_produtiva IS
  'As vertentes de producao da empresa (mao de obra principal, secundaria, terciaria... com rotulo livre). Custo = lancamentos MAO_DE_OBRA_PRODUTIVA com cash_entries.mao_de_obra_id (NULL = principal); minutos = funcionarios x horas (a principal le tenant_settings). Leitura pelo tenant; gravacao so pela rota /api/maos-de-obra.';

CREATE UNIQUE INDEX IF NOT EXISTS mao_de_obra_produtiva_uma_principal
  ON public.mao_de_obra_produtiva (tenant_id) WHERE principal;
CREATE UNIQUE INDEX IF NOT EXISTS mao_de_obra_produtiva_nome_unico
  ON public.mao_de_obra_produtiva (tenant_id, lower(nome)) WHERE arquivada_em IS NULL;

ALTER TABLE public.mao_de_obra_produtiva ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mao_de_obra_produtiva FROM anon, authenticated;
GRANT SELECT ON public.mao_de_obra_produtiva TO authenticated;

-- CREATE POLICY não tem IF NOT EXISTS: a guarda de catálogo evita o erro ao rodar de novo.
DO $politica$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'mao_de_obra_produtiva'
                   AND policyname = 'mao_de_obra_produtiva_select_tenant') THEN
    CREATE POLICY mao_de_obra_produtiva_select_tenant ON public.mao_de_obra_produtiva
      FOR SELECT TO authenticated USING (tenant_id = (SELECT public.get_auth_tenant_id()));
  END IF;
END
$politica$;

-- 2. a vertente do lançamento ----------------------------------------------------------------------------------------------
ALTER TABLE public.cash_entries ADD COLUMN IF NOT EXISTS mao_de_obra_id uuid;
DO $fk_lancamento$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cash_entries_mao_de_obra_fkey') THEN
    ALTER TABLE public.cash_entries
      ADD CONSTRAINT cash_entries_mao_de_obra_fkey FOREIGN KEY (mao_de_obra_id, tenant_id)
      REFERENCES public.mao_de_obra_produtiva (id, tenant_id) ON DELETE RESTRICT;
  END IF;
  -- Só o grupo de mão de obra produtiva tem vertente.
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cash_entries_mao_de_obra_so_no_grupo') THEN
    ALTER TABLE public.cash_entries
      ADD CONSTRAINT cash_entries_mao_de_obra_so_no_grupo
      CHECK (mao_de_obra_id IS NULL OR expense_group = 'MAO_DE_OBRA_PRODUTIVA');
  END IF;
END
$fk_lancamento$;
CREATE INDEX IF NOT EXISTS cash_entries_mao_de_obra_idx ON public.cash_entries (mao_de_obra_id) WHERE mao_de_obra_id IS NOT NULL;
COMMENT ON COLUMN public.cash_entries.mao_de_obra_id IS
  'Vertente (mao_de_obra_produtiva) do lancamento do grupo MAO_DE_OBRA_PRODUTIVA. NULL = a principal.';

-- 3. a vertente da família do orçamentista ---------------------------------------------------------------------------------
ALTER TABLE public.orcamentista_materia_prima ADD COLUMN IF NOT EXISTS mao_de_obra_id uuid;
DO $fk_familia$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orcamentista_materia_prima_mao_de_obra_fkey') THEN
    ALTER TABLE public.orcamentista_materia_prima
      ADD CONSTRAINT orcamentista_materia_prima_mao_de_obra_fkey FOREIGN KEY (mao_de_obra_id, tenant_id)
      REFERENCES public.mao_de_obra_produtiva (id, tenant_id) ON DELETE RESTRICT;
  END IF;
END
$fk_familia$;
COMMENT ON COLUMN public.orcamentista_materia_prima.mao_de_obra_id IS
  'Vertente (mao_de_obra_produtiva) cuja mao de obra precifica esta familia. NULL = a principal.';

DO $verifica$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                  WHERE n.nspname = 'public' AND c.relname = 'mao_de_obra_produtiva' AND c.relrowsecurity) THEN
    RAISE EXCEPTION 'verifica: mao_de_obra_produtiva nao existe ou esta sem RLS';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.role_table_grants
              WHERE table_schema = 'public' AND table_name = 'mao_de_obra_produtiva'
                AND (grantee = 'anon' OR (grantee = 'authenticated' AND privilege_type <> 'SELECT'))) THEN
    RAISE EXCEPTION 'verifica: mao_de_obra_produtiva com grant alem de SELECT para authenticated';
  END IF;
  IF (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'mao_de_obra_produtiva') <> 1 THEN
    RAISE EXCEPTION 'verifica: mao_de_obra_produtiva deveria ter so a politica de SELECT';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'cash_entries'
                   AND column_name = 'mao_de_obra_id')
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
                      AND table_name = 'orcamentista_materia_prima' AND column_name = 'mao_de_obra_id') THEN
    RAISE EXCEPTION 'verifica: falta mao_de_obra_id em cash_entries ou orcamentista_materia_prima';
  END IF;
  IF EXISTS (SELECT 1 FROM public.cash_entries WHERE mao_de_obra_id IS NOT NULL)
     OR EXISTS (SELECT 1 FROM public.orcamentista_materia_prima WHERE mao_de_obra_id IS NOT NULL) THEN
    RAISE EXCEPTION 'verifica: nenhuma linha existente deveria nascer com vertente (NULL = principal)';
  END IF;
END
$verifica$;

COMMIT;
