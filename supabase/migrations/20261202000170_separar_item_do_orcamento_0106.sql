-- 20261202000170_separar_item_do_orcamento_0106 - SEPARAR UM ITEM num orcamento proprio (pedido 0106, regra do PO de 02/12/2026).
--
-- A regra: o orcamento sai por APROVEITAMENTO (o consumo de cada item, o padrao). O orcamento INTEIRO pode ser marcado "por barra inteira" (o modo que ja
-- existe: aproveitamento_modo = 'COM', origem 'pedido_total' - as barras inteiras do pedido, do mesmo encaixe do relatorio "Barras do pedido"). O item
-- diferente no meio do pedido (ripado, porta marrom numa obra branca) e SEPARADO num orcamento so dele, ja marcado por barra inteira; o resto segue por
-- aproveitamento. Nao ha marcacao por cor nem por material.
--
-- O QUE FAZ (nenhum dado e apagado; nenhuma linha existente muda):
--   1. coluna nova `orcamentista_orcamento_item.separado_para_orcamento_id`: o item que saiu fica no orcamento original como REMOVIDO (`removido_em`), com a
--      referencia para o orcamento novo. FK (id, tenant) para o orcamento; CHECK: separado so com removido_em.
--   2. funcao `orcamentista_separar_item(tenant, orcamento, item, por)`: numa transacao so, cria o orcamento novo e marca o item. O orcamento novo e
--      MANUAL (o indice `orcamentista_orcamento_um_por_familia` deixa UM orcamento do agente por levantamento e familia, e a travessia do "sim" depende
--      disso): mesmo nome (o cliente), mesma familia, as condicoes comerciais e fiscais do original, ja marcado "Barra inteira" por quem separou. O item
--      novo copia o item (e as ESCOLHAS e a FAMILIA do levantamento, quando o item nao as tem), com a ordem 1.
--      Recusa nomeada (excecao): orcamento ou item de outra conta, item ja removido, ou o orcamento com um item so (nao ha o que separar).
-- GUARDA (aborta): as tabelas e colunas de que a funcao depende existem. VERIFICA (aborta): a coluna, a FK, a CHECK e a funcao existem.
BEGIN;

DO $guarda$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'orcamentista_orcamento_item'
     AND column_name IN ('removido_em', 'escolhas', 'familia', 'vidro_codigo', 'ambientes', 'componentes', 'levantamento_item_id');
  IF n <> 7 THEN RAISE EXCEPTION 'guarda: orcamentista_orcamento_item devia ter as 7 colunas que a separacao copia, e tem %. Nada foi alterado.', n; END IF;
  SELECT count(*) INTO n FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'orcamentista_orcamento'
     AND column_name IN ('aproveitamento_modo', 'aproveitamento_origem', 'aproveitamento_motivo', 'aproveitamento_por', 'familia', 'tributos_manuais');
  IF n <> 6 THEN RAISE EXCEPTION 'guarda: orcamentista_orcamento devia ter as 6 colunas que a separacao grava, e tem %. Nada foi alterado.', n; END IF;
END
$guarda$;

ALTER TABLE public.orcamentista_orcamento_item ADD COLUMN IF NOT EXISTS separado_para_orcamento_id uuid;
DO $constraints$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.orcamentista_orcamento_item'::regclass AND conname = 'orcamentista_orcamento_item_separado_fkey') THEN
    ALTER TABLE public.orcamentista_orcamento_item ADD CONSTRAINT orcamentista_orcamento_item_separado_fkey
      FOREIGN KEY (separado_para_orcamento_id, tenant_id) REFERENCES public.orcamentista_orcamento(id, tenant_id) ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.orcamentista_orcamento_item'::regclass AND conname = 'orcamentista_orcamento_item_separado_removido') THEN
    ALTER TABLE public.orcamentista_orcamento_item ADD CONSTRAINT orcamentista_orcamento_item_separado_removido
      CHECK (separado_para_orcamento_id IS NULL OR removido_em IS NOT NULL);
  END IF;
END
$constraints$;

CREATE OR REPLACE FUNCTION public.orcamentista_separar_item(p_tenant uuid, p_orcamento uuid, p_item uuid, p_por uuid)
RETURNS uuid
LANGUAGE plpgsql
SET search_path = public
AS $fn$
DECLARE
  o public.orcamentista_orcamento%ROWTYPE;
  i public.orcamentista_orcamento_item%ROWTYPE;
  v_ativos int;
  v_numero int;
  v_novo uuid;
  v_escolhas jsonb;
  v_familia text;
BEGIN
  IF p_por IS NULL THEN RAISE EXCEPTION 'separar: quem separa e obrigatorio' USING ERRCODE = 'P0001'; END IF;
  SELECT * INTO o FROM public.orcamentista_orcamento WHERE id = p_orcamento AND tenant_id = p_tenant AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'separar: orcamento nao encontrado' USING ERRCODE = 'P0002'; END IF;
  SELECT * INTO i FROM public.orcamentista_orcamento_item WHERE id = p_item AND orcamento_id = p_orcamento AND tenant_id = p_tenant FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'separar: o item nao e deste orcamento' USING ERRCODE = 'P0002'; END IF;
  IF i.removido_em IS NOT NULL THEN RAISE EXCEPTION 'separar: o item ja foi removido deste orcamento' USING ERRCODE = 'P0001'; END IF;
  SELECT count(*) INTO v_ativos FROM public.orcamentista_orcamento_item WHERE orcamento_id = p_orcamento AND tenant_id = p_tenant AND removido_em IS NULL;
  IF v_ativos < 2 THEN RAISE EXCEPTION 'separar: o orcamento tem um item so, nao ha o que separar' USING ERRCODE = 'P0001'; END IF;

  -- as escolhas e a familia: as do item; sem elas, as do item do levantamento de onde ele veio
  v_escolhas := i.escolhas;
  v_familia := i.familia;
  IF (v_escolhas IS NULL OR v_familia IS NULL) AND i.levantamento_item_id IS NOT NULL THEN
    SELECT coalesce(v_escolhas, li.escolhas), coalesce(v_familia, li.familia) INTO v_escolhas, v_familia
      FROM public.orcamentista_levantamento_item li WHERE li.id = i.levantamento_item_id AND li.tenant_id = p_tenant;
  END IF;

  SELECT coalesce(max(numero), 0) + 1 INTO v_numero FROM public.orcamentista_orcamento WHERE tenant_id = p_tenant;
  INSERT INTO public.orcamentista_orcamento (tenant_id, numero, origem, levantamento_id, nome, obs, criado_por, familia,
      comissao_percentual, comissao_modo, reserva_tecnica_percentual, reserva_tecnica_responsavel, lucro_projetado_percentual,
      ncm_code, sale_scope, buyer_type, uf_destino, tributos_manuais,
      aproveitamento_modo, aproveitamento_origem, aproveitamento_motivo, aproveitamento_por)
  VALUES (p_tenant, v_numero, 'manual', NULL, o.nome, left('Separado do orcamento ' || o.numero || ' (item ' || i.ordem || ', ' || i.tipologia || ')', 1000), p_por,
      coalesce(o.familia, v_familia),
      o.comissao_percentual, o.comissao_modo, o.reserva_tecnica_percentual, o.reserva_tecnica_responsavel, o.lucro_projetado_percentual,
      o.ncm_code, o.sale_scope, o.buyer_type, o.uf_destino, o.tributos_manuais,
      'COM', 'pedido_total', 'o orcamento cobra as barras inteiras do pedido, rateadas entre os itens na proporcao do consumo de cada um', p_por)
  RETURNING id INTO v_novo;

  INSERT INTO public.orcamentista_orcamento_item (tenant_id, orcamento_id, ordem, levantamento_item_id, tipologia, largura_mm, altura_mm, quantidade,
      cor_perfil, vidro, obs, ambientes, escolhas, vidro_codigo, familia, componentes)
  VALUES (p_tenant, v_novo, 1, i.levantamento_item_id, i.tipologia, i.largura_mm, i.altura_mm, i.quantidade,
      i.cor_perfil, i.vidro, i.obs, i.ambientes, v_escolhas, i.vidro_codigo, v_familia, i.componentes);

  UPDATE public.orcamentista_orcamento_item SET removido_em = now(), separado_para_orcamento_id = v_novo, atualizado_em = now()
   WHERE id = p_item AND tenant_id = p_tenant;
  RETURN v_novo;
END
$fn$;

REVOKE ALL ON FUNCTION public.orcamentista_separar_item(uuid, uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;

DO $verifica$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orcamentista_orcamento_item' AND column_name = 'separado_para_orcamento_id';
  IF n <> 1 THEN RAISE EXCEPTION 'verificacao: a coluna separado_para_orcamento_id nao existe.'; END IF;
  SELECT count(*) INTO n FROM pg_constraint WHERE conrelid = 'public.orcamentista_orcamento_item'::regclass
     AND conname IN ('orcamentista_orcamento_item_separado_fkey', 'orcamentista_orcamento_item_separado_removido');
  IF n <> 2 THEN RAISE EXCEPTION 'verificacao: % de 2 constraints da separacao.', n; END IF;
  IF to_regprocedure('public.orcamentista_separar_item(uuid, uuid, uuid, uuid)') IS NULL THEN RAISE EXCEPTION 'verificacao: a funcao orcamentista_separar_item nao existe.'; END IF;
END
$verifica$;

COMMIT;
