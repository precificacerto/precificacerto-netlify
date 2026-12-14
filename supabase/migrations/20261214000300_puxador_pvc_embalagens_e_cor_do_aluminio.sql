-- 20261214000300 -- decisoes do dono do produto, 14/12/2026: "preco por pacote: divide pela quantidade de unidades"; "a cor predominante sempre e
-- branco"; "as ferragens do PVC sao as mesmas do aluminio, na porta pivotante, rolete e puxador".
--
-- GRAVA DADO DO CATALOGO E DADO DE CONTA (a De Paula, tenant 20e08592-f957-4e72-b7eb-251387e34eb9). Nada e apagado.
-- (A) 23 linhas na VEZA FERRAGENS vigente (df6ca6da-fce3-5b27-b57f-6639d030ceeb): DRE-450 (2 UN), SUP-650P (6UN), CON-320 e CON-321 (10 UN), TAM-017 e TAM-018 (20 UNI), BAT-050 e TMP-101 (10UNI), CNX-200 e RAL-250 (50UNI), ESQ-201 (16UN), GUI-880 e
--     GUI-900 (4UNI), lidos no
--     WVetro (tabela 31452) e DIVIDIDOS pela embalagem; `pacote` diz a embalagem e o preco dela. CAL-19528 fica de fora: a descricao nao diz a
--     embalagem. NATURAL (CNX-200) vai sem cor, como as cremonas da 20261214000200.
-- (B) CONTA: a cor predominante do PERFIL do Aluminio VEZA (e02d74ab-ec65-4ad3-a06b-957dff7b36d2) passa a BRANCO (estava ausente), com log.
-- (C) as tabelas do puxador (Perfix, b285e9f0-e1e9-5c1f-8671-86c052bfac0e) e dos roletes (Diversos, 75af7497-e2d9-5149-b774-d92f4d200a71) deixam de ser da familia ALUMINIO e passam a "qualquer linha" (familia
--     NULL), para o PVC ler os mesmos itens. Com log.
-- (D) CONTA: a Perfix entra na FERRAGENS do PVC da De Paula (daa73935-89dc-4c6b-849a-6d8a40924eba) como 4a, nao principal (Celsus 1, De Toni 2, Diversos 3), com log.
-- (E) motor Wolf PVC (259035a9-2448-4b2a-81fa-5626e5fa985b), DP-168/169/170: FPP (padrao 1), TPX (sem padrao) e RLT (padrao 1) - 9 variaveis; os roletes e os 9 puxadores, 1 par por
--     folha - 33 insumos. As 36 linhas da fechadura Celsus (condicao com MF) e as 3 do PUXPIV (UP=1) passam a exigir FPP=2, com antes e depois no log:
--     com rolete + puxador nao entram a fechadura de cilindro nem o puxador generico.

BEGIN;

DO $guarda$
DECLARE v_n int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_tabela WHERE id = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb' AND categoria_chave = 'FERRAGENS' AND familia = 'ALUMINIO' AND vigente) THEN
    RAISE EXCEPTION 'guarda: a VEZA FERRAGENS vigente nao e a medida. Nada foi gravado.'; END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_tabela_item WHERE tabela_id = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb' AND referencia_perfil IN ('DRE-450','SUP-650P','CON-320','CON-321','TAM-017','TAM-018','BAT-050','CNX-200','ESQ-201','GUI-880','GUI-900','RAL-250','TMP-101')) THEN
    RAISE EXCEPTION 'guarda: um codigo de embalagem ja esta na VEZA FERRAGENS. Nada foi gravado.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_mp_categoria WHERE id = 'e02d74ab-ec65-4ad3-a06b-957dff7b36d2' AND tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND categoria_chave = 'PERFIL'
                 AND config->'cores' ? 'BRANCO' AND NOT (config ? 'cor_predominante')) THEN
    RAISE EXCEPTION 'guarda: o PERFIL do Aluminio da De Paula nao e o medido (BRANCO nas cores, sem cor predominante). Nada foi gravado.'; END IF;
  IF (SELECT count(*) FROM public.orcamentista_tabela WHERE id IN ('b285e9f0-e1e9-5c1f-8671-86c052bfac0e', '75af7497-e2d9-5149-b774-d92f4d200a71') AND familia = 'ALUMINIO' AND categoria_chave = 'FERRAGENS' AND vigente) <> 2 THEN
    RAISE EXCEPTION 'guarda: as tabelas do puxador e dos roletes nao sao as medidas. Nada foi gravado.'; END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_tabela WHERE vigente AND familia IS NULL AND categoria_chave = 'FERRAGENS' AND fornecedor_id IN ('206da2df-9e0a-49ce-bee3-30955ccf852d', 'a054fa8c-4b45-4012-8837-a495e83bfe51')) THEN
    RAISE EXCEPTION 'guarda: ja ha tabela vigente de FERRAGENS sem familia da Perfix ou de Diversos. Nada foi gravado.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_mp_categoria WHERE id = 'daa73935-89dc-4c6b-849a-6d8a40924eba' AND tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND categoria_chave = 'FERRAGENS') THEN
    RAISE EXCEPTION 'guarda: a FERRAGENS do PVC da De Paula nao e a medida. Nada foi gravado.'; END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_mp_categoria_fornecedor WHERE mp_categoria_id = 'daa73935-89dc-4c6b-849a-6d8a40924eba' AND (fornecedor_id = '206da2df-9e0a-49ce-bee3-30955ccf852d' OR ordem = 4)) THEN
    RAISE EXCEPTION 'guarda: a Perfix ja esta na FERRAGENS do PVC, ou a ordem 4 esta ocupada. Nada foi gravado.'; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia_detalhe WHERE motor_id = '259035a9-2448-4b2a-81fa-5626e5fa985b' AND tipologia IN ('DP-168', 'DP-169', 'DP-170');
  IF v_n <> 3 THEN RAISE EXCEPTION 'guarda: esperava as 3 pivotantes no motor Wolf PVC, achei %. Nada foi gravado.', v_n; END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_motor_variavel WHERE motor_id = '259035a9-2448-4b2a-81fa-5626e5fa985b' AND tipologia IN ('DP-168', 'DP-169', 'DP-170') AND variavel IN ('FPP', 'TPX', 'RLT')) THEN
    RAISE EXCEPTION 'guarda: alguma pivotante PVC ja tem FPP, TPX ou RLT. Nada foi gravado.'; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_insumo WHERE motor_id = '259035a9-2448-4b2a-81fa-5626e5fa985b' AND tipologia IN ('DP-168', 'DP-169', 'DP-170') AND (condicao LIKE '%MF%' OR (insumo = 'PUXPIV' AND condicao = '(UP=1)'));
  IF v_n <> 39 THEN RAISE EXCEPTION 'guarda: esperava 39 linhas da fechadura (MF) e do PUXPIV nas pivotantes PVC (medido em 14/12/2026), achei %. Nada foi gravado.', v_n; END IF;
END
$guarda$;

DO $carga$
DECLARE v_por uuid; v_vinc uuid; r record; v_antes jsonb;
BEGIN
  SELECT u.id INTO v_por FROM public.users u WHERE u.is_super_admin IS TRUE ORDER BY u.created_at, u.id LIMIT 1;
  -- (A) os codigos de embalagem, divididos pela quantidade
  INSERT INTO public.orcamentista_tabela_item
    (tabela_id, codigo, descricao, unidade, segmento, secao, vendido_por, cor, custo, pacote, cred_icms_pct, cred_pis_cofins_pct, cred_ipi_pct, credito_pct, credito_valor, custo_liquido, referencia_perfil)
  SELECT 'df6ca6da-fce3-5b27-b57f-6639d030ceeb', v.codigo, v.descricao, 'UN', 'Ferragem', 'WVetro tabela 31452 (Produtos da Tabela), preco do pacote dividido pela embalagem (dono do produto, 14/12/2026)', 'unidade', v.cor,
         round(v.pacote / v.n, 6), v.n || ' por embalagem (WVetro ' || replace(to_char(v.pacote, 'FM999990.00'), '.', ',') || ' o pacote)',
         12, 9.25, 0, 20.14, round(v.pacote / v.n, 6) * 20.14 / 100, round(v.pacote / v.n, 6) - round(v.pacote / v.n, 6) * 20.14 / 100, v.ref
    FROM (VALUES
  ('DRE450B', 'CAIXA DE VENTO SUP/INF EURODOOR BRANCO', 'BRANCO', 6.48::numeric, 2, 'DRE-450'),
  ('DRE450P', 'CAIXA DE VENTO SUP/INF EURODOOR PRETO', 'PRETO', 6.48::numeric, 2, 'DRE-450'),
  ('SUP650P', 'SUPORTE CREMONA L.EURODOOR PRETO', 'PRETO', 4.90::numeric, 6, 'SUP-650P'),
  ('CON320B', 'CONTRATESTA ROMANA 60/80 BRANCO', 'BRANCO', 11.40::numeric, 10, 'CON-320'),
  ('CON320P', 'CONTRATESTA ROMANA 60/80 PRETO', 'PRETO', 11.40::numeric, 10, 'CON-320'),
  ('CON321B', 'CONTRATESTA ROMANA 60/80 BRANCO', 'BRANCO', 7.46::numeric, 10, 'CON-321'),
  ('CON321P', 'CONTRATESTA ROMANA 60/80 PRETO', 'PRETO', 7.46::numeric, 10, 'CON-321'),
  ('TAM017B', 'TAMPA LATERAL QUADRADA PORTA INTEGRADA BRANCO', 'BRANCO', 8.38::numeric, 20, 'TAM-017'),
  ('TAM017P', 'TAMPA LATERAL QUADRADA PORTA INTEGRADA PRETO', 'PRETO', 8.38::numeric, 20, 'TAM-017'),
  ('TAM018B', 'TAMPA LATERAIS QUADRADA JANELA INTEGRADA BRANCO', 'BRANCO', 5.78::numeric, 20, 'TAM-018'),
  ('TAM018P', 'TAMPA LATERAIS QUADRADA JANELA INTEGRADA PRETO', 'PRETO', 5.78::numeric, 20, 'TAM-018'),
  ('BAT050B', 'BATENTE EUROD./MINIMA. BRANCO', 'BRANCO', 17.00::numeric, 10, 'BAT-050'),
  ('BAT050P', 'BATENTE EUROD./MINIMA. PRETO', 'PRETO', 17.00::numeric, 10, 'BAT-050'),
  ('CNX200', 'CONEXÃO REQUADRO L.EURODOOR NATURAL', NULL, 9.80::numeric, 50, 'CNX-200'),
  ('ESQ201P', 'ESQUADRO DE ALINHAMENTO PRETO', 'PRETO', 1.15::numeric, 16, 'ESQ-201'),
  ('GUI880B', 'GUIA DIR/ESQ MÃO AMIGO L.EURODOOR BRANCO', 'BRANCO', 12.00::numeric, 4, 'GUI-880'),
  ('GUI880P', 'GUIA DIR/ESQ MÃO AMIGO L.EURODOOR PRETO', 'PRETO', 12.00::numeric, 4, 'GUI-880'),
  ('GUI900B', 'GUIA BATENTE L.EURODOOR BRANCO', 'BRANCO', 12.13::numeric, 4, 'GUI-900'),
  ('GUI900P', 'GUIA BATENTE L.EURODOOR PRETO', 'PRETO', 12.13::numeric, 4, 'GUI-900'),
  ('RAL250B', 'RALO P/DRENO ÁGUA EUROD./MINIMA. BRANCO', 'BRANCO', 2.40::numeric, 50, 'RAL-250'),
  ('RAL250P', 'RALO P/DRENO ÁGUA EUROD./MINIMA. PRETO', 'PRETO', 2.40::numeric, 50, 'RAL-250'),
  ('TMP101B', 'TAMPA DRENO EUROD./MINIMA. BRANCO', 'BRANCO', 13.00::numeric, 10, 'TMP-101'),
  ('TMP101P', 'TAMPA DRENO EUROD./MINIMA. PRETO', 'PRETO', 13.00::numeric, 10, 'TMP-101')
    ) AS v(codigo, descricao, cor, pacote, n, ref);
  -- (B) a cor predominante do Aluminio
  SELECT to_jsonb(c) INTO v_antes FROM public.orcamentista_mp_categoria c WHERE c.id = 'e02d74ab-ec65-4ad3-a06b-957dff7b36d2';
  UPDATE public.orcamentista_mp_categoria SET config = config || jsonb_build_object('cor_predominante', 'BRANCO'), atualizado_por = v_por WHERE id = 'e02d74ab-ec65-4ad3-a06b-957dff7b36d2';
  INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
  SELECT '20e08592-f957-4e72-b7eb-251387e34eb9', 'orcamentista_mp_categoria', c.id::text, jsonb_build_object('orcamentista_mp_categoria', v_antes),
         jsonb_build_object('orcamentista_mp_categoria', to_jsonb(c), 'origem', '20261214000300'), v_por FROM public.orcamentista_mp_categoria c WHERE c.id = 'e02d74ab-ec65-4ad3-a06b-957dff7b36d2';
  -- (C) as tabelas do puxador e dos roletes passam a qualquer linha
  FOR r IN SELECT t.* FROM public.orcamentista_tabela t WHERE t.id IN ('b285e9f0-e1e9-5c1f-8671-86c052bfac0e', '75af7497-e2d9-5149-b774-d92f4d200a71') FOR UPDATE LOOP
    v_antes := to_jsonb(r);
    UPDATE public.orcamentista_tabela SET familia = NULL WHERE id = r.id;
    INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
    SELECT NULL, 'orcamentista_tabela', t.id::text, jsonb_build_object('orcamentista_tabela', v_antes),
           jsonb_build_object('orcamentista_tabela', to_jsonb(t), 'origem', '20261214000300'), v_por FROM public.orcamentista_tabela t WHERE t.id = r.id;
  END LOOP;
  -- (D) a Perfix na FERRAGENS do PVC
  INSERT INTO public.orcamentista_mp_categoria_fornecedor (tenant_id, mp_categoria_id, fornecedor_id, principal, ordem)
  VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'daa73935-89dc-4c6b-849a-6d8a40924eba', '206da2df-9e0a-49ce-bee3-30955ccf852d', false, 4) RETURNING id INTO v_vinc;
  INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
  SELECT '20e08592-f957-4e72-b7eb-251387e34eb9', 'orcamentista_mp_categoria_fornecedor', v_vinc::text, NULL, jsonb_build_object('orcamentista_mp_categoria_fornecedor', to_jsonb(c), 'origem', '20261214000300'), v_por
    FROM public.orcamentista_mp_categoria_fornecedor c WHERE c.id = v_vinc;
  -- (E) o motor Wolf PVC: variaveis e insumos depois da ultima ordem da tipologia
  INSERT INTO public.orcamentista_motor_variavel (motor_id, ordem, linha, tipologia, variavel, descricao, padrao, min_max, condicao, opcoes)
  SELECT d.motor_id, (SELECT coalesce(max(v.ordem), 1) FROM public.orcamentista_motor_variavel v WHERE v.motor_id = d.motor_id AND v.tipologia = d.tipologia) + x.k,
         d.linha, d.tipologia, x.variavel, x.descricao, x.padrao, '—', 'sempre', x.opcoes
    FROM (SELECT row_number() OVER (PARTITION BY y.tipologia ORDER BY y.n) AS k, y.* FROM (SELECT row_number() OVER () AS n, z.* FROM (VALUES
    ('DP-168', 'FPP', 'FECHAMENTO DA PORTA PIVOTANTE', '1', '1 = ROLETE + PUXADOR [1]; 2 = FECHADURA COM MAÇANETA (MODO NO MF) [2]'),
    ('DP-168', 'TPX', 'TAMANHO DO PUXADOR', NULL, '300 = 300 MM [300]; 400 = 400 MM [400]; 600 = 600 MM [600]; 800 = 800 MM [800]; 1000 = 1000 MM [1000]; 1200 = 1200 MM [1200]; 1400 = 1400 MM [1400]; 1500 = 1500 MM [1500]; 2000 = 2000 MM [2000]'),
    ('DP-168', 'RLT', 'FECHADURA ROLETE', '1', '1 = FECHADURA ROLETE 1710 [1]; 2 = FECHADURA ROLETE 4910 (PERFIL ROBUSTO, 40/45) [2]'),
    ('DP-169', 'FPP', 'FECHAMENTO DA PORTA PIVOTANTE', '1', '1 = ROLETE + PUXADOR [1]; 2 = FECHADURA COM MAÇANETA (MODO NO MF) [2]'),
    ('DP-169', 'TPX', 'TAMANHO DO PUXADOR', NULL, '300 = 300 MM [300]; 400 = 400 MM [400]; 600 = 600 MM [600]; 800 = 800 MM [800]; 1000 = 1000 MM [1000]; 1200 = 1200 MM [1200]; 1400 = 1400 MM [1400]; 1500 = 1500 MM [1500]; 2000 = 2000 MM [2000]'),
    ('DP-169', 'RLT', 'FECHADURA ROLETE', '1', '1 = FECHADURA ROLETE 1710 [1]; 2 = FECHADURA ROLETE 4910 (PERFIL ROBUSTO, 40/45) [2]'),
    ('DP-170', 'FPP', 'FECHAMENTO DA PORTA PIVOTANTE', '1', '1 = ROLETE + PUXADOR [1]; 2 = FECHADURA COM MAÇANETA (MODO NO MF) [2]'),
    ('DP-170', 'TPX', 'TAMANHO DO PUXADOR', NULL, '300 = 300 MM [300]; 400 = 400 MM [400]; 600 = 600 MM [600]; 800 = 800 MM [800]; 1000 = 1000 MM [1000]; 1200 = 1200 MM [1200]; 1400 = 1400 MM [1400]; 1500 = 1500 MM [1500]; 2000 = 2000 MM [2000]'),
    ('DP-170', 'RLT', 'FECHADURA ROLETE', '1', '1 = FECHADURA ROLETE 1710 [1]; 2 = FECHADURA ROLETE 4910 (PERFIL ROBUSTO, 40/45) [2]')
    ) AS z(tipologia, variavel, descricao, padrao, opcoes)) y) x
    JOIN public.orcamentista_motor_tipologia_detalhe d ON d.motor_id = '259035a9-2448-4b2a-81fa-5626e5fa985b' AND d.tipologia = x.tipologia;
  INSERT INTO public.orcamentista_motor_insumo (motor_id, ordem, linha, tipologia, insumo, descricao, qtd, condicao, obs)
  SELECT d.motor_id, (SELECT coalesce(max(i.ordem), 1) FROM public.orcamentista_motor_insumo i WHERE i.motor_id = d.motor_id AND i.tipologia = d.tipologia) + x.k,
         d.linha, d.tipologia, x.insumo, x.descricao, x.qtd, x.condicao, x.obs
    FROM (SELECT row_number() OVER (PARTITION BY y.tipologia ORDER BY y.n) AS k, y.* FROM (SELECT row_number() OVER () AS n, z.* FROM (VALUES
    ('DP-168', 'ROLETE-1710', 'FECHADURA ROLETE 1710', '1', '(FPP=1) and (RLT=1)', '1 por porta (vai em uma folha)'),
    ('DP-168', 'ROLETE-4910', 'FECHADURA ROLETE 4910', '1', '(FPP=1) and (RLT=2)', '1 por porta; perfil robusto, so quando informado'),
    ('DP-168', '21977', 'PUX. GOLDEN 40X10 X 300/200MM INOX POLIDO', '1', '(FPP=1) and (TPX=300)', '1 par por folha (1 folha)'),
    ('DP-168', '21990', 'PUX. GOLDEN 40X10 X 400/300MM INOX POLIDO', '1', '(FPP=1) and (TPX=400)', '1 par por folha (1 folha)'),
    ('DP-168', '22015', 'PUX. GOLDEN 40X10 X 600/400MM INOX POLIDO', '1', '(FPP=1) and (TPX=600)', '1 par por folha (1 folha)'),
    ('DP-168', '22027', 'PUX. GOLDEN 40X10 X 800/600MM INOX POLIDO', '1', '(FPP=1) and (TPX=800)', '1 par por folha (1 folha)'),
    ('DP-168', '22039', 'PUX. GOLDEN 40X10 X 1000/800MM INOX POLIDO', '1', '(FPP=1) and (TPX=1000)', '1 par por folha (1 folha)'),
    ('DP-168', '22053', 'PUX. GOLDEN 40X10 X 1200/1000MM INOX POLIDO', '1', '(FPP=1) and (TPX=1200)', '1 par por folha (1 folha)'),
    ('DP-168', '22064', 'PUX. GOLDEN 40X10 X 1400/1100MM INOX POLIDO', '1', '(FPP=1) and (TPX=1400)', '1 par por folha (1 folha)'),
    ('DP-168', '22198', 'PUX. GOLDEN 50X20 X 1500/1100MM INOX POLIDO', '1', '(FPP=1) and (TPX=1500)', '1 par por folha (1 folha)'),
    ('DP-168', '22466', 'PUX. GOLDEN 60X30 X 2000/1600MM INOX POLIDO', '1', '(FPP=1) and (TPX=2000)', '1 par por folha (1 folha)'),
    ('DP-169', 'ROLETE-1710', 'FECHADURA ROLETE 1710', '1', '(FPP=1) and (RLT=1)', '1 por porta (vai em uma folha)'),
    ('DP-169', 'ROLETE-4910', 'FECHADURA ROLETE 4910', '1', '(FPP=1) and (RLT=2)', '1 por porta; perfil robusto, so quando informado'),
    ('DP-169', '21977', 'PUX. GOLDEN 40X10 X 300/200MM INOX POLIDO', '1', '(FPP=1) and (TPX=300)', '1 par por folha (1 folha)'),
    ('DP-169', '21990', 'PUX. GOLDEN 40X10 X 400/300MM INOX POLIDO', '1', '(FPP=1) and (TPX=400)', '1 par por folha (1 folha)'),
    ('DP-169', '22015', 'PUX. GOLDEN 40X10 X 600/400MM INOX POLIDO', '1', '(FPP=1) and (TPX=600)', '1 par por folha (1 folha)'),
    ('DP-169', '22027', 'PUX. GOLDEN 40X10 X 800/600MM INOX POLIDO', '1', '(FPP=1) and (TPX=800)', '1 par por folha (1 folha)'),
    ('DP-169', '22039', 'PUX. GOLDEN 40X10 X 1000/800MM INOX POLIDO', '1', '(FPP=1) and (TPX=1000)', '1 par por folha (1 folha)'),
    ('DP-169', '22053', 'PUX. GOLDEN 40X10 X 1200/1000MM INOX POLIDO', '1', '(FPP=1) and (TPX=1200)', '1 par por folha (1 folha)'),
    ('DP-169', '22064', 'PUX. GOLDEN 40X10 X 1400/1100MM INOX POLIDO', '1', '(FPP=1) and (TPX=1400)', '1 par por folha (1 folha)'),
    ('DP-169', '22198', 'PUX. GOLDEN 50X20 X 1500/1100MM INOX POLIDO', '1', '(FPP=1) and (TPX=1500)', '1 par por folha (1 folha)'),
    ('DP-169', '22466', 'PUX. GOLDEN 60X30 X 2000/1600MM INOX POLIDO', '1', '(FPP=1) and (TPX=2000)', '1 par por folha (1 folha)'),
    ('DP-170', 'ROLETE-1710', 'FECHADURA ROLETE 1710', '1', '(FPP=1) and (RLT=1)', '1 por porta (vai em uma folha)'),
    ('DP-170', 'ROLETE-4910', 'FECHADURA ROLETE 4910', '1', '(FPP=1) and (RLT=2)', '1 por porta; perfil robusto, so quando informado'),
    ('DP-170', '21977', 'PUX. GOLDEN 40X10 X 300/200MM INOX POLIDO', '1', '(FPP=1) and (TPX=300)', '1 par por folha (1 folha)'),
    ('DP-170', '21990', 'PUX. GOLDEN 40X10 X 400/300MM INOX POLIDO', '1', '(FPP=1) and (TPX=400)', '1 par por folha (1 folha)'),
    ('DP-170', '22015', 'PUX. GOLDEN 40X10 X 600/400MM INOX POLIDO', '1', '(FPP=1) and (TPX=600)', '1 par por folha (1 folha)'),
    ('DP-170', '22027', 'PUX. GOLDEN 40X10 X 800/600MM INOX POLIDO', '1', '(FPP=1) and (TPX=800)', '1 par por folha (1 folha)'),
    ('DP-170', '22039', 'PUX. GOLDEN 40X10 X 1000/800MM INOX POLIDO', '1', '(FPP=1) and (TPX=1000)', '1 par por folha (1 folha)'),
    ('DP-170', '22053', 'PUX. GOLDEN 40X10 X 1200/1000MM INOX POLIDO', '1', '(FPP=1) and (TPX=1200)', '1 par por folha (1 folha)'),
    ('DP-170', '22064', 'PUX. GOLDEN 40X10 X 1400/1100MM INOX POLIDO', '1', '(FPP=1) and (TPX=1400)', '1 par por folha (1 folha)'),
    ('DP-170', '22198', 'PUX. GOLDEN 50X20 X 1500/1100MM INOX POLIDO', '1', '(FPP=1) and (TPX=1500)', '1 par por folha (1 folha)'),
    ('DP-170', '22466', 'PUX. GOLDEN 60X30 X 2000/1600MM INOX POLIDO', '1', '(FPP=1) and (TPX=2000)', '1 par por folha (1 folha)')
    ) AS z(tipologia, insumo, descricao, qtd, condicao, obs)) y) x
    JOIN public.orcamentista_motor_tipologia_detalhe d ON d.motor_id = '259035a9-2448-4b2a-81fa-5626e5fa985b' AND d.tipologia = x.tipologia;
  UPDATE public.orcamentista_motor_tipologia t SET variaveis = (SELECT array_agg(DISTINCT v) FROM unnest(t.variaveis || ARRAY['FPP', 'TPX', 'RLT']) v)
   WHERE t.motor_id = '259035a9-2448-4b2a-81fa-5626e5fa985b' AND t.tipologia IN ('DP-168', 'DP-169', 'DP-170');
  -- a fechadura Celsus (MF) e o puxador generico (PUXPIV) so com FPP = 2
  FOR r IN SELECT i.* FROM public.orcamentista_motor_insumo i WHERE i.motor_id = '259035a9-2448-4b2a-81fa-5626e5fa985b' AND i.tipologia IN ('DP-168', 'DP-169', 'DP-170')
             AND (i.condicao LIKE '%MF%' OR (i.insumo = 'PUXPIV' AND i.condicao = '(UP=1)')) FOR UPDATE LOOP
    v_antes := to_jsonb(r);
    UPDATE public.orcamentista_motor_insumo SET condicao = r.condicao || ' and (FPP=2)' WHERE id = r.id;
    INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
    SELECT NULL, 'orcamentista_motor_insumo', r.id::text, jsonb_build_object('orcamentista_motor_insumo', v_antes),
           jsonb_build_object('orcamentista_motor_insumo', to_jsonb(i), 'origem', '20261214000300'), v_por FROM public.orcamentista_motor_insumo i WHERE i.id = r.id;
  END LOOP;
END
$carga$;

DO $verifica$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb' AND codigo IN ('DRE450B','DRE450P','SUP650P','CON320B','CON320P','CON321B','CON321P','TAM017B','TAM017P','TAM018B','TAM018P','BAT050B','BAT050P','CNX200','ESQ201P','GUI880B','GUI880P','GUI900B','GUI900P','RAL250B','RAL250P','TMP101B','TMP101P') AND credito_pct = 20.14
     AND abs(credito_valor - custo * credito_pct / 100) < 0.00005 AND abs(custo_liquido - (custo - credito_valor)) < 0.00005;
  IF v_n <> 23 THEN RAISE EXCEPTION 'verifica: % de 23 linhas de embalagem', v_n; END IF;
  IF (SELECT custo FROM public.orcamentista_tabela_item WHERE tabela_id = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb' AND codigo = 'TAM017B') <> 0.419 THEN RAISE EXCEPTION 'verifica: TAM-017 nao foi dividido por 20'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_mp_categoria WHERE id = 'e02d74ab-ec65-4ad3-a06b-957dff7b36d2' AND config->>'cor_predominante' = 'BRANCO' AND config->'cores' ? 'BRANCO') THEN
    RAISE EXCEPTION 'verifica: a cor predominante do Aluminio'; END IF;
  IF (SELECT count(*) FROM public.orcamentista_tabela WHERE id IN ('b285e9f0-e1e9-5c1f-8671-86c052bfac0e', '75af7497-e2d9-5149-b774-d92f4d200a71') AND familia IS NULL AND vigente) <> 2 THEN RAISE EXCEPTION 'verifica: as tabelas sem familia'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_mp_categoria_fornecedor WHERE mp_categoria_id = 'daa73935-89dc-4c6b-849a-6d8a40924eba' AND fornecedor_id = '206da2df-9e0a-49ce-bee3-30955ccf852d' AND NOT principal AND ordem = 4) THEN
    RAISE EXCEPTION 'verifica: o vinculo da Perfix no PVC'; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_variavel WHERE motor_id = '259035a9-2448-4b2a-81fa-5626e5fa985b' AND tipologia IN ('DP-168', 'DP-169', 'DP-170') AND variavel IN ('FPP', 'TPX', 'RLT');
  IF v_n <> 9 THEN RAISE EXCEPTION 'verifica: % variaveis', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_insumo WHERE motor_id = '259035a9-2448-4b2a-81fa-5626e5fa985b' AND tipologia IN ('DP-168', 'DP-169', 'DP-170') AND condicao LIKE '(FPP=1)%';
  IF v_n <> 33 THEN RAISE EXCEPTION 'verifica: % insumos do puxador e do rolete', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_insumo WHERE motor_id = '259035a9-2448-4b2a-81fa-5626e5fa985b' AND tipologia IN ('DP-168', 'DP-169', 'DP-170') AND condicao LIKE '% and (FPP=2)';
  IF v_n <> 39 THEN RAISE EXCEPTION 'verifica: % linhas da fechadura e do PUXPIV com FPP=2', v_n; END IF;
  RAISE NOTICE '20261214000300: 23 embalagens, cor BRANCO no Aluminio, 2 tabelas sem familia, Perfix no PVC, 9 variaveis, 33 insumos, 39 linhas com FPP=2';
END
$verifica$;

NOTIFY pgrst, 'reload schema';

COMMIT;
