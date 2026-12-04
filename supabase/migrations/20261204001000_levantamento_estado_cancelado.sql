-- 0134 (PO 04/12/2026) — o estado CANCELADO do levantamento.
--
-- NÃO GRAVA DADO NOVO DE CONTA além de UMA linha: o levantamento 40 da De Paula (1116b781-8533-4133-8f28-20863504ca46) passa de EM_MONTAGEM a CANCELADO.
-- A CHECK orcamentista_levantamento_estado_valido é recriada com os três estados: EM_MONTAGEM, COMPLETO e CANCELADO. Nenhuma tabela, coluna ou linha é apagada.
-- O agente nunca usa levantamento CANCELADO (nem por "complemento N", nem pelo nome do cliente): isso é do código (PR da parte B).
-- AUTORIZADO-PO: 2026-12-04 recriar o CHECK do estado de orcamentista_levantamento para incluir CANCELADO (sem perda de dado)
-- GUARDA: a CHECK existe como medido (só EM_MONTAGEM e COMPLETO); o levantamento 40 existe, EM_MONTAGEM, sem itens; o 39 está COMPLETO com 15 itens.
-- VERIFICA: a CHECK nova aceita os 3; os estados antigos continuam válidos; o 40 = CANCELADO; o 39 intacto (COMPLETO, 15 itens); nenhuma linha em estado fora dos três.

BEGIN;

DO $guarda$
DECLARE n int; v_def text; v_por uuid;
BEGIN
  SELECT u.id INTO v_por FROM public.users u WHERE u.is_super_admin IS TRUE LIMIT 1;
  IF v_por IS NULL THEN RAISE EXCEPTION '0134 guarda: nao ha super admin para assinar o log. Nada foi gravado.'; END IF;
  SELECT pg_get_constraintdef(c.oid) INTO v_def FROM pg_constraint c
   WHERE c.conrelid = 'public.orcamentista_levantamento'::regclass AND c.conname = 'orcamentista_levantamento_estado_valido';
  IF v_def IS NULL THEN RAISE EXCEPTION '0134 guarda: a CHECK orcamentista_levantamento_estado_valido nao existe. Nada foi gravado.'; END IF;
  IF v_def NOT LIKE '%EM_MONTAGEM%' OR v_def NOT LIKE '%COMPLETO%' THEN
    RAISE EXCEPTION '0134 guarda: a CHECK nao tem a forma medida (%). Nada foi gravado.', v_def; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_levantamento
   WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9'
     AND ((id = '1116b781-8533-4133-8f28-20863504ca46' AND numero = 40 AND estado IN ('EM_MONTAGEM', 'CANCELADO'))
       OR (id = 'b095cf1a-dfe8-4d49-a4de-e9f88ce93c95' AND numero = 39 AND estado = 'COMPLETO'));
  IF n <> 2 THEN RAISE EXCEPTION '0134 guarda: esperava os levantamentos 39 (COMPLETO) e 40 da De Paula; achei %. Nada foi gravado.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_levantamento_item WHERE levantamento_id = '1116b781-8533-4133-8f28-20863504ca46';
  IF n <> 0 THEN RAISE EXCEPTION '0134 guarda: o levantamento 40 devia estar sem itens; tem %. Nada foi gravado.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_levantamento_item WHERE levantamento_id = 'b095cf1a-dfe8-4d49-a4de-e9f88ce93c95';
  IF n <> 15 THEN RAISE EXCEPTION '0134 guarda: o levantamento 39 devia ter 15 itens; tem %. Nada foi gravado.', n; END IF;
END
$guarda$;

-- AUTORIZADO-PO: 2026-12-04 recriar o CHECK do estado de orcamentista_levantamento para incluir CANCELADO (sem perda de dado)
ALTER TABLE public.orcamentista_levantamento DROP CONSTRAINT orcamentista_levantamento_estado_valido;
ALTER TABLE public.orcamentista_levantamento
  ADD CONSTRAINT orcamentista_levantamento_estado_valido CHECK (estado IN ('EM_MONTAGEM', 'COMPLETO', 'CANCELADO'));

DO $carga$
DECLARE v_por uuid; v_antes jsonb; v_depois jsonb; v_n int;
BEGIN
  SELECT u.id INTO v_por FROM public.users u WHERE u.is_super_admin IS TRUE LIMIT 1;
  SELECT to_jsonb(l) INTO v_antes FROM public.orcamentista_levantamento l WHERE l.id = '1116b781-8533-4133-8f28-20863504ca46';
  UPDATE public.orcamentista_levantamento SET estado = 'CANCELADO', atualizado_em = now()
   WHERE id = '1116b781-8533-4133-8f28-20863504ca46' AND tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND estado = 'EM_MONTAGEM';
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n = 1 THEN
    SELECT to_jsonb(l) INTO v_depois FROM public.orcamentista_levantamento l WHERE l.id = '1116b781-8533-4133-8f28-20863504ca46';
    INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
    VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'orcamentista_levantamento', '1116b781-8533-4133-8f28-20863504ca46', v_antes, v_depois, v_por);
  END IF;
END
$carga$;

DO $verifica$
DECLARE n int; v_def text;
BEGIN
  SELECT pg_get_constraintdef(c.oid) INTO v_def FROM pg_constraint c
   WHERE c.conrelid = 'public.orcamentista_levantamento'::regclass AND c.conname = 'orcamentista_levantamento_estado_valido';
  IF v_def IS NULL OR v_def NOT LIKE '%EM_MONTAGEM%' OR v_def NOT LIKE '%COMPLETO%' OR v_def NOT LIKE '%CANCELADO%' THEN
    RAISE EXCEPTION '0134 verifica: a CHECK nova nao tem os 3 estados (%).', v_def; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_levantamento WHERE estado NOT IN ('EM_MONTAGEM', 'COMPLETO', 'CANCELADO');
  IF n <> 0 THEN RAISE EXCEPTION '0134 verifica: % levantamento(s) em estado fora dos tres.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_levantamento WHERE id = '1116b781-8533-4133-8f28-20863504ca46' AND estado = 'CANCELADO';
  IF n <> 1 THEN RAISE EXCEPTION '0134 verifica: o levantamento 40 devia estar CANCELADO.'; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_levantamento l WHERE l.id = 'b095cf1a-dfe8-4d49-a4de-e9f88ce93c95' AND l.estado = 'COMPLETO'
     AND (SELECT count(*) FROM public.orcamentista_levantamento_item i WHERE i.levantamento_id = l.id) = 15;
  IF n <> 1 THEN RAISE EXCEPTION '0134 verifica: o levantamento 39 devia estar COMPLETO com 15 itens.'; END IF;
END
$verifica$;

COMMIT;
