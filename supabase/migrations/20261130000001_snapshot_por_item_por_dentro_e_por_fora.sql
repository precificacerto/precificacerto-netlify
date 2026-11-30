-- 0071 item 4 — snapshot por item da precificacao do orcamento I.A. APLICADA pelo PO em 30/11/2026 (versao revisada pelo chat: em transacao,
-- CHECK idempotente, registro em schema_migrations). So aditiva: 3 colunas nulas em orcamentista_orcamento_item; nao grava nem apaga dado.
-- NOTA: este arquivo foi reescrito pelo executor a partir do que a consulta de 30/11/2026 confirmou em producao (3 colunas, a CHECK
-- orcamentista_orcamento_item_valores_ao_centavo com a definicao abaixo, a versao em schema_migrations, 0 linhas preenchidas). O texto byte a byte
-- que o PO colou no SQL Editor e o do chat; se o md5 dele for outro, substitua este arquivo por ele.
BEGIN;

DO $guarda$
BEGIN
  IF to_regclass('public.orcamentista_orcamento_item') IS NULL THEN
    RAISE EXCEPTION 'guarda: orcamentista_orcamento_item nao existe neste banco (banco errado?)';
  END IF;
END
$guarda$;

ALTER TABLE public.orcamentista_orcamento_item
  ADD COLUMN IF NOT EXISTS valor_por_dentro numeric,
  ADD COLUMN IF NOT EXISTS valor_por_fora   numeric,
  ADD COLUMN IF NOT EXISTS componentes      jsonb;

DO $chk$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orcamentista_orcamento_item_valores_ao_centavo'
                   AND conrelid = 'public.orcamentista_orcamento_item'::regclass) THEN
    ALTER TABLE public.orcamentista_orcamento_item
      ADD CONSTRAINT orcamentista_orcamento_item_valores_ao_centavo
      CHECK ((valor_por_dentro IS NULL OR (valor_por_dentro >= 0 AND valor_por_dentro = round(valor_por_dentro, 2)))
         AND (valor_por_fora   IS NULL OR (valor_por_fora   >= 0 AND valor_por_fora   = round(valor_por_fora, 2)))
         AND (componentes IS NULL OR jsonb_typeof(componentes) = 'object'));
  END IF;
END
$chk$;

DO $verifica$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM information_schema.columns
   WHERE table_name = 'orcamentista_orcamento_item' AND column_name IN ('valor_por_dentro','valor_por_fora','componentes');
  IF n <> 3 THEN RAISE EXCEPTION 'verificacao: esperava 3 colunas, achei %', n; END IF;
END
$verifica$;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261130000001', 'snapshot_por_item_por_dentro_e_por_fora')
ON CONFLICT (version) DO NOTHING;

COMMIT;
