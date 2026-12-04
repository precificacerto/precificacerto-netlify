-- 20261203000400 — Pedido 0115 (PO, 03/12/2026): alumínio VEZA — cor GRAFITE PEROLIZADO CINZA, braços do MAXL-30-001 e NCM das linhas do 0114.
-- AUTORIZADO-PO: 2026-12-03 troca dos 6 braços de maxim-ar do MAXL-30-001 (motor ALU v2) pela tabela do WVetro (BRA-202/208/211/442 por faixa de altura da folha), pedido 0115 do PO (a substituição "só dessas linhas" foi pedida por ele)
--   1) COR: para cada linha NATURAL das 3 tabelas VEZA "por cor" vigentes (PERFIL 769f4aaf, ACESSORIOS_VEDACAO pecas 1 m bf7b283d, INSTALACAO 2ea401c4) cria a linha GRAFITE PEROLIZADO CINZA com os MESMOS campos
--      (descricao, referencia_perfil, peso, medida_barra_m, unidade, vendido_por, ncm, créditos 12 / 9,25 / IPI 0 e a cascata de 20,14%), codigo "<referencia_perfil> GRAFITE PEROLIZADO CINZA" (14 NATURAL de PERFIL têm o sufixo abreviado, NAT/NT: a base é sempre a referência), secao com a cor nova e
--      custo BRUTO = (43,90 + 8,00) x peso x medida_barra_m = 51,90 R$/kg (regra do WVetro, Cadastro de Cores: VALOR TRATAMENTO R$ 8,00/kg sobre o natural). PROVISÓRIO até a VEZA confirmar (aprovado pelo PO em 03/12/2026).
--      Conferência: 30-054 = 51,90 x 0,417 x 6 = 129,8538. Linha NATURAL sem peso ou sem medida da barra NÃO cria (medido em 03/12/2026: 0 de 553); a migração conta e avisa.
--   2) MOTOR ALU v2 (f0c69f9a-a650-49d7-a430-0401bb72779f), tipologia MAXL-30-001: os 6 braços antigos (BRA-202 M=1/M=2, BRA-208 M=3, BRA-442 M=1/M=2/M=3, cada um com a sua condição por M) saem; entram 4 pelo cadastro do WVetro,
--      para todo valor de M, 1 par por módulo (qtd Mh, a mesma de antes), AF = H - FEH (altura da folha do motor):
--      BRA-202/VEZA AF>250 e AF<510 · BRA-208/VEZA AF>509 e AF<710 · BRA-211/VEZA AF>709 e AF<1009 · BRA-442/VEZA AF>1008. n_insumos da tipologia: 23 -> 21. NENHUMA outra tipologia é alterada.
--   3) NCM (UPDATE só do campo ncm, só onde está vazio): 8440 e 8441 = 72169100 (aço, igual ao 8431); 17506, 17725, 21500 e 21501 = 83024100 (igual às outras cremonas Celsus). 12058 continua sem NCM.
-- INFERÊNCIAS DO ASSISTENTE: valor_metro_interno/valor_barra_interno/credito_valor/custo_liquido das linhas novas seguem a regra das naturais (4 casas); a condição usa (H-FEH), como as antigas; os 4 braços ficam nas ordens 30, 32, 33 e 38 da tipologia.
-- GUARDA (aborta sem gravar): as 3 tabelas vigentes ALUMINIO; nenhuma linha GRAFITE; 553 NATURAL (545 + 3 + 5) todas com o código no formato "<referencia_perfil> <sufixo>" (14 de PERFIL têm o sufixo abreviado — NAT/NT —, e a linha nova usa a referência, nunca a abreviação); o motor e a tipologia; os 6 braços exatamente como medidos e 23 insumos; as 6 linhas do 0114 existem sem NCM.

BEGIN;

DO $guarda$
DECLARE
  v_n integer;
BEGIN
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela t
   WHERE t.vigente AND t.familia = 'ALUMINIO' AND (t.id, t.categoria_chave) IN (('769f4aaf-ab73-5f7c-9f3e-60ada1b6e89f', 'PERFIL'), ('bf7b283d-d5a7-57fa-bfd3-04a99aba2cff', 'ACESSORIOS_VEDACAO'), ('2ea401c4-bc9b-5611-bbfe-43766fff7cfc', 'INSTALACAO'));
  IF v_n <> 3 THEN RAISE EXCEPTION 'guarda: as 3 tabelas VEZA por cor vigentes (PERFIL, ACESSORIOS, INSTALACAO) nao existem como esperado (achei %). Nada foi gravado.', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id IN ('769f4aaf-ab73-5f7c-9f3e-60ada1b6e89f', 'bf7b283d-d5a7-57fa-bfd3-04a99aba2cff', '2ea401c4-bc9b-5611-bbfe-43766fff7cfc') AND upper(cor) LIKE 'GRAFITE%';
  IF v_n <> 0 THEN RAISE EXCEPTION 'guarda: ja existem % linhas GRAFITE nas tabelas VEZA. Nada foi gravado.', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id IN ('769f4aaf-ab73-5f7c-9f3e-60ada1b6e89f', 'bf7b283d-d5a7-57fa-bfd3-04a99aba2cff', '2ea401c4-bc9b-5611-bbfe-43766fff7cfc') AND cor = 'NATURAL';
  IF v_n <> 553 THEN RAISE EXCEPTION 'guarda: deveria haver 553 linhas NATURAL (545 + 5 + 3), achei %. Nada foi gravado.', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id IN ('769f4aaf-ab73-5f7c-9f3e-60ada1b6e89f', 'bf7b283d-d5a7-57fa-bfd3-04a99aba2cff', '2ea401c4-bc9b-5611-bbfe-43766fff7cfc') AND cor = 'NATURAL' AND (referencia_perfil IS NULL OR codigo NOT LIKE referencia_perfil || ' %');
  IF v_n <> 0 THEN RAISE EXCEPTION 'guarda: % linhas NATURAL cujo codigo nao e "<referencia_perfil> <sufixo>". Nada foi gravado.', v_n; END IF;

  SELECT count(*) INTO v_n FROM public.orcamentista_motor_insumo WHERE motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND tipologia = 'MAXL-30-001';
  IF v_n <> 23 THEN RAISE EXCEPTION 'guarda: o MAXL-30-001 do motor ALU v2 deveria ter 23 insumos, achei %. Nada foi gravado.', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_insumo WHERE motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND tipologia = 'MAXL-30-001' AND (id, insumo, ordem, condicao) IN (
    ('48bf4b28-0217-4fe5-b6e4-f75235e29188', 'BRA-202/VEZA', 30, '(M=1) and ((H-FEH)<516)'),
    ('4f12c881-53ca-4957-8314-53561787cc9a', 'BRA-442/VEZA', 32, '(M=1) and ((H-FEH)>1006)'),
    ('0978ada3-1a38-4a62-b237-40cb5ccdb6a4', 'BRA-442/VEZA', 33, '(M=2) and ((H-FEH)>996)'),
    ('2dd25d22-fba9-47af-b094-7ea33028a875', 'BRA-202/VEZA', 38, '(M=2) and ((H-FEH)<516)'),
    ('c58cd6b8-b3ec-4f80-9db8-3d21288a6f2e', 'BRA-442/VEZA', 39, '(M=3) and ((H-FEH)>790)'),
    ('a00bbdeb-2ff8-4c0c-96e6-f83800b3a9cd', 'BRA-208/VEZA', 47, '(M=3) and ((H-FEH)<790)'));
  IF v_n <> 6 THEN RAISE EXCEPTION 'guarda: os 6 bracos antigos do MAXL-30-001 nao estao como medidos (achei %). Nada foi gravado.', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_insumo WHERE motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND tipologia = 'MAXL-30-001' AND insumo LIKE 'BRA-%';
  IF v_n <> 6 THEN RAISE EXCEPTION 'guarda: o MAXL-30-001 tem % bracos, esperava 6. Nada foi gravado.', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia_detalhe WHERE motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND tipologia = 'MAXL-30-001' AND n_insumos = 23;
  IF v_n <> 1 THEN RAISE EXCEPTION 'guarda: a Detalhe do MAXL-30-001 deveria dizer n_insumos = 23 (achei % linha). Nada foi gravado.', v_n; END IF;

  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item
   WHERE ncm IS NULL AND ((tabela_id = 'a3d82a15-e07e-4c47-8509-552b4d58b0e4' AND codigo IN ('8440', '8441'))
      OR (tabela_id = '41049655-d22f-473c-be1d-2fea6ee5d348' AND codigo IN ('17506', '17725', '21500', '21501')));
  IF v_n <> 6 THEN RAISE EXCEPTION 'guarda: as 6 linhas do 0114 sem NCM nao estao como esperado (achei %). Nada foi gravado.', v_n; END IF;
END
$guarda$;

-- 1) A cor GRAFITE PEROLIZADO CINZA: uma linha por NATURAL com peso e medida da barra.
INSERT INTO public.orcamentista_tabela_item
  (tabela_id, codigo, descricao, medida_barra_m, unidade, ncm, peso, ipi, pacote, segmento, custo, secao, aliquota_interna_pct, vendido_por,
   valor_metro_interno, valor_barra_interno, valor_metro_12, valor_barra_12, cred_icms_pct, cred_pis_cofins_pct, cred_ibs_pct, cred_cbs_pct, cred_ipi_pct,
   nc_ipi_pct, nc_icms_st_pct, nc_difal_pct, nc_is_pct, credito_pct, credito_valor, custo_liquido, cor, codigo_wvetro, referencia_perfil)
SELECT n.tabela_id, n.referencia_perfil || ' GRAFITE PEROLIZADO CINZA', n.descricao, n.medida_barra_m, n.unidade, n.ncm, n.peso, n.ipi, n.pacote, n.segmento,
       g.custo, regexp_replace(n.secao, 'NATURAL$', 'GRAFITE PEROLIZADO CINZA'), n.aliquota_interna_pct, n.vendido_por,
       CASE WHEN n.valor_metro_interno IS NULL THEN NULL ELSE round(g.custo / n.medida_barra_m, 4) END,
       CASE WHEN n.valor_barra_interno IS NULL THEN NULL ELSE g.custo END,
       NULL, NULL, n.cred_icms_pct, n.cred_pis_cofins_pct, n.cred_ibs_pct, n.cred_cbs_pct, n.cred_ipi_pct,
       n.nc_ipi_pct, n.nc_icms_st_pct, n.nc_difal_pct, n.nc_is_pct, n.credito_pct,
       CASE WHEN n.credito_valor IS NULL THEN NULL ELSE round(g.custo * n.credito_pct / 100, 4) END,
       CASE WHEN n.custo_liquido IS NULL THEN NULL ELSE g.custo - round(g.custo * n.credito_pct / 100, 4) END,
       'GRAFITE PEROLIZADO CINZA', n.codigo_wvetro, n.referencia_perfil
  FROM public.orcamentista_tabela_item n
  CROSS JOIN LATERAL (SELECT round((43.90 + 8.00) * n.peso * n.medida_barra_m, 4) AS custo) g
 WHERE n.tabela_id IN ('769f4aaf-ab73-5f7c-9f3e-60ada1b6e89f', 'bf7b283d-d5a7-57fa-bfd3-04a99aba2cff', '2ea401c4-bc9b-5611-bbfe-43766fff7cfc')
   AND n.cor = 'NATURAL' AND n.peso > 0 AND n.medida_barra_m > 0;

-- 2) Os braços do MAXL-30-001 pelo cadastro do WVetro.
DELETE FROM public.orcamentista_motor_insumo
 WHERE motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND tipologia = 'MAXL-30-001'
   AND id IN ('48bf4b28-0217-4fe5-b6e4-f75235e29188', '4f12c881-53ca-4957-8314-53561787cc9a', '0978ada3-1a38-4a62-b237-40cb5ccdb6a4', '2dd25d22-fba9-47af-b094-7ea33028a875', 'c58cd6b8-b3ec-4f80-9db8-3d21288a6f2e', 'a00bbdeb-2ff8-4c0c-96e6-f83800b3a9cd');

INSERT INTO public.orcamentista_motor_insumo (motor_id, ordem, linha, tipologia, insumo, descricao, qtd, condicao, obs)
VALUES
  ('f0c69f9a-a650-49d7-a430-0401bb72779f', 30, 'VEZA | MAXIM-AR', 'MAXL-30-001', 'BRA-202/VEZA', 'BRAÇO MAXIM-AR 250 L-25 (PAR)',  'Mh', '((H-FEH)>250) and ((H-FEH)<510)',  'PR; cadastro WVetro (pedido 0115): 1 par por módulo, AF = H - FEH'),
  ('f0c69f9a-a650-49d7-a430-0401bb72779f', 32, 'VEZA | MAXIM-AR', 'MAXL-30-001', 'BRA-208/VEZA', 'BRAÇO MAXIM-AR 400 L-25 (PAR)',  'Mh', '((H-FEH)>509) and ((H-FEH)<710)',  'PR; cadastro WVetro (pedido 0115): 1 par por módulo, AF = H - FEH'),
  ('f0c69f9a-a650-49d7-a430-0401bb72779f', 33, 'VEZA | MAXIM-AR', 'MAXL-30-001', 'BRA-211/VEZA', 'BRAÇO MAXIM-AR 600 L-25 (PAR)',  'Mh', '((H-FEH)>709) and ((H-FEH)<1009)', 'PR; cadastro WVetro (pedido 0115): 1 par por módulo, AF = H - FEH'),
  ('f0c69f9a-a650-49d7-a430-0401bb72779f', 38, 'VEZA | MAXIM-AR', 'MAXL-30-001', 'BRA-442/VEZA', 'BRAÇO MAXIM-AR 900 L-25 (PAR)',  'Mh', '(H-FEH)>1008',                      'PR; cadastro WVetro (pedido 0115): 1 par por módulo, AF = H - FEH');

UPDATE public.orcamentista_motor_tipologia_detalhe SET n_insumos = 21, atualizado_em = now()
 WHERE motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND tipologia = 'MAXL-30-001' AND n_insumos = 23;

-- 3) NCM das linhas do 0114 (só o campo ncm, só onde está vazio).
UPDATE public.orcamentista_tabela_item SET ncm = '72169100'
 WHERE tabela_id = 'a3d82a15-e07e-4c47-8509-552b4d58b0e4' AND codigo IN ('8440', '8441') AND ncm IS NULL;
UPDATE public.orcamentista_tabela_item SET ncm = '83024100'
 WHERE tabela_id = '41049655-d22f-473c-be1d-2fea6ee5d348' AND codigo IN ('17506', '17725', '21500', '21501') AND ncm IS NULL;

DO $verifica$
DECLARE
  v_n integer;
BEGIN
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id = '769f4aaf-ab73-5f7c-9f3e-60ada1b6e89f'; IF v_n <> 2720 THEN RAISE EXCEPTION 'verifica: PERFIL deveria ter 2720 itens (2175 + 545), achei %', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id = 'bf7b283d-d5a7-57fa-bfd3-04a99aba2cff'; IF v_n <> 72 THEN RAISE EXCEPTION 'verifica: ACESSORIOS deveria ter 72 itens (67 + 5), achei %', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id = '2ea401c4-bc9b-5611-bbfe-43766fff7cfc'; IF v_n <> 15 THEN RAISE EXCEPTION 'verifica: INSTALACAO deveria ter 15 itens (12 + 3), achei %', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item g JOIN public.orcamentista_tabela_item n ON n.tabela_id = g.tabela_id AND n.referencia_perfil = g.referencia_perfil AND n.cor = 'NATURAL'
   WHERE g.cor = 'GRAFITE PEROLIZADO CINZA' AND g.codigo = n.referencia_perfil || ' GRAFITE PEROLIZADO CINZA'
     AND abs(g.custo - round(51.90 * n.peso * n.medida_barra_m, 4)) < 0.00005 AND g.peso = n.peso AND g.medida_barra_m = n.medida_barra_m AND g.unidade = n.unidade AND g.vendido_por = n.vendido_por
     AND g.ncm IS NOT DISTINCT FROM n.ncm AND g.cred_icms_pct IS NOT DISTINCT FROM n.cred_icms_pct AND g.cred_pis_cofins_pct IS NOT DISTINCT FROM n.cred_pis_cofins_pct AND g.cred_ipi_pct IS NOT DISTINCT FROM n.cred_ipi_pct;
  IF v_n <> 553 THEN RAISE EXCEPTION 'verifica: as 553 linhas GRAFITE nao fecham com 51,90 x peso x barra, achei %', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id = '769f4aaf-ab73-5f7c-9f3e-60ada1b6e89f' AND codigo = '30-054 GRAFITE PEROLIZADO CINZA' AND custo = 129.8538;
  IF v_n <> 1 THEN RAISE EXCEPTION 'verifica: 30-054 GRAFITE deveria custar 129,8538 (achei % linha)', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE cor = 'GRAFITE PEROLIZADO CINZA' AND credito_valor IS NOT NULL AND abs(custo_liquido - (custo - credito_valor)) > 0.00005;
  IF v_n <> 0 THEN RAISE EXCEPTION 'verifica: % linhas GRAFITE com a cascata que nao fecha', v_n; END IF;

  SELECT count(*) INTO v_n FROM public.orcamentista_motor_insumo WHERE motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND tipologia = 'MAXL-30-001'; IF v_n <> 21 THEN RAISE EXCEPTION 'verifica: MAXL-30-001 deveria ter 21 insumos, achei %', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_insumo WHERE motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND tipologia = 'MAXL-30-001' AND insumo LIKE 'BRA-%' AND qtd = 'Mh' AND insumo IN ('BRA-202/VEZA', 'BRA-208/VEZA', 'BRA-211/VEZA', 'BRA-442/VEZA');
  IF v_n <> 4 THEN RAISE EXCEPTION 'verifica: os 4 bracos novos do MAXL-30-001, achei %', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia_detalhe WHERE motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND tipologia = 'MAXL-30-001' AND n_insumos = 21; IF v_n <> 1 THEN RAISE EXCEPTION 'verifica: Detalhe n_insumos 21, achei %', v_n; END IF;

  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item
   WHERE (tabela_id = 'a3d82a15-e07e-4c47-8509-552b4d58b0e4' AND codigo IN ('8440', '8441') AND ncm = '72169100')
      OR (tabela_id = '41049655-d22f-473c-be1d-2fea6ee5d348' AND codigo IN ('17506', '17725', '21500', '21501') AND ncm = '83024100');
  IF v_n <> 6 THEN RAISE EXCEPTION 'verifica: os 6 NCM, achei %', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id = '41049655-d22f-473c-be1d-2fea6ee5d348' AND codigo = '12058' AND ncm IS NULL; IF v_n <> 1 THEN RAISE EXCEPTION 'verifica: 12058 deveria seguir sem NCM'; END IF;
END
$verifica$;

COMMIT;
