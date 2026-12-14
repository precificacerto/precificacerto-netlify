-- 20261214000700 -- dono do produto, 14/12/2026: "Para 350 kg a gente bota a roldana mais forte. Abaixo dela até 150 kg a gente deixa a outra. E a
-- outra é normalzinha."
--
-- GRAVA DADO DO CATALOGO (motor VEZA Aluminio v2 e a VEZA FERRAGENS). Nada e apagado.
-- (A) Nas 16 tipologias que usam a ROL-20089 fixa (condicao 'sempre'), nenhuma com variavel R (medido em 14/12/2026): a variavel R
--     '1 = ROLDANA NORMAL ATÉ 150 KG POR FOLHA (ROL-20089) [1]; 2 = ROLDANA FORTE ATÉ 350 KG POR FOLHA (ROL-19808) [2]', padrao 1. O calculo (`roldana-pelo-peso.ts`) le os kg das opcoes e escolhe pelo peso da folha: ate 150 kg a
--     normal, acima de 150 ate 350 a forte, acima de 350 falta nomeada. As duas opcoes trocam uma peca pela outra: a fronteira usa o padrao e o
--     agente nao pergunta.
-- (B) A ROL-20089 passa a '(R=1)' e entra a ROL-19808 (ROLDANA DUPLA ATE 350 KG POR FOLHA), mesma quantidade, '(R=2)'; com antes e depois no log.
-- (C) O item ROL19808 da VEZA FERRAGENS (so existe em PRETO no WVetro) passa a SEM COR: a roldana nao aparece e serve a qualquer cor da esquadria
--     (como a ROL-20089, gravada sem cor na 20261214000200). Com log.
BEGIN;

DO $guarda$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_insumo WHERE motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND tipologia IN ('JC200', 'JC202', 'JC301', 'JC401', 'JC402', 'JC403', 'JC501', 'JC600', 'JC601', 'JC604', 'JC800', 'JC803', 'JCT303', 'JCT405', 'MINIMALISTA-JC200', 'PC200VZ')
     AND insumo IN ('ROL-20089', 'ROL-20089/VEZA') AND condicao = 'sempre';
  IF v_n <> 16 THEN RAISE EXCEPTION 'guarda: esperava 16 linhas da ROL-20089 com condicao sempre (medido em 14/12/2026), achei %. Nada foi gravado.', v_n; END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_motor_insumo WHERE motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND tipologia IN ('JC200', 'JC202', 'JC301', 'JC401', 'JC402', 'JC403', 'JC501', 'JC600', 'JC601', 'JC604', 'JC800', 'JC803', 'JCT303', 'JCT405', 'MINIMALISTA-JC200', 'PC200VZ') AND insumo IN ('ROL-19808', 'ROL-19808/VEZA')) THEN
    RAISE EXCEPTION 'guarda: alguma das 16 ja tem a ROL-19808. Nada foi gravado.'; END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_motor_variavel WHERE motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND tipologia IN ('JC200', 'JC202', 'JC301', 'JC401', 'JC402', 'JC403', 'JC501', 'JC600', 'JC601', 'JC604', 'JC800', 'JC803', 'JCT303', 'JCT405', 'MINIMALISTA-JC200', 'PC200VZ') AND variavel = 'R') THEN
    RAISE EXCEPTION 'guarda: alguma das 16 ja tem a variavel R. Nada foi gravado.'; END IF;
  IF (SELECT count(*) FROM public.orcamentista_tabela_item WHERE tabela_id = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb' AND codigo = 'ROL19808' AND cor = 'PRETO') <> 1 THEN
    RAISE EXCEPTION 'guarda: o item ROL19808 PRETO da VEZA FERRAGENS nao e o medido. Nada foi gravado.'; END IF;
END
$guarda$;

DO $carga$
DECLARE v_por uuid; r record; v_antes jsonb;
BEGIN
  SELECT u.id INTO v_por FROM public.users u WHERE u.is_super_admin IS TRUE ORDER BY u.created_at, u.id LIMIT 1;
  -- (A) a variavel R, depois da ultima ordem da tipologia
  INSERT INTO public.orcamentista_motor_variavel (motor_id, ordem, linha, tipologia, variavel, descricao, padrao, min_max, condicao, opcoes)
  SELECT d.motor_id, (SELECT coalesce(max(v.ordem), 1) FROM public.orcamentista_motor_variavel v WHERE v.motor_id = d.motor_id AND v.tipologia = d.tipologia) + 1,
         d.linha, d.tipologia, 'R', 'ROLDANA', '1', '—', 'sempre', '1 = ROLDANA NORMAL ATÉ 150 KG POR FOLHA (ROL-20089) [1]; 2 = ROLDANA FORTE ATÉ 350 KG POR FOLHA (ROL-19808) [2]'
    FROM public.orcamentista_motor_tipologia_detalhe d WHERE d.motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND d.tipologia IN ('JC200', 'JC202', 'JC301', 'JC401', 'JC402', 'JC403', 'JC501', 'JC600', 'JC601', 'JC604', 'JC800', 'JC803', 'JCT303', 'JCT405', 'MINIMALISTA-JC200', 'PC200VZ');
  UPDATE public.orcamentista_motor_tipologia t SET variaveis = (SELECT array_agg(DISTINCT v) FROM unnest(t.variaveis || ARRAY['R']) v)
   WHERE t.motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND t.tipologia IN ('JC200', 'JC202', 'JC301', 'JC401', 'JC402', 'JC403', 'JC501', 'JC600', 'JC601', 'JC604', 'JC800', 'JC803', 'JCT303', 'JCT405', 'MINIMALISTA-JC200', 'PC200VZ');
  -- (B) a ROL-19808 ao lado de cada ROL-20089, e a ROL-20089 so com R=1
  INSERT INTO public.orcamentista_motor_insumo (motor_id, ordem, linha, tipologia, insumo, descricao, qtd, condicao, obs, esp_vidro)
  SELECT i.motor_id, (SELECT max(x.ordem) FROM public.orcamentista_motor_insumo x WHERE x.motor_id = i.motor_id AND x.tipologia = i.tipologia) + 1,
         i.linha, i.tipologia, replace(i.insumo, 'ROL-20089', 'ROL-19808'), 'ROLDANA DUPLA ATÉ 350 KG POR FOLHA', i.qtd, '(R=2)',
         'roldana forte: folha acima de 150 kg (dono do produto, 14/12/2026)', i.esp_vidro
    FROM public.orcamentista_motor_insumo i WHERE i.motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND i.tipologia IN ('JC200', 'JC202', 'JC301', 'JC401', 'JC402', 'JC403', 'JC501', 'JC600', 'JC601', 'JC604', 'JC800', 'JC803', 'JCT303', 'JCT405', 'MINIMALISTA-JC200', 'PC200VZ') AND i.insumo IN ('ROL-20089', 'ROL-20089/VEZA') AND i.condicao = 'sempre';
  FOR r IN SELECT i.* FROM public.orcamentista_motor_insumo i WHERE i.motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND i.tipologia IN ('JC200', 'JC202', 'JC301', 'JC401', 'JC402', 'JC403', 'JC501', 'JC600', 'JC601', 'JC604', 'JC800', 'JC803', 'JCT303', 'JCT405', 'MINIMALISTA-JC200', 'PC200VZ')
             AND i.insumo IN ('ROL-20089', 'ROL-20089/VEZA') AND i.condicao = 'sempre' FOR UPDATE LOOP
    v_antes := to_jsonb(r);
    UPDATE public.orcamentista_motor_insumo SET condicao = '(R=1)' WHERE id = r.id;
    INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
    SELECT NULL, 'orcamentista_motor_insumo', r.id::text, jsonb_build_object('orcamentista_motor_insumo', v_antes),
           jsonb_build_object('orcamentista_motor_insumo', to_jsonb(i), 'origem', '20261214000700'), v_por FROM public.orcamentista_motor_insumo i WHERE i.id = r.id;
  END LOOP;
  -- (C) a ROL19808 sem cor
  FOR r IN SELECT i.* FROM public.orcamentista_tabela_item i WHERE i.tabela_id = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb' AND i.codigo = 'ROL19808' FOR UPDATE LOOP
    v_antes := to_jsonb(r);
    UPDATE public.orcamentista_tabela_item SET cor = NULL, descricao = 'ROLDANA DUPLA ATÉ 350 KG POR FOLHA' WHERE id = r.id;
    INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
    SELECT NULL, 'orcamentista_tabela_item', r.id::text, jsonb_build_object('orcamentista_tabela_item', v_antes),
           jsonb_build_object('orcamentista_tabela_item', to_jsonb(i), 'origem', '20261214000700'), v_por FROM public.orcamentista_tabela_item i WHERE i.id = r.id;
  END LOOP;
END
$carga$;

DO $verifica$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_variavel WHERE motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND tipologia IN ('JC200', 'JC202', 'JC301', 'JC401', 'JC402', 'JC403', 'JC501', 'JC600', 'JC601', 'JC604', 'JC800', 'JC803', 'JCT303', 'JCT405', 'MINIMALISTA-JC200', 'PC200VZ') AND variavel = 'R' AND padrao = '1' AND opcoes = '1 = ROLDANA NORMAL ATÉ 150 KG POR FOLHA (ROL-20089) [1]; 2 = ROLDANA FORTE ATÉ 350 KG POR FOLHA (ROL-19808) [2]';
  IF v_n <> 16 THEN RAISE EXCEPTION 'verifica: % variaveis R', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_insumo WHERE motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND tipologia IN ('JC200', 'JC202', 'JC301', 'JC401', 'JC402', 'JC403', 'JC501', 'JC600', 'JC601', 'JC604', 'JC800', 'JC803', 'JCT303', 'JCT405', 'MINIMALISTA-JC200', 'PC200VZ') AND insumo IN ('ROL-20089', 'ROL-20089/VEZA') AND condicao = '(R=1)';
  IF v_n <> 16 THEN RAISE EXCEPTION 'verifica: % ROL-20089 com R=1', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_insumo a JOIN public.orcamentista_motor_insumo b ON b.motor_id = a.motor_id AND b.tipologia = a.tipologia AND b.qtd = a.qtd
   WHERE a.motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND a.tipologia IN ('JC200', 'JC202', 'JC301', 'JC401', 'JC402', 'JC403', 'JC501', 'JC600', 'JC601', 'JC604', 'JC800', 'JC803', 'JCT303', 'JCT405', 'MINIMALISTA-JC200', 'PC200VZ') AND a.condicao = '(R=1)' AND a.insumo LIKE 'ROL-20089%' AND b.condicao = '(R=2)' AND b.insumo = replace(a.insumo, 'ROL-20089', 'ROL-19808');
  IF v_n <> 16 THEN RAISE EXCEPTION 'verifica: % ROL-19808 com a mesma quantidade e R=2', v_n; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_tabela_item WHERE tabela_id = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb' AND codigo = 'ROL19808' AND cor IS NULL AND custo = 172) THEN
    RAISE EXCEPTION 'verifica: o item ROL19808 sem cor'; END IF;
  RAISE NOTICE '20261214000700: 16 tipologias com R (150 / 350 kg), ROL-19808 ao lado, ROL19808 sem cor';
END
$verifica$;

NOTIFY pgrst, 'reload schema';

COMMIT;
