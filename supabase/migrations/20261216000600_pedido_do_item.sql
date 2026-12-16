-- 20261216000600_pedido_do_item.sql
--
-- A DECISAO DO DONO DO PRODUTO, 16/12/2026 (o caso Anderson Mateus Fuhr): "o primeiro etapa, levantamento, deve ser considerado sem
-- nenhuma perspectiva, criterio ou parametro a ser aplicado, somente agrupando as informacoes e aguardando a confirmacao do vendedor".
-- E: "no motor existe porta pivotante, existe todas as informacoes de medida minima, maxima, as possiveis variaveis [...] isso tudo esta
-- explicado apos a confirmacao do levantamento".
--
-- O QUE ESTA MIGRACAO FAZ: uma coluna NULA em `orcamentista_levantamento_item`, `pedido` (text): O QUE A FICHA DIZ DO ITEM, como foi lido
-- (a coluna marcada, o que esta escrito na linha: "Persiana + vidros de correr | Linha 25 | 6T"). E o que o levantamento da etapa 1
-- mostra no arquivo, e o que o motor le depois do "sim" para decidir a tipologia. NULA = nao veio de ficha. CHECK: 1 a 500 caracteres,
-- sem espaco nas pontas (vazio nao existe: e NULL).
--
-- NENHUM DADO ALTERADO: a coluna nasce nula em todas as linhas.
--
-- QUEM APAGA E REGRAVA `orcamentista_levantamento_item` (`tabela-que-a-importacao-apaga.md`), procurado em 16/12/2026: nenhuma funcao do
-- banco; no codigo, a conversa so apaga a linha que o agrupamento fundiu em outra (por id). A conversa grava `pedido` por um UPDATE
-- proprio, e o UPDATE do item (`camposDoItem`) nao a toca.
--
-- ORDEM (regra de 01/12/2026): aplicada pelo pipeline "Migrar o banco" depois do merge. O codigo do mesmo PR nao quebra sem ela: a
-- leitura e a gravacao da coluna devolvem 42703 / PGRST204, e a conversa segue sem o pedido (a linha [IA] diz `pedido=sem_migracao`).

BEGIN;

DO $guarda$
DECLARE v_tipo text;
BEGIN
  IF to_regclass('public.orcamentista_levantamento_item') IS NULL THEN
    RAISE EXCEPTION 'dependencia ausente: public.orcamentista_levantamento_item (banco %, usuario %). Nada foi alterado.', current_database(), current_user;
  END IF;
  SELECT data_type INTO v_tipo FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'orcamentista_levantamento_item' AND column_name = 'pedido';
  IF v_tipo IS NOT NULL AND v_tipo <> 'text' THEN
    RAISE EXCEPTION 'orcamentista_levantamento_item.pedido ja existe com o tipo %. Nada foi alterado.', v_tipo;
  END IF;
END $guarda$;

ALTER TABLE public.orcamentista_levantamento_item ADD COLUMN IF NOT EXISTS pedido text;

COMMENT ON COLUMN public.orcamentista_levantamento_item.pedido IS
  'O que a ficha diz do item, como foi lido (dono do produto, 16/12/2026): a etapa 1 so agrupa; o motor le depois do sim. NULA = nao veio de ficha.';

DO $check$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orcamentista_levantamento_item_pedido_forma') THEN
    ALTER TABLE public.orcamentista_levantamento_item ADD CONSTRAINT orcamentista_levantamento_item_pedido_forma
      CHECK (pedido IS NULL OR (char_length(pedido) BETWEEN 1 AND 500 AND pedido = btrim(pedido)));
  END IF;
END $check$;

DO $verifica$
DECLARE v_n int; v_def text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema = 'public' AND table_name = 'orcamentista_levantamento_item' AND column_name = 'pedido'
                    AND data_type = 'text' AND is_nullable = 'YES' AND column_default IS NULL) THEN
    RAISE EXCEPTION 'verificacao 1: orcamentista_levantamento_item.pedido nao e text nula sem default.';
  END IF;
  -- a definicao lida sem os parenteses (a versao do Postgres decide quantos ela escreve)
  SELECT translate(pg_get_constraintdef(oid), '()', '') INTO v_def FROM pg_constraint
   WHERE conrelid = 'public.orcamentista_levantamento_item'::regclass AND conname = 'orcamentista_levantamento_item_pedido_forma';
  IF v_def IS DISTINCT FROM 'CHECK pedido IS NULL OR char_lengthpedido >= 1 AND char_lengthpedido <= 500 AND pedido = btrimpedido' THEN
    RAISE EXCEPTION 'verificacao 2: a CHECK do pedido com outra definicao: %', coalesce(v_def, '(ausente)');
  END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_levantamento_item WHERE pedido IS NOT NULL;
  RAISE NOTICE 'orcamentista_levantamento_item.pedido: a coluna e a CHECK; % linha(s) com pedido.', v_n;
END $verifica$;

NOTIFY pgrst, 'reload schema';

COMMIT;

-- ── VERIFICACAO DEPOIS DE APLICAR, por consulta ao banco ──────
-- select column_name, data_type, is_nullable, column_default from information_schema.columns
--  where table_schema = 'public' and table_name = 'orcamentista_levantamento_item' and column_name = 'pedido';
-- -- esperado: pedido | text | YES | null
-- select pg_get_constraintdef(oid) from pg_constraint where conname = 'orcamentista_levantamento_item_pedido_forma';
