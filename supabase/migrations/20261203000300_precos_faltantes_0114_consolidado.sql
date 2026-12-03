-- 20261203000300 — Pedido 0114 CONSOLIDADO (PO, 03/12/2026): o que faltava depois da 20261203000200 (pivôs e vidros insulados, já em produção).
-- SÓ INSERT, mais UM UPDATE de um campo (item 3 abaixo); nada é apagado, nenhum levantamento ou orçamento já gravado é tocado ("nada recalculado para trás").
-- Preço = BRUTO na coluna custo; créditos em cascata nas colunas de crédito (ICMS 12, depois PIS/COFINS 9,25 sobre o saldo). Nunca o líquido no preço.
--   1) REFORCO Wolff PVC vigente (a3d82a15-e07e-4c47-8509-552b4d58b0e4), no formato da linha 8431 (MT, barra de 6 m, vendido_por barra, sem cor;
--      custo = valor_barra_interno; valor_metro_interno = o metro informado pelo PO):
--        8440 REFORÇO MARCO 39X13MM ESP. 1,55MM  — 9,80/m bruto → barra 58,80 (líquido 46,96)
--        8441 REFORÇO FOLHA 40X55X35MM ESP. 1,95MM — 23,80/m bruto → barra 142,80 (líquido 114,04)
--   2) FERRAGENS Celsus PVC vigente (41049655-d22f-473c-be1d-2fea6ee5d348), UN, vendido_por unidade, no formato da linha 15396:
--        17506 120,44 · 21500 221,83 · 21501 264,69 (preço do PO) · 17725 70,72 · 12058 1,94 (WVetro tabela 31452).
--   3) Correção: a linha Celsus 8431 (CREMONA FIXA E6,5 BALANCIM…) tem referencia_perfil = 8431, a mesma do reforço Wolff 8431. Só esse campo vira NULL,
--      para a cascata nunca trocar reforço por cremona. O código e o preço da cremona ficam.
--   4) Tempo de fabricação da tipologia "DP - L60 5 FOLHAS" no motor PVC vigente (259035a9-2448-4b2a-81fa-5626e5fa985b): 400 min (informado pelo PO).
--      Mora em orcamentista_motor_tipologia_tempo (é onde o cálculo lê; a DP-39 está lá com 63).
--   5) FERRAGENS VEZA alumínio vigente (df6ca6da-fce3-5b27-b57f-6639d030ceeb), no formato da ROL-440 (resultado da cascata preenchido):
--        ROL-129 ROLDANA ROMANA STRONG FIT SIMP.(UN)150KG P/FOLHA — 63,90 (WVetro tabela 31452; o pedido dizia só "ROLDANA", a descrição é a do WVetro).
-- INFERÊNCIAS DO ASSISTENTE (a verificar pelo PO): NCM fica vazio nas linhas novas (o WVetro dá 39252000 para os reforços de aço e para a cremona 17725,
-- o que não confere com a 8431, 72169100; o pedido não traz NCM). Segmento e seção copiados das vizinhas. Sem IPI creditável.
-- GUARDA (aborta sem gravar): as três tabelas existem, vigentes, da categoria e família certas; nenhum dos 8 códigos existe nelas; a Celsus 8431 existe com a
-- referência 8431; o motor existe e a tipologia está nele sem tempo. VERIFICA: as linhas novas, a referência zerada e as contagens (antes + novas).

BEGIN;

DO $guarda$
DECLARE
  v_n integer;
BEGIN
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela t WHERE t.id = 'a3d82a15-e07e-4c47-8509-552b4d58b0e4' AND t.categoria_chave = 'REFORCO' AND t.familia = 'PVC' AND t.vigente;
  IF v_n <> 1 THEN RAISE EXCEPTION 'guarda: a tabela vigente REFORCO PVC (a3d82a15) nao existe como esperado (achei %). Nada foi gravado.', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela t WHERE t.id = '41049655-d22f-473c-be1d-2fea6ee5d348' AND t.categoria_chave = 'FERRAGENS' AND t.familia = 'PVC' AND t.vigente;
  IF v_n <> 1 THEN RAISE EXCEPTION 'guarda: a tabela vigente FERRAGENS PVC (41049655) nao existe como esperado (achei %). Nada foi gravado.', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela t WHERE t.id = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb' AND t.categoria_chave = 'FERRAGENS' AND t.familia = 'ALUMINIO' AND t.vigente;
  IF v_n <> 1 THEN RAISE EXCEPTION 'guarda: a tabela vigente FERRAGENS ALUMINIO (df6ca6da) nao existe como esperado (achei %). Nada foi gravado.', v_n; END IF;

  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item i
   WHERE (i.tabela_id = 'a3d82a15-e07e-4c47-8509-552b4d58b0e4' AND (i.codigo IN ('8440', '8441') OR i.referencia_perfil IN ('8440', '8441')))
      OR (i.tabela_id = '41049655-d22f-473c-be1d-2fea6ee5d348' AND (i.codigo IN ('17506', '21500', '21501', '17725', '12058') OR i.referencia_perfil IN ('17506', '21500', '21501', '17725', '12058')))
      OR (i.tabela_id = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb' AND (i.codigo = 'ROL-129' OR i.codigo_wvetro = 'ROL-129' OR i.referencia_perfil = 'ROL-129'));
  IF v_n <> 0 THEN RAISE EXCEPTION 'guarda: algum dos 8 codigos ja existe nas tabelas (%). Nada foi gravado.', v_n; END IF;

  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id = '41049655-d22f-473c-be1d-2fea6ee5d348' AND codigo = '8431' AND referencia_perfil = '8431' AND descricao LIKE 'CREMONA FIXA%';
  IF v_n <> 1 THEN RAISE EXCEPTION 'guarda: a cremona Celsus 8431 com referencia 8431 nao esta como esperado (achei %). Nada foi gravado.', v_n; END IF;

  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia_detalhe WHERE motor_id = '259035a9-2448-4b2a-81fa-5626e5fa985b' AND tipologia = 'DP - L60 5 FOLHAS';
  IF v_n <> 1 THEN RAISE EXCEPTION 'guarda: a tipologia DP - L60 5 FOLHAS nao esta no motor 259035a9 (achei %). Nada foi gravado.', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia_tempo WHERE motor_id = '259035a9-2448-4b2a-81fa-5626e5fa985b' AND tipologia = 'DP - L60 5 FOLHAS';
  IF v_n <> 0 THEN RAISE EXCEPTION 'guarda: a DP - L60 5 FOLHAS ja tem tempo no motor (%). Nada foi gravado.', v_n; END IF;
END
$guarda$;

-- 1) reforços Wolff (formato da 8431)
INSERT INTO public.orcamentista_tabela_item
  (tabela_id, codigo, descricao, medida_barra_m, unidade, segmento, secao, vendido_por, custo, valor_metro_interno, valor_barra_interno, cred_icms_pct, cred_pis_cofins_pct, cred_ipi_pct, cor, referencia_perfil)
VALUES
  ('a3d82a15-e07e-4c47-8509-552b4d58b0e4', '8440', 'REFORÇO MARCO 39X13MM ESP. 1,55MM', 6, 'MT', 'Reforço', 'PERFIS DE ALUMINIO - DIVERSOS', 'barra', 58.80, 9.80, 58.80, 12, 9.25, 0, NULL, '8440'),
  ('a3d82a15-e07e-4c47-8509-552b4d58b0e4', '8441', 'REFORÇO FOLHA 40X55X35MM ESP. 1,95MM', 6, 'MT', 'Reforço', 'PERFIS DE ALUMINIO - DIVERSOS', 'barra', 142.80, 23.80, 142.80, 12, 9.25, 0, NULL, '8441');

-- 2) ferragens Celsus (formato da 15396)
INSERT INTO public.orcamentista_tabela_item
  (tabela_id, codigo, descricao, unidade, segmento, secao, vendido_por, custo, cred_icms_pct, cred_pis_cofins_pct, cor, referencia_perfil)
VALUES
  ('41049655-d22f-473c-be1d-2fea6ee5d348', '17506', 'CREMONA CORRER CFECH. E25 1600 3FECHOS 1701-2600 PRA', 'UN', 'Ferragem', 'Acessório', 'unidade', 120.44, 12, 9.25, NULL, '17506'),
  ('41049655-d22f-473c-be1d-2fea6ee5d348', '21500', 'CREMONA DE CORRER E25 1600MM INOX 304', 'UN', 'Ferragem', 'Acessório', 'unidade', 221.83, 12, 9.25, NULL, '21500'),
  ('41049655-d22f-473c-be1d-2fea6ee5d348', '21501', 'CREMONA DE CORRER COM FECHADURA E25 1600MM INOX 304', 'UN', 'Ferragem', 'Acessório', 'unidade', 264.69, 12, 9.25, NULL, '21501'),
  ('41049655-d22f-473c-be1d-2fea6ee5d348', '17725', 'CREMONA DE CORRER E25 2140MM PRATA', 'UN', 'Ferragem', 'Acessório', 'unidade', 70.72, 12, 9.25, NULL, '17725'),
  ('41049655-d22f-473c-be1d-2fea6ee5d348', '12058', 'CALÇO NYLON CINZA 27 X 14,5 X 46,5MM P/ PVC 04', 'UN', 'Ferragem', 'Acessório', 'unidade', 1.94, 12, 9.25, NULL, '12058');

-- 3) a cremona Celsus 8431 deixa de responder pela referência do reforço 8431 (só este campo)
UPDATE public.orcamentista_tabela_item SET referencia_perfil = NULL
 WHERE tabela_id = '41049655-d22f-473c-be1d-2fea6ee5d348' AND codigo = '8431' AND referencia_perfil = '8431' AND descricao LIKE 'CREMONA FIXA%';

-- 4) tempo da DP - L60 5 FOLHAS
INSERT INTO public.orcamentista_motor_tipologia_tempo (motor_id, tabela_id, tipologia, tempo_fabricacao_min, tempo_origem)
VALUES ('259035a9-2448-4b2a-81fa-5626e5fa985b', NULL, 'DP - L60 5 FOLHAS', 400, 'informado pelo PO em 03/12/2026 (pedido 0114)');

-- 5) ROL-129 VEZA (formato da ROL-440, resultado da cascata preenchido: 63,90 × 20,14% = 12,86946; líquido 51,03054)
INSERT INTO public.orcamentista_tabela_item
  (tabela_id, codigo, descricao, unidade, segmento, secao, vendido_por, custo, cred_icms_pct, cred_pis_cofins_pct, cred_ipi_pct, credito_pct, credito_valor, custo_liquido, cor, codigo_wvetro, referencia_perfil)
VALUES
  ('df6ca6da-fce3-5b27-b57f-6639d030ceeb', 'ROL-129', 'ROLDANA ROMANA STRONG FIT SIMP.(UN)150KG P/FOLHA', 'UN', 'Ferragem', 'cadastro WVetro (tabela VEZA)', 'unidade', 63.90, 12, 9.25, 0, 20.14, 12.86946, 51.03054, NULL, 'ROL-129', 'ROL-129');

DO $verifica$
DECLARE
  v_n integer;
BEGIN
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id = 'a3d82a15-e07e-4c47-8509-552b4d58b0e4' AND vendido_por = 'barra' AND medida_barra_m = 6
     AND ((codigo = '8440' AND custo = 58.80 AND valor_metro_interno = 9.80) OR (codigo = '8441' AND custo = 142.80 AND valor_metro_interno = 23.80)) AND custo = valor_barra_interno;
  IF v_n <> 2 THEN RAISE EXCEPTION 'verifica: os 2 reforcos (barra = 6 x metro), achei %', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id = '41049655-d22f-473c-be1d-2fea6ee5d348' AND codigo = referencia_perfil
     AND (codigo, custo) IN (('17506', 120.44), ('21500', 221.83), ('21501', 264.69), ('17725', 70.72), ('12058', 1.94));
  IF v_n <> 5 THEN RAISE EXCEPTION 'verifica: as 5 ferragens Celsus, achei %', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE referencia_perfil = '8431';
  IF v_n <> 1 THEN RAISE EXCEPTION 'verifica: a referencia 8431 deveria sobrar so no reforco Wolff, achei %', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE referencia_perfil = '8431' AND tabela_id = 'a3d82a15-e07e-4c47-8509-552b4d58b0e4';
  IF v_n <> 1 THEN RAISE EXCEPTION 'verifica: a referencia 8431 tem de ser a do reforco Wolff, achei %', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia_tempo WHERE motor_id = '259035a9-2448-4b2a-81fa-5626e5fa985b' AND tipologia = 'DP - L60 5 FOLHAS' AND tempo_fabricacao_min = 400;
  IF v_n <> 1 THEN RAISE EXCEPTION 'verifica: o tempo de 400 min da DP - L60 5 FOLHAS, achei %', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb' AND codigo = 'ROL-129' AND custo = 63.90
     AND abs(credito_valor - custo * credito_pct / 100) < 0.00005 AND abs(custo_liquido - (custo - credito_valor)) < 0.00005;
  IF v_n <> 1 THEN RAISE EXCEPTION 'verifica: a ROL-129 com a cascata fechando, achei %', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id = 'a3d82a15-e07e-4c47-8509-552b4d58b0e4'; IF v_n <> 74 THEN RAISE EXCEPTION 'verifica: REFORCO deveria ter 74 itens (72 + 2), achei %', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id = '41049655-d22f-473c-be1d-2fea6ee5d348'; IF v_n <> 256 THEN RAISE EXCEPTION 'verifica: FERRAGENS Celsus deveria ter 256 itens (251 + 5), achei %', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb'; IF v_n <> 33 THEN RAISE EXCEPTION 'verifica: FERRAGENS VEZA deveria ter 33 itens (32 + 1), achei %', v_n; END IF;
END
$verifica$;

COMMIT;
