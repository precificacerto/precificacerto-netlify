-- 20261203000300 — Pedido 0114 consolidado (PO, 03/12/2026), itens 1, 2, 5 e 6 (ROL-129): preços e tempo que faltam no teste 1247. INSERT se não existir; nada apagado; nenhum item de levantamento/orçamento já gravado é tocado.
--   1) Wolff REFORCO vigente (a3d82a15-e07e-4c47-8509-552b4d58b0e4), como a linha 8431 (MT, barra de 6 m, vendido por barra, sem cor, ICMS 12 / PIS-COFINS 9,25, IPI creditável 0): custo = BRUTO da barra.
--      8440 REFORÇO MARCO 39X13MM ESP. 1,55MM: valor_metro 9,80 / barra 58,80 · 8441 REFORÇO FOLHA 40X55X35MM ESP. 1,95MM: valor_metro 23,80 / barra 142,80 · referencia_perfil = código.
--   2) Celsus FERRAGENS vigente (41049655-d22f-473c-be1d-2fea6ee5d348), UN, vendido por unidade, ICMS 12 / PIS-COFINS 9,25, custo BRUTO: 17506 120,44 · 21500 221,83 · 21501 264,69 · 17725 70,72 (WVetro) · 12058 1,94 (WVetro).
--      referencia_perfil = código nas cinco; codigo_wvetro = código só nas duas "(WVetro)".
--      CORREÇÃO AUTORIZADA (UPDATE de UM campo, uma linha): a linha Celsus 8431 (CREMONA FIXA E6,5 BALANCIM...) tinha referencia_perfil = '8431', igual ao reforço Wolff 8431; passa a NULL, para a cascata não trocar reforço por cremona.
--   6) VEZA FERRAGENS alumínio vigente (df6ca6da-fce3-5b27-b57f-6639d030ceeb), UN, no formato da ROL-440 (segmento Ferragem, seção 'cadastro WVetro (tabela VEZA)', ICMS 12 / PIS-COFINS 9,25, IPI creditável 0, codigo_wvetro = referencia_perfil = código, resultado da cascata preenchido como na ROL-440): ROL-129 ROLDANA 63,90 (credito_pct 20,14; credito_valor 12,86946; custo_liquido 51,03054).
--   5) Tempo de fabricação de "DP - L60 5 FOLHAS" no motor PVC vigente (259035a9-2448-4b2a-81fa-5626e5fa985b): 400 min, em orcamentista_motor_tipologia_tempo (por motor_id) — a tabela que a conversa lê.
-- INFERÊNCIAS DO ASSISTENTE (a verificar pelo PO): (a) o tempo vai em orcamentista_motor_tipologia_tempo, não em orcamentista_motor_tipologia.tempo_fabricacao_min (obsoleta, que ninguém lê: levantamento-da-conversa.ts); (b) NCM, peso, valor_metro_12 e valor_barra_12 do 8440/8441 ficam vazios (o pedido não os traz); secao/segmento copiados da 8431; (c) nas ferragens, segmento 'Ferragem' e secao 'Acessório' copiados da 8431 Celsus; (d) crédito/líquido ficam vazios como na 8431: o líquido sai da cascata do motor (8440 46,96; 8441 114,04; 17506 96,18; 21500 177,15; 21501 211,38), nunca gravado.
-- GUARDA (aborta sem gravar): tabelas vigentes da categoria/família certas; os 8 códigos novos ausentes (codigo, codigo_wvetro e referencia_perfil); a linha Celsus 8431 existe com referencia_perfil '8431'; a tipologia existe no motor e ainda não tem tempo.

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
   WHERE (i.tabela_id = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb' AND 'ROL-129' IN (i.codigo, coalesce(i.referencia_perfil, ''), coalesce(i.codigo_wvetro, '')))
      OR (i.tabela_id = 'a3d82a15-e07e-4c47-8509-552b4d58b0e4' AND '8440' IN (i.codigo, coalesce(i.referencia_perfil, ''), coalesce(i.codigo_wvetro, '')))
      OR (i.tabela_id = 'a3d82a15-e07e-4c47-8509-552b4d58b0e4' AND '8441' IN (i.codigo, coalesce(i.referencia_perfil, ''), coalesce(i.codigo_wvetro, '')))
      OR (i.tabela_id = '41049655-d22f-473c-be1d-2fea6ee5d348' AND (i.codigo IN ('17506', '21500', '21501', '17725', '12058') OR i.referencia_perfil IN ('17506', '21500', '21501', '17725', '12058') OR i.codigo_wvetro IN ('17506', '21500', '21501', '17725', '12058')));
  IF v_n <> 0 THEN RAISE EXCEPTION 'guarda: algum dos 8 codigos ja existe nas tabelas (%). Nada foi gravado.', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id = '41049655-d22f-473c-be1d-2fea6ee5d348' AND codigo = '8431' AND referencia_perfil = '8431';
  IF v_n <> 1 THEN RAISE EXCEPTION 'guarda: a linha Celsus 8431 com referencia_perfil 8431 deveria existir uma vez (achei %). Nada foi gravado.', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia_detalhe WHERE motor_id = '259035a9-2448-4b2a-81fa-5626e5fa985b' AND tipologia = 'DP - L60 5 FOLHAS';
  IF v_n <> 1 THEN RAISE EXCEPTION 'guarda: a tipologia DP - L60 5 FOLHAS deveria existir uma vez no motor 259035a9 (achei %). Nada foi gravado.', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia_tempo WHERE motor_id = '259035a9-2448-4b2a-81fa-5626e5fa985b' AND tipologia = 'DP - L60 5 FOLHAS';
  IF v_n <> 0 THEN RAISE EXCEPTION 'guarda: a tipologia DP - L60 5 FOLHAS ja tem tempo (%). Nada foi gravado.', v_n; END IF;
END
$guarda$;

INSERT INTO public.orcamentista_tabela_item
  (tabela_id, codigo, descricao, medida_barra_m, unidade, segmento, secao, vendido_por, custo, valor_metro_interno, valor_barra_interno, cred_icms_pct, cred_pis_cofins_pct, cred_ipi_pct, cor, referencia_perfil)
VALUES
  ('a3d82a15-e07e-4c47-8509-552b4d58b0e4', '8440', 'REFORÇO MARCO 39X13MM ESP. 1,55MM',        6, 'MT', 'Reforço', 'PERFIS DE ALUMINIO - DIVERSOS', 'barra', 58.80,  9.80,  58.80,  12, 9.25, 0, NULL, '8440'),
  ('a3d82a15-e07e-4c47-8509-552b4d58b0e4', '8441', 'REFORÇO FOLHA 40X55X35MM ESP. 1,95MM',     6, 'MT', 'Reforço', 'PERFIS DE ALUMINIO - DIVERSOS', 'barra', 142.80, 23.80, 142.80, 12, 9.25, 0, NULL, '8441');

INSERT INTO public.orcamentista_tabela_item
  (tabela_id, codigo, descricao, unidade, segmento, secao, vendido_por, custo, cred_icms_pct, cred_pis_cofins_pct, cor, codigo_wvetro, referencia_perfil)
VALUES
  ('41049655-d22f-473c-be1d-2fea6ee5d348', '17506', 'CREMONA CORRER CFECH. E25 1600 3FECHOS 1701-2600 PRA', 'UN', 'Ferragem', 'Acessório', 'unidade', 120.44, 12, 9.25, NULL, NULL,    '17506'),
  ('41049655-d22f-473c-be1d-2fea6ee5d348', '21500', 'CREMONA DE CORRER E25 1600MM INOX 304',               'UN', 'Ferragem', 'Acessório', 'unidade', 221.83, 12, 9.25, NULL, NULL,    '21500'),
  ('41049655-d22f-473c-be1d-2fea6ee5d348', '21501', 'CREMONA DE CORRER COM FECHADURA E25 1600MM INOX 304', 'UN', 'Ferragem', 'Acessório', 'unidade', 264.69, 12, 9.25, NULL, NULL,    '21501'),
  ('41049655-d22f-473c-be1d-2fea6ee5d348', '17725', 'CREMONA DE CORRER E25 2140MM PRATA',                 'UN', 'Ferragem', 'Acessório', 'unidade', 70.72,  12, 9.25, NULL, '17725', '17725'),
  ('41049655-d22f-473c-be1d-2fea6ee5d348', '12058', 'CALÇO NYLON CINZA 27 X 14,5 X 46,5MM P/ PVC 04',      'UN', 'Ferragem', 'Acessório', 'unidade', 1.94,   12, 9.25, NULL, '12058', '12058');

INSERT INTO public.orcamentista_tabela_item
  (tabela_id, codigo, descricao, unidade, segmento, secao, vendido_por, custo, cred_icms_pct, cred_pis_cofins_pct, cred_ipi_pct, credito_pct, credito_valor, custo_liquido, cor, codigo_wvetro, referencia_perfil)
VALUES
  ('df6ca6da-fce3-5b27-b57f-6639d030ceeb', 'ROL-129', 'ROLDANA', 'UN', 'Ferragem', 'cadastro WVetro (tabela VEZA)', 'unidade', 63.90, 12, 9.25, 0, 20.14, 12.86946, 51.03054, NULL, 'ROL-129', 'ROL-129');

UPDATE public.orcamentista_tabela_item SET referencia_perfil = NULL
 WHERE tabela_id = '41049655-d22f-473c-be1d-2fea6ee5d348' AND codigo = '8431' AND referencia_perfil = '8431';

INSERT INTO public.orcamentista_motor_tipologia_tempo (motor_id, tipologia, tempo_fabricacao_min, tempo_origem)
VALUES ('259035a9-2448-4b2a-81fa-5626e5fa985b', 'DP - L60 5 FOLHAS', 400, 'definido pelo dono do produto: 400 min — pedido 0114, 03/12/2026');

DO $verifica$
DECLARE
  v_n integer;
BEGIN
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id = 'a3d82a15-e07e-4c47-8509-552b4d58b0e4' AND codigo IN ('8440', '8441') AND referencia_perfil = codigo AND cor IS NULL AND unidade = 'MT' AND medida_barra_m = 6 AND vendido_por = 'barra' AND custo = valor_barra_interno AND credito_pct IS NULL AND custo_liquido IS NULL AND ((codigo = '8440' AND custo = 58.80 AND valor_metro_interno = 9.80) OR (codigo = '8441' AND custo = 142.80 AND valor_metro_interno = 23.80));
  IF v_n <> 2 THEN RAISE EXCEPTION 'verifica: os 2 reforcos 8440/8441, achei %', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id = '41049655-d22f-473c-be1d-2fea6ee5d348' AND unidade = 'UN' AND vendido_por = 'unidade' AND cor IS NULL AND referencia_perfil = codigo AND cred_icms_pct = 12 AND cred_pis_cofins_pct = 9.25 AND custo_liquido IS NULL
    AND (codigo, custo) IN (('17506', 120.44), ('21500', 221.83), ('21501', 264.69), ('17725', 70.72), ('12058', 1.94))
    AND ((codigo IN ('17725', '12058') AND codigo_wvetro = codigo) OR (codigo IN ('17506', '21500', '21501') AND codigo_wvetro IS NULL));
  IF v_n <> 5 THEN RAISE EXCEPTION 'verifica: as 5 ferragens Celsus, achei %', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb' AND codigo = 'ROL-129' AND custo = 63.90 AND unidade = 'UN' AND vendido_por = 'unidade' AND cor IS NULL AND codigo_wvetro = codigo AND referencia_perfil = codigo AND credito_pct = 20.14 AND abs(credito_valor - custo * credito_pct / 100) < 0.00005 AND abs(custo_liquido - (custo - credito_valor)) < 0.00005;
  IF v_n <> 1 THEN RAISE EXCEPTION 'verifica: a ROL-129, achei %', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id = '41049655-d22f-473c-be1d-2fea6ee5d348' AND codigo = '8431' AND referencia_perfil IS NULL AND custo = 284.93;
  IF v_n <> 1 THEN RAISE EXCEPTION 'verifica: a Celsus 8431 deveria ficar sem referencia e com o mesmo custo (achei %)', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id = 'a3d82a15-e07e-4c47-8509-552b4d58b0e4' AND codigo = '8431' AND referencia_perfil = '8431';
  IF v_n <> 1 THEN RAISE EXCEPTION 'verifica: o reforco Wolff 8431 deveria seguir com a referencia 8431 (achei %)', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id = 'a3d82a15-e07e-4c47-8509-552b4d58b0e4'; IF v_n <> 74 THEN RAISE EXCEPTION 'verifica: REFORCO deveria ter 74 itens (72 + 2), achei %', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id = '41049655-d22f-473c-be1d-2fea6ee5d348'; IF v_n <> 256 THEN RAISE EXCEPTION 'verifica: FERRAGENS deveria ter 256 itens (251 + 5), achei %', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb'; IF v_n <> 33 THEN RAISE EXCEPTION 'verifica: VEZA FERRAGENS deveria ter 33 itens (32 + 1), achei %', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia_tempo WHERE motor_id = '259035a9-2448-4b2a-81fa-5626e5fa985b' AND tipologia = 'DP - L60 5 FOLHAS' AND tempo_fabricacao_min = 400 AND tabela_id IS NULL;
  IF v_n <> 1 THEN RAISE EXCEPTION 'verifica: o tempo 400 da L60 5 folhas, achei %', v_n; END IF;
END
$verifica$;

COMMIT;
