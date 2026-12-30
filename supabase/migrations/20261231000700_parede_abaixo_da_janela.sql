-- 20261231000700_parede_abaixo_da_janela.sql
--
-- A DECISAO DO DONO DO PRODUTO, 30/12/2026: "A terceira medida representa o tamanho da parede que sera embaixo da janela." Na ficha
-- "J1 | JANELA ALUMINIO E VIDRO CORRER | 1.60x0.90/1.20", a janela tem 1.600 x 900 mm e 1.200 mm de parede embaixo (a altura do peitoril de
-- alvenaria, do piso ao vao). Ate aqui a leitura guardava so a largura e a altura e descartava a terceira.
--
-- O QUE ESTA MIGRACAO FAZ: uma coluna NULA em `orcamentista_levantamento_item`, `parede_abaixo_mm` (integer): a parede abaixo da janela, em mm,
-- lida pelo codigo da linha do item (`src/lib/atendimentos-ia/parede-abaixo.ts`). NULA = nao dita (nunca zero). CHECK: 100 a 20000 mm, a faixa
-- que a conversa ja aceita para uma medida (`MEDIDA_MINIMA_MM` e `MEDIDA_MAXIMA_MM`). E INFORMACAO: nao entra no preco, nao muda a tipologia,
-- e NAO e o peitoril de aluminio (o extra da tipologia).
--
-- NENHUM DADO ALTERADO: a coluna nasce nula em todas as linhas. Nada e apagado.
--
-- QUEM APAGA E REGRAVA `orcamentista_levantamento_item` (`tabela-que-a-importacao-apaga.md`), procurado em 30/12/2026: nenhuma funcao do banco;
-- no codigo, a conversa so apaga a linha que o agrupamento fundiu em outra (por id). A conversa grava `parede_abaixo_mm` por um UPDATE proprio
-- (`parede-abaixo-servidor.ts`), e o UPDATE do item (`camposDoItem`) nao a toca. A copia do levantamento (`copia-do-levantamento-servidor.ts`)
-- le e insere `*`: a coluna vai junto.
--
-- ORDEM (regra de 01/12/2026): aplicada pelo pipeline "Migrar o banco" depois do merge. O codigo do mesmo PR nao quebra sem ela: a gravacao
-- devolve PGRST204 e a conversa segue (a linha [ETAPA 3 montar] diz `parede=sem_migracao`); a leitura da folha e do orcamento devolve 42703
-- e repete sem a coluna (a linha da parede nao sai).

BEGIN;

DO $guarda$
DECLARE v_tipo text;
BEGIN
  IF to_regclass('public.orcamentista_levantamento_item') IS NULL THEN
    RAISE EXCEPTION 'dependencia ausente: public.orcamentista_levantamento_item (banco %, usuario %). Nada foi alterado.', current_database(), current_user;
  END IF;
  SELECT data_type INTO v_tipo FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'orcamentista_levantamento_item' AND column_name = 'parede_abaixo_mm';
  IF v_tipo IS NOT NULL AND v_tipo <> 'integer' THEN
    RAISE EXCEPTION 'orcamentista_levantamento_item.parede_abaixo_mm ja existe com o tipo %. Nada foi alterado.', v_tipo;
  END IF;
END $guarda$;

ALTER TABLE public.orcamentista_levantamento_item ADD COLUMN IF NOT EXISTS parede_abaixo_mm integer;

COMMENT ON COLUMN public.orcamentista_levantamento_item.parede_abaixo_mm IS
  'A parede abaixo da janela, em mm: a terceira medida da ficha (dono do produto, 30/12/2026). Informacao, fora do preco. NULA = nao dita.';

DO $check$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orcamentista_levantamento_item_parede_abaixo_faixa') THEN
    ALTER TABLE public.orcamentista_levantamento_item ADD CONSTRAINT orcamentista_levantamento_item_parede_abaixo_faixa
      CHECK (parede_abaixo_mm IS NULL OR parede_abaixo_mm BETWEEN 100 AND 20000);
  END IF;
END $check$;

DO $verifica$
DECLARE v_n int; v_def text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema = 'public' AND table_name = 'orcamentista_levantamento_item' AND column_name = 'parede_abaixo_mm'
                    AND data_type = 'integer' AND is_nullable = 'YES' AND column_default IS NULL) THEN
    RAISE EXCEPTION 'verificacao 1: orcamentista_levantamento_item.parede_abaixo_mm nao e integer nula sem default.';
  END IF;
  -- a definicao lida sem os parenteses (a versao do Postgres decide quantos ela escreve)
  SELECT translate(pg_get_constraintdef(oid), '()', '') INTO v_def FROM pg_constraint
   WHERE conrelid = 'public.orcamentista_levantamento_item'::regclass AND conname = 'orcamentista_levantamento_item_parede_abaixo_faixa';
  IF v_def IS DISTINCT FROM 'CHECK parede_abaixo_mm IS NULL OR parede_abaixo_mm >= 100 AND parede_abaixo_mm <= 20000' THEN
    RAISE EXCEPTION 'verificacao 2: a CHECK da parede abaixo com outra definicao: %', coalesce(v_def, '(ausente)');
  END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_levantamento_item WHERE parede_abaixo_mm IS NOT NULL;
  IF v_n <> 0 AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orcamentista_levantamento_item_parede_abaixo_faixa') THEN
    RAISE EXCEPTION 'verificacao 3: % linha(s) com parede e sem a CHECK.', v_n;
  END IF;
  RAISE NOTICE 'orcamentista_levantamento_item.parede_abaixo_mm: a coluna e a CHECK; % linha(s) com parede.', v_n;
END $verifica$;

NOTIFY pgrst, 'reload schema';

COMMIT;

-- ── VERIFICACAO DEPOIS DE APLICAR, por consulta ao banco ──────
-- select column_name, data_type, is_nullable, column_default from information_schema.columns
--  where table_schema = 'public' and table_name = 'orcamentista_levantamento_item' and column_name = 'parede_abaixo_mm';
-- -- esperado: parede_abaixo_mm | integer | YES | null
-- select pg_get_constraintdef(oid) from pg_constraint where conname = 'orcamentista_levantamento_item_parede_abaixo_faixa';
