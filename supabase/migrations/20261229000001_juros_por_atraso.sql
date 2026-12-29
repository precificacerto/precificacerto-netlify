-- 20261229000001_juros_por_atraso.sql
--
-- A MULTA POR ATRASO NA BAIXA DE UMA CONTA A PAGAR (dono do produto, 29/12/2026):
--
--   "No lancamento de uma nota, ele vai apresentar o parcelamento no fluxo de caixa. E casualmente aconteca de fazer o pagamento com atraso,
--   que pode gerar juros, esses juros nos temos que ter um local ali para adicionar o valor dos juros. [...] O ICMS ele vai ser considerado
--   pelo regime de entrada [...]; diferente do IBS-CBS, que sera fracionado de acordo com a liquidacao da parcela."
--   Depois: "E uma multa de atraso. Nao seria juros, mas de fato e uma taxa [...] veja qual que se encaixa melhor." E, por fim: "Eu entendo que
--   juros e multa e a mesma coisa. A gente pode deixar multa por atraso, ne? Manter so esse." -> UM acrescimo so, a 'Multa por atraso'
--   (multa moratoria), na despesa financeira; a categoria 'Juros' continua a dos compromissos financeiros. A categoria e texto livre na
--   cash_entries.expense_category (nao ha CHECK nem tabela de categorias no banco, medido em 28/12/2026); a lista mora no codigo.
--   E o estorno: "Ocorrendo um estorno, estorna tudo, porque e mais provavel que tenha feito um lancamento errado [...] se ela quiser, ela lanca
--   de novo."
--
-- O QUE FAZ:
--   * registrar_pagamento_com_multa(p_tenant, p_por, p_conta, p_pago_em, p_forma, p_valor, p_vencimento, p_multa): numa transacao,
--       1. da a baixa na conta a pagar (o mesmo UPDATE que o "Registrar pagamento" do Fluxo de Caixa faz: paid_date, payment_method, e o valor e
--          o vencimento quando a tela os manda; sem eles, ficam como estao). O valor da parcela NAO recebe a multa: a parcela de R$ 1.000 paga
--          com R$ 10 de multa continua de R$ 1.000. O vencimento NAO e reescrito por ela (reescrever apaga o atraso);
--       2. lanca a multa como uma conta PROPRIA, ja paga na mesma data e na mesma forma, em DESPESA_FINANCEIRA > 'Multa por atraso', com a
--          descricao "Multa por atraso · " + a descricao da conta, ligada a conta de origem por origin_type 'MULTA_POR_ATRASO' e origin_id = a
--          conta (o mesmo molde do espelho do estorno: origin_type 'ESTORNO' + origin_id).
--     A multa NAO gera credito: a conta dela nao tem linha no livro (credito_lancamento) e nasce com os valor_* do bloco antigo em zero (como o
--     espelho do estorno). O gatilho credito_acompanha_a_baixa continua apropriando, na baixa, a fatia de CBS/IBS gravada para a parcela
--     (calculada sobre o valor DELA, nunca sobre parcela + multa); o ICMS/PIS/COFINS/IPI continua na entrada.
--     Recusas nomeadas (22023): multa vazia, zero, negativa ou com meio centavo; conta de outra empresa ou inexistente; receita; conta inativa
--     ou estornada; conta que ja e multa ou espelho de estorno; conta que ja tem multa ativa (23505, com o valor e a data dela).
--   * multa_acompanha_a_conta (gatilho na cash_entries): a multa segue a baixa da conta de origem.
--       - "Cancelar pagamento" (paid_date volta a nulo), inativar ou excluir a conta -> a multa dela e INATIVADA (nunca apagada);
--       - estornar a conta (reversed_at preenchido) -> a multa e ESTORNADA junto ("estorna tudo"), do mesmo jeito que a tela estorna (espelho
--         em INCOME na data do estorno, origin_type 'ESTORNO', e o original com reversed_at e reversal_entry_id): o mes original fica intacto.
--     A multa ja estornada nao e tocada de novo.
--   * cash_entries_uma_multa_por_conta: indice unico parcial (uma conta, no maximo uma multa ativa e nao estornada).
--
-- ==> NAO GRAVA DADO DE CONTA. So estrutura: uma funcao, a funcao de um gatilho, dois gatilhos e um indice. Nenhuma coluna nova, nenhuma tabela
--     nova, nenhum lancamento tocado (o indice e o gatilho so alcancam origin_type 'MULTA_POR_ATRASO', que nenhum lancamento tem: a guarda
--     confere). As funcoes e os gatilhos das 20261228000002 e 20261228000003 NAO sao alterados.
-- ==> PRESSUPOE a 20261228000002 e a 20261228000003 (o livro de creditos e o gatilho da baixa; conferidas em producao em 29/12/2026, so leitura:
--     credito_lancamento e documento_fiscal respondem 200). Sem esta migracao, a rota /api/cash-entries/pagamento-com-multa responde 409 com o
--     aviso nomeado; o pagamento SEM multa continua pelo caminho de sempre.
--
-- GUARDA (aborta, nada e alterado): falta a cash_entries, alguma coluna lida, o grupo DESPESA_FINANCEIRA na CHECK, o gatilho do livro; ja ha
-- lancamento com origin_type 'MULTA_POR_ATRASO'; ja existe a funcao com outro retorno. Nomeia o banco e o usuario.
-- VERIFICACAO (aborta): a funcao so do service_role e SECURITY INVOKER; a funcao do gatilho SECURITY DEFINER e fechada; os dois gatilhos; o
-- indice unico parcial; os gatilhos do livro intactos; nenhum lancamento de multa.

BEGIN;

DO $guarda$
DECLARE v_falta text; v_forma text;
BEGIN
  IF to_regclass('public.cash_entries') IS NULL THEN
    RAISE EXCEPTION 'guarda: falta(m) public.cash_entries no banco % (usuario %). Nada foi alterado.', current_database(), current_user;
  END IF;
  SELECT string_agg(c, ', ') INTO v_falta FROM unnest(ARRAY['tenant_id', 'type', 'amount', 'due_date', 'paid_date', 'description', 'payment_method', 'origin_type',
    'origin_id', 'contact_id', 'expense_group', 'expense_category', 'recurrence_type', 'is_active', 'created_by', 'reversed_at', 'reversal_entry_id',
    'reversal_of_entry_id', 'valor_icms', 'valor_pis', 'valor_cofins', 'valor_ipi', 'valor_cbs', 'valor_ibs']) c
   WHERE NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'cash_entries' AND column_name = c);
  IF v_falta IS NOT NULL THEN
    RAISE EXCEPTION 'guarda: falta(m) public.cash_entries.(%) no banco % (usuario %). Nada foi alterado.', v_falta, current_database(), current_user;
  END IF;
  IF to_regprocedure('public.credito_acompanha_a_baixa()') IS NULL OR to_regclass('public.credito_lancamento') IS NULL THEN
    RAISE EXCEPTION 'guarda: falta(m) o livro de creditos (20261228000002) no banco % (usuario %). Nada foi alterado.', current_database(), current_user;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.cash_entries'::regclass AND conname = 'cash_entries_expense_group_check'
                  AND pg_get_constraintdef(oid) LIKE '%''DESPESA_FINANCEIRA''%') THEN
    RAISE EXCEPTION 'guarda: a CHECK de grupos da cash_entries nao tem DESPESA_FINANCEIRA no banco %. Nada foi alterado.', current_database();
  END IF;
  IF EXISTS (SELECT 1 FROM public.cash_entries WHERE origin_type = 'MULTA_POR_ATRASO') THEN
    RAISE EXCEPTION 'guarda: ja ha lancamento com origin_type MULTA_POR_ATRASO no banco % (o indice e o gatilho alcancariam dado de antes). Nada foi alterado.', current_database();
  END IF;
  SELECT pg_get_function_result(oid) INTO v_forma FROM pg_proc
   WHERE oid = to_regprocedure('public.registrar_pagamento_com_multa(uuid,uuid,uuid,date,text,numeric,date,numeric)');
  IF v_forma IS NOT NULL AND v_forma <> 'jsonb' THEN
    RAISE EXCEPTION 'guarda: a registrar_pagamento_com_multa ja existe devolvendo %. Nada foi alterado.', v_forma;
  END IF;
END
$guarda$;

-- 1. Uma conta, no maximo uma multa ativa e nao estornada
CREATE UNIQUE INDEX IF NOT EXISTS cash_entries_uma_multa_por_conta ON public.cash_entries (origin_id)
  WHERE origin_type = 'MULTA_POR_ATRASO' AND is_active IS NOT FALSE AND reversed_at IS NULL;

-- 2. A baixa com multa, numa transacao
CREATE OR REPLACE FUNCTION public.registrar_pagamento_com_multa(p_tenant uuid, p_por uuid, p_conta uuid, p_pago_em date, p_forma text, p_valor numeric,
  p_vencimento date, p_multa numeric)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $fn$
DECLARE v_conta record; v_ja record; v_multa_id uuid;
BEGIN
  IF p_multa IS NULL OR p_multa <= 0 OR round(p_multa, 2) <> p_multa THEN
    RAISE EXCEPTION 'multa por atraso: informe um valor maior que zero, em centavos (recebido: %). Vazio e sem multa, e nao passa por aqui.', coalesce(p_multa::text, 'vazio')
      USING ERRCODE = '22023';
  END IF;
  IF p_pago_em IS NULL THEN
    RAISE EXCEPTION 'multa por atraso: falta a data do pagamento.' USING ERRCODE = '22023';
  END IF;
  IF p_valor IS NOT NULL AND (p_valor <= 0 OR round(p_valor, 2) <> p_valor) THEN
    RAISE EXCEPTION 'multa por atraso: o valor da conta tem de ser maior que zero, em centavos (recebido: %).', p_valor USING ERRCODE = '22023';
  END IF;
  SELECT id, type, is_active, reversed_at, origin_type, description, contact_id INTO v_conta
    FROM cash_entries WHERE id = p_conta AND tenant_id = p_tenant FOR UPDATE;
  IF v_conta.id IS NULL THEN
    RAISE EXCEPTION 'multa por atraso: a conta % nao existe nesta empresa.', p_conta USING ERRCODE = '22023';
  END IF;
  IF v_conta.type <> 'EXPENSE' THEN
    RAISE EXCEPTION 'multa por atraso: a conta % e uma receita; a multa por atraso so se lanca na baixa de uma conta a pagar.', p_conta USING ERRCODE = '22023';
  END IF;
  IF v_conta.is_active IS FALSE OR v_conta.reversed_at IS NOT NULL THEN
    RAISE EXCEPTION 'multa por atraso: a conta % esta inativa ou estornada.', p_conta USING ERRCODE = '22023';
  END IF;
  IF v_conta.origin_type IN ('MULTA_POR_ATRASO', 'ESTORNO') THEN
    RAISE EXCEPTION 'multa por atraso: a conta % ja e um lancamento de % e nao recebe multa.', p_conta, CASE WHEN v_conta.origin_type = 'ESTORNO' THEN 'estorno' ELSE 'multa' END
      USING ERRCODE = '22023';
  END IF;
  SELECT amount, paid_date INTO v_ja FROM cash_entries
   WHERE tenant_id = p_tenant AND origin_type = 'MULTA_POR_ATRASO' AND origin_id = p_conta AND is_active IS NOT FALSE AND reversed_at IS NULL LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION 'multa por atraso: a conta % ja tem multa lancada (R$ % paga em %). Cancele o pagamento para lancar de novo.', p_conta, v_ja.amount, v_ja.paid_date
      USING ERRCODE = '23505';
  END IF;

  -- a baixa: o mesmo UPDATE da tela; o valor e o vencimento so quando vierem (o vencimento nunca recebe a data do pagamento por aqui)
  UPDATE cash_entries SET paid_date = p_pago_em, payment_method = p_forma::payment_method,
         amount = coalesce(p_valor, amount), due_date = coalesce(p_vencimento, due_date)
   WHERE id = p_conta AND tenant_id = p_tenant;

  -- a multa: conta propria, paga na mesma data e forma, na despesa financeira, categoria Multa por atraso, ligada a conta de origem, sem credito
  INSERT INTO cash_entries (tenant_id, type, amount, description, due_date, paid_date, payment_method, origin_type, origin_id, contact_id,
                            expense_group, expense_category, recurrence_type, is_active, created_by,
                            valor_icms, valor_pis, valor_cofins, valor_ipi, valor_cbs, valor_ibs)
  VALUES (p_tenant, 'EXPENSE', p_multa, 'Multa por atraso · ' || coalesce(nullif(btrim(v_conta.description), ''), 'conta sem descricao'), p_pago_em, p_pago_em,
          p_forma::payment_method, 'MULTA_POR_ATRASO', p_conta, v_conta.contact_id, 'DESPESA_FINANCEIRA', 'Multa por atraso', 'ONCE', true, p_por, 0, 0, 0, 0, 0, 0)
  RETURNING id INTO v_multa_id;

  RETURN jsonb_build_object('conta_id', p_conta, 'multa_id', v_multa_id, 'multa', p_multa, 'pago_em', p_pago_em);
END
$fn$;
REVOKE ALL ON FUNCTION public.registrar_pagamento_com_multa(uuid, uuid, uuid, date, text, numeric, date, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_pagamento_com_multa(uuid, uuid, uuid, date, text, numeric, date, numeric) TO service_role;
COMMENT ON FUNCTION public.registrar_pagamento_com_multa(uuid, uuid, uuid, date, text, numeric, date, numeric) IS
  'O "Registrar pagamento" com multa por atraso: dá a baixa na conta a pagar (o valor e o vencimento dela não recebem a multa) e lança a multa como conta própria, paga na mesma data e forma, em Despesa Financeira › Multa por atraso, ligada à conta (origin_type MULTA_POR_ATRASO). A multa não gera crédito.';

-- 3. A multa segue a baixa da conta de origem
CREATE OR REPLACE FUNCTION public.multa_acompanha_a_conta()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $fn$
DECLARE v_j record; v_espelho uuid;
BEGIN
  IF TG_OP = 'DELETE' OR (OLD.paid_date IS NOT NULL AND NEW.paid_date IS NULL) OR (NEW.is_active IS FALSE AND OLD.is_active IS NOT FALSE) THEN
    -- cancelar o pagamento, inativar ou excluir: a multa e inativada (o pagamento dela nao aconteceu); nada e apagado
    UPDATE cash_entries SET is_active = false
     WHERE tenant_id = OLD.tenant_id AND origin_type = 'MULTA_POR_ATRASO' AND origin_id = OLD.id AND is_active IS NOT FALSE AND reversed_at IS NULL;
  ELSIF NEW.reversed_at IS NOT NULL AND OLD.reversed_at IS NULL THEN
    -- o estorno estorna tudo: a multa e estornada como a tela estorna (o espelho na data do estorno; o mes original intacto)
    FOR v_j IN SELECT * FROM cash_entries
                WHERE tenant_id = NEW.tenant_id AND origin_type = 'MULTA_POR_ATRASO' AND origin_id = NEW.id AND is_active IS NOT FALSE
                  AND reversed_at IS NULL
                FOR UPDATE LOOP
      INSERT INTO cash_entries (tenant_id, type, amount, description, due_date, paid_date, origin_type, origin_id, reversal_of_entry_id, recurrence_type,
                                expense_category, expense_group, is_active, valor_icms, valor_pis, valor_cofins, valor_ipi, valor_cbs, valor_ibs)
      VALUES (v_j.tenant_id, 'INCOME', v_j.amount, 'Estorno — ' || coalesce(v_j.description, ''), NEW.reversed_at, NEW.reversed_at, 'ESTORNO', v_j.id, v_j.id, 'ONCE',
              v_j.expense_category, v_j.expense_group, true, 0, 0, 0, 0, 0, 0)
      RETURNING id INTO v_espelho;
      UPDATE cash_entries SET reversed_at = NEW.reversed_at, reversal_entry_id = v_espelho WHERE id = v_j.id;
    END LOOP;
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END
$fn$;
REVOKE ALL ON FUNCTION public.multa_acompanha_a_conta() FROM PUBLIC, anon, authenticated, service_role;
COMMENT ON FUNCTION public.multa_acompanha_a_conta() IS
  'Gatilho da cash_entries: cancelar o pagamento, inativar ou excluir a conta inativa a multa por atraso dela; estornar a conta estorna a multa (espelho na data do estorno).';

DO $gatilhos$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.cash_entries'::regclass AND tgname = 'multa_acompanha_a_baixa') THEN
    CREATE TRIGGER multa_acompanha_a_baixa AFTER UPDATE OF paid_date, reversed_at, is_active ON public.cash_entries
      FOR EACH ROW EXECUTE FUNCTION public.multa_acompanha_a_conta();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.cash_entries'::regclass AND tgname = 'multa_acompanha_a_exclusao') THEN
    CREATE TRIGGER multa_acompanha_a_exclusao BEFORE DELETE ON public.cash_entries
      FOR EACH ROW EXECUTE FUNCTION public.multa_acompanha_a_conta();
  END IF;
END
$gatilhos$;

DO $verifica$
DECLARE v_txt text;
BEGIN
  IF to_regprocedure('public.registrar_pagamento_com_multa(uuid,uuid,uuid,date,text,numeric,date,numeric)') IS NULL THEN
    RAISE EXCEPTION 'verificacao 1: falta a funcao.';
  END IF;
  SELECT string_agg(DISTINCT r.rolname, ', ' ORDER BY r.rolname) INTO v_txt
    FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a JOIN pg_roles r ON r.oid = a.grantee
   WHERE p.oid = 'public.registrar_pagamento_com_multa(uuid,uuid,uuid,date,text,numeric,date,numeric)'::regprocedure AND a.privilege_type = 'EXECUTE'
     AND r.rolname <> 'postgres';
  IF v_txt IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'verificacao 2: o EXECUTE da funcao e de % (esperado so service_role).', coalesce(v_txt, 'ninguem'); END IF;
  IF EXISTS (SELECT 1 FROM pg_proc WHERE oid = 'public.registrar_pagamento_com_multa(uuid,uuid,uuid,date,text,numeric,date,numeric)'::regprocedure AND prosecdef) THEN
    RAISE EXCEPTION 'verificacao 3: a funcao e SECURITY DEFINER (esperado INVOKER: quem chama e o service_role).';
  END IF;
  IF NOT (SELECT prosecdef FROM pg_proc WHERE oid = 'public.multa_acompanha_a_conta()'::regprocedure)
     OR (SELECT count(*) FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a JOIN pg_roles r ON r.oid = a.grantee
          WHERE p.oid = 'public.multa_acompanha_a_conta()'::regprocedure AND a.privilege_type = 'EXECUTE' AND r.rolname IN ('anon', 'authenticated', 'service_role')) > 0 THEN
    RAISE EXCEPTION 'verificacao 4: a funcao do gatilho tem de ser SECURITY DEFINER e nao executavel por anon, authenticated ou service_role.';
  END IF;
  SELECT string_agg(tgname, ', ' ORDER BY tgname) INTO v_txt FROM pg_trigger WHERE tgrelid = 'public.cash_entries'::regclass AND tgname LIKE 'multa\_%';
  IF v_txt IS DISTINCT FROM 'multa_acompanha_a_baixa, multa_acompanha_a_exclusao' THEN
    RAISE EXCEPTION 'verificacao 5: os gatilhos da multa sao %.', coalesce(v_txt, 'nenhum');
  END IF;
  SELECT string_agg(tgname, ', ' ORDER BY tgname) INTO v_txt FROM pg_trigger WHERE tgrelid = 'public.cash_entries'::regclass AND tgname LIKE 'credito\_%';
  IF v_txt IS DISTINCT FROM 'credito_acompanha_a_baixa, credito_acompanha_a_exclusao' THEN RAISE EXCEPTION 'verificacao 6: os gatilhos do livro mudaram: %.', coalesce(v_txt, 'nenhum'); END IF;
  SELECT indexdef INTO v_txt FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'cash_entries_uma_multa_por_conta';
  IF v_txt IS NULL OR v_txt NOT LIKE 'CREATE UNIQUE INDEX%' OR v_txt NOT LIKE '%MULTA_POR_ATRASO%' THEN
    RAISE EXCEPTION 'verificacao 7: falta o indice unico parcial da multa (%).', coalesce(v_txt, 'nenhum');
  END IF;
  IF EXISTS (SELECT 1 FROM public.cash_entries WHERE origin_type = 'MULTA_POR_ATRASO') THEN
    RAISE EXCEPTION 'verificacao 8: a migracao nao grava lancamento, e ha lancamento de multa.';
  END IF;
END
$verifica$;

NOTIFY pgrst, 'reload schema';

COMMIT;
