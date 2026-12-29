-- Os casos do harness da 20261231000300 (o rascunho da NF-e de saida; dono do produto, 29/12/2026), sobre a base com a pilha ate a
-- 20261231000200 e esta migracao aplicada DUAS vezes. Cada caso: NOTICE 'ok: ...' ou EXCEPTION 'FALHOU ...'. Em producao quem grava e a rota,
-- pelo service_role; quem le pela API e o authenticated, com a RLS. A = 20e08592... (usuario a...01), B = 14363adf... (usuario b...01).
-- Dados ficticios.

CREATE OR REPLACE FUNCTION pg_temp.contagem_do_estoque() RETURNS text LANGUAGE sql AS $$
  SELECT string_agg(t || '=' || n, ' ' ORDER BY t) FROM (
    SELECT 'estoque_movimento' t, count(*) n FROM public.estoque_movimento UNION ALL
    SELECT 'estoque_baixa', count(*) FROM public.estoque_baixa UNION ALL
    SELECT 'estoque_saida', count(*) FROM public.estoque_saida UNION ALL
    SELECT 'estoque_item', count(*) FROM public.estoque_item) x $$;
CREATE TEMP TABLE antes AS SELECT pg_temp.contagem_do_estoque() AS c;
GRANT SELECT ON antes TO PUBLIC;

SET ROLE service_role;

-- CASO 1: o rascunho de A com a venda de A entra, em RASCUNHO, com as pendencias e os dados congelados
DO $c$ DECLARE A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; v uuid; BEGIN
  INSERT INTO public.fiscal_nfe_rascunho (tenant_id, sale_id, situacao, dados, escolhas, pendencias, valor_total, destinatario_nome, criado_por)
    VALUES (A, 'f0000000-0000-0000-0000-00000000000a', 'RASCUNHO', '{"venda": {"id": "f0000000-0000-0000-0000-00000000000a"}}', '{}',
            '[{"secao": "Destinatário", "campo": "cMun", "oQue": "falta o código IBGE", "onde": "tela"}]', 1000, 'Cliente Ficticio', 'a0000000-0000-0000-0000-000000000001')
    RETURNING id INTO v;
  IF (SELECT situacao FROM public.fiscal_nfe_rascunho WHERE id = v) = 'RASCUNHO' THEN RAISE NOTICE 'ok: caso 1 — o rascunho de A com a venda de A entra em RASCUNHO, com a pendencia';
  ELSE RAISE EXCEPTION 'FALHOU caso 1'; END IF;
END $c$;

-- CASO 2: o rascunho de A com a venda de B e recusado (22023), e nada entra
DO $c$ DECLARE A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; BEGIN
  BEGIN
    INSERT INTO public.fiscal_nfe_rascunho (tenant_id, sale_id, situacao, dados, escolhas, pendencias) VALUES (A, 'f0000000-0000-0000-0000-00000000000b', 'RASCUNHO', '{}', '{}', '[]');
    RAISE EXCEPTION 'FALHOU caso 2: entrou';
  EXCEPTION WHEN sqlstate '22023' THEN
    IF SQLERRM LIKE '%nao e desta empresa%' AND (SELECT count(*) FROM public.fiscal_nfe_rascunho WHERE sale_id = 'f0000000-0000-0000-0000-00000000000b') = 0 THEN
      RAISE NOTICE 'ok: caso 2 — o rascunho de A com a venda de B e recusado (%)', SQLERRM;
    ELSE RAISE EXCEPTION 'FALHOU caso 2: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 3: PRONTA com pendencia e recusada pela CHECK (23514)
DO $c$ BEGIN
  BEGIN
    UPDATE public.fiscal_nfe_rascunho SET situacao = 'PRONTA' WHERE sale_id = 'f0000000-0000-0000-0000-00000000000a';
    RAISE EXCEPTION 'FALHOU caso 3: virou PRONTA com pendencia';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM LIKE '%pronta_sem_pendencia%' THEN RAISE NOTICE 'ok: caso 3 — PRONTA com pendencia e recusada pela CHECK';
    ELSE RAISE EXCEPTION 'FALHOU caso 3: %', SQLERRM; END IF;
  END;
END $c$;

-- CASO 4: sem pendencia vira PRONTA; o FATURAMENTO PARCIAL: uma segunda nota aberta da mesma venda entra (o saldo e conferido pelo servidor)
DO $c$ DECLARE A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; BEGIN
  UPDATE public.fiscal_nfe_rascunho SET situacao = 'PRONTA', pendencias = '[]' WHERE sale_id = 'f0000000-0000-0000-0000-00000000000a';
  INSERT INTO public.fiscal_nfe_rascunho (tenant_id, sale_id, situacao, dados, escolhas, pendencias)
    VALUES (A, 'f0000000-0000-0000-0000-00000000000a', 'RASCUNHO', '{}', '{"itens": {"si-1": {"quantidade": 23}}}', '[]');
  IF (SELECT string_agg(situacao, ',' ORDER BY situacao) FROM public.fiscal_nfe_rascunho WHERE sale_id = 'f0000000-0000-0000-0000-00000000000a') = 'PRONTA,RASCUNHO' THEN
    RAISE NOTICE 'ok: caso 4 — sem pendencia vira PRONTA, e uma segunda nota aberta da mesma venda entra (faturamento parcial)';
  ELSE RAISE EXCEPTION 'FALHOU caso 4'; END IF;
END $c$;

-- CASO 5: descartar nao apaga; o descartado nao muda mais (42501); depois dele, um rascunho novo da venda entra
DO $c$ DECLARE A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; BEGIN
  UPDATE public.fiscal_nfe_rascunho SET situacao = 'DESCARTADA' WHERE sale_id = 'f0000000-0000-0000-0000-00000000000a';
  BEGIN
    UPDATE public.fiscal_nfe_rascunho SET escolhas = '{"naturezaOperacao": "x"}' WHERE situacao = 'DESCARTADA';
    RAISE EXCEPTION 'FALHOU caso 5: o descartado mudou';
  EXCEPTION WHEN sqlstate '42501' THEN NULL; END;
  INSERT INTO public.fiscal_nfe_rascunho (tenant_id, sale_id, situacao, dados, escolhas, pendencias) VALUES (A, 'f0000000-0000-0000-0000-00000000000a', 'RASCUNHO', '{}', '{}', '[{"x": 1}]');
  IF (SELECT count(*) FROM public.fiscal_nfe_rascunho WHERE tenant_id = A) = 3 THEN RAISE NOTICE 'ok: caso 5 — descartar nao apaga, o descartado nao muda, e um rascunho novo da venda entra';
  ELSE RAISE EXCEPTION 'FALHOU caso 5'; END IF;
END $c$;

-- CASO 6: EMITIDA exige a nota emitida, e da MESMA empresa (CHECK e chave estrangeira composta)
DO $c$ DECLARE A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; B uuid := '14363adf-857e-48fe-9b18-1bceb7856ee9'; nb uuid; ok1 boolean := false; ok2 boolean := false; BEGIN
  RESET ROLE;
  INSERT INTO public.fiscal_notas_saida (tenant_id) VALUES (B) RETURNING id INTO nb;
  SET ROLE service_role;
  BEGIN UPDATE public.fiscal_nfe_rascunho SET situacao = 'EMITIDA' WHERE tenant_id = A AND situacao = 'RASCUNHO';
  EXCEPTION WHEN check_violation THEN ok1 := SQLERRM LIKE '%emitida_com_nota%'; END;
  BEGIN UPDATE public.fiscal_nfe_rascunho SET situacao = 'EMITIDA', nota_saida_id = nb WHERE tenant_id = A AND situacao = 'RASCUNHO';
  EXCEPTION WHEN foreign_key_violation THEN ok2 := true; END;
  IF ok1 AND ok2 THEN RAISE NOTICE 'ok: caso 6 — EMITIDA sem nota e recusada (CHECK), e com a nota de outra empresa tambem (chave composta)';
  ELSE RAISE EXCEPTION 'FALHOU caso 6: % %', ok1, ok2; END IF;
END $c$;

-- CASO 7: a empresa e a venda de um rascunho nao trocam
DO $c$ DECLARE B uuid := '14363adf-857e-48fe-9b18-1bceb7856ee9'; BEGIN
  BEGIN
    UPDATE public.fiscal_nfe_rascunho SET tenant_id = B WHERE situacao = 'RASCUNHO';
    RAISE EXCEPTION 'FALHOU caso 7: trocou';
  EXCEPTION WHEN sqlstate '42501' THEN RAISE NOTICE 'ok: caso 7 — o rascunho nao troca de empresa (%)', SQLERRM; END;
END $c$;

-- CASO 8: a numeracao: nula e aceita (sem padrao); serie 1000 e numero 0 sao recusados
DO $c$ DECLARE A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; n int := 0; BEGIN
  INSERT INTO public.fiscal_nfe_configuracao (tenant_id) VALUES (A);
  BEGIN UPDATE public.fiscal_nfe_configuracao SET serie = 1000 WHERE tenant_id = A; EXCEPTION WHEN check_violation THEN n := n + 1; END;
  BEGIN UPDATE public.fiscal_nfe_configuracao SET proximo_numero = 0 WHERE tenant_id = A; EXCEPTION WHEN check_violation THEN n := n + 1; END;
  UPDATE public.fiscal_nfe_configuracao SET serie = 1, proximo_numero = 501 WHERE tenant_id = A;
  IF n = 2 AND (SELECT serie || '/' || proximo_numero FROM public.fiscal_nfe_configuracao WHERE tenant_id = A) = '1/501' THEN
    RAISE NOTICE 'ok: caso 8 — a numeracao nasce nula, recusa serie 1000 e numero 0, e grava 1/501';
  ELSE RAISE EXCEPTION 'FALHOU caso 8: %', n; END IF;
END $c$;

RESET ROLE;

-- CASO 9: outro tenant nao le o rascunho nem a numeracao. Pela API, o authenticated nem tem SELECT (le so a rota, pelo servidor, no tenant do
-- chamador); e a politica de RLS, exercitada com um SELECT concedido so dentro deste caso, entrega a cada empresa so os seus
DO $c$ DECLARE nb int; na int; cb int; negado boolean := false; BEGIN
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', 'b0000000-0000-0000-0000-000000000001', true);
  BEGIN PERFORM count(*) FROM public.fiscal_nfe_rascunho; EXCEPTION WHEN insufficient_privilege THEN negado := true; END;
  RESET ROLE;
  GRANT SELECT ON public.fiscal_nfe_rascunho, public.fiscal_nfe_configuracao TO authenticated;
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO nb FROM public.fiscal_nfe_rascunho; SELECT count(*) INTO cb FROM public.fiscal_nfe_configuracao;
  PERFORM set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
  SELECT count(*) INTO na FROM public.fiscal_nfe_rascunho;
  RESET ROLE;
  REVOKE SELECT ON public.fiscal_nfe_rascunho, public.fiscal_nfe_configuracao FROM authenticated;
  IF negado AND nb = 0 AND cb = 0 AND na = 3 THEN RAISE NOTICE 'ok: caso 9 — pela API o authenticated nao le; com o SELECT, a RLS da ao usuario de B 0 rascunhos e 0 numeracoes de A, e ao de A os 3 dele';
  ELSE RAISE EXCEPTION 'FALHOU caso 9: negado=% B=% (config %), A=%', negado, nb, cb, na; END IF;
END $c$;

-- CASO 10: o authenticated nao grava (nem o dono): so o servidor, pelo service_role; o anon nao le
DO $c$ DECLARE n int := 0; BEGIN
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
  BEGIN INSERT INTO public.fiscal_nfe_rascunho (tenant_id, situacao, dados, escolhas, pendencias) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'RASCUNHO', '{}', '{}', '[]'); EXCEPTION WHEN insufficient_privilege THEN n := n + 1; END;
  BEGIN UPDATE public.fiscal_nfe_rascunho SET escolhas = '{}'; EXCEPTION WHEN insufficient_privilege THEN n := n + 1; END;
  BEGIN UPDATE public.fiscal_nfe_configuracao SET serie = 2; EXCEPTION WHEN insufficient_privilege THEN n := n + 1; END;
  RESET ROLE;
  SET LOCAL ROLE anon;
  BEGIN PERFORM count(*) FROM public.fiscal_nfe_rascunho; EXCEPTION WHEN insufficient_privilege THEN n := n + 1; END;
  RESET ROLE;
  IF n = 4 THEN RAISE NOTICE 'ok: caso 10 — authenticated nao insere nem altera (rascunho e numeracao); anon nao le';
  ELSE RAISE EXCEPTION 'FALHOU caso 10: % de 4 recusas', n; END IF;
END $c$;

-- CASO 11: nenhuma escrita no estoque: as contagens das tabelas do estoque sao as de antes dos casos; nenhuma funcao desta migracao fala de estoque
DO $c$ BEGIN
  IF pg_temp.contagem_do_estoque() = (SELECT c FROM antes)
     AND NOT EXISTS (SELECT 1 FROM pg_trigger t JOIN pg_proc p ON p.oid = t.tgfoid WHERE t.tgrelid IN ('public.fiscal_nfe_rascunho'::regclass, 'public.fiscal_nfe_configuracao'::regclass) AND NOT t.tgisinternal AND p.prosrc ~* 'estoque') THEN
    RAISE NOTICE 'ok: caso 11 — nenhuma escrita no estoque (%), e nenhum gatilho das tabelas novas fala de estoque', pg_temp.contagem_do_estoque();
  ELSE RAISE EXCEPTION 'FALHOU caso 11: % contra %', pg_temp.contagem_do_estoque(), (SELECT c FROM antes); END IF;
END $c$;

-- CASO 12: apagar a venda zera o vinculo dos rascunhos (inclusive o descartado) e os rascunhos ficam
DO $c$ DECLARE A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; BEGIN
  DELETE FROM public.sales WHERE id = 'f0000000-0000-0000-0000-00000000000a';
  IF (SELECT count(*) FROM public.fiscal_nfe_rascunho WHERE tenant_id = A AND sale_id IS NULL) = 3 THEN
    RAISE NOTICE 'ok: caso 12 — apagar a venda zera o vinculo dos 3 rascunhos (os descartados inclusive), e eles ficam';
  ELSE RAISE EXCEPTION 'FALHOU caso 12'; END IF;
END $c$;

-- CASO 13: o historico (a auditoria da edicao manual) so cresce: acrescentar no fim passa; reescrever uma entrada ou apagar e recusado (42501)
SET ROLE service_role;
DO $c$ DECLARE A uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; v uuid; n int := 0; BEGIN
  INSERT INTO public.fiscal_nfe_rascunho (tenant_id, situacao, dados, escolhas, pendencias, historico)
    VALUES (A, 'RASCUNHO', '{}', '{}', '[{"x": 1}]', '[{"tipo": "CRIADA"}]') RETURNING id INTO v;
  UPDATE public.fiscal_nfe_rascunho SET historico = historico || '[{"tipo": "AJUSTE", "campo": "ICMS · valor", "motivo": "acordo com o cliente"}]' WHERE id = v;
  BEGIN UPDATE public.fiscal_nfe_rascunho SET historico = '[{"tipo": "CRIADA", "por": "outro"}, {"tipo": "AJUSTE"}]' WHERE id = v; EXCEPTION WHEN sqlstate '42501' THEN n := n + 1; END;
  BEGIN UPDATE public.fiscal_nfe_rascunho SET historico = '[]' WHERE id = v; EXCEPTION WHEN sqlstate '42501' THEN n := n + 1; END;
  BEGIN UPDATE public.fiscal_nfe_rascunho SET historico = historico - 1 WHERE id = v; EXCEPTION WHEN sqlstate '42501' THEN n := n + 1; END;
  IF n = 3 AND (SELECT jsonb_array_length(historico) FROM public.fiscal_nfe_rascunho WHERE id = v) = 2 THEN
    RAISE NOTICE 'ok: caso 13 — o historico so cresce: o acrescimo passa; reescrever, esvaziar e cortar a ultima entrada sao recusados';
  ELSE RAISE EXCEPTION 'FALHOU caso 13: % recusas, % entradas', n, (SELECT jsonb_array_length(historico) FROM public.fiscal_nfe_rascunho WHERE id = v); END IF;
END $c$;
RESET ROLE;
