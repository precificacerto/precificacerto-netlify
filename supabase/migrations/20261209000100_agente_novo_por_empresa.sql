-- O AGENTE NOVO POR EMPRESA (etapa 4 do plano do agente orcamentista, 09/12/2026). Dono do produto: "Eu quero que o agente tenha esse
-- discernimento, esse contexto, essa agilidade, essa compreensao que nos temos aqui no chat, no Code."
-- O QUE FAZ: acrescenta orcamentista_config.agente_novo (boolean NOT NULL DEFAULT false). Com true, a conversa daquela empresa usa o modo novo
-- (raciocinio maior, o ciclo de consulta e a conferencia antes de gravar; src/lib/atendimentos-ia/agente-novo.ts). Com false, o de hoje.
-- NASCE DESLIGADA PARA TODAS: nenhuma linha recebe true aqui. Ligar uma empresa e decisao do dono do produto, depois da medicao, por migracao
-- propria com guarda por tenant. Sem DROP, sem DELETE, sem UPDATE.
-- GUARDA (aborta sem gravar): a tabela nao existe, ou a coluna ja existe.
-- VERIFICA: a coluna boolean, NOT NULL, default false, e nenhuma empresa com o modo novo ligado.
BEGIN;

DO $guarda$
BEGIN
  IF to_regclass('public.orcamentista_config') IS NULL THEN
    RAISE EXCEPTION 'agente novo guarda: a tabela orcamentista_config nao existe. Nada foi gravado.'; END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orcamentista_config' AND column_name = 'agente_novo') THEN
    RAISE EXCEPTION 'agente novo guarda: a coluna orcamentista_config.agente_novo ja existe. Nada foi gravado.'; END IF;
END
$guarda$;

ALTER TABLE public.orcamentista_config ADD COLUMN agente_novo boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.orcamentista_config.agente_novo IS 'O modo novo do agente orcamentista (raciocinio maior, ciclo de consulta e conferencia antes de gravar) para esta empresa. false = o modo de antes.';

DO $verifica$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orcamentista_config' AND column_name = 'agente_novo'
                 AND data_type = 'boolean' AND is_nullable = 'NO' AND column_default = 'false') THEN
    RAISE EXCEPTION 'agente novo verifica: a coluna nao tem a forma esperada'; END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_config WHERE agente_novo) THEN
    RAISE EXCEPTION 'agente novo verifica: alguma empresa ficou com o modo novo ligado'; END IF;
END
$verifica$;

NOTIFY pgrst, 'reload schema';

COMMIT;
